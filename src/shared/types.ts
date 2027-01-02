export type ItemType = 'movie' | 'book' | 'song'
export type Status = 'want' | 'progress' | 'done'
export type Language = 'en' | 'fr'
export type Format = 'movie' | 'series'

export interface Item {
  id: number
  type: ItemType
  format: Format // cinema only; books and songs keep 'movie'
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
  format?: Format // cinema only
}

export interface Board { id: number; name: string; isCalendar: boolean }
export interface LegendEntry { id: number; boardId: number; color: string; label: string }
export interface Mark { boardId: number; date: string; legendId: number }

/** A subcategory has a parent and takes its color. */
export interface Category {
  id: number
  name: string
  color: string
  parentId: number | null
  courseId?: number | null // set on the category each course has; it follows the course
}

/** The lists that can be put in any order. */
export type Ordered = 'categories' | 'legend' | 'boards' | 'thoughtCategories' | 'todos'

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
  | 'daily' | 'weekly' | 'biweekly' | 'twoofthree' | 'monthly' | 'bimonthly'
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

export interface Course { id: number; name: string; color?: string }
export interface Work {
  id: number
  courseId: number
  kind: 'work' | 'exam'
  title: string
  date: string // due date or exam date
  notes: string // notes of a piece of work, subject of an exam
  ideas: string
}
export interface Todo { id: number; workId: number; text: string; percent: number | null; done: boolean }
export type DocRole = 'instructions' | 'work' | 'revision' | 'idea'
/** A file that stays where it is on the computer; the journal only remembers its location. */
export interface Doc { id: number; workId: number; role: DocRole; path: string; name: string; description: string }
export interface SchoolLink { id: number; name: string; url: string }

export interface ThoughtCategory { id: number; name: string }
export interface Thought { id: number; categoryId: number | null; text: string; date: string }
export interface Victory { id: number; title: string; details: string; date: string }
export interface Memory { id: number; title: string; story: string; date: string; pictures: string[] }

export type MealType = 'breakfast' | 'snackAm' | 'lunch' | 'snackPm' | 'dinner' | 'snackNight'
export const MEAL_TYPES: MealType[] = ['breakfast', 'snackAm', 'lunch', 'snackPm', 'dinner', 'snackNight']
export interface Meal {
  id: number
  name: string
  date: string
  type: MealType
  status: 'want' | 'done'
  picture: string
  zoom: number
  x: number // picture offset, as a share of the plate's picture
  y: number
  ingredients: string
  recipe: string
  link: string
}
export interface Note { id: number; text: string; color: string; x: number; y: number; page: number }

/** What can be saved and deleted the same way. */
export interface Records {
  course: Course
  work: Work
  todo: Todo
  document: Doc
  link: SchoolLink
  thoughtCategory: ThoughtCategory
  thought: Thought
  victory: Victory
  memory: Memory
  meal: Meal
  note: Note
}
export type Kind = keyof Records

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
  timeFormat: '24' | '12'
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
  schoolColors: SchoolColors // reserved: categories cannot use them
  groups: Group[] // bookmarks, in book order
}

export interface SchoolColors { work: string; exam: string }
/** A main bookmark and the sections under it. */
export interface Group { id: string; sections: string[] }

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
  courses: Course[]
  works: Work[]
  todos: Todo[]
  documents: Doc[]
  links: SchoolLink[]
  thoughtCategories: ThoughtCategory[]
  thoughts: Thought[]
  victories: Victory[]
  memories: Memory[]
  meals: Meal[]
  notes: Note[]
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

  /** An id of 0 creates; otherwise only the given fields change. */
  saveRecord(kind: Kind, record: { id: number } & Record<string, unknown>): number
  deleteRecord(kind: Kind, id: number): void
  /** The ids in their new order. */
  reorder(list: Ordered, ids: number[]): void
  /** Asks which files, and remembers where they are. */
  addDocuments(workId: number, role: DocRole): Promise<void>
  relocateDocument(id: number): Promise<void>
  openDocument(id: number): Promise<'opened' | 'shown' | 'missing'>
  openLink(id: number): Promise<void>
  openRecipe(mealId: number): Promise<void>

  exportBackup(): Promise<boolean>
  importBackup(): Promise<boolean>

  /** The journal without its pictures, to be kept online. */
  snapshot(): Promise<string>
  /** Replaces the journal with a snapshot; `keepCopy` saves what was there first. */
  applySnapshot(data: string, keepCopy: boolean): Promise<void>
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
  'saveRecord', 'deleteRecord', 'reorder', 'addDocuments', 'relocateDocument', 'openDocument', 'openLink', 'openRecipe',
  'exportBackup', 'importBackup', 'snapshot', 'applySnapshot'
] as const satisfies readonly (keyof JournalApi)[]
