export type ItemType = 'movie' | 'book' | 'song'
export type Status = 'want' | 'progress' | 'done'
export type Language = 'en' | 'fr'

export interface Item {
  id: number
  type: ItemType
  title: string
  creator: string
  cover: string // file name in the covers folder, an https URL before saving, or ''
  genre: string
  date: string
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
export interface Mark { date: string; legendId: number }

export interface Category { id: number; name: string; color: string }
export interface JournalEvent {
  id: number
  title: string
  date: string
  time: string
  categoryId: number | null
  notes: string
}

export type Frequency =
  | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'bimonthly'
  | 'quarterly' | 'fourmonthly' | 'semiannual' | 'yearly' | 'custom'
export type Unit = 'day' | 'week' | 'month'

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

export interface BookPosition { id: number; x: number; y: number; angle: number }
export interface ShelfLayout { shelf: number; signature: string; positions: BookPosition[] }

export interface Settings { language: Language; tmdbKey: string }

/** An id of 0 means "create". */
export interface JournalApi {
  getSettings(): Settings
  setSettings(patch: Partial<Settings>): void

  listItems(type: ItemType): Item[]
  saveItem(item: Item): Promise<number>
  deleteItem(id: number): void
  pickCover(): Promise<string>
  searchOnline(type: ItemType, query: string): Promise<SearchResult[]>
  searchDetails(type: ItemType, result: SearchResult): Promise<SearchResult>

  listShelfLayouts(): ShelfLayout[]
  saveShelfLayout(layout: ShelfLayout): void

  listBoards(): Board[]
  saveBoard(board: Board): number
  deleteBoard(id: number): void
  listLegend(boardId: number): LegendEntry[]
  saveLegendEntry(entry: LegendEntry): number
  deleteLegendEntry(id: number): void
  listMarks(boardId: number, year: number): Mark[]
  setMark(boardId: number, date: string, legendId: number | null): void

  listCategories(): Category[]
  saveCategory(category: Category): number
  deleteCategory(id: number): void
  listEvents(): JournalEvent[]
  saveEvent(event: JournalEvent): number
  deleteEvent(id: number): void

  listTasks(): Task[]
  saveTask(task: Task): number
  deleteTask(id: number): void
  listCompletions(): { taskId: number; date: string }[]
  setCompletion(taskId: number, date: string, done: boolean): void

  exportBackup(): Promise<boolean>
  importBackup(): Promise<boolean>
}

/** The bridge turns every method into an asynchronous call. */
export type Client = {
  [K in keyof JournalApi]: (...args: Parameters<JournalApi[K]>) => Promise<Awaited<ReturnType<JournalApi[K]>>>
}

export const API_METHODS = [
  'getSettings', 'setSettings',
  'listItems', 'saveItem', 'deleteItem', 'pickCover', 'searchOnline', 'searchDetails',
  'listShelfLayouts', 'saveShelfLayout',
  'listBoards', 'saveBoard', 'deleteBoard', 'listLegend', 'saveLegendEntry', 'deleteLegendEntry', 'listMarks', 'setMark',
  'listCategories', 'saveCategory', 'deleteCategory', 'listEvents', 'saveEvent', 'deleteEvent',
  'listTasks', 'saveTask', 'deleteTask', 'listCompletions', 'setCompletion',
  'exportBackup', 'importBackup'
] as const satisfies readonly (keyof JournalApi)[]
