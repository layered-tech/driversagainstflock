<?php

namespace App\Services\Operations;

use App\Models\ApiLog;
use Illuminate\Support\Facades\Cache;

class ApiTraffic
{
    /**
     * @return array{
     *     at: int, p95: ?int,
     *     buckets: list<array{requests: int, duration: int, clientErrors: int, serverErrors: int}>,
     *     endpoints: list<array{label: string, requests: int, average: int, clientErrors: int, errors: int}>
     * }
     */
    public function read(Timeframe $timeframe): array
    {
        return Cache::remember("operations:traffic:v2:{$timeframe->value}", 10, function () use ($timeframe): array {
            $now = now()->startOfSecond();
            $buckets = array_fill(0, $timeframe->buckets(), ['requests' => 0, 'duration' => 0, 'clientErrors' => 0, 'serverErrors' => 0]);
            $endpoints = [];
            $p95 = null;
            $rows = ApiLog::query()->toBase()
                ->where('created_at', '>', $now->copy()->subMinutes($timeframe->value))
                ->where('created_at', '<=', $now)
                ->selectRaw(<<<'SQL'
                    FLOOR(EXTRACT(EPOCH FROM (?::timestamp - created_at)) / ?) AS bucket,
                    CASE
                        WHEN request_path LIKE 'api/%directions' THEN 'Directions'
                        WHEN request_path LIKE 'api/%road-corridor%' THEN 'Road corridors'
                        WHEN request_path LIKE 'api/%areas%' OR request_path = 'api/v1/area-devices' THEN 'Areas'
                        WHEN request_path LIKE 'api/search%' OR request_path IN ('api/place', 'api/locality-boundary') THEN 'Search'
                        WHEN request_path = 'api/v1/police-alerts' THEN 'Police alerts'
                        WHEN request_path = 'api/v1/speed-limit' THEN 'Speed limits'
                        WHEN request_path = 'api/v1/fuel-prices/state-averages' THEN 'Fuel prices'
                        WHEN request_path = 'api/v1/electronic-horizon/alpr' THEN 'Electronic horizon'
                        WHEN request_path IN ('api/markers', 'api/v1/hotlist', 'api/v1/osm/published-nodes', 'api/v1/alpr-presence-reports') THEN 'Camera data'
                        ELSE 'Other'
                    END AS category,
                    COUNT(*) AS requests, SUM(elapsed_ms) AS duration,
                    COUNT(*) FILTER (WHERE status BETWEEN 400 AND 499) AS client_errors,
                    COUNT(*) FILTER (WHERE status >= 500) AS server_errors,
                    PERCENTILE_DISC(0.95) WITHIN GROUP (ORDER BY elapsed_ms) AS p95
                    SQL, [$now, $timeframe->bucketMinutes() * 60])
                ->groupByRaw('GROUPING SETS ((bucket), (category), ())')->get();

            foreach ($rows as $row) {
                if ($row->bucket !== null) {
                    $buckets[count($buckets) - 1 - (int) $row->bucket] = [
                        'requests' => (int) $row->requests,
                        'duration' => (int) $row->duration,
                        'clientErrors' => (int) $row->client_errors,
                        'serverErrors' => (int) $row->server_errors,
                    ];
                } elseif ($row->category !== null) {
                    $endpoints[] = [
                        'label' => $row->category,
                        'requests' => (int) $row->requests,
                        'average' => (int) round($row->duration / $row->requests),
                        'clientErrors' => (int) $row->client_errors,
                        'errors' => (int) $row->server_errors,
                    ];
                } else {
                    $p95 = $row->p95;
                }
            }

            return [
                'at' => $now->timestamp,
                'p95' => $p95,
                'buckets' => $buckets,
                'endpoints' => collect($endpoints)->sortByDesc('requests')->values()->all(),
            ];
        });
    }
}
