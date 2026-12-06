import { useCallback } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { useAuthStore } from '@/modules/auth/store/auth.store'
import { useToast } from '@/shared/components/toast/toast-provider'
import { TOAST_SCOPES } from '@/shared/components/toast/scopes'
import { usePlannerStore } from '../store/planner.store'
import {
    refreshPlannerCompletions,
    togglePlannerCompletion,
    usePlannerCompletionsStore,
} from '../store/planner-completions.store'

export function usePlannerCompletions() {
    const hasHydrated = usePlannerStore(s => s.hasHydrated)
    const completedById = usePlannerCompletionsStore(s => s.completedById)
    const { show } = useToast()

    useFocusEffect(
        useCallback(() => {
            if (!hasHydrated) return
            void refreshPlannerCompletions()
            const subscription = AppState.addEventListener('change', state => {
                if (state === 'active') void refreshPlannerCompletions()
            })
            return () => subscription.remove()
        }, [hasHydrated]),
    )

    const toggleCompleted = useCallback(
        (id: string) => {
            void togglePlannerCompletion(id)
                .then(result => {
                    if (!result.ok && useAuthStore.getState().isAuthed) {
                        show(result.error, 'error', { scope: TOAST_SCOPES.Planner })
                    }
                })
                .catch(error => {
                    console.warn('[PLANNER COMPLETION ERROR]', error)
                    if (useAuthStore.getState().isAuthed) {
                        show('Не удалось сохранить отметку', 'error', {
                            scope: TOAST_SCOPES.Planner,
                        })
                    }
                })
        },
        [show],
    )

    return { completedById, toggleCompleted }
}
