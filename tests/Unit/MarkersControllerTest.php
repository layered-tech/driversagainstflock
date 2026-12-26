<?php

use App\Http\Controllers\Api\MarkersController;
use App\Repositories\MapRepository;
use App\Services\MarkerFileCache;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Tests\TestCase;

uses(TestCase::class);

it('serves the cached Mapbox overview without a live query and honors revalidation', function (): void {
    $path = storage_path('framework/testing/markers.geojson');
    File::ensureDirectoryExists(dirname($path));
    File::put($path, '{"type":"FeatureCollection","features":[]}');
    $cache = mock(MarkerFileCache::class);
    $cache->shouldReceive('getOrCreatePath')->with(true)->twice()->andReturn($path);
    $repository = mock(MapRepository::class);
    $repository->shouldNotReceive('getPoints');
    $controller = new MarkersController($repository, $cache);
    $request = Request::create('/api/markers?format=geojson');

    try {
        $response = $controller($request);
        expect($response)->toBeInstanceOf(BinaryFileResponse::class)
            ->and($response->getFile()->getPathname())->toBe($path)
            ->and($response->headers->get('Content-Type'))->toBe('application/geo+json');

        $request->headers->set('If-Modified-Since', $response->headers->get('Last-Modified'));
        expect($controller($request)->getStatusCode())->toBe(304);
    } finally {
        File::delete($path);
    }
});

it('serves the marker file for requests without viewport bounds', function () {
    $path = storage_path('framework/testing/markers.json');
    File::ensureDirectoryExists(dirname($path));
    File::put($path, '{"points":[]}');

    $markerFileCache = mock(MarkerFileCache::class);
    $markerFileCache
        ->shouldReceive('getOrCreatePath')
        ->once()
        ->andReturn($path);

    $this->app->instance(MarkerFileCache::class, $markerFileCache);

    $controller = app(MarkersController::class);
    $request = Request::create('/markers', 'GET');

    $response = $controller($request);

    expect($response)->toBeInstanceOf(BinaryFileResponse::class)
        ->and($response->getStatusCode())->toBe(200)
        ->and($response->headers->get('content-type'))->toContain('application/json');

    File::delete($path);
});

it('rejects marker requests with incomplete viewport bounds', function () {
    $controller = app(MarkersController::class);
    $request = Request::create('/markers', 'GET', [
        'sw_lng' => -88.4,
    ]);

    $response = $controller($request);

    expect($response)->toBeInstanceOf(JsonResponse::class)
        ->and($response->getStatusCode())->toBe(422)
        ->and($response->getData(true)['errors'])->toHaveKeys([
            'sw_lat',
            'ne_lng',
            'ne_lat',
        ]);
});

it('limits oversized requests around the original center before querying', function (?string $mode, int $miles): void {
    $repository = mock(MapRepository::class);
    $repository->shouldReceive('getPoints')->once()->withArgs(function ($west, $south, $east, $north) use ($miles) {
        return abs(($east + $west) / 2 + 95.5) < 1e-6 && abs(($north + $south) / 2 - 37) < 1e-6
            && abs(($north - $south) * 69.09342 - $miles) < 0.001
            && abs(($east - $west) * 69.09342 * cos(deg2rad(37)) - $miles) < 0.001;
    })->andReturn(['points' => []]);
    $this->app->instance(MapRepository::class, $repository);
    $request = Request::create('/api/markers', 'GET', array_filter([
        'sw_lng' => -125, 'sw_lat' => 24, 'ne_lng' => -66, 'ne_lat' => 50, 'mode' => $mode,
    ]));

    $result = app(MarkersController::class)($request);
    expect($result['reduced'])->toBeTrue()
        ->and($result['bounds'])->toHaveKeys(['sw_lng', 'sw_lat', 'ne_lng', 'ne_lat']);
})->with([[null, 30], ['driving', 20]]);

