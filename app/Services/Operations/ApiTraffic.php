<?php

namespace App\Services\Operations;

use App\Models\ApiLog;
use Illuminate\Support\Facades\Cache;

class ApiTraffic
{
    /** @return array{at: int, minutes: list<array{requests: int, duration: int, clientErrors: int, serverErrors: int}>, endpoints: list<array{label: string, requests: int, errors: int}>} */
    public function read(): array
    {
        return Cache::remember('operations:traffic:v1', 10, function (): array {
            $now = now();
            $start = $now->copy()->startOfMinute()->subMinutes(59);
            $minutes = array_fill(0, 60, ['requests' => 0, 'duration' => 0, 'clientErrors' => 0, 'serverErrors' => 0]);
            $endpoints = [];
            $rows = ApiLog::query()->toBase()
                ->whereBetween('created_at', [$start, $now])
                ->selectRaw(<<<'SQL'
                    EXTRACT(EPOCH FROM date_trunc('minute', created_at))::bigint AS minute,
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
                    COUNT(*) FILTER (WHERE status >= 500) AS server_errors
                    SQL)
                ->groupBy('minute', 'category')->get();

            foreach ($rows as $row) {
                $index = intdiv($row->minute - $start->timestamp, 60);
                $minutes[$index]['requests'] += $row->requests;
                $minutes[$index]['duration'] += $row->duration;
                $minutes[$index]['clientErrors'] += $row->client_errors;
                $minutes[$index]['serverErrors'] += $row->server_errors;
                $endpoints[$row->category] ??= ['label' => $row->category, 'requests' => 0, 'errors' => 0];
                $endpoints[$row->category]['requests'] += $row->requests;
                $endpoints[$row->category]['errors'] += $row->server_errors;
            }

            return [
                'at' => $now->timestamp,
                'minutes' => $minutes,
                'endpoints' => collect($endpoints)->sortByDesc('requests')->values()->all(),
            ];
        });
    }
}
