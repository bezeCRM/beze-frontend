import { StyleSheet, Text, View, Animated } from 'react-native'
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
    const handlePressDay = useCallback((dateKey: string) => onSelect(dateKey), [onSelect])

    return (
        <View style={styles.wrap}>
            <PeriodBar
                value={selectedDate}
                title={monthTitle}
                onChange={onSelect}
                arrowsDisabled={isAnimating}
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
