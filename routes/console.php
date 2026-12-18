<?php

use App\Console\Commands\ImportUnmatchedRequests;
use App\Console\Commands\RefreshMarkerFileCommand;
use App\Jobs\CheckAreaPushReceipts;
use App\Jobs\ProcessAreaAlerts;
use App\Jobs\ReconcileAlprPresenceReports;
use App\Models\ApiLog;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schedule;

Schedule::call(fn () => Cache::put('operations:scheduler', now()->timestamp, now()->addDay()))
    ->name('operations:heartbeat')->everyMinute();

Schedule::command(ImportUnmatchedRequests::class)->everyMinute()->withoutOverlapping(10);

Schedule::command(RefreshMarkerFileCommand::class)
    ->daily()
    ->withoutOverlapping();

Schedule::command('telescope:prune')->environments(['local', 'staging'])->daily();

Schedule::command('model:prune', ['--model' => [ApiLog::class]])
    ->dailyAt('03:15')
    ->withoutOverlapping();

foreach (config('moderation.schedules', []) as $kind => $settings) {
    if ($settings['enabled']) {
        $event = Schedule::command('moderation:process '.$kind)->cron($settings['cron'])->withoutOverlapping()->onOneServer();
        if (isset($settings['every_days'])) {
            $event->when(function () use ($settings): bool {
                $daysSinceEpoch = intdiv(now(config('app.schedule_timezone'))->startOfDay()->getTimestamp(), 86400);

                return $daysSinceEpoch % $settings['every_days'] === 0;
            });
        }
    }
}

Schedule::job(new ReconcileAlprPresenceReports)->everyFiveMinutes()->withoutOverlapping();

Schedule::command('horizon:snapshot')->everyFiveMinutes();

Schedule::job(new ProcessAreaAlerts)->everyMinute()->withoutOverlapping();
Schedule::job(new CheckAreaPushReceipts)->everyFiveMinutes()->withoutOverlapping();
