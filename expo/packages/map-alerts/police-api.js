import {
    getStoredNumber,
    normalizeLongitude,
} from '../navigation-core/coordinates.js';
import { runAbortableOperation } from './abortable-operation.js';

export function normalizeWazePoliceAlert(alert, index) {
    const latitude = getStoredNumber(alert?.latitude);
    const longitude = getStoredNumber(alert?.longitude);

    if (
        latitude === null ||
        longitude === null ||
        latitude < -90 ||
        latitude > 90
    ) {
        return null;
    }

    return {
        city: typeof alert?.city === 'string' ? alert.city : '',
        confidence: getStoredNumber(alert?.confidence),
        coordinate: [normalizeLongitude(longitude), latitude],
        id: String(alert?.id ?? `police-alert-${index}`),
        numThumbsUp: getStoredNumber(alert?.num_thumbs_up) ?? 0,
        publishedAt:
            typeof alert?.published_at === 'string' ? alert.published_at : null,
        reliability: getStoredNumber(alert?.reliability),
        street: typeof alert?.street === 'string' ? alert.street : '',
        subtype: typeof alert?.subtype === 'string' ? alert.subtype : '',
    };
}

function normalizeWazePoliceAlerts(alerts) {
    if (!Array.isArray(alerts)) {
        return [];
    }

    return alerts.map(normalizeWazePoliceAlert).filter(Boolean);
}

async function readPoliceAlertsResponse(response) {
    const data = await response.json().catch(() => ({}));

    if (!response.ok || data?.ok === false) {
        const error = new Error(
            data?.error ||
                data?.message ||
                'Police alerts could not be loaded.',
        );
        const retryAfter = response.headers?.get('Retry-After');
        const seconds = Number(retryAfter);
        error.retryAfterMs = Number.isFinite(seconds)
            ? Math.max(0, seconds * 1000)
            : Math.max(0, Date.parse(retryAfter) - Date.now());
        throw error;
    }

    return normalizeWazePoliceAlerts(data?.result?.alerts);
}

export function createPoliceReportClient({
    fetchReports,
    buildReportURL,
    log = () => {},
    mocksEnabled = () => false,
    getMockWazePoliceAlerts,
}) {
    return async function getWazePoliceAlerts({ location, signal } = {}) {
        const latitude = getStoredNumber(location?.latitude);
        const longitude = getStoredNumber(location?.longitude);

        if (
            latitude === null ||
            longitude === null ||
            latitude < -90 ||
            latitude > 90
        ) {
            return [];
        }

        if (mocksEnabled()) {
            const mockAlerts = await getMockWazePoliceAlerts({
                center: { latitude, longitude },
                signal,
            });

            return normalizeWazePoliceAlerts(mockAlerts);
        }

        log({
            category: 'map.police_alerts',
            message: 'Police alerts requested',
        });

        try {
            const policeAlerts = await runAbortableOperation(async () => {
                const response = await fetchReports(
                    buildReportURL({
                        latitude,
                        longitude: normalizeLongitude(longitude),
                    }),
                    {
                        headers: {
                            Accept: 'application/json',
                        },
                        signal,
                    },
                );

                return readPoliceAlertsResponse(response);
            }, signal);

            log({
                category: 'map.police_alerts',
                data: {
                    resultCount: policeAlerts.length,
                },
                message: 'Police alerts loaded',
            });

            return policeAlerts;
        } catch (error) {
            const requestWasAborted =
                signal?.aborted === true || error?.name === 'AbortError';

            if (!requestWasAborted) {
                log({
                    category: 'api',
                    data: {
                        errorMessage: error?.message,
                        operation: 'Police alerts',
                    },
                    level: 'error',
                    message: 'Police alerts failed',
                });
            }

            throw error;
        }
    };
}
