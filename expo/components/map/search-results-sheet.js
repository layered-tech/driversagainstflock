import { SearchResultsSheet as SharedSearchResultsSheet } from '../../packages/mobile-ui/search/search-results-sheet';
import { searchUi } from './search-ui';
import { useSearchResultsContext } from './map-screen-context';

export function SearchResultsSheet() {
    const state = useSearchResultsContext();
    return <SharedSearchResultsSheet ui={searchUi} state={state} />;
}
