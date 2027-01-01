/** Firebase accounts and Firestore through their web addresses, without the SDK. */
import { FIREBASE } from './config'
import { split, RemoteError, type Head, type Remote, type Session, type Upload } from './remote'

async function request(url: string, init: RequestInit = {}) {
  let response: Response
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) })
  } catch {
    throw new RemoteError('offline')
  }
  const body = await response.json().catch(() => ({}))
  return { status: response.status, ok: response.ok, body }
}

const json = (body: unknown, token?: string): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
  body: JSON.stringify(body)
})

// Accounts. Errors keep Firebase's own code, such as EMAIL_EXISTS, for the page to explain.

async function account(action: string, body: object) {
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:${action}?key=${FIREBASE.apiKey}`
  const { ok, body: answer } = await request(url, json(body))
  if (!ok) throw new RemoteError(String(answer.error?.message ?? 'server').split(' ')[0])
  return answer
}

const session = (a: any): Session => ({
  uid: a.localId,
  email: a.email,
  idToken: a.idToken,
  refreshToken: a.refreshToken,
  expires: Date.now() + Number(a.expiresIn) * 1000
})

export const signUp = async (email: string, password: string) => session(await account('signUp', { email, password, returnSecureToken: true }))
export const signIn = async (email: string, password: string) =>
  session(await account('signInWithPassword', { email, password, returnSecureToken: true }))
export const resetPassword = async (email: string) => void (await account('sendOobCode', { requestType: 'PASSWORD_RESET', email }))
export const deleteAccount = async (idToken: string) => void (await account('delete', { idToken }))

export async function refresh(old: Session): Promise<Session> {
  const url = `https://securetoken.googleapis.com/v1/token?key=${FIREBASE.apiKey}`
  const { ok, status, body } = await request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: old.refreshToken }).toString()
  })
  if (!ok) throw new RemoteError(status < 500 ? 'signedOut' : 'server')
  return { ...old, idToken: body.id_token, refreshToken: body.refresh_token, expires: Date.now() + Number(body.expires_in) * 1000 }
}

// The journal.

const text = (value: string) => ({ stringValue: value })
const integer = (value: number) => ({ integerValue: String(value) })

/** `token` gives a signed-in user's current token. */
export function firestore(uid: string, token: () => Promise<string>): Remote {
  const database = `projects/${FIREBASE.projectId}/databases/(default)/documents`
  const root = `${database}/journals/${uid}`

  async function call(path: string, body?: unknown) {
    const id = await token()
    const init = body ? json(body, id) : { headers: { Authorization: `Bearer ${id}` } }
    const answer = await request(`https://firestore.googleapis.com/v1/${path}`, init)
    if (answer.ok || (answer.status === 404 && !body)) return answer
    const status = answer.body.error?.status
    if (['FAILED_PRECONDITION', 'ALREADY_EXISTS', 'ABORTED', 'NOT_FOUND'].includes(status)) throw new RemoteError('conflict')
    if (answer.status === 429) throw new RemoteError('quota')
    throw new RemoteError(answer.status === 401 ? 'signedOut' : 'server')
  }

  const toHead = (fields: any, version: string): Head => ({
    revision: Number(fields.revision.integerValue),
    salt: fields.salt.stringValue,
    iv: fields.iv.stringValue,
    parts: Number(fields.parts.integerValue),
    updatedAt: fields.updatedAt.stringValue,
    version
  })

  return {
    async head() {
      const { status, body } = await call(root)
      return status === 404 ? null : toHead(body.fields, body.updateTime)
    },
    async read(head) {
      const parts = await Promise.all(
        Array.from({ length: head.parts }, async (_, i) => {
          const { status, body } = await call(`${root}/parts/${i}`)
          // Someone is saving at this moment: try again later.
          if (status === 404) throw new RemoteError('conflict')
          return body.fields.data.stringValue as string
        })
      )
      return parts.join('')
    },
    async write({ revision, salt, iv, data }: Upload, over) {
      const parts = split(data)
      const fields = {
        revision: integer(revision),
        salt: text(salt),
        iv: text(iv),
        parts: integer(parts.length),
        updatedAt: text(new Date().toISOString())
      }
      const writes: object[] = [
        { update: { name: root, fields }, currentDocument: over ? { updateTime: over.version } : { exists: false } },
        ...parts.map((part, i) => ({ update: { name: `${root}/parts/${i}`, fields: { data: text(part) } } }))
      ]
      for (let i = parts.length; i < (over?.parts ?? 0); i++) writes.push({ delete: `${root}/parts/${i}` })
      // All at once: a journal is never half saved.
      const { body } = await call(`${database}:commit`, { writes })
      return toHead(fields, body.writeResults[0].updateTime)
    },
    async remove() {
      const head = await this.head()
      if (!head) return
      const writes: object[] = Array.from({ length: head.parts }, (_, i) => ({ delete: `${root}/parts/${i}` }))
      writes.push({ delete: root })
      await call(`${database}:commit`, { writes })
    }
  }
}
