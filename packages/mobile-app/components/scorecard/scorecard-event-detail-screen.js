import mobilePalette from '@shared/mobile-ui/palette';
import { useDuoDevice } from '../root/duo-device-context';
import { DuoText as Text } from '../design-system/duo-typography';
import { HorizontalSafeAreaContent } from '../root/native-navigation';
import { DuoMapSheet } from '../map/duo-map-sheet';
import { getDuoMapSheetLayout } from '../map/duo-map-sheet-layout';
import { router, useLocalSearchParams } from 'expo-router';
import { Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from '../../lib/safe-area-insets';
import { Icon } from '../design-system/icon';
import { dafSemanticColors } from '../design-system/tokens';
import { useScorecard } from './scorecard-context';
import {
    getExposureScoreImpact,
    getScorecardMonitoringCameraKey,
} from './scorecard-engine';
import { ScorecardExposureMap } from './scorecard-map';
import {
    ScorecardPrivacyFooter,
    ScorecardScreenHeader,
} from './scorecard-screen-header';

function formatTimestamp(timestamp) {
    return new Intl.DateTimeFormat(undefined, {
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        month: 'short',
        weekday: 'short',
    }).format(new Date(timestamp));
}

function formatHeading(heading) {
    if (!Number.isFinite(heading)) {
        return 'Not available';
    }

    const cardinals = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const cardinal = cardinals[Math.round(heading / 45) % cardinals.length];

    return `${cardinal} · ${Math.round(heading)}°`;
}

function DetailCell({ label, tone = 'default', value }) {
    return (
        <View className="w-[48.7%] rounded-dafMd bg-daf-surface-alt px-3 py-2.5 dark:bg-daf-surface-inverse">
            <Text className="text-[11px] font-semibold uppercase tracking-[0.06em] text-daf-text-tertiary dark:text-neutral-400">
                {label}
            </Text>
            <Text
                className={`mt-1 font-dafMono text-[13px] font-semibold ${
                    tone === 'alert'
                        ? 'text-daf-alert'
                        : 'text-daf-text-primary dark:text-white'
                }`}
                numberOfLines={2}
            >
                {value}
            </Text>
        </View>
    );
}

export default function ScorecardEventDetailScreen() {
    const { eventId } = useLocalSearchParams();
    const insets = useSafeAreaInsets();
    const duoDevice = useDuoDevice();
    const { height: windowHeight, width: windowWidth } = useWindowDimensions();
    const tabletDevice = Boolean(Platform?.isPad) && windowWidth >= 768;
    const railEdge = duoDevice || tabletDevice;
    const duoLayout = getDuoMapSheetLayout(
        windowHeight,
        insets,
        windowWidth,
        tabletDevice,
    );
    const { scorecardState } = useScorecard();
    const resolvedEventId = Array.isArray(eventId) ? eventId[0] : eventId;
    const event = scorecardState.exposures.find(
        (exposure) => exposure.id === resolvedEventId,
    );
    const bottomPadding = Math.max(insets.bottom + 24, 24);

    if (!event) {
        return (
            <HorizontalSafeAreaContent>
                <View className="flex-1 bg-daf-surface-page dark:bg-mobile-ink950">
                    <ScorecardScreenHeader
                        back
                        backRoute="timeline"
                        title="Exposure detail"
                    />
                    <View className="flex-1 items-center justify-center px-6">
                        <Icon
                            color={dafSemanticColors.speedOk}
                            name="lock"
                            size={30}
                        />
                        <Text className="mt-3 text-center text-base font-bold text-daf-text-primary dark:text-white">
                            Event no longer available
                        </Text>
                        <Text className="mt-1 text-center text-[13px] leading-[19px] text-daf-text-secondary dark:text-neutral-300">
                            It may have been deleted from this device.
                        </Text>
                    </View>
                </View>
            </HorizontalSafeAreaContent>
        );
    }

    const confirmed = event.certainty === 'confirmed';
    const impact = getExposureScoreImpact(scorecardState, event.id);
    const eventCameraKey = getScorecardMonitoringCameraKey(event);
    const readsAtCamera = scorecardState.exposures.filter(
        (exposure) =>
            getScorecardMonitoringCameraKey(exposure) === eventCameraKey &&
            exposure.certainty === 'confirmed',
    ).length;

    const detailContent = (
        <View className="gap-3 px-4 py-4">
            <View
                className={
                    railEdge
                        ? ''
                        : 'rounded-dafLg border border-daf-border bg-white p-4 dark:border-daf-border-dark dark:bg-daf-surface-dark'
                }
            >
                <View className={tabletDevice ? 'pr-12' : undefined}>
                    <Text
                        className={`font-dafDisplay ${railEdge ? 'text-[21px]' : 'text-lg'} font-bold text-daf-text-primary dark:text-white`}
                    >
                        {event.label}
                    </Text>
                    <Text className="mt-1 font-dafMono text-xs text-daf-text-tertiary dark:text-neutral-400">
                        {event.osmId
                            ? `OSM node ${event.osmId} · public camera data`
                            : 'Public camera data · no OSM node ID'}
                    </Text>
                </View>
                <View
                    className={`mt-3 flex-row items-center gap-2.5 rounded-dafMd border px-3 py-2.5 ${
                        confirmed
                            ? 'border-daf-alert/30 bg-daf-alert/10'
                            : 'border-daf-amber/35 bg-daf-amber/10'
                    }`}
                >
                    <View
                        className={`h-3 w-3 rounded-dafPill ${
                            confirmed ? 'bg-daf-alert' : 'bg-daf-amber'
                        }`}
                    />
                    <Text className="min-w-0 flex-1 text-[13.5px] font-semibold text-daf-text-primary dark:text-white">
                        {confirmed
                            ? "You drove through this camera's reported view"
                            : 'You passed within 50 m, but its direction is unknown'}
                    </Text>
                </View>
                <Text className="mt-2.5 font-dafMono text-xs text-daf-text-secondary dark:text-neutral-300">
                    {formatTimestamp(event.occurredAt)}
                </Text>

                <View className="mt-3 flex-row flex-wrap justify-between gap-y-2">
                    <DetailCell
                        label="Travel heading"
                        value={formatHeading(event.travelHeading)}
                    />
                    <DetailCell
                        label="Camera view"
                        value={
                            event.cameraDirectionLabel ??
                            'Direction not reported'
                        }
                    />
                    <DetailCell
                        label="Operator"
                        value={event.operator ?? 'Not reported in OSM'}
                    />
                    <DetailCell
                        label="Score impact"
                        tone="alert"
                        value={`${impact > 0 ? '+' : ''}${impact} pts`}
                    />
                </View>

                {readsAtCamera > 1 ? (
                    <View className="mt-3 flex-row items-start gap-2">
                        <Icon
                            color={dafSemanticColors.warning}
                            name="triangle-alert"
                            size={15}
                        />
                        <Text className="min-w-0 flex-1 text-[13px] text-daf-text-secondary dark:text-neutral-300">
                            {readsAtCamera} confirmed crossings at this camera
                            in the retained on-device history.
                        </Text>
                    </View>
                ) : null}
            </View>

            <View
                className="rounded-dafMd border border-daf-amber/35 bg-daf-amber/10 px-3 py-2.5"
                testID="scorecard-confirmed-read-disclaimer"
            >
                <Text className="text-xs leading-[18px] text-daf-text-secondary dark:text-neutral-300">
                    Crossing a known directional cone is treated as a confirmed
                    plate read for this scorecard. DAF does not receive a plate
                    image or confirmation from the camera operator.
                </Text>
            </View>

            <ScorecardPrivacyFooter />
        </View>
    );
    if (railEdge) {
        return (
            <DuoMapSheet
                tabletDevice={tabletDevice}
                sheetHeight={duoLayout.sheetHeight}
                testID="scorecard-event-detail"
                onClose={() => router.navigate('/scorecard/timeline')}
                map={
                    <ScorecardExposureMap
                        persistent
                        fullViewport={tabletDevice}
                        exposures={[event]}
                        height={windowHeight}
                        cameraPadding={duoLayout.cameraPadding}
                        lineColor={mobilePalette.green500}
                        showCones
                        testID="scorecard-event-map"
                    />
                }
            >
                {detailContent}
            </DuoMapSheet>
        );
    }
    return (
        <View
            className="flex-1 bg-daf-surface-page dark:bg-mobile-ink950"
            testID="scorecard-event-detail"
        >
            <ScorecardScreenHeader
                back
                backRoute="timeline"
                subtitle={
                    confirmed
                        ? 'Confirmed directional cone crossing'
                        : 'Possible unknown-direction crossing'
                }
                title="Exposure detail"
            />
            <ScrollView
                className="flex-1"
                contentContainerStyle={{ paddingBottom: bottomPadding }}
            >
                <View className="relative h-[270px] overflow-hidden bg-daf-surface-alt dark:bg-daf-surface-inverse">
                    <ScorecardExposureMap
                        exposures={[event]}
                        height={270}
                        lineColor={mobilePalette.green500}
                        showCones
                        testID="scorecard-event-map"
                    />
                    {Number.isFinite(event.travelHeading) ? (
                        <View className="absolute bottom-3 left-3 rounded-dafPill bg-white/90 px-3 py-1.5 dark:bg-black/75">
                            <Text className="text-[11px] font-semibold text-daf-text-secondary dark:text-neutral-200">
                                Approximate direction of travel
                            </Text>
                        </View>
                    ) : null}
                </View>
                {detailContent}
            </ScrollView>
        </View>
    );
}
