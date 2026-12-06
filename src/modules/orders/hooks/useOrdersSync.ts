import { useCallback } from 'react'
import { useFocusEffect } from '@react-navigation/native'
import { useOrdersStore } from '@/modules/orders/store/orders.store'
import { syncOrders, useOrdersSyncState } from '@/modules/orders/sync/syncOrders'

export function useOrdersSync() {
    const hasHydrated = useOrdersStore(s => s.hasHydrated)
    const isSyncing = useOrdersSyncState(s => s.isSyncing)
    const error = useOrdersSyncState(s => s.error)
    const lastSyncedAt = useOrdersSyncState(s => s.lastSyncedAt)

    useFocusEffect(
        useCallback(() => {
            if (hasHydrated) {
                void syncOrders()
            }
        }, [hasHydrated]),
    )

    const refetch = useCallback(async () => {
        await syncOrders()
    }, [])

    const clearError = useCallback(() => {
        useOrdersSyncState.setState({ error: null })
    }, [])

    return {
        hasHydrated,
        isSyncing,
        error,
        lastSyncedAt,
        refetch,
        clearError,
    }
}
