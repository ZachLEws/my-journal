import type { EventException, JournalEvent, Task } from './types'
import { addDays, daysBetween, parts, weekday } from './dates'
import { occursOn } from './recurrence'

export interface Occurrence { event: JournalEvent; date: string }

/** A repeating event follows the same date rules as a cleaning task. */
function asTask(event: JournalEvent): Task {
  const [, month, day] = parts(event.date)
  return {
    id: event.id, name: event.title, frequency: event.repeat || 'daily',
    interval: event.repeatInterval, unit: event.repeatUnit, weekday: weekday(event.date),
    dayOfMonth: day, months: event.repeat === 'yearly' ? [month] : [], startDate: event.date
  }
}

const happens = (event: JournalEvent, date: string, skipped: Set<string>) => {
  if (!event.repeat) return date === event.date
  if (event.repeatUntil && date > event.repeatUntil) return false
  return !skipped.has(`${event.id}:${date}`) && occursOn(asTask(event), date)
}

/**
 * What to store after editing a series from its date `clicked`; `edited` holds the form, whose date is the
 * start of the series. `days` is how far the skipped dates move: not at all while the old start is still one
 * of the dates, as when a series is only made longer.
 */
export function editSeries(series: JournalEvent, edited: JournalEvent, clicked: string) {
  if (edited.date === series.date) return { date: startKeeping(edited, series.date, clicked), days: 0 }
  const stays = occursOn(asTask(edited), series.date)
  return { date: edited.date, days: stays ? 0 : daysBetween(series.date, edited.date) }
}

/**
 * Where a series must start so that `date` stays one of its dates after an edit. `start` is kept when it
 * already gives that date; otherwise it is the first later day that does, so earlier dates are not lost.
 */
function startKeeping(event: JournalEvent, start: string, date: string) {
  const gives = (from: string) => {
    const task = asTask({ ...event, date: from })
    return occursOn(task, from) && occursOn(task, date)
  }
  if (occursOn(asTask({ ...event, date: start }), date)) return start
  let from = start
  while (from < date && !gives(from)) from = addDays(from, 1)
  return from
}

const skippedSet = (exceptions: EventException[]) => new Set(exceptions.map((e) => `${e.eventId}:${e.date}`))

const byTime = (a: Occurrence, b: Occurrence) =>
  a.date.localeCompare(b.date) || a.event.time.localeCompare(b.event.time) || a.event.id - b.event.id

/** Every occurrence between two dates, both included. */
export function occurrences(events: JournalEvent[], exceptions: EventException[], from: string, to: string) {
  const skipped = skippedSet(exceptions)
  const found: Occurrence[] = []
  for (let date = from; date <= to; date = addDays(date, 1)) {
    for (const event of events) if (happens(event, date, skipped)) found.push({ event, date })
  }
  return found.sort(byTime)
}

/** The next date of each event: a series appears once. */
export function upcoming(events: JournalEvent[], exceptions: EventException[], now: string) {
  const skipped = skippedSet(exceptions)
  const found: Occurrence[] = []
  for (const event of events) {
    if (!event.repeat) {
      if (event.date >= now) found.push({ event, date: event.date })
      continue
    }
    for (let i = 0, date = now > event.date ? now : event.date; i < 3700; i++, date = addDays(date, 1)) {
      if (event.repeatUntil && date > event.repeatUntil) break
      if (happens(event, date, skipped)) {
        found.push({ event, date })
        break
      }
    }
  }
  return found.sort(byTime)
}
