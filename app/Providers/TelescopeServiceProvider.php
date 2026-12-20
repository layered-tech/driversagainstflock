<?php

namespace App\Providers;

use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;
use Laravel\Telescope\IncomingEntry;
use Laravel\Telescope\Telescope;
use Laravel\Telescope\TelescopeApplicationServiceProvider;

class TelescopeServiceProvider extends TelescopeApplicationServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->hideSensitiveRequestDetails();

        $isLocal = $this->app->environment('local');

        Telescope::filter(function (IncomingEntry $entry) use ($isLocal): bool {
            $request = request();
            if ($request->is('api/v1/areas', 'api/v1/areas/*', 'api/v1/area-devices')) {
                return false;
            }

            if ($request->is('api/v1/mobile-users') || preg_match('/\A(?:\d+\|)?mobile_/', $request->bearerToken() ?? '')) {
                // Related queries and outbound requests can contain the original credentials and coordinates.
                if (! $entry->isRequest()) {
                    return false;
                }

                $this->redactMobileRequest($entry, $request);

                return true;
            }

            return $isLocal ||
                   $entry->isReportableException() ||
                   $entry->isFailedRequest() ||
                   $entry->isFailedJob() ||
                   $entry->isScheduledTask() ||
                   $entry->hasMonitoredTag();
        });
    }

    private function redactMobileRequest(IncomingEntry $entry, Request $request): void
    {
        $content = $entry->content;
        $payload = $content['payload'] ?? [];
        $response = $content['response'] ?? [];
        $entry->content = [
            ...Arr::only($content, ['method', 'controller_action', 'middleware', 'response_status', 'duration', 'memory', 'user']),
            'uri' => '/'.($request->route()?->uri() ?? '[REDACTED]'),
            'ip_address' => '[REDACTED]',
            'headers' => array_filter(
                Arr::only($content['headers'] ?? [], ['accept', 'content-type']),
                static fn (mixed $value): bool => $value === 'application/json',
            ),
            'response_headers' => array_filter(
                Arr::only($content['response_headers'] ?? [], ['x-ratelimit-limit', 'x-ratelimit-remaining', 'retry-after']),
                is_numeric(...),
            ),
            'session' => [],
            'payload' => $request->is('api/v1/mobile-users') && $entry->user?->is_anonymous
                ? $entry->user->only(['app', 'platform'])
                : array_filter(
                    Arr::only(is_array($payload) ? $payload : [], ['show_zone', 'continue_straight', 'presence']),
                    is_bool(...),
                ),
            'response' => is_bool($response['ok'] ?? null) ? ['ok' => $response['ok']] : '[REDACTED]',
        ];
    }

    /**
     * Prevent sensitive request details from being logged by Telescope.
     */
    protected function hideSensitiveRequestDetails(): void
    {
        Telescope::hideRequestParameters(['code', 'state', 'osm_message_token', 'subject', 'body', 'osm_edit_token', 'osm_edit_oauth', 'osm_oauth']);

        if ($this->app->environment('local')) {
            return;
        }

        Telescope::hideRequestParameters(['_token']);

        Telescope::hideRequestHeaders([
            'cookie',
            'x-csrf-token',
            'x-xsrf-token',
        ]);
    }

    /**
     * Register the Telescope gate.
     *
     * This gate determines who can access Telescope in non-local environments.
     */
    protected function gate(): void
    {
        Gate::define('viewTelescope', function ($user) {
            return in_array($user->email, [
                'pfeifer.christopher@gmail.com',
            ]);
        });
    }
}
