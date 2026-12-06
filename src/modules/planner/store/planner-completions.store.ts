import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { http } from '@/api'
import { getAccessToken } from '@/api/storage/tokenStorage'
import { useAuthStore } from '@/modules/auth/store/auth.store'
import { usePlannerStore } from './planner.store'

type CompletedMap = Record<string, true>
type Snapshot = { ownerId: string; completedIds: string[] }
type Written = { ownerId: string; itemId: string; completed: boolean }
type Cache = { completedIds: string[]; legacyImported: boolean }
type Result = { ok: true } | { ok: false; error: string }
type State = {
    ownerId: string | null
    completedById: CompletedMap
    legacyImported: boolean
    ready: boolean
}

const EMPTY: State = {
    ownerId: null,
    completedById: {},
    legacyImported: false,
    ready: false,
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const KEY_PREFIX = 'data.planner_completions.v1.'

export const usePlannerCompletionsStore = create<State>(() => ({ ...EMPTY }))

function parseItemId(id: string) {
    const kind = id.startsWith('order_') ? 'order' : 'manual'
    const uuid = kind === 'order' ? id.slice(6) : id
    return UUID.test(uuid) ? { kind, uuid } : null
}

function toMap(ids: string[]): CompletedMap {
    const result: CompletedMap = {}
    for (const id of ids) {
        if (typeof id === 'string' && parseItemId(id)) result[id] = true
    }
    return result
}

// the token subject is only used to select a local cache; the api verifies ownership
function ownerFromToken(token: string | null): string | null {
    try {
        const part = token?.split('.')[1]
        if (!part) return null
        const b64 = part.replace(/-/g, '+').replace(/_/g, '/')
        const payload = JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '=')))
        return payload.type === 'access' &&
            typeof payload.sub === 'string' &&
            UUID.test(payload.sub)
            ? payload.sub.toLowerCase()
            : null
    } catch {
        return null
    }
}

let epoch = 0
let tail: Promise<unknown> = Promise.resolve()
let refreshInFlight: { epoch: number; promise: Promise<Result> } | null = null
const pending = new Set<string>()

useAuthStore.subscribe((state, previous) => {
    if (state.isAuthed === previous.isAuthed) return
    epoch += 1
    usePlannerCompletionsStore.setState({ ...EMPTY, completedById: {} })
})

function current(session: number) {
    return session === epoch && useAuthStore.getState().isAuthed
}

function enqueue<T>(job: () => Promise<T>): Promise<T> {
    const promise = tail.then(job, job)
    tail = promise.then(
        () => undefined,
        () => undefined,
    )
    return promise
}

async function prepareOwner(session: number): Promise<string> {
    const owner = ownerFromToken(await getAccessToken())
    if (!current(session) || !owner) throw new Error('Требуется авторизация')

    if (usePlannerCompletionsStore.getState().ownerId !== owner) {
        usePlannerCompletionsStore.setState({
            ...EMPTY,
            ownerId: owner,
            completedById: {},
        })
        try {
            const raw = await AsyncStorage.getItem(KEY_PREFIX + owner)
            if (
                raw &&
                current(session) &&
                usePlannerCompletionsStore.getState().ownerId === owner
            ) {
                const cache = JSON.parse(raw) as Partial<Cache>
                usePlannerCompletionsStore.setState({
                    completedById: toMap(
                        Array.isArray(cache.completedIds) ? cache.completedIds : [],
                    ),
                    legacyImported: cache.legacyImported === true,
                })
            }
        } catch (error) {
            console.warn('[PLANNER COMPLETION CACHE ERROR]', error)
        }
    }

    if (!current(session)) throw new Error('Сессия изменилась')
    return owner
}

async function saveCache(session: number, owner: string) {
    const state = usePlannerCompletionsStore.getState()
    if (!current(session) || state.ownerId !== owner) return
    const cache: Cache = {
        completedIds: Object.keys(state.completedById),
        legacyImported: state.legacyImported,
    }
    try {
        await AsyncStorage.setItem(KEY_PREFIX + owner, JSON.stringify(cache))
    } catch (error) {
        console.warn('[PLANNER COMPLETION CACHE ERROR]', error)
    }
}

