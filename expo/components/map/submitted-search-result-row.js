import { SubmittedSearchResultRow as SharedSubmittedSearchResultRow } from '../../packages/mobile-ui/search/submitted-search-result-row';
import { searchUi } from './search-ui';

export function SubmittedSearchResultRow(props) {
    return <SharedSubmittedSearchResultRow {...props} ui={searchUi} />;
}
