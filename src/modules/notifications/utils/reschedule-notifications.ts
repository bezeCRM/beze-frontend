import { Platform } from 'react-native'
import type { Order } from '@/shared/types/types'
import type { NotificationSettings } from '@/modules/notifications/store/notification-settings.store'
import { setNotificationMessage } from '@/modules/notifications/store/notification-runtime.store'
import { setupNotifications } from './setup-notifications'
import { buildReminderPlan, type Reminder } from './reminder-plan'

let queue: Promise<void> = Promise.resolve()
let latestRequestId = 0
let permissionWasAllowed = false
const prefixes = ['evening_', 'cooking_', 'pickup_']
const managed = (id: string) => prefixes.some(prefix => id.startsWith(prefix))
const signature = (r: Reminder) => JSON.stringify([r.at, r.title, r.body, r.data])

async function applySchedule(
    orders: Order[],
    settings: NotificationSettings,
    confirmed: boolean,
    current: () => boolean,
) {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios')
        return 'Напоминания доступны в мобильной сборке'
    const Notifications = await import('expo-notifications')
    const scheduled = await Notifications.getAllScheduledNotificationsAsync()
    const disabled = [
        settings.eveningReminder === 'disabled' ? 'evening_' : '',
        settings.cookingReminder === 'disabled' ? 'cooking_' : '',
        settings.pickupReminder === 'disabled' ? 'pickup_' : '',
    ].filter(Boolean)
    const allDisabled = disabled.length === 3
    // cancel explicitly disabled types even when a fresh server snapshot is unavailable
    for (const item of scheduled) {
        if (!current()) return ''
        if (disabled.some(prefix => item.identifier.startsWith(prefix))) {
            await Notifications.cancelScheduledNotificationAsync(item.identifier)
        }
    }
    if (allDisabled) return 'Все напоминания отключены'
    if (confirmed && orders.length === 0) {
        for (const item of scheduled.filter(
            n =>
                managed(n.identifier) &&
                !disabled.some(prefix => n.identifier.startsWith(prefix)),
        )) {
            if (!current()) return ''
            await Notifications.cancelScheduledNotificationAsync(item.identifier)
        }
        return 'Нет заказов для напоминаний'
    }
    if (!confirmed)
        return 'Ожидаем подтверждения заказов сервером. Старые напоминания сохранены'

    const permission = await setupNotifications()
    if (!permission.allowed) {
        permissionWasAllowed = false
        return permission.message
    }
    if (!current()) return ''
    const reRegister = Platform.OS === 'android' && !permissionWasAllowed
    permissionWasAllowed = true

    const plan = buildReminderPlan(orders, settings)
    const otherCount = scheduled.filter(n => !managed(n.identifier)).length
    const capacity = Platform.OS === 'ios' ? Math.max(0, 60 - otherCount) : plan.length
    const selected = plan.slice(0, capacity)
    const desired = new Map(selected.map(r => [r.id, r]))
    const existing = new Map(
        scheduled
            .filter(
                n =>
                    managed(n.identifier) &&
                    !disabled.some(prefix => n.identifier.startsWith(prefix)),
            )
            .map(n => [n.identifier, n]),
    )
    const errors: string[] = []

    // remove obsolete requests only; keep unchanged reminders in the system queue
    for (const [id] of existing) {
        if (!current()) return ''
        if (!desired.has(id)) await Notifications.cancelScheduledNotificationAsync(id)
    }
    for (const reminder of selected) {
        if (!current()) return ''
        if (reminder.at <= Date.now()) continue
        if (
            !reRegister &&
            existing.get(reminder.id)?.content.data?.bezeSignature === signature(reminder)
        )
            continue
        try {
            await Notifications.scheduleNotificationAsync({
                identifier: reminder.id,
                content: {
                    title: reminder.title,
                    body: reminder.body,
                    sound: 'default',
                    data: { ...reminder.data, bezeSignature: signature(reminder) },
                },
                trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.DATE,
                    date: new Date(reminder.at),
                    channelId: 'orders',
                },
            })
        } catch (error) {
            errors.push(String(error))
            console.error('[notifications] schedule failed', reminder.id, error)
        }
    }
    const pending = await Notifications.getAllScheduledNotificationsAsync()
    const pendingById = new Map(pending.map(n => [n.identifier, n]))
    const future = selected.filter(r => r.at > Date.now())
    const count = future.filter(
        r => pendingById.get(r.id)?.content.data?.bezeSignature === signature(r),
    ).length
    const deferred = Math.max(0, plan.length - selected.length)
    if (errors.length || count !== future.length) {
        permissionWasAllowed = false
        return `Ошибка назначения: ${count} из ${future.length}. ${errors[0] ?? 'Не все напоминания найдены в системе'}`
    }
    const next = future[0]
        ? `; ближайшее: ${new Date(future[0].at).toLocaleString('ru-RU')}`
        : ''
    const tail = deferred
        ? `; ${deferred} дальних напоминаний отложено до освобождения очереди; откройте приложение позже`
        : ''
    return `${permission.message}. Назначено: ${count}${next}${tail}`
}

export function rescheduleOrderNotifications(
    orders: Order[],
    settings: NotificationSettings,
    confirmed = true,
): Promise<void> {
    const id = ++latestRequestId
    const snapshot = [...orders]
    const options = { ...settings }
    const current = () => id === latestRequestId
    queue = queue
        .catch(() => undefined)
        .then(async () => {
            if (!current()) return
            try {
                const message = await applySchedule(snapshot, options, confirmed, current)
                if (current()) setNotificationMessage(message)
            } catch (error) {
                if (current())
                    setNotificationMessage(`Ошибка уведомлений: ${String(error)}`)
                console.error('[notifications] reschedule failed', error)
            }
        })
    return queue
}
