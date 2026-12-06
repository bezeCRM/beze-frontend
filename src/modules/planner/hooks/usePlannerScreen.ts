import { useEffect, useMemo, useState } from 'react'
import { AppState } from 'react-native'
import { usePlannerStore, addMonthsToDateKey, monthEndKey } from '../store/planner.store'
import { pad2 } from '../utils/planner-date'
import { usePlannerItems } from './usePlannerItems'
import { usePlannerCompletions } from './usePlannerCompletions'
import { uniqueDateSets } from '../utils/planner-tasks'

function todayKey() {
    const d = new Date()
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function usePlannerScreen() {
    const [today, setToday] = useState(todayKey)

    useEffect(() => {
        const updateToday = () => setToday(todayKey())

        const subscription = AppState.addEventListener('change', state => {
            if (state === 'active') {
                updateToday()
            }
        })

        const interval = setInterval(updateToday, 30000)

        return () => {
            subscription.remove()
            clearInterval(interval)
        }
    }, [])

    const showAllTasks = usePlannerStore(s => s.showAllTasks)
    const selectedDate = usePlannerStore(s => s.selectedDate)
    const visibleMonth = usePlannerStore(s => s.visibleMonth)

    const setShowAllTasks = usePlannerStore(s => s.setShowAllTasks)

    const openAllTasksFocusUpcoming = usePlannerStore(s => s.openAllTasksFocusUpcoming)
    const openAllTasksFocusPast = usePlannerStore(s => s.openAllTasksFocusPast)

    const setSelectedDate = usePlannerStore(s => s.setSelectedDate)
    const setVisibleMonth = usePlannerStore(s => s.setVisibleMonth)

    const upcomingExpanded = usePlannerStore(s => s.upcomingExpanded)
    const pastExpanded = usePlannerStore(s => s.pastExpanded)
    const setSectionExpanded = usePlannerStore(s => s.setSectionExpanded)

    const { completedById, toggleCompleted } = usePlannerCompletions()
    const addTask = usePlannerStore(s => s.addTask)
    const removeTask = usePlannerStore(s => s.removeTask)
    const cleanupArchive = usePlannerStore(s => s.cleanupArchive)
    const fetchTasksInRange = usePlannerStore(s => s.fetchTasksInRange)
    const isFetching = usePlannerStore(s => s.isFetching)
    const hasHydrated = usePlannerStore(s => s.hasHydrated)

    const { upcoming, past, items } = usePlannerItems(today, completedById)

    const tasksForSelectedDate = useMemo(
        () => items.filter(t => t.date === selectedDate),
        [items, selectedDate],
    )

    useEffect(() => {
        if (!hasHydrated) return
        cleanupArchive(today)
    }, [cleanupArchive, today, hasHydrated])

    const monthStart = `${selectedDate.slice(0, 7)}-01`
    useEffect(() => {
        if (!hasHydrated) return
        const from = addMonthsToDateKey(monthStart, -6)
        const to = monthEndKey(addMonthsToDateKey(monthStart, 6))

        void fetchTasksInRange({ from, to }).catch(error => {
            console.warn('[PLANNER SYNC ERROR]', error)
        })
    }, [fetchTasksInRange, monthStart, hasHydrated])

    const marks = useMemo(() => uniqueDateSets(items as any, today), [items, today])

    const nearbyUpcoming = useMemo(() => {
        if (!upcoming.length) return []
        const idx = upcoming.findIndex(it => it.date >= selectedDate)
        if (idx < 0) return []
        return upcoming.slice(idx)
    }, [upcoming, selectedDate])

    const nextUpcoming = useMemo(() => nearbyUpcoming[0] ?? null, [nearbyUpcoming])
    const nearbyUpcomingCount = useMemo(() => nearbyUpcoming.length, [nearbyUpcoming])

    const nearbyPastInRange = useMemo(() => {
        if (!past.length) return []
        if (selectedDate >= today) return []
        return past.filter(it => it.date >= selectedDate && it.date <= today)
    }, [past, selectedDate, today])

    const nearbyPastCount = useMemo(() => nearbyPastInRange.length, [nearbyPastInRange])

    const nearbyPastTask = useMemo(() => {
        if (!nearbyPastInRange.length) return null

        const sorted = [...nearbyPastInRange].sort((a, b) => {
            const aKey = `${a.date} ${a.time ?? '23:59'}`
            const bKey = `${b.date} ${b.time ?? '23:59'}`
            return aKey.localeCompare(bKey)
        })

        return sorted[sorted.length - 1] ?? null
    }, [nearbyPastInRange])

    const nearbyMode = useMemo<'past' | 'upcoming'>(() => {
        if (selectedDate < today && nearbyPastCount > 0) return 'past'
        return 'upcoming'
    }, [selectedDate, today, nearbyPastCount])

    const nearbyTask = useMemo(() => {
        return nearbyMode === 'past' ? nearbyPastTask : nextUpcoming
    }, [nearbyMode, nearbyPastTask, nextUpcoming])

    const nearbyCount = useMemo(() => {
        return nearbyMode === 'past' ? nearbyPastCount : nearbyUpcomingCount
    }, [nearbyMode, nearbyPastCount, nearbyUpcomingCount])

    const openAllTasksFocusNearby = useMemo(() => {
        return () => {
            if (nearbyMode === 'past') {
                openAllTasksFocusPast()
                return
            }

            openAllTasksFocusUpcoming()
        }
    }, [nearbyMode, openAllTasksFocusPast, openAllTasksFocusUpcoming])

    return {
        today,
        showAllTasks,
        selectedDate,
        visibleMonth,

        upcomingExpanded,
        pastExpanded,

        upcoming,
        past,
        marks,

        nearbyMode,
        nearbyTask,
        nearbyCount,
        openAllTasksFocusNearby,

        isFetching,

        setShowAllTasks: (nextVal: boolean) => setShowAllTasks(nextVal, today),
        openAllTasksFocusUpcoming,
        openAllTasksFocusPast,

        setSelectedDate,
        setVisibleMonth,

        setSectionExpanded,
        toggleCompleted,
        addTask,
        removeTask,
        tasksForSelectedDate,
    }
}
