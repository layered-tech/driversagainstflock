import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { URL } from 'node:url';

const { readers, trips } = JSON.parse(
    readFileSync(
        new URL(
            '../Components/Daf/Marketing/john-doe-routes.json',
            import.meta.url,
        ),
        'utf8',
    ),
);
const byId = new Map(readers.map((reader) => [reader.id, reader]));

// A roadside reader can sit several meters from the centerline. Measure to
// the nearest point on each road segment, including long bridge spans.
function distanceToSegment([lng, lat], start, end) {
    const scale = 111_320 * Math.cos((lat * Math.PI) / 180);
    const x = (start[0] - lng) * scale;
    const y = (start[1] - lat) * 111_320;
    const dx = (end[0] - start[0]) * scale;
    const dy = (end[1] - start[1]) * 111_320;
    const lengthSquared = dx ** 2 + dy ** 2;
    const t = lengthSquared
        ? Math.min(1, Math.max(0, -(x * dx + y * dy) / lengthSquared))
        : 0;
    return Math.hypot(x + t * dx, y + t * dy);
}

test('John Doe uses an identifiable set of mapped readers for all four patterns', () => {
    assert.deepEqual(Object.keys(trips).sort(), [
        'family',
        'home',
        'weekend',
        'work',
    ]);
    assert.equal(byId.size, readers.length);
    for (const { id, label } of readers) {
        assert.ok(Number.isSafeInteger(id) && id > 0);
        assert.ok(label.length > 0);
    }
    assert.deepEqual(
        new Set(Object.values(trips).flatMap((trip) => trip.readerIds)),
        new Set(byId.keys()),
    );
});

for (const [name, { readerIds, coordinates }] of Object.entries(trips)) {
    test(name + ' follows road geometry past the readers in order', () => {
        assert.ok(readerIds.length >= 2);
        assert.ok(coordinates.length > readerIds.length);
        for (const [lng, lat] of coordinates) {
            assert.ok(lng > -123 && lng < -122 && lat > 37 && lat < 38);
        }
        const segments = coordinates.slice(1);
        let previous = -1;
        for (const id of readerIds) {
            const reader = byId.get(id);
            const distances = segments.map((end, index) =>
                distanceToSegment(reader.coordinates, coordinates[index], end),
            );
            const closest = Math.min(...distances);
            assert.ok(closest < 20, reader.label + ' is too far from the road');
            const index = distances.indexOf(closest);
            assert.ok(index > previous, reader.label + ' is out of order');
            previous = index;
        }

        const first = coordinates[0];
        const last = coordinates.at(-1);
        assert.ok(
            distanceToSegment(
                byId.get(readerIds[0]).coordinates,
                first,
                first,
            ) < 20,
        );
        assert.ok(
            distanceToSegment(
                byId.get(readerIds.at(-1)).coordinates,
                last,
                last,
            ) < 20,
        );
    });
}
