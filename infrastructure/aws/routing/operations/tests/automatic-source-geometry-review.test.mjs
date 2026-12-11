import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hash } from '../corridor/v1.3.0/regional-catalogs.mjs';
import { stageScheduledCorridor } from './fixtures/stage-scheduled-corridor.mjs';

const bundle = mkdtempSync(path.join(tmpdir(), 'scheduled-corridor-assets-'));
after(() => rmSync(bundle, { recursive: true, force: true }));
stageScheduledCorridor(bundle);
const { createAutomaticReview } = await import(
    pathToFileURL(path.join(bundle, 'automatic-source-geometry-review.mjs'))
);
const { validateSourceGeometry } = await import(
    pathToFileURL(path.join(bundle, 'source-geometry-review.mjs'))
);

function fixture(t, records) {
    const directory = mkdtempSync(path.join(tmpdir(), 'automatic-geometry-'));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    const lines = records.map((record) =>
        JSON.stringify(record).replaceAll(':', ': '),
    );
    const bytes = Buffer.from(lines.length ? lines.join('\n') + '\n' : '');
    writeFileSync(path.join(directory, 'source-geometry.jsonl'), bytes);
    const manifest = {
        source: { name: 'us-261020.osm.pbf', md5: 'a'.repeat(32) },
        record_count: 31935978,
        invalid_source_geometry_count: records.length,
        quarantine: {
            key: 'source-geometry.jsonl',
            record_count: records.length,
            sha256: hash(bytes),
        },
    };
    return { directory, manifest, lines };
}

function road(id = 123, longitudeExtent = 0.001) {
    return {
        osm_way_id: id,
        reason: 'coincident_distinct_nodes',
        road_class: 'residential',
        name: 'Fixture road',
        node_index: 1,
        node_ids: [id * 3, id * 3 + 1, id * 3 + 2],
        supplied_coordinates: [
            [-89, 43],
            [-89, 43],
            [-89 + longitudeExtent, 43],
        ],
        source_coordinates: [
            [-89, 43],
            [-89, 43],
            [-89 + longitudeExtent, 43],
        ],
    };
}

test('proven defects receive exact source-bound reviews without manual intervention', (t) => {
    const f = fixture(t, [road()]);
    const review = createAutomaticReview(f.directory, f.manifest);
    assert.equal(
        review.entries[0].record_sha256,
        hash(Buffer.from(f.lines[0])),
    );
    assert.equal(review.review_method, 'source-coincidence-v1');
    assert.ok(review.impact.total_length_meters > 80);
    assert.deepEqual(
        [...validateSourceGeometry(f.directory, f.manifest, review)],
        [123],
    );
});

test('the ten real reviewed nationwide defects fit the automatic policy', (t) => {
    const records = readFileSync(
        new URL('./fixtures/us-261020-source-geometry.jsonl', import.meta.url),
        'utf8',
    )
        .trimEnd()
        .split('\n')
        .map(JSON.parse);
    const f = fixture(t, records);
    const review = createAutomaticReview(f.directory, f.manifest);
    assert.equal(review.entries.length, 10);
    assert.ok(
        review.impact.total_length_meters > 6800 &&
            review.impact.total_length_meters < 7000,
    );
    assert.ok(
        review.entries.some(
            (entry) =>
                entry.osm_way_id === 20307681 && entry.length_meters > 5300,
        ),
    );
    assert.equal(
        validateSourceGeometry(f.directory, f.manifest, review).size,
        10,
    );
});

for (const scenario of [
    'exporter-collapse',
    'missing-source',
    'invalid-node',
    'same-node',
    'missing-node-id',
    'duplicate-id',
    'evidence-checksum',
]) {
    test(`automatic review blocks ${scenario}`, (t) => {
        let records = [road()];
        if (scenario === 'exporter-collapse')
            records[0].source_coordinates[1][0] += 0.0000001;
        if (scenario === 'missing-source')
            records[0].source_coordinates[2] = null;
        if (scenario === 'invalid-node') records[0].reason = 'invalid_node';
        if (scenario === 'same-node')
            records[0].node_ids[1] = records[0].node_ids[0];
        if (scenario === 'missing-node-id') records[0].node_ids[1] = null;
        if (scenario === 'duplicate-id') records = [road(), road()];
        const f = fixture(t, records);
        if (scenario === 'evidence-checksum')
            f.manifest.quarantine.sha256 = 'b'.repeat(64);
        assert.throws(() => createAutomaticReview(f.directory, f.manifest));
    });
}

