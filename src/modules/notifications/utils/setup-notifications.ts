import { Platform } from 'react-native'

type PermissionResult = { allowed: boolean; message: string }

export async function setupNotifications(request = false): Promise<PermissionResult> {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
        return { allowed: false, message: 'Напоминания доступны в мобильной сборке' }
    }

    const Notifications = await import('expo-notifications')
    Notifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldPlaySound: true,
            shouldSetBadge: false,
            shouldShowBanner: true,
            shouldShowList: true,
        }),
    })

    if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('orders', {
            name: 'Заказы',
            description: 'Напоминания о приготовлении и выдаче заказов',
            importance: Notifications.AndroidImportance.HIGH,
            sound: 'default',
        })
    }

    let permission = await Notifications.getPermissionsAsync()
    const allows = () =>
        permission.granted ||
        (Platform.OS === 'ios' &&
            (permission.ios?.status ===
                Notifications.IosAuthorizationStatus.PROVISIONAL ||
                permission.ios?.status ===
                    Notifications.IosAuthorizationStatus.EPHEMERAL))
    if (!allows() && request && permission.canAskAgain) {
        permission = await Notifications.requestPermissionsAsync({
            ios: { allowAlert: true, allowSound: true, allowBadge: false },
        })
    }
    if (!allows())
        return { allowed: false, message: 'Разрешите уведомления в системных настройках' }

    if (Platform.OS === 'android') {
        const channel = await Notifications.getNotificationChannelAsync('orders')
        if (channel?.importance === Notifications.AndroidImportance.NONE) {
            return {
                allowed: false,
                message: 'Канал «Заказы» отключён в системных настройках',
            }
        }
        let exact = await Notifications.getExactAlarmPermissionsAsync()
        if (!exact.granted && request && exact.canAskAgain) {
            exact = await Notifications.requestExactAlarmPermissionsAsync()
        }
        if (!exact.granted) {
            return {
                allowed: false,
                message: 'Разрешите точные будильники и напоминания в настройках Android',
            }
        }
    }
    const quiet =
        Platform.OS === 'ios' &&
        permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
    return {
        allowed: true,
        message: quiet
            ? 'Уведомления разрешены в тихом режиме iOS'
            : 'Уведомления разрешены',
    }
}

export async function scheduleTestNotification(): Promise<void> {
    const permission = await setupNotifications(true)
    if (!permission.allowed) throw new Error(permission.message)
    const Notifications = await import('expo-notifications')
    await Notifications.scheduleNotificationAsync({
        identifier: 'beze_test_notification',
        content: {
            title: 'Beze CRM',
            body: 'Тестовое напоминание работает',
            sound: 'default',
        },
        trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(Date.now() + 10_000),
            channelId: 'orders',
        },
    })
}
