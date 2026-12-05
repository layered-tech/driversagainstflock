import { getStoredNumber } from './coordinates.js';

const METERS_PER_MILE = 1609.344;
const FEET_PER_METER = 3.28084;

const MANEUVER_TYPE_LABELS = {
    0: 'Turn left',
    1: 'Turn right',
    2: 'Sharp left',
    3: 'Sharp right',
    4: 'Slight left',
    5: 'Slight right',
    6: 'Continue',
    7: 'Enter roundabout',
    8: 'Exit roundabout',
    9: 'Make a U-turn',
    10: 'Arrive',
    11: 'Depart',
    12: 'Keep left',
    13: 'Keep right',
};

export function getDirectionsDistanceEstimate(meters) {
    const distance = getStoredNumber(meters);

    if (distance === null) {
        return null;
    }

    const clampedDistance = Math.max(0, distance);

    if (clampedDistance < 161) {
        const feet =
            clampedDistance <= 0
                ? 0
                : Math.max(
                      50,
                      Math.round((clampedDistance * FEET_PER_METER) / 50) * 50,
                  );

        return { unit: 'feet', value: feet };
    }

    return { unit: 'miles', value: clampedDistance / METERS_PER_MILE };
}

export function formatDirectionsDistance(meters) {
    const estimate = getDirectionsDistanceEstimate(meters);

    if (!estimate) {
        return '';
    }

    if (estimate.unit === 'feet') {
        return `${estimate.value} ft`;
    }

    const miles = estimate.value;

    return `${miles >= 10 ? miles.toFixed(0) : miles.toFixed(1)} mi`;
}

export function formatDirectionsDistanceDelta(meters) {
    const distance = getStoredNumber(meters);

    if (distance === null || Math.abs(distance) < 16) {
        return 'same distance';
    }

    return `${distance > 0 ? '+' : '-'}${formatDirectionsDistance(Math.abs(distance))}`;
}

export function formatDirectionsDuration(seconds) {
    const duration = getStoredNumber(seconds);

    if (duration === null) {
        return '';
    }

    const minutes = Math.max(1, Math.round(duration / 60));

    if (minutes < 60) {
        return `${minutes} min`;
    }

    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    return remainingMinutes
        ? `${hours} hr ${remainingMinutes} min`
        : `${hours} hr`;
}

export function formatDirectionsArrivalTime(seconds, date = new Date()) {
    const duration = getStoredNumber(seconds);

    if (duration === null) {
        return '';
    }

    const arrivalDate = new Date(date.getTime() + Math.max(0, duration) * 1000);

    return new Intl.DateTimeFormat(undefined, {
        hour: 'numeric',
        minute: '2-digit',
    }).format(arrivalDate);
}

export function formatDirectionsDurationDelta(seconds) {
    const duration = getStoredNumber(seconds);

    if (duration === null || Math.abs(duration) < 30) {
        return 'same time';
    }

    return `${duration > 0 ? '+' : '-'}${formatDirectionsDuration(Math.abs(duration))}`;
}

export function formatDirectionsManeuverDistance(meters) {
    const distance = getStoredNumber(meters);

    if (distance === null) {
        return '';
    }

    if (distance < 15) {
        return 'now';
    }

    if (distance < 152) {
        const feet = Math.max(
            50,
            Math.round((distance * FEET_PER_METER) / 50) * 50,
        );

        return `${feet} ft`;
    }

    return formatDirectionsDistance(distance);
}

export function getDirectionsManeuverTypeLabel(maneuver) {
    const maneuverType = getStoredNumber(maneuver?.type);

    return MANEUVER_TYPE_LABELS[maneuverType] || 'Next maneuver';
}
