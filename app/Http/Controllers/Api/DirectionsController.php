<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\OsmNode;
use App\Services\Directions\DirectionsException;
use App\Services\Directions\DirectionsProvider;
use App\Services\Directions\DirectionsRouter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class DirectionsController extends Controller
{
    public function __invoke(Request $request, DirectionsRouter $router): JsonResponse
    {
        Log::withContext([
            'directions_request_id' => (string) Str::uuid(),
            'directions_endpoint' => 'api.directions',
        ]);

        $request->validate([
            'currentPosition' => ['required', 'array', 'size:2'],
            'resultPosition' => ['required', 'array', 'size:2'],
            'currentPosition.0' => ['required', 'numeric', 'between:-180,180'],
            'currentPosition.1' => ['required', 'numeric', 'between:-90,90'],
            'resultPosition.0' => ['required', 'numeric', 'between:-180,180'],
            'resultPosition.1' => ['required', 'numeric', 'between:-90,90'],
        ]);

        $positions = [$request->input('currentPosition'), $request->input('resultPosition')];
        $points = array_map(fn (array $position): array => [
            'longitude' => (float) $position[0],
            'latitude' => (float) $position[1],
        ], $positions);

        $avoidNodes = OsmNode::query()
            ->select(['id', 'osm_id'])
            ->selectRaw('ST_AsGeoJSON(ST_Buffer(location::geography, ?)::geometry) AS geojson', [35])
            ->nearRoute($positions, 5000)
            ->get();

        $polygons = $avoidNodes->map(fn (OsmNode $node) => json_decode($node->geojson, true)['coordinates'] ?? null)
            ->filter()->values()->all();
        $avoidedNodeIds = $avoidNodes->pluck('osm_id')->filter()->unique()->values()->all();

        try {
            [$direct, $ideal] = $router->withFallback(function (DirectionsProvider $provider) use ($points, $polygons): array {
                $direct = $provider->route($points, ['type' => 'MultiPolygon', 'coordinates' => []]);
                $ideal = $polygons ? $provider->route($points, ['type' => 'MultiPolygon', 'coordinates' => $polygons]) : null;

                return [$this->geoJson($direct), $ideal ? $this->geoJson($ideal) : null];
            });
        } catch (DirectionsException $exception) {
            return response()->json(['ok' => false, 'error' => $exception->getMessage()], $exception->status);
        }

        [$west, $south, $east, $north] = $direct['bbox'];

        return response()->json([
            'direct' => $direct,
            'ideal' => $ideal,
            'avoidedMarkerIds' => $avoidedNodeIds,
            'avoidedNodeIds' => $avoidedNodeIds,
            'bounds' => [[$west, $south], [$east, $north]],
        ]);
    }

    /**
     * @param  array{coordinates: array<int, array<int, float>>, distance: ?float, duration: ?float, maneuvers: array<int, array<string, mixed>>}  $route
     * @return array<string, mixed>
     */
    private function geoJson(array $route): array
    {
        $longitudes = array_column($route['coordinates'], 0);
        $latitudes = array_column($route['coordinates'], 1);
        $summary = ['distance' => $route['distance'], 'duration' => $route['duration']];

        return [
            'type' => 'FeatureCollection',
            'bbox' => [min($longitudes), min($latitudes), max($longitudes), max($latitudes)],
            'features' => [[
                'type' => 'Feature',
                'geometry' => ['type' => 'LineString', 'coordinates' => $route['coordinates']],
                'properties' => [
                    'summary' => $summary,
                    'segments' => [[...$summary, 'steps' => $route['maneuvers']]],
                    'way_points' => [0, count($route['coordinates']) - 1],
                ],
            ]],
        ];
    }
}
