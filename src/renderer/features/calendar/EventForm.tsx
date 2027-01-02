import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { JournalEvent, Repeat, Unit, Work } from '../../../shared/types'
import { editSeries } from '../../../shared/events'
import { formatDate } from '../../core/i18n'
import { Modal } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { WorkForm } from '../school/forms'
import { tree } from './colors'
import { TimeField } from './TimeField'

/** `event` is the stored event (or a new one); `date` is the day that was clicked. */
export interface Editing { event: JournalEvent; date: string }

export const newEvent = (date: string): Editing => ({
  date,
  event: {
    id: 0, title: '', date, time: '', categoryId: null, notes: '',
    repeat: '', repeatInterval: 2, repeatUnit: 'week', repeatUntil: ''
  }
})

export function EventForm({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const { t } = useTranslation()
  const { journal, act } = useStore()
  const series = editing.event.id && editing.event.repeat ? editing.event : null
  const [event, setEvent] = useState({ ...editing.event, date: series ? series.date : editing.date })
  const set = (patch: Partial<JournalEvent>) => setEvent({ ...event, ...patch })

  const saving = useRef(false)
  const [work, setWork] = useState<Work | null>(null)

  /** A category's number, or "exam:3" for the exams of course 3. */
  function choose(value: string) {
    const [kind, courseId] = value.split(':')
    if (courseId) {
      setWork({ id: 0, courseId: Number(courseId), kind: kind as Work['kind'], title: event.title, date: event.date, notes: '', ideas: '' })
    } else set({ categoryId: Number(value) || null })
  }

  async function submit() {
    if (saving.current) return
    saving.current = true
    const saved = { ...event, title: event.title.trim() }
    if (!series) await act(api.saveEvent(saved))
    // Without a repetition it is a single event, on the day that was clicked unless another was chosen.
    else if (!saved.repeat) await act(api.saveEvent({ ...saved, date: saved.date === series.date ? editing.date : saved.date }))
    else {
      const { date, days } = editSeries(series, saved, editing.date)
      await act(api.moveSeries({ ...saved, date }, days))
    }
    onClose()
  }

  if (work) return <WorkForm initial={work} onClose={onClose} />

  return (
    <Modal title={t(editing.event.id ? 'calendar.editEvent' : 'calendar.addEvent')} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (event.title.trim()) void submit()
        }}
      >
        {series && <p className="hint">{t('repeat.editAll')}</p>}
        <label>
          {t('fields.title')}
          <input autoFocus required value={event.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <div className="row">
          <label>
            {t(series ? 'cleaning.startDate' : 'fields.date')}
            <input type="date" required value={event.date} onChange={(e) => set({ date: e.target.value })} />
          </label>
          <TimeField value={event.time} onChange={(time) => set({ time })} />
        </div>
        <label>
          {t('fields.category')}
          <select value={event.categoryId ?? ''} onChange={(e) => choose(e.target.value)}>
            <option value="">{t('calendar.noCategory')}</option>
            {tree(journal.categories).flatMap(({ category, subs }) => [
              <option key={category.id} value={category.id}>{category.name}</option>,
              ...subs.map((s) => <option key={s.id} value={s.id}>{`${category.name} › ${s.name}`}</option>),
              // A subject has its exams and assignments. Something already on the calendar stays an event.
              ...(category.courseId && !editing.event.id ? (['exam', 'work'] as const).map((kind) => (
                <option key={`${kind}:${category.courseId}`} value={`${kind}:${category.courseId}`}>{`${category.name} › ${t(`calendar.group_${kind}`)}`}</option>
              )) : [])
            ])}
          </select>
        </label>
        <label>
          {t('repeat.label')}
          <select value={event.repeat} onChange={(e) => set({ repeat: e.target.value as Repeat })}>
            {(['', 'daily', 'weekly', 'biweekly', 'monthly', 'yearly', 'custom'] as const).map((r) => (
              <option key={r} value={r}>{r ? t(`frequency.${r}`) : t('repeat.never')}</option>
            ))}
          </select>
        </label>
        {event.repeat === 'custom' && (
          <div className="row">
            <label>
              {t('cleaning.every')}
              <input type="number" min={1} max={120} required value={event.repeatInterval} onChange={(e) => set({ repeatInterval: Number(e.target.value) })} />
            </label>
            <label>
              {t('cleaning.unit')}
              <select value={event.repeatUnit} onChange={(e) => set({ repeatUnit: e.target.value as Unit })}>
                {(['day', 'week', 'month'] as const).map((u) => <option key={u} value={u}>{t(`unit.${u}`)}</option>)}
              </select>
            </label>
          </div>
        )}
        {event.repeat && (
          <label>
            {t('repeat.until')}
            <input type="date" min={event.date} value={event.repeatUntil} onChange={(e) => set({ repeatUntil: e.target.value })} />
          </label>
        )}
        <label>
          {t('fields.notes')}
          <textarea rows={3} value={event.notes} onChange={(e) => set({ notes: e.target.value })} />
        </label>
        <div className="actions">
          <button type="button" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="primary">{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  )
}
