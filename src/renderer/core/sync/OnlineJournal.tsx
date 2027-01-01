import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from '../Modal'
import { configured } from './config'
import { RemoteError } from './remote'
import * as online from './store'

const MIN_PASSPHRASE = 8

/** Turns what went wrong into a sentence. */
function useProblem() {
  const { t, i18n } = useTranslation()
  return (code: string) => (i18n.exists(`sync.problem_${code}`) ? t(`sync.problem_${code}`) : t('sync.problem_server'))
}

function SignIn({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const explain = useProblem()
  const { locked, email: signedIn } = online.useSync()
  const [email, setEmail] = useState(signedIn ?? '')
  const [password, setPassword] = useState('')
  const [passphrase, setPassphrase] = useState('')
  const [again, setAgain] = useState('')
  const [existing, setExisting] = useState<boolean | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const attempt = async (action: () => Promise<void>) => {
    setBusy(true)
    setMessage('')
    try {
      await action()
    } catch (error) {
      setMessage(explain(error instanceof RemoteError ? error.problem : 'server'))
    }
    setBusy(false)
  }

  // Once signed in, the passphrase: a new one, or the one the online journal already has.
  if (locked) {
    if (existing === null && !busy && !message) void attempt(async () => setExisting(await online.hasOnline()))
    const submit = (event: FormEvent) => {
      event.preventDefault()
      if (!existing && passphrase.length < MIN_PASSPHRASE) return setMessage(t('sync.passphraseShort', { count: MIN_PASSPHRASE }))
      if (!existing && passphrase !== again) return setMessage(t('sync.passphraseDifferent'))
      void attempt(async () => {
        await online.unlock(passphrase)
        onClose()
        // After the dialog has gone: pages are not changed under an open one.
        window.setTimeout(() => void online.syncNow(), 100)
      })
    }
    return (
      <Modal title={t('sync.passphrase')} onClose={onClose}>
        <form onSubmit={submit}>
          <p>{t(existing ? 'sync.passphraseEnter' : 'sync.passphraseNew')}</p>
          {!existing && <p className="warning">{t('sync.passphraseWarning')}</p>}
          <label>
            {t('sync.passphrase')}
            <input type="password" autoFocus required value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
          </label>
          {!existing && (
            <label>
              {t('sync.passphraseAgain')}
              <input type="password" required value={again} onChange={(e) => setAgain(e.target.value)} />
            </label>
          )}
          {message && <p className="warning" role="alert">{message}</p>}
          <div className="actions">
            <button type="button" onClick={() => void online.signOut().then(onClose)}>{t('sync.signOut')}</button>
            <button className="primary" disabled={busy || existing === null}>{t('sync.start')}</button>
          </div>
        </form>
      </Modal>
    )
  }

  const enter = (create: boolean) => attempt(() => online.signIn(email.trim(), password, create))
  return (
    <Modal title={t('sync.title')} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void enter(false)
        }}
      >
        <p className="hint">{t('sync.what')}</p>
        <label>
          {t('sync.email')}
          <input type="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          {t('sync.password')}
          <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button
          type="button"
          className="link"
          disabled={busy || !email}
          onClick={() =>
            void attempt(async () => {
              await online.resetPassword(email.trim())
              setMessage(t('sync.resetSent'))
            })
          }
        >
          {t('sync.forgot')}
        </button>
        {message && <p className="warning" role="alert">{message}</p>}
        <p className="hint">
          {t('sync.consent')}{' '}
          <a href="https://github.com/ZachLEws/my-journal/blob/main/PRIVACY.md" target="_blank" rel="noreferrer">{t('about.privacy')}</a>
        </p>
        <div className="actions">
          <button type="button" disabled={busy || !email || password.length < 6} onClick={() => void enter(true)}>{t('sync.create')}</button>
          <button className="primary" disabled={busy}>{t('sync.signIn')}</button>
        </div>
      </form>
    </Modal>
  )
}

/** The choice between keeping the journal here only, and online too. */
export function OnlineJournal() {
  const { t, i18n } = useTranslation()
  const explain = useProblem()
  const state = online.useSync()
  const [signingIn, setSigningIn] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [message, setMessage] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  if (!configured()) return null

  const closeDelete = () => {
    setDeleting(false)
    setPassword('')
    setMessage('')
  }
  const erase = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      await online.deleteOnline(password)
      closeDelete()
    } catch (error) {
      setMessage(explain(error instanceof RemoteError ? error.problem : 'server'))
    }
    setBusy(false)
  }

  return (
    <>
      <h2>{t('sync.title')}</h2>
      <div className="segmented">
        <button className={state.email ? '' : 'active'} onClick={() => state.email && void online.signOut()}>{t('sync.local')}</button>
        <button className={state.email ? 'active' : ''} onClick={() => !state.email && setSigningIn(true)}>{t('sync.online')}</button>
      </div>
      {!state.email && <p className="hint">{t('sync.localHelp')}</p>}
      {state.email && (
        <>
          <p className="hint">{state.email}</p>
          {state.locked ? (
            <button className="primary" onClick={() => setSigningIn(true)}>{t('sync.passphraseEnterButton')}</button>
          ) : (
            <>
              <p className="hint">
                {state.busy ? t('sync.busy') : state.at && t('sync.at', { when: new Date(state.at).toLocaleString(i18n.language) })}
              </p>
              <button disabled={state.busy} onClick={() => void online.syncNow()}>{t('sync.now')}</button>
            </>
          )}
          {state.problem && <p className="warning" role="alert">{explain(state.problem)}</p>}
          <button className="link danger" onClick={() => setDeleting(true)}>{t('sync.delete')}</button>
        </>
      )}
      {signingIn && <SignIn onClose={() => setSigningIn(false)} />}
      {deleting && (
        <Modal title={t('sync.delete')} onClose={closeDelete}>
          <form onSubmit={(event) => void erase(event)}>
            <p>{t('sync.deleteWarning')}</p>
            <label>
              {t('sync.password')}
              <input type="password" autoFocus required value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {message && <p className="warning" role="alert">{message}</p>}
            <div className="actions">
              <button type="button" onClick={closeDelete}>{t('common.cancel')}</button>
              <button className="danger" disabled={busy}>{t('common.delete')}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}

/** Asked wherever you are in the book, when both journals changed. */
export function ConflictPrompt() {
  const { t, i18n } = useTranslation()
  const { conflict } = online.useSync()
  const [later, setLater] = useState<string | null>(null)
  if (!conflict || conflict === later) return null
  return (
    <Modal title={t('sync.conflictTitle')} onClose={() => setLater(conflict)}>
      <p>{t('sync.conflict', { when: new Date(conflict).toLocaleString(i18n.language) })}</p>
      <div className="actions">
        <button onClick={() => void online.syncNow('device')}>{t('sync.keepDevice')}</button>
        <button onClick={() => void online.syncNow('online')}>{t('sync.keepOnline')}</button>
      </div>
    </Modal>
  )
}
