/// <reference types="node" />

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import type { Order } from '@/shared/types/types'
import {
    getActivePreset,
    getFinanceStats,
    getPresetPeriod,
    isOrderInPeriod,
    isValidFinancePeriod,
    parseFinanceDate,
    updatePeriodDate,
    type FinancePeriod,
} from './revenue'
import { formatCompactMoney, formatMoney } from './format-money'

const order = (id: string, patch: Partial<Order> = {}): Order => ({
    id,
    clientName: 'Клиент',
    deliveryType: 'pickup',
    date: '2026-12-01',
    time: '10:00',
    products: [],
    status: 'new',
    paidAmount: 0,
    totalPrice: 3000,
    inPlanner: false,
    createdAt: '',
    updatedAt: '',
    ...patch,
})

const now = new Date(2026, 11, 6, 12)
const december: FinancePeriod = { from: '2026-12-01', to: '2026-12-31' }

const orders = [
    order('partial', { paidAmount: 1000, lastPaymentAt: '2026-11-20T12:00:00Z' }),
    order('paid', {
        paidAmount: 4000,
        totalPrice: 4000,
        date: december.to,
        lastPaymentAt: '2026-12-03T12:00:00Z',
    }),
    order('unpaid'),
    order('canceled', { paidAmount: 3000, status: 'canceled' }),
    order('previous-year', { date: '2025-12-01', paidAmount: 3000 }),
    order('next-month', { date: '2027-01-01', paidAmount: 3000 }),
    order('zero', { totalPrice: 0 }),
]

test('presets include complete calendar months and years', () => {
    assert.deepEqual(getPresetPeriod('currentMonth', now), december)
    assert.deepEqual(getPresetPeriod('previousMonth', now), {
        from: '2026-11-01',
        to: '2026-11-30',
    })
    assert.deepEqual(getPresetPeriod('currentYear', now), {
        from: '2026-01-01',
        to: '2026-12-31',
    })
    assert.deepEqual(getPresetPeriod('previousMonth', new Date(2027, 0, 31)), december)
    assert.deepEqual(getPresetPeriod('currentMonth', new Date(2028, 1, 29)), {
        from: '2028-02-01',
        to: '2028-02-29',
    })
    assert.deepEqual(getPresetPeriod('previousMonth', new Date(2027, 2, 31)), {
        from: '2027-02-01',
        to: '2027-02-28',
    })
})

test('preset selection follows the actual dates', () => {
    assert.equal(getActivePreset(december, now), 'currentMonth')
    assert.equal(
        getActivePreset(getPresetPeriod('previousMonth', now), now),
        'previousMonth',
    )
    assert.equal(getActivePreset(getPresetPeriod('currentYear', now), now), 'currentYear')
    assert.equal(getActivePreset({ ...december, from: '2026-12-02' }, now), null)
})

test('date editing keeps the range valid, including a one-day range', () => {
    assert.deepEqual(updatePeriodDate(december, 'from', '2027-01-08'), {
        from: '2027-01-08',
        to: '2027-01-08',
    })
    assert.deepEqual(updatePeriodDate(december, 'to', '2026-11-03'), {
        from: '2026-11-03',
        to: '2026-11-03',
    })
    assert.deepEqual(updatePeriodDate(december, 'to', '2026-12-10'), {
        from: '2026-12-01',
        to: '2026-12-10',
    })
    assert.deepEqual(updatePeriodDate(december, 'to', '2026-02-30'), december)
    assert.equal(parseFinanceDate('2026-02-29'), null)
    assert.equal(parseFinanceDate('2026-13-01'), null)
    assert.equal(isValidFinancePeriod({ from: '2026-12-31', to: '2026-12-01' }), false)
    assert.equal(
        isOrderInPeriod({ date: '2026-12-01' }, { from: '2026-12-01', to: '2026-12-01' }),
        true,
    )
})

test('all metrics use the delivery date and exclude canceled orders', () => {
    const stats = getFinanceStats(orders, december)
    assert.equal(stats.revenue, 5000)
    assert.equal(stats.expected, 5000)
    assert.equal(stats.avgCheck, 3333)
    assert.equal(stats.paidOrdersCount, 2)
    assert.equal(stats.largestOrder?.id, 'paid')
    assert.equal(stats.paymentProgress, 0.5)
    assert.deepEqual(
        stats.lastPayments.map(o => o.id),
        ['paid', 'partial'],
    )
    assert.equal(isOrderInPeriod({ date: december.from }, december), true)
    assert.equal(isOrderInPeriod({ date: december.to }, december), true)
    assert.equal(isOrderInPeriod({ date: '2027-01-01' }, december), false)
})

test('range crossing a year boundary includes both end dates', () => {
    const stats = getFinanceStats(orders, { from: '2026-12-31', to: '2027-01-01' })
    assert.equal(stats.revenue, 7000)
    assert.equal(stats.expected, 0)
    assert.equal(stats.paymentProgress, 1)
    assert.equal(stats.paidOrdersCount, 2)
    assert.equal(stats.avgCheck, 3500)
})

test('empty, unpaid, invalid and overpaid periods have safe progress values', () => {
    const empty = getFinanceStats([], december)
    assert.equal(empty.revenue, 0)
    assert.equal(empty.expected, 0)
    assert.equal(empty.avgCheck, 0)
    assert.equal(empty.paymentProgress, 0)
    assert.equal(empty.largestOrder, undefined)
    assert.equal(getFinanceStats([order('unpaid')], december).paymentProgress, 0)
    assert.equal(
        getFinanceStats(orders, { from: '2026-02-30', to: '2026-12-31' }).revenue,
        0,
    )
    const overpaid = getFinanceStats([order('overpaid', { paidAmount: 5000 })], december)
    assert.equal(overpaid.revenue, 3000)
    assert.equal(overpaid.expected, 0)
    assert.equal(overpaid.paymentProgress, 1)
})

test('year preset and latest payments respect the selected order dates', () => {
    const data = [
        ...orders,
        order('jan', { date: '2026-01-08', paidAmount: 3000 }),
        order('nov', {
            date: '2026-11-20',
            paidAmount: 1000,
            lastPaymentAt: '2026-12-06T12:00:00Z',
        }),
    ]
    const stats = getFinanceStats(data, getPresetPeriod('currentYear', now))
    assert.equal(stats.revenue, 9000)
    assert.equal(stats.expected, 7000)
    assert.equal(stats.paidOrdersCount, 4)
    assert.deepEqual(
        stats.lastPayments.map(o => o.id),
        ['nov', 'paid', 'partial'],
    )
})

test('full money formatting keeps large amounts and compact formatting is unchanged', () => {
    assert.equal(formatMoney(1234567.89).replace(/\s/g, ' '), '1 234 567,89 ₽')
    assert.equal(formatCompactMoney(1200), '1.2k')
})
