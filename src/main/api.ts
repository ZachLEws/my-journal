import type { DatabaseSync } from 'node:sqlite'
import type { Decoration, Item, JournalApi, JournalEvent, Language, Settings, Task } from '../shared/types'
import { addDays } from '../shared/dates'
import { DEFAULT_FURNITURE, DEFAULT_SCHOOL, DEFAULT_THEME, tooClose } from '../shared/theme'
import { createRecords, loadRecords } from './records'
import { all, list, run, save, transaction } from './db'
import * as covers from './covers'
import { restore, snapshot, writeBackup } from './backup'
import { localPaths } from './paths'
import { dirname, join } from 'node:path'
import { details, search } from './search'

/** Everything that needs a window or a dialog is passed in, so this file can be tested without Electron. */
export interface Host {
  coverDir: string
  locale: string
  pickImage(): Promise<string | null>
  exportBackup(): Promise<boolean>
  importBackup(): Promise<boolean>
  /** File dialog; `one` allows a single file. */
  pickFiles(one?: boolean): Promise<string[]>
  openFile(path: string): Promise<void>
  showFile(path: string): void
  openExternal(url: string): Promise<void>
}

const JSON_SETTINGS = ['order', 'names', 'views', 'cleaningPeriods', 'theme', 'furniture', 'tabColors', 'periodColors', 'schoolColors', 'groups']

