import { describe, expect, it } from 'vitest'
import { applyFilter, chunk, NO_FILTER } from '../src/shared/filter'
import { upcoming } from '../src/shared/events'
import { cleaningPages, ROWS } from '../src/renderer/features/cleaning/pages'
import { emptyItem } from '../src/renderer/core/items'
import type { Item, JournalEvent, Task } from '../src/shared/types'

const movie = (patch: Partial<Item>): Item => ({ ...emptyItem('movie'), ...patch })
const films = [
  movie({ title: 'Amélie', description: 'Une serveuse à Montmartre', date: '2001-04-25', genre: 'Comédie, Romance', rating: 5 }),
  movie({ title: 'Alien', creator: 'Ridley Scott', date: '1979-05-25', genre: 'Horreur', rating: 4, status: 'done' })
]
const found = (patch: object) => applyFilter(films, { ...NO_FILTER, ...patch }).map((i) => i.title)

describe('search and filters', () => {
  it('searches title, description, creator, genre and year, ignoring accents', () => {
    expect(found({ query: 'amelie' })).toEqual(['Amélie'])
    expect(found({ query: 'montmartre 2001' })).toEqual(['Amélie'])
    expect(found({ query: 'SCOTT' })).toEqual(['Alien'])
    expect(found({ query: 'comedie' })).toEqual(['Amélie'])
  })
  it('filters and sorts', () => {
    expect(found({ genre: 'Romance' })).toEqual(['Amélie'])
    expect(found({ stars: 5 })).toEqual(['Amélie'])
    expect(found({ year: '1979', status: 'done' })).toEqual(['Alien'])
    expect(found({ sort: 'title' })).toEqual(['Alien', 'Amélie'])
  })
  it('cuts 200 movies into pages', () => {
    expect(chunk(Array(200).fill(0), 9)).toHaveLength(23)
  })
})

describe('pages', () => {
  it('lists each repeating event once, at its next date', () => {
    const base = { time: '', categoryId: null, notes: '', repeatInterval: 1, repeatUnit: 'week' as const, repeatUntil: '' }
    const events: JournalEvent[] = [
      { ...base, id: 1, title: 'weekly', date: '2027-01-04', repeat: 'weekly' },
      { ...base, id: 2, title: 'over', date: '2027-01-01', repeat: 'daily', repeatUntil: '2027-01-02' },
      { ...base, id: 3, title: 'past', date: '2026-01-01', repeat: '' }
    ]
    expect(upcoming(events, [{ eventId: 1, date: '2027-01-11' }], '2027-01-05').map((o) => `${o.date} ${o.event.title}`)).toEqual(['2027-01-18 weekly'])
  })

  it('spreads cleaning tasks over pages without losing any', () => {
    const tasks = Array.from({ length: 30 }, (_, id) => ({ id, frequency: 'daily' }) as Task)
    const pages = cleaningPages(tasks, 'all')
    expect(pages.flat().flatMap((b) => b.tasks)).toHaveLength(30)
    for (const page of pages) expect(page.reduce((n, b) => n + 1 + b.tasks.length, 0)).toBeLessThanOrEqual(ROWS)
    expect(cleaningPages(tasks, 'weekly')).toEqual([[{ frequency: 'weekly', tasks: [] }]])
  })
})
