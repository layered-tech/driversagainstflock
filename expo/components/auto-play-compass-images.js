const COMPASS_DIRECTION_COUNT = 32;
const COMPASS_DIRECTION_STEP_DEGREES = 360 / COMPASS_DIRECTION_COUNT;

function normalizeCompassDirectionIndex(directionIndex) {
    const numericDirectionIndex = Number(directionIndex);

    if (!Number.isFinite(numericDirectionIndex)) {
        return 0;
    }

    return (
        ((Math.round(numericDirectionIndex) % COMPASS_DIRECTION_COUNT) +
            COMPASS_DIRECTION_COUNT) %
        COMPASS_DIRECTION_COUNT
    );
}

export function getAutoPlayCompassNorthDirection(cameraHeading) {
    const numericCameraHeading = Number(cameraHeading);

    if (!Number.isFinite(numericCameraHeading)) {
        return 0;
    }

    const northRelativeToCamera = ((-numericCameraHeading % 360) + 360) % 360;

    return normalizeCompassDirectionIndex(
        northRelativeToCamera / COMPASS_DIRECTION_STEP_DEGREES,
    );
}

export function getAutoPlayCompassNeedleCodepoint(directionIndex) {
    // Both native Auto Play renderers decode this range as rotations of Lucide navigation-2.
    return 0xe900 + normalizeCompassDirectionIndex(directionIndex);
}
