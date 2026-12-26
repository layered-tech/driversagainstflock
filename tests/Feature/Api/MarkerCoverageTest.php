<?php

use App\Models\ApiLog;
use App\Models\OsmNode;
use App\Repositories\MapRepository;
use Illuminate\Support\Facades\DB;
use MatanYadaev\EloquentSpatial\Objects\Point;

function addMarkerCoverageRows(int $first, int $last, float $longitude = 0.04): void
{
    DB::connection('pgsql')->insert('INSERT INTO testing_osm_nodes (osm_id, latitude, longitude, location)
        SELECT number, 0, ?, ST_SetSRID(ST_MakePoint(?, 0), 4326) FROM generate_series(?::integer, ?::integer) AS number',
        [$longitude, $longitude, $first, $last]);
}

it('limits marker candidates before hydration and handles grid overflow and dense legacy requests', function (): void {
    $repository = app(MapRepository::class);
    addMarkerCoverageRows(1, 4999);
    expect($repository->getPoints(-0.1, -0.1, 0.1, 0.1)['points'])->toHaveCount(4999);
    addMarkerCoverageRows(5000, 5000);
    expect($repository->getPoints(-0.1, -0.1, 0.1, 0.1)['points'])->toHaveCount(5000);
    addMarkerCoverageRows(5001, 5001, 0.099);
    $connection = DB::connection('pgsql');
    $connection->enableQueryLog();
    expect($repository->getPoints(-0.1, -0.1, 0.1, 0.1))->toBeNull();
    $connection->disableQueryLog();
    expect($connection->getQueryLog())->toHaveCount(1);

    $query = '?sw_lng=-0.1&sw_lat=-0.1&ne_lng=0.1&ne_lat=0.1';
    $this->getJson('/api/markers'.$query.'&mode=driving')->assertUnprocessable()->assertJsonPath('code', 'marker_area_too_dense');
    $this->getJson('/api/markers?mode=browsing&sw_lng=-1&sw_lat=-1&ne_lng=1&ne_lat=1')
        ->assertUnprocessable()->assertJsonPath('code', 'marker_area_too_dense');
    $this->getJson('/markers?sw_lng=-0.1&sw_lat=-0.1&ne_lng=0.095&ne_lat=0.1&mode=browsing')
        ->assertOk()->assertJsonCount(5000, 'points')->assertJsonPath('reduced', false);
    $this->getJson('/api/markers'.$query)->assertOk()->assertJsonCount(5000, 'points')
        ->assertJsonPath('bounds.ne_lng', 0.05)->assertJsonPath('reduced', true);
});

it('refreshes the original data after a minute and omits both marker bodies from api logs', function (): void {
    $this->freezeSecond();
    $url = '/api/markers?sw_lng=-0.1&sw_lat=-0.1&ne_lng=0.1&ne_lat=0.1&mode=driving';
    $initial = $this->getJson($url)->assertOk()->assertJsonCount(0, 'points')->json('read_at_ms');
    addMarkerCoverageRows(1, 1);
    $this->travel(59)->seconds();
    $this->getJson($url)->assertJsonPath('read_at_ms', $initial)->assertJsonCount(0, 'points');
    $this->travel(2)->seconds();
    $this->getJson($url)->assertJsonCount(1, 'points')->assertJsonPath('points.0.properties.osm_id', 1);
    $log = ApiLog::latest('id')->firstOrFail();
    expect($log->response_payload)->toBe(['redacted' => true])->and($log->request_payload)->toBe(['redacted' => true]);

    OsmNode::query()->update(['osm_version' => 2]);
    $this->travel(61)->seconds();
    $this->getJson($url)->assertJsonPath('points.0.properties.osm_version', 2);
    OsmNode::query()->update(['location' => new Point(1, 1, 4326), 'longitude' => 1, 'latitude' => 1]);
    $this->travel(61)->seconds();
    $this->getJson($url)->assertJsonCount(0, 'points');
});

