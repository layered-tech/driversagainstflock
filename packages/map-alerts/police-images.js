import mobilePalette from '@shared/mobile-ui/palette';
import Mapbox from '@rnmapbox/maps';
import Svg, { Path } from 'react-native-svg';
import {
    POLICE_ALERT_GENERIC_IMAGE,
    POLICE_ALERT_HIDING_IMAGE,
} from './police-symbols.js';

const POLICE_BADGE_SHIELD_PATH =
    'M24 4 L40.5 10.2 V21.8 C40.5 32.6 33.9 40.7 24 44 C14.1 40.7 7.5 32.6 7.5 21.8 V10.2 Z';
const POLICE_BADGE_STAR_PATH =
    'M24 16 L26.23 21.93 L32.56 22.22 L27.61 26.17 L29.29 32.28 L24 28.8 L18.71 32.28 L20.39 26.17 L15.44 22.22 L21.77 21.93 Z';
const POLICE_HIDING_BUSH_PATH =
    'M5 45.5 C4.5 37.5 8 31.5 14 31.8 C16.5 26.5 25 26 28 30.5 C34.5 27.5 41.5 32.5 42.5 45.5 Z';
function PoliceBadgeShield() {
    return (
        <>
            <Path
                d={POLICE_BADGE_SHIELD_PATH}
                fill={mobilePalette.azure500}
                stroke="#ffffff"
                strokeLinejoin="round"
                strokeWidth={3}
            />
            <Path d={POLICE_BADGE_STAR_PATH} fill="#ffffff" />
        </>
    );
}

export function PoliceAlertImages() {
    return (
        <Mapbox.Images>
            <Mapbox.Image name={POLICE_ALERT_GENERIC_IMAGE}>
                <Svg height={48} viewBox="0 0 48 48" width={48}>
                    <PoliceBadgeShield />
                </Svg>
            </Mapbox.Image>

            {/* POLICE_HIDING: the same badge ducked behind a bush so speed traps
          read differently from visible police at a glance. */}
            <Mapbox.Image name={POLICE_ALERT_HIDING_IMAGE}>
                <Svg height={48} viewBox="0 0 48 48" width={48}>
                    <PoliceBadgeShield />
                    <Path
                        d={POLICE_HIDING_BUSH_PATH}
                        fill={mobilePalette.green600}
                        stroke="#ffffff"
                        strokeLinejoin="round"
                        strokeWidth={3}
                    />
                </Svg>
            </Mapbox.Image>
        </Mapbox.Images>
    );
}
