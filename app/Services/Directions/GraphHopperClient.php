<?php

namespace App\Services\Directions;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

class GraphHopperClient implements DirectionsProvider
{
    public function name(): string
    {
        return 'graphhopper';
    }

    /**
     * @param  array<int, array{longitude: float, latitude: float, heading?: float, road_hint?: string}>  $coordinates
     * @param  array{type: string, coordinates: array<int, mixed>}  $exclusionZone
     * @return array{coordinates: array<int, array<int, float>>, distance: float|null, duration: float|null, maneuvers: array<int, array<string, mixed>>}
     */
    public function route(array $coordinates, array $exclusionZone, bool $continueStraight = true): array
    {
        return $this->requestRoutes($coordinates, $exclusionZone, $continueStraight, false)[0];
    }

    /**
     * @param  array<int, array{longitude: float, latitude: float, heading?: float, road_hint?: string}>  $coordinates
     * @return list<array<string, mixed>>
     */
    public function navigationRoutes(array $coordinates, bool $continueStraight = true): array
    {
        return $this->requestRoutes($coordinates, [], count($coordinates) > 2 && $continueStraight, true);
    }

    /**
     * @param  array<int, array{longitude: float, latitude: float, heading?: float, road_hint?: string}>  $coordinates
     * @param  array<string, mixed>  $exclusionZone
     * @return list<array<string, mixed>>
     */
    private function requestRoutes(array $coordinates, array $exclusionZone, bool $continueStraight, bool $navigation): array
    {
        $startedAt = microtime(true);
        // GraphHopper only supports alternative paths for two points.
        $alternatives = $navigation && count($coordinates) === 2;
        $hasExclusionZone = ($exclusionZone['coordinates'] ?? []) !== [];
        $body = [
            'points' => array_map(
                fn (array $coordinate): array => [$coordinate['longitude'], $coordinate['latitude']],
                $coordinates,
            ),
            'profile' => config('services.graphhopper.profile'),
            'locale' => 'en',
            'instructions' => true,
            'calc_points' => true,
            'points_encoded' => false,
            'details' => $navigation ? ['time', 'distance', 'street_ref', 'street_name'] : ['time', 'distance'],
            'pass_through' => $continueStraight,
            'timeout_ms' => (int) config('services.graphhopper.route_timeout_milliseconds'),
        ];

        if ($alternatives) {
            $body['algorithm'] = 'alternative_route';
            $body['alternative_route.max_paths'] = 3;
        }

        if (isset($coordinates[0]['heading'])) {
            $body['headings'] = [$coordinates[0]['heading']];
        } elseif (isset($coordinates[0]['road_hint']) && trim($coordinates[0]['road_hint']) !== '') {
            $body['point_hints'] = array_map(
                fn (array $coordinate): string => trim($coordinate['road_hint'] ?? ''),
                $coordinates,
            );
        }

        if ($hasExclusionZone) {
            $body['ch.disable'] = true;
            $body['custom_model'] = $this->customModel($exclusionZone);
        }

        Log::info('GraphHopper directions request started.', [
            'waypoint_count' => max(0, count($coordinates) - 2),
            'has_exclusion_zone' => $hasExclusionZone,
            'avoid_polygon_count' => count($exclusionZone['coordinates'] ?? []),
            'continue_straight' => $continueStraight,
            'timeout_seconds' => (int) config('services.graphhopper.timeout_seconds'),
        ]);

        try {
            $response = Http::acceptJson()
                ->withToken((string) config('services.graphhopper.token'))
                ->connectTimeout((int) config('services.graphhopper.connect_timeout_seconds'))
                ->timeout((int) config('services.graphhopper.timeout_seconds'))
                ->retry(
                    [100, 300],
                    when: fn (Throwable $exception): bool => $exception instanceof ConnectionException
                        || ($exception instanceof RequestException && $exception->response->serverError()),
                    throw: false,
                )
                ->post(rtrim((string) config('services.graphhopper.url'), '/').'/route', $body);
        } catch (Throwable $exception) {
            Log::error('GraphHopper directions request threw an exception.', [
                'has_exclusion_zone' => $hasExclusionZone,
                'elapsed_ms' => $this->elapsedMilliseconds($startedAt),
                'exception_type' => $exception::class,
            ]);

            if ($exception instanceof ConnectionException) {
                throw GraphHopperException::connection();
            }

            throw GraphHopperException::requestException();
        }

        $responseData = $response->json();
        $responseData = is_array($responseData) ? $responseData : [];
        $responseLogContext = [
            'status' => $response->status(),
            'successful' => $response->successful(),
            'has_exclusion_zone' => $hasExclusionZone,
            'elapsed_ms' => $this->elapsedMilliseconds($startedAt),
        ];

        if (! $response->successful()) {
            $errorContext = array_merge($responseLogContext, [
                'hint_count' => count(Arr::wrap($responseData['hints'] ?? null)),
            ]);

            if ($response->serverError()) {
                Log::error('GraphHopper directions response failed.', $errorContext);
            } else {
                Log::warning('GraphHopper directions response failed.', $errorContext);
            }

            throw GraphHopperException::response($response->status());
        }

        $paths = $responseData['paths'] ?? [];
        if (! is_array($paths) || ! is_array($paths[0] ?? null)) {
            throw GraphHopperException::invalidResponse();
        }

        $route = $this->normalize($paths[0], $navigation);
        $routes = [$route];
        if ($alternatives) {
            foreach (array_slice($paths, 1, 2) as $path) {
                if (is_array($path)) {
                    $routes[] = $this->normalize($path, true);
                }
            }
        }

        Log::info('GraphHopper directions response normalized.', array_merge($responseLogContext, [
            'coordinate_count' => count($route['coordinates']),
            'distance_meters' => $route['distance'],
            'duration_seconds' => $route['duration'],
        ]));

        return $routes;
    }

