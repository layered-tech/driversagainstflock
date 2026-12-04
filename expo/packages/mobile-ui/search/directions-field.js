import { Pressable, TextInput, View } from 'react-native';

export function DirectionsField({
    ui,
    active,
    accessibilityValueLabel,
    clearAccessibilityLabel,
    clearTestID,
    inputRef,
    label,
    onChangeText,
    onClear,
    onRemove,
    onFocus,
    placeholder,
    removeAccessibilityLabel,
    removeTestID,
    searchPlaceholderColor,
    testID,
    value,
}) {
    const { Icon, colors } = ui;
    return (
        <View
            className={`h-11 justify-center rounded-uiSm border px-[14px] ${
                active
                    ? 'border-ui-accent bg-ui-accent/10 dark:border-ui-accent dark:bg-ui-accent/15'
                    : 'border-ui-border bg-ui-card dark:border-ui-border-dark dark:bg-ui-surface-dark'
            }`}
        >
            <View className="min-w-0 flex-row items-center gap-2">
                <TextInput
                    ref={inputRef}
                    accessibilityLabel={[
                        `${label} location`,
                        accessibilityValueLabel,
                    ]
                        .filter(Boolean)
                        .join(': ')}
                    className="min-w-0 flex-1 p-0 text-[15px] font-medium leading-5 text-ui-text-primary dark:text-ui-onDark"
                    multiline={false}
                    numberOfLines={1}
                    onChangeText={onChangeText}
                    onFocus={onFocus}
                    placeholder={placeholder}
                    placeholderTextColor={searchPlaceholderColor}
                    returnKeyType="search"
                    style={{
                        height: 30,
                        includeFontPadding: false,
                        paddingBottom: 0,
                        paddingLeft: 0,
                        paddingRight: 0,
                        paddingTop: 0,
                        textAlignVertical: 'center',
                    }}
                    testID={testID}
                    value={value}
                />
                {value ? (
                    <Pressable
                        accessibilityLabel={clearAccessibilityLabel}
                        accessibilityRole="button"
                        className="h-8 w-8 shrink-0 items-center justify-center rounded-uiXs active:bg-neutral-200 dark:active:bg-neutral-800"
                        hitSlop={6}
                        onPress={onClear}
                        testID={clearTestID}
                    >
                        <Icon
                            color={searchPlaceholderColor}
                            name="x"
                            size={14}
                        />
                    </Pressable>
                ) : null}
                {onRemove ? (
                    <Pressable
                        accessibilityLabel={removeAccessibilityLabel}
                        accessibilityRole="button"
                        className="h-8 w-8 shrink-0 items-center justify-center rounded-uiXs active:bg-red-100 dark:active:bg-red-950/40"
                        hitSlop={6}
                        onPress={onRemove}
                        testID={removeTestID}
                    >
                        <Icon color={colors.danger} name="trash" size={14} />
                    </Pressable>
                ) : null}
            </View>
        </View>
    );
}
