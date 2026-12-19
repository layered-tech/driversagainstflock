<?php

namespace App\Services\Operations;

use App\Models\OsmNode;
use App\Services\MarkerFileCache;
use Closure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Str;
use Laravel\Horizon\Contracts\MasterSupervisorRepository;
use Laravel\Horizon\Contracts\SupervisorRepository;
use Laravel\Pulse\Contracts\Storage;
use Laravel\Pulse\Recorders\Queues;
use Laravel\Pulse\Recorders\Servers;
use PDO;
use Throwable;

class StackSnapshot
{
    public function __construct(
        private ApiTraffic $traffic,
        private UnmatchedTraffic $unmatched,
        private SharedHostMetrics $host,
        private MarkerFileCache $markers,
        private RoutingMetrics $routingMetrics,
        private ServiceActivity $activity,
    ) {}

    /** @return array<string, mixed> */
    public function read(Timeframe $timeframe): array
    {
        $database = $this->probe(fn (): array => ['ok' => (bool) DB::selectOne('select 1 as alive')->alive]);
        $redis = $this->probe(fn (): array => ['ok' => (bool) Redis::connection()->ping()]);
        $hostConfigured = filled(config('services.cloudwatch.shared_host'));
        $markerPath = $this->markers->path();

        return [
            'timeframe' => $timeframe->value,
            'bucketMinutes' => $timeframe->bucketMinutes(),
            'serviceActivity' => $this->attempt(fn () => $this->activity->read($timeframe)),
            'database' => $database,
            'redis' => $redis,
            'appHost' => $this->attempt(fn () => $this->appHost($timeframe)),
            'horizon' => $this->probe(fn () => $this->horizon($timeframe)),
            'scheduler' => $this->probe(function (): array {
                $beat = Cache::get('operations:scheduler');

                return ['ok' => $beat === null ? null : $beat >= now()->subMinutes(2)->timestamp, 'beat' => $beat];
            }),
            'osm' => $this->attempt(fn () => Cache::remember('operations:osm:v1', 60, fn () => $this->probe($this->osm(...)))),
            'routing' => $this->probe($this->routing(...)),
            'openRouteService' => $this->attempt(fn () => $this->routingMetrics->read($timeframe)),
            'traffic' => $this->attempt(fn () => $this->traffic->read($timeframe)),
            'unmatched' => $this->attempt(fn () => $this->unmatched->read($timeframe)),
            'markerAt' => is_file($markerPath) ? filemtime($markerPath) : null,
            'hostConfigured' => $hostConfigured,
            'host' => $hostConfigured ? $this->attempt(fn () => $this->host->read($timeframe)) : null,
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

    /** @return array{at: int, cpu: int, memory: ?float, disk: ?float, memoryTotal: int, diskUsed: ?int, diskTotal: ?int, series: ?array}|null */
    private function appHost(Timeframe $timeframe): ?array
    {
        if (! config('pulse.enabled')) {
            return null;
        }
        $key = Str::slug(config('pulse.recorders.'.Servers::class.'.server_name'));
        $storage = app(Storage::class);
        $sample = $storage->values('system', [$key])->first();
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
            'memoryTotal' => $server['memory_total'],
            'diskUsed' => $disk['used'] ?? null,
            'diskTotal' => $disk['total'] ?? null,
            'series' => $this->attempt(function () use ($storage, $key, $server, $timeframe): array {
                $history = $storage->graph(['cpu', 'memory'], 'avg', $timeframe->pulseInterval())->get($key);

                return [
                    'cpu' => $history?->get('cpu')?->take(-$timeframe->buckets())->values()
                        ->map(fn (?float $value) => $value === null ? null : round($value, 1))->all() ?? [],
                    'memory' => $history?->get('memory')?->take(-$timeframe->buckets())->values()
                        ->map(fn (?float $used) => $used !== null && $server['memory_total'] > 0 ? round(100 * $used / $server['memory_total'], 1) : null)
                        ->all() ?? [],
                ];
            }),
        ];
    }

    /** @return array{ok: bool, state: string, workers: int, queues: array<string, int>, failed: ?int, activity: ?array<string, array{queued: int, processed: int}>} */
    private function horizon(Timeframe $timeframe): array
    {
        $masters = collect(app(MasterSupervisorRepository::class)->all());
        $workers = collect(app(SupervisorRepository::class)->all())->sum(fn ($supervisor) => array_sum((array) $supervisor->processes));
        $queues = [];
        $keys = [];
        foreach (config('horizon.defaults') as $supervisor) {
            foreach ($supervisor['queue'] as $queue) {
                $queues[$queue] = Queue::connection($supervisor['connection'])->pendingSize($queue);
                $keys[$queue] = $supervisor['connection'].':'.$queue;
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
            'activity' => $this->attempt(fn () => $this->queueActivity($keys, $timeframe)),
            // Horizon stores failure times as negative Unix scores. Its public count uses the entire retention period.
            'failed' => $this->attempt(fn () => Redis::connection('horizon')->zcount(
                'recent_failed_jobs', '-inf', -now()->subMinutes($timeframe->value)->timestamp
            )),
        ];
    }

    /**
     * @param  array<string, string>  $keys
     * @return array<string, array{queued: int, processed: int}>|null
     */
    private function queueActivity(array $keys, Timeframe $timeframe): ?array
    {
        $recorder = config('pulse.recorders.'.Queues::class);
        if (! config('pulse.enabled') || ! $recorder['enabled'] || $recorder['sample_rate'] < 1) {
            return null;
        }

        $history = app(Storage::class)->graph(['queued', 'processed'], 'count', $timeframe->pulseInterval());
        $activity = [];
        foreach ($keys as $queue => $key) {
            foreach (['queued', 'processed'] as $type) {
                $activity[$queue][$type] = (int) $history->get($key)?->get($type)?->take(-$timeframe->buckets())->sum();
            }
        }

        return $activity;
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

        $table = $model->getTable();
        $inventory = $connection->table($table);
        // The published view guarantees ALPR. Filtering it prevents an index-only scan on published_at.
        if ($table !== 'osm_current.application_alpr_nodes') {
            $inventory->where('surveillance_type', 'ALPR');
        }

        $data = $inventory->selectRaw('count(*) as nodes, max(last_synced_at) as last_synced_at')->first();

        return ['ok' => $data->nodes > 0, 'nodes' => (int) $data->nodes, 'syncedAt' => $data->last_synced_at ? Carbon::parse($data->last_synced_at)->timestamp : null];
    }

    /** @return array{ok: ?bool, state: string} */
    private function routing(): array
    {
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
