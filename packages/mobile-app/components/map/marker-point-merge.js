function getMarkerPointId(markerPoint) {
    const osmId = markerPoint?.properties?.osm_id;

    if (osmId !== null && osmId !== undefined && String(osmId) !== '') {
        return `osm-node:${osmId}`;
    }

    const markerId = markerPoint?.properties?.id ?? markerPoint?.id;

    return markerId === null || markerId === undefined ? '' : String(markerId);
}

export function upsertMarkerPointList(currentPoints, incomingPoints) {
    const current = Array.isArray(currentPoints) ? currentPoints : [];
    const incoming = Array.isArray(incomingPoints) ? incomingPoints : [];
    const incomingById = new Map();

    for (const markerPoint of incoming) {
        const markerId = getMarkerPointId(markerPoint);

        if (markerId) {
            incomingById.set(markerId, markerPoint);
        }
    }

    const mergedPoints = current.map((markerPoint) => {
        const markerId = getMarkerPointId(markerPoint);

        if (!markerId || !incomingById.has(markerId)) {
            return markerPoint;
        }

        const replacement = incomingById.get(markerId);

        incomingById.delete(markerId);

        return replacement;
    });

    return [...mergedPoints, ...incomingById.values()];
}

// Verified OSM writes can reach the contributor before the local reader catches up.
export function createPendingMarkerEdits() {
    const edits = new Map();
    return {
        remember(points) {
            for (const point of points) {
                const id = point?.properties?.osm_id;
                const version = point?.properties?.osm_version;
                if (
                    id != null &&
                    version > 0 &&
                    version >= (edits.get(id)?.properties.osm_version ?? 0)
                ) {
                    edits.set(id, point);
                }
            }
        },
        reconcile(points, bounds) {
            if (!edits.size) return points;
            const visible = (point) => {
                const [lng, lat] =
                    point.location ?? point.geometry?.coordinates ?? [];
                return (
                    lat >= bounds.sw_lat &&
                    lat <= bounds.ne_lat &&
                    (bounds.sw_lng <= bounds.ne_lng
                        ? lng >= bounds.sw_lng && lng <= bounds.ne_lng
                        : lng >= bounds.sw_lng || lng <= bounds.ne_lng)
                );
            };
            const merged = points.filter((point) => {
                const id = point.properties?.osm_id;
                const pending = edits.get(id);
                if (!pending) return true;
                if (
                    point.properties.osm_version >=
                    pending.properties.osm_version
                ) {
                    edits.delete(id);
                    return true;
                }
                return false;
            });
            for (const point of edits.values()) {
                if (visible(point)) merged.push(point);
            }
            return merged;
        },
    };
}
