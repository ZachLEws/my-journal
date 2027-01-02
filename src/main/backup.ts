import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { all, run, transaction } from './db'
import { checkRestored } from './check'
import { COVER_NAME, usedImages } from './covers'
import { COURSE_CATEGORIES, FIX_DATES, MIGRATIONS } from './migrations'
import { localPaths } from './paths'

// Parents come before children so foreign keys hold while restoring.
const TABLES = [
  'settings', 'items', 'boards', 'legend', 'marks', 'courses', 'categories', 'events', 'event_exceptions', 'tasks', 'completions',
  'decorations', 'works', 'todos', 'documents', 'links', 'thought_categories', 'thoughts', 'victories',
  'memories', 'meals', 'notes'
]
const SECRET = 'tmdbKey'

interface Backup {
  app: 'my-journal'
  version: number
  tables: Record<string, Record<string, SQLInputValue>[]>
  covers: Record<string, string>
}

/** Every table. Without a cover folder, the pictures stay behind: that is what goes online. */
async function collect(db: DatabaseSync, coverDir: string | null) {
  const backup: Backup = { app: 'my-journal', version: MIGRATIONS.length, tables: {}, covers: {} }
  for (const table of TABLES) {
    const order = table === 'categories' ? ' ORDER BY parent_id IS NOT NULL' : ''
    backup.tables[table] = all(db, `SELECT * FROM ${table}${order}`)
  }
  backup.tables.settings = backup.tables.settings.filter((row) => row.key !== SECRET)
  if (coverDir) {
    for (const cover of usedImages(db)) {
      backup.covers[cover] = await readFile(join(coverDir, cover), 'base64').catch(() => '')
    }
  }
  return backup
}

export async function writeBackup(db: DatabaseSync, coverDir: string, file: string) {
  const backup = await collect(db, coverDir)
  // A backup file says where the documents are on this device.
  const local = localPaths(coverDir)
  backup.tables.documents = backup.tables.documents.map((d) => ({ ...d, path: local.find(d.id as number, d.path as string) }))
  await writeFile(file, JSON.stringify(backup))
}

export const snapshot = async (db: DatabaseSync) => JSON.stringify(await collect(db, null))

export async function readBackup(db: DatabaseSync, coverDir: string, file: string) {
  await restore(db, coverDir, await readFile(file, 'utf8'))
}

/** Replaces the journal with a backup or a snapshot. Secrets of this device are kept. */
export async function restore(db: DatabaseSync, coverDir: string, text: string) {
  const backup = JSON.parse(text) as Backup
  const { version } = backup
  if (backup.app !== 'my-journal' || !Number.isInteger(version) || version < 1 || version > MIGRATIONS.length) {
    throw new Error('Not a compatible backup')
  }

  for (const [name, data] of Object.entries(backup.covers)) {
    if (COVER_NAME.test(name) && data) await writeFile(join(coverDir, name), Buffer.from(data, 'base64'))
  }

  transaction(db, () => {
    const secrets = all<{ key: string; value: string }>(db, 'SELECT * FROM settings WHERE key = ?', SECRET)
    for (const table of [...TABLES].reverse()) run(db, `DELETE FROM ${table}`)
    for (const table of TABLES) {
      const known = new Set(all<{ name: string }>(db, `PRAGMA table_info(${table})`).map((c) => c.name))
      for (const row of backup.tables[table] ?? []) {
        const columns = Object.keys(row).filter((c) => known.has(c))
        const marks = columns.map(() => '?').join(', ')
        run(db, `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${marks})`, ...columns.map((c) => row[c]))
      }
    }
    if (backup.version < 2) db.exec(FIX_DATES)
    db.exec(COURSE_CATEGORIES)
    checkRestored(db)
    for (const s of secrets) run(db, 'INSERT OR REPLACE INTO settings VALUES (?, ?)', s.key, s.value)
  })
}
