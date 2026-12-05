import mobilePalette from '@shared/mobile-ui/palette';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { DuoPaneMap } from '../root/duo-pane-screen';
import { useDuoPaneContentSize } from '../root/duo-pane-content-size';
import { AreaMap } from './area-map';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from '../../lib/safe-area-insets';
import { Icon } from '../design-system/icon';
import { ALERT_MODES, AREA_KINDS } from './area-geometry';
import {
    AreaAddButton,
    AreaBadge as DafBadge,
    areaCardClass,
    AreaError,
    AreaHeader,
    AreaLoading,
    AreaPrivacy,
    AreaSegmentedControl as DafSegmentedControl,
    AreaText as Text,
} from './area-ui';
import { useAreas } from './areas-context';

export default function AreasScreen() {
    const sizing = useDuoPaneContentSize({ footer: false });
    const { areas, loading, error, refresh, timeWindow, setTimeWindow } =
        useAreas();
    const insets = useSafeAreaInsets();
    const areaMap = useMemo(() => {
        const polygons = areas.flatMap((area) =>
            area.geometry?.type === 'Polygon'
                ? [area.geometry.coordinates]
                : area.geometry?.type === 'MultiPolygon'
                  ? area.geometry.coordinates
                  : [],
        );
        return polygons.length ? (
            <AreaMap
                geometry={{ type: 'MultiPolygon', coordinates: polygons }}
                overview
            />
        ) : null;
    }, [areas]);
    useFocusEffect(
        useCallback(() => {
            refresh();
        }, [refresh]),
    );
    const total = areas.reduce(
        (sum, area) => sum + area.counts.added + area.counts.removed,
        0,
    );
    return (
        <View pointerEvents="box-none" className="flex-1" testID="areas-screen">
            <DuoPaneMap>{areaMap}</DuoPaneMap>
            <AreaHeader
                onLayout={sizing.onHeaderLayout}
                root
                title="My areas"
                trailing={areas.length ? <AreaAddButton /> : null}
            />
            <ScrollView
                onContentSizeChange={sizing.onContentSizeChange}
                contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
                className={areas.length ? 'px-[16px]' : 'px-[22px]'}
                refreshControl={
                    <RefreshControl
                        refreshing={loading && areas.length > 0}
                        onRefresh={refresh}
                        tintColor={mobilePalette.green500}
                    />
                }
            >
                <AreaError message={error} onRetry={refresh} />
                {loading && !areas.length ? <AreaLoading /> : null}
                {!loading && !error && !areas.length ? (
                    <>
                        <View className="pb-[26px] pt-[20px]">
                            <View className="mb-[20px] h-[58px] w-[58px] items-center justify-center rounded-dafLg bg-daf-brand/10">
                                <Icon
                                    name="map-pin"
                                    size={28}
                                    color={mobilePalette.green500}
                                />
                            </View>
                            <Text className="font-dafDisplay text-[32px] font-bold leading-[37px] text-daf-text-primary dark:text-daf-text-inverse">
                                Keep an eye on the places you drive
                            </Text>
                            <Text className="mt-3 text-[17px] leading-[25px] text-daf-text-secondary dark:text-mobile-ink300">
                                Pick a city, a ZIP, or a shape on the map. We’ll
                                tell you when a camera shows up there — or comes
                                down.
                            </Text>
                        </View>
                        <Text className="mb-2 text-[11px] uppercase tracking-[1px] text-daf-text-tertiary dark:text-daf-text-tertiary">
                            Add an area
                        </Text>
                        <View className={`${areaCardClass} px-[16px]`}>
                            {[
                                [
                                    'search',
                                    'search',
                                    'Search a city, county or ZIP',
                                    'Oakland, Alameda County, 94601…',
                                ],
                                [
                                    'around',
                                    'locate-fixed',
                                    'Around your location',
                                    'A radius you choose, 1–25 mi',
                                ],
                                [
                                    'draw',
                                    'pencil',
                                    'Draw on the map',
                                    'Your neighborhood, your commute, your call',
                                ],
                            ].map(([mode, icon, title, description], index) => (
                                <Pressable
                                    key={mode}
                                    accessibilityRole="button"
                                    className={`flex-row items-center gap-3 py-4 ${index ? 'border-t border-daf-border dark:border-daf-border-dark' : ''}`}
                                    onPress={() =>
                                        router.push(`/areas/add?mode=${mode}`)
                                    }
                                >
                                    <View className="h-[38px] w-[38px] items-center justify-center rounded-dafSm bg-daf-surface-alt dark:bg-daf-surface-inverse">
                                        <Icon
                                            name={icon}
                                            size={19}
                                            color={mobilePalette.ink400}
                                        />
                                    </View>
                                    <View className="min-w-0 flex-1">
                                        <Text className="text-[15px] font-semibold text-daf-text-primary dark:text-daf-text-inverse">
                                            {title}
                                        </Text>
                                        <Text className="mt-1 text-xs text-daf-text-tertiary dark:text-daf-text-tertiary">
                                            {description}
                                        </Text>
                                    </View>
                                    <Icon
                                        name="chevron-right"
                                        size={16}
                                        color={mobilePalette.ink400}
                                    />
                                </Pressable>
                            ))}
                        </View>
                    </>
                ) : null}
                {areas.length ? (
                    <View className="mb-[14px] mt-[6px] flex-row items-center justify-between gap-[12px]">
                        <Text className="min-w-0 flex-1 text-xs text-daf-text-tertiary dark:text-daf-text-tertiary">
                            {areas.length}{' '}
                            {areas.length === 1 ? 'area' : 'areas'} · {total}{' '}
                            changes{' '}
                            {timeWindow === '24h'
                                ? 'in 24 hours'
                                : timeWindow === '30'
                                  ? 'in 30 days'
                                  : 'this week'}
                        </Text>
                        <DafSegmentedControl
                            compact
                            options={[
                                { value: '24h', label: '24h' },
                                { value: '7', label: '7 days' },
                                { value: '30', label: '30 days' },
                            ]}
                            value={timeWindow}
                            onChange={setTimeWindow}
                        />
                    </View>
                ) : null}
                {areas.map((area) => (
                    <View
                        key={area.id}
                        className={`${areaCardClass} mb-[10px] px-[16px] py-[14px] shadow-areaCard dark:shadow-areaCardDark`}
                    >
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`View ${area.name}`}
                            testID={`area-card-${area.id}`}
                            onPress={() => router.push(`/areas/${area.id}`)}
                        >
                            <View className="flex-row items-center gap-[12px]">
                                <View className="min-w-0 flex-1">
                                    <View className="flex-row items-center gap-[8px]">
                                        <Text
                                            className="min-w-0 shrink text-[16px] font-semibold text-daf-text-primary dark:text-daf-text-inverse"
                                            numberOfLines={1}
                                        >
                                            {area.name}
                                        </Text>
                                        <DafBadge kind>
                                            {AREA_KINDS[area.kind]}
                                        </DafBadge>
                                    </View>
                                    <Text
                                        className="mt-[3px] text-xs text-daf-text-tertiary dark:text-daf-text-tertiary"
                                        numberOfLines={1}
                                    >
                                        {area.definition} · {area.camera_count}{' '}
                                        cameras mapped
                                    </Text>
                                </View>
                                <Icon
                                    name="chevron-right"
                                    size={18}
                                    color={mobilePalette.ink400}
                                />
                            </View>
                        </Pressable>
                        <View className="mt-[12px] flex-row flex-wrap items-center gap-[8px]">
                            {area.counts.added ? (
                                <DafBadge tone="alert">
                                    +{area.counts.added} added
                                </DafBadge>
                            ) : null}
                            {area.counts.removed ? (
                                <DafBadge tone="brand">
                                    −{area.counts.removed} removed
                                </DafBadge>
                            ) : null}
                            {!area.counts.added && !area.counts.removed ? (
                                <Text className="text-xs text-daf-text-tertiary dark:text-daf-text-tertiary">
                                    {timeWindow === '7'
                                        ? 'Quiet week. Zero new boxes.'
                                        : 'No changes in this period.'}
                                </Text>
                            ) : null}
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Alerts for ${area.name}`}
                                className="ml-auto min-h-[24px] flex-row items-center gap-[5px]"
                                onPress={() =>
                                    router.push(`/areas/${area.id}/alerts`)
                                }
                            >
                                <Icon name="bell" size={14} color={mobilePalette.ink400} />
                                <Text className="text-xs text-daf-text-tertiary dark:text-daf-text-tertiary">
                                    {
                                        ALERT_MODES.find(
                                            (mode) =>
                                                mode.value === area.alert_mode,
                                        )?.label
                                    }
                                </Text>
                                {area.unread_count ? (
                                    <DafBadge tone="brand">
                                        {area.unread_count} new
                                    </DafBadge>
                                ) : null}
                            </Pressable>
                        </View>
                    </View>
                ))}
                <AreaPrivacy />
            </ScrollView>
        </View>
    );
}
