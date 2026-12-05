import { getAutoPlayManeuverConfig } from './maneuver-config.js';
import { makeTravelEstimates } from './trip.js';

export function getManeuverInstruction(maneuver) {
    return (
        maneuver?.instruction ||
        maneuver?.name ||
        maneuver?.typeLabel ||
        'Continue'
    );
}

function getManeuverNumber(value) {
    const number = Number(value);

    return Number.isFinite(number) ? number : null;
}

function getManeuverDurationSeconds(maneuver, distanceRemaining, routeOption) {
    const maneuverDuration = getManeuverNumber(maneuver?.duration);
    const maneuverDistance = getManeuverNumber(maneuver?.distance);

    if (maneuverDuration !== null && maneuverDuration >= 0) {
        if (
            maneuverDistance !== null &&
            maneuverDistance > 0 &&
            distanceRemaining < maneuverDistance
        ) {
            return Math.max(
                0,
                maneuverDuration * (distanceRemaining / maneuverDistance),
            );
        }

        return maneuverDuration;
    }

    const routeDistance = getManeuverNumber(routeOption?.distance);
    const routeDuration = getManeuverNumber(routeOption?.duration);

    if (routeDistance && routeDuration) {
        return Math.max(0, routeDuration * (distanceRemaining / routeDistance));
    }

    return 0;
}

function getManeuverDistanceRemaining(maneuver) {
    const distanceToManeuver = getManeuverNumber(maneuver?.distanceToManeuver);

    if (distanceToManeuver !== null) {
        return distanceToManeuver;
    }

    const distance = getManeuverNumber(maneuver?.distance);

    return distance !== null ? Math.max(0, distance) : 0;
}

export function makeRoutingManeuver(
    routeOption,
    maneuver,
    { getImage, iconColor, backgroundColor, isDark },
) {
    if (!maneuver) {
        return null;
    }

    const instruction = getManeuverInstruction(maneuver);
    const distanceRemaining = getManeuverDistanceRemaining(maneuver);
    const maneuverConfig = getAutoPlayManeuverConfig(maneuver);
    const maneuverImage = getImage(maneuver);
    const durationRemaining = getManeuverDurationSeconds(
        maneuver,
        distanceRemaining,
        routeOption,
    );

    return {
        attributedInstructionVariants: [{ text: instruction }],
        cardBackgroundColor: backgroundColor,
        highwayExitLabel:
            maneuverConfig.exitNumber === undefined
                ? undefined
                : String(maneuverConfig.exitNumber),
        // CarPlay only repaints a maneuver when its id changes (same-id updates
        // refresh travel estimates only), so the baked card color keys the id to
        // force a redraw when the map layer flips between light and dark.
        id: [
            routeOption?.routeKey || 'route',
            maneuver.stepIndex ?? 'step',
            getManeuverNumber(maneuver?.type) ?? 'unknown',
            isDark ? 'dark' : 'light',
        ].join(':'),
        keepType: maneuverConfig.keepType,
        maneuverType: maneuverConfig.maneuverType,
        roadName: maneuver?.name ? [maneuver.name] : undefined,
        symbolImage: {
            color: iconColor,
            image: maneuverImage,
            type: 'asset',
        },
        trafficSide: 0,
        travelEstimates: makeTravelEstimates(
            distanceRemaining,
            durationRemaining,
            instruction,
        ),
        turnType: maneuverConfig.turnType,
        type: 'routing',
        ...(maneuverConfig.exitNumber === undefined
            ? {}
            : { exitNumber: maneuverConfig.exitNumber }),
    };
}
