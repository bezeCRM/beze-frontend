import { create } from 'zustand'

type Runtime = {
    message: string
    refreshVersion: number
}

export const useNotificationRuntimeStore = create<Runtime>(() => ({
    message: 'Проверяем напоминания...',
    refreshVersion: 0,
}))

export function refreshNotifications(): void {
    useNotificationRuntimeStore.setState(s => ({ refreshVersion: s.refreshVersion + 1 }))
}

export function setNotificationMessage(message: string): void {
    useNotificationRuntimeStore.setState({ message })
}
