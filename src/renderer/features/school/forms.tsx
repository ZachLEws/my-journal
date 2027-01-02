import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Course, Kind, Records, Work } from '../../../shared/types'
import { Modal } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { courseColor, tooClose } from '../../../shared/theme'

/** A pop-up that saves one record. */
export function RecordForm<K extends Kind>({ kind, title, record, onClose, onSaved, disabled, children }: {
  kind: K
  title: string
  record: Partial<Records[K]> & { id: number }
  onClose: () => void
  onSaved?: (id: number) => void
  disabled?: boolean
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { act } = useStore()
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || disabled) return
    setBusy(true)
    const id = await act(api.saveRecord(kind, record as { id: number }))
    onClose()
    onSaved?.(id)
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit}>
        {children}
        <div className="actions">
          <button type="button" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="primary" disabled={disabled}>{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  )
}

export function CourseForm({ initial, onClose }: { initial: Course; onClose: () => void }) {
  const { t } = useTranslation()
  const { journal } = useStore()
  const courses = journal.categories.filter((c) => c.courseId)
  const { schoolColors } = journal.settings
  const [course, setCourse] = useState(() => ({
    ...initial,
    color: courses.find((c) => c.courseId === initial.id)?.color ?? courseColor(courses.map((c) => c.color), schoolColors)
  }))
  const reserved = tooClose(course.color, schoolColors.work) || tooClose(course.color, schoolColors.exam)
  return (
    <RecordForm kind="course" title={t(initial.id ? 'school.editCourse' : 'school.addCourse')} record={course} onClose={onClose} disabled={reserved}>
      <label>
        {t('fields.name')}
        <input required value={course.name} onChange={(e) => setCourse({ ...course, name: e.target.value })} />
      </label>
      <label>
        {t('fields.color')}
        <input type="color" value={course.color} onChange={(e) => setCourse({ ...course, color: e.target.value })} />
      </label>
      {reserved && <p className="warning" role="alert">{t('calendar.reserved')}</p>}
    </RecordForm>
  )
}

export function WorkForm({ initial, onClose }: { initial: Work; onClose: () => void }) {
  const { t } = useTranslation()
  const { journal } = useStore()
  const [work, setWork] = useState(initial)
  const set = (patch: Partial<Work>) => setWork({ ...work, ...patch })
  // The notes and ideas are written on the page itself, so the pop-up leaves them alone.
  const { notes: _notes, ideas: _ideas, ...fields } = work
  return (
    <RecordForm kind="work" title={t(`school.${initial.id ? 'edit' : 'add'}_${work.kind}`)} record={fields} onClose={onClose}>
      <label>
        {t('fields.title')}
        <input required value={work.title} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <label>
        {t(`school.date_${work.kind}`)}
        <input type="date" value={work.date} onChange={(e) => set({ date: e.target.value })} />
      </label>
      <label>
        {t('school.course')}
        <select value={work.courseId} onChange={(e) => set({ courseId: Number(e.target.value) })}>
          {journal.courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
    </RecordForm>
  )
}
