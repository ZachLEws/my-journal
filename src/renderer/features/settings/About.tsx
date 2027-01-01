import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from '../../core/Modal'

const REPOSITORY = 'https://github.com/ZachLEws/my-journal'

/** Licences, privacy and the credits that the search services ask for. */
export function About() {
  const { t } = useTranslation()
  const [notices, setNotices] = useState<string | null>(null)
  const link = (path: string, label: string) => (
    <a href={`${REPOSITORY}/${path}`} target="_blank" rel="noreferrer">{label}</a>
  )
  return (
    <>
      <h2>{t('about.title')}</h2>
      <p className="hint">{t('about.licence')}</p>
      <p className="hint">
        {link('blob/main/PRIVACY.md', t('about.privacy'))} · {link('', t('about.source'))}
      </p>
      <p className="hint">{t('about.tmdb')}</p>
      <p className="hint">{t('about.search')}</p>
      {/* Held in the app itself, so it can be read without a connection. */}
      <button className="link" onClick={() => void import('../../../../THIRD-PARTY-NOTICES.txt?raw').then((m) => setNotices(m.default))}>
        {t('about.notices')}
      </button>
      {notices !== null && (
        <Modal title={t('about.notices')} onClose={() => setNotices(null)}>
          <pre className="notices">{notices}</pre>
        </Modal>
      )}
    </>
  )
}
