import mobilePalette from '@shared/mobile-ui/palette';
import { MAX_ZOOM_LEVEL } from '../map-ui/camera/map-bounds.js';
import Mapbox from '@rnmapbox/maps';
import {
    POLICE_ALERT_GENERIC_IMAGE,
    POLICE_ALERT_HIDING_IMAGE,
    POLICE_ALERT_HIDING_SUBTYPE,
} from './police-symbols.js';

const POLICE_ALERT_HALO_LAYER_STYLE = {
    circleColor: mobilePalette.azure500,
    circleOpacity: 0.18,
    circlePitchAlignment: 'viewport',
    circleRadius: [
        'interpolate',
        ['linear'],
        ['zoom'],
        1,
        14,
        8,
        16,
        13,
        18,
        17,
        21,
    ],
};
const POLICE_ALERT_ICON_IMAGE_EXPRESSION = [
    'match',
    ['get', 'subtype'],
    POLICE_ALERT_HIDING_SUBTYPE,
    POLICE_ALERT_HIDING_IMAGE,
    POLICE_ALERT_GENERIC_IMAGE,
];
const POLICE_ALERT_ICON_SIZE_EXPRESSION = [
    'interpolate',
    ['linear'],
    ['zoom'],
    1,
    0.42,
    8,
    0.5,
    13,
    0.6,
    17,
    0.7,
    MAX_ZOOM_LEVEL,
    0.78,
];
const POLICE_ALERT_SYMBOL_LAYER_STYLE = {
    iconAllowOverlap: true,
    iconIgnorePlacement: true,
    iconImage: POLICE_ALERT_ICON_IMAGE_EXPRESSION,
    iconPitchAlignment: 'viewport',
    iconRotationAlignment: 'viewport',
    iconSize: POLICE_ALERT_ICON_SIZE_EXPRESSION,
};
export function PoliceReportLayer({ policeAlertFeatureCollection }) {
    return (
        <Mapbox.ShapeSource
            id="police-alerts-source"
            shape={policeAlertFeatureCollection}
        >
            <Mapbox.CircleLayer
                id="police-alert-halos"
                style={POLICE_ALERT_HALO_LAYER_STYLE}
            />
            <Mapbox.SymbolLayer
                id="police-alert-symbols"
                style={POLICE_ALERT_SYMBOL_LAYER_STYLE}
            />
        </Mapbox.ShapeSource>
    );
}
