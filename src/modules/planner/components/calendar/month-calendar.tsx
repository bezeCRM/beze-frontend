import { Pressable, StyleSheet, Text, View, Animated } from 'react-native'
import { createThemedStyles } from '@/shared/theme/create-themed-styles'
import { formatMonthTitle, monthStartKey } from '../../utils/planner-date'
import DayCell from './day-cell'
import PeriodBar from '@/shared/components/period-bar/period-bar'
import { useMonthGridTransition } from '../../hooks/useMonthGridTransition'
import { useMemo, useCallback } from 'react'
import { useMonthGridCache } from '../../hooks/useMonthGridCache'

type Props = {
    monthStart: string
    selectedDate: string
    today: string
    upcomingDates: Set<string>
    pastDates: Set<string>
    onSelect: (dateKey: string) => void
    onPrevMonth: () => void
    onNextMonth: () => void
}

const ROWS = 6
const CELL_H = 48
const GRID_H = ROWS * CELL_H

const chunk7 = <T,>(arr: T[]) => {
    const out: T[][] = []
    for (let i = 0; i < arr.length; i += 7) out.push(arr.slice(i, i + 7))
    return out
}

export default function MonthCalendar({
    monthStart,
    selectedDate,
    today,
    upcomingDates,
    pastDates,
    onSelect,
    onPrevMonth,
    onNextMonth,
}: Props) {
    const styles = useStyles()
    const monthKey = monthStartKey(monthStart)
    const { get } = useMonthGridCache(monthKey)
    const {
        renderedMonth,
        transitionMonth,
        titleMonth,
        isAnimating,
        currentAnimStyle,
        nextAnimStyle,
        setNextDirection,
    } = useMonthGridTransition(monthKey, GRID_H)
    const cells = useMemo(() => get(renderedMonth), [get, renderedMonth])
    const nextCells = useMemo(
        () => (transitionMonth ? get(transitionMonth) : null),
        [get, transitionMonth],
    )
    const weeks = useMemo(() => chunk7(cells), [cells])
    const nextWeeks = useMemo(() => (nextCells ? chunk7(nextCells) : null), [nextCells])
    const monthTitle = formatMonthTitle(titleMonth)
    const todayActive = selectedDate === today && monthKey === monthStartKey(today)
    const handlePressDay = useCallback((dateKey: string) => onSelect(dateKey), [onSelect])

    return (
        <View style={styles.wrap}>
            <View style={styles.navigationRow}>
                <View style={styles.periodBarWrap}>
                    <PeriodBar
                        value={selectedDate}
                        title={monthTitle}
                        onChange={onSelect}
                        arrowsDisabled={isAnimating}
                        compact
                        onPrev={() => {
                            if (isAnimating) return
                            setNextDirection('prev')
                            onPrevMonth()
                        }}
                        onNext={() => {
                            if (isAnimating) return
                            setNextDirection('next')
                            onNextMonth()
                        }}
                    />
                </View>
                <Pressable
                    style={[styles.todayButton, todayActive && styles.todayButtonActive]}
                    onPress={() => {
                        if (isAnimating || todayActive) return
                        onSelect(today)
                    }}
                    disabled={isAnimating}
                    accessibilityRole="button"
                    accessibilityLabel="Перейти к сегодняшнему дню"
                    accessibilityState={{ selected: todayActive, disabled: isAnimating }}
                >
                    <Text
                        style={[styles.todayText, todayActive && styles.todayTextActive]}
                    >
                        Сегодня
                    </Text>
                </Pressable>
            </View>
            <View style={styles.weekdays}>
                {['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((w, idx) => (
                    <Text
                        key={w}
                        style={[styles.weekday, idx >= 5 && styles.weekdayWeekend]}
                    >
                        {w}
                    </Text>
                ))}
            </View>
            <View style={styles.gridHost}>
                <Animated.View style={[styles.grid, currentAnimStyle]}>
                    {weeks.map((week, wIdx) => (
                        <View key={`w:${renderedMonth}:${wIdx}`} style={styles.weekRow}>
                            {week.map(c => (
                                <DayCell
                                    key={`${renderedMonth}:${c.dateKey}`}
                                    cell={c}
                                    selectedDate={selectedDate}
                                    today={today}
                                    hasUpcoming={upcomingDates.has(c.dateKey)}
                                    hasPast={pastDates.has(c.dateKey)}
                                    isWeekend={c.isWeekend}
                                    onPress={handlePressDay}
                                />
                            ))}
                        </View>
                    ))}
                </Animated.View>
                {!!nextWeeks && transitionMonth && (
                    <Animated.View style={[styles.gridOverlay, nextAnimStyle]}>
                        {nextWeeks.map((week, wIdx) => (
                            <View
                                key={`w:${transitionMonth}:${wIdx}`}
                                style={styles.weekRow}
                            >
                                {week.map(c => (
                                    <DayCell
                                        key={`${transitionMonth}:${c.dateKey}`}
                                        cell={c}
                                        selectedDate={selectedDate}
                                        today={today}
                                        hasUpcoming={upcomingDates.has(c.dateKey)}
                                        hasPast={pastDates.has(c.dateKey)}
                                        isWeekend={c.isWeekend}
                                        onPress={handlePressDay}
                                    />
                                ))}
                            </View>
                        ))}
                    </Animated.View>
                )}
            </View>
        </View>
    )
}

const useStyles = createThemedStyles(theme =>
    StyleSheet.create({
        wrap: {},
        navigationRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
        },
        periodBarWrap: {
            flex: 1,
            minWidth: 0,
        },
        todayButton: {
            height: 40,
            paddingHorizontal: 12,
            borderRadius: 15,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
        },
        todayButtonActive: {
            borderColor: theme.colors.brand,
        },
        todayText: {
            fontFamily: 'Epilogue-Regular',
            fontSize: 14,
            color: theme.colors.textMuted,
        },
        todayTextActive: {
            color: theme.colors.brand,
        },
        weekdays: { flexDirection: 'row', marginTop: 22, paddingBottom: 18 },
        weekday: {
            width: '14.2857143%',
            textAlign: 'center',
            fontFamily: 'Epilogue-Regular',
            fontSize: 14,
            color: theme.colors.text,
        },
        weekdayWeekend: { color: theme.colors.textMuted },
        gridHost: { position: 'relative', overflow: 'hidden', height: GRID_H },
        grid: { width: '100%' },
        weekRow: { flexDirection: 'row', height: CELL_H, transform: [{ translateY: 5 }] },
        gridOverlay: { position: 'absolute', left: 0, right: 0, top: 0, width: '100%' },
    }),
)