it('queries the entire browsing viewport without a distance cutoff', function (): void {
    $repository = mock(MapRepository::class);
    $repository->shouldReceive('getPoints')->once()->with(-91.0, 40.0, -86.0, 44.0)->andReturn(['points' => []]);
    $controller = new MarkersController($repository, mock(MarkerFileCache::class));
    $result = $controller(Request::create('/api/markers?mode=browsing&sw_lng=-91&sw_lat=40&ne_lng=-86&ne_lat=44'));

    expect($result['reduced'])->toBeFalse()
        ->and($result['bounds'])->toBe(['sw_lng' => -91.0, 'sw_lat' => 40.0, 'ne_lng' => -86.0, 'ne_lat' => 44.0]);
});

it('rejects marker requests with inverted latitude bounds', function () {
    $controller = app(MarkersController::class);
    $request = Request::create('/markers', 'GET', [
        'sw_lng' => -88.4,
        'sw_lat' => 43.2,
        'ne_lng' => -88.1,
        'ne_lat' => 43.0,
    ]);

    $response = $controller($request);

    expect($response)->toBeInstanceOf(JsonResponse::class)
        ->and($response->getStatusCode())->toBe(422)
        ->and($response->getData(true)['errors'])->toHaveKey('bounds');
});

it('caches marker requests for viewport bounds', function () {
    $this->freezeSecond();
    Cache::flush();

    $markerRepository = mock(MapRepository::class);
    $markerRepository
        ->shouldReceive('getPoints')
        ->once()
        ->with(-88.2, 43.0, -88.1, 43.1)
        ->andReturn([
            'points' => [
                ['id' => 1, 'location' => [-88.15, 43.05]],
            ],
        ]);

    $this->app->instance(MapRepository::class, $markerRepository);

    $controller = app(MarkersController::class);
    $request = Request::create('/markers', 'GET', [
        'sw_lng' => -88.2,
        'sw_lat' => 43.0,
        'ne_lng' => -88.1,
        'ne_lat' => 43.1,
    ]);

    $firstResult = $controller($request);
    $secondResult = $controller($request);

    expect($firstResult)->toEqual($secondResult)
        ->and($firstResult['reduced'])->toBeFalse()
        ->and($firstResult['read_at_ms'])->toBeInt();
});

it('caches marker requests for the same viewport bounds', function () {
    $this->freezeSecond();
    Cache::flush();

    $markerRepository = mock(MapRepository::class);
    $markerRepository
        ->shouldReceive('getPoints')
        ->once()
        ->with(-122.5, 45.52, -122.4, 45.63)
        ->andReturn([
            'points' => [
                ['id' => 1, 'location' => [-122.45, 45.55]],
            ],
        ]);

    $this->app->instance(MapRepository::class, $markerRepository);

    $controller = app(MarkersController::class);
    $request = Request::create('/markers', 'GET', [
        'sw_lng' => -122.5,
        'sw_lat' => 45.5239,
        'ne_lng' => -122.4,
        'ne_lat' => 45.6241,
    ]);

    $firstResult = $controller($request);
    $secondResult = $controller($request);

    expect($firstResult)->toEqual($secondResult);
});