async function importLegacy(session: number, owner: string) {
    if (usePlannerCompletionsStore.getState().legacyImported) return
    const planner = usePlannerStore.getState()
    if (!planner.hasHydrated) return
    const orderIds: string[] = []
    const taskIds: string[] = []
    for (const id of Object.keys(planner.completedById)) {
        if (!planner.completedById[id]) continue
        const item = parseItemId(id)
        if (item) (item.kind === 'order' ? orderIds : taskIds).push(item.uuid)
    }

    for (
        let offset = 0;
        offset < Math.max(orderIds.length, taskIds.length);
        offset += 200
    ) {
        if (!current(session) || (await prepareOwner(session)) !== owner)
            throw new Error('Сессия изменилась')
        await http.post('/planner/completions/import', {
            orderIds: orderIds.slice(offset, offset + 200),
            taskIds: taskIds.slice(offset, offset + 200),
        })
    }
    if (current(session) && usePlannerCompletionsStore.getState().ownerId === owner) {
        usePlannerCompletionsStore.setState({ legacyImported: true })
    }
}

async function fetchSnapshot(session: number): Promise<string> {
    const owner = await prepareOwner(session)
    await importLegacy(session, owner)
    if (!current(session) || (await prepareOwner(session)) !== owner)
        throw new Error('Сессия изменилась')
    const { data } = await http.get<Snapshot>('/planner/completions', { timeout: 15000 })
    if (
        !current(session) ||
        data.ownerId !== owner ||
        !Array.isArray(data.completedIds)
    ) {
        throw new Error('Некорректный ответ сервера')
    }
    usePlannerCompletionsStore.setState({
        completedById: toMap(data.completedIds),
        ready: true,
    })
    await saveCache(session, owner)
    return owner
}

function markUnconfirmed(session: number) {
    if (current(session)) usePlannerCompletionsStore.setState({ ready: false })
}

export function refreshPlannerCompletions(): Promise<Result> {
    if (!useAuthStore.getState().isAuthed) {
        return Promise.resolve({ ok: false, error: 'Требуется авторизация' })
    }
    const session = epoch
    if (refreshInFlight?.epoch === session) return refreshInFlight.promise

    const promise: Promise<Result> = enqueue(async (): Promise<Result> => {
        try {
            await fetchSnapshot(session)
            return { ok: true }
        } catch (error) {
            markUnconfirmed(session)
            console.warn('[PLANNER COMPLETION SYNC ERROR]', error)
            return { ok: false, error: 'Не удалось обновить отметки задач' }
        }
    }).finally(() => {
        if (refreshInFlight?.promise === promise) refreshInFlight = null
    })
    refreshInFlight = { epoch: session, promise }
    return promise
}

export async function togglePlannerCompletion(id: string): Promise<Result> {
    const item = parseItemId(id)
    const state = usePlannerCompletionsStore.getState()
    const owner = state.ownerId
    const session = epoch
    if (!item || !owner || !current(session)) {
        void refreshPlannerCompletions()
        return { ok: false, error: 'Дождитесь загрузки отметок задач' }
    }

    const pendingKey = `${session}:${id}`
    if (pending.has(pendingKey)) return { ok: true }
    pending.add(pendingKey)
    const completed = !state.completedById[id]

    let sent = false
    const result = await enqueue(async (): Promise<Result> => {
        try {
            if ((await prepareOwner(session)) !== owner)
                throw new Error('Сессия изменилась')
            if (
                !usePlannerCompletionsStore.getState().ready &&
                (await fetchSnapshot(session)) !== owner
            ) {
                throw new Error('Сессия изменилась')
            }
            if (!current(session) || (await prepareOwner(session)) !== owner)
                throw new Error('Сессия изменилась')
            sent = true
            const { data } = await http.put<Written>(
                `/planner/completions/${item.kind}/${item.uuid}`,
                { completed },
            )
            if (
                !current(session) ||
                data.ownerId !== owner ||
                data.itemId !== id ||
                data.completed !== completed
            ) {
                throw new Error('Некорректный ответ сервера')
            }
            const next = { ...usePlannerCompletionsStore.getState().completedById }
            if (completed) next[id] = true
            else delete next[id]
            usePlannerCompletionsStore.setState({ completedById: next })
            await saveCache(session, owner)
            return { ok: true }
        } catch (error) {
            markUnconfirmed(session)
            console.warn('[PLANNER COMPLETION WRITE ERROR]', error)
            return {
                ok: false,
                error: 'Не удалось подтвердить отметку. Проверьте соединение и повторите',
            }
        } finally {
            pending.delete(pendingKey)
        }
    })
    // a response can be lost after the server commits; reread the absolute state
    if (!result.ok && sent && current(session)) void refreshPlannerCompletions()
    return result
}
