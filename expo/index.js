import '@iternio/react-native-auto-play/installTimers';
import './lib/crashlytics';
import 'react-native-gesture-handler';
import './global.css';

import { AppRegistry, LogBox } from 'react-native';
import { IS_AUTOMOTIVE } from './lib/app-target';
import { installNetworkErrorMonitor } from './lib/network-error-monitor';
import registerAutoPlay from './components/auto-play';
import { setAutoPlayState } from './components/auto-play-state';
import { createAutomotiveNetworkStatusObserver } from './components/automotive/network-status';
import { startPresenceRuntime } from './components/map/alpr-presence-runtime';
import { API_BASE_URL } from './components/map/config';
import './components/map/road-matching-session';
import { loadSearchSavedLocations } from './components/map/saved-locations';
import { initializeScorecardRuntime } from './components/scorecard/scorecard-runtime-instance';
import { initializeAnalytics } from './lib/analytics';

LogBox.ignoreLogs([
    'InteractionManager has been deprecated and will be removed in a future release.',
]);

if (IS_AUTOMOTIVE) {
    installNetworkErrorMonitor({
        onRequestSettled: createAutomotiveNetworkStatusObserver({
            apiBaseURL: API_BASE_URL,
            onChange: (automotiveNetworkIssue) =>
                setAutoPlayState({ automotiveNetworkIssue }),
        }),
    });
}
void initializeAnalytics();
void initializeScorecardRuntime();
if (!IS_AUTOMOTIVE) {
    require('./components/watch/watch-runtime').initializeWatchRuntime();
}
void loadSearchSavedLocations().catch(() => {});
startPresenceRuntime();

if (IS_AUTOMOTIVE) {
    AppRegistry.registerComponent(
        'main',
        () =>
            require('./components/automotive/setup-screen')
                .AutomotiveSetupScreen,
    );
} else {
    require('expo-router/entry');
}

registerAutoPlay();
