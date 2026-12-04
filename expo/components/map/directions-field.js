import { DirectionsField as SharedDirectionsField } from '../../packages/mobile-ui/search/directions-field';
import { searchUi } from './search-ui';

export function DirectionsField(props) {
    return <SharedDirectionsField {...props} ui={searchUi} />;
}
