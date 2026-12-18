<?php

namespace App\Services\Operations;

use Illuminate\Http\Client\Events\ConnectionFailed;
use Illuminate\Http\Client\Events\ResponseReceived;
use Illuminate\Support\Collection;
use Laravel\Pulse\Contracts\Storage;
use Laravel\Pulse\Pulse;

class RoutingMetrics
{
    private const TYPE = 'daf_routing';

    /** @var list<class-string> */
    public array $listen = [ResponseReceived::class, ConnectionFailed::class];

    public function __construct(private Pulse $pulse) {}

    public function selection(string $outcome): void
    {
        if (config('pulse.enabled')) {
            $this->pulse->rescue(fn () => $this->pulse->record(self::TYPE, $outcome)->count()->onlyBuckets());
        }
    }

    public function record(ResponseReceived|ConnectionFailed $event): void
    {
        if (! str_starts_with($event->request->url(), 'https://api.heigit.org/openrouteservice/v2/directions/')) {
            return;
        }

        $outcome = match (true) {
            $event instanceof ConnectionFailed => 'unavailable',
            $event->response->successful() => 'available',
            $event->response->serverError(), in_array($event->response->status(), [401, 403, 408, 429], true) => 'unavailable',
            default => null,
        };
        if ($outcome !== null) {
            $this->pulse->record(self::TYPE, $outcome)->count()->onlyBuckets();
        }
    }

    /** @return array{requests: int, failures: int, rejections: int, available: int, unavailable: int, buckets: list<?float>}|null */
    public function read(Timeframe $timeframe = Timeframe::OneHour): ?array
    {
        if (! config('pulse.enabled')) {
            return null;
        }

        $series = app(Storage::class)->graph([self::TYPE], 'count', $timeframe->pulseInterval())
            ->map(fn (Collection $types) => $types->get(self::TYPE)->take(-$timeframe->buckets())->values());
        $counts = $series->map(fn (Collection $values) => (int) $values->sum());
        $failures = $counts->get('failure', 0);
        $rejections = $counts->get('rejected', 0);

        return [
            'requests' => $counts->get('graphhopper', 0) + $failures + $rejections,
            'failures' => $failures,
            'rejections' => $rejections,
            'available' => $counts->get('available', 0),
            'unavailable' => $counts->get('unavailable', 0),
            'buckets' => array_map(static function (int $index) use ($series): ?float {
                $ok = (int) ($series['available'][$index] ?? 0);
                $failed = (int) ($series['unavailable'][$index] ?? 0);

                return $ok + $failed > 0 ? 100 * $ok / ($ok + $failed) : null;
            }, range(0, $timeframe->buckets() - 1)),
        ];
    }
}
