import { StyleSheet, Text, View } from 'react-native'
import { createThemedStyles } from '@/shared/theme/create-themed-styles'
import SectionCard from '@/shared/ui/section/section-card'
import { formatMoney } from '../../utils/format-money'

type Props = {
    revenue: number
    expected: number
    progress: number
}

export default function RevenueSummaryCard({ revenue, expected, progress }: Props) {
    const styles = useStyles()
    const percentage = Math.round(progress * 100)
    const fillWidth: `${number}%` = `${progress * 100}%`

    return (
        <SectionCard title="Получено за выбранный период">
            <View style={styles.content}>
                <Text
                    style={styles.amount}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.65}
                >
                    {formatMoney(revenue)}
                </Text>

                <View
                    style={styles.progressTrack}
                    accessibilityRole="progressbar"
                    accessibilityLabel="Доля оплаченной стоимости заказов"
                    accessibilityValue={{ min: 0, max: 100, now: percentage }}
                >
                    <View style={[styles.progressFill, { width: fillWidth }]} />
                </View>

                <View style={styles.expectedRow}>
                    <Text style={styles.expectedLabel}>Ожидается к оплате</Text>
                    <Text style={styles.expectedAmount}>ещё {formatMoney(expected)}</Text>
                </View>
            </View>
        </SectionCard>
    )
}

const useStyles = createThemedStyles(theme =>
    StyleSheet.create({
        content: { gap: 13 },
        amount: {
            fontFamily: 'Epilogue-SemiBold',
            fontSize: 32,
            color: theme.colors.text,
        },
        progressTrack: {
            height: 8,
            borderRadius: 10,
            overflow: 'hidden',
            backgroundColor: theme.colors.border,
        },
        progressFill: {
            height: '100%',
            borderRadius: 10,
            backgroundColor: theme.colors.brand,
        },
        expectedRow: {
            flexDirection: 'row',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            columnGap: 10,
            rowGap: 5,
        },
        expectedLabel: {
            fontFamily: 'Epilogue-Regular',
            fontSize: 13,
            color: theme.colors.textMuted,
        },
        expectedAmount: {
            fontFamily: 'Epilogue-SemiBold',
            fontSize: 15,
            color: theme.colors.text,
            flexShrink: 1,
        },
    }),
)
