import type { ComponentType } from 'react'
import type { TFunction } from 'i18next'
import type { Journal, Settings } from '../../shared/types'
import type { Ui } from '../core/store'
import { IndexSpread } from './index/IndexSpread'
import { CalendarSpread } from './calendar/CalendarSpread'
import { MoodSpread } from './mood/MoodSpread'
import { CleaningSpread, cleaningSpreads } from './cleaning/CleaningSpread'
import { CinemaSpread, cinemaSpreads } from './cinema/CinemaSpread'
import { LibrarySpread, librarySpreads } from './library/LibrarySpread'
import { MusicSpread, musicSpreads } from './music/MusicSpread'
import { SettingsSpread } from './settings/SettingsSpread'

export interface Section {
  id: string
  /** How many double pages this section currently fills. */
  spreads: (journal: Journal, ui: Ui) => number
  Spread: ComponentType<{ spread: number }>
}

const one = () => 1

/**
 * To add a section: create its folder, add a line here, an icon with the same id in core/icons
 * and a "nav.<id>" text in both language files. The cover is not listed: it is a single page.
 */
export const SECTIONS: Section[] = [
  { id: 'index', spreads: one, Spread: IndexSpread },
  { id: 'calendar', spreads: one, Spread: CalendarSpread },
  { id: 'mood', spreads: one, Spread: MoodSpread },
  { id: 'cleaning', spreads: cleaningSpreads, Spread: CleaningSpread },
  { id: 'cinema', spreads: cinemaSpreads, Spread: CinemaSpread },
  { id: 'library', spreads: librarySpreads, Spread: LibrarySpread },
  { id: 'music', spreads: musicSpreads, Spread: MusicSpread },
  { id: 'settings', spreads: () => 2, Spread: SettingsSpread } // the second is for colors
]

const FIXED = ['index', 'settings']

/** The order chosen by dragging bookmarks; sections added by an update go at the end. */
export function sectionOrder(settings: Settings) {
  const movable = SECTIONS.map((s) => s.id).filter((id) => !FIXED.includes(id))
  const chosen = settings.order.filter((id) => movable.includes(id))
  return [...chosen, ...movable.filter((id) => !chosen.includes(id))]
}

/** Every section from the first page to the last. */
export const bookOrder = (settings: Settings) => ['cover', 'index', ...sectionOrder(settings), 'settings']

export const sectionName = (id: string, settings: Settings, t: TFunction) => settings.names[id] ?? t(`nav.${id}`)
