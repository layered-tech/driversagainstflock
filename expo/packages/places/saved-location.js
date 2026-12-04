function getSafeString(value) {
    return typeof value === 'string' ? value.trim() : '';
}

function getSafeNumber(value) {
    if (value === null || value === undefined || value === '') {
        return null;
    }

    const number = Number(value);

    return Number.isFinite(number) ? number : null;
}

export function parseStoredLocations(value) {
    if (!value) {
        return [];
    }

    try {
        const locations = JSON.parse(value);

        return Array.isArray(locations)
            ? locations.map(normalizeSavedLocation).filter(Boolean)
            : [];
    } catch {
        return [];
    }
}

function getLocationKey(location) {
    return getSafeString(location?.placeId) || getSafeString(location?.id);
}

export function savedLocationsMatch(a, b) {
    const aKey = getLocationKey(a);
    const bKey = getLocationKey(b);

    return Boolean(aKey && bKey && aKey === bKey);
}

export function normalizeSavedLocation(location) {
    const placeId =
        getSafeString(location?.placeId) || getSafeString(location?.id);
    const id = getSafeString(location?.id) || placeId;
    const name =
        getSafeString(location?.name) ||
        getSafeString(location?.primaryText) ||
        getSafeString(location?.label);
    const address =
        getSafeString(location?.address) ||
        getSafeString(location?.secondaryText) ||
        getSafeString(location?.subtitle);
    const typeLabel =
        getSafeString(location?.typeLabel) ||
        getSafeString(location?.locationType) ||
        getSafeString(location?.type);
    const latitude =
        getSafeNumber(location?.latitude) ??
        getSafeNumber(location?.location?.latitude);
    const longitude =
        getSafeNumber(location?.longitude) ??
        getSafeNumber(location?.location?.longitude);
    const savedLocation = {
        id,
        placeId,
        name,
    };

    if (!placeId || !name) {
        return null;
    }

    if (address) {
        savedLocation.address = address;
    }

    if (typeLabel) {
        savedLocation.typeLabel = typeLabel;
    }

    if (latitude !== null && longitude !== null) {
        savedLocation.latitude = latitude;
        savedLocation.longitude = longitude;
    }

    if (Number.isFinite(location?.selectedAt)) {
        savedLocation.selectedAt = location.selectedAt;
    }

    if (Number.isFinite(location?.favoritedAt)) {
        savedLocation.favoritedAt = location.favoritedAt;
    }

    return savedLocation;
}

export function normalizePrimaryLocation(location) {
    const savedLocation = normalizeSavedLocation(location);

    if (
        !savedLocation ||
        !Number.isFinite(savedLocation.latitude) ||
        !Number.isFinite(savedLocation.longitude)
    ) {
        return null;
    }

    return savedLocation;
}

export function formatSavedLocationDescription(location) {
    const savedLocation = normalizeSavedLocation(location);

    if (!savedLocation) {
        return '';
    }

    if (!savedLocation.typeLabel) {
        return savedLocation.address || '';
    }

    if (!savedLocation.address) {
        return savedLocation.typeLabel;
    }

    if (savedLocation.address.startsWith(`${savedLocation.typeLabel} - `)) {
        return savedLocation.address;
    }

    return `${savedLocation.typeLabel} - ${savedLocation.address}`;
}

export function createSavedLocationFromPlace({
    result,
    place,
    name,
    address,
    typeLabel,
}) {
    return normalizeSavedLocation({
        address:
            address ||
            result?.address ||
            place?.formattedAddress ||
            place?.shortFormattedAddress ||
            '',
        id: place?.id || result?.id || result?.placeId,
        latitude: place?.location?.latitude,
        longitude: place?.location?.longitude,
        name: name || result?.primaryText || result?.label,
        placeId: result?.placeId || place?.id || result?.id,
        secondaryText: result?.secondaryText,
        typeLabel: typeLabel || result?.typeLabel,
    });
}

export function createSearchResultFromSavedLocation(location) {
    const savedLocation = normalizeSavedLocation(location);

    if (!savedLocation) {
        return null;
    }

    const description = formatSavedLocationDescription(savedLocation);

    return {
        address: savedLocation.address || '',
        id: savedLocation.id,
        label: [savedLocation.name, description].filter(Boolean).join(', '),
        placeId: savedLocation.placeId,
        primaryText: savedLocation.name,
        secondaryText: description,
        typeLabel: savedLocation.typeLabel || '',
    };
}
