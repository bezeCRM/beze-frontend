import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants from 'expo-constants'
import { Alert, Linking, Platform } from 'react-native'
import { refreshNotifications } from '../store/notification-runtime.store'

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

const PERMISSION_PROMPT_KEY = 'notifications.permission_prompt.v1'

let requestingPermissions = false
let startupChecked = false

export async function requestNotificationAccess(): Promise<void> {
    if (requestingPermissions) return

    requestingPermissions = true

    try {
        const result = await setupNotifications(true)

        if (result.allowed) return

        const Notifications = await import('expo-notifications')
        const permission = await Notifications.getPermissionsAsync()

        const channel =
            Platform.OS === 'android'
                ? await Notifications.getNotificationChannelAsync('orders')
                : null

        const needsSettings =
            (!permission.granted && !permission.canAskAgain) ||
            channel?.importance === Notifications.AndroidImportance.NONE

        if (needsSettings) {
            Alert.alert('Разрешения не выданы', result.message, [
                { text: 'Позже', style: 'cancel' },
                {
                    text: 'Открыть настройки',
                    onPress: () => {
                        void Linking.openSettings().catch(console.warn)
                    },
                },
            ])
        } else {
            Alert.alert('Напоминания', result.message)
        }
    } catch (error) {
        console.warn('[notifications] permission error', error)
        Alert.alert('Ошибка', 'Не удалось запросить разрешения на уведомления')
    } finally {
        requestingPermissions = false
        refreshNotifications()
    }
}

export async function promptNotificationPermissionsOnce(): Promise<void> {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') return
    if (Platform.OS === 'android' && Constants.expoGoConfig != null) return
    if (startupChecked) return

    startupChecked = true

    try {
        const result = await setupNotifications(false)

        if (result.allowed) return

        const prompted = await AsyncStorage.getItem(PERMISSION_PROMPT_KEY)

        if (prompted) return

        await AsyncStorage.setItem(PERMISSION_PROMPT_KEY, '1')

        Alert.alert(
            'Включите напоминания',
            'Чтобы не пропустить приготовление и выдачу заказов, разрешите уведомления и точные напоминания.',
            [
                {
                    text: 'Позже',
                    style: 'cancel',
                },
                {
                    text: 'Выдать разрешения',
                    onPress: () => {
                        void requestNotificationAccess()
                    },
                },
            ],
            { cancelable: false },
        )
    } catch (error) {
        console.warn('[notifications] startup error', error)
    }
}
