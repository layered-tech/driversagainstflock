<?php

namespace App\Services\Operations;

use App\Models\AreaAlertDelivery;
use App\Models\AreaSubscription;
use App\Models\ModerationProcess;
use App\Models\OsmNode;
use App\Services\Directions\GraphHopperCircuitBreaker;
use App\Services\MarkerFileCache;
use Closure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Str;
use Laravel\Horizon\Contracts\JobRepository;
use Laravel\Horizon\Contracts\MasterSupervisorRepository;
use Laravel\Horizon\Contracts\SupervisorRepository;
use Laravel\Pulse\Contracts\Storage;
use Laravel\Pulse\Recorders\Servers;
use PDO;
use Throwable;

class StackSnapshot
{
    public function __construct(
        private ApiTraffic $traffic,
        private SharedHostMetrics $host,
        private GraphHopperCircuitBreaker $breaker,
        private MarkerFileCache $markers,
        private RoutingMetrics $routingMetrics,
    ) {}

    /** @return array<string, mixed> */
    public function read(): array
    {
        $database = $this->probe(fn (): array => ['ok' => (bool) DB::selectOne('select 1 as alive')->alive]);
        $redis = $this->probe(fn (): array => ['ok' => (bool) Redis::connection()->ping()]);
        $hostConfigured = filled(config('services.cloudwatch.shared_host'));
        $markerPath = $this->markers->path();

        return [
            'database' => $database,
            'redis' => $redis,
            'appHost' => $this->attempt($this->appHost(...)),
            'horizon' => $this->probe($this->horizon(...)),
            'scheduler' => $this->probe(function (): array {
                $beat = Cache::get('operations:scheduler');

                return ['ok' => $beat === null ? null : $beat >= now()->subMinutes(2)->timestamp, 'beat' => $beat];
            }),
            'osm' => $this->attempt(fn () => Cache::remember('operations:osm:v1', 60, fn () => $this->probe($this->osm(...)))),
            'routing' => $this->probe($this->routing(...)),
            'openRouteService' => $this->attempt($this->routingMetrics->read(...)),
            'traffic' => $this->attempt($this->traffic->read(...)),
            'markerAt' => is_file($markerPath) ? filemtime($markerPath) : null,
            'areaSubscriptions' => $this->attempt(fn () => Cache::remember('operations:area-subscriptions:v1', 60, $this->areaSubscriptions(...))),
            'alerts' => $this->attempt(fn () => Cache::remember('operations:alerts:v1', 60, fn () => AreaAlertDelivery::query()
                ->where('created_at', '>=', now()->subDay())->groupBy('status')
                ->selectRaw('status, count(*) as total')->pluck('total', 'status')->all())),
            'moderation' => $this->attempt(fn () => ModerationProcess::query()
                ->orderBy('name')->get(['name', 'state', 'pending_jobs', 'failed_jobs', 'last_success_at'])),
            'hostConfigured' => $hostConfigured,
            'host' => $hostConfigured ? $this->attempt($this->host->read(...)) : null,
            'at' => now()->timestamp,
        ];
    }

    /** @return array<string, mixed> */
    private function probe(Closure $check): array
    {
        $start = hrtime(true);
        $result = $this->attempt($check);

        return [
            ...($result ?? ['ok' => null, 'state' => 'Check failed']),
            'ms' => (int) round((hrtime(true) - $start) / 1_000_000),
            'at' => now()->timestamp,
        ];
    }

    private function attempt(Closure $read): mixed
    {
        try {
            return $read();
        } catch (Throwable) {
            // A failed dependency must not hide other readings or disclose its connection details.
            return null;
        }
    }

    /** @return array{total: int, byMode: array<string, int>} */
    private function areaSubscriptions(): array
    {
        $counts = AreaSubscription::query()
            ->selectRaw('alert_mode, count(*) as total')
            ->groupBy('alert_mode')
            ->pluck('total', 'alert_mode');

        return [
            'total' => $counts->sum(),
            'byMode' => [
                'instant' => $counts->get('instant', 0),
                'daily' => $counts->get('daily', 0),
                'weekly' => $counts->get('weekly', 0),
                'off' => $counts->get('off', 0),
            ],
        ];
    }

