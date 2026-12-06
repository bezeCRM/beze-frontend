import type { Order } from '@/shared/types/types'
import type { NotificationSettings } from '@/modules/notifications/store/notification-settings.store'

export type Reminder = {
    id: string
    at: number
    title: string
    body: string
    data: { orderId: string; type: 'evening' | 'cooking' | 'pickup'; orderCount?: number }
}

export function buildReminderPlan(
    orders: Order[],
    settings: NotificationSettings,
    now = Date.now(),
): Reminder[] {
    const result: Reminder[] = []
    const groups = new Map<number, { order: Order; pickup: number; count: number }>()
    const name = (o: Order) => o.name?.trim() || `#${o.id.slice(0, 8)}`
    const add = (reminder: Reminder) => {
        if (Number.isFinite(reminder.at) && reminder.at > now) result.push(reminder)
    }

    for (const order of new Map(orders.map(o => [o.id, o])).values()) {
        if (order.status === 'canceled' || order.status === 'delivered') continue
        const [year, month, day] = order.date.split('-').map(Number)
        const [hours, minutes] = order.time.split(':').map(Number)
        const pickup = new Date(year, month - 1, day, hours, minutes, 0, 0)
        const at = pickup.getTime()
        if (
            !Number.isFinite(at) ||
            at <= now ||
            pickup.getFullYear() !== year ||
            pickup.getMonth() !== month - 1 ||
            pickup.getDate() !== day ||
            hours < 0 ||
            hours > 23 ||
            minutes < 0 ||
            minutes > 59
        )
            continue

        if (settings.eveningReminder !== 'disabled') {
            const [h, m] = settings.eveningReminder.split(':').map(Number)
            const evening = new Date(at)
            evening.setDate(evening.getDate() - 1)
            evening.setHours(h, m, 0, 0)
            const key = evening.getTime()
            if (key > now) {
                const group = groups.get(key)
                if (!group) groups.set(key, { order, pickup: at, count: 1 })
                else {
                    group.count += 1
                    if (
                        at < group.pickup ||
                        (at === group.pickup && order.id < group.order.id)
                    ) {
                        group.order = order
                        group.pickup = at
                    }
                }
            }
        }
        if (order.status !== 'ready' && settings.cookingReminder !== 'disabled') {
            const hoursBefore = parseInt(settings.cookingReminder, 10)
            add({
                id: `cooking_${order.id}`,
                at: at - hoursBefore * 3_600_000,
                title: 'Пора начинать готовить',
                body: `Выдача заказа "${name(order)}" в ${order.time} — осталось ${hoursBefore} ч`,
                data: { orderId: order.id, type: 'cooking' },
            })
        }
        if (settings.pickupReminder !== 'disabled') {
            const before =
                parseInt(settings.pickupReminder, 10) *
                (settings.pickupReminder.endsWith('min') ? 1 : 60)
            add({
                id: `pickup_${order.id}`,
                at: at - before * 60_000,
                title: 'Скоро выдача заказа',
                body: `"${name(order)}" нужно отдать через ${before === 30 ? '30 минут' : `${before / 60} ч`}`,
                data: { orderId: order.id, type: 'pickup' },
            })
        }
    }
    for (const [at, group] of groups) {
        const { order, count } = group
        add({
            id: `evening_${at}`,
            at,
            title: 'Заказы на завтра',
            body:
                count === 1
                    ? `Завтра выдача заказа "${name(order)}" в ${order.time}`
                    : `Завтра заказов: ${count}. Первая выдача: "${name(order)}" в ${order.time}`,
            data: { orderId: order.id, type: 'evening', orderCount: count },
        })
    }
    return result.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
}
