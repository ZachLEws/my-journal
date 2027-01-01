/**
 * Hears from Firestore the moment the online journal is saved, without asking again and again.
 * Only this uses the SDK. Signing in stays in firebase.ts: the SDK is given the token from there.
 */
import { Component, ComponentType } from '@firebase/component'
import { deleteApp, initializeApp } from 'firebase/app'
// @ts-expect-error left out of the published types, like the part of the SDK it registers
import { _registerComponent } from 'firebase/app'
import { doc, getFirestore, onSnapshot } from 'firebase/firestore'
import { FIREBASE } from './config'
import type { Head } from './remote'

let account: { uid: string; token: () => Promise<string> }

// Where Firestore looks for who is signed in. It is not a public part of the SDK, so its version is
// fixed in package.json: after an update, check that changes still arrive.
const auth = {
  getUid: () => account.uid,
  getToken: async () => ({ accessToken: await account.token() }),
  // Firestore waits to be told who it is. Another account gets another app, so once is enough.
  addAuthTokenListener: (tell: (token: string) => void) => void setTimeout(() => tell(account.uid)),
  removeAuthTokenListener: () => {}
}
_registerComponent(new Component('auth-internal' as never, () => auth as never, ComponentType.PRIVATE))

export type Seen = Pick<Head, 'revision' | 'salt'> | null

/** Calls `heard` now and after every save. Returns what stops it. */
export function listen(uid: string, token: () => Promise<string>, heard: (head: Seen) => void, failed: () => void) {
  account = { uid, token }
  const app = initializeApp(FIREBASE, `live-${Date.now()}`)
  const stop = () => void deleteApp(app)
  onSnapshot(
    doc(getFirestore(app), 'journals', uid),
    { includeMetadataChanges: true },
    (snapshot) => {
      // Only what the server says: offline, the SDK would report a journal that is not there.
      if (snapshot.metadata.fromCache) return
      const data = snapshot.data()
      heard(data ? { revision: data.revision, salt: data.salt } : null)
    },
    () => {
      stop()
      failed()
    }
  )
  return stop
}
