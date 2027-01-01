import { existsSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { migrate, MIGRATIONS, version } from './migrations'

export function openDatabase(file: string) {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA foreign_keys = ON')
  const from = version(db)
  // Keep a copy of an existing journal before changing its structure.
  if (from > 0 && from < MIGRATIONS.length) {
    const copy = `${file}.v${from}.bak`
    if (!existsSync(copy)) run(db, 'VACUUM INTO ?', copy)
  }
  migrate(db)
  return db
}

export const all = <T>(db: DatabaseSync, sql: string, ...args: SQLInputValue[]) =>
  db.prepare(sql).all(...args).map((row) => ({ ...row }) as T)

/** A list kept as text; a damaged one counts as empty, so that the journal still opens. */
export function list<T>(text: string): T[] {
  try {
    const value = JSON.parse(text)
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

export const run = (db: DatabaseSync, sql: string, ...args: SQLInputValue[]) => db.prepare(sql).run(...args)

/** Inserts when id is 0, updates otherwise. Table and column names come from the code, never from input. */
export function save(db: DatabaseSync, table: string, id: number, row: Record<string, SQLInputValue>) {
  const columns = Object.keys(row)
  const values = Object.values(row)
  if (id) {
    run(db, `UPDATE ${table} SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...values, id)
    return id
  }
  const marks = columns.map(() => '?').join(', ')
  return Number(run(db, `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${marks})`, ...values).lastInsertRowid)
}

export function transaction(db: DatabaseSync, work: () => void) {
  db.exec('BEGIN')
  try {
    work()
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
