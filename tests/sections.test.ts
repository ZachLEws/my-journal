import { mkdtempSync, rmSync, writeFileSync, existsSync, unlinkSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApi } from '../src/main/api'
import { readBackup, writeBackup } from '../src/main/backup'
import { usedImages } from '../src/main/covers'
import { openDatabase } from '../src/main/db'
import { MIGRATIONS } from '../src/main/migrations'
import { isProgram, webAddress } from '../src/shared/files'
import { fits, progressOf } from '../src/shared/progress'
import { groupLayout } from '../src/renderer/features/groups'

let dir: string
let db: ReturnType<typeof openDatabase>
let picked: string[] = []
const opened: string[] = []
const shown: string[] = []

const api = () =>
  createApi(db, {
    coverDir: dir, locale: 'en-CA', pickImage: async () => null, pickFiles: async () => picked,
    exportBackup: async () => false, importBackup: async () => false,
    openFile: async (path) => void opened.push(path), showFile: (path) => void shown.push(path),
    openExternal: async (url) => void opened.push(url)
  })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'journal-'))
  db = openDatabase(join(dir, 'journal.db'))
  opened.length = shown.length = 0
})
afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

const todo = (id: number, percent: number | null, done = false) => ({ id, percent, done })

describe('progress', () => {
  it('shares what is left between to-dos without a percentage', () => {
    expect(progressOf([todo(1, null), todo(2, null)]).shares).toEqual([50, 50])
    expect(progressOf([todo(1, 50, true), todo(2, null), todo(3, null, true)])).toMatchObject({ shares: [50, 25, 25], done: 75 })
  })
  it('scales up percentages that fall short, and refuses more than 100', () => {
    expect(progressOf([todo(1, 30, true), todo(2, 30)])).toMatchObject({ scaled: true, done: 50 })
    expect(fits([todo(1, 60)], 0, 50)).toBe(false)
    expect(fits([todo(1, 60)], 0, 40)).toBe(true)
    // A to-do without a percentage needs something left to take.
    expect(fits([todo(1, 100)], 0, null)).toBe(false)
    expect(fits([todo(1, null)], 0, 100)).toBe(false)
    expect(fits([todo(1, 60)], 1, 100)).toBe(true)
  })
  it('is enforced when saving', () => {
    const course = api().saveRecord('course', { id: 0, name: 'Maths' })
    const workId = api().saveRecord('work', { id: 0, courseId: course, kind: 'work', title: 'Essay' })
    api().saveRecord('todo', { id: 0, workId, text: 'a', percent: 70 })
    expect(() => api().saveRecord('todo', { id: 0, workId, text: 'b', percent: 40 })).toThrow('OVER_100')
  })
})

describe('school', () => {
  const work = () => {
    const courseId = api().saveRecord('course', { id: 0, name: 'Maths' })
    return api().saveRecord('work', { id: 0, courseId, kind: 'exam', title: 'Final', date: '2027-05-05' })
  }

  it('remembers where documents are, and never runs a program', async () => {
    const workId = work()
    const text = join(dir, 'notes.txt')
    const program = join(dir, 'setup.exe')
    writeFileSync(text, 'x')
    writeFileSync(program, 'x')
    picked = [text, program]
    await api().addDocuments(workId, 'revision')
    const [a, b] = api().load().documents
    expect(await api().openDocument(a.id)).toBe('opened')
    expect(await api().openDocument(b.id)).toBe('shown')
    expect(opened).toEqual([text])
    expect(shown).toEqual([program])
    unlinkSync(text)
    expect(await api().openDocument(a.id)).toBe('missing')

    api().saveRecord('work', { id: workId, ideas: 'only this changes' })
    expect(api().load().works[0]).toMatchObject({ title: 'Final', ideas: 'only this changes' })
    api().deleteRecord('course', api().load().courses[0].id)
    expect(api().load().documents).toEqual([])
  })

  it('knows programs and web addresses', () => {
    for (const path of ['a.EXE', 'C:\\x\\run.bat. ', '/Applications/Thing.app', 'x.lnk']) expect(isProgram(path)).toBe(true)
    for (const path of ['essay.docx', 'exe.pdf', 'photo.png']) expect(isProgram(path)).toBe(false)
    expect(webAddress('moodle.school.ca/my')).toBe('https://moodle.school.ca/my')
    expect(webAddress('file:///C:/Windows')).toBe('')
    expect(webAddress('javascript:alert(1)')).toBe('')
  })

  it('opens web links only, five at most', async () => {
    for (let i = 0; i < 5; i++) api().saveRecord('link', { id: 0, name: `${i}`, url: `example.com/${i}` })
    expect(() => api().saveRecord('link', { id: 0, name: '6', url: 'example.com' })).toThrow('TOO_MANY_LINKS')
    await api().openLink(1)
    expect(opened).toEqual(['https://example.com/0'])
  })

  it('keeps its calendar colors to itself', () => {
    const { exam, work: workColor } = api().load().settings.schoolColors
    const category = { id: 0, name: 'x', parentId: null }
    expect(() => api().saveCategory({ ...category, color: exam })).toThrow('RESERVED_COLOR')
    expect(() => api().saveCategory({ ...category, color: '#c23a2c' })).toThrow('RESERVED_COLOR')
    api().saveCategory({ ...category, color: '#22aa22' })
    expect(() => api().setSettings({ schoolColors: { exam: '#22aa22', work: workColor } })).toThrow('RESERVED_COLOR')
  })
})

