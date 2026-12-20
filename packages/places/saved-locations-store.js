import {
    createEmptyPrimaryLocations,
    parseStoredPrimaryLocations,
    updatePrimaryLocations,
} from './primary-locations.js';
import {
    normalizePrimaryLocation,
    normalizeSavedLocation,
    parseStoredLocations,
    savedLocationsMatch,
} from './saved-location.js';

export function createSavedLocationsStore({
    read,
    write,
    recentKey,
    favoriteKey,
    primaryKey,
}) {
    const RECENT_LOCATIONS_LIMIT = 5;

    const primaryLocationsListeners = new Set();
    const searchSavedLocationsListeners = new Set();
    const locationLoads = new Map();
    const locationWrites = new Map();
    const loadedLocationKeys = new Set();
    const locationStateKeys = {
        [recentKey]: 'recentLocations',
        [favoriteKey]: 'favoriteLocations',
        [primaryKey]: 'primaryLocations',
    };
    let savedLocationsSnapshot = {
        favoriteLocations: [],
        primaryLocations: createEmptyPrimaryLocations(),
        recentLocations: [],
    };

    function publishLocations(key, locations) {
        loadedLocationKeys.add(key);
        savedLocationsSnapshot = {
            ...savedLocationsSnapshot,
            [locationStateKeys[key]]: locations,
        };
        searchSavedLocationsListeners.forEach((listener) => {
            try {
                listener(savedLocationsSnapshot);
            } catch {}
        });
    }

    function queueLocationUpdate(key, update) {
        const operation = (locationWrites.get(key) ?? Promise.resolve())
            .catch(() => {})
            .then(update);

        locationWrites.set(key, operation);
        const release = () => {
            if (locationWrites.get(key) === operation) {
                locationWrites.delete(key);
            }
        };
        operation.then(release, release);

        return operation;
    }

    function notifyPrimaryLocationsListeners(primaryLocations) {
        primaryLocationsListeners.forEach((listener) => {
            try {
                listener(primaryLocations);
            } catch {}
        });
    }

    function loadLocations(key, parse = parseStoredLocations) {
        if (!locationLoads.has(key)) {
            const load = Promise.resolve()
                .then(() => read(key))
                .then((storedValue) => {
                    const locations = parse(storedValue);

                    publishLocations(key, locations);

                    return locations;
                })
                .catch((error) => {
                    locationLoads.delete(key);
                    throw error;
                });

            locationLoads.set(key, load);
        }

        return locationLoads.get(key);
    }

    async function setLocations(key, locations) {
        await write(key, JSON.stringify(locations));
        locationLoads.set(key, Promise.resolve(locations));
        publishLocations(key, locations);
    }

    async function loadSearchSavedLocations() {
        await Promise.all([
            loadLocations(recentKey),
            loadLocations(favoriteKey),
            loadPrimaryLocations(),
        ]);

        return savedLocationsSnapshot;
    }

    function getSearchSavedLocationsSnapshot(category = null) {
        const categoryKey =
            category === 'Recents'
                ? recentKey
                : category === 'Favorites'
                  ? favoriteKey
                  : null;

        if (
            categoryKey
                ? !loadedLocationKeys.has(categoryKey)
                : loadedLocationKeys.size === 0
        ) {
            return null;
        }

        return savedLocationsSnapshot;
    }

    function addPrimaryLocationsListener(listener) {
        primaryLocationsListeners.add(listener);

        return () => {
            primaryLocationsListeners.delete(listener);
        };
    }

    function addSearchSavedLocationsListener(listener) {
        searchSavedLocationsListeners.add(listener);

        return () => {
            searchSavedLocationsListeners.delete(listener);
        };
    }

    async function loadPrimaryLocations() {
        return loadLocations(primaryKey, (storedValue) =>
            parseStoredPrimaryLocations(storedValue, normalizePrimaryLocation),
        );
    }

    async function savePrimaryLocation(type, location) {
        return queueLocationUpdate(primaryKey, async () => {
            const primaryLocations = await loadPrimaryLocations();
            const normalizedLocation =
                location === null ? null : normalizePrimaryLocation(location);

            if (location !== null && !normalizedLocation) {
                throw new Error('This place has no usable location.');
            }

            const updatedLocations = updatePrimaryLocations(
                primaryLocations,
                type,
                normalizedLocation,
                (primaryLocation) => primaryLocation,
            );

            const savedPrimaryLocations = {
                ...createEmptyPrimaryLocations(),
                ...updatedLocations,
            };

            await setLocations(primaryKey, savedPrimaryLocations);
            notifyPrimaryLocationsListeners(savedPrimaryLocations);

            return savedPrimaryLocations;
        });
    }

    async function addRecentLocation(location) {
        return queueLocationUpdate(recentKey, async () => {
            const savedLocation = normalizeSavedLocation(location);

            if (!savedLocation) {
                return loadLocations(recentKey);
            }

            const recentLocations = await loadLocations(recentKey);
            const updatedLocations = [
                {
                    ...savedLocation,
                    selectedAt: Date.now(),
                },
                ...recentLocations.filter((recentLocation) => {
                    return !savedLocationsMatch(recentLocation, savedLocation);
                }),
            ].slice(0, RECENT_LOCATIONS_LIMIT);

            await setLocations(recentKey, updatedLocations);

            return updatedLocations;
        });
    }

    async function toggleFavoriteLocation(location) {
        return queueLocationUpdate(favoriteKey, async () => {
            const savedLocation = normalizeSavedLocation(location);
            const favoriteLocations = await loadLocations(favoriteKey);

            if (!savedLocation) {
                return {
                    favoriteLocations,
                    isFavorite: false,
                };
            }

            const isFavorite = favoriteLocations.some((favoriteLocation) => {
                return savedLocationsMatch(favoriteLocation, savedLocation);
            });
            const updatedLocations = isFavorite
                ? favoriteLocations.filter((favoriteLocation) => {
                      return !savedLocationsMatch(
                          favoriteLocation,
                          savedLocation,
                      );
                  })
                : [
                      {
                          ...savedLocation,
                          favoritedAt: Date.now(),
                      },
                      ...favoriteLocations,
                  ];

            await setLocations(favoriteKey, updatedLocations);

            return {
                favoriteLocations: updatedLocations,
                isFavorite: !isFavorite,
            };
        });
    }

    async function updateFavoriteLocation(location) {
        return queueLocationUpdate(favoriteKey, async () => {
            const savedLocation = normalizeSavedLocation(location);
            const favoriteLocations = await loadLocations(favoriteKey);

            if (!savedLocation) {
                return favoriteLocations;
            }

            let didUpdate = false;
            const updatedLocations = favoriteLocations.map(
                (favoriteLocation) => {
                    if (!savedLocationsMatch(favoriteLocation, savedLocation)) {
                        return favoriteLocation;
                    }

                    const updatedLocation = {
                        ...favoriteLocation,
                        ...savedLocation,
                        favoritedAt:
                            favoriteLocation.favoritedAt ??
                            savedLocation.favoritedAt ??
                            Date.now(),
                    };

                    if (
                        Object.keys(updatedLocation).every(
                            (key) =>
                                updatedLocation[key] === favoriteLocation[key],
                        )
                    ) {
                        return favoriteLocation;
                    }

                    didUpdate = true;

                    return updatedLocation;
                },
            );

            if (didUpdate) {
                await setLocations(favoriteKey, updatedLocations);
            }

            return didUpdate ? updatedLocations : favoriteLocations;
        });
    }

    return {
        loadSearchSavedLocations,
        getSearchSavedLocationsSnapshot,
        addPrimaryLocationsListener,
        addSearchSavedLocationsListener,
        loadPrimaryLocations,
        savePrimaryLocation,
        addRecentLocation,
        toggleFavoriteLocation,
        updateFavoriteLocation,
    };
}