it('reduces wrapped legacy bounds without enlarging the shorter side', function (): void {
    $this->getJson('/api/markers?sw_lng=179&sw_lat=43&ne_lng=-179&ne_lat=43.1')
        ->assertOk()->assertJsonPath('reduced', true)
        ->assertJsonPath('bounds.sw_lat', 43)->assertJsonPath('bounds.ne_lat', 43.1)
        ->assertJsonPath('bounds.sw_lng', fn ($west) => $west > 179.7)
        ->assertJsonPath('bounds.ne_lng', fn ($east) => $east < -179.7);
});

it('refuses an oversized tag payload even when only a single camera matches', function (): void {
    addMarkerCoverageRows(1, 1, 0);
    DB::statement("UPDATE testing_osm_nodes SET tags = jsonb_build_object('large',repeat('a', 6291456))");
    $this->getJson('/api/markers?sw_lng=-0.1&sw_lat=-0.1&ne_lng=0.1&ne_lat=0.1')->assertUnprocessable();
});

it('includes distant markers when exploring but keeps legacy and driving requests local', function (): void {
    addMarkerCoverageRows(1, 1, 0.9);
    $query = '/api/markers?sw_lng=-1&sw_lat=-1&ne_lng=1&ne_lat=1';
    $this->getJson($query.'&mode=browsing')->assertOk()->assertJsonCount(1, 'points')->assertJsonPath('reduced', false);
    foreach (['', '&mode=driving'] as $mode) {
        $this->getJson($query.$mode)->assertOk()->assertJsonCount(0, 'points')->assertJsonPath('reduced', true);
    }
});

it('preserves all in-range markers at the client distance boundary', function (string $mode, float $miles, float $latitude): void {
    $radius = $miles / 2 / (6371008.8 * M_PI / 180 / 1609.344);
    $width = $radius / cos(deg2rad($latitude));
    $query = http_build_query([
        'mode' => $mode, 'sw_lat' => $latitude - $radius, 'ne_lat' => $latitude + $radius,
        'sw_lng' => -88 - $width, 'ne_lng' => -88 + $width,
    ]);
    $this->getJson('/api/markers?'.$query)->assertOk()->assertJsonPath('reduced', false);
})->with([['driving', 20, 43.0], ['browsing', 30, 79.0], ['browsing', 250, 43.0]]);

it('rejects invalid modes and incomplete marker queries without falling back to the nationwide file', function (string $query): void {
    $this->getJson('/api/markers?'.$query)->assertUnprocessable();
})->with(['mode=driving', 'sw_lat=0&sw_lng=1&ne_lng=2&ne_lat=91', 'mode=invalid&sw_lat=0&sw_lng=1&ne_lng=2&ne_lat=1']);

it('keeps cold and cached 5000 point responses within the marker memory budget', function (): void {
    addMarkerCoverageRows(1, 5000);
    DB::statement(<<<'SQL'
        UPDATE testing_osm_nodes SET
            tags = jsonb_build_object('surveillance:type','ALPR','direction','270','camera:mount','pole',
                'manufacturer','Example','name',repeat('x', 120),'surveillance:zone','traffic'),
            created_at = now(), updated_at = now(), osm_version = 1
        SQL);

    $url = '/api/markers?mode=browsing&sw_lng=-0.1&sw_lat=-0.1&ne_lng=0.1&ne_lat=0.1';
    $this->freezeSecond();
    foreach (['cold', 'cached'] as $run) {
        memory_reset_peak_usage();
        $before = memory_get_usage();
        $response = $this->getJson($url);
        $peak = memory_get_peak_usage() - $before;
        expect($peak)->toBeLessThan(128 * 1024 * 1024, $run.' request used '.$peak.' bytes');
        $response->assertOk()->assertJsonCount(5000, 'points');
        unset($response);
    }
});
