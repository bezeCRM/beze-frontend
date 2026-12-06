import { getOrderPaymentStatus } from '@/modules/orders/utils/orderPaymentStatus'
import type { Order } from '@/shared/types/types'

export type FinancePeriod = {
    from: string
    to: string
}

export type FinancePreset = 'currentMonth' | 'previousMonth' | 'currentYear'

export const FINANCE_PRESETS: readonly { key: FinancePreset; label: string }[] = [
    { key: 'currentMonth', label: 'Этот месяц' },
    { key: 'previousMonth', label: 'Прошлый месяц' },
    { key: 'currentYear', label: 'Этот год' },
]

export function toFinanceDateKey(date: Date): string {
    const year = String(date.getFullYear()).padStart(4, '0')
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

export function parseFinanceDate(value: string): Date | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
    if (!match) return null

    const [, year, month, day] = match.map(Number)
    if (year < 100 || month < 1 || month > 12 || day < 1 || day > 31) return null

    const date = new Date(year, month - 1, day, 12)
    return toFinanceDateKey(date) === value ? date : null
}

export function formatFinanceDate(value: string): string {
    const [year, month, day] = value.split('-')
    return `${day}.${month}.${year}`
}

export function getPresetPeriod(preset: FinancePreset, now = new Date()): FinancePeriod {
    const year = now.getFullYear()
    const month = now.getMonth() - (preset === 'previousMonth' ? 1 : 0)

    if (preset === 'currentYear') {
        return {
            from: toFinanceDateKey(new Date(year, 0, 1, 12)),
            to: toFinanceDateKey(new Date(year, 11, 31, 12)),
        }
    }

    return {
        from: toFinanceDateKey(new Date(year, month, 1, 12)),
        to: toFinanceDateKey(new Date(year, month + 1, 0, 12)),
    }
}

export function getActivePreset(
    period: FinancePeriod,
    now = new Date(),
): FinancePreset | null {
    for (const { key } of FINANCE_PRESETS) {
        const candidate = getPresetPeriod(key, now)
        if (candidate.from === period.from && candidate.to === period.to) return key
    }
    return null
}

export function updatePeriodDate(
    period: FinancePeriod,
    field: keyof FinancePeriod,
    value: string,
): FinancePeriod {
    if (!parseFinanceDate(value)) return period

    if (field === 'from') {
        return { from: value, to: value > period.to ? value : period.to }
    }
    return { from: value < period.from ? value : period.from, to: value }
}

export function isValidFinancePeriod(period: FinancePeriod): boolean {
    return (
        !!parseFinanceDate(period.from) &&
        !!parseFinanceDate(period.to) &&
        period.from <= period.to
    )
}

function isDateInPeriod(date: string, period: FinancePeriod): boolean {
    return date >= period.from && date <= period.to && !!parseFinanceDate(date)
}

export function isOrderInPeriod(
    order: Pick<Order, 'date'>,
    period: FinancePeriod,
): boolean {
    return isValidFinancePeriod(period) && isDateInPeriod(order.date, period)
}

function nonnegative(value: unknown): number {
    const n = Number(value)
    return Number.isFinite(n) ? Math.max(0, n) : 0
}

function paid(order: Order): number {
    const total = nonnegative(order.totalPrice)
    const status = getOrderPaymentStatus(order)
    if (status === 'paid') return total
    if (status === 'partial') return Math.min(total, nonnegative(order.paidAmount))
    return 0
}

export function getFinanceStats(
    orders: Order[] | null | undefined,
    period: FinancePeriod,
) {
    let revenue = 0
    let expected = 0
    let totalForAverage = 0
    let ordersCount = 0
    let paidOrdersCount = 0
    let largestOrder: Order | undefined
    const payments: Order[] = []

    if (isValidFinancePeriod(period)) {
        for (const order of orders ?? []) {
            if (order.status === 'canceled' || !isDateInPeriod(order.date, period))
                continue

            const total = nonnegative(order.totalPrice)
            const received = paid(order)
            revenue += received
            expected += total - received

            if (total > 0) {
                totalForAverage += total
                ordersCount += 1
                if (!largestOrder || total > nonnegative(largestOrder.totalPrice))
                    largestOrder = order
            }

            if (received > 0) {
                paidOrdersCount += 1
                if (
                    order.lastPaymentAt &&
                    Number.isFinite(Date.parse(order.lastPaymentAt))
                )
                    payments.push(order)
            }
        }
    }

    const lastPayments = payments
        .sort((a, b) => Date.parse(b.lastPaymentAt!) - Date.parse(a.lastPaymentAt!))
        .slice(0, 3)
    const total = revenue + expected
    const paymentProgress = total > 0 ? Math.max(0, Math.min(1, revenue / total)) : 0

    return {
        revenue,
        expected,
        avgCheck: ordersCount > 0 ? Math.round(totalForAverage / ordersCount) : 0,
        paidOrdersCount,
        largestOrder,
        lastPayments,
        paymentProgress,
    }
}
