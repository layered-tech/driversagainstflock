<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Repositories\MapRepository;
use App\Services\MarkerFileCache;
use App\Support\MarkerBounds;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class MarkersController extends Controller implements HasMiddleware
{
    private const CACHE_SECONDS = 60;

    private const LEGACY_REDUCTIONS = 3;

    public function __construct(
        private readonly MapRepository $markerRepository,
        private readonly MarkerFileCache $markerFileCache,
    ) {}

    public static function middleware(): array
    {
        return [
            new Middleware('throttle:markers'),
        ];
    }

    public function __invoke(Request $request): array|JsonResponse|BinaryFileResponse
    {
        if (! $request->hasAny(['sw_lng', 'sw_lat', 'ne_lng', 'ne_lat', 'mode'])) {
            $geoJson = $request->query('format') === 'geojson';
            $response = response()->file($this->markerFileCache->getOrCreatePath($geoJson), [
                'Content-Type' => $geoJson ? 'application/geo+json' : 'application/json',
                'Cache-Control' => 'public, max-age=300',
            ]);
            $response->isNotModified($request);

            return $response;
        }

        $validator = Validator::make($request->query(), [
            'sw_lng' => ['required', 'numeric', 'between:-180,180'],
            'sw_lat' => ['required', 'numeric', 'between:-90,90'],
            'ne_lng' => ['required', 'numeric', 'between:-180,180'],
            'ne_lat' => ['required', 'numeric', 'between:-90,90'],
            'mode' => ['sometimes', 'string', 'in:driving,browsing'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'Valid marker viewport bounds are required.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $input = $validator->validated();
        $requested = new MarkerBounds(
            (float) $input['sw_lng'], (float) $input['sw_lat'],
            (float) $input['ne_lng'], (float) $input['ne_lat'],
        );
        if ($requested->south > $requested->north) {
            return response()->json(['errors' => ['bounds' => ['Invalid latitude range.']]], 422);
        }

        $mode = $input['mode'] ?? null;
        $miles = $mode === 'driving' ? 20 : 30;
        $bounds = $mode === 'browsing' ? $requested : $requested->limitedTo($miles);
        $reductions = isset($input['mode']) ? 0 : self::LEGACY_REDUCTIONS;

        for ($attempt = 0; $attempt <= $reductions; $attempt++) {
            $grid = $bounds->grid();
            $inventory = null;
            if ($grid != $bounds && $grid->limitedTo($miles) == $grid) {
                $inventory = $this->inventory($grid);
            }
            $inventory ??= $this->inventory($bounds);

            if ($inventory !== null) {
                return [
                    'points' => array_values(array_filter($inventory['points'], fn (array $point): bool => $bounds->contains(...$point['location']))),
                    'bounds' => $bounds->coordinates(),
                    'reduced' => $bounds != $requested,
                    'read_at_ms' => $inventory['read_at_ms'],
                    'age_ms' => now()->getTimestampMs() - $inventory['read_at_ms'],
                ];
            }

            $bounds = $bounds->halfSize();
        }

        return response()->json([
            'code' => 'marker_area_too_dense',
            'message' => 'Request a smaller area to load all cameras.',
        ], 422);
    }

    /** @return array{points: list<array>, read_at_ms: int}|null */
    private function inventory(MarkerBounds $bounds): ?array
    {
        $key = 'markers:v5:'.hash('sha256', json_encode($bounds->coordinates(), JSON_THROW_ON_ERROR));
        $cached = Cache::get($key);
        if ($cached !== null) {
            return json_decode($cached, true, flags: JSON_THROW_ON_ERROR);
        }

        $started = now();
        $data = $this->markerRepository->getPoints($bounds->west, $bounds->south, $bounds->east, $bounds->north);
        if ($data === null) {
            return null;
        }

        $data['read_at_ms'] = $started->getTimestampMs();
        Cache::put($key, json_encode($data, JSON_THROW_ON_ERROR), $started->addSeconds(self::CACHE_SECONDS));

        return $data;
    }
}
