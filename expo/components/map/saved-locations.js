import {
    getPrivateCacheItem,
    setPrivateCacheItem,
} from '../../lib/private-cache-storage';
import { APP_ENVIRONMENT } from './config';

import { createSavedLocationsStore } from '../../packages/places/saved-locations-store.js';

export {
    createSavedLocationFromPlace,
    createSearchResultFromSavedLocation,
    formatSavedLocationDescription,
    normalizeSavedLocation,
    savedLocationsMatch,
} from '../../packages/places/saved-location.js';

const savedLocationsStorageKey = (key) =>
    APP_ENVIRONMENT === 'e2e'
        ? key.replace('.mapSearch.', '.mapSearch.e2e.')
        : key;
const RECENT_LOCATIONS_STORAGE_KEY = savedLocationsStorageKey(
    'driversagainstflock.mapSearch.recentLocations.v1',
);
const FAVORITE_LOCATIONS_STORAGE_KEY = savedLocationsStorageKey(
    'driversagainstflock.mapSearch.favoriteLocations.v1',
);
const PRIMARY_LOCATIONS_STORAGE_KEY = savedLocationsStorageKey(
    'driversagainstflock.mapSearch.primaryLocations.v1',
);

export const {
    loadSearchSavedLocations,
    getSearchSavedLocationsSnapshot,
    addPrimaryLocationsListener,
    addSearchSavedLocationsListener,
    loadPrimaryLocations,
    savePrimaryLocation,
    addRecentLocation,
    toggleFavoriteLocation,
    updateFavoriteLocation,
} = createSavedLocationsStore({
    read: getPrivateCacheItem,
    write: setPrivateCacheItem,
    recentKey: RECENT_LOCATIONS_STORAGE_KEY,
    favoriteKey: FAVORITE_LOCATIONS_STORAGE_KEY,
    primaryKey: PRIMARY_LOCATIONS_STORAGE_KEY,
});
