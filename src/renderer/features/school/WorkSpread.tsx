import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Work } from '../../../shared/types'
import { progressOf } from '../../../shared/progress'
import { AutoText } from '../../core/AutoText'
import { Page } from '../../core/book/Page'
import { formatDate } from '../../core/i18n'
import { Icon } from '../../core/icons'
import { DeleteButton } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { Documents } from './Documents'
import { WorkForm } from './forms'
import { Todos } from './Todos'

/** The double page of one piece of work or one exam. */
export function WorkSpread({ work }: { work: Work }) {
  const { t } = useTranslation()
  const { journal, act, go } = useStore()
  const [editing, setEditing] = useState(false)
  const course = journal.courses.find((c) => c.id === work.courseId)
  const todos = journal.todos.filter((todo) => todo.workId === work.id)
  const { done } = progressOf(todos)
  const save = (patch: Partial<Work>) => void act(api.saveRecord('work', { id: work.id, ...patch }))

  return (
    <>
      <Page side="left">
        <header className={`page-title work-title ${work.kind}`}>
          <div className="row">
            <button onClick={() => go('school', 0)}>← {t('school.back')}</button>
            <span className="spacer" />
            <button className="icon" onClick={() => setEditing(true)} aria-label={t('common.edit')}><Icon name="edit" /></button>
            <DeleteButton
              small
              name={work.title}
              onConfirm={() => {
                go('school', 0)
                void act(api.deleteRecord('work', work.id))
              }}
            />
          </div>
          <h1>{work.title}</h1>
          <p className="hint">
            <span className="badge">{t(`school.${work.kind}`)}</span> {course?.name}
            {work.date && ` · ${t(`school.date_${work.kind}`)}: ${formatDate(work.date, { day: 'numeric', month: 'long', year: 'numeric' })}`}
          </p>
        </header>
        <div className="page-body scroll">
          <h2>{t(work.kind === 'exam' ? 'school.subject' : 'fields.notes')}</h2>
          <AutoText rows={4} value={work.notes} onSave={(notes) => save({ notes })} aria-label={t(work.kind === 'exam' ? 'school.subject' : 'fields.notes')} />
          {(work.kind === 'exam' ? (['revision'] as const) : (['instructions', 'work'] as const)).map((role) => (
            <Documents key={role} workId={work.id} role={role} />
          ))}
        </div>
      </Page>
      <Page side="right">
        <header className="page-title">
          <h2>{t('school.progress')}<span>{done}%</span></h2>
          <div className={`progress ${work.kind}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={done}>
            <i style={{ width: `${done}%` }} />
          </div>
        </header>
        <div className="page-body scroll">
          <Todos workId={work.id} />
          <div className="ideas">
            <h2>{t('school.ideas')}</h2>
            <AutoText rows={7} value={work.ideas} onSave={(ideas) => save({ ideas })} aria-label={t('school.ideas')} />
            <Documents workId={work.id} role="idea" />
          </div>
        </div>
      </Page>
      {editing && <WorkForm initial={work} onClose={() => setEditing(false)} />}
    </>
  )
}
