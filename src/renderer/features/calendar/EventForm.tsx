import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Category, JournalEvent } from '../../../shared/types'
import { api } from '../../core/api'
import { Modal } from '../../core/Modal'

export function EventForm({ initial, categories, onClose, onSaved }: {
  initial: JournalEvent
  categories: Category[]
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const [event, setEvent] = useState(initial)
  const set = (patch: Partial<JournalEvent>) => setEvent({ ...event, ...patch })
  return (
    <Modal title={t(initial.id ? 'calendar.editEvent' : 'calendar.addEvent')} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (event.title.trim()) void api.saveEvent({ ...event, title: event.title.trim() }).then(onSaved)
        }}
      >
        <label>
          {t('fields.title')}
          <input autoFocus required value={event.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <label>
          {t('fields.date')}
          <input type="date" required value={event.date} onChange={(e) => set({ date: e.target.value })} />
        </label>
        <label>
          {t('fields.time')}
          <input type="time" value={event.time} onChange={(e) => set({ time: e.target.value })} />
        </label>
        <label>
          {t('fields.category')}
          <select value={event.categoryId ?? ''} onChange={(e) => set({ categoryId: Number(e.target.value) || null })}>
            <option value="">{t('calendar.noCategory')}</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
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
