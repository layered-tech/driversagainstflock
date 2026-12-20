import mobilePalette from '@shared/mobile-ui/palette';
import {
    formatUpcomingAlertDistance,
    getUpcomingAlertApproachProgress,
} from '@shared/map-alerts/alert-formatters.js';
import {
    getCompactPolicePresentation,
    getPoliceDescription,
    getPolicePresentation,
} from '@shared/map-alerts/police-presentation.js';
import {
    getAutomotiveAlertKey,
    getAutomotiveAlertsAllowedByHistory,
} from './automotive-alert-policy.js';

export {
    formatUpcomingAlertAge,
    formatUpcomingAlertDistance,
    getUpcomingAlertApproachProgress,
} from '@shared/map-alerts/alert-formatters.js';

const policeBadge = {
    accentColor: mobilePalette.azure500,
    icon: 'shield',
    iconBackgroundClassName: 'bg-daf-azure/15 dark:bg-daf-azure/20',
};

function getAlertId(alert, index) {
    const id = alert?.id;

    return id === null || id === undefined || id === ''
        ? `upcoming-alert-${index}`
        : String(id);
}

function getTrimmedString(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function getAlertSource(alert) {
    return alert?.source &&
        typeof alert.source === 'object' &&
        !Array.isArray(alert.source)
        ? alert.source
        : null;
}

function getAlprSourceLabel(alert) {
    const tags = getAlertSource(alert)?.tags;
    const label = [
        tags?.brand,
        tags?.manufacturer,
        alert?.subtitle,
        tags?.operator,
        tags?.name,
    ]
        .map(getTrimmedString)
        .find(Boolean);

    return (
        label?.replace(/^flock safety$/i, 'Flock') ??
        'OpenStreetMap ALPR reader'
    );
}

function getVisibleUpcomingAlertEntries(alerts, dismissedAlertIds) {
    if (!Array.isArray(alerts)) {
        return [];
    }

    return alerts.flatMap((alert, index) => {
        const type = alert?.type;
        const alertId = getAlertId(alert, index);

        if (
            (type !== 'alpr' && type !== 'police') ||
            dismissedAlertIds?.has?.(alertId)
        ) {
            return [];
        }

        return [{ alert, id: alertId, index }];
    });
}

function getUpcomingAlertDistanceForSort(alert) {
    const distance = Number(alert?.distanceMeters);

    return Number.isFinite(distance) && distance >= 0
        ? distance
        : Number.POSITIVE_INFINITY;
}

function getClosestUpcomingAlert(entries, type) {
    return entries.reduce((closestEntry, entry) => {
        if (entry.alert.type !== type) {
            return closestEntry;
        }

        if (!closestEntry) {
            return entry;
        }

        const candidateDistance = getUpcomingAlertDistanceForSort(entry.alert);
        const closestDistance = getUpcomingAlertDistanceForSort(
            closestEntry.alert,
        );

        return candidateDistance < closestDistance ||
            (candidateDistance === closestDistance &&
                entry.index < closestEntry.index)
            ? entry
            : closestEntry;
    }, null);
}

function getCompactUpcomingAlertPresentation(entry, now) {
    const { alert, id } = entry;
    if (alert.type === 'police')
        return getCompactPolicePresentation(entry, now, policeBadge);
    return {
        accentColor: mobilePalette.alert500,
        alert,
        approachProgress: getUpcomingAlertApproachProgress(
            alert.distanceMeters,
        ),
        distance: formatUpcomingAlertDistance(alert.distanceMeters) ?? 'Ahead',
        id,
        icon: 'camera',
        iconBackgroundClassName: 'bg-daf-alert/15 dark:bg-daf-alert/20',
        subtitle: [getAlprSourceLabel(alert), 'on your route'].join(' · '),
        title: 'ALPR camera',
        type: alert.type,
    };
}

export function getVisibleUpcomingAlerts(alerts, dismissedAlertIds) {
    return getVisibleUpcomingAlertEntries(alerts, dismissedAlertIds).map(
        ({ alert }) => alert,
    );
}

export function getNextPhoneDrivingAlert(
    alerts,
    dismissedAlertIds,
    history,
    currentAlertKey = null,
    now = Date.now(),
) {
    const eligible = getAutomotiveAlertsAllowedByHistory({
        alerts,
        currentAlertKey,
        history,
        now,
    });
    const visible = getVisibleUpcomingAlertEntries(eligible, dismissedAlertIds);
    const current = visible.find(
        ({ alert }) => getAutomotiveAlertKey(alert) === currentAlertKey,
    );
    if (current) {
        return current.alert;
    }

    return (
        visible.reduce((closest, candidate) => {
            if (!closest) {
                return candidate;
            }

            return getUpcomingAlertDistanceForSort(candidate.alert) <
                getUpcomingAlertDistanceForSort(closest.alert)
                ? candidate
                : closest;
        }, null)?.alert ?? null
    );
}

export function getDrivingAlertsPresentation(
    alerts,
    dismissedAlertIds,
    now = Date.now(),
) {
    const visibleAlertEntries = getVisibleUpcomingAlertEntries(
        alerts,
        dismissedAlertIds,
    );
    const displayedAlertEntries = [
        getClosestUpcomingAlert(visibleAlertEntries, 'police'),
        getClosestUpcomingAlert(visibleAlertEntries, 'alpr'),
    ].filter(Boolean);

    if (!displayedAlertEntries.length) {
        return null;
    }

    return {
        alerts: displayedAlertEntries.map((entry) =>
            getCompactUpcomingAlertPresentation(entry, now),
        ),
        dismissalAlertIds: displayedAlertEntries.map(({ id }) => id),
        variant: displayedAlertEntries.length === 2 ? 'combined' : 'single',
    };
}

export function getUpcomingAlertPresentation(alert, nextAlert) {
    if (alert?.type !== 'alpr' && alert?.type !== 'police') {
        return null;
    }

    const nextDistance = formatUpcomingAlertDistance(nextAlert?.distanceMeters);
    const nextAlertDescription = nextAlert
        ? `${
              nextAlert.type === 'police'
                  ? getPoliceDescription(nextAlert)
                  : 'ALPR camera'
          }${nextDistance ? ` ${nextDistance} ahead` : ' ahead'}`
        : null;

    if (alert.type === 'police')
        return getPolicePresentation(alert, nextAlertDescription, policeBadge);

    const street = getTrimmedString(alert.street);
    const primarySubtitle =
        getTrimmedString(alert.subtitle) ??
        (street
            ? `ALPR camera near ${street}`
            : 'ALPR camera on your current path');
    return {
        accentColor: mobilePalette.alert500,
        distance: formatUpcomingAlertDistance(alert.distanceMeters) ?? 'Ahead',
        icon: 'camera',
        iconBackgroundClassName: 'bg-daf-alert/15 dark:bg-daf-alert/20',
        subtitle: [primarySubtitle, nextAlertDescription]
            .filter(Boolean)
            .join('. '),
        title: 'ALPR camera ahead',
    };
}

export function getUpcomingAlertId(alert, index) {
    return getAlertId(alert, index);
}

export function getNextUpcomingAlert(primaryAlert, alerts) {
    if (!primaryAlert || !Array.isArray(alerts)) {
        return null;
    }

    return (
        alerts.find((alert) => alert.type !== primaryAlert.type) ??
        alerts.find((alert) => alert !== primaryAlert) ??
        null
    );
}
