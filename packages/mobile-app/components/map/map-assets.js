import mobilePalette from '@shared/mobile-ui/palette';
import Mapbox from '@rnmapbox/maps';
import Svg, { Circle, Path } from 'react-native-svg';
import { ConeOfViewImage } from './cone-of-view-image';
import { coneImageName } from './cone-view-styles';
import { MAPBOX_ACCESS_TOKEN } from './config';
import {
    ALPR_SYMBOL_IMAGES,
    ANDROID_AUTO_NAVIGATION_PUCK_BEARING_IMAGE,
    ANDROID_AUTO_NAVIGATION_PUCK_SHADOW_IMAGE,
    MARKER_CONE_ZOOM_STYLES,
    NAVIGATION_PUCK_BEARING_IMAGE,
    NAVIGATION_PUCK_SHADOW_IMAGE,
    NAVIGATION_PUCK_TOP_TRANSPARENT_IMAGE,
} from './constants';
import {
    AUTO_PLAY_NAVIGATION_PUCK_SIZE,
    NAVIGATION_PUCK_SIZE,
} from './navigation-puck-layout';

if (MAPBOX_ACCESS_TOKEN) {
    Mapbox.setAccessToken(MAPBOX_ACCESS_TOKEN);
}

const DEFAULT_CONE_VARIANTS = ['flat'];

export function MarkerConeImages({ variants = DEFAULT_CONE_VARIANTS } = {}) {
    return (
        <Mapbox.Images>
            {variants.flatMap((variant) =>
                MARKER_CONE_ZOOM_STYLES.map((coneStyle) => (
                    <Mapbox.Image
                        key={coneImageName(coneStyle.imageName, variant)}
                        name={coneImageName(coneStyle.imageName, variant)}
                    >
                        <ConeOfViewImage
                            coneStyle={coneStyle}
                            variant={variant}
                        />
                    </Mapbox.Image>
                )),
            )}
        </Mapbox.Images>
    );
}

export function AlprMarkerImages() {
    return <Mapbox.Images images={ALPR_SYMBOL_IMAGES} />;
}

export { PoliceAlertImages } from '@shared/map-alerts/police-images';

function NavigationPuckShadowSvg({ height, width }) {
    return (
        <Svg height={height} viewBox="0 0 72 80" width={width}>
            <Path
                d="M36 10 L60 66 L36 52 L12 66 Z"
                fill={mobilePalette.ink500}
                fillOpacity={0.16}
            />
        </Svg>
    );
}

function NavigationPuckBearingSvg({ height, width }) {
    return (
        <Svg height={height} viewBox="0 0 72 80" width={width}>
            <Path
                d="M36 5 L58 66 L36 51 L14 66 Z"
                fill={mobilePalette.green600}
                stroke={mobilePalette.puckStroke}
                strokeLinejoin="round"
                strokeWidth={7}
            />
            <Path
                d="M36 5 L56 62 L36 48 L16 62 Z"
                fill={mobilePalette.green500}
                stroke="#ffffff"
                strokeLinejoin="round"
                strokeWidth={3.75}
            />
        </Svg>
    );
}

export function NavigationPuckImages({
    autoPlayNavigationPuckSize = AUTO_PLAY_NAVIGATION_PUCK_SIZE,
    navigationPuckSize = NAVIGATION_PUCK_SIZE,
}) {
    return (
        <Mapbox.Images>
            {/* The iOS Mapbox SDK substitutes its built-in blue location dot
          whenever the puck's topImage is nil, drawing it on top of the
          custom bearing arrow. Registering a fully transparent top image
          lets the navigation puck suppress that fallback. */}
            <Mapbox.Image name={NAVIGATION_PUCK_TOP_TRANSPARENT_IMAGE}>
                <Svg height={4} viewBox="0 0 4 4" width={4}>
                    <Circle
                        cx={2}
                        cy={2}
                        fill="#000000"
                        fillOpacity={0}
                        r={2}
                    />
                </Svg>
            </Mapbox.Image>

            <Mapbox.Image name={NAVIGATION_PUCK_SHADOW_IMAGE}>
                <NavigationPuckShadowSvg
                    height={navigationPuckSize}
                    width={navigationPuckSize}
                />
            </Mapbox.Image>

            <Mapbox.Image name={NAVIGATION_PUCK_BEARING_IMAGE}>
                <NavigationPuckBearingSvg
                    height={navigationPuckSize}
                    width={navigationPuckSize}
                />
            </Mapbox.Image>

            <Mapbox.Image name={ANDROID_AUTO_NAVIGATION_PUCK_SHADOW_IMAGE}>
                <NavigationPuckShadowSvg
                    height={autoPlayNavigationPuckSize}
                    width={autoPlayNavigationPuckSize}
                />
            </Mapbox.Image>

            <Mapbox.Image name={ANDROID_AUTO_NAVIGATION_PUCK_BEARING_IMAGE}>
                <NavigationPuckBearingSvg
                    height={autoPlayNavigationPuckSize}
                    width={autoPlayNavigationPuckSize}
                />
            </Mapbox.Image>
        </Mapbox.Images>
    );
}
