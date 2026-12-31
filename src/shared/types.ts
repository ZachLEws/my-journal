export type ItemType = 'movie' | 'book' | 'song'
export type Status = 'want' | 'progress' | 'done'
export type Language = 'en' | 'fr'

export interface Item {
  id: number
  type: ItemType
  title: string
  creator: string
  cover: string // movies and songs: file name in the covers folder, an https URL before saving, or ''
  color: string // books
  genre: string
  date: string // release: 'YYYY-MM-DD', or a year for books
  plannedOn: string
  startedOn: string
  doneOn: string
  description: string
  comments: string
  rating: number
  status: Status
}

export interface SearchResult {
  title: string
  creator: string
  cover: string
  genre: string
  date: string
  description: string
  ref?: string // used to fetch more details once picked
}

export interface Board { id: number; name: string; isCalendar: boolean }
export interface LegendEntry { id: number; boardId: number; color: string; label: string }
export interface Mark { boardId: number; date: string; legendId: number }

/** A subcategory has a parent and takes its color. */
export interface Category { id: number; name: string; color: string; parentId: number | null }

export type Repeat = '' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly' | 'custom'
export type Unit = 'day' | 'week' | 'month'
export interface JournalEvent {
  id: number
  title: string
  date: string // first occurrence
  time: string
  categoryId: number | null
  notes: string
  repeat: Repeat
  repeatInterval: number
  repeatUnit: Unit
  repeatUntil: string
}
export interface EventException { eventId: number; date: string }

export type Frequency =
  | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'bimonthly'
  | 'quarterly' | 'fourmonthly' | 'semiannual' | 'yearly' | 'custom'

export interface Task {
  id: number
  name: string
  frequency: Frequency
  interval: number // custom only
  unit: Unit // custom only
  weekday: number // 0 = Sunday
  dayOfMonth: number
  months: number[] // 1-12
  startDate: string
}

/** Something stuck on the cover page. Positions are in page pixels. */
export interface Decoration {
  kind: 'text' | 'image' | 'sticker'
  content: string // the text, the image file name or the sticker name
  x: number
  y: number
  w: number
  h: number
  rotation: number // degrees
  color: string
  font: 'hand' | 'serif'
  size: number
}

export interface BookPosition { id: number; x: number; y: number; angle: number }

export interface Settings {
  language: Language
  tmdbKey: string
  bookmarkSide: 'left' | 'right'
  order: string[] // section ids, in book order
  names: Record<string, string> // renamed bookmarks
  views: Record<string, 'pages' | 'slider'>
  cleaningPeriods: Frequency[] // none means every period
  coverColor: string
  theme: Theme
  furniture: Furniture
  tabColors: Record<string, string> // bookmarks with their own color
  periodColors: Partial<Record<Frequency, string>> // cleaning tasks on the calendar
}

export interface Theme { paper: string; accent: string; binding: string; ink: string }
export interface Furniture { bookcase: string; film: string }

export interface Journal {
  settings: Settings
  items: Item[]
  boards: Board[]
  legend: LegendEntry[]
  marks: Mark[]
  categories: Category[]
  events: JournalEvent[]
  exceptions: EventException[]
  tasks: Task[]
  completions: { taskId: number; date: string }[]
  decorations: Decoration[] // back to front
}

/** An id of 0 means "create". */
export interface JournalApi {
  load(): Journal
  setSettings(patch: Partial<Settings>): void

  saveItem(item: Item): Promise<number>
  deleteItem(id: number): void
  pickCover(): Promise<string>
  searchOnline(type: ItemType, query: string): Promise<SearchResult[]>
  searchDetails(type: ItemType, result: SearchResult): Promise<SearchResult>

  saveBoard(board: Board): number
  deleteBoard(id: number): void
  saveLegendEntry(entry: LegendEntry): number
  deleteLegendEntry(id: number): void
  setMark(boardId: number, date: string, legendId: number | null): void

  saveCategory(category: Category): number
  deleteCategory(id: number): void
  saveEvent(event: JournalEvent): number
  /** Changes a whole series, moving its deleted dates by the same number of days. */
  moveSeries(event: JournalEvent, days: number): void
  /** Changes one date of a series: that date leaves the series and becomes its own event. */
  detachOccurrence(seriesId: number, date: string, event: JournalEvent): number
  skipOccurrence(seriesId: number, date: string): void
  deleteEvent(id: number): void

  saveTask(task: Task): number
  deleteTask(id: number): void
  setCompletion(taskId: number, date: string, done: boolean): void

  saveDecorations(decorations: Decoration[]): void

  exportBackup(): Promise<boolean>
  importBackup(): Promise<boolean>
}

/** The bridge turns every method into an asynchronous call. */
export type Client = {
  [K in keyof JournalApi]: (...args: Parameters<JournalApi[K]>) => Promise<Awaited<ReturnType<JournalApi[K]>>>
}

export const API_METHODS = [
  'load', 'setSettings',
  'saveItem', 'deleteItem', 'pickCover', 'searchOnline', 'searchDetails',
  'saveBoard', 'deleteBoard', 'saveLegendEntry', 'deleteLegendEntry', 'setMark',
  'saveCategory', 'deleteCategory', 'saveEvent', 'moveSeries', 'detachOccurrence', 'skipOccurrence', 'deleteEvent',
  'saveTask', 'deleteTask', 'setCompletion', 'saveDecorations',
  'exportBackup', 'importBackup'
] as const satisfies readonly (keyof JournalApi)[]
