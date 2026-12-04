import { ActivityIndicator, Pressable, View } from 'react-native';

export function createPrimitives({ Icon, Text, colors: palette }) {
    const TONE_COLORS = {
        alert: {
            background: 'bg-ui-danger/10 dark:bg-ui-danger/15',
            border: 'border-ui-danger/30',
            icon: palette.danger,
            text: 'text-ui-danger',
        },
        amber: {
            background: 'bg-ui-warning/[0.12] dark:bg-ui-warning/15',
            border: 'border-ui-warning/35',
            icon: palette.warning,
            text: 'text-ui-warningText dark:text-ui-warning',
        },
        azure: {
            background: 'bg-ui-info/[0.12] dark:bg-ui-info/15',
            border: 'border-ui-info/35',
            icon: palette.info,
            text: 'text-ui-info',
        },
        brand: {
            background: 'bg-ui-accent/[0.12] dark:bg-ui-accent/15',
            border: 'border-ui-accent/35',
            icon: palette.accent,
            text: 'text-ui-text-accent dark:text-ui-accent',
        },
        neutral: {
            background: 'bg-ui-surface-alt dark:bg-ui-surface-dark',
            border: 'border-ui-border dark:border-ui-border-dark',
            icon: palette.neutral,
            text: 'text-ui-text-secondary dark:text-ui-mutedLight',
        },
        violet: {
            background: 'bg-ui-highlight/[0.12] dark:bg-ui-highlight/15',
            border: 'border-ui-highlight/35',
            icon: palette.highlight,
            text: 'text-ui-highlight',
        },
    };

    function Badge({ children, className = '', icon, tone = 'neutral' }) {
        const colors = TONE_COLORS[tone] ?? TONE_COLORS.neutral;

        return (
            <View
                className={`h-6 flex-row items-center gap-1.5 rounded-uiPill border px-2.5 ${colors.background} ${colors.border} ${className}`}
            >
                {icon ? (
                    <Icon color={colors.icon} name={icon} size={13} />
                ) : null}
                <Text
                    className={`text-xs font-semibold ${colors.text}`}
                    numberOfLines={1}
                >
                    {children}
                </Text>
            </View>
        );
    }

    function Button({
        accessibilityLabel,
        children,
        className = '',
        disabled = false,
        icon,
        loading = false,
        onPress,
        pressableComponent: PressableComponent = Pressable,
        size = 'md',
        textClassName = 'font-semibold',
        testID,
        variant = 'primary',
    }) {
        const variantClassNames = {
            primary:
                'border border-transparent bg-ui-accent active:bg-ui-accent-press',
            secondary:
                'border border-ui-border-glass bg-ui-card/95 active:bg-ui-surface-alt dark:border-ui-border-glass-dark dark:bg-ui-surface-dark/95 dark:active:bg-ui-surface-inverse',
            ghost: 'border border-transparent bg-transparent active:bg-ui-surface-alt dark:active:bg-ui-surface-inverse',
            danger: 'border border-transparent bg-ui-danger active:bg-ui-danger/85',
        };
        const textClassNames = {
            primary: 'text-ui-accent-contrast',
            secondary: 'text-ui-text-primary dark:text-ui-onDark',
            ghost: 'text-ui-text-primary dark:text-ui-onDark',
            danger: 'text-ui-onDark',
        };
        const sizeClassNames = {
            md: 'min-h-hitComfy px-[18px]',
            lg: 'min-h-hitLarge px-6',
        };
        const textSizeClassNames = {
            md: 'text-[15px]',
            lg: 'text-[17px]',
        };
        const resolvedVariant = variantClassNames[variant]
            ? variant
            : 'primary';
        const iconColor =
            resolvedVariant === 'primary'
                ? palette['accent-contrast']
                : resolvedVariant === 'danger'
                  ? palette.onDark
                  : palette.accent;
        const isDisabled = disabled || loading;

        return (
            <PressableComponent
                accessibilityLabel={accessibilityLabel}
                accessibilityRole="button"
                accessibilityState={{ busy: loading, disabled: isDisabled }}
                className={`${sizeClassNames[size] ?? sizeClassNames.md} flex-row items-center justify-center gap-2 rounded-uiPill disabled:opacity-55 ${variantClassNames[resolvedVariant]} ${className}`}
                disabled={isDisabled}
                onPress={onPress}
                testID={testID}
            >
                {loading ? (
                    <ActivityIndicator color={iconColor ?? palette.accent} />
                ) : icon ? (
                    <Icon
                        color={iconColor}
                        name={icon}
                        size={17}
                        stroke={2.4}
                    />
                ) : null}
                <Text
                    className={`${textSizeClassNames[size] ?? textSizeClassNames.md} ${textClassName} ${textClassNames[resolvedVariant]}`}
                    numberOfLines={1}
                >
                    {children}
                </Text>
            </PressableComponent>
        );
    }

    function IconButton({
        accessibilityHint,
        accessibilityLabel,
        className = '',
        color,
        disabled = false,
        icon,
        onPress,
        selected = false,
        size = 'md',
        testID,
        tone = 'neutral',
    }) {
        const colors = TONE_COLORS[tone] ?? TONE_COLORS.neutral;
        const dimensionClassName =
            size === 'sm' ? 'h-[38px] w-[38px]' : 'h-hitComfy w-hitComfy';
        const radiusClassName =
            size === 'sm' ? 'rounded-[19px]' : 'rounded-uiPill';
        const selectedClassName = selected
            ? `${colors.background} ${colors.border}`
            : 'border-ui-border bg-ui-card/90 dark:border-ui-border-dark dark:bg-ui-surface-dark';

        return (
            <Pressable
                accessibilityHint={accessibilityHint}
                accessibilityLabel={accessibilityLabel}
                accessibilityRole="button"
                accessibilityState={{ disabled, selected }}
                className={`${dimensionClassName} ${radiusClassName} items-center justify-center border active:opacity-[0.82] disabled:opacity-55 ${selectedClassName} ${className}`}
                disabled={disabled}
                hitSlop={6}
                onPress={onPress}
                testID={testID}
            >
                <Icon
                    color={color ?? colors.icon}
                    name={icon}
                    size={size === 'sm' ? 15 : 20}
                />
            </Pressable>
        );
    }

    function Chip({
        children,
        className = '',
        icon,
        onPress,
        selected = false,
        testID,
        tone = 'neutral',
        textClassName = '',
    }) {
        const colors = TONE_COLORS[tone] ?? TONE_COLORS.neutral;
        const Component = onPress ? Pressable : View;
        const selectedClassName = `${colors.background} ${colors.border}`;
        const unselectedClassName =
            tone === 'glass'
                ? 'border-ui-border-glass bg-ui-card/80 dark:border-ui-border-glass-dark dark:bg-ui-surface-dark/80'
                : 'border-ui-border bg-ui-card dark:border-ui-border-dark dark:bg-ui-surface-dark';
        const pressableProps = onPress
            ? {
                  accessibilityRole: 'button',
                  accessibilityState: { selected },
                  onPress,
              }
            : {};

        return (
            <Component
                className={`h-[34px] flex-row items-center gap-1.5 rounded-uiPill border px-3 ${selected ? selectedClassName : unselectedClassName} ${className}`}
                testID={testID}
                {...pressableProps}
            >
                {icon ? (
                    <Icon color={colors.icon} name={icon} size={14} />
                ) : null}
                <Text
                    className={`text-[13px] font-semibold ${selected ? colors.text : 'text-ui-text-primary dark:text-ui-onDark'} ${textClassName}`}
                    numberOfLines={1}
                >
                    {children}
                </Text>
            </Component>
        );
    }

    return { Badge, Button, Chip, IconButton };
}
