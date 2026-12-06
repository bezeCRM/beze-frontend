import { Pressable, StyleSheet, View } from 'react-native'
import { createThemedStyles } from '@/shared/theme/create-themed-styles'
import { useTheme } from '@/shared/theme/useTheme'
import { Icon } from '@/shared/ui/icon/icon'
import NativeDateTimeField from '@/shared/ui/native-datetime-field/native-datetime-field'

type Props = {
    value: string
    title: string
    onChange: (date: string) => void
    onPrev: () => void
    onNext: () => void
    unit?: 'month' | 'year'
    arrowsDisabled?: boolean
}

export default function PeriodBar({
    value,
    title,
    onChange,
    onPrev,
    onNext,
    unit = 'month',
    arrowsDisabled = false,
}: Props) {
    const styles = useStyles()
    const colors = useTheme().theme.colors
    const label = unit === 'month' ? 'месяц' : 'год'

    return (
        <View style={styles.bar}>
            <Pressable
                onPress={onPrev}
                disabled={arrowsDisabled}
                style={styles.arrow}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Предыдущий ${label}`}
            >
                <Icon name="arrow-icon" color={colors.text} height={14} />
            </Pressable>
            <View style={styles.center}>
                <NativeDateTimeField
                    mode="date"
                    value={value}
                    placeholder="Выбрать дату"
                    onChange={onChange}
                    width="100%"
                    variant="ghost"
                    displayValue={title}
                    textStyle={styles.text}
                    fieldStyle={styles.field}
                />
            </View>
            <Pressable
                onPress={onNext}
                disabled={arrowsDisabled}
                style={styles.arrow}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Следующий ${label}`}
            >
                <Icon name="arrow-icon" color={colors.text} rotateDeg={180} height={14} />
            </Pressable>
        </View>
    )
}

const useStyles = createThemedStyles(theme =>
    StyleSheet.create({
        bar: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: theme.colors.surface,
            borderRadius: 15,
            borderWidth: 1,
            borderColor: theme.colors.border,
            paddingHorizontal: 20,
            height: 40,
        },
        arrow: {
            width: 30,
            height: 38,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 12,
        },
        center: { flex: 1, marginHorizontal: 8 },
        field: { height: 38 },
        text: {
            fontFamily: 'Epilogue-Regular',
            fontSize: 14,
            color: theme.colors.text,
            textAlign: 'center',
        },
    }),
)
