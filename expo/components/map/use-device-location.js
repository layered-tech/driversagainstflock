import { createDeviceLocationHooks } from '../../packages/map-ui/camera/device-location';
import { publishAcceptedDeviceLocation } from './accepted-device-location';
import {
    getLocationCompassHeading,
    getLocationCourseHeading,
    getLocationUpdate,
    getSmoothedCourseHeading,
} from './geo';
import {
    addRoadMatchedLocationListener,
    addRoadMatchingSessionStateListener,
    getLastRoadMatchedLocationAsync,
    getPersistentRoadMatchingWatchIsActive,
    retainRoadMatchingSessionAsync,
    roadMatchingLocationIsSupported,
} from './road-matching-session';
import { getSharedMapUserLocation } from './shared-map-preferences-sync';

export { roadMatchingLocationIsSupported } from './road-matching-session';

export const {
    usePersistentRoadMatchingWatchIsActive,
    useCurrentLocation,
    useLocationWatch,
    useRoadMatchedLocationWatch,
    useHeadingWatch,
} = createDeviceLocationHooks({
    publishAcceptedDeviceLocation,
    getLocationCompassHeading,
    getLocationCourseHeading,
    getLocationUpdate,
    getSmoothedCourseHeading,
    addRoadMatchedLocationListener,
    addRoadMatchingSessionStateListener,
    getLastRoadMatchedLocationAsync,
    getPersistentRoadMatchingWatchIsActive,
    retainRoadMatchingSessionAsync,
    roadMatchingLocationIsSupported,
    getSharedMapUserLocation,
});
