<?php

use App\Repositories\MapRepository;
use App\Services\MarkerFileCache;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

uses(TestCase::class);

function markerFileCacheTestPath(): string
{
    return storage_path('framework/testing/markers-cache-test.json');
}

it('uses the versioned marker payload filename', function () {
    $markerRepository = mock(MapRepository::class);
    $markerFileCache = new MarkerFileCache($markerRepository);

    expect($markerFileCache->path())->toBe(storage_path('app/markers/markers-v4.json'));
});

afterEach(function () {
    File::delete(markerFileCacheTestPath());
    File::delete(markerFileCacheTestPath().'.tmp');
    File::delete(markerFileCacheTestPath().'.geojson');
    File::delete(markerFileCacheTestPath().'.geojson.tmp');
});

it('writes marker points to a reusable json file', function () {
    $markerRepository = mock(MapRepository::class);
    $markerRepository
        ->shouldReceive('lazyMarkerFilePoints')
        ->once()
        ->andReturn([
            [
                'location' => [-88.2, 43.1],
                'properties' => [
                    'id' => 1,
                    'osm_id' => 12345678901,
                    'icon' => 'falcon-sr',
                ],
            ],
            [
                'location' => [-122.5, 45.5],
                'properties' => [
                    'id' => 2,
                    'osm_id' => 12345678902,
                    'icon' => 'falcon-lr',
                ],
            ],
        ]);

    $markerFileCache = new MarkerFileCache($markerRepository, markerFileCacheTestPath());

    $path = $markerFileCache->refresh();
    $payload = json_decode(File::get($path), true, 512, JSON_THROW_ON_ERROR);

    expect($path)->toBe(markerFileCacheTestPath())
        ->and($payload['points'])->toHaveCount(2)
        ->and($payload['points'][0]['properties']['id'])->toBe(1)
        ->and($payload['points'][1]['location'])->toBe([-122.5, 45.5]);

    $overview = json_decode(File::get($markerFileCache->getOrCreatePath(geoJson: true)), true, flags: JSON_THROW_ON_ERROR);
    expect($overview['type'])->toBe('FeatureCollection')
        ->and($overview['features'])->toHaveCount(2)
        ->and($overview['features'][0])->toBe([
            'type' => 'Feature',
            'geometry' => ['type' => 'Point', 'coordinates' => [-88.2, 43.1]],
            'properties' => ['markerId' => '1', 'osm_id' => 12345678901],
        ])
        ->and($overview['features'][1]['geometry']['coordinates'])->toBe($payload['points'][1]['location']);

    $markerFileCache->delete();
    expect(File::exists($path))->toBeFalse()
        ->and(File::exists($path.'.geojson'))->toBeFalse();
});

it('reuses an existing marker file without regenerating it', function () {
    File::ensureDirectoryExists(dirname(markerFileCacheTestPath()));
    File::put(markerFileCacheTestPath(), '{"points":[]}');

    $markerRepository = mock(MapRepository::class);
    $markerRepository->shouldNotReceive('lazyMarkerFilePoints');

    $markerFileCache = new MarkerFileCache($markerRepository, markerFileCacheTestPath());

    expect($markerFileCache->getOrCreatePath())->toBe(markerFileCacheTestPath());
});

it('keeps the last good nationwide file when a refresh fails', function (): void {
    File::ensureDirectoryExists(dirname(markerFileCacheTestPath()));
    File::put(markerFileCacheTestPath(), '{"points":[]}');
    File::put(markerFileCacheTestPath().'.geojson', '{"type":"FeatureCollection","features":[]}');
    $repository = mock(MapRepository::class);
    $repository->shouldReceive('lazyMarkerFilePoints')->once()->andThrow(new RuntimeException('reader unavailable'));
    $cache = new MarkerFileCache($repository, markerFileCacheTestPath());
    expect(fn () => $cache->refresh())->toThrow(RuntimeException::class)
        ->and(File::get($cache->getOrCreatePath()))->toBe('{"points":[]}')
        ->and(File::get($cache->getOrCreatePath(geoJson: true)))->toBe('{"type":"FeatureCollection","features":[]}')
        ->and(File::exists(markerFileCacheTestPath().'.geojson.tmp'))->toBeFalse()
        ->and(File::exists(markerFileCacheTestPath().'.tmp'))->toBeFalse();
});

it('backfills the mobile file on the first overview request after deployment', function (): void {
    File::ensureDirectoryExists(dirname(markerFileCacheTestPath()));
    $points = [];
    for ($id = 1; $id <= 800; $id++) {
        $points[] = ['location' => [-88.2, 43.1], 'properties' => [
            'id' => 'osm-node-'.$id, 'osm_id' => $id,
            'name' => str_repeat('x', 700).',{"location":[',
        ]];
    }
    $original = json_encode(['points' => $points], JSON_THROW_ON_ERROR);
    File::put(markerFileCacheTestPath(), $original);
    $repository = mock(MapRepository::class);
    $repository->shouldNotReceive('lazyMarkerFilePoints');
    $cache = new MarkerFileCache($repository, markerFileCacheTestPath());

    $overview = json_decode(File::get($cache->getOrCreatePath(geoJson: true)), true, flags: JSON_THROW_ON_ERROR);
    expect(array_column(array_column($overview['features'], 'properties'), 'osm_id'))->toBe(range(1, 800))
        ->and(File::get($cache->getOrCreatePath()))->toBe($original)
        ->and($cache->getOrCreatePath(geoJson: true))->toBe(markerFileCacheTestPath().'.geojson');
});

it('does not publish an overview from a truncated marker file', function (): void {
    File::ensureDirectoryExists(dirname(markerFileCacheTestPath()));
    File::put(markerFileCacheTestPath(), '{"points":[{"location":[');
    $cache = new MarkerFileCache(mock(MapRepository::class), markerFileCacheTestPath());

    expect(fn () => $cache->getOrCreatePath(geoJson: true))->toThrow(RuntimeException::class)
        ->and(File::exists($cache->path(geoJson: true)))->toBeFalse()
        ->and(File::exists($cache->path(geoJson: true).'.tmp'))->toBeFalse();
});

it('creates the nationwide inventory once on a cold read', function (): void {
    File::delete(markerFileCacheTestPath());
    $repository = mock(MapRepository::class);
    $repository->shouldReceive('lazyMarkerFilePoints')->once()->andReturn([]);
    $cache = new MarkerFileCache($repository, markerFileCacheTestPath());
    expect(File::get($cache->getOrCreatePath()))->toBe('{"points":[]}')
        ->and($cache->getOrCreatePath())->toBe(markerFileCacheTestPath())
        ->and(File::exists(markerFileCacheTestPath().'.tmp'))->toBeFalse();
});
