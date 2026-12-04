export function createPoliceMapFeatures(emptyCollection) {
    const policeAlertFeatureCollectionCache = new WeakMap();

    return function makeWazePoliceAlertFeatureCollection(policeAlerts) {
        if (!Array.isArray(policeAlerts)) {
            return emptyCollection;
        }

        const cached = policeAlertFeatureCollectionCache.get(policeAlerts);

        if (cached) {
            return cached;
        }

        const features = policeAlerts
            .map((policeAlert) => {
                if (!Array.isArray(policeAlert?.coordinate)) {
                    return null;
                }

                return {
                    type: 'Feature',
                    id: policeAlert.id,
                    geometry: {
                        type: 'Point',
                        coordinates: policeAlert.coordinate,
                    },
                    properties: {
                        numThumbsUp: policeAlert.numThumbsUp,
                        policeAlertId: String(policeAlert.id),
                        publishedAt: policeAlert.publishedAt,
                        reliability: policeAlert.reliability,
                        street: policeAlert.street,
                        subtype: policeAlert.subtype,
                    },
                };
            })
            .filter(Boolean);

        const collection = features.length
            ? {
                  type: 'FeatureCollection',
                  features,
              }
            : emptyCollection;

        policeAlertFeatureCollectionCache.set(policeAlerts, collection);

        return collection;
    };
}
