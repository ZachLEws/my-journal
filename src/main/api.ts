import type { DatabaseSync } from 'node:sqlite'
import type { Board, Item, JournalApi, JournalEvent, Language, Settings, Task } from '../shared/types'
import { all, run, save, transaction } from './db'
import * as covers from './covers'
import { details, search } from './search'

/** Everything that needs a window or a dialog is passed in, so this file can be tested without Electron. */
export interface Host {
  coverDir: string
  locale: string
  pickImage(): Promise<string | null>
  exportBackup(): Promise<boolean>
  importBackup(): Promise<boolean>
}

export function createApi(db: DatabaseSync, host: Host): JournalApi {
  const remove = (table: string, id: number) => void run(db, `DELETE FROM ${table} WHERE id = ?`, id)

  function getSettings(): Settings {
    const stored = Object.fromEntries(
      all<{ key: string; value: string }>(db, 'SELECT * FROM settings').map((r) => [r.key, r.value])
    )
    const language: Language = (stored.language ?? host.locale).startsWith('fr') ? 'fr' : 'en'
    return { language, tmdbKey: stored.tmdbKey ?? '' }
  }

  return {
    getSettings,
    setSettings(patch) {
      for (const [key, value] of Object.entries(patch)) {
        run(db, 'INSERT OR REPLACE INTO settings VALUES (?, ?)', key, String(value))
      }
    },

    listItems: (type) => all<Item>(db, 'SELECT * FROM items WHERE type = ? ORDER BY id', type),
    async saveItem({ id, ...item }) {
      let cover = item.cover
      // A failed download must not lose what was typed: save without a cover instead.
      if (cover.startsWith('https:')) cover = await covers.download(host.coverDir, cover).catch(() => '')
      return save(db, 'items', id, {
        type: item.type, title: item.title, creator: item.creator, cover, genre: item.genre, date: item.date,
        description: item.description, comments: item.comments, rating: item.rating, status: item.status
      })
    },
    deleteItem: (id) => remove('items', id),
    async pickCover() {
      const file = await host.pickImage()
      return file ? covers.importFile(host.coverDir, file) : ''
    },
    searchOnline: (type, query) => {
      const { language, tmdbKey } = getSettings()
      return search(type, query, language, tmdbKey)
    },
    searchDetails: details,

    listShelfLayouts: () =>
      all<{ shelf: number; signature: string; positions: string }>(db, 'SELECT * FROM shelf_layouts').map((r) => ({
        ...r,
        positions: JSON.parse(r.positions)
      })),
    saveShelfLayout: ({ shelf, signature, positions }) =>
      void run(db, 'INSERT OR REPLACE INTO shelf_layouts VALUES (?, ?, ?)', shelf, signature, JSON.stringify(positions)),

    listBoards: () =>
      all<Board>(db, 'SELECT id, name, is_calendar AS isCalendar FROM boards ORDER BY id').map((b) => ({
        ...b,
        isCalendar: Boolean(b.isCalendar)
      })),
    saveBoard({ id, name, isCalendar }) {
      let saved = id
      transaction(db, () => {
        if (isCalendar) run(db, 'UPDATE boards SET is_calendar = 0')
        saved = save(db, 'boards', id, { name, is_calendar: Number(isCalendar) })
      })
      return saved
    },
    deleteBoard: (id) => remove('boards', id),
    listLegend: (boardId) =>
      all(db, 'SELECT id, board_id AS boardId, color, label FROM legend WHERE board_id = ? ORDER BY id', boardId),
    saveLegendEntry: ({ id, boardId, color, label }) => save(db, 'legend', id, { board_id: boardId, color, label }),
    deleteLegendEntry: (id) => remove('legend', id),
    listMarks: (boardId, year) =>
      all(db, 'SELECT date, legend_id AS legendId FROM marks WHERE board_id = ? AND date LIKE ?', boardId, `${year}-%`),
    setMark(boardId, date, legendId) {
      if (legendId === null) run(db, 'DELETE FROM marks WHERE board_id = ? AND date = ?', boardId, date)
      else run(db, 'INSERT OR REPLACE INTO marks VALUES (?, ?, ?)', boardId, date, legendId)
    },

    listCategories: () => all(db, 'SELECT * FROM categories ORDER BY name'),
    saveCategory: ({ id, name, color }) => save(db, 'categories', id, { name, color }),
    deleteCategory: (id) => remove('categories', id),
    listEvents: () =>
      all<JournalEvent>(
        db,
        'SELECT id, title, date, time, category_id AS categoryId, notes FROM events ORDER BY date, time, id'
      ),
    saveEvent: ({ id, title, date, time, categoryId, notes }) =>
      save(db, 'events', id, { title, date, time, category_id: categoryId, notes }),
    deleteEvent: (id) => remove('events', id),

    listTasks: () =>
      all<Omit<Task, 'months'> & { months: string }>(
        db,
        `SELECT id, name, frequency, interval, unit, weekday, day_of_month AS dayOfMonth, months,
         start_date AS startDate FROM tasks ORDER BY name`
      ).map((t) => ({ ...t, months: JSON.parse(t.months) })),
    saveTask: (t) =>
      save(db, 'tasks', t.id, {
        name: t.name, frequency: t.frequency, interval: t.interval, unit: t.unit, weekday: t.weekday,
        day_of_month: t.dayOfMonth, months: JSON.stringify(t.months), start_date: t.startDate
      }),
    deleteTask: (id) => remove('tasks', id),
    listCompletions: () => all(db, 'SELECT task_id AS taskId, date FROM completions'),
    setCompletion(taskId, date, done) {
      if (done) run(db, 'INSERT OR IGNORE INTO completions VALUES (?, ?)', taskId, date)
      else run(db, 'DELETE FROM completions WHERE task_id = ? AND date = ?', taskId, date)
    },

    exportBackup: host.exportBackup,
    importBackup: host.importBackup
  }
}
