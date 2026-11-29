import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { loadTourModule } from './tour-test-helpers.mjs';

const source = readFileSync(
    new URL('../map-marker-views.js', import.meta.url),
    'utf8',
);
const mapCanvasSource = readFileSync(
    new URL('../map-canvas.js', import.meta.url),
    'utf8',
);
const mapScreenSource = readFileSync(
    new URL('../../map-screen.js', import.meta.url),
    'utf8',
);

describe('E2E marker tap target', () => {
    test('uses a React Native overlay instead of a Mapbox MarkerView', () => {
        assert.match(source, /export function E2EMarkerTapOverlay\(/);
        assert.match(source, /bottom-24/);
        assert.match(source, /collapsable=\{false\}/);
        assert.match(source, /onPress=\{handlePress\}/);
        assert.match(source, /testID=\{`map-marker-\$\{index\}-map`\}/);
        assert.match(mapScreenSource, /<E2EMarkerTapOverlay/);
        assert.doesNotMatch(mapCanvasSource, /<E2EMarkerTapTarget/);
    });

    test('keeps the mock marker target above the contribution placement controls', () => {
        const { E2EMarkerTapOverlay } = loadTourModule(
            new URL('../map-marker-views.js', import.meta.url),
            {
                '@rnmapbox/maps': {},
                'react-native': { Pressable: 'Pressable', View: 'View' },
                'react-native-svg': {
                    default: 'Svg',
                    Circle: 'Circle',
                    Path: 'Path',
                },
                './geo': { getMarkerCoordinate: () => [-97.74, 30.26] },
            },
        );
        for (const contributePlacementIsActive of [false, true]) {
            const presses = [];
            const target = E2EMarkerTapOverlay({
                contributePlacementIsActive,
                index: 0,
                marker: { id: 'camera' },
                onPress: (event) => presses.push(event),
            });
            assert.match(
                target.props.className,
                contributePlacementIsActive ? /top-1\/2/ : /bottom-24/,
            );
            assert.match(mapScreenSource, /contributePlacementIsActive=\{/);
            target.props.onPress();
            assert.deepEqual(
                presses[0].features[0].geometry.coordinates,
                [-97.74, 30.26],
            );
        }
    });
});

test('route endpoints use compact pins anchored by their tips', () => {
    const { RouteWaypointMarker } = loadTourModule(
        new URL('../map-marker-views.js', import.meta.url),
        {
            '@rnmapbox/maps': { MarkerView: 'MarkerView' },
            'react-native': { Pressable: 'Pressable', View: 'View' },
            'react-native-svg': {
                default: 'Svg',
                Circle: 'Circle',
                Path: 'Path',
            },
            './geo': {},
        },
    );
    const coordinate = [-88, 43];

    for (const role of ['start', 'destination']) {
        const { props: marker } = RouteWaypointMarker({
            marker: { coordinate, role, title: 'Selected place' },
        });
        const { props: view } = marker.children;
        const { props: image } = view.children;

        assert.equal(view.testID, `map-directions-${role}-marker`);
        assert.ok(view.className.split(' ').includes('h-[34px]'));
        assert.ok(view.className.split(' ').includes('w-[28px]'));
        assert.equal(image.height, '100%');
        assert.equal(image.width, '100%');
        assert.strictEqual(marker.coordinate, coordinate);
        assert.deepEqual(marker.anchor, { x: 0.5, y: 1 });
    }

    const stop = RouteWaypointMarker({
        marker: { coordinate, role: 'stop-1' },
    });
    const { height, width } = stop.props.children.props.children.props;
    assert.equal(height, 58);
    assert.equal(width, 48);
});

test('search pins render their list number and keep the same destination on press', () => {
    const { SubmittedSearchResultMarker } = loadTourModule(
        new URL('../map-marker-views.js', import.meta.url),
        {
            '@rnmapbox/maps': { MarkerView: 'MarkerView' },
            'react-native': { Pressable: 'Pressable', View: 'View' },
            'react-native-svg': {
                default: 'Svg',
                Circle: 'Circle',
                Path: 'Path',
                Text: 'SvgText',
            },
            './geo': {
                getStoredNumber: (value) => Number(value),
                normalizeLongitude: (value) => value,
            },
        },
    );
    for (let index = 0; index < 6; index++) {
        const result = { coordinate: [-88, 43], primaryText: `Place ${index}` };
        let selected;
        const pin = SubmittedSearchResultMarker({
            index,
            numbered: true,
            result,
            onPress: (value) => {
                selected = value;
            },
        });
        const button = pin.props.children;
        const label = button.props.children.props.children.find(
            ({ type }) => type === 'SvgText',
        );
        assert.equal(label.props.children, index + 1);
        assert.equal(
            button.props.accessibilityLabel,
            `Search result ${index + 1}: Place ${index}`,
        );
        button.props.onPress();
        assert.strictEqual(selected, result);
    }
    const phonePin = SubmittedSearchResultMarker({
        index: 0,
        result: { coordinate: [-88, 43], primaryText: 'Coffee' },
        onPress() {},
    });
    assert.equal(
        phonePin.props.children.props.accessibilityLabel,
        'Search result: Coffee',
    );
    const dot = phonePin.props.children.props.children.props.children[1];
    assert.deepEqual(
        dot.props.children.map(({ type }) => type),
        ['Circle', 'Circle'],
    );
    assert.match(
        mapCanvasSource,
        /numbered=\{navigationPuckVariant === 'auto-play'\}/,
    );
});
