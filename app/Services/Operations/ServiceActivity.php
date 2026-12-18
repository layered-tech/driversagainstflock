<?php

namespace App\Services\Operations;

use Illuminate\Console\Events\ScheduledTaskStarting;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Http\Client\Events\RequestSending;
use Illuminate\Queue\Events\JobProcessing;
use Illuminate\Redis\Events\CommandExecuted;
use Illuminate\Support\Facades\Redis;
use Laravel\Pulse\Contracts\Storage;
use Laravel\Pulse\Pulse;

class ServiceActivity
{
    private const TYPE = 'daf_service_activity';

    private const SERVICES = ['database', 'redis', 'horizon', 'routing', 'osm', 'scheduler'];

    /** @var list<class-string> */
    public array $listen = [
        QueryExecuted::class,
        CommandExecuted::class,
        JobProcessing::class,
        RequestSending::class,
        ScheduledTaskStarting::class,
    ];

    public function __construct(private Pulse $pulse) {}

    public function register(): void
    {
        Redis::enableEvents();
    }

    public function record(QueryExecuted|CommandExecuted|JobProcessing|RequestSending|ScheduledTaskStarting $event): void
    {
        if (request()->routeIs('operations.*')) {
            return;
        }

        $service = match (true) {
            $event instanceof QueryExecuted => match ($event->connectionName) {
                config('database.default') => 'database',
                config('osm.reader.connection') => 'osm',
                default => null,
            },
            $event instanceof CommandExecuted && in_array($event->connectionName, ['default', 'cache'], true) => 'redis',
            $event instanceof JobProcessing && config("queue.connections.{$event->connectionName}.driver") === 'redis' => 'horizon',
            $event instanceof RequestSending && $event->request->url() === rtrim((string) config('services.graphhopper.url'), '/').'/route' => 'routing',
            $event instanceof ScheduledTaskStarting => 'scheduler',
            default => null,
        };

        if ($service !== null) {
            $this->pulse->record(self::TYPE, $service)->count()->onlyBuckets();
        }
    }

    /** @return array<string, int>|null */
    public function read(Timeframe $timeframe): ?array
    {
        if (! config('pulse.enabled')) {
            return null;
        }

        $history = app(Storage::class)->graph([self::TYPE], 'count', $timeframe->pulseInterval());
        $counts = [];
        foreach (self::SERVICES as $service) {
            $counts[$service] = (int) $history->get($service)?->get(self::TYPE)?->take(-$timeframe->buckets())->sum();
        }

        return $counts;
    }
}
