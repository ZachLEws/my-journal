import { createContext, useContext } from 'react'
import type { Client, ItemType, Journal, Settings } from '../../shared/types'
import type { Filter } from '../../shared/filter'
import { NO_MEAL_FILTER, type MealFilter } from '../features/meals/filter'
import type { WindowAction } from '../../shared/canvas'
import { parts, today } from '../../shared/dates'

declare global {
  interface Window {
    journal: Client
    coverBase?: string // set by the Rust version
    phone?: boolean // set by the Rust version on Android
    __journalBack?: () => boolean // the Android back button; false when there is nothing to close
    shell: { send: (action: WindowAction, a?: number, b?: number) => void }
  }
}

export const api = window.journal

export type CalendarView = 'year' | 'month' | 'week' | 'day'

/** What you are looking at. Kept here so that turning pages does not reset it. */
export interface Ui {
  filters: Partial<Record<ItemType, Filter>>
  calendar: { view: CalendarView; cursor: string }
  mood: { view: 'year' | 'month'; year: number; month: number; board: number | null }
  meals: MealFilter
}

export const initialUi = (): Ui => {
  const [year, month] = parts(today())
  return { filters: {}, calendar: { view: 'month', cursor: today() }, mood: { view: 'year', year, month, board: null }, meals: NO_MEAL_FILTER }
}

export interface Store {
  journal: Journal
  ui: Ui
  setUi: (change: (ui: Ui) => Ui) => void
  /** Waits for a change to be saved, then loads the journal again. */
  act: <T>(change: Promise<T>) => Promise<T>
  set: (patch: Partial<Settings>) => Promise<void>
  /** Turns the pages to a section. */
  go: (section: string, spread?: number) => void
}

export const StoreContext = createContext<Store>(null!)
export const useStore = () => useContext(StoreContext)
