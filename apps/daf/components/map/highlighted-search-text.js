import { HighlightedSearchText as SharedHighlightedSearchText } from '@shared/mobile-ui/search/highlighted-search-text';
import { searchUi } from './search-ui';

export function HighlightedSearchText(props) {
    return <SharedHighlightedSearchText {...props} ui={searchUi} />;
}
