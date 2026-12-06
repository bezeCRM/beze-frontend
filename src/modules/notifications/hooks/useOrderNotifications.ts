import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { useAuthStore } from '@/modules/auth/store/auth.store'
import { useOrdersStore } from '@/modules/orders/store/orders.store'
import { useOrdersSyncState } from '@/modules/orders/sync/syncOrders'
import { useNotificationSettingsStore } from '../store/notification-settings.store'
import { useNotificationRuntimeStore } from '../store/notification-runtime.store'
import { rescheduleOrderNotifications } from '../utils/reschedule-notifications'

export function useOrderNotifications(): void {
    const orders = useOrdersStore(s => s.orders)
    const ordersHydrated = useOrdersStore(s => s.hasHydrated)
    const settings = useNotificationSettingsStore(s => s.settings)
    const settingsHydrated = useNotificationSettingsStore(s => s.hasHydrated)
    const lastSyncedAt = useOrdersSyncState(s => s.lastSyncedAt)
    const refreshVersion = useNotificationRuntimeStore(s => s.refreshVersion)
    const [activeVersion, setActiveVersion] = useState(0)

    useEffect(() => {
        const subscription = AppState.addEventListener('change', state => {
            if (state === 'active') setActiveVersion(v => v + 1)
        })
        return () => subscription.remove()
    }, [])

    useEffect(() => {
        if (!ordersHydrated || !settingsHydrated || !useAuthStore.getState().isAuthed)
            return
        void rescheduleOrderNotifications(orders, settings, lastSyncedAt !== null)
    }, [
        orders,
        settings,
        ordersHydrated,
        settingsHydrated,
        lastSyncedAt,
        refreshVersion,
        activeVersion,
    ])
}