it('uses separate caches for separate viewport bounds', function () {
    $this->freezeSecond();
    Cache::flush();

    $markerRepository = mock(MapRepository::class);
    $markerRepository
        ->shouldReceive('getPoints')
        ->once()
        ->with(-122.5, 45.52, -122.4, 45.63)
        ->andReturn([
            'points' => [
                ['id' => 1, 'location' => [-122.45, 45.55]],
            ],
        ]);
    $markerRepository
        ->shouldReceive('getPoints')
        ->once()
        ->with(-121.0, 44.1, -120.9, 44.2)
        ->andReturn([
            'points' => [
                ['id' => 2, 'location' => [-120.95, 44.15]],
            ],
        ]);

    $this->app->instance(MapRepository::class, $markerRepository);

    $controller = app(MarkersController::class);
    $firstRequest = Request::create('/markers', 'GET', [
        'sw_lng' => -122.5,
        'sw_lat' => 45.5239,
        'ne_lng' => -122.4,
        'ne_lat' => 45.6241,
    ]);
    $secondRequest = Request::create('/markers', 'GET', [
        'sw_lng' => -121.0,
        'sw_lat' => 44.1,
        'ne_lng' => -120.9,
        'ne_lat' => 44.2,
    ]);

    $firstResult = $controller($firstRequest);
    $secondResult = $controller($secondRequest);

    expect($firstResult)->toMatchArray([
        'points' => [
            ['id' => 1, 'location' => [-122.45, 45.55]],
        ],
    ]);

    expect($secondResult)->toMatchArray([
        'points' => [
            ['id' => 2, 'location' => [-120.95, 44.15]],
        ],
    ]);
});

it('shares marker candidates across nearby viewports and filters their exact edges', function (): void {
    $this->freezeSecond();
    Cache::flush();
    $points = [
        ['id' => 1, 'location' => [-88.199, 43.001]],
        ['id' => 2, 'location' => [-88.101, 43.099]],
        ['id' => 3, 'location' => [-88.1995, 43.001]],
        ['id' => 4, 'location' => [-88.15, 43.101]],
        ['id' => 5, 'location' => [-88.199, 43.0005]],
    ];
    $this->app->instance(MapRepository::class, mock(MapRepository::class)
        ->shouldReceive('getPoints')->once()->with(-88.2, 43.0, -88.1, 43.1)
        ->andReturn(['points' => $points])->getMock());
    $controller = app(MarkersController::class);
    $first = $controller(Request::create('/markers', 'GET', [
        'sw_lng' => -88.199, 'sw_lat' => 43.001, 'ne_lng' => -88.101, 'ne_lat' => 43.099,
    ]));
    $second = $controller(Request::create('/markers', 'GET', [
        'sw_lng' => -88.198, 'sw_lat' => 43.002, 'ne_lng' => -88.1005, 'ne_lat' => 43.0995,
    ]));

    expect(array_column($first['points'], 'id'))->toBe([1, 2])
        ->and(array_column($second['points'], 'id'))->toBe([2])
        ->and(array_keys($second['points']))->toBe([0]);
});

it('preserves marker bounds at geographic edges', function (array $bounds, array $grid, array $locations): void {
    $this->freezeSecond();
    Cache::flush();
    $points = array_map(fn (array $location): array => ['location' => $location], $locations);
    $this->app->instance(MapRepository::class, mock(MapRepository::class)
        ->shouldReceive('getPoints')->once()->with(...$grid)
        ->andReturn(['points' => $points])->getMock());
    $controller = app(MarkersController::class);
    $result = $controller(Request::create('/markers', 'GET', array_combine(
        ['sw_lng', 'sw_lat', 'ne_lng', 'ne_lat'], $bounds,
    )));

    expect($result['points'])->toBe(array_slice($points, 0, 2));
})->with([
    'antimeridian' => [
        [179.901, -0.099, -179.901, 0.099],
        [179.9, -0.1, -179.9, 0.1],
        [[179.901, -0.099], [-179.901, 0.099], [179.9005, 0.0], [0.0, 0.0]],
    ],
    'north pole and western edge' => [
        [-180.0, 89.901, -179.901, 90.0],
        [-180.0, 89.9, -179.9, 90.0],
        [[-180.0, 90.0], [-179.901, 89.901], [-179.9005, 89.95], [-179.95, 89.9005]],
    ],
    'south pole and eastern edge' => [
        [179.901, -90.0, 180.0, -89.901],
        [179.9, -90.0, 180.0, -89.9],
        [[180.0, -90.0], [179.901, -89.901], [179.9005, -89.95], [179.95, -89.9005]],
    ],
]);
