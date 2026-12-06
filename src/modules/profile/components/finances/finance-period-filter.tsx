import { Pressable, StyleSheet, Text, View } from 'react-native'
import { createThemedStyles } from '@/shared/theme/create-themed-styles'
import NativeDateTimeField from '@/shared/ui/native-datetime-field/native-datetime-field'
import {
    FINANCE_PRESETS,
    formatFinanceDate,
    getActivePreset,
    getPresetPeriod,
    updatePeriodDate,
    type FinancePeriod,
} from '../../utils/revenue'

type Props = {
    period: FinancePeriod
    onChange: (period: FinancePeriod) => void
}

export default function FinancePeriodFilter({ period, onChange }: Props) {
    const styles = useStyles()
    const activePreset = getActivePreset(period)

    return (
        <View style={styles.container}>
            <View style={styles.dateCard}>
                <View style={styles.dateColumn}>
                    <Text style={styles.label}>С</Text>
                    <NativeDateTimeField
                        mode="date"
                        value={period.from}
                        placeholder="ДД.ММ.ГГГГ"
                        displayValue={formatFinanceDate(period.from)}
                        onChange={value =>
                            onChange(updatePeriodDate(period, 'from', value))
                        }
                        fieldStyle={styles.dateField}
                        textStyle={styles.dateText}
                    />
                </View>
                <View style={styles.dateColumn}>
                    <Text style={styles.label}>По</Text>
                    <NativeDateTimeField
                        mode="date"
                        value={period.to}
                        placeholder="ДД.ММ.ГГГГ"
                        displayValue={formatFinanceDate(period.to)}
                        onChange={value =>
                            onChange(updatePeriodDate(period, 'to', value))
                        }
                        fieldStyle={styles.dateField}
                        textStyle={styles.dateText}
                    />
                </View>
            </View>

            <View style={styles.presets}>
                {FINANCE_PRESETS.map(({ key, label }) => {
                    const active = activePreset === key
                    return (
                        <Pressable
                            key={key}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => onChange(getPresetPeriod(key))}
                            style={({ pressed }) => [
                                styles.chip,
                                active && styles.chipActive,
                                pressed && styles.chipPressed,
                            ]}
                        >
                            <Text
                                style={[styles.chipText, active && styles.chipTextActive]}
                            >
                                {label}
                            </Text>
                        </Pressable>
                    )
                })}
            </View>
        </View>
    )
}

const useStyles = createThemedStyles(theme =>
    StyleSheet.create({
        container: { gap: 10 },
        dateCard: {
            flexDirection: 'row',
            gap: 12,
            padding: 15,
            borderRadius: 25,
            backgroundColor: theme.colors.surface,
        },
        dateColumn: { flex: 1, minWidth: 0, gap: 7 },
        label: {
            fontSize: 13,
            fontFamily: 'Epilogue-Regular',
            color: theme.colors.textMuted,
        },
        dateField: {
            height: 44,
            paddingHorizontal: 6,
            backgroundColor: theme.colors.background,
        },
        dateText: { fontSize: 14, fontVariant: ['tabular-nums'] },
        presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
        chip: {
            paddingHorizontal: 15,
            paddingVertical: 8,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.background,
        },
        chipActive: { borderColor: theme.colors.brand },
        chipPressed: { opacity: 0.8 },
        chipText: {
            fontSize: 14,
            fontFamily: 'Epilogue-Regular',
            color: theme.colors.textMuted,
        },
        chipTextActive: { fontFamily: 'Epilogue-SemiBold', color: theme.colors.brand },
    }),
)
