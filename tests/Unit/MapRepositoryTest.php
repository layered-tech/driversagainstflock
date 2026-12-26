<?php

use App\Models\OsmNode;
use App\Repositories\MapRepository;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

uses(TestCase::class);

test('it streams the unbounded inventory in limited batches for the nationwide file', function () {
    $queries = DB::connection((string) config('osm.reader.connection'))->pretend(
        fn (): array => iterator_to_array((new MapRepository)->lazyMarkerFilePoints()),
    );

    expect($queries)->toHaveCount(1)
        ->and($queries[0]['query'])->not->toContain('ST_MakeEnvelope')
        ->and($queries[0]['query'])->toContain('limit 5000')
        ->and($queries[0]['bindings'])->toBe([]);
});

test('it surfaces OSM node tags without deriving ALPR rendering decisions', function () {
    $node = new OsmNode([
        'osm_id' => 9000,
        'osm_version' => 7,
        'latitude' => 43.1,
        'longitude' => -88.2,
        'direction' => '180',
        'tags' => [
            'brand:wikidata' => 'Q108485435',
            'manufacturer:wikidata' => 'Q108485435',
        ],
    ]);
    $node->id = 1;

    $transformed = (new MapRepository)->transformOsmNode($node);

    expect($transformed['properties']['osm_version'])->toBe(7)
        ->and($transformed['properties']['osm_nodes'])->toHaveCount(1)
        ->and($transformed['properties']['osm_nodes'][0]['node_id'])->toBe(9000)
        ->and($transformed['properties']['osm_nodes'][0]['tags']['brand:wikidata'])->toBe('Q108485435')
        ->and($transformed['properties']['osm_nodes'][0]['tags']['manufacturer:wikidata'])->toBe('Q108485435')
        ->and($transformed['location'])->toBe([-88.2, 43.1])
        ->and($transformed['properties']['direction'])->toBe('180')
        ->and($transformed['properties']['heading'])->toBe(180)
        ->and(array_key_exists('has_alpr_brand', $transformed['properties']))->toBeFalse()
        ->and(array_key_exists('shows_alpr_symbol', $transformed['properties']))->toBeFalse();
});

test('it preserves semicolon-delimited OSM node directions', function () {
    $node = new OsmNode([
        'osm_id' => 9001,
        'latitude' => 43.1,
        'longitude' => -88.2,
        'direction' => '90;270',
        'tags' => [
            'direction' => '90;270',
        ],
    ]);
    $node->id = 2;

    $transformed = (new MapRepository)->transformOsmNode($node);

    expect($transformed['properties']['osm_version'])->toBeNull()
        ->and($transformed['properties']['direction'])->toBe('90;270')
        ->and($transformed['properties']['bearing'])->toBeNull()
        ->and($transformed['properties']['heading'])->toBeNull();
});
