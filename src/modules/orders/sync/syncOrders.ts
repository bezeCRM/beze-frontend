import { create } from 'zustand'
import { toApiError } from '@/api'
import { getOrders } from '@/modules/orders/api/orders.api'
import { useOrdersStore } from '@/modules/orders/store/orders.store'
import { useAuthStore } from '@/modules/auth/store/auth.store'

type SyncResult = { ok: true } | { ok: false; error: string }

type OrdersSyncState = {
    isSyncing: boolean
    lastSyncedAt: number | null
    error: string | null
}

export const useOrdersSyncState = create<OrdersSyncState>(() => ({
    isSyncing: false,
    lastSyncedAt: null,
    error: null,
}))

let sessionEpoch = 0

let inFlight: {
    epoch: number
    promise: Promise<SyncResult>
} | null = null

useAuthStore.subscribe((state, previous) => {
    if (state.isAuthed === previous.isAuthed) return

    sessionEpoch += 1

    useOrdersSyncState.setState({
        isSyncing: false,
        lastSyncedAt: null,
        error: null,
    })

    if (!state.isAuthed) {
        useOrdersStore.getState().clear()
    }
})

function isCurrentSession(epoch: number): boolean {
    return epoch === sessionEpoch && useAuthStore.getState().isAuthed
}

async function performSync(epoch: number): Promise<SyncResult> {
    useOrdersSyncState.setState({ isSyncing: true })

    try {
        for (let attempt = 0; attempt < 3; attempt++) {
            if (!isCurrentSession(epoch)) {
                return { ok: false, error: 'Сессия изменилась' }
            }

            const previousOrders = useOrdersStore.getState().orders
            const orders = await getOrders()

            if (!isCurrentSession(epoch)) {
                return { ok: false, error: 'Сессия изменилась' }
            }

            if (useOrdersStore.getState().orders !== previousOrders) {
                continue
            }

            useOrdersStore.getState().setOrders(orders)

            useOrdersSyncState.setState({
                lastSyncedAt: Date.now(),
                error: null,
            })

            return { ok: true }
        }

        throw new Error('Заказы изменились во время синхронизации. Повторите обновление')
    } catch (e) {
        const error = toApiError(e).message

        if (isCurrentSession(epoch)) {
            useOrdersSyncState.setState({ error })
        }

        return { ok: false, error }
    } finally {
        if (isCurrentSession(epoch)) {
            useOrdersSyncState.setState({ isSyncing: false })
        }
    }
}

export function syncOrders(): Promise<SyncResult> {
    if (!useAuthStore.getState().isAuthed) {
        return Promise.resolve({
            ok: false,
            error: 'Требуется авторизация',
        })
    }

    const epoch = sessionEpoch

    if (inFlight?.epoch === epoch) {
        return inFlight.promise
    }

    const promise: Promise<SyncResult> = performSync(epoch).finally(() => {
        if (inFlight?.promise === promise) {
            inFlight = null
        }
    })

    inFlight = { epoch, promise }

    return promise
}
