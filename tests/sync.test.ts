import { describe, expect, it } from 'vitest'
import { decrypt, deriveKey, encrypt, newSalt } from '../src/renderer/core/sync/crypto'
import { moved, sync, type Context, type Synced } from '../src/renderer/core/sync/engine'
import { PART, RemoteError, split, type Head, type Remote } from '../src/renderer/core/sync/remote'

const salt = newSalt()
const key = await deriveKey('a long passphrase', salt)

/** An online service kept in memory, with the same rule against overwriting unseen changes. */
function server() {
  let head: Head | null = null
  let data = ''
  let writes = 0
  const remote: Remote = {
    head: async () => head,
    read: async () => data,
    async write(upload, over) {
      if ((over?.version ?? null) !== (head?.version ?? null)) throw new RemoteError('conflict')
      data = upload.data
      head = { revision: upload.revision, salt: upload.salt, iv: upload.iv, parts: 1, updatedAt: '2027-01-01T10:00:00Z', version: String(++writes) }
      return head
    },
    async remove() {
      head = null
    }
  }
  return { remote, head: () => head, data: () => data }
}

const journal = (titles: string[], version = 3) => JSON.stringify({ version, tables: { items: titles.map((title) => ({ title })) } })

function device(remote: Remote, titles: string[] = []) {
  let text = journal(titles)
  let synced: Synced = { salt, revision: null, hash: null, at: null }
  const copies: string[] = []
  let busy = false
  const context = (): Context => ({
    local: {
      snapshot: async () => text,
      async apply(data, keepCopy) {
        if (keepCopy) copies.push(text)
        text = data
      }
    },
    remote,
    key,
    synced,
    save: (next) => (synced = next),
    canApply: () => !busy
  })
  return {
    sync: (keep?: 'device' | 'online') => sync(context(), keep),
    write: (...next: string[]) => (text = journal(next)),
    titles: () => JSON.parse(text).tables.items.map((i: { title: string }) => i.title),
    type: (value: boolean) => (busy = value),
    raw: (value: string) => (text = value),
    copies
  }
}

describe('locking the journal', () => {
  it('opens with the same passphrase only', async () => {
    const { iv, data } = await encrypt(key, 'Amélie 😄'.repeat(100))
    expect(atob(data)).not.toContain('Am')
    expect(await decrypt(key, iv, data)).toBe('Amélie 😄'.repeat(100))
    await expect(decrypt(await deriveKey('another passphrase', salt), iv, data)).rejects.toThrow()
  })
  it('cuts a large journal into pieces, up to a limit', () => {
    expect(split('x'.repeat(PART + 1)).map((p) => p.length)).toEqual([PART, 1])
    expect(() => split('x'.repeat(PART * 6 + 1))).toThrow('tooBig')
  })
})

describe('keeping two devices the same', () => {
  it('uploads, then brings a new device up to date, then follows changes', async () => {
    const online = server()
    const computer = device(online.remote, ['Alien'])
    const phone = device(online.remote)
    await computer.sync()
    expect(online.data()).not.toContain('Alien')
    expect(await phone.sync()).toEqual({ kind: 'done', pulled: true })
    expect(phone.titles()).toEqual(['Alien'])
    phone.write('Alien', 'Amélie')
    await phone.sync()
    await computer.sync()
    expect(computer.titles()).toEqual(['Alien', 'Amélie'])
    expect(online.head()!.revision).toBe(2)
    await computer.sync()
    expect(online.head()!.revision).toBe(2)
  })

  it('asks when both have changed, and does what was answered', async () => {
    const online = server()
    const computer = device(online.remote, ['Alien'])
    const phone = device(online.remote, ['Heat'])
    await computer.sync()
    // Two journals that both have something in them.
    expect((await phone.sync()).kind).toBe('conflict')
    expect(phone.titles()).toEqual(['Heat'])
    phone.type(true)
    await phone.sync('online')
    expect(phone.titles()).toEqual(['Alien'])
    expect(phone.copies).toHaveLength(1)

    computer.write('Alien', 'Up')
    phone.write('Alien', 'Jaws')
    await computer.sync()
    expect((await phone.sync()).kind).toBe('conflict')
    await phone.sync('device')
    phone.type(false)
    await computer.sync()
    expect(computer.titles()).toEqual(['Alien', 'Jaws'])
  })

  it('notices what another device saved', async () => {
    const online = server()
    const synced: Synced = { salt, revision: null, hash: null, at: null }
    expect(moved(online.head(), synced)).toBe(false)
    await device(online.remote, ['Alien']).sync()
    expect(moved(online.head(), synced)).toBe(true)
    expect(moved(online.head(), { ...synced, revision: 1 })).toBe(false)
    expect(moved(null, { ...synced, revision: 1 })).toBe(true)
  })

  it('does not change the pages while something is being typed', async () => {
    const online = server()
    await device(online.remote, ['Alien']).sync()
    const phone = device(online.remote)
    phone.type(true)
    expect((await phone.sync()).kind).toBe('later')
    expect(phone.titles()).toEqual([])
  })

  it('leaves the device alone when it cannot read what is online', async () => {
    const online = server()
    await device(online.remote, ['Alien']).sync()
    const phone = device(online.remote)
    phone.raw(journal([], 2))
    expect((await phone.sync()).kind).toBe('update')
    expect(phone.titles()).toEqual([])

    const offline: Remote = { ...online.remote, head: async () => Promise.reject(new RemoteError('offline')) }
    await expect(device(offline, ['Heat']).sync()).rejects.toThrow('offline')
  })
})
