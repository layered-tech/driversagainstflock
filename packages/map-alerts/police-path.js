import { makeUpcomingAlert } from './path-alert.js';

export const POLICE_ALERT_PATH_BUFFER_METERS = 120;

function getPoliceSubtitle(alert) {
    const location = [alert?.street, alert?.city]
        .filter((value) => typeof value === 'string' && value.trim())
        .join(', ');

    if (alert?.subtype === 'POLICE_HIDING') {
        return location ? `Hidden police · ${location}` : 'Hidden police';
    }

    return location ? `Reported on Waze · ${location}` : 'Reported on Waze';
}

export function getUpcomingPoliceReports(
    policeAlerts,
    { maximumPathDistanceMeters, pathProjection },
) {
    return Array.isArray(policeAlerts)
        ? policeAlerts
              .map((alert, index) =>
                  makeUpcomingAlert({
                      coordinate: alert?.coordinate,
                      id: String(alert?.id ?? `police-${index}`),
                      maximumPathDistanceMeters,
                      pathBufferMeters: POLICE_ALERT_PATH_BUFFER_METERS,
                      pathProjection,
                      source: alert,
                      subtitle: getPoliceSubtitle(alert),
                      title: 'Police reported ahead',
                      type: 'police',
                  }),
              )
              .filter(Boolean)
        : [];
}
