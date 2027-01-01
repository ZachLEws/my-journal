/**
 * A backup may be damaged, or come from someone else. Run inside the restore, so that refusing it
 * leaves the journal as it was.
 */
import type { DatabaseSync } from 'node:sqlite'
import { COVER_NAME } from './covers'
import { all, run } from './db'

const DATE = /^\d{4,6}-\d\d-\d\d$/
const TIME = /^\d\d:\d\d$/

// Table, column, whether it may be empty, and which rows it applies to.
const FORMATS: [string, string, RegExp, boolean, string?][] = [
  ['events', 'date', DATE, false],
  ['events', 'time', TIME, true],
  ['events', 'repeat_until', DATE, true],
  ['event_exceptions', 'date', DATE, false],
  ['tasks', 'start_date', DATE, false],
  ['completions', 'date', DATE, false],
  ['marks', 'date', DATE, false],
  ['items', 'date', DATE, true, "type != 'book'"],
  ['items', 'planned_on', DATE, true],
  ['items', 'started_on', DATE, true],
  ['items', 'done_on', DATE, true],
  ['works', 'date', DATE, true],
  ['thoughts', 'date', DATE, false],
  ['victories', 'date', DATE, false],
  ['memories', 'date', DATE, true],
  ['meals', 'date', DATE, true]
]

const LISTS = ['order', 'cleaningPeriods', 'groups']
const OBJECTS = ['names', 'views', 'theme', 'furniture', 'tabColors', 'periodColors', 'schoolColors']

const refuse = () => {
  throw new Error('Not a compatible backup')
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return refuse()
  }
}

const isList = (value: unknown): value is unknown[] => Array.isArray(value)
const isObject = (value: unknown) => typeof value === 'object' && value !== null && !Array.isArray(value)

export function checkRestored(db: DatabaseSync) {
  for (const [table, column, format, mayBeEmpty, where] of FORMATS) {
    const rows = all<{ value: string }>(db, `SELECT ${column} AS value FROM ${table}${where ? ` WHERE ${where}` : ''}`)
    if (rows.some(({ value }) => !(mayBeEmpty && value === '') && !format.test(value))) refuse()
  }

  for (const { key, value } of all<{ key: string; value: string }>(db, 'SELECT * FROM settings')) {
    if (LISTS.includes(key)) {
      const list = parse(value)
      if (!isList(list) || (key === 'groups' && !list.every((g: any) => isList(g?.sections)))) refuse()
    } else if (OBJECTS.includes(key) && !isObject(parse(value))) refuse()
  }

  for (const { value } of all<{ value: string }>(db, 'SELECT months AS value FROM tasks')) {
    if (!isList(parse(value))) refuse()
  }

  // Pictures are files of this journal, never addresses: one from elsewhere would tell its owner when you look.
  for (const [table, column] of [['items', 'cover'], ['meals', 'picture']]) {
    for (const { id, name } of all<{ id: number; name: string }>(db, `SELECT id, ${column} AS name FROM ${table}`)) {
      if (name && !COVER_NAME.test(name)) run(db, `UPDATE ${table} SET ${column} = '' WHERE id = ?`, id)
    }
  }
  for (const { id, content } of all<{ id: number; content: string }>(db, "SELECT id, content FROM decorations WHERE kind = 'image'")) {
    if (!COVER_NAME.test(content)) run(db, 'DELETE FROM decorations WHERE id = ?', id)
  }
  for (const { id, pictures } of all<{ id: number; pictures: string }>(db, 'SELECT id, pictures FROM memories')) {
    const list = parse(pictures)
    if (!isList(list)) refuse()
    const kept = (list as unknown[]).filter((p) => typeof p === 'string' && COVER_NAME.test(p))
    run(db, 'UPDATE memories SET pictures = ? WHERE id = ?', JSON.stringify(kept), id)
  }
}
