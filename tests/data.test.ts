import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApi } from '../src/main/api'
import { readBackup, writeBackup } from '../src/main/backup'
import { openDatabase } from '../src/main/db'
import { emptyItem } from '../src/renderer/core/items'

let dir: string
let db: ReturnType<typeof openDatabase>

const api = () =>
  createApi(db, {
    coverDir: dir, locale: 'fr-CA', pickImage: async () => null,
    exportBackup: async () => false, importBackup: async () => false
  })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'journal-'))
  db = openDatabase(join(dir, 'journal.db'))
})
afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('data', () => {
  it('migrates once and keeps data when reopened', async () => {
    await api().saveItem({ ...emptyItem('movie'), title: 'Film' })
    db.close()
    db = openDatabase(join(dir, 'journal.db'))
    expect(api().listItems('movie')).toHaveLength(1)
    expect(api().listBoards()).toHaveLength(1)
  })

  it('takes the language from the computer until one is chosen', () => {
    expect(api().getSettings().language).toBe('fr')
    api().setSettings({ language: 'en' })
    expect(api().getSettings().language).toBe('en')
  })

  it('keeps only one calendar board', () => {
    api().saveBoard({ id: 0, name: 'Sleep', isCalendar: true })
    expect(api().listBoards().filter((b) => b.isCalendar).map((b) => b.name)).toEqual(['Sleep'])
  })

  it('cleans up after deletions', () => {
    const categoryId = api().saveCategory({ id: 0, name: 'Exams', color: '#000000' })
    api().saveEvent({ id: 0, title: 'Science', date: '2027-02-20', time: '', categoryId, notes: '' })
    api().deleteCategory(categoryId)
    expect(api().listEvents()[0].categoryId).toBeNull()

    const [legend] = api().listLegend(1)
    api().setMark(1, '2027-01-01', legend.id)
    api().deleteLegendEntry(legend.id)
    expect(api().listMarks(1, 2027)).toEqual([])
  })

  it('restores a backup without exporting or losing the API key', async () => {
    api().setSettings({ tmdbKey: 'secret' })
    await api().saveItem({ ...emptyItem('book'), title: 'Kept', rating: 4 })
    const file = join(dir, 'backup.json')
    await writeBackup(db, dir, file)
    expect((await import('node:fs')).readFileSync(file, 'utf8')).not.toContain('secret')

    await api().saveItem({ ...emptyItem('book'), title: 'Added later' })
    await readBackup(db, dir, file)
    expect(api().listItems('book').map((i) => i.title)).toEqual(['Kept'])
    expect(api().getSettings().tmdbKey).toBe('secret')
  })
})
