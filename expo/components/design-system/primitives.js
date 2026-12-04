import { DuoText as Text, DuoTextInput as TextInput } from './duo-typography';
import { Pressable, View } from 'react-native';
import { createPrimitives } from '../../packages/mobile-ui/primitives';
import { Icon } from './icon';
import { dafColors } from './tokens';
import { colors } from './ui-theme.cjs';

export const {
    Badge: DafBadge,
    Button: DafButton,
    Chip: DafChip,
    IconButton: DafIconButton,
} = createPrimitives({ Icon, Text, colors });

export function DafSectionLabel({ children, className = '' }) {
    return (
        <Text
            className={`text-[11px] font-normal uppercase tracking-[0.06em] text-daf-text-tertiary dark:text-neutral-400 ${className}`}
        >
            {children}
        </Text>
    );
}

export function DafSegmentedControl({
    className = '',
    onChange,
    options,
    testID,
    testIDPrefix,
    value,
}) {
    return (
        <View
            className={`h-[42px] flex-row rounded-dafPill border border-daf-border bg-daf-surface-alt p-1 dark:border-daf-border-dark dark:bg-daf-surface-inverse ${className}`}
            testID={testID}
        >
            {options.map((option) => {
                const selected = option.value === value;

                return (
                    <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        className={`min-h-[34px] flex-1 items-center justify-center rounded-dafPill px-2 ${
                            selected
                                ? 'bg-white dark:bg-daf-surface-dark'
                                : 'bg-transparent'
                        }`}
                        key={option.value}
                        onPress={() => onChange(option.value)}
                        testID={
                            testIDPrefix
                                ? `${testIDPrefix}-${option.value}`
                                : undefined
                        }
                    >
                        <Text
                            className={`text-[13px] font-semibold ${
                                selected
                                    ? 'text-daf-text-primary dark:text-white'
                                    : 'text-daf-text-secondary dark:text-neutral-300'
                            }`}
                            numberOfLines={1}
                        >
                            {option.label}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

export function DafTextInput({
    className = '',
    multiline = false,
    onChangeText,
    placeholder,
    testID,
    value,
    ...rest
}) {
    const sizeClassName = multiline ? 'min-h-[84px] pt-3' : 'h-hitComfy';

    return (
        <TextInput
            className={`${sizeClassName} rounded-dafSm border border-daf-border bg-white px-[14px] text-[15px] text-daf-text-primary dark:border-daf-border-dark dark:bg-daf-surface-dark dark:text-white ${className}`}
            multiline={multiline}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={dafColors.ink[400]}
            testID={testID}
            textAlignVertical={multiline ? 'top' : undefined}
            value={value}
            {...rest}
        />
    );
}