for (const [scenario, records, exportedWays] of [
    ['an individual way over 6 km', [road(123, 0.08)]],
    [
        'more than 10 km of total road length',
        [road(123, 0.07), road(124, 0.07)],
    ],
    [
        'more than 100 ways',
        Array.from({ length: 101 }, (_, i) => road(i + 100)),
    ],
    ['a high fraction of the export', [road()], 100],
]) {
    test(`automatic review accepts source-proven coincidences with ${scenario}`, (t) => {
        const f = fixture(t, records);
        f.manifest.record_count = exportedWays ?? f.manifest.record_count;
        const review = createAutomaticReview(f.directory, f.manifest);
        assert.equal(review.impact.excluded_ways, records.length);
        assert.deepEqual(
            [...validateSourceGeometry(f.directory, f.manifest, review)],
            records.map((record) => record.osm_way_id),
        );
    });
}

test(
    'the scheduled Java exporter and reviewer accept a PBF with 101 source coincidences',
    { skip: !process.env.GRAPHHOPPER_TEST_JAR },
    (t) => {
        const jar = process.env.GRAPHHOPPER_TEST_JAR;
        const graphHash =
            'b59c024afe172ec6ec85b6327006c3138ec58c7d0bcd26253d0e42853f613def';
        assert.equal(hash(readFileSync(jar)), graphHash);
        const directory = mkdtempSync(
            path.join(tmpdir(), 'many-source-coincidences-'),
        );
        t.after(() => rmSync(directory, { recursive: true, force: true }));
        const exporter = path.join(bundle, 'RoadCorridorExporter.java');
        const classpath = `${directory}${path.delimiter}${jar}`;
        execFileSync('javac', [
            '--release',
            '17',
            '-cp',
            jar,
            '-d',
            directory,
            exporter,
            fileURLToPath(
                new URL('./CorridorPbfFixture.java', import.meta.url),
            ),
        ]);
        const nodes = [
            { type: 'node', id: 1, lon: -89, lat: 43 },
            { type: 'node', id: 2, lon: -89, lat: 43 },
            { type: 'node', id: 3, lon: -89.01, lat: 43 },
        ];
        const ways = Array.from({ length: 101 }, (_, index) => ({
            type: 'way',
            id: index + 100,
            nodes: [1, 2, 3],
            tags: { highway: 'residential' },
        }));
        const validWay = { ...ways[0], id: 201, nodes: [1, 3] };
        const input = path.join(directory, 'fixture.json');
        const source = path.join(directory, 'us-261205.osm.pbf');
        const output = path.join(directory, 'output');
        writeFileSync(input, JSON.stringify([...nodes, ...ways, validWay]));
        execFileSync('java', [
            '-cp',
            classpath,
            'CorridorPbfFixture',
            input,
            source,
        ]);
        execFileSync(
            'java',
            [
                '-cp',
                classpath,
                'RoadCorridorExporter',
                source,
                output,
                path.join(directory, 'scratch'),
                '20261206T070117Z-us-v1',
                createHash('md5').update(readFileSync(source)).digest('hex'),
                graphHash,
                hash(readFileSync(exporter)),
            ],
            { timeout: 30000, stdio: 'pipe' },
        );
        const manifest = JSON.parse(
            readFileSync(path.join(output, 'manifest.json')),
        );
        assert.equal(manifest.record_count, 1);
        const review = createAutomaticReview(output, manifest);
        assert.equal(review.impact.excluded_ways, 101);
        assert.deepEqual(
            [...validateSourceGeometry(output, manifest, review)],
            ways.map((way) => way.id),
        );
    },
);

test('zero defects still verify the quarantine evidence', (t) => {
    const f = fixture(t, []);
    const review = createAutomaticReview(f.directory, f.manifest);
    assert.deepEqual(review.entries, []);
    assert.equal(review.impact.total_length_meters, 0);
    assert.equal(
        validateSourceGeometry(f.directory, f.manifest, review).size,
        0,
    );
});
