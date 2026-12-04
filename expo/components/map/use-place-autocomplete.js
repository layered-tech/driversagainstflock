import { createPlaceSearchSessionToken } from '../../lib/place-search-session';
import {
    getPlaceSearchLocationBias,
    getPlaceSearchLocationBiasKey,
    getPlaceSearchOrigin,
    searchPlaces,
} from './api';
import { usePlaceAutocomplete as useSharedSearch } from '../../packages/places/use-place-autocomplete';

export { PLACE_AUTOCOMPLETE_DEBOUNCE_MS } from '../../packages/places/use-place-autocomplete';

const services = {
    createPlaceSearchSessionToken,
    getPlaceSearchLocationBias,
    getPlaceSearchLocationBiasKey,
    getPlaceSearchOrigin,
    searchPlaces,
};

export function usePlaceAutocomplete(options) {
    return useSharedSearch(options, services);
}
