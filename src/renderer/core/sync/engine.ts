/**
 * Keeps this device's journal and the online one the same. The journal on the device stays the
 * real one; the online copy is the whole journal, locked, and replaced as a whole.
 */
import { decrypt, encrypt, hash } from './crypto'
import { RemoteError, type Head, type Remote } from './remote'

/** What was true the last time both were the same. */
export interface Synced {
  salt: string
  revision: number | null
  hash: string | null
  at: string | null
}

export interface Local {
  snapshot(): Promise<string>
  apply(data: string, keepCopy: boolean): Promise<void>
}

export type Outcome =
  | { kind: 'done'; pulled: boolean }
  | { kind: 'conflict'; updatedAt: string }
  /** The online journal is locked with another passphrase than the one this device knows. */
  | { kind: 'passphrase' }
  | { kind: 'update' }
  /** The online journal this device knew was deleted from elsewhere. */
  | { kind: 'gone' }
  /** Something newer is online, but now is not the moment to change the pages. */
  | { kind: 'later' }

/** Tables that are empty until the person writes something. */
const WRITTEN = ['items', 'events', 'tasks', 'marks', 'categories', 'courses', 'links', 'thoughts', 'victories', 'memories', 'meals', 'notes']

export function untouched(snapshot: string) {
  const { tables } = JSON.parse(snapshot)
  return WRITTEN.every((table) => !tables[table]?.length)
}

export interface Context {
  local: Local
  remote: Remote
  key: CryptoKey
  synced: Synced
  save(synced: Synced): void
  /** False while something is being typed. */
  canApply(): boolean
}

/** Whether what is online is no longer what this device last saw. */
export const moved = (head: Pick<Head, 'revision' | 'salt'> | null, synced: Synced) =>
  head ? head.revision !== synced.revision || head.salt !== synced.salt : synced.revision !== null

/** `keep` answers a conflict. */
export async function sync(context: Context, keep?: 'device' | 'online'): Promise<Outcome> {
  const { local, remote, key, synced } = context
  const head = await remote.head()
  const mine = await local.snapshot()
  const changed = (await hash(mine)) !== synced.hash

  async function push(over: Head | null): Promise<Outcome> {
    const { iv, data } = await encrypt(key, mine)
    const revision = (over?.revision ?? synced.revision ?? 0) + 1
    const written = await remote.write({ revision, salt: synced.salt, iv, data }, over)
    context.save({ salt: synced.salt, revision, hash: await hash(mine), at: written.updatedAt })
    return { kind: 'done', pulled: false }
  }

  async function pull(over: Head, keepCopy: boolean): Promise<Outcome> {
    const data = await remote.read(over)
    let theirs: string
    try {
      theirs = await decrypt(key, over.iv, data)
    } catch {
      // Pieces of two different saves do not open either: only an unchanged journal means another passphrase.
      return (await remote.head())?.version === over.version ? { kind: 'passphrase' } : { kind: 'later' }
    }
    if (JSON.parse(theirs).version > JSON.parse(mine).version) return { kind: 'update' }
    // Reading took a while: what was written meanwhile must not be lost.
    // An answer to the question about the conflict comes from a dialog, which must not stand in its way.
    if ((keep !== 'online' && !context.canApply()) || (await local.snapshot()) !== mine) return { kind: 'later' }
    await local.apply(theirs, keepCopy)
    context.save({ salt: over.salt, revision: over.revision, hash: await hash(await local.snapshot()), at: over.updatedAt })
    return { kind: 'done', pulled: true }
  }

  // Saving again would undo the deletion.
  if (!head) return synced.revision === null ? push(null) : { kind: 'gone' }
  if (head.salt !== synced.salt) return { kind: 'passphrase' }
  if (keep === 'device') return push(head)
  if (keep === 'online') return pull(head, true)
  if (head.revision === synced.revision) {
    if (changed) return push(head)
    return { kind: 'done', pulled: false }
  }
  // Something else was saved online. A new journal with nothing in it has nothing to lose.
  if (synced.revision === null ? untouched(mine) : !changed) return pull(head, synced.revision === null)
  return { kind: 'conflict', updatedAt: head.updatedAt }
}

export { RemoteError }
