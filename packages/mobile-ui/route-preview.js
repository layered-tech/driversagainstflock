import { View } from 'react-native';
import { RoutePreviewCard } from './route-preview-card';

export function RoutePreview({
    Text,
    Button,
    ScrollView,
    OptionCard = RoutePreviewCard,
    presented,
    bottomInset,
    subtitle,
    closeControl,
    options,
    selectedId,
    onSelect,
    children,
    onExport,
    onStart,
    loading,
}) {
    return (
        <ScrollView
            className="bg-ui-card dark:bg-ui-surface-dark"
            testID={presented ? 'directions-route-sheet-presented' : undefined}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
                gap: 12,
                paddingBottom: Math.max(bottomInset + 12, 20),
                paddingHorizontal: 16,
                paddingTop: 4,
            }}
        >
            <View className="flex-row items-start gap-3">
                <View className="min-w-0 flex-1 gap-1">
                    <Text className="font-uiDisplay text-[21px] font-bold text-ui-text-primary dark:text-ui-onDark">
                        Choose your route
                    </Text>
                    <Text className="text-[13px] font-medium text-ui-text-secondary dark:text-ui-muted">
                        {subtitle}
                    </Text>
                </View>
                {closeControl}
            </View>

            {options.length > 0 ? (
                <View className="gap-2">
                    <View className="gap-2">
                        {options.map((option) => (
                            <OptionCard
                                key={option.id}
                                {...option}
                                selected={option.id === selectedId}
                                onPress={() => onSelect(option.id)}
                            />
                        ))}
                    </View>
                </View>
            ) : null}

            {children}

            {onExport ? (
                <Button
                    accessibilityLabel="Export route as GPX or KML text"
                    icon="download"
                    onPress={onExport}
                    testID="directions-route-export-button"
                    variant="secondary"
                >
                    Export route
                </Button>
            ) : null}

            <Button
                accessibilityLabel="Start driving"
                disabled={loading}
                icon="navigation"
                onPress={onStart}
                size="lg"
                testID="directions-route-start-driving-button"
            >
                Start drive
            </Button>
        </ScrollView>
    );
}
