const { getRoadCoordinateDistanceMeters } = require('./road-graph.js');
const savedRoute = require('../../.android-auto/route-pewaukee.json');
const leg = savedRoute.routes[0].legs[0];
const step = leg.steps[0];
const pewaukeeCoordinates = step.path.map(({ lng, lat }) => [lng, lat]);
const distances = [0];
for (let index = 1; index < pewaukeeCoordinates.length; index++) {
    distances.push(
        distances[index - 1] +
            getRoadCoordinateDistanceMeters(
                pewaukeeCoordinates[index - 1],
                pewaukeeCoordinates[index],
            ),
    );
}
const last = pewaukeeCoordinates.length - 1;

const pewaukeeStops = [
    {
        id: 'pewaukee-road',
        name: 'Pewaukee Road',
        address: 'Pewaukee Road, WI',
        index: 48,
    },
    {
        id: 'pewaukee-parkland',
        name: '377 Parkland Ct',
        address: leg.end_address,
        index: last,
    },
    {
        id: 'route-choice-baseline',
        name: 'Baseline Junction',
        address: 'Test destination, WI',
        index: 80,
    },
].map((stop) => ({ ...stop, coordinate: pewaukeeCoordinates[stop.index] }));

// A synthetic bypass for the comparison destination only. Ordinary saved
// drives continue to replay the original GPS track and its original timing.
function baselinePrivateRoute(direct) {
    const start = direct.coordinates[0];
    const end = direct.coordinates.at(-1);
    const bypassLongitude = Math.min(start[0], end[0]) - 0.004;
    const coordinates = [
        start,
        [bypassLongitude, start[1]],
        [bypassLongitude, end[1]],
        end,
    ];
    const instructions = [
        'Head west',
        'Turn left onto Test Bypass',
        'Turn left toward Baseline Junction',
    ];
    const maneuvers = instructions.map((instruction, index) => {
        const distance = getRoadCoordinateDistanceMeters(
            coordinates[index],
            coordinates[index + 1],
        );
        return {
            type: index === 0 ? 11 : 0,
            instruction,
            name: 'Test Bypass',
            distance,
            duration: (distance * direct.duration) / direct.distance,
            way_points: [index, index + 1],
            maneuver: { location: coordinates[index] },
        };
    });
    return {
        coordinates,
        distance: maneuvers.reduce((sum, step) => sum + step.distance, 0),
        duration: maneuvers.reduce((sum, step) => sum + step.duration, 0),
        maneuvers: [
            ...maneuvers,
            { ...direct.maneuvers.at(-1), way_points: [3, 3] },
        ],
        node_count: 0,
    };
}

function pewaukeeDirections(start, end, waypoints = []) {
    const stop = pewaukeeStops.find(
        ({ coordinate }) =>
            Math.abs(coordinate[0] - end?.longitude) < 0.00001 &&
            Math.abs(coordinate[1] - end?.latitude) < 0.00001,
    );
    if (
        !stop ||
        !Number.isFinite(start?.longitude) ||
        !Number.isFinite(start?.latitude)
    )
        return null;
    const origin = [start.longitude, start.latitude];
    let closest = 0;
    let minimum = Infinity;
    for (let index = 0; index < stop.index; index++) {
        const distance = getRoadCoordinateDistanceMeters(
            origin,
            pewaukeeCoordinates[index],
        );
        if (distance < minimum) {
            minimum = distance;
            closest = index;
        }
    }
    if (minimum > 75) return null;
    const coordinates = pewaukeeCoordinates.slice(closest, stop.index + 1);
    const endIndex = coordinates.length - 1;
    const fraction =
        (distances[stop.index] - distances[closest]) / distances[last];
    const distance = leg.distance.value * fraction;
    const duration = leg.duration.value * fraction;
    const direct = {
        coordinates,
        distance,
        duration,
        maneuvers: [
            {
                type: 11,
                instruction: step.instructions.replace(/<[^>]+>/g, ''),
                name: 'Pewaukee Road',
                distance,
                duration,
                way_points: [0, endIndex],
                maneuver: { location: coordinates[0] },
            },
            {
                type: 10,
                instruction: 'Arrive at your destination',
                distance: 0,
                duration: 0,
                way_points: [endIndex, endIndex],
                maneuver: { location: coordinates[endIndex] },
            },
        ],
    };
    if (waypoints?.length) {
        const [via] = waypoints;
        const viaIndex = coordinates.findIndex(
            ([longitude, latitude]) =>
                Math.abs(longitude - via?.longitude) < 0.00001 &&
                Math.abs(latitude - via?.latitude) < 0.00001,
        );
        if (
            stop.id !== 'route-choice-baseline' ||
            waypoints.length !== 1 ||
            viaIndex < 1 ||
            viaIndex >= endIndex
        )
            return null;
        // Of the two fixture paths, only the captured road passes this stop.
        return {
            routes: {
                direct: {
                    ...direct,
                    node_count: 2,
                    snapped_waypoints: [
                        coordinates[0],
                        coordinates[viaIndex],
                        coordinates[endIndex],
                    ],
                },
            },
        };
    }
    if (stop.id === 'route-choice-baseline') {
        return {
            routes: {
                direct: { ...direct, node_count: 2 },
                ideal: baselinePrivateRoute(direct),
            },
        };
    }
    return { routes: { direct } };
}

module.exports = { pewaukeeCoordinates, pewaukeeDirections, pewaukeeStops };
