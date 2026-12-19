<?php

namespace App\Services\Operations;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class MobileUsage
{
    public const SERVICES = [
        'api/markers' => 'markers',
        'api/search/autocomplete' => 'autocomplete',
        'api/search' => 'search',
        'api/place/{placeId}' => 'place-details',
        'api/locality-boundary' => 'locality-boundaries',
        'api/directions' => 'directions',
        'api/v1/directions' => 'directions',
        'api/v1/fuel-prices/state-averages' => 'fuel-prices',
        'api/v1/hotlist' => 'hotlist',
        'api/v1/speed-limit' => 'speed-limits',
        'api/v2/road-corridor-manifest' => 'road-manifests',
        'api/v2/road-corridor-tiles/{tile}' => 'road-tile-links',
        'api/v1/road-corridor' => 'road-corridors',
        'api/v1/police-alerts' => 'police-alerts',
        'api/v1/electronic-horizon/alpr' => 'electronic-horizon',
    ];

    private const PAGE_SIZE = 10;

    public static function earliestDay(): string
    {
        return now('UTC')->subDays(89)->toDateString();
    }

    public function prune(): int
    {
        return DB::table('mobile_service_usage')->where('usage_date', '<', self::earliestDay())->delete();
    }

    public function record(string $day, int $userId, string $route, int $status): void
    {
        DB::table('mobile_service_usage')->upsert([
            'usage_date' => $day,
            'user_id' => $userId,
            'service' => self::SERVICES[$route],
            'requests' => 1,
            'errors' => (int) ($status >= 400),
        ], ['usage_date', 'user_id', 'service'], [
            'requests' => DB::raw('mobile_service_usage.requests + excluded.requests'),
            'errors' => DB::raw('mobile_service_usage.errors + excluded.errors'),
        ]);
    }

    /**
     * @param  array{date?: string, app?: string, user_id?: numeric-string, service?: string, page?: numeric-string}  $filters
     * @return array<string, mixed>
     */
    public function read(array $filters): array
    {
        $now = now('UTC');
        $day = $filters['date'] ?? $now->toDateString();
        $service = $filters['service'] ?? null;
        $usage = DB::table('mobile_service_usage as usage')
            ->join('users', 'users.id', '=', 'usage.user_id')
            ->where('usage.usage_date', $day)
            ->where('users.is_anonymous', true);

        if (isset($filters['app'])) {
            $usage->where('users.app', $filters['app']);
        }
        if (isset($filters['user_id'])) {
            $usage->where('usage.user_id', $filters['user_id']);
        }

        // Grouping sets count a user active in several services only once in the daily total.
        $groups = (clone $usage)->selectRaw('usage.service, count(distinct usage.user_id) as users,
            sum(usage.requests) as requests, sum(usage.errors) as errors')
            ->groupByRaw('grouping sets ((usage.service), ())')
            ->orderByDesc('requests')->orderBy('usage.service')->get();

        $totals = $groups->firstWhere('service', $service);
        $userCount = (int) ($totals->users ?? 0);
        $pages = max(1, (int) ceil($userCount / self::PAGE_SIZE));
        $page = min((int) ($filters['page'] ?? 1), $pages);
        if ($service !== null) {
            $usage->where('usage.service', $service);
        }

        $users = $usage->select('usage.user_id', 'users.app', 'users.platform')
            ->selectRaw('sum(usage.requests) as requests, sum(usage.errors) as errors')
            ->groupBy('usage.user_id', 'users.app', 'users.platform')
            ->orderByDesc('requests')->orderBy('usage.user_id')
            ->forPage($page, self::PAGE_SIZE)->get();

        return [
            'at' => $now->timestamp,
            'today' => $now->toDateString(),
            'earliest' => self::earliestDay(),
            'date' => $day,
            'page' => $page,
            'pages' => $pages,
            'totals' => [
                'users' => $userCount,
                'requests' => (int) ($totals->requests ?? 0),
                'errors' => (int) ($totals->errors ?? 0),
            ],
            'services' => $groups->whereNotNull('service')->values()->map(static fn (object $row): array => [
                'key' => $row->service,
                'label' => Str::ucfirst(str_replace('-', ' ', $row->service)),
                'users' => (int) $row->users,
                'requests' => (int) $row->requests,
                'errors' => (int) $row->errors,
            ])->all(),
            'users' => $users->map(static fn (object $row): array => [
                'id' => (int) $row->user_id,
                'app' => $row->app,
                'platform' => $row->platform,
                'requests' => (int) $row->requests,
                'errors' => (int) $row->errors,
            ])->all(),
        ];
    }
}
