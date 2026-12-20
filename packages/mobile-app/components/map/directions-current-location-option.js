import { DirectionsCurrentLocationOption as SharedDirectionsCurrentLocationOption } from '@shared/mobile-ui/search/directions-current-location-option';
import { searchUi } from './search-ui';

export function DirectionsCurrentLocationOption(props) {
    return <SharedDirectionsCurrentLocationOption {...props} ui={searchUi} />;
}
