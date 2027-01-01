import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Doc, DocRole } from '../../../shared/types'
import { Icon } from '../../core/icons'
import { DeleteButton } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { RecordForm } from './forms'

export function Documents({ workId, role }: { workId: number; role: DocRole }) {
  const { t } = useTranslation()
  const { journal, act } = useStore()
  const [editing, setEditing] = useState<Doc | null>(null)
  const [problem, setProblem] = useState<{ id: number; result: 'shown' | 'missing' } | null>(null)
  const documents = journal.documents.filter((d) => d.workId === workId && d.role === role)

  const open = async (id: number) => {
    const result = await api.openDocument(id)
    setProblem(result === 'opened' ? null : { id, result })
  }

  return (
    <div className="documents" data-role={role}>
      <h3>{t(`school.role_${role}`)}</h3>
      <ul>
        {documents.map((d) => (
          <li key={d.id}>
            <div>
              {/* The name stands in for the location, which shows when you point at it. */}
              <button className="link file" title={d.path} onClick={() => void open(d.id)}>{d.name || d.path}</button>
              {d.description && <small>{d.description}</small>}
              {problem?.id === d.id && (
                <small className="warning" role="alert">
                  {t(`school.file_${problem.result}`)}{' '}
                  {problem.result === 'missing' && (
                    <button className="link" onClick={() => void act(api.relocateDocument(d.id)).then(() => setProblem(null))}>
                      {t('school.locate')}
                    </button>
                  )}
                </small>
              )}
            </div>
            <button className="icon" onClick={() => setEditing(d)} aria-label={`${t('common.edit')} ${d.name || d.path}`}><Icon name="edit" size={14} /></button>
            <DeleteButton small name={d.name || d.path} onConfirm={() => void act(api.deleteRecord('document', d.id))} />
          </li>
        ))}
      </ul>
      <button onClick={() => void act(api.addDocuments(workId, role))}>+ {t('school.addFile')}</button>

      {editing && (
        <RecordForm
          kind="document"
          title={t('school.editFile')}
          record={{ id: editing.id, name: editing.name.trim(), description: editing.description }}
          onClose={() => setEditing(null)}
        >
          <p className="hint path">{editing.path}</p>
          <label>
            {t('fields.name')}
            <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
          </label>
          <label>
            {t('fields.description')}
            <textarea rows={3} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
          </label>
          <button type="button" onClick={() => void act(api.relocateDocument(editing.id)).then(() => setEditing(null))}>
            {t('school.changeFile')}
          </button>
        </RecordForm>
      )}
    </div>
  )
}