export function createApi(db: DatabaseSync, host: Host): JournalApi {
  const remove = (table: string, id: number) => void run(db, `DELETE FROM ${table} WHERE id = ?`, id)

  function settings(): Settings {
    const stored: Record<string, any> = {}
    for (const { key, value } of all<{ key: string; value: string }>(db, 'SELECT * FROM settings')) {
      try {
        stored[key] = JSON_SETTINGS.includes(key) ? JSON.parse(value) : value
      } catch {
        // A damaged setting goes back to its default rather than keeping the journal shut.
      }
    }
    const language: Language = (stored.language ?? host.locale).startsWith('fr') ? 'fr' : 'en'
    // Version 2 showed one period at a time.
    const { cleaningPeriod: old, ...kept } = stored
    return {
      timeFormat: '24', tmdbKey: '', bookmarkSide: 'right', order: [], names: {}, views: {},
      cleaningPeriods: old && old !== 'all' ? [old] : [], coverColor: '#e8a6ba',
      theme: DEFAULT_THEME, furniture: DEFAULT_FURNITURE, tabColors: {}, periodColors: {}, schoolColors: DEFAULT_SCHOOL,
      groups: [], ...kept, language
    }
  }

  const writeEvent = ({ id, ...e }: JournalEvent) =>
    save(db, 'events', id, {
      title: e.title, date: e.date, time: e.time, category_id: e.categoryId, notes: e.notes, repeat: e.repeat,
      repeat_interval: e.repeatInterval, repeat_unit: e.repeatUnit, repeat_until: e.repeatUntil
    })
  const skip = (id: number, date: string) => void run(db, 'INSERT OR IGNORE INTO event_exceptions VALUES (?, ?)', id, date)

  return {
    load: () => {
      const records = loadRecords(db)
      const places = localPaths(host.coverDir)
      return {
      settings: settings(),
      items: all<Item>(
        db,
        `SELECT id, type, format, title, creator, cover, color, genre, date, planned_on AS plannedOn, started_on AS startedOn,
         done_on AS doneOn, description, comments, rating, status FROM items ORDER BY id`
      ),
      boards: all<{ id: number; name: string; isCalendar: number }>(
        db,
        'SELECT id, name, is_calendar AS isCalendar FROM boards ORDER BY position IS NULL, position, id'
      ).map((b) => ({ ...b, isCalendar: Boolean(b.isCalendar) })),
      legend: all(db, 'SELECT id, board_id AS boardId, color, label FROM legend ORDER BY position IS NULL, position, id'),
      marks: all(db, 'SELECT board_id AS boardId, date, legend_id AS legendId FROM marks'),
      categories: all(db, 'SELECT id, name, color, parent_id AS parentId, course_id AS courseId FROM categories ORDER BY position IS NULL, position, name'),
      events: all<JournalEvent>(
        db,
        `SELECT id, title, date, time, category_id AS categoryId, notes, repeat, repeat_interval AS repeatInterval,
         repeat_unit AS repeatUnit, repeat_until AS repeatUntil FROM events ORDER BY date, time, id`
      ),
      exceptions: all(db, 'SELECT event_id AS eventId, date FROM event_exceptions'),
      tasks: all<Omit<Task, 'months'> & { months: string }>(
        db,
        `SELECT id, name, frequency, interval, unit, weekday, day_of_month AS dayOfMonth, months,
         start_date AS startDate FROM tasks ORDER BY name`
      ).map((t) => ({ ...t, months: list<number>(t.months) })),
      completions: all(db, 'SELECT task_id AS taskId, date FROM completions'),
      decorations: all<Decoration>(db, 'SELECT kind, content, x, y, w, h, rotation, color, font, size FROM decorations ORDER BY id'),
      ...records,
      documents: records.documents.map((d) => ({ ...d, path: places.find(d.id, d.path) }))
      }
    },

    setSettings(patch) {
      if (patch.schoolColors) {
        const { work, exam } = patch.schoolColors
        const used = all<{ color: string }>(db, 'SELECT color FROM categories WHERE parent_id IS NULL')
        if (tooClose(work, exam) || used.some((c) => tooClose(c.color, work) || tooClose(c.color, exam))) {
          throw new Error('RESERVED_COLOR')
        }
      }
      for (const [key, value] of Object.entries(patch)) {
        const text = JSON_SETTINGS.includes(key) ? JSON.stringify(value) : String(value)
        run(db, 'INSERT OR REPLACE INTO settings VALUES (?, ?)', key, text)
      }
    },

    async saveItem({ id, ...item }) {
      // Books are shown with a color, so their pictures are not downloaded.
      let cover = item.type === 'book' && item.cover.startsWith('https:') ? '' : item.cover
      // A failed download must not lose what was typed: save without a cover instead.
      if (cover.startsWith('https:')) cover = await covers.download(host.coverDir, cover).catch(() => '')
      return save(db, 'items', id, {
        type: item.type, format: item.format, title: item.title, creator: item.creator, cover, color: item.color, genre: item.genre,
        date: item.date, planned_on: item.plannedOn, started_on: item.startedOn, done_on: item.doneOn,
        description: item.description, comments: item.comments, rating: item.rating, status: item.status
      })
    },
    deleteItem: (id) => remove('items', id),
    async pickCover() {
      const file = await host.pickImage()
      return file ? covers.importFile(host.coverDir, file) : ''
    },
    searchOnline: (type, query) => {
      const { language, tmdbKey } = settings()
      return search(type, query, language, tmdbKey)
    },
    searchDetails: details,

    saveBoard({ id, name, isCalendar }) {
      let saved = id
      transaction(db, () => {
        if (isCalendar) run(db, 'UPDATE boards SET is_calendar = 0')
        saved = save(db, 'boards', id, { name, is_calendar: Number(isCalendar) })
      })
      return saved
    },
    deleteBoard: (id) => remove('boards', id),
    saveLegendEntry: ({ id, boardId, color, label }) => save(db, 'legend', id, { board_id: boardId, color, label }),
    deleteLegendEntry: (id) => remove('legend', id),
    setMark(boardId, date, legendId) {
      if (legendId === null) run(db, 'DELETE FROM marks WHERE board_id = ? AND date = ?', boardId, date)
      else run(db, 'INSERT OR REPLACE INTO marks VALUES (?, ?, ?)', boardId, date, legendId)
    },

    saveCategory({ id, name, color, parentId }) {
      const { work, exam } = settings().schoolColors
      // The school colors stay recognisable on the calendar.
      if (parentId === null && (tooClose(color, work) || tooClose(color, exam))) throw new Error('RESERVED_COLOR')
      return save(db, 'categories', id, { name, color, parent_id: parentId })
    },
    deleteCategory(id) {
      transaction(db, () => {
        // Events of a subcategory move up; subcategories of a category go with it.
        run(
          db,
          `UPDATE events SET category_id = (SELECT parent_id FROM categories WHERE id = ?)
           WHERE category_id = ? AND (SELECT parent_id FROM categories WHERE id = ?) IS NOT NULL`,
          id, id, id
        )
        remove('categories', id)
      })
    },
    saveEvent: writeEvent,
    moveSeries(event, days) {
      transaction(db, () => {
        writeEvent(event)
        if (!days) return
        const dates = all<{ date: string }>(db, 'SELECT date FROM event_exceptions WHERE event_id = ?', event.id)
        run(db, 'DELETE FROM event_exceptions WHERE event_id = ?', event.id)
        for (const { date } of dates) skip(event.id, addDays(date, days))
      })
    },
    detachOccurrence(seriesId, date, event) {
      let id = 0
      transaction(db, () => {
        skip(seriesId, date)
        id = writeEvent({ ...event, id: 0, repeat: '', repeatUntil: '' })
      })
      return id
    },
    skipOccurrence: skip,
    deleteEvent: (id) => remove('events', id),

    saveTask: (t) =>
      save(db, 'tasks', t.id, {
        name: t.name, frequency: t.frequency, interval: t.interval, unit: t.unit, weekday: t.weekday,
        day_of_month: t.dayOfMonth, months: JSON.stringify(t.months), start_date: t.startDate
      }),
    deleteTask: (id) => remove('tasks', id),
    setCompletion(taskId, date, done) {
      if (done) run(db, 'INSERT OR IGNORE INTO completions VALUES (?, ?)', taskId, date)
      else run(db, 'DELETE FROM completions WHERE task_id = ? AND date = ?', taskId, date)
    },

    // The list is replaced as a whole; its order is the stacking order.
    saveDecorations(list) {
      transaction(db, () => {
        run(db, 'DELETE FROM decorations')
        for (const { kind, content, x, y, w, h, rotation, color, font, size } of list) {
          save(db, 'decorations', 0, { kind, content, x, y, w, h, rotation, color, font, size })
        }
      })
    },

    ...createRecords(db, host),

    exportBackup: host.exportBackup,
    importBackup: host.importBackup,

    snapshot: () => snapshot(db),
    async applySnapshot(data, keepCopy) {
      // Unused pictures are deleted at the next start, so a copy holds on to the ones being dropped.
      if (keepCopy) await writeBackup(db, host.coverDir, join(dirname(host.coverDir), 'before-sync.json'))
      await restore(db, host.coverDir, data)
    }
  }
}
