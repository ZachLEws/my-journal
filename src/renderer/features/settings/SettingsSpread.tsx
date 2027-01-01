import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Language } from '../../../shared/types'
import { Page } from '../../core/book/Page'
import { Modal } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { OnlineJournal } from '../../core/sync/OnlineJournal'
import { sectionName } from '../registry'
import { About } from './About'
import { ColorSettings } from './ColorSettings'

export function SettingsSpread({ spread }: { spread: number }) {
  const { t, i18n } = useTranslation()
  const { journal, set, go } = useStore()
  const [key, setKey] = useState(journal.settings.tmdbKey)
  const [message, setMessage] = useState('')
  const [confirming, setConfirming] = useState(false)

  const setLanguage = async (language: Language) => {
    await set({ language })
    await i18n.changeLanguage(language)
  }

  if (spread === 1) return <ColorSettings />

  return (
    <>
      <Page side="left">
        <header className="page-title"><h1>{sectionName('settings', journal.settings, t)}</h1></header>
        <div className="page-body">
          <h2>{t('settings.language')}</h2>
          <div className="segmented">
            {(['en', 'fr'] as const).map((l) => (
              <button key={l} className={i18n.language === l ? 'active' : ''} onClick={() => void setLanguage(l)}>
                {l === 'en' ? 'English' : 'Français'}
              </button>
            ))}
          </div>
          <h2>{t('settings.timeFormat')}</h2>
          <div className="segmented">
            {(['24', '12'] as const).map((timeFormat) => (
              <button key={timeFormat} className={journal.settings.timeFormat === timeFormat ? 'active' : ''} onClick={() => void set({ timeFormat })}>
                {t(`settings.time_${timeFormat}`)}
              </button>
            ))}
          </div>
          <h2>{t('settings.colors')}</h2>
          <button onClick={() => go('settings', 1)}>{t('settings.chooseColors')}</button>
          <h2>{t('settings.bookmarks')}</h2>
          <div className="segmented">
            {(['left', 'right'] as const).map((side) => (
              <button key={side} className={journal.settings.bookmarkSide === side ? 'active' : ''} onClick={() => void set({ bookmarkSide: side })}>
                {t(`settings.side_${side}`)}
              </button>
            ))}
          </div>
          <p className="hint">{t('settings.bookmarkHelp')}</p>
          <h2>{t('settings.tmdbKey')}</h2>
          <p className="hint">{t('settings.tmdbHelp')}</p>
          <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">themoviedb.org</a>
          <input type="password" aria-label={t('settings.tmdbKey')} value={key} onChange={(e) => setKey(e.target.value)} onBlur={() => void set({ tmdbKey: key.trim() })} />
        </div>
      </Page>
      <Page side="right">
        <header className="page-title"><h1>{t('settings.backup')}</h1></header>
        <div className="page-body scroll">
          <p>{t('settings.backupHelp')}</p>
          <div className="row">
            <button onClick={() => void api.exportBackup().then((ok) => ok && setMessage(t('settings.exported')))}>{t('settings.export')}</button>
            <button onClick={() => setConfirming(true)}>{t('settings.import')}</button>
          </div>
          {message && <p>{message}</p>}
          <OnlineJournal />
          <About />
        </div>
      </Page>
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
