import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApi } from '../src/main/api'
import { readBackup, writeBackup } from '../src/main/backup'
import { openDatabase } from '../src/main/db'
import { MIGRATIONS } from '../src/main/migrations'
import { occurrences } from '../src/shared/events'
import type { JournalEvent } from '../src/shared/types'
import { emptyItem } from '../src/renderer/core/items'

let dir: string
let db: ReturnType<typeof openDatabase>

let picked: string[] = []
let opened: string[] = []
let shown: string[] = []

const api = () =>
  createApi(db, {
    coverDir: dir, locale: 'fr-CA', pickImage: async () => null,
    exportBackup: async () => false, importBackup: async () => false,
    pickFiles: async () => picked, openFile: async (path) => void opened.push(path), showFile: (path) => void shown.push(path),
    openExternal: async (url) => void opened.push(url)
  })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'journal-'))
  db = openDatabase(join(dir, 'journal.db'))
})
afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

const event = (patch: Partial<JournalEvent>): JournalEvent => ({
  id: 0, title: 'x', date: '2027-02-20', time: '', categoryId: null, notes: '',
  repeat: '', repeatInterval: 1, repeatUnit: 'week', repeatUntil: '', ...patch
})
const titles = (type: string) => api().load().items.filter((i) => i.type === type).map((i) => i.title)

describe('data', () => {
  it('migrates once and keeps data when reopened', async () => {
    await api().saveItem({ ...emptyItem('movie'), title: 'Film', plannedOn: '2027-03-01' })
    db.close()
    db = openDatabase(join(dir, 'journal.db'))
    expect(api().load().items[0].plannedOn).toBe('2027-03-01')
    expect(api().load().boards).toHaveLength(1)
    expect(existsSync(join(dir, 'journal.db.v1.bak'))).toBe(false)
  })

  it('carries the single cleaning period of version 2 over, and keeps chosen colors', () => {
    db.prepare("INSERT INTO settings VALUES ('cleaningPeriod', 'monthly')").run()
    expect(api().load().settings.cleaningPeriods).toEqual(['monthly'])
    api().setSettings({ cleaningPeriods: [], tabColors: { music: '#112233' } })
    expect(api().load().settings).toMatchObject({ cleaningPeriods: [], tabColors: { music: '#112233' } })
  })

  it('upgrades a version 1 journal without losing anything, and keeps a copy of it', () => {
    const file = join(dir, 'old.db')
    const old = new DatabaseSync(file)
    old.exec(MIGRATIONS[0])
    old.exec(`PRAGMA user_version = 1;
      INSERT INTO items (type, title, date, comments) VALUES
        ('movie', 'Dated', '1999-03-31', ''), ('movie', 'Vague', 'spring 99', 'liked it'), ('movie', 'Impossible', '2027-02-30', ''),
        ('book', 'Year', '1965', ''), ('book', 'Full', '1965-08-01', '');
      INSERT INTO categories (name, color) VALUES ('Exams', '#000000');
      INSERT INTO events (title, date, category_id) VALUES ('Science', '2027-02-20', 1);`)
    old.close()

    db.close()
    db = openDatabase(file)
    const { items, events, categories } = api().load()
    expect(items.map((i) => [i.title, i.date, i.comments])).toEqual([
      ['Dated', '1999-03-31', ''],
      ['Vague', '', 'liked it\nspring 99'],
      ['Impossible', '', '2027-02-30'],
      ['Year', '1965', ''],
      ['Full', '1965', '1965-08-01']
    ])
    expect(events[0]).toMatchObject({ title: 'Science', categoryId: 1, repeat: '' })
    expect(categories[0].parentId).toBeNull()
    expect(existsSync(`${file}.v1.bak`)).toBe(true)
  })

  it('takes the language from the computer until one is chosen', () => {
    expect(api().load().settings.language).toBe('fr')
    api().setSettings({ language: 'en', order: ['music', 'cinema'], names: { music: 'Songs' } })
    expect(api().load().settings).toMatchObject({ language: 'en', order: ['music', 'cinema'], names: { music: 'Songs' } })
  })

  it('keeps only one calendar board', () => {
    api().saveBoard({ id: 0, name: 'Sleep', isCalendar: true })
    expect(api().load().boards.filter((b) => b.isCalendar).map((b) => b.name)).toEqual(['Sleep'])
  })

  it('deletes the events of a deleted category and of its subcategories', () => {
    const school = api().saveCategory({ id: 0, name: 'School', color: '#000000', parentId: null })
    const exams = api().saveCategory({ id: 0, name: 'Exams', color: '#000000', parentId: school })
    api().saveEvent(event({ categoryId: exams }))
    api().saveEvent(event({ title: 'Meeting', categoryId: school }))
    api().saveEvent(event({ title: 'Loose' }))
    api().deleteCategory(exams)
    expect(api().load().events.map((e) => e.title)).toEqual(['Meeting', 'Loose'])

    const labs = api().saveCategory({ id: 0, name: 'Labs', color: '#000000', parentId: school })
    api().saveEvent(event({ categoryId: labs, repeat: 'yearly' }))
    api().deleteCategory(school)
    expect(api().load().categories).toEqual([])
    expect(api().load().events.map((e) => e.title)).toEqual(['Loose'])
  })

  it('changes or deletes one date of a series, or moves all of it', () => {
    const id = api().saveEvent(event({ title: 'Class', date: '2027-01-04', repeat: 'weekly' }))
    const dates = () => {
      const { events, exceptions } = api().load()
      return occurrences(events, exceptions, '2027-01-01', '2027-01-31').map((o) => `${o.date} ${o.event.title}`)
    }
    api().skipOccurrence(id, '2027-01-11')
    api().detachOccurrence(id, '2027-01-18', event({ title: 'Moved', date: '2027-01-19' }))
    expect(dates()).toEqual(['2027-01-04 Class', '2027-01-19 Moved', '2027-01-25 Class'])

    const series = api().load().events.find((e) => e.id === id)!
    api().moveSeries({ ...series, date: '2027-01-05' }, 1)
    expect(dates()).toEqual(['2027-01-05 Class', '2027-01-19 Moved', '2027-01-26 Class'])
  })

  it('cleans up marks with their color', () => {
    const [legend] = api().load().legend
    api().setMark(1, '2027-01-01', legend.id)
    api().deleteLegendEntry(legend.id)
    expect(api().load().marks).toEqual([])
  })

  it('restores a backup, with cover pictures, without exporting or losing the API key', async () => {
    const picture = '11111111-1111-1111-1111-111111111111.png'
    writeFileSync(join(dir, picture), 'picture')
    api().setSettings({ tmdbKey: 'secret' })
    api().saveDecorations([{ kind: 'image', content: picture, x: 1, y: 2, w: 3, h: 4, rotation: 5, color: '#000000', font: 'hand', size: 40 }])
    await api().saveItem({ ...emptyItem('book'), title: 'Kept', rating: 4 })
    const parent = api().saveCategory({ id: 0, name: 'Z parent', color: '#000000', parentId: null })
    api().saveCategory({ id: 0, name: 'A child', color: '#000000', parentId: parent })
    const file = join(dir, 'backup.json')
    await writeBackup(db, dir, file)
    expect(readFileSync(file, 'utf8')).not.toContain('secret')

    rmSync(join(dir, picture))
    await api().saveItem({ ...emptyItem('book'), title: 'Added later' })
    api().saveDecorations([])
    await readBackup(db, dir, file)
    expect(titles('book')).toEqual(['Kept'])
    expect(api().load().categories).toHaveLength(2)
    expect(api().load().decorations).toHaveLength(1)
    expect(existsSync(join(dir, picture))).toBe(true)
    expect(api().load().settings.tmdbKey).toBe('secret')
  })
})

