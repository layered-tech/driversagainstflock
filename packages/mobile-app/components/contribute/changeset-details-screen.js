import { FullWidthSafeAreaBand } from '../root/native-navigation';
import { DuoText as Text } from '../design-system/duo-typography';
import { useDuoPaneContentSize } from '../root/duo-pane-content-size';
import { useDuoDevice } from '../root/duo-device-context';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useRef } from 'react';
import {
    KeyboardAvoidingView,
    ScrollView,
    useColorScheme,
    View,
} from 'react-native';
import { useSafeAreaInsets } from '../../lib/safe-area-insets';
import { Icon } from '../design-system/icon';
import {
    DafButton,
    DafChip,
    DafSectionLabel,
    DafTextInput,
} from '../design-system/primitives';
import { getDafTheme } from '../design-system/tokens';
import { useContribute } from './contribute-state';
import { ContributeTourOverlay } from './contribute-tour-overlay';
import { ContributeTourTarget } from './contribute-tour-target';
import { getChangesetSummary } from './changeset-summary';
import { ContributePageHeader } from './step-header';

const SOURCE_OPTIONS = [
    { label: 'Survey', testID: 'contribute-source-survey', value: 'survey' },
    {
        label: 'Local knowledge',
        testID: 'contribute-source-local',
        value: 'local knowledge',
    },
    {
        label: 'Aerial imagery',
        testID: 'contribute-source-aerial',
        value: 'aerial imagery',
    },
];

export default function ChangesetDetailsScreen() {
    const duo = useDuoDevice();
    const sizing = useDuoPaneContentSize();
    const tourTargets = useRef({});
    const tourScrollRef = useRef(null);
    const tourContentRef = useRef(null);
    const screenIsFocused = useIsFocused();
    const colorScheme = useColorScheme();
    const insets = useSafeAreaInsets();
    const { changeset, pins, removals, tour, updateChangeset } =
        useContribute();
    const summary = getChangesetSummary(pins, removals);
    const changeCount = summary.total;
    const commentIsEmpty = !changeset.comment.trim();
    const theme = getDafTheme(colorScheme);
    const footerPaddingBottom = Math.max(insets.bottom + 12, 28);

    const handleBackPress = useCallback(() => {
        router.back();
    }, []);

    const handleCommentChange = useCallback(
        (comment) => {
            updateChangeset({ comment });
        },
        [updateChangeset],
    );

    const handleHashtagsChange = useCallback(
        (hashtags) => {
            updateChangeset({ hashtags });
        },
        [updateChangeset],
    );

    const handleSourceChange = useCallback(
        (source) => {
            updateChangeset({ source });
        },
        [updateChangeset],
    );

    const handleNextPress = useCallback(() => {
        tour.dismissPhase('changeset');
        router.navigate('/contribute/review');
    }, [tour]);

    return (
        <KeyboardAvoidingView
            behavior="padding"
            className="flex-1 bg-daf-surface-page dark:bg-mobile-ink950"
            testID="contribute-changeset-details-screen"
        >
            <ContributePageHeader
                onLayout={sizing.onHeaderLayout}
                onBack={handleBackPress}
                badge={`${changeCount} changes`}
                title="Changeset details"
            />
            <ScrollView
                onContentSizeChange={sizing.onContentSizeChange}
                className="flex-1"
                keyboardShouldPersistTaps="handled"
                ref={tourScrollRef}
            >
                <View
                    className="gap-[18px] p-[16px]"
                    collapsable={false}
                    ref={tourContentRef}
                >
                    <ContributeTourTarget id="changeset" targets={tourTargets}>
                        <DafSectionLabel className="mb-2">
                            Comment
                        </DafSectionLabel>
                        <DafTextInput
                            multiline
                            onChangeText={handleCommentChange}
                            testID="contribute-comment-input"
                            value={changeset.comment}
                        />
                        <Text className="mt-[7px] text-xs leading-[17px] text-daf-text-tertiary dark:text-neutral-400">
                            Say what changed and why — other mappers read this.
                        </Text>
                    </ContributeTourTarget>
                    <ContributeTourTarget id="source" targets={tourTargets}>
                        <DafSectionLabel className="mb-2">
                            Source
                        </DafSectionLabel>
                        <View className="flex-row flex-wrap gap-2">
                            {SOURCE_OPTIONS.map((option) => (
                                <DafChip
                                    className={
                                        duo && changeset.source === option.value
                                            ? '!border-transparent !bg-daf-brand'
                                            : ''
                                    }
                                    textClassName={
                                        duo && changeset.source === option.value
                                            ? '!text-daf-text-primary'
                                            : ''
                                    }
                                    key={option.value}
                                    onPress={() =>
                                        handleSourceChange(option.value)
                                    }
                                    selected={changeset.source === option.value}
                                    testID={option.testID}
                                    tone="brand"
                                >
                                    {option.label}
                                </DafChip>
                            ))}
                        </View>
                    </ContributeTourTarget>
                    <View>
                        <DafSectionLabel className="mb-2">
                            Hashtags
                        </DafSectionLabel>
                        <DafTextInput
                            autoCapitalize="none"
                            autoCorrect={false}
                            onChangeText={handleHashtagsChange}
                            testID="contribute-hashtags-input"
                            value={changeset.hashtags}
                        />
                    </View>
                    <View className="flex-row items-center gap-[11px] rounded-dafMd bg-mobile-green050 p-3 dark:bg-daf-brand/15">
                        <Icon
                            color={theme.text.brand}
                            name="circle-check"
                            size={18}
                        />
                        <Text className="min-w-0 flex-1 text-[13px] leading-[18px] text-daf-text-primary dark:text-white">
                            <Text
                                className="font-bold"
                                testID="contribute-node-count"
                            >
                                {changeCount} changes
                            </Text>{' '}
                            — {summary.label} on OpenStreetMap.
                        </Text>
                    </View>
                </View>
            </ScrollView>
            <FullWidthSafeAreaBand
                gutter={16}
                testID="contribute-changeset-footer"
                onLayout={sizing.onFooterLayout}
                className="border-t border-daf-border bg-white pt-[12px] dark:border-daf-border-dark dark:bg-daf-surface-dark"
                style={{ paddingBottom: footerPaddingBottom }}
            >
                <DafButton
                    disabled={commentIsEmpty || changeCount === 0}
                    onPress={handleNextPress}
                    size="lg"
                    testID="contribute-next-review-button"
                >
                    Next: review & publish
                </DafButton>
            </FullWidthSafeAreaBand>
            <ContributeTourOverlay
                enabled={screenIsFocused}
                insets={insets}
                phase="changeset"
                targets={tourTargets}
                tour={tour}
                contentRef={tourContentRef}
                scrollRef={tourScrollRef}
                restoreScrollOnFinish
            />
        </KeyboardAvoidingView>
    );
}