    /** @return array{at: int, cpu: int, memory: ?float, disk: ?float}|null */
    private function appHost(): ?array
    {
        if (! config('pulse.enabled')) {
            return null;
        }
        $key = Str::slug(config('pulse.recorders.'.Servers::class.'.server_name'));
        $sample = app(Storage::class)->values('system', [$key])->first();
        if (! $sample || $sample->timestamp < now()->subMinute()->timestamp) {
            return null;
        }
        $server = json_decode($sample->value, true, flags: JSON_THROW_ON_ERROR);
        $disk = $server['storage'][0] ?? null;

        return [
            'at' => $sample->timestamp,
            'cpu' => $server['cpu'],
            'memory' => $server['memory_total'] > 0 ? round(100 * $server['memory_used'] / $server['memory_total'], 1) : null,
            'disk' => ($disk['total'] ?? 0) > 0 ? round(100 * $disk['used'] / $disk['total'], 1) : null,
        ];
    }

    /** @return array{ok: bool, state: string, workers: int, queues: array<string, int>, failed: int, retention: int} */
    private function horizon(): array
    {
        $masters = collect(app(MasterSupervisorRepository::class)->all());
        $workers = collect(app(SupervisorRepository::class)->all())->sum(fn ($supervisor) => array_sum((array) $supervisor->processes));
        $queues = [];
        foreach (config('horizon.defaults') as $supervisor) {
            foreach ($supervisor['queue'] as $queue) {
                $queues[$queue] = Queue::connection($supervisor['connection'])->pendingSize($queue);
            }
        }
        $state = match (true) {
            $masters->isEmpty() => 'Inactive',
            $masters->every('status', 'paused') => 'Paused',
            $masters->contains('status', 'paused') => 'Partially paused',
            $workers === 0 => 'No workers',
            default => 'Running',
        };

        return [
            'ok' => $state === 'Running',
            'state' => $state,
            'workers' => $workers,
            'queues' => $queues,
            'failed' => app(JobRepository::class)->countRecentlyFailed(),
            'retention' => config('horizon.trim.recent_failed'),
        ];
    }

    /** @return array{ok: bool, nodes: int, syncedAt: ?int} */
    private function osm(): array
    {
        $model = new OsmNode;
        if ($model->getConnectionName() === 'osm') {
            $config = config('database.connections.osm');
            $config['options'][PDO::ATTR_TIMEOUT] = 2;
            $config['server_options']['statement_timeout'] = 2000;
            $connection = DB::build($config);
        } else {
            $connection = $model->getConnection();
        }

        $data = $connection->table($model->getTable())->where('surveillance_type', 'ALPR')
            ->selectRaw('count(*) as nodes, max(last_synced_at) as last_synced_at')->first();

        return ['ok' => $data->nodes > 0, 'nodes' => (int) $data->nodes, 'syncedAt' => $data->last_synced_at ? Carbon::parse($data->last_synced_at)->timestamp : null];
    }

    /** @return array{ok: ?bool, state: string} */
    private function routing(): array
    {
        if (config('directions.provider') !== 'graphhopper') {
            return ['ok' => null, 'state' => 'OpenRouteService selected'];
        }
        if (! $this->breaker->allowsRequest()) {
            return ['ok' => false, 'state' => 'Fallback active'];
        }
        if (blank(config('services.graphhopper.token'))) {
            return ['ok' => null, 'state' => 'No token'];
        }

        $response = Http::withToken(config('services.graphhopper.token'))
            ->acceptJson()->withoutRedirecting()->connectTimeout(1)->timeout(2)
            ->get(rtrim(config('services.graphhopper.url'), '/').'/info');
        $ready = $response->ok() && is_array($response->json('profiles'))
            && in_array(config('services.graphhopper.profile'), array_column($response->json('profiles'), 'name'), true);

        return ['ok' => $ready, 'state' => $ready ? 'Profile ready' : 'Profile unavailable'];
    }
}