describe('what goes online', () => {
  const coverDir = () => join(dir, 'covers')
  const here = () =>
    createApi(db, {
      coverDir: coverDir(), locale: 'en-CA', pickImage: async () => null,
      exportBackup: async () => false, importBackup: async () => false,
      pickFiles: async () => picked, openFile: async (path) => void opened.push(path), showFile: () => {},
      openExternal: async () => {}
    })
  const picture = '22222222-2222-2222-2222-222222222222.png'

  it('has no pictures and no API key, and replaces a journal while keeping a copy', async () => {
    mkdirSync(coverDir())
    writeFileSync(join(coverDir(), picture), 'picture')
    here().setSettings({ tmdbKey: 'secret' })
    await here().saveItem({ ...emptyItem('movie'), title: 'Online', cover: picture })
    const online = await here().snapshot()
    expect(online).not.toContain('secret')
    expect(JSON.parse(online).covers).toEqual({})
    expect(await here().snapshot()).toBe(online)

    await here().saveItem({ ...emptyItem('movie'), title: 'Only here' })
    await here().applySnapshot(online, true)
    expect(here().load().items.map((i) => i.title)).toEqual(['Online'])
    expect(here().load().settings.tmdbKey).toBe('secret')
    expect(readFileSync(join(dir, 'before-sync.json'), 'utf8')).toContain('Only here')
  })

  it('finds a document here without changing where another device has it', async () => {
    const course = here().saveRecord('course', { id: 0, name: 'Art' })
    const work = here().saveRecord('work', { id: 0, courseId: await course, kind: 'work', title: 'Essay' })
    const elsewhere = join(dir, 'other-device', 'essay.txt')
    picked = [elsewhere]
    await here().addDocuments(await work, 'work')
    const id = here().load().documents[0].id
    expect(await here().openDocument(id)).toBe('missing')

    picked = [join(dir, 'essay.txt')]
    writeFileSync(picked[0], 'words')
    await here().relocateDocument(id)
    expect(here().load().documents[0].path).toBe(picked[0])
    expect(await here().openDocument(id)).toBe('opened')
    expect(JSON.parse(await here().snapshot()).tables.documents[0].path).toBe(elsewhere)
  })
})
