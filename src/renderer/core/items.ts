import type { Item, ItemType, Journal } from '../../shared/types'
import { applyFilter, NO_FILTER } from '../../shared/filter'
import type { Ui } from './store'

export const BOOK_COLORS = ['#a8476a', '#d9788f', '#7a3b52', '#c98a6b', '#8d9c7a', '#6f8199', '#8b6a96', '#d3a24f']
export const bookColor = (item: Pick<Item, 'id' | 'color'>) => item.color || BOOK_COLORS[item.id % BOOK_COLORS.length]

export const emptyItem = (type: ItemType): Item => ({
  id: 0, type, format: 'movie', title: '', creator: '', cover: '', color: type === 'book' ? BOOK_COLORS[Math.floor(Math.random() * BOOK_COLORS.length)] : '', genre: '', date: '',
  plannedOn: '', startedOn: '', doneOn: '', description: '', comments: '', rating: 0, status: 'want'
})

/** Which date goes with each status: "will watch on", "started on", "watched on". */
export const STATUS_DATE = { want: 'plannedOn', progress: 'startedOn', done: 'doneOn' } as const

export const coverUrl = (cover: string) => (!cover ? '' : cover.startsWith('https:') ? cover : `${window.coverBase ?? 'cover://local/'}${cover}`)

export const itemsOf = (type: ItemType, journal: Journal) => journal.items.filter((i) => i.type === type)
export const visibleItems = (type: ItemType, journal: Journal, ui: Ui) =>
  applyFilter(itemsOf(type, journal), ui.filters[type] ?? NO_FILTER)
