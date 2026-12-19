<?php

namespace App\Providers;

use App\Jobs\DrainModerationSummaries;
use App\Jobs\ProcessModeration;
use App\Models\User;
use App\Services\PoliceAlerts\PoliceAlertsUnavailable;
use App\Support\NightwatchPrivacyRedactor;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Queue\Events\JobProcessing;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;
use Laravel\Nightwatch\Facades\Nightwatch;
use Laravel\Nightwatch\Records\QueuedJob;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        if (! $this->app->environment('production') && class_exists(\Laravel\Telescope\TelescopeServiceProvider::class)) {
            $this->app->register(\Laravel\Telescope\TelescopeServiceProvider::class);
            $this->app->register(TelescopeServiceProvider::class);
        }
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(NightwatchPrivacyRedactor $nightwatchPrivacyRedactor): void
    {
        Nightwatch::redactRequests($nightwatchPrivacyRedactor->redactRequest(...));
        Nightwatch::user(static fn (User $user): array => $user->is_anonymous
            ? ['name' => "Mobile User {$user->id}"]
            : ['name' => $user->name, 'username' => $user->email]);
        Nightwatch::redactOutgoingRequests($nightwatchPrivacyRedactor->redactOutgoingRequest(...));
        Nightwatch::redactExceptions($nightwatchPrivacyRedactor->redactException(...));
        Nightwatch::rejectQueuedJobs(fn (QueuedJob $job): bool => true);

        Queue::before(function (JobProcessing $event): void {
            if (in_array($event->job->resolveQueuedJobClass(), [ProcessModeration::class, DrainModerationSummaries::class], true)) {
                Nightwatch::dontSample();

                return;
            }

            Nightwatch::sample(rate: 1.0);
        });

        Vite::prefetch(concurrency: 3);

        Gate::before(function ($user, $ability) {
            if ($user->is_anonymous) {
                return false;
            }

            return $user->email === 'pfeifer.christopher@gmail.com' ? true : null;
        });

        RateLimiter::for('directions', function (Request $request): Limit|array {
            if ($user = $request->user('sanctum') ?? $request->user()) {
                return Limit::perDay(500)->by($user->id);
            }

            return [
                Limit::perHour(60)->by('hour:'.$request->ip()),
                Limit::perDay(500)->by($request->ip()),
            ];
        });

        RateLimiter::for('gas-prices', function (Request $request): Limit {
            return Limit::perMinute(60)->by($request->user()?->id ?? $request->ip());
        });

        RateLimiter::for('mobile-user-registration', function (Request $request): Limit {
            return Limit::perMinute(10)->by(hash_hmac('sha256', (string) $request->ip(), config('app.key')));
        });

        RateLimiter::for('area-device-registration', function (Request $request): Limit {
            return Limit::perMinute(10)->by($request->ip());
        });

        RateLimiter::for('area-requests', function (Request $request): Limit {
            return Limit::perMinute(60)->by($request->attributes->get('area_device')->id);
        });

        RateLimiter::for('hotlist', function (Request $request) {
            if ($user = $request->user('sanctum') ?? $request->user()) {
                return Limit::perMinute(100)->by($user->id);
            }

            return Limit::perMinute(100)->perHour(300)->by($request->ip());
        });

        RateLimiter::for('speed-limits', function (Request $request) {
            if ($user = $request->user('sanctum') ?? $request->user()) {
                return Limit::perMinute(120)->by($user->id);
            }

            return Limit::perMinute(60)->by($request->ip());
        });

        RateLimiter::for('road-corridors', function (Request $request) {
            if ($user = $request->user('sanctum') ?? $request->user()) {
                return Limit::perMinute(120)->by($user->id);
            }

            return Limit::perMinute(60)->by($request->ip());
        });

        RateLimiter::for('police-alerts', function (Request $request): Limit {
            $user = $request->user('sanctum') ?? $request->user();
            $limit = $user ? Limit::perMinute(60)->by($user->id) : Limit::perMinute(30)->by($request->ip());

            return $limit->response(
                static fn (Request $_request, array $headers): JsonResponse => (new PoliceAlertsUnavailable(max(1, (int) $headers['Retry-After'])))->toResponse($headers),
            );
        });

        RateLimiter::for('electronic-horizon', function (Request $request) {
            if ($user = $request->user('sanctum') ?? $request->user()) {
                return Limit::perMinute(60)->by($user->id);
            }

            return Limit::perMinute(30)->by($request->ip());
        });

        RateLimiter::for('markers', function (Request $request) {
            if ($user = $request->user('sanctum') ?? $request->user()) {
                return Limit::perMinute(120)->by($user->id);
            }

            return Limit::perMinute(45)->by($request->ip());
        });

        RateLimiter::for('alpr-presence-reports', function (Request $request): array {
            return [Limit::perMinute(30)->by('minute:'.$request->ip()),
                Limit::perHour(60)->by('hour:'.$request->ip())];
        });

        RateLimiter::for('osm-node-sync', function (Request $request) {
            return Limit::perMinute(10)->by($request->ip());
        });

        RateLimiter::for('searches', function (Request $request): Limit|array {
            if ($user = $request->user('sanctum') ?? $request->user()) {
                return Limit::perMinute(100)->by($user->id);
            }

            return [
                Limit::perMinute(100)->by('minute:'.$request->ip()),
                Limit::perHour(300)->by($request->ip()),
            ];
        });

        RateLimiter::for('autocomplete', function (Request $request) {
            if ($user = $request->user('sanctum') ?? $request->user()) {
                return Limit::perMinute(600)->by($user->id);
            }

            return Limit::perMinute(120)->by($request->ip());
        });
    }
}
