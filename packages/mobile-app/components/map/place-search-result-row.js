import { PlaceSearchResultRow as SharedPlaceSearchResultRow } from '@shared/mobile-ui/search/place-search-result-row';
import { searchUi } from './search-ui';

export function PlaceSearchResultRow(props) {
    return <SharedPlaceSearchResultRow {...props} ui={searchUi} />;
}
