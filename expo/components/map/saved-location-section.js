import { SavedLocationSection as SharedSavedLocationSection } from '../../packages/mobile-ui/search/saved-location-section';
import { searchUi } from './search-ui';

export function SavedLocationSection(props) {
    return <SharedSavedLocationSection {...props} ui={searchUi} />;
}
