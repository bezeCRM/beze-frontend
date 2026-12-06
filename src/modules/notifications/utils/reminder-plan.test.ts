/// <reference types="node" />

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import type { Order } from '@/shared/types/types'
import type { NotificationSettings } from '../store/notification-settings.store'
import { buildReminderPlan } from './reminder-plan'

const now = new Date(2026, 11, 6, 9).getTime()
const settings: NotificationSettings = {
    eveningReminder: '20:00',
    cookingReminder: '3h',
    pickupReminder: '30min',
}
const order = (id: string, patch: Partial<Order> = {}): Order => ({
    id,
    name: 'Торт',
    clientName: 'Клиент',
    deliveryType: 'pickup',
    date: '2026-12-07',
    time: '12:00',
    products: [],
    status: 'new',
    paidAmount: 0,
    totalPrice: 3000,
    inPlanner: false,
    createdAt: '',
    updatedAt: '',
    ...patch,
})

test('groups evening reminders and preserves pickup for ready orders', () => {
    const plan = buildReminderPlan(
        [
            order('a'),
            order('b', { status: 'ready' }),
            order('a'),
            order('c', { status: 'delivered' }),
            order('d', { status: 'canceled' }),
        ],
        settings,
        now,
    )
    assert.deepEqual(
        plan.map(r => r.data.type),
        ['evening', 'cooking', 'pickup', 'pickup'],
    )
    assert.equal(plan[0].data.orderCount, 2)
    assert.equal(plan[1].at, new Date(2026, 11, 7, 9).getTime())
    assert.equal(plan[2].at, new Date(2026, 11, 7, 11, 30).getTime())
})

test('ignores past and invalid dates, and respects disabled settings', () => {
    assert.equal(
        buildReminderPlan(
            [order('a', { date: '2026-12-05' }), order('b', { date: '2026-02-31' })],
            settings,
            now,
        ).length,
        0,
    )
    assert.equal(
        buildReminderPlan(
            [order('a')],
            {
                eveningReminder: 'disabled',
                cookingReminder: 'disabled',
                pickupReminder: 'disabled',
            },
            now,
        ).length,
        0,
    )
})

test('handles the previous day across a year boundary', () => {
    const plan = buildReminderPlan(
        [order('a', { date: '2027-01-01' })],
        settings,
        new Date(2026, 11, 31, 9).getTime(),
    )
    assert.equal(plan[0].at, new Date(2026, 11, 31, 20).getTime())
})
