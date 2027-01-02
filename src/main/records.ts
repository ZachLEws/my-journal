import { existsSync } from 'node:fs'
import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import type { Journal, JournalApi, Kind, Ordered, SchoolColors, Todo } from '../shared/types'
import { isProgram, webAddress } from '../shared/files'
import { fits } from '../shared/progress'
import { courseColor, DEFAULT_SCHOOL, tooClose } from '../shared/theme'
import { all, list, run, save, transaction } from './db'
import { localPaths } from './paths'
import type { Host } from './api'

/** For each kind: its table, and the column behind each field. */
const KINDS: Record<Kind, { table: string; fields: Record<string, string> }> = {
  course: { table: 'courses', fields: same('name') },
  work: { table: 'works', fields: { courseId: 'course_id', ...same('kind', 'title', 'date', 'notes', 'ideas') } },
  todo: { table: 'todos', fields: { workId: 'work_id', ...same('text', 'percent', 'done') } },
  document: { table: 'documents', fields: same('name', 'description') },
  link: { table: 'links', fields: same('name', 'url') },
  thoughtCategory: { table: 'thought_categories', fields: same('name') },
  thought: { table: 'thoughts', fields: { categoryId: 'category_id', ...same('text', 'date') } },
  victory: { table: 'victories', fields: same('title', 'details', 'date') },
  memory: { table: 'memories', fields: same('title', 'story', 'date', 'pictures') },
  meal: {
    table: 'meals',
    fields: same('name', 'date', 'type', 'status', 'picture', 'zoom', 'x', 'y', 'ingredients', 'recipe', 'link')
  },
  note: { table: 'notes', fields: same('text', 'color', 'x', 'y', 'page') }
}
function same(...names: string[]) {
  return Object.fromEntries(names.map((n) => [n, n]))
}

export const MAX_LINKS = 5

const ORDERED: Record<Ordered, string> = {
  categories: 'categories', legend: 'legend', boards: 'boards', thoughtCategories: 'thought_categories',
  todos: 'todos'
}
// Courses take the place of their calendar category. Until arranged by hand, they go by name and the others by age.
const PLACE = '(SELECT position FROM categories WHERE course_id = courses.id)'
const ORDER: Partial<Record<Kind, string>> = {
  course: `${PLACE} IS NULL, ${PLACE}, name COLLATE NOCASE`,
  todo: 'position IS NULL, position, id',
  thoughtCategory: 'position IS NULL, position, id'
}

export function loadRecords(db: DatabaseSync) {
  const read = (kind: Kind, extra: Record<string, string> = {}) => {
    const { table, fields } = KINDS[kind]
    const columns = Object.entries({ ...fields, ...extra }).map(([field, column]) => `${column} AS ${field}`)
    return all<any>(db, `SELECT id, ${columns.join(', ')} FROM ${table} ORDER BY ${ORDER[kind] ?? 'id'}`)
  }
  return {
    courses: read('course'),
    works: read('work'),
    todos: read('todo').map((t) => ({ ...t, done: Boolean(t.done) })),
    documents: read('document', { workId: 'work_id', role: 'role', path: 'path' }),
    links: read('link'),
    thoughtCategories: read('thoughtCategory'),
    thoughts: read('thought'),
    victories: read('victory'),
    memories: read('memory').map((m) => ({ ...m, pictures: list<string>(m.pictures) })),
    meals: read('meal'),
    notes: read('note')
  } satisfies Partial<Record<keyof Journal, unknown>>
}

