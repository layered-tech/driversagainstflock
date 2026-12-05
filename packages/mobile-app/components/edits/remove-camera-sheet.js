import mobilePalette from '@shared/mobile-ui/palette';
import { BottomSheetBackdrop } from '@gorhom/bottom-sheet';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    Platform,
    Text,
    useColorScheme,
    useWindowDimensions,
    View,
} from 'react-native';
import { useAuth } from '../../lib/auth';
import { REMOVAL_REASONS } from '../../lib/osm/edit-tags';
import { useSafeAreaInsets } from '../../lib/safe-area-insets';
import { useContribute } from '../contribute/contribute-state';
import { Icon } from '../design-system/icon';
import {
    DafButton,
    DafChip,
    DafSectionLabel,
} from '../design-system/primitives';
import { dafColors } from '../design-system/tokens';
import {
    NativeWindBottomSheetModal,
    NativeWindBottomSheetScrollView,
} from '../map/native-components';

function getRemoveSheetSubtitle(node) {
    if (!node) {
        return '';
    }

    const hasLocation =
        Number.isFinite(node.latitude) && Number.isFinite(node.longitude);

    return hasLocation
        ? `node/${node.id} · ${node.latitude.toFixed(4)}, ${node.longitude.toFixed(4)}`
        : `node/${node.id}`;
}

export function RemoveCameraSheet({ isOpen, node, onDismiss, onStaged }) {
    const { height: windowHeight } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const isDarkMode = useColorScheme() === 'dark';
    const { user } = useAuth();
    const { stageRemoval } = useContribute();
    const sheetRef = useRef(null);
    const sheetWasPresentedRef = useRef(false);
    const [removeError, setRemoveError] = useState(null);
    const [removeStatus, setRemoveStatus] = useState('idle');
    const [selectedReason, setSelectedReason] = useState(
        REMOVAL_REASONS[0].value,
    );
    const removeIsInFlightRef = useRef(false);
    const isRemoving = removeStatus === 'removing';
    const userName = user?.name ?? 'you';

    useEffect(() => {
        if (isOpen) {
            sheetWasPresentedRef.current = true;
            sheetRef.current?.present();
        } else if (sheetWasPresentedRef.current) {
            sheetWasPresentedRef.current = false;
            sheetRef.current?.dismiss();
        }
    }, [isOpen]);

    const renderBackdrop = useCallback(
        (backdropProps) => (
            <BottomSheetBackdrop
                {...backdropProps}
                appearsOnIndex={0}
                disappearsOnIndex={-1}
                opacity={Platform.isPad ? 0.28 : 0.45}
                pressBehavior={isRemoving ? 'none' : 'close'}
            />
        ),
        [isRemoving],
    );

    const handleSheetDismiss = useCallback(() => {
        sheetWasPresentedRef.current = false;
        setRemoveError(null);
        setRemoveStatus('idle');
        setSelectedReason(REMOVAL_REASONS[0].value);
        onDismiss?.();
    }, [onDismiss]);

    const handleCancelPress = useCallback(() => {
        sheetRef.current?.dismiss();
    }, []);

    const handleConfirmPress = useCallback(async () => {
        if (removeIsInFlightRef.current || !node) {
            return;
        }

        removeIsInFlightRef.current = true;
        setRemoveError(null);
        setRemoveStatus('removing');

        try {
            await stageRemoval(node, selectedReason);

            setRemoveStatus('idle');
            sheetRef.current?.dismiss();
            onStaged?.();
        } catch (error) {
            setRemoveError(
                error?.message ??
                    'Adding the removal to your changeset failed.',
            );
            setRemoveStatus('error');
        } finally {
            removeIsInFlightRef.current = false;
        }
    }, [node, onStaged, selectedReason, stageRemoval]);

    return (
        <NativeWindBottomSheetModal
            ref={sheetRef}
            tabletPresentation="confirmation"
            backdropComponent={renderBackdrop}
            backgroundStyle={{
                backgroundColor: isDarkMode ? mobilePalette.ink850 : '#ffffff',
            }}
            enableDynamicSizing
            enableOverDrag={false}
            enablePanDownToClose={!isRemoving}
            handleIndicatorStyle={{
                backgroundColor: isDarkMode ? mobilePalette.ink600 : mobilePalette.lightBorderStrong,
            }}
            index={0}
            maxDynamicContentSize={windowHeight * 0.85}
            onDismiss={handleSheetDismiss}
        >
            <NativeWindBottomSheetScrollView
                className="bg-white dark:bg-daf-surface-dark"
                contentContainerStyle={{
                    paddingBottom: Math.max(insets.bottom + 12, 20),
                }}
                testID="remove-camera-sheet"
            >
                <View className="gap-4 px-4 pt-1">
                    <View className="gap-1">
                        <Text
                            accessible
                            accessibilityRole="header"
                            className="font-dafDisplay text-[21px] font-bold leading-7 text-daf-text-primary dark:text-white"
                            testID="remove-camera-title"
                        >
                            Delete this camera?
                        </Text>
                        <Text
                            className="font-dafMono text-[13px] text-daf-text-secondary dark:text-neutral-300"
                            numberOfLines={1}
                        >
                            {getRemoveSheetSubtitle(node)}
                        </Text>
                    </View>
                    <View>
                        <DafSectionLabel className="mb-2">
                            Why delete it?
                        </DafSectionLabel>
                        <View className="flex-row flex-wrap gap-2">
                            {REMOVAL_REASONS.map((removalReason) => (
                                <DafChip
                                    key={removalReason.value}
                                    onPress={() =>
                                        setSelectedReason(removalReason.value)
                                    }
                                    selected={
                                        selectedReason === removalReason.value
                                    }
                                    testID={`remove-camera-reason-${removalReason.value}`}
                                    tone="brand"
                                >
                                    {removalReason.label}
                                </DafChip>
                            ))}
                        </View>
                    </View>
                    <View className="flex-row items-start gap-[9px] rounded-dafSm bg-daf-surface-alt px-3 py-[11px] dark:bg-daf-surface-inverse">
                        <View className="mt-px">
                            <Icon
                                color={dafColors.amber[600]}
                                name="triangle-alert"
                                size={16}
                            />
                        </View>
                        <Text className="min-w-0 flex-1 text-xs leading-[18px] text-daf-text-secondary dark:text-neutral-300">
                            Staged in your changeset — it leaves OpenStreetMap
                            only when you publish. Deletions are public and
                            credited to{' '}
                            <Text className="font-bold text-daf-text-primary dark:text-white">
                                @{userName}
                            </Text>
                            .
                        </Text>
                    </View>
                    {removeError ? (
                        <Text
                            className="text-[13px] leading-[18px] text-daf-alert"
                            testID="remove-camera-error"
                        >
                            {removeError}
                        </Text>
                    ) : null}
                    <View>
                        <DafButton
                            icon="trash"
                            loading={isRemoving}
                            onPress={handleConfirmPress}
                            size="lg"
                            testID="remove-camera-confirm-button"
                            variant="danger"
                        >
                            Stage deletion
                        </DafButton>
                        <View className="h-2.5" />
                        <DafButton
                            disabled={isRemoving}
                            onPress={handleCancelPress}
                            testID="remove-camera-cancel-button"
                            variant="ghost"
                        >
                            Cancel
                        </DafButton>
                    </View>
                </View>
            </NativeWindBottomSheetScrollView>
        </NativeWindBottomSheetModal>
    );
}
