import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Language } from '../../../shared/types'
import { api } from '../../core/api'
import { Modal } from '../../core/Modal'

export function SettingsPage() {
  const { t, i18n } = useTranslation()
  const [key, setKey] = useState('')
  const [message, setMessage] = useState('')
  const [confirming, setConfirming] = useState(false)
  useEffect(() => void api.getSettings().then((s) => setKey(s.tmdbKey)), [])

  const setLanguage = async (language: Language) => {
    await api.setSettings({ language })
    await i18n.changeLanguage(language)
  }

  return (
    <>
      <header className="page-header"><h1>{t('nav.settings')}</h1></header>
      <div className="settings">
        <section className="panel">
          <h2>{t('settings.language')}</h2>
          <div className="segmented">
            {(['en', 'fr'] as const).map((l) => (
              <button key={l} className={i18n.language === l ? 'active' : ''} onClick={() => void setLanguage(l)}>
                {l === 'en' ? 'English' : 'Français'}
              </button>
            ))}
          </div>
        </section>
        <section className="panel">
          <h2>{t('settings.tmdbKey')}</h2>
          <p className="hint">{t('settings.tmdbHelp')}</p>
          <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">themoviedb.org</a>
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} onBlur={() => void api.setSettings({ tmdbKey: key.trim() })} />
        </section>
        <section className="panel">
          <h2>{t('settings.backup')}</h2>
          <p className="hint">{t('settings.backupHelp')}</p>
          <div className="row">
            <button onClick={() => void api.exportBackup().then((ok) => ok && setMessage(t('settings.exported')))}>
              {t('settings.export')}
            </button>
            <button onClick={() => setConfirming(true)}>{t('settings.import')}</button>
          </div>
          {message && <p>{message}</p>}
        </section>
      </div>
      {confirming && (
        <Modal title={t('settings.import')} onClose={() => setConfirming(false)}>
          <p>{t('settings.importWarning')}</p>
          <div className="actions">
            <button onClick={() => setConfirming(false)}>{t('common.cancel')}</button>
            <button
              className="danger"
              onClick={() => {
                setConfirming(false)
                void api.importBackup().then((ok) => ok && location.reload())
              }}
            >
              {t('settings.chooseFile')}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
