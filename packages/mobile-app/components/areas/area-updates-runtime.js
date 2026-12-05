import { router } from 'expo-router';
import { AppState } from 'react-native';
import { notificationRoute } from './area-geometry';
import {
    notificationsModule,
    registerAreaNotifications,
} from './area-notifications';
import { hasAreaDevice } from './areas-api';

export function startAreaUpdates(refresh, syncWatchAreas) {
    const sync = () => {
        refresh({ initialize: false });
        hasAreaDevice()
            .then((exists) => (exists ? registerAreaNotifications() : null))
            .catch(() => {});
    };
    sync();
    const listener = AppState.addEventListener('change', (state) => {
        if (state === 'active') sync();
    });
    const timer = setInterval(() => {
        if (AppState.currentState === 'active') refresh({ initialize: false });
    }, 60000);
    const notifications = notificationsModule();
    let active = true;
    let lastResponseId;
    const onResponse = (response) => {
        const id = response?.notification?.request?.identifier;
        const route = notificationRoute(
            response?.notification?.request?.content?.data,
        );
        if (active && route && id !== lastResponseId) {
            lastResponseId = id;
            router.push(route);
            notifications.clearLastNotificationResponseAsync();
        }
    };
    notifications?.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
        }),
    });
    notifications
        ?.getLastNotificationResponseAsync()
        .then(onResponse)
        .catch(() => {});
    const responseListener =
        notifications?.addNotificationResponseReceivedListener(onResponse);
    const receivedListener = notifications?.addNotificationReceivedListener(
        () => {
            refresh({ initialize: false });
            syncWatchAreas();
        },
    );
    const tokenListener = notifications?.addPushTokenListener(
        (devicePushToken) =>
            registerAreaNotifications({ devicePushToken }).catch(() => {}),
    );
    return () => {
        active = false;
        listener.remove();
        clearInterval(timer);
        responseListener?.remove();
        receivedListener?.remove();
        tokenListener?.remove();
    };
}