    /**
     * @param  array{type: string, coordinates: array<int, mixed>}  $exclusionZone
     * @return array{priority: array<int, array{if: string, multiply_by: string}>, areas: array{type: string, features: array<int, array<string, mixed>>}}
     */
    private function customModel(array $exclusionZone): array
    {
        $polygons = $exclusionZone['coordinates'] ?? [];

        $features = array_map(
            fn (array $polygon, int $index): array => [
                'type' => 'Feature',
                'id' => 'avoid_area_'.$index,
                'properties' => (object) [],
                'geometry' => [
                    'type' => 'Polygon',
                    'coordinates' => $polygon,
                ],
            ],
            $polygons,
            array_keys($polygons),
        );

        return [
            'priority' => [[
                'if' => collect(array_keys($polygons))
                    ->map(fn (int $index): string => 'in_avoid_area_'.$index)
                    ->implode(' || '),
                'multiply_by' => '0',
            ]],
            'areas' => [
                'type' => 'FeatureCollection',
                'features' => $features,
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $path
     * @return array{coordinates: array<int, array<int, float>>, distance: float|null, duration: float|null, maneuvers: array<int, array<string, mixed>>}
     */
    private function normalize(array $path, bool $navigation): array
    {
        $coordinates = Arr::get($path, 'points.coordinates', []);

        if (! is_array($coordinates)) {
            throw GraphHopperException::invalidResponse();
        }

        $coordinates = array_values(array_map(
            fn (array $coordinate): array => [(float) $coordinate[0], (float) $coordinate[1]],
            array_filter($coordinates, fn ($coordinate): bool => is_array($coordinate) && count($coordinate) >= 2),
        ));

        if (count($coordinates) < 2) {
            throw GraphHopperException::invalidResponse();
        }

        return [
            ...$navigation ? ['main_roads' => $this->mainRoads($path)] : [],
            'coordinates' => $coordinates,
            'distance' => is_numeric($path['distance'] ?? null) ? (float) $path['distance'] : null,
            'duration' => is_numeric($path['time'] ?? null) ? (float) $path['time'] / 1000 : null,
            'maneuvers' => $this->normalizeManeuvers($path['instructions'] ?? [], $coordinates),
            ...isset($path['snapped_waypoints']['coordinates'])
                ? ['snapped_waypoints' => $path['snapped_waypoints']['coordinates']] : [],
            ...is_array($path['details']['time'] ?? null)
                ? ['timing_segments' => $this->normalizeTimingSegments($path['details']['time'])] : [],
        ];
    }

    /**
     * @param  array<string, mixed>  $path
     * @return list<string>
     */
    private function mainRoads(array $path): array
    {
        $details = $path['details'] ?? [];
        $refs = array_column(Arr::wrap($details['street_ref'] ?? null), 2, 0);
        $names = array_column(Arr::wrap($details['street_name'] ?? null), 2, 0);
        $distances = [];
        $ref = $name = null;

        // Detail ranges start at geometry indices. Null explicitly ends a road.
        foreach (Arr::wrap($details['distance'] ?? null) as $edge) {
            if (! is_array($edge) || ! is_int($edge[0] ?? null) || ! is_numeric($edge[2] ?? null) || $edge[2] <= 0) {
                continue;
            }

            $index = $edge[0];
            if (array_key_exists($index, $refs)) {
                $ref = $refs[$index];
            }
            if (array_key_exists($index, $names)) {
                $name = $names[$index];
            }

            $road = is_string($ref) && trim($ref) !== '' ? explode(',', $ref)[0] : $name;
            if (is_string($road) && trim($road) !== '') {
                $road = trim($road);
                $distances[$road] = ($distances[$road] ?? 0) + $edge[2];
            }
        }

        arsort($distances);

        return array_map('strval', array_slice(array_keys($distances), 0, 3));
    }

    /**
     * @param  array<int, mixed>  $segments
     * @return array<int, array{way_points: array{int, int}, duration: float}>
     */
    private function normalizeTimingSegments(array $segments): array
    {
        return array_values(array_map(
            fn (array $segment): array => [
                'way_points' => [(int) $segment[0], (int) $segment[1]],
                'duration' => (float) $segment[2] / 1000,
            ],
            array_filter($segments, fn ($segment): bool => is_array($segment)
                && count($segment) === 3
                && filter_var($segment[0], FILTER_VALIDATE_INT) !== false
                && filter_var($segment[1], FILTER_VALIDATE_INT) !== false
                && is_numeric($segment[2]) && is_finite((float) $segment[2])
                && $segment[0] >= 0 && $segment[1] > $segment[0] && $segment[2] >= 0),
        ));
    }

    /**
     * @param  array<int, mixed>  $instructions
     * @param  array<int, array<int, float>>  $coordinates
     * @return array<int, array<string, mixed>>
     */
    private function normalizeManeuvers(array $instructions, array $coordinates): array
    {
        $maneuvers = [];

        foreach ($instructions as $index => $instruction) {
            if (! is_array($instruction)) {
                continue;
            }

            $wayPoints = array_values(array_map(
                fn ($wayPoint): int => (int) $wayPoint,
                array_filter(
                    Arr::wrap($instruction['interval'] ?? []),
                    fn ($wayPoint): bool => is_numeric($wayPoint),
                ),
            ));
            $coordinateIndex = $wayPoints[0] ?? 0;

            $maneuvers[] = array_filter([
                'instruction' => (string) ($instruction['text'] ?? ''),
                'distance' => is_numeric($instruction['distance'] ?? null)
                    ? (float) $instruction['distance']
                    : null,
                'duration' => is_numeric($instruction['time'] ?? null)
                    ? (float) $instruction['time'] / 1000
                    : null,
                'type' => $this->maneuverType($instruction, $index),
                'way_points' => $wayPoints,
                'name' => isset($instruction['street_name']) ? (string) $instruction['street_name'] : null,
                'exit_number' => is_numeric($instruction['exit_number'] ?? null)
                    ? (int) $instruction['exit_number']
                    : null,
                'maneuver' => isset($coordinates[$coordinateIndex])
                    ? ['location' => $coordinates[$coordinateIndex]]
                    : null,
            ], fn ($value): bool => $value !== null);
        }

        return $maneuvers;
    }

    /**
     * @param  array<string, mixed>  $instruction
     */
    private function maneuverType(array $instruction, int $index): int
    {
        if ($index === 0) {
            return 11;
        }

        return match ((int) ($instruction['sign'] ?? 0)) {
            -7 => 12,
            -3 => 2,
            -2 => 0,
            -1 => 4,
            1 => 5,
            2 => 1,
            3 => 3,
            4, 5 => 10,
            6 => 7,
            7 => 13,
            default => 6,
        };
    }

    private function elapsedMilliseconds(float $startedAt): int
    {
        return (int) round((microtime(true) - $startedAt) * 1000);
    }
}