describe('upgrade and backup', () => {
  it('upgrades a version 3 journal and keeps a copy of it', () => {
    const file = join(dir, 'old.db')
    const old = new DatabaseSync(file)
    old.exec(MIGRATIONS[0])
    old.exec(MIGRATIONS[1])
    old.exec("PRAGMA user_version = 2; INSERT INTO items (type, title) VALUES ('movie', 'Kept')")
    old.close()
    db.close()
    db = openDatabase(file)
    expect(api().load().items[0].title).toBe('Kept')
    expect(api().load().meals).toEqual([])
    expect(existsSync(`${file}.v2.bak`)).toBe(true)
  })

  it('includes meal and memory pictures', async () => {
    const pictures = ['11111111-1111-1111-1111-111111111111.png', '22222222-2222-2222-2222-222222222222.png']
    for (const name of pictures) writeFileSync(join(dir, name), name)
    api().saveRecord('meal', { id: 0, name: 'Soup', picture: pictures[0] })
    api().saveRecord('memory', { id: 0, title: 'Beach', pictures: [pictures[1]] })
    expect(usedImages(db).sort()).toEqual(pictures)

    const file = join(dir, 'backup.json')
    await writeBackup(db, dir, file)
    for (const name of pictures) unlinkSync(join(dir, name))
    api().deleteRecord('meal', 1)
    await readBackup(db, dir, file)
    expect(api().load().meals[0].name).toBe('Soup')
    expect(api().load().memories[0].pictures).toEqual([pictures[1]])
    expect(pictures.every((name) => existsSync(join(dir, name)))).toBe(true)
  })
})

describe('bookmarks', () => {
  const sections = (order: string[]) => groupLayout({ groups: [], order }).map((g) => `${g.id}:${g.sections.join(',')}`)

  it('carries the old order over into the groups', () => {
    expect(sections([])[0]).toBe('planning:calendar,mood,cleaning')
    expect(sections(['music', 'calendar', 'mood', 'cleaning', 'cinema', 'library'])).toEqual([
      'collections:music,cinema,library,meals',
      'school:school',
      'planning:calendar,mood,cleaning',
      'writing:brain,notes,victories,memories'
    ])
  })
  it('keeps moved sections and adds new ones to their group', () => {
    const groups = groupLayout({ order: [], groups: [{ id: 'writing', sections: ['music', 'gone'] }] })
    expect(groups[0]).toEqual({ id: 'writing', sections: ['music', 'brain', 'notes', 'victories', 'memories'] })
    expect(groups.find((g) => g.id === 'collections')!.sections).toEqual(['cinema', 'library', 'meals'])
  })
})

describe('course categories and ordering', () => {
  const own = () => api().load().categories.filter((c) => c.courseId)

  it('gives each course a category of its own color, which follows it', () => {
    const english = api().saveRecord('course', { id: 0, name: 'English' })
    api().saveRecord('course', { id: 0, name: 'Maths' })
    const [first, second] = own()
    expect(first.color).not.toBe(second.color)

    api().saveRecord('course', { id: english, name: 'Anglais', color: '#112233' })
    expect(own().find((c) => c.courseId === english)).toMatchObject({ name: 'Anglais', color: '#112233' })
    expect(() => api().saveRecord('course', { id: english, color: '#c0392b' })).toThrow('RESERVED_COLOR')

    api().deleteRecord('course', english)
    expect(own().map((c) => c.name)).toEqual(['Maths'])
  })

  it('mixes courses and categories in the order chosen by hand, new ones going last', () => {
    const english = api().saveRecord('course', { id: 0, name: 'english' })
    const art = api().saveRecord('course', { id: 0, name: 'Art' })
    const home = api().saveCategory({ id: 0, name: 'Home', color: '#112233', parentId: null })
    const names = () => api().load().categories.map((c) => c.name)
    const courses = () => api().load().courses.map((c) => c.name)
    expect(names()).toEqual(['Art', 'english', 'Home'])

    const id = (course: number) => own().find((c) => c.courseId === course)!.id
    api().reorder('categories', [id(english), home, id(art)])
    api().saveCategory({ id: 0, name: 'Gym', color: '#112233', parentId: null })
    expect(names()).toEqual(['english', 'Home', 'Art', 'Gym'])
    expect(courses()).toEqual(['english', 'Art'])
    expect(() => api().reorder('items' as never, [1])).toThrow('Unknown list')
  })

  it('deletes the events of a deleted course', () => {
    const course = api().saveRecord('course', { id: 0, name: 'English' })
    const event = { id: 0, title: 'Club', date: '2027-02-01', time: '', categoryId: own()[0].id, notes: '', repeat: 'weekly' as const, repeatInterval: 1, repeatUnit: 'week' as const, repeatUntil: '' }
    api().saveEvent(event)
    api().deleteRecord('course', course)
    expect(api().load().events).toEqual([])
  })

  it('restores courses with their categories, also from a backup made before them', async () => {
    const id = api().saveRecord('course', { id: 0, name: 'English' })
    api().reorder('categories', [own().find((c) => c.courseId === id)!.id])
    const file = join(dir, 'backup.json')
    await writeBackup(db, dir, file)
    await readBackup(db, dir, file)
    expect(own().map((c) => c.name)).toEqual(['English'])

    writeFileSync(file, JSON.stringify({ app: 'my-journal', version: 3, tables: { courses: [{ id: 7, name: 'Old' }] }, covers: {} }))
    await readBackup(db, dir, file)
    expect(own()).toMatchObject([{ name: 'Old', courseId: 7 }])
  })
})
