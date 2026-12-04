import { DirectionsCurrentLocationOption as SharedDirectionsCurrentLocationOption } from '../../packages/mobile-ui/search/directions-current-location-option';
import { searchUi } from './search-ui';

export function DirectionsCurrentLocationOption(props) {
    return <SharedDirectionsCurrentLocationOption {...props} ui={searchUi} />;
}
