/** What a damaged or hostile file, or bad timing, must not be able to do. */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApi } from '../src/main/api'
import { openDatabase } from '../src/main/db'
import { deriveKey, encrypt, newSalt } from '../src/renderer/core/sync/crypto'
import { sync, type Context, type Synced } from '../src/renderer/core/sync/engine'
import type { Head, Remote } from '../src/renderer/core/sync/remote'
import { isProgram } from '../src/shared/files'
import { fits } from '../src/shared/progress'

let dir: string
let db: ReturnType<typeof openDatabase>
const api = () =>
  createApi(db, {
    coverDir: dir, locale: 'en-CA', pickImage: async () => null, exportBackup: async () => false,
    importBackup: async () => false, pickFiles: async () => [], openFile: async () => {}, showFile: () => {},
    openExternal: async () => {}
  })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'journal-'))
  db = openDatabase(join(dir, 'journal.db'))
})
afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

const backup = (tables: object, extra: object = {}) =>
  JSON.stringify({ app: 'my-journal', version: 3, tables, covers: {}, ...extra })

describe('files that would run', () => {
  it.each([
    'a.msix', 'a.msixbundle', 'a.appx', 'a.appinstaller', 'a.msu', 'a.chm', 'a.xll', 'a.diagcab', 'a.scf',
    'a.settingcontent-ms', 'a.library-ms', 'a.search-ms', 'a.pyz', 'a.pyzw', 'a.wsc', 'a.sct', 'a.psd1',
    'a.apk', 'a.fileloc', 'a.inetloc', 'a.mpkg', 'a.csh', 'a.ksh', 'C:\\a\\run.exe::$DATA'
  ])('only shows %s in its folder', (path) => expect(isProgram(path)).toBe(true))

  it.each(['C:\\school\\essay.docx', '/home/a/notes.pdf', 'D:\\photo.JPG', 'C:\\a.b\\slides.pptx'])(
    'still opens %s',
    (path) => expect(isProgram(path)).toBe(false)
  )
})

describe('a damaged or hostile backup', () => {
  it.each([
    ['a setting that is not JSON', backup({ settings: [{ key: 'theme', value: '{oops' }] })],
    ['pictures that are not a list', backup({ memories: [{ id: 1, title: 'm', pictures: '{oops' }] })],
    ['months that are not a list', backup({ tasks: [{ id: 1, name: 't', frequency: 'daily', months: 'x', start_date: '2027-01-01' }] })],
    ['a date that is not one', backup({ victories: [{ id: 1, title: 'v', date: 'soon' }] })],
    ['no version', JSON.stringify({ app: 'my-journal', tables: {}, covers: {} })]
  ])('with %s is refused, and nothing changes', async (_, text) => {
    api().saveRecord('victory', { id: 0, title: 'Kept', date: '2027-01-01' })
    await expect(api().applySnapshot(text, false)).rejects.toThrow()
    expect(api().load().victories.map((v) => v.title)).toEqual(['Kept'])
  })

  it('cannot make the journal load a picture from elsewhere', async () => {
    const url = 'https://tracker.example/pixel.png'
    await api().applySnapshot(
      backup({
        items: [{ id: 1, type: 'movie', title: 'f', cover: url }],
        meals: [{ id: 1, name: 'm', picture: url }],
        memories: [{ id: 1, title: 'm', pictures: JSON.stringify([url, '../journal.db']) }],
        decorations: [{ id: 1, kind: 'image', content: url, x: 0, y: 0, w: 1, h: 1 }]
      }),
      false
    )
    const journal = api().load()
    expect([journal.items[0].cover, journal.meals[0].picture, journal.decorations[0]?.content ?? '']).toEqual(['', '', ''])
    expect(journal.memories[0].pictures).toEqual([])
  })

  it('that is already inside the journal does not stop it from opening', () => {
    db.prepare("INSERT INTO settings VALUES ('theme', '{oops')").run()
    db.prepare("INSERT INTO memories (title, pictures) VALUES ('m', '{oops')").run()
    expect(api().load().settings.theme.paper).toBe('#fdeef1')
    expect(api().load().memories[0].pictures).toEqual([])
  })
})

describe('shares of a piece of work', () => {
  it('can add up to exactly 100 with decimals', () => {
    const todos = [33.4, 33.3].map((percent, id) => ({ id: id + 1, percent, done: false }))
    expect(fits(todos, 0, 33.3)).toBe(true)
    const uneven = [0.2, 83.9].map((percent, id) => ({ id: id + 1, percent, done: false }))
    expect(fits(uneven, 0, 15.9)).toBe(true)
    expect(fits(uneven, 0, 16)).toBe(false)
  })
})

describe('sync with bad timing', async () => {
  const salt = newSalt()
  const key = await deriveKey('a long passphrase', salt)
  const journal = JSON.stringify({ version: 3, tables: { items: [{ title: 'Alien' }] } })
  const head = (version: string, iv: string): Head => ({ revision: 2, salt, iv, parts: 1, updatedAt: 'x', version })

  function context(remote: Remote, synced: Synced): Context {
    return {
      local: { snapshot: async () => journal, apply: async () => {} },
      remote, key, synced, save: () => {}, canApply: () => true
    }
  }

  it('does not bring back an online journal that was deleted from another device', async () => {
    let written = false
    const remote: Remote = {
      head: async () => null, read: async () => '', remove: async () => {},
      write: async () => {
        written = true
        return head('1', '')
      }
    }
    expect(await sync(context(remote, { salt, revision: 1, hash: 'old', at: null }))).toEqual({ kind: 'gone' })
    expect(written).toBe(false)
  })

  it('tries later, without asking for the passphrase, when another device saves while it reads', async () => {
    const first = await encrypt(key, journal)
    const second = await encrypt(key, journal)
    let reads = 0
    const remote: Remote = {
      // The description of the first save, then of the second; the pieces are already the second's.
      head: async () => (reads++ ? head('2', second.iv) : head('1', first.iv)),
      read: async () => second.data,
      write: async () => head('3', ''),
      remove: async () => {}
    }
    expect(await sync(context(remote, { salt, revision: null, hash: null, at: null }), 'online')).toEqual({ kind: 'later' })
  })
})
