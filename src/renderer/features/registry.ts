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
import { SchoolSpread } from './school/SchoolSpread'
import { schoolSpreads } from './school/pages'
import { BrainSpread } from './brain/BrainSpread'
import { MealsSpread, mealSpreads } from './meals/MealsSpread'
import { VictoriesSpread } from './victories/VictoriesSpread'
import { MemoriesSpread, memorySpreads } from './memories/MemoriesSpread'
import { NotesSpread, noteSpreads } from './notes/NotesSpread'
import { groupLayout } from './groups'

export interface Section {
  id: string
  /** How many double pages this section currently fills. */
  spreads: (journal: Journal, ui: Ui) => number
  Spread: ComponentType<{ spread: number }>
}

const one = () => 1

/**
 * To add a section: create its folder, add a line here, put it in a group in groups.ts, add an icon
 * with the same id in core/icons and a "nav.<id>" text in both language files. The cover is not listed: it is a single page.
 */
export const SECTIONS: Section[] = [
  { id: 'index', spreads: one, Spread: IndexSpread },
  { id: 'calendar', spreads: one, Spread: CalendarSpread },
  { id: 'mood', spreads: one, Spread: MoodSpread },
  { id: 'cleaning', spreads: cleaningSpreads, Spread: CleaningSpread },
  { id: 'cinema', spreads: cinemaSpreads, Spread: CinemaSpread },
  { id: 'library', spreads: librarySpreads, Spread: LibrarySpread },
  { id: 'music', spreads: musicSpreads, Spread: MusicSpread },
  { id: 'meals', spreads: mealSpreads, Spread: MealsSpread },
  { id: 'school', spreads: schoolSpreads, Spread: SchoolSpread },
  { id: 'brain', spreads: one, Spread: BrainSpread },
  { id: 'notes', spreads: noteSpreads, Spread: NotesSpread },
  { id: 'victories', spreads: one, Spread: VictoriesSpread },
  { id: 'memories', spreads: memorySpreads, Spread: MemoriesSpread },
  { id: 'settings', spreads: () => 2, Spread: SettingsSpread } // the second is for colors
]

/** Every section from the first page to the last. */
export const bookOrder = (settings: Settings) => ['cover', 'index', ...groupLayout(settings).flatMap((g) => g.sections), 'settings']

export const sectionName = (id: string, settings: Settings, t: TFunction) => settings.names[id] ?? t(`nav.${id}`)
