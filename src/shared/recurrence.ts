import type { Frequency, Task } from './types'
import { addDays, daysBetween, daysInMonth, parts, weekday } from './dates'

export const FREQUENCIES: Frequency[] = [
  'daily', 'weekly', 'biweekly', 'twoofthree', 'monthly', 'bimonthly',
  'quarterly', 'fourmonthly', 'semiannual', 'yearly', 'custom'
]

const MONTH_STEP: Partial<Record<Frequency, number>> = { monthly: 1, bimonthly: 2, quarterly: 3, fourmonthly: 4 }

export function occursOn(task: Task, date: string): boolean {
  if (date < task.startDate) return false
  const [year, month, day] = parts(date)
  // A task set for the 31st falls on the last day of shorter months.
  const onDay = day === Math.min(task.dayOfMonth, daysInMonth(year, month))
  const firstWeekday = addDays(task.startDate, (task.weekday - weekday(task.startDate) + 7) % 7)
  const everyNWeeks = (n: number) =>
    weekday(date) === task.weekday && date >= firstWeekday && daysBetween(firstWeekday, date) % (7 * n) === 0

  switch (task.frequency) {
    case 'daily':
      return true
    case 'weekly':
      return everyNWeeks(1)
    case 'biweekly':
      return everyNWeeks(2)
    case 'twoofthree': // two weeks in a row, then one off
      return everyNWeeks(1) && daysBetween(firstWeekday, date) % 21 < 14
    case 'semiannual':
    case 'yearly':
      return onDay && task.months.includes(month)
    case 'custom': {
      const n = Math.max(1, task.interval)
      if (task.unit === 'day') return daysBetween(task.startDate, date) % n === 0
      if (task.unit === 'week') return everyNWeeks(n)
      const [startYear, startMonth] = parts(task.startDate)
      return onDay && ((year - startYear) * 12 + month - startMonth) % n === 0
    }
    default: {
      const step = MONTH_STEP[task.frequency]!
      const first = task.months[0] ?? 1
      return onDay && (month - first + 12) % step === 0
    }
  }
}

/** Tasks done every day are left off the calendar, where they would fill every date. */
export const isDaily = (task: Task) =>
  task.frequency === 'daily' || (task.frequency === 'custom' && task.unit === 'day' && task.interval <= 1)

/** The cleaning tasks the calendar shows on a date. */
export const tasksDue = (tasks: Task[], date: string) => tasks.filter((t) => !isDaily(t) && occursOn(t, date))

const LIMIT = 3700 // about ten years

export function lastOccurrence(task: Task, onOrBefore: string): string | null {
  for (let i = 0, d = onOrBefore; i < LIMIT && d >= task.startDate; i++, d = addDays(d, -1)) {
    if (occursOn(task, d)) return d
  }
  return null
}

export function nextOccurrence(task: Task, after: string): string | null {
  let d = addDays(after < task.startDate ? addDays(task.startDate, -1) : after, 1)
  for (let i = 0; i < LIMIT; i++, d = addDays(d, 1)) {
    if (occursOn(task, d)) return d
  }
  return null
}

export type TaskState = 'due' | 'overdue' | 'done' | 'upcoming'

export function taskState(task: Task, completions: Set<string>, now: string) {
  const last = lastOccurrence(task, now)
  const next = nextOccurrence(task, now)
  let state: TaskState = 'upcoming'
  if (last) state = completions.has(last) ? 'done' : last === now ? 'due' : 'overdue'
  return { state, last, next }
}
