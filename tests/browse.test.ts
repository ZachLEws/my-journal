import { describe, expect, it, vi } from 'vitest'
import { search } from '../src/main/search'
import { applyFilter, chunk, NO_FILTER } from '../src/shared/filter'
import { upcoming } from '../src/shared/events'
import { tasksDue } from '../src/shared/recurrence'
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
    films[1].doneOn = '2027-03-02'
    expect(found({ doneYear: '2027' })).toEqual(['Alien'])
    expect(found({ doneYear: '2026' })).toEqual([])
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
    const pages = cleaningPages(tasks, [])
    expect(pages.flat().flatMap((b) => b.tasks)).toHaveLength(30)
    for (const page of pages) expect(page.reduce((n, b) => n + 1 + b.tasks.length, 0)).toBeLessThanOrEqual(ROWS)
    expect(cleaningPages(tasks, ['weekly'])).toEqual([[{ frequency: 'weekly', tasks: [] }]])
    // Several periods, always in the usual order.
    expect(cleaningPages([], ['monthly', 'weekly']).flat().map((b) => b.frequency)).toEqual(['weekly', 'monthly'])
  })

  it('puts every cleaning task except the daily ones on the calendar', () => {
    const base = { interval: 1, unit: 'day' as const, weekday: 1, dayOfMonth: 4, months: [], startDate: '2027-01-01' }
    const tasks: Task[] = [
      { ...base, id: 1, name: 'daily', frequency: 'daily' },
      { ...base, id: 2, name: 'every day', frequency: 'custom' },
      { ...base, id: 3, name: 'every 3 days', frequency: 'custom', interval: 3 },
      { ...base, id: 4, name: 'mondays', frequency: 'weekly' },
      { ...base, id: 5, name: 'the 4th', frequency: 'monthly' }
    ]
    // 2027-01-04 is a Monday, three days after the start.
    expect(tasksDue(tasks, '2027-01-04').map((t) => t.name)).toEqual(['every 3 days', 'mondays', 'the 4th'])
    expect(tasksDue(tasks, '2027-01-02')).toEqual([])
  })
})

describe('movies and series', () => {
  it('filters one from the other', () => {
    const both = [movie({ title: 'Alien' }), movie({ title: 'Dark', format: 'series' })]
    const titles = (format: '' | 'movie' | 'series') => applyFilter(both, { ...NO_FILTER, format }).map((i) => i.title)
    expect([titles(''), titles('movie'), titles('series')]).toEqual([['Alien', 'Dark'], ['Alien'], ['Dark']])
  })

  it('searches both on TMDB and leaves people out', async () => {
    const results = [
      { media_type: 'person', name: 'Someone' },
      { media_type: 'movie', title: 'Alien', release_date: '1979-05-25', genre_ids: [1] },
      { media_type: 'tv', name: 'Dark', first_air_date: '2017-12-01', genre_ids: [2] }
    ]
    vi.stubGlobal('fetch', async (url: string) => {
      const body = url.includes('search/multi') ? { results } : { genres: url.includes('genre/tv') ? [{ id: 2, name: 'Mystery' }] : [{ id: 1, name: 'Horror' }] }
      return new Response(JSON.stringify(body))
    })
    const found = await search('movie', 'a', 'en', 'key')
    vi.unstubAllGlobals()
    expect(found.map((r) => [r.title, r.format, r.date, r.genre])).toEqual([
      ['Alien', 'movie', '1979-05-25', 'Horror'],
      ['Dark', 'series', '2017-12-01', 'Mystery']
    ])
  })
})
