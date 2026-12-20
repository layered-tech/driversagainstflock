import { SavedLocationSection as SharedSavedLocationSection } from '@shared/mobile-ui/search/saved-location-section';
import { searchUi } from './search-ui';

export function SavedLocationSection(props) {
    return <SharedSavedLocationSection {...props} ui={searchUi} />;
}
