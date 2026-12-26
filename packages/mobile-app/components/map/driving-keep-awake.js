import { useKeepAwake } from 'expo-keep-awake';
import { useSyncExternalStore } from 'react';
import {
    addAutoPlaySessionStateListener,
    getAutoPlaySessionState,
} from '../auto-play-session-state';

function getCarConnectionStatus() {
    return getAutoPlaySessionState().isConnected;
}

function KeepPhoneAwake() {
    useKeepAwake(undefined, { suppressDeactivateWarnings: true });
    return null;
}

export function DrivingKeepAwake() {
    const carIsConnected = useSyncExternalStore(
        addAutoPlaySessionStateListener,
        getCarConnectionStatus,
    );

    return carIsConnected ? null : <KeepPhoneAwake />;
}
