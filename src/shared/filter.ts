import type { Format, Item, Status } from './types'

export interface Filter {
  query: string
  status: Status | ''
  format: Format | '' // cinema only
  genre: string
  stars: number // minimum
  year: string // of release
  doneYear: string // when it was watched, read or listened to
  sort: 'added' | 'title' | 'rating' | 'year'
}

export const NO_FILTER: Filter = { query: '', status: '', format: '', genre: '', stars: 0, year: '', doneYear: '', sort: 'added' }

/** "Éléphant" and "elephant" are the same when searching. */
export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export const yearOf = (item: Item) => item.date.slice(0, 4)
export const doneYearOf = (item: Item) => item.doneOn.slice(0, 4)
export const genresOf = (item: Item) => item.genre.split(',').map((g) => g.trim()).filter(Boolean)

export function applyFilter(items: Item[], f: Filter): Item[] {
  const words = plain(f.query).split(/\s+/).filter(Boolean)
  const found = items.filter((item) => {
    const text = plain(
      [item.title, item.creator, item.genre, item.description, item.comments, yearOf(item)].join(' ')
    )
    return (
      words.every((w) => text.includes(w)) &&
      (!f.status || item.status === f.status) &&
      (!f.format || item.format === f.format) &&
      (!f.genre || genresOf(item).includes(f.genre)) &&
      item.rating >= f.stars &&
      (!f.year || yearOf(item) === f.year) &&
      (!f.doneYear || doneYearOf(item) === f.doneYear)
    )
  })
  if (f.sort === 'title') found.sort((a, b) => a.title.localeCompare(b.title))
  if (f.sort === 'rating') found.sort((a, b) => b.rating - a.rating)
  if (f.sort === 'year') found.sort((a, b) => yearOf(b).localeCompare(yearOf(a)))
  return found
}

export function chunk<T>(list: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))
}
