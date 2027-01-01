/** What the sync needs from the online service. */

export interface Session {
  uid: string
  email: string
  idToken: string
  refreshToken: string
  /** When the token stops working, in milliseconds. */
  expires: number
}

/** The description of the online journal. */
export interface Head {
  revision: number
  salt: string
  iv: string
  parts: number
  updatedAt: string
  /** Changes with every write, so that nobody overwrites what they have not seen. */
  version: string
}

export interface Upload {
  revision: number
  salt: string
  iv: string
  data: string
}

export type Problem = 'offline' | 'conflict' | 'signedOut' | 'quota' | 'tooBig' | 'server'

export class RemoteError extends Error {
  constructor(readonly problem: Problem | string) {
    super(problem)
  }
}

export interface Remote {
  head(): Promise<Head | null>
  read(head: Head): Promise<string>
  /** `over` is the journal being replaced, or null when there should be none. Returns the new head. */
  write(upload: Upload, over: Head | null): Promise<Head>
  remove(): Promise<void>
}

/** A Firestore document holds under 1 MiB, so a journal is cut into pieces. */
export const PART = 900_000
export const MAX_PARTS = 6

export function split(data: string) {
  const parts: string[] = []
  for (let i = 0; i < data.length; i += PART) parts.push(data.slice(i, i + PART))
  if (parts.length > MAX_PARTS) throw new RemoteError('tooBig')
  return parts
}
