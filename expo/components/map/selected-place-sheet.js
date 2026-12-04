import { SelectedPlaceSheet as SharedSelectedPlaceSheet } from '../../packages/mobile-ui/search/selected-place-sheet';
import { searchUi } from './search-ui';
import { usePlaceSheetContext } from './map-screen-context';
import { useDuoDevice } from '../root/duo-device-context';

export function SelectedPlaceSheet() {
    const state = usePlaceSheetContext();
    const duo = useDuoDevice();
    return <SharedSelectedPlaceSheet ui={searchUi} state={state} duo={duo} />;
}
