import mobilePalette from '@shared/mobile-ui/palette';
import {
    formatUpcomingAlertAge,
    formatUpcomingAlertDistance,
    getUpcomingAlertApproachProgress,
} from './alert-formatters.js';

export function getPoliceDescription(alert) {
    return String(
        alert?.subtype ?? alert?.source?.subtype ?? '',
    ).toUpperCase() === 'POLICE_HIDING'
        ? 'Hidden police'
        : 'Police reported';
}

const defaultBadge = {
    accentColor: mobilePalette.azure500,
    icon: 'shield',
    iconBackgroundClassName: 'bg-ui-info/15 dark:bg-ui-info/20',
};

export function getCompactPolicePresentation(
    { alert, id },
    now,
    badge = defaultBadge,
) {
    const age =
        formatUpcomingAlertAge(alert?.source?.publishedAt, now) ??
        formatUpcomingAlertAge(alert.publishedAt, now);
    return {
        ...badge,
        alert,
        id,
        type: 'police',
        title: 'Police reported',
        subtitle: ['Waze', age].filter(Boolean).join(' · '),
        approachProgress: getUpcomingAlertApproachProgress(
            alert.distanceMeters,
        ),
        distance: formatUpcomingAlertDistance(alert.distanceMeters) ?? 'Ahead',
    };
}

export function getPolicePresentation(
    alert,
    nextDescription,
    badge = defaultBadge,
) {
    const age = formatUpcomingAlertAge(alert.publishedAt);
    const street = typeof alert.street === 'string' ? alert.street.trim() : '';
    const suppliedSubtitle =
        typeof alert.subtitle === 'string' ? alert.subtitle.trim() : '';
    const subtitle =
        suppliedSubtitle ||
        [age && `Reported on Waze ${age}`, street && `near ${street}`]
            .filter(Boolean)
            .join(' ');
    return {
        ...badge,
        title: 'Police reported ahead',
        distance: formatUpcomingAlertDistance(alert.distanceMeters) ?? 'Ahead',
        subtitle: [subtitle, nextDescription].filter(Boolean).join('. '),
    };
}
