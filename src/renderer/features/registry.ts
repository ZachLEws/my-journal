import type { ComponentType } from 'react'
import { CinemaPage } from './cinema/CinemaPage'
import { LibraryPage } from './library/LibraryPage'
import { MusicPage } from './music/MusicPage'
import { CleaningPage } from './cleaning/CleaningPage'
import { CalendarPage } from './calendar/CalendarPage'
import { MoodPage } from './mood/MoodPage'
import { SettingsPage } from './settings/SettingsPage'

/** To add a page: create its folder, add a line here and a "nav.<id>" text in both language files. */
export const PAGES: { id: string; icon: string; component: ComponentType }[] = [
  { id: 'calendar', icon: '📅', component: CalendarPage },
  { id: 'mood', icon: '🎨', component: MoodPage },
  { id: 'cleaning', icon: '🧹', component: CleaningPage },
  { id: 'cinema', icon: '🎬', component: CinemaPage },
  { id: 'library', icon: '📚', component: LibraryPage },
  { id: 'music', icon: '🎵', component: MusicPage },
  { id: 'settings', icon: '⚙️', component: SettingsPage }
]
