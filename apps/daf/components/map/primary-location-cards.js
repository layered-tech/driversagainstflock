import { PrimaryLocationCards as SharedPrimaryLocationCards } from '@shared/mobile-ui/search/primary-location-cards';
import { searchUi } from './search-ui';

export function PrimaryLocationCards(props) {
    return <SharedPrimaryLocationCards {...props} ui={searchUi} />;
}
