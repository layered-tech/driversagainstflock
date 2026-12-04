const METERS_PER_MILE = 1609.344;
const UPCOMING_ALERT_WARNING_DISTANCE_METERS = METERS_PER_MILE * 2;
const FEET_PER_METER = 3.28084;

export function formatUpcomingAlertDistance(distanceMeters) {
    const distance = Number(distanceMeters);

    if (!Number.isFinite(distance) || distance < 0) {
        return null;
    }

    const feet = Math.round(distance * FEET_PER_METER);

    if (feet < 1000) {
        return `${feet} ft`;
    }

    const miles = Math.round((distance / METERS_PER_MILE) * 10) / 10;

    return `${miles} mi`;
}

export function formatUpcomingAlertAge(publishedAt, now = Date.now()) {
    const publishedAtMs = Date.parse(publishedAt);

    if (!Number.isFinite(publishedAtMs) || !Number.isFinite(now)) {
        return null;
    }

    const elapsedMinutes = Math.max(
        0,
        Math.floor((now - publishedAtMs) / 60_000),
    );

    if (elapsedMinutes < 1) {
        return 'just now';
    }

    if (elapsedMinutes < 60) {
        return `${elapsedMinutes} min ago`;
    }

    const elapsedHours = Math.floor(elapsedMinutes / 60);

    return `${elapsedHours} hr${elapsedHours === 1 ? '' : 's'} ago`;
}

export function getUpcomingAlertApproachProgress(distanceMeters) {
    const distance = Number(distanceMeters);

    if (!Number.isFinite(distance)) {
        return 0;
    }

    return Math.min(
        1,
        Math.max(0, 1 - distance / UPCOMING_ALERT_WARNING_DISTANCE_METERS),
    );
}
