import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { all, run, transaction } from './db'
import { COVER_NAME } from './covers'
import { MIGRATIONS } from './migrations'

// Parents come before children so foreign keys hold while restoring.
const TABLES = ['settings', 'items', 'shelf_layouts', 'boards', 'legend', 'marks', 'categories', 'events', 'tasks', 'completions']
const SECRET = 'tmdbKey'

interface Backup {
  app: 'my-journal'
  version: number
  tables: Record<string, Record<string, SQLInputValue>[]>
  covers: Record<string, string>
}

export async function writeBackup(db: DatabaseSync, coverDir: string, file: string) {
  const backup: Backup = { app: 'my-journal', version: MIGRATIONS.length, tables: {}, covers: {} }
  for (const table of TABLES) backup.tables[table] = all(db, `SELECT * FROM ${table}`)
  backup.tables.settings = backup.tables.settings.filter((row) => row.key !== SECRET)
  for (const { cover } of all<{ cover: string }>(db, "SELECT cover FROM items WHERE cover != ''")) {
    backup.covers[cover] = await readFile(join(coverDir, cover), 'base64').catch(() => '')
  }
  await writeFile(file, JSON.stringify(backup))
}

export async function readBackup(db: DatabaseSync, coverDir: string, file: string) {
  const backup = JSON.parse(await readFile(file, 'utf8')) as Backup
  if (backup.app !== 'my-journal' || backup.version > MIGRATIONS.length) throw new Error('Not a compatible backup')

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
    for (const s of secrets) run(db, 'INSERT OR REPLACE INTO settings VALUES (?, ?)', s.key, s.value)
  })
}
