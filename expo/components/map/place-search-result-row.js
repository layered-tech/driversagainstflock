import { PlaceSearchResultRow as SharedPlaceSearchResultRow } from '../../packages/mobile-ui/search/place-search-result-row';
import { searchUi } from './search-ui';

export function PlaceSearchResultRow(props) {
    return <SharedPlaceSearchResultRow {...props} ui={searchUi} />;
}
