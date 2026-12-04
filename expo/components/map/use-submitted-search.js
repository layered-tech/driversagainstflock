import { logMapSearchResultsLoaded, logMapSearchSubmitted } from './analytics';
import { searchTextPlaces } from './api';
import { PLACE_RESULT_CAMERA_ANIMATION_DURATION_MS } from './constants';
import { getSubmittedSearchResultsBounds } from './submitted-search-results-bounds';
import { useSubmittedSearch as useSharedSearch } from '../../packages/places/use-submitted-search';

const services = {
    logMapSearchResultsLoaded,
    logMapSearchSubmitted,
    searchTextPlaces,
    cameraAnimationDurationMs: PLACE_RESULT_CAMERA_ANIMATION_DURATION_MS,
    getSubmittedSearchResultsBounds,
};

export function useSubmittedSearch(options) {
    return useSharedSearch(options, services);
}
