import { useMemo, useState } from 'react'
import {
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { AppStackParamList } from '@/core/navigation/types'

import ScreenContainer from '@/shared/components/layout/screen-container'
import SectionCard from '@/shared/ui/section/section-card'
import { createThemedStyles } from '@/shared/theme/create-themed-styles'
import { useTheme } from '@/shared/theme/useTheme'
import { Icon } from '@/shared/ui/icon/icon'
import OrderCard from '@/modules/orders/components/list/order-card'
import { useOrdersStore } from '@/modules/orders/store/orders.store'
import { useOrdersSync } from '@/modules/orders/hooks/useOrdersSync'

import FinancesHeader from '../components/finances/finances-header'
import FinancePeriodFilter from '../components/finances/finance-period-filter'
import RevenueSummaryCard from '../components/finances/revenue-summary-card'
import { getFinanceStats, getPresetPeriod } from '../utils/revenue'
import { formatMoney } from '../utils/format-money'

type Props = NativeStackScreenProps<AppStackParamList, 'Finances'>

export default function FinancesScreen({ navigation }: Props) {
    const { bottom } = useSafeAreaInsets()
    const styles = useStyles()
    const colors = useTheme().theme.colors
    const [period, setPeriod] = useState(() => getPresetPeriod('currentMonth'))
    const orders = useOrdersStore(s => s.orders)
    const { hasHydrated, isSyncing, error, lastSyncedAt, refetch } = useOrdersSync()

    const stats = useMemo(() => getFinanceStats(orders, period), [orders, period])
    const largestOrder = stats.largestOrder
    const unconfirmed = !hasHydrated || lastSyncedAt === null || !!error

    return (
        <ScreenContainer>
            <FinancesHeader />

            <ScrollView
                style={styles.scroll}
                contentContainerStyle={[styles.content, { paddingBottom: bottom + 30 }]}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={isSyncing}
                        onRefresh={() => void refetch()}
                    />
                }
            >
                <FinancePeriodFilter period={period} onChange={setPeriod} />

                {unconfirmed && (
                    <Pressable
                        accessibilityRole="button"
                        disabled={isSyncing}
                        onPress={() => void refetch()}
                        style={styles.syncNotice}
                    >
                        <Text style={styles.warning}>
                            {isSyncing
                                ? 'Обновляем заказы...'
                                : error
                                  ? 'Не удалось обновить заказы. Показаны сохранённые данные. Нажми для повтора.'
                                  : 'Данные ещё не подтверждены. Нажми для обновления.'}
                        </Text>
                    </Pressable>
                )}

                <RevenueSummaryCard
                    revenue={stats.revenue}
                    expected={stats.expected}
                    progress={stats.paymentProgress}
                />

                <Text style={styles.hint}>
                    По дате выдачи заказа. Отменённые заказы не учитываются.
                </Text>

                <SectionCard title="Средний чек заказа">
                    <Text
                        style={styles.bigText}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.65}
                    >
                        {formatMoney(stats.avgCheck)}
                    </Text>
                </SectionCard>

                <SectionCard title="Заказов с оплатой">
                    <Text
                        style={styles.bigText}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.65}
                    >
                        {stats.paidOrdersCount.toLocaleString('ru-RU')}
                    </Text>
                </SectionCard>

                <SectionCard title="Самый крупный заказ">
                    <Pressable
                        style={styles.largestRow}
                        disabled={!largestOrder}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !largestOrder }}
                        onPress={() => {
                            if (largestOrder)
                                navigation.navigate('OrderInfo', {
                                    orderId: largestOrder.id,
                                })
                        }}
                    >
                        {largestOrder ? (
                            <>
                                <Text
                                    style={[styles.bigText, styles.largestAmount]}
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                    minimumFontScale={0.65}
                                >
                                    {formatMoney(largestOrder.totalPrice)}
                                </Text>
                                <Icon
                                    name="open-link-icon"
                                    size={20}
                                    color={colors.textMuted}
                                />
                            </>
                        ) : (
                            <Text style={styles.emptyText}>Заказов пока нет</Text>
                        )}
                    </Pressable>
                </SectionCard>

                <View style={styles.paymentsBox}>
                    <Text style={styles.boxTitle}>
                        Последние оплаты по заказам периода
                    </Text>
                    {stats.lastPayments.length === 0 ? (
                        <View style={styles.emptyBox}>
                            <Text style={styles.emptyText}>Оплат пока нет</Text>
                        </View>
                    ) : (
                        <View style={styles.lastPayments}>
                            {stats.lastPayments.map(item => (
                                <OrderCard
                                    key={item.id}
                                    order={item}
                                    onPress={() =>
                                        navigation.navigate('OrderInfo', {
                                            orderId: item.id,
                                        })
                                    }
                                />
                            ))}
                        </View>
                    )}
                </View>
            </ScrollView>
        </ScreenContainer>
    )
}

const useStyles = createThemedStyles(theme =>
    StyleSheet.create({
        scroll: { flex: 1 },
        content: { gap: 15 },
        hint: {
            fontFamily: 'Epilogue-Regular',
            fontSize: 12,
            color: theme.colors.textMuted,
            marginTop: -7,
            marginLeft: 2,
        },
        syncNotice: { paddingVertical: 5 },
        warning: {
            fontFamily: 'Epilogue-Regular',
            fontSize: 13,
            color: theme.colors.warning,
        },
        bigText: {
            fontFamily: 'Epilogue-SemiBold',
            color: theme.colors.text,
            fontSize: 24,
        },
        largestAmount: { flex: 1, minWidth: 0 },
        largestRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
        paymentsBox: { marginTop: 10, gap: 15 },
        boxTitle: {
            fontFamily: 'Epilogue-SemiBold',
            color: theme.colors.text,
            fontSize: 20,
            marginLeft: 2,
        },
        lastPayments: { borderRadius: 25 },
        emptyBox: {
            backgroundColor: theme.colors.surface,
            borderRadius: 25,
            padding: 20,
        },
        emptyText: {
            fontFamily: 'Epilogue-Regular',
            color: theme.colors.textMuted,
            textAlign: 'center',
            fontSize: 14,
        },
    }),
)
