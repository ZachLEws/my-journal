import { describe, expect, it } from 'vitest'
import { addDays, addMonths, daysInMonth } from '../src/shared/dates'
import { editSeries, occurrences } from '../src/shared/events'
import { nextOccurrence, occursOn, taskState } from '../src/shared/recurrence'
import type { JournalEvent, Task } from '../src/shared/types'

const task = (patch: Partial<Task>): Task => ({
  id: 1, name: 'x', frequency: 'daily', interval: 1, unit: 'day', weekday: 1,
  dayOfMonth: 1, months: [], startDate: '2027-01-01', ...patch
})
const dates = (t: Task, from: string, count: number) => {
  const found: string[] = []
  for (let d = from; found.length < count; d = found.at(-1)!) found.push(nextOccurrence(t, d)!)
  return found
}

describe('dates', () => {
  it('knows month lengths and leap years', () => {
    expect([daysInMonth(2027, 2), daysInMonth(2028, 2), daysInMonth(2027, 4)]).toEqual([28, 29, 30])
  })
  it('crosses years and clamps the day', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15')
  })
})

describe('recurrence', () => {
  it('weekly and every two weeks', () => {
    // 2027-01-01 is a Friday.
    expect(dates(task({ frequency: 'weekly' }), '2026-12-31', 2)).toEqual(['2027-01-04', '2027-01-11'])
    expect(dates(task({ frequency: 'biweekly' }), '2026-12-31', 3)).toEqual(['2027-01-04', '2027-01-18', '2027-02-01'])
    expect(dates(task({ frequency: 'twoofthree' }), '2026-12-31', 5)).toEqual(['2027-01-04', '2027-01-11', '2027-01-25', '2027-02-01', '2027-02-15'])
  })
  it('monthly on the 31st falls on the last day of short months', () => {
    expect(dates(task({ frequency: 'monthly', dayOfMonth: 31 }), '2026-12-31', 3)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
  })
  it('quarterly, every two and every four months follow the starting month', () => {
    expect(dates(task({ frequency: 'quarterly', months: [2] }), '2027-01-01', 4)).toEqual(['2027-02-01', '2027-05-01', '2027-08-01', '2027-11-01'])
    expect(dates(task({ frequency: 'bimonthly', months: [1] }), '2027-01-01', 2)).toEqual(['2027-03-01', '2027-05-01'])
    expect(dates(task({ frequency: 'fourmonthly', months: [4] }), '2027-01-01', 3)).toEqual(['2027-04-01', '2027-08-01', '2027-12-01'])
  })
  it('twice a year uses the two chosen months', () => {
    const t = task({ frequency: 'semiannual', months: [4, 10], dayOfMonth: 15 })
    expect(dates(t, '2027-01-01', 3)).toEqual(['2027-04-15', '2027-10-15', '2028-04-15'])
  })
  it('yearly on 29 February falls on the 28th outside leap years', () => {
    const t = task({ frequency: 'yearly', months: [2], dayOfMonth: 29 })
    expect(dates(t, '2027-01-01', 2)).toEqual(['2027-02-28', '2028-02-29'])
  })
  it('custom intervals', () => {
    expect(dates(task({ frequency: 'custom', interval: 3 }), '2027-01-01', 2)).toEqual(['2027-01-04', '2027-01-07'])
    expect(dates(task({ frequency: 'custom', unit: 'month', interval: 5, dayOfMonth: 1 }), '2027-01-01', 2)).toEqual(['2027-06-01', '2027-11-01'])
  })
  it('never occurs before its start date', () => {
    expect(occursOn(task({}), '2026-12-31')).toBe(false)
  })
  it('reports due, done and overdue', () => {
    const t = task({ frequency: 'weekly' })
    expect(taskState(t, new Set(), '2027-01-01').state).toBe('upcoming')
    expect(taskState(t, new Set(), '2027-01-04').state).toBe('due')
    expect(taskState(t, new Set(), '2027-01-06').state).toBe('overdue')
    expect(taskState(t, new Set(['2027-01-04']), '2027-01-06').state).toBe('done')
  })
})

describe('editing a series from one of its dates', () => {
  const event = (patch: Partial<JournalEvent>): JournalEvent => ({
    id: 1, title: 'x', date: '2027-01-04', time: '', categoryId: null, notes: '',
    repeat: 'weekly', repeatInterval: 2, repeatUnit: 'week', repeatUntil: '', ...patch
  })
  const start = (patch: Partial<JournalEvent>, date: string) => editSeries(event({}), event(patch), date).date

  it('keeps that date when the rhythm changes', () => {
    expect(start({ repeat: 'biweekly' }, '2027-01-11')).toBe('2027-01-11')
    expect(start({ repeat: 'custom', repeatUnit: 'day', repeatInterval: 3 }, '2027-01-18')).toBe('2027-01-06')
  })

  it('leaves the start alone when the date is already one of them', () => {
    expect(start({ repeat: 'biweekly' }, '2027-01-18')).toBe('2027-01-04')
    expect(editSeries(event({ repeat: 'monthly', date: '2027-01-31' }), event({ repeat: 'monthly', date: '2027-01-31' }), '2027-02-28').date).toBe('2027-01-31')
  })

  it('makes a series longer without moving its deleted dates', () => {
    const daily = (date: string) => event({ date, repeat: 'custom', repeatUnit: 'day', repeatInterval: 1, repeatUntil: '2027-02-20' })
    const { date, days } = editSeries(daily('2027-02-17'), daily('2027-02-15'), '2027-02-17')
    expect({ date, days }).toEqual({ date: '2027-02-15', days: 0 })
    const shown = occurrences([daily(date)], [{ eventId: 1, date: '2027-02-18' }], '2027-02-01', '2027-02-28')
    expect(shown.map((o) => o.date.slice(8))).toEqual(['15', '16', '17', '19', '20'])
  })

  it('moves deleted dates with a series moved to another weekday', () => {
    expect(editSeries(event({}), event({ date: '2027-01-05' }), '2027-01-11')).toEqual({ date: '2027-01-05', days: 1 })
  })
})
