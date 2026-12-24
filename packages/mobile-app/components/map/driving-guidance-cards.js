import product from '@shared/mobile-app/product';
import { createGuidanceCards } from '@shared/map-ui/driving/guidance-cards';
import { DuoText } from '../design-system/duo-typography';
import { Icon } from '../design-system/icon';
import { DafButton } from '../design-system/primitives';
import {
    dafSemanticColors,
    getDafTheme,
    getNavigatorRouteStyle,
} from '../design-system/tokens';
import {
    DIRECTIONS_ROUTE_PRIVATE,
    getDirectionsManeuverCoordinate,
} from './directions';
import { ManeuverIcon } from './maneuver-icon';
import { NativeWindBottomSheetTouchableOpacity } from './native-components';

function getRoutePresentation(option, theme) {
    if (product.slug === 'navigator') {
        const style = getNavigatorRouteStyle(option?.routeKey);
        return {
            label: option?.routeLabel ?? 'Direct',
            isRoadLabel: true,
            icon: 'navigation',
            iconColor: style.color,
            badgeClassName: style.badgeClassName,
            textClassName: style.textClassName,
        };
    }
    if (option?.routeKey === DIRECTIONS_ROUTE_PRIVATE) {
        return {
            label: 'Private',
            icon: 'shield-check',
            iconColor: theme.text.brand,
            badgeClassName: 'bg-mobile-green050 dark:bg-daf-brand/[0.16]',
            textClassName: 'text-daf-text-brand dark:text-mobile-green400',
        };
    }
    return {
        label: 'Fastest',
        icon: 'zap',
        iconColor: dafSemanticColors.routeFast,
        badgeClassName: 'bg-daf-azure/10 dark:bg-daf-azure/[0.16]',
        textClassName: 'text-daf-azure',
    };
}

export const {
    ManeuverInstruction,
    ManeuverCard,
    ReroutingCard,
    DestinationCard,
} = createGuidanceCards({
    Text: DuoText,
    Icon,
    ManeuverIcon,
    Button: DafButton,
    SheetButton: NativeWindBottomSheetTouchableOpacity,
    getTheme: getDafTheme,
    getDirectionsManeuverCoordinate,
    iconOnAccent: dafSemanticColors.brandContrast,
    getRoutePresentation,
});