export function createRecords(db: DatabaseSync, host: Host) {
  const one = <T>(sql: string, id: number) => all<T>(db, sql, id)[0]
  const places = localPaths(host.coverDir)
  const recorded = (id: number) => one<{ path: string } | undefined>('SELECT path FROM documents WHERE id = ?', id)?.path
  const open = async (address: string) => {
    const url = webAddress(address)
    if (url) await host.openExternal(url)
  }

  function schoolColors(): SchoolColors {
    const [stored] = all<{ value: string }>(db, "SELECT value FROM settings WHERE key = 'schoolColors'")
    try {
      return stored ? JSON.parse(stored.value) : DEFAULT_SCHOOL
    } catch {
      return DEFAULT_SCHOOL
    }
  }

  /** The category of a course has its name, and the color chosen for it. */
  function followCourse(courseId: number, name: string | undefined, color: string | undefined) {
    const found = one<{ id: number } | undefined>('SELECT id FROM categories WHERE course_id = ?', courseId)
    if (found) {
      if (name !== undefined) run(db, 'UPDATE categories SET name = ? WHERE id = ?', name, found.id)
      if (color) run(db, 'UPDATE categories SET color = ? WHERE id = ?', color, found.id)
      return
    }
    const used = all<{ color: string }>(db, 'SELECT color FROM categories WHERE course_id IS NOT NULL').map((c) => c.color)
    save(db, 'categories', 0, { name: name ?? '', color: color || courseColor(used, schoolColors()), course_id: courseId })
  }

  function check(kind: Kind, record: Record<string, any>) {
    if (kind === 'document' && !record.id) throw new Error('Documents are added with the file dialog')
    if (kind === 'link') {
      if (!record.id && all(db, 'SELECT id FROM links').length >= MAX_LINKS) throw new Error('TOO_MANY_LINKS')
      if ('url' in record && !(record.url = webAddress(record.url))) throw new Error('NOT_A_WEB_ADDRESS')
    }
    if (kind === 'course' && record.color) {
      const { work, exam } = schoolColors()
      if (tooClose(record.color, work) || tooClose(record.color, exam)) throw new Error('RESERVED_COLOR')
    }
    if (kind === 'meal' && record.link) record.link = webAddress(record.link)
    if (kind === 'todo' && 'percent' in record) {
      const workId = record.workId ?? one<{ workId: number }>('SELECT work_id AS workId FROM todos WHERE id = ?', record.id).workId
      const todos = all<Todo>(db, 'SELECT id, percent, done FROM todos WHERE work_id = ?', workId)
      if (!fits(todos, record.id, record.percent)) throw new Error('OVER_100')
    }
  }

  return {
    saveRecord(kind, input) {
      const record: Record<string, any> = { ...input }
      check(kind, record)
      const { table, fields } = KINDS[kind]
      const row: Record<string, SQLInputValue> = {}
      for (const [field, column] of Object.entries(fields)) {
        const value = record[field]
        if (value === undefined) continue
        row[column] = typeof value === 'boolean' ? Number(value) : Array.isArray(value) ? JSON.stringify(value) : value
      }
      if (kind !== 'course') return save(db, table, record.id, row)
      let id = 0
      transaction(db, () => {
        id = save(db, table, record.id, row)
        followCourse(id, record.name, record.color)
      })
      return id
    },
    reorder(list, ids) {
      const table = ORDERED[list]
      if (!table) throw new Error('Unknown list')
      transaction(db, () => ids.forEach((id, i) => run(db, `UPDATE ${table} SET position = ? WHERE id = ?`, i, id)))
    },
    deleteRecord(kind, id) {
      transaction(db, () => {
        // The category of a course goes with it, and so do the events in it.
        if (kind === 'course') run(db, 'DELETE FROM events WHERE category_id IN (SELECT id FROM categories WHERE course_id = ?)', id)
        run(db, `DELETE FROM ${KINDS[kind].table} WHERE id = ?`, id)
      })
    },

    async addDocuments(workId, role) {
      for (const path of await host.pickFiles()) {
        save(db, 'documents', 0, { work_id: workId, role, path })
      }
    },
    async relocateDocument(id) {
      const [path] = await host.pickFiles(true)
      const original = recorded(id)
      if (!path || original === undefined) return
      // A location that does not exist here may well exist on the device that recorded it.
      if (existsSync(original)) save(db, 'documents', id, { path })
      else places.keep(id, original, path)
    },
    // The page only names a document; the path to open always comes from the database.
    async openDocument(id) {
      const original = recorded(id)
      const path = original && places.find(id, original)
      if (!path || !existsSync(path)) return 'missing' as const
      if (isProgram(path)) {
        host.showFile(path)
        return 'shown' as const
      }
      await host.openFile(path)
      return 'opened' as const
    },
    async openLink(id) {
      await open(one<{ url: string } | undefined>('SELECT url FROM links WHERE id = ?', id)?.url ?? '')
    },
    async openRecipe(mealId) {
      await open(one<{ link: string } | undefined>('SELECT link FROM meals WHERE id = ?', mealId)?.link ?? '')
    }
  } satisfies Partial<JournalApi>
}

