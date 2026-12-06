import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import type { Order } from '@/shared/types/types'
import {
    createOrder,
    deleteOrderApi,
    updateOrderApi,
    patchOrderApi,
    uploadOrderReference,
    type OrderPatchRequest,
    type OrderUpsertRequest,
} from '@/modules/orders/api/orders.api'
import { rescheduleOrderNotifications } from '@/modules/notifications/utils/reschedule-notifications'
import { useNotificationSettingsStore } from '@/modules/notifications/store/notification-settings.store'

type OrdersStore = {
    orders: Order[]

    hasHydrated: boolean
    setHasHydrated: (v: boolean) => void

    setOrders: (items: Order[]) => void

    addOrder: (payload: OrderUpsertRequest) => Promise<string>
    updateOrder: (id: string, payload: OrderUpsertRequest) => Promise<void>
    patchOrder: (id: string, patch: OrderPatchRequest) => Promise<void>
    removeOrder: (id: string) => Promise<void>

    getById: (id: string) => Order | undefined
    clear: () => void
}

const STORAGE_KEY = 'data.orders'
const STORAGE_VERSION = 1

function reschedule(orders: Order[]): void {
    const settings = useNotificationSettingsStore.getState().settings

    void rescheduleOrderNotifications(orders, settings).catch(error => {
        console.error('[notifications] reschedule failed', error)
    })
}

function isLocalPhotoUri(uri?: string): uri is string {
    if (!uri) return false

    return (
        uri.startsWith('file://') ||
        uri.startsWith('content://') ||
        uri.startsWith('ph://') ||
        uri.startsWith('blob:')
    )
}

async function uploadLocalOrderReferences<
    T extends { references?: { uri: string }[] | null },
>(payload: T): Promise<T> {
    if (!('references' in payload)) return payload

    const references = payload.references

    if (references == null) return payload

    const uploadedReferences = await Promise.all(
        references.map(async reference => {
            if (!isLocalPhotoUri(reference.uri)) {
                return reference
            }

            const uri = await uploadOrderReference(reference.uri)

            return { ...reference, uri }
        }),
    )

    return {
        ...payload,
        references: uploadedReferences,
    }
}

let cacheGeneration = 0

function assertCacheGeneration(generation: number): void {
    if (generation !== cacheGeneration) {
        throw new Error('Сессия пользователя изменилась')
    }
}

function upsertOrder(orders: Order[], item: Order): Order[] {
    const exists = orders.some(order => order.id === item.id)

    if (!exists) {
        return [item, ...orders]
    }

    return orders.map(order => (order.id === item.id ? item : order))
}

export const useOrdersStore = create<OrdersStore>()(
    persist(
        (set, get) => ({
            orders: [],

            hasHydrated: false,
            setHasHydrated: v => set({ hasHydrated: v }),

            setOrders: items => {
                set({ orders: items })
                reschedule(items)
            },

            addOrder: async payload => {
                const generation = cacheGeneration
                const prepared = await uploadLocalOrderReferences(payload)

                assertCacheGeneration(generation)

                const created = await createOrder(prepared)

                assertCacheGeneration(generation)

                set(state => ({
                    orders: upsertOrder(state.orders, created),
                }))

                reschedule(get().orders)

                return created.id
            },

            updateOrder: async (id, payload) => {
                const generation = cacheGeneration
                const prepared = await uploadLocalOrderReferences(payload)

                assertCacheGeneration(generation)

                const updated = await updateOrderApi(id, prepared)

                assertCacheGeneration(generation)

                set(state => ({
                    orders: upsertOrder(state.orders, updated),
                }))

                reschedule(get().orders)
            },

            patchOrder: async (id, patch) => {
                const generation = cacheGeneration
                const prepared = await uploadLocalOrderReferences(patch)

                assertCacheGeneration(generation)

                const updated = await patchOrderApi(id, prepared)

                assertCacheGeneration(generation)

                set(state => ({
                    orders: upsertOrder(state.orders, updated),
                }))

                reschedule(get().orders)
            },

            removeOrder: async id => {
                const generation = cacheGeneration

                await deleteOrderApi(id)

                assertCacheGeneration(generation)

                set(state => ({
                    orders: state.orders.filter(order => order.id !== id),
                }))

                reschedule(get().orders)
            },

            getById: id => get().orders.find(order => order.id === id),

            clear: () => {
                cacheGeneration += 1
                set({ orders: [] })
                reschedule([])
            },
        }),
        {
            name: STORAGE_KEY,
            version: STORAGE_VERSION,
            storage: createJSONStorage(() => AsyncStorage),

            partialize: state => ({
                orders: state.orders,
            }),

            onRehydrateStorage: () => state => {
                state?.setHasHydrated(true)
            },

            merge: (persisted, current) => {
                const persistedState = (persisted ?? {}) as Partial<OrdersStore>

                return {
                    ...current,
                    ...persistedState,
                    hasHydrated: true,
                }
            },
        },
    ),
)
