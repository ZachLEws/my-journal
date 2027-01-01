import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SchoolLink } from '../../../shared/types'
import { webAddress } from '../../../shared/files'
import { Icon } from '../../core/icons'
import { DeleteButton } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { RecordForm } from './forms'

const MAX = 5

/** Shortcuts to school websites, opened in the computer's browser. */
export function Links() {
  const { t } = useTranslation()
  const { journal, act } = useStore()
  const [link, setLink] = useState<SchoolLink | null>(null)
  const label = (l: SchoolLink) => l.name || new URL(l.url).hostname.replace(/^www\./, '')

  return (
    <div className="links">
      {journal.links.map((l) => (
        <span key={l.id} className="link-chip">
          <button className="link" title={l.url} onClick={() => void api.openLink(l.id)}>{label(l)}</button>
          <button className="icon" onClick={() => setLink(l)} aria-label={`${t('common.edit')} ${label(l)}`}><Icon name="edit" size={13} /></button>
        </span>
      ))}
      {journal.links.length < MAX && <button onClick={() => setLink({ id: 0, name: '', url: '' })}>+ {t('school.addLink')}</button>}

      {link && (
        <RecordForm kind="link" title={t(link.id ? 'school.editLink' : 'school.addLink')} record={link} onClose={() => setLink(null)}>
          <label>
            {t('fields.name')}
            <input value={link.name} onChange={(e) => setLink({ ...link, name: e.target.value })} />
          </label>
          <label>
            {t('school.address')}
            <input
              required
              value={link.url}
              placeholder="https://"
              onChange={(e) => {
                e.target.setCustomValidity(webAddress(e.target.value) ? '' : t('school.badAddress'))
                setLink({ ...link, url: e.target.value })
              }}
            />
          </label>
          {link.id > 0 && (
            <DeleteButton name={label(link)} onConfirm={() => void act(api.deleteRecord('link', link.id)).then(() => setLink(null))} />
          )}
        </RecordForm>
      )}
    </div>
  )
}
