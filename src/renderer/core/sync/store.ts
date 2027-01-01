/** The signed-in account and the sync's state, for the pages to show and change. */
import { useSyncExternalStore } from 'react'
import { api } from '../store'
import { configured } from './config'
import { decrypt, deriveKey, newSalt } from './crypto'
import { moved, sync, type Outcome, type Synced } from './engine'
import * as firebase from './firebase'
import type { Seen } from './live'
import { RemoteError, type Session } from './remote'

interface Saved {
  session: Session
  synced: Synced | null
}

export interface SyncState {
  email: string | null
  /** Signed in but without the passphrase. */
  locked: boolean
  busy: boolean
  at: string | null
  /** A translation key under `sync.problem_`. */
  problem: string | null
  conflict: string | null
}

const SAVED = 'journal-sync'
const read = (): Saved | null => {
  try {
    return JSON.parse(localStorage.getItem(SAVED) ?? 'null')
  } catch {
    return null
  }
}
const write = (saved: Saved | null) => {
  if (saved) localStorage.setItem(SAVED, JSON.stringify(saved))
  else localStorage.removeItem(SAVED)
}

// The key lives in IndexedDB, which can hold it without ever showing its bytes.
function keys<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open('journal-sync', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('keys')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const transaction = open.result.transaction('keys', mode)
      const request = act(transaction.objectStore('keys'))
      transaction.oncomplete = () => {
        open.result.close()
        resolve(request.result)
      }
      transaction.onerror = () => reject(transaction.error)
    }
  })
}
const loadKey = () => keys<CryptoKey | undefined>('readonly', (s) => s.get('journal'))
const saveKey = (key: CryptoKey) => keys('readwrite', (s) => s.put(key, 'journal'))
const dropKey = () => keys('readwrite', (s) => s.delete('journal'))

let state: SyncState = {
  email: read()?.session.email ?? null,
  locked: Boolean(read()) && !read()?.synced,
  busy: false,
  at: read()?.synced?.at ?? null,
  problem: null,
  conflict: null
}
const listeners = new Set<() => void>()
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
  watch()
}
export const useSync = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state
  )

/** What the book does around a sync. */
export const page = {
  canApply: () => !document.querySelector('dialog[open]') && !document.activeElement?.matches('input, textarea, select'),
  pulled: async () => {}
}

async function token() {
  const saved = read()
  if (!saved) throw new RemoteError('signedOut')
  if (saved.session.expires - Date.now() > 60_000) return saved.session.idToken
  const session = await firebase.refresh(saved.session)
  write({ ...saved, session })
  return session.idToken
}
const remote = () => firebase.firestore(read()!.session.uid, token)

// One thing at a time: two syncs at once would see each other as someone else.
let queue: Promise<unknown> = Promise.resolve()
const queued = <T>(task: () => Promise<T>) => {
  const result = queue.then(task, task)
  queue = result.catch(() => {})
  return result
}

const problemOf = (error: unknown) => (error instanceof RemoteError ? error.problem : 'server')

export function syncNow(keep?: 'device' | 'online') {
  return queued(async () => {
    const saved = read()
    if (!configured() || !saved?.synced) return
    const key = await loadKey()
    if (!key) return set({ locked: true })
    set({ busy: true })
    try {
      const outcome: Outcome = await sync(
        {
          local: { snapshot: () => api.snapshot(), apply: (data, keepCopy) => api.applySnapshot(data, keepCopy) },
          remote: remote(),
          key,
          synced: saved.synced,
          save: (synced) => write({ ...read()!, synced }),
          canApply: page.canApply
        },
        keep
      )
      if (outcome.kind === 'later') syncSoon(30_000)
      if (outcome.kind === 'passphrase' || outcome.kind === 'gone') write({ ...read()!, synced: null })
      if (outcome.kind === 'gone') await dropKey()
      set({
        busy: false,
        at: read()?.synced?.at ?? null,
        locked: outcome.kind === 'passphrase' || outcome.kind === 'gone',
        problem: outcome.kind === 'update' || outcome.kind === 'gone' ? outcome.kind : null,
        conflict: outcome.kind === 'conflict' ? outcome.updatedAt : null
      })
      if (outcome.kind === 'done' && outcome.pulled) await page.pulled()
    } catch (error) {
      // Nothing is lost: the journal is on the device, and the next sync tries again.
      const problem = problemOf(error)
      set({ busy: false, problem: problem === 'conflict' ? null : problem })
    }
  })
}

let timer: number | undefined
// What was last heard from online and not yet looked at.
let heard: Seen | undefined
let retry: number | undefined

async function catchUp() {
  window.clearTimeout(retry)
  // A save from here is also heard: wait until it is noted.
  await queue
  const synced = read()?.synced
  if (heard === undefined || !synced || !moved(heard, synced)) return
  // Looking again costs nothing; downloading while the pages cannot change would.
  if (!page.canApply()) {
    retry = window.setTimeout(() => void catchUp(), 2000)
    return
  }
  heard = undefined
  await syncNow()
}

let live: { uid: string; stop: Promise<() => void> } | null = null

/** Listens for other devices' saves for as long as this one keeps the online journal. */
export function watch() {
  const saved = read()
  const uid = configured() && saved?.synced ? saved.session.uid : null
  if (uid === (live?.uid ?? null)) return
  void live?.stop.then((stop) => stop())
  heard = undefined
  live = null
  if (!uid) return
  // Loaded only for those who use the online journal.
  const stop = import('./live').then(({ listen }) =>
    listen(
      uid,
      token,
      (head) => {
        heard = head
        void catchUp()
      },
      // The next sync tries to listen again.
      () => (live = null)
    )
  )
  live = { uid, stop }
  stop.catch(() => (live = null))
}

/** Saves online a little after the last change. */
export function syncSoon(wait = 2000) {
  if (!configured() || !read()?.synced) return
  window.clearTimeout(timer)
  timer = window.setTimeout(() => void syncNow(), wait)
}

export async function signIn(email: string, password: string, create: boolean) {
  const session = await (create ? firebase.signUp : firebase.signIn)(email, password)
  write({ session, synced: null })
  await dropKey()
  set({ email: session.email, locked: true, at: null, problem: null, conflict: null })
}

/** Whether there is already an online journal, whose passphrase must then be given. */
export const hasOnline = async () => Boolean(await remote().head())

export async function unlock(passphrase: string) {
  const head = await remote().head()
  const salt = head?.salt ?? newSalt()
  const key = await deriveKey(passphrase, salt)
  if (head) {
    const data = await remote().read(head)
    await decrypt(key, head.iv, data).catch(() => {
      throw new RemoteError('WRONG_PASSPHRASE')
    })
  }
  await saveKey(key)
  write({ ...read()!, synced: { salt, revision: null, hash: null, at: null } })
  set({ locked: false, problem: null })
}

export const resetPassword = firebase.resetPassword

/** Goes back to keeping everything on this device. The online copy stays. */
export function signOut() {
  return queued(async () => {
    window.clearTimeout(timer)
    write(null)
    await dropKey()
    set({ email: null, locked: false, at: null, problem: null, conflict: null })
  })
}

export async function deleteOnline(password: string) {
  await queued(async () => {
    const saved = read()
    if (!saved) throw new RemoteError('signedOut')
    // Firebase only deletes an account that signed in moments ago. Signing in first also means
    // that nothing is erased unless the account can be erased too.
    const session = await firebase.signIn(saved.session.email, password)
    write({ ...saved, session })
    window.clearTimeout(timer)
    await remote().remove()
    await firebase.deleteAccount(session.idToken)
  })
  await signOut()
}
