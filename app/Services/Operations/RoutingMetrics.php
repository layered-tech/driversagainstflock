<?php

namespace App\Services\Operations;

use Carbon\CarbonInterval;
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

    /** @return array{primary: bool, requests: int, failures: int, bypasses: int, available: int, unavailable: int, minutes: list<?int>}|null */
    public function read(): ?array
    {
        if (! config('pulse.enabled')) {
            return null;
        }

        $series = app(Storage::class)->graph([self::TYPE], 'count', CarbonInterval::hour())
            ->map(fn (Collection $types) => $types->get(self::TYPE)->values());
        $counts = $series->map(fn (Collection $minutes) => (int) $minutes->sum());
        $failures = $counts->get('failure', 0);
        $bypasses = $counts->get('circuit', 0);

        return [
            'primary' => config('directions.provider') !== 'graphhopper',
            'requests' => $counts->get('graphhopper', 0) + $failures + $bypasses,
            'failures' => $failures,
            'bypasses' => $bypasses,
            'available' => $counts->get('available', 0),
            'unavailable' => $counts->get('unavailable', 0),
            'minutes' => array_map(static function (int $index) use ($series): ?int {
                $ok = (int) ($series['available'][$index] ?? 0);
                $failed = (int) ($series['unavailable'][$index] ?? 0);

                return $ok + $failed > 0 ? (int) round(100 * $ok / ($ok + $failed)) : null;
            }, range(0, 59)),
        ];
    }
}
