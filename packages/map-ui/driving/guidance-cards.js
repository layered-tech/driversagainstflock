import mobilePalette from '@shared/mobile-ui/palette';
import { useMemo } from 'react';
import {
    Pressable,
    useColorScheme,
    useWindowDimensions,
    View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
    formatDirectionsArrivalTime,
    formatDirectionsDistance,
    formatDirectionsDuration,
    formatDirectionsManeuverDistance,
} from '../../navigation-core/formatters.js';

export function createGuidanceCards({
    Text,
    Icon,
    ManeuverIcon,
    Button,
    SheetButton,
    getTheme,
    getDirectionsManeuverCoordinate,
    iconOnAccent,
    getRoutePresentation,
}) {
    function ManeuverInstruction({ instruction }) {
        const { fontScale } = useWindowDimensions();

        return (
            <Text
                adjustsFontSizeToFit
                className="text-ui-text-secondary mt-0.5 text-[20px] font-medium dark:text-neutral-300"
                includeFontPadding={false}
                minimumFontScale={14 / 20}
                numberOfLines={2}
                style={{ maxHeight: 48 * fontScale }}
                testID="driving-maneuver-instruction"
            >
                {instruction}
            </Text>
        );
    }

    function ManeuverCard({
        directionsRoute,
        maneuver,
        nextManeuver,
        onStepFocus,
        isFocused = false,
        onPreviousStep,
        onNextStep,
    }) {
        const colorScheme = useColorScheme();
        const { fontScale } = useWindowDimensions();
        const theme = getTheme(colorScheme);
        const floatingShadow =
            colorScheme === 'dark'
                ? '0 1px 2px rgba(0,0,0,0.40), 0 10px 30px rgba(0,0,0,0.50)'
                : '0 1px 2px rgba(11,14,18,0.14), 0 6px 22px rgba(11,14,18,0.16)';

        const stepSwipeGesture = useMemo(
            () =>
                Gesture.Pan()
                    .enabled(isFocused)
                    .activeOffsetX([-20, 20])
                    .failOffsetY([-16, 16])
                    .maxPointers(1)
                    .runOnJS(true)
                    .onEnd(({ translationX, translationY }, success) => {
                        if (
                            !success ||
                            !isFocused ||
                            Math.abs(translationX) < 40 ||
                            Math.abs(translationX) <= Math.abs(translationY)
                        ) {
                            return;
                        }
                        if (translationX < 0) {
                            onNextStep?.();
                        } else {
                            onPreviousStep?.();
                        }
                    }),
            [isFocused, onNextStep, onPreviousStep],
        );

        if (!maneuver) {
            return null;
        }

        const maneuverDistanceLabel = formatDirectionsManeuverDistance(
            maneuver.distanceToManeuver,
        );
        const maneuverLabel = maneuver.typeLabel || 'Next maneuver';
        const maneuverDistanceText =
            maneuverDistanceLabel === 'now'
                ? 'Now'
                : maneuverDistanceLabel
                  ? maneuverDistanceLabel
                  : maneuverLabel;
        const coordinate = getDirectionsManeuverCoordinate(
            directionsRoute,
            maneuver,
        );
        const nextCoordinate = getDirectionsManeuverCoordinate(
            directionsRoute,
            nextManeuver,
        );

        return (
            <View className="w-full">
                <View className="relative z-10 flex-row items-stretch overflow-visible">
                    {isFocused ? (
                        <Pressable
                            accessibilityLabel="Previous step"
                            accessibilityRole="button"
                            accessibilityState={{ disabled: !onPreviousStep }}
                            className={`rounded-l-uiSm border-ui-border-glass dark:border-ui-border-glass-dark relative z-[1] my-2.5 -mr-[14px] w-[50px] shrink-0 items-center justify-center border border-r-0 bg-white/95 pr-[14px] dark:bg-[rgba(17,21,27,0.95)] ${onPreviousStep ? 'active:scale-[0.97]' : 'opacity-40'}`}
                            disabled={!onPreviousStep}
                            onPress={onPreviousStep}
                            style={{ boxShadow: floatingShadow }}
                            testID="driving-step-previous"
                        >
                            <Icon
                                name="chevron-left"
                                size={22}
                                stroke={2.4}
                                color={theme.text.primary}
                            />
                        </Pressable>
                    ) : null}
                    <GestureDetector gesture={stepSwipeGesture}>
                        <Pressable
                            accessibilityHint={
                                isFocused
                                    ? 'Swipe left for a later step or right for an earlier step.'
                                    : undefined
                            }
                            accessibilityLabel={`Show on map: ${maneuver.instruction || maneuverLabel}`}
                            accessibilityRole="button"
                            className="rounded-uiLg border-ui-border-glass dark:border-ui-border-glass-dark dark:bg-ui-surface-dark/95 relative z-[2] min-w-0 flex-1 flex-row items-center gap-[14px] border bg-white/95 px-4 py-2.5"
                            disabled={!coordinate || !onStepFocus}
                            onPress={() =>
                                onStepFocus(coordinate, maneuver.stepIndex)
                            }
                            style={{ boxShadow: floatingShadow }}
                            testID="driving-maneuver-card"
                        >
                            <View className="rounded-uiMd bg-ui-accent h-[52px] min-w-[52px] shrink-0 items-center justify-center px-1">
                                <ManeuverIcon
                                    color={iconOnAccent}
                                    maneuver={maneuver}
                                    size={30}
                                />
                            </View>
                            <View
                                className="min-w-0 flex-1 justify-center"
                                style={{ height: 78 * fontScale }}
                            >
                                <Text
                                    className="font-uiMono text-ui-text-primary text-[26px] font-bold leading-[28px] dark:text-white"
                                    numberOfLines={1}
                                    testID="driving-maneuver-distance"
                                >
                                    {maneuverDistanceText}
                                </Text>
                                <ManeuverInstruction
                                    instruction={
                                        maneuver.instruction || maneuverLabel
                                    }
                                />
                            </View>
                        </Pressable>
                    </GestureDetector>
                    {isFocused ? (
                        <Pressable
                            accessibilityLabel="Next step"
                            accessibilityRole="button"
                            accessibilityState={{ disabled: !onNextStep }}
                            className={`rounded-r-uiSm border-ui-border-glass dark:border-ui-border-glass-dark relative z-[1] my-2.5 -ml-[14px] w-[50px] shrink-0 items-center justify-center border border-l-0 bg-white/95 pl-[14px] dark:bg-[rgba(17,21,27,0.95)] ${onNextStep ? 'active:scale-[0.97]' : 'opacity-40'}`}
                            disabled={!onNextStep}
                            onPress={onNextStep}
                            style={{ boxShadow: floatingShadow }}
                            testID="driving-step-next"
                        >
                            <Icon
                                name="chevron-right"
                                size={22}
                                stroke={2.4}
                                color={theme.text.primary}
                            />
                        </Pressable>
                    ) : null}
                </View>
                {!isFocused && nextManeuver?.instruction ? (
                    <Pressable
                        accessibilityLabel={`Show on map: ${nextManeuver.instruction}`}
                        accessibilityRole="button"
                        className="rounded-b-uiSm border-ui-border-glass dark:border-ui-border-glass-dark dark:bg-ui-surface-dark/95 relative z-[1] mx-3 -mt-2 min-h-11 flex-row items-center gap-2 border border-t-0 bg-white/95 px-3 pb-2 pt-4"
                        disabled={!nextCoordinate || !onStepFocus}
                        onPress={() =>
                            onStepFocus(nextCoordinate, nextManeuver.stepIndex)
                        }
                        testID="driving-maneuver-next-step-bar"
                        style={{ boxShadow: floatingShadow }}
                    >
                        <ManeuverIcon
                            color={mobilePalette.ink400}
                            maneuver={nextManeuver}
                            size={16}
                        />
                        <Text
                            className="text-ui-text-secondary min-w-0 flex-1 text-[14px] font-semibold dark:text-neutral-300"
                            numberOfLines={1}
                            testID="driving-maneuver-next-step"
                        >
                            Then {nextManeuver.instruction}
                        </Text>
                        <Text className="font-uiMono text-ui-text-tertiary text-xs font-semibold dark:text-neutral-400">
                            {formatDirectionsManeuverDistance(
                                Math.max(
                                    0,
                                    nextManeuver.distanceToManeuver -
                                        maneuver.distanceToManeuver,
                                ),
                            )}
                        </Text>
                    </Pressable>
                ) : null}
            </View>
        );
    }

    function ReroutingCard() {
        return (
            <View
                className="rounded-uiLg border-ui-border-glass dark:border-ui-border-glass-dark dark:bg-ui-surface-dark/95 w-full flex-row items-center gap-[14px] border bg-white/95 px-4 py-3 shadow-[0px_4px_18px_rgba(11,14,18,0.18)]"
                testID="driving-rerouting-card"
            >
                <View className="rounded-uiMd bg-ui-warning h-[52px] w-[52px] items-center justify-center">
                    <Icon color={iconOnAccent} name="navigation" size={25} />
                </View>

                <View className="min-w-0 flex-1">
                    <Text
                        className="font-uiMono text-ui-text-primary text-[26px] font-bold leading-[28px] dark:text-white"
                        numberOfLines={1}
                        testID="driving-rerouting-label"
                    >
                        Rerouting
                    </Text>
                    <Text
                        className="text-ui-text-secondary mt-0.5 text-[17px] font-medium leading-[23px] dark:text-neutral-300"
                        numberOfLines={1}
                        testID="driving-rerouting-instruction"
                    >
                        Updating from your location
                    </Text>
                </View>
            </View>
        );
    }

    function DestinationCard({
        pane,
        directionsRoute,
        onCancelRoute,
        onResumeGuidance,
        onExportRoute,
        routeExportIsAvailable,
        routeOption,
        remainingValues,
    }) {
        const theme = getTheme(useColorScheme());
        const destination = directionsRoute?.destination;
        const routeStyle = getRoutePresentation(routeOption, theme);
        const destinationTitle =
            destination?.label || destination?.inputValue || 'Destination';
        const durationLabel = formatDirectionsDuration(
            remainingValues
                ? remainingValues.durationRemaining
                : routeOption?.duration,
        );
        const distanceLabel = formatDirectionsDistance(
            remainingValues
                ? remainingValues.distanceRemaining
                : routeOption?.distance,
        );
        const arrivalLabel = formatDirectionsArrivalTime(
            remainingValues
                ? remainingValues.durationRemaining
                : routeOption?.duration,
        );

        return (
            <View
                className={`w-full gap-3 px-4 ${pane ? 'pb-[16px] pt-4' : 'pb-[8px] pt-1'}`}
                testID="driving-destination-card"
            >
                <View className="flex-row items-center gap-3">
                    {!pane ? (
                        <View
                            className={`rounded-uiSm h-[46px] w-[46px] shrink-0 items-center justify-center ${
                                routeStyle.badgeClassName
                            }`}
                        >
                            <Icon
                                color={routeStyle.iconColor}
                                name={routeStyle.icon}
                                size={24}
                                stroke={2.2}
                            />
                        </View>
                    ) : null}
                    <View className="min-w-0 flex-1">
                        <View className="flex-row items-baseline gap-2.5 overflow-hidden">
                            <Text
                                adjustsFontSizeToFit
                                className="font-uiMono text-ui-text-primary dark:text-ui-text-inverse shrink text-[26px] font-bold leading-[26px] tracking-[-0.52px]"
                                includeFontPadding={false}
                                minimumFontScale={0.8}
                                numberOfLines={1}
                                testID="driving-destination-route-summary"
                            >
                                {durationLabel || '-'}
                            </Text>
                            {arrivalLabel ? (
                                <Text
                                    className="font-uiMono text-ui-text-secondary dark:text-mobile-ink300 shrink-0 text-[13px] font-semibold"
                                    includeFontPadding={false}
                                    numberOfLines={1}
                                >
                                    {arrivalLabel}
                                </Text>
                            ) : null}
                            {distanceLabel ? (
                                <Text
                                    className="font-uiMono text-ui-text-tertiary shrink text-[13px]"
                                    includeFontPadding={false}
                                    numberOfLines={1}
                                >
                                    {distanceLabel}
                                </Text>
                            ) : null}
                        </View>
                        <View className="mt-[5px] min-w-0 flex-row items-center gap-[7px]">
                            <Text
                                className={`shrink-0 text-[11px] font-bold uppercase leading-[13px] tracking-[0.66px] ${
                                    routeStyle.textClassName
                                } ${routeStyle.isRoadLabel ? 'max-w-[50%]' : ''}`}
                                includeFontPadding={false}
                                numberOfLines={
                                    routeStyle.isRoadLabel ? 1 : undefined
                                }
                            >
                                {routeStyle.label}
                            </Text>
                            <View className="bg-ui-border-strong dark:bg-mobile-ink600 h-[3px] w-[3px] shrink-0 rounded-full" />
                            <Text
                                className="text-ui-text-secondary dark:text-mobile-ink300 min-w-0 shrink text-[13px] leading-[16px]"
                                includeFontPadding={false}
                                numberOfLines={1}
                                testID="driving-destination-title"
                            >
                                {destinationTitle}
                            </Text>
                        </View>
                    </View>
                    {onResumeGuidance ? (
                        <Button
                            onPress={onResumeGuidance}
                            pressableComponent={pane ? Pressable : SheetButton}
                            testID="driving-resume-guidance"
                        >
                            Resume
                        </Button>
                    ) : (
                        <SheetButton
                            accessibilityLabel="End route guidance"
                            accessibilityRole="button"
                            className="rounded-uiSm bg-ui-danger h-[46px] w-[46px] shrink-0 items-center justify-center active:scale-[0.97]"
                            onPress={onCancelRoute}
                            testID="driving-cancel-route-button"
                        >
                            <Icon
                                color="#FFFFFF"
                                name="x"
                                size={22}
                                stroke={2.4}
                            />
                        </SheetButton>
                    )}
                </View>
                {routeExportIsAvailable ? (
                    <Button
                        accessibilityLabel="Export route as GPX or KML text"
                        icon="download"
                        onPress={onExportRoute}
                        pressableComponent={SheetButton}
                        testID="driving-route-export-button"
                        variant="secondary"
                    >
                        Export route
                    </Button>
                ) : null}
            </View>
        );
    }

    return {
        ManeuverInstruction,
        ManeuverCard,
        ReroutingCard,
        DestinationCard,
    };
}
