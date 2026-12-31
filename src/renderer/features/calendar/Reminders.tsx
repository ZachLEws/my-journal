import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Category, JournalEvent } from '../../../shared/types'
import { today } from '../../../shared/dates'
import { api } from '../../core/api'
import { formatDate } from '../../core/i18n'
import { DeleteButton, Modal } from '../../core/Modal'

const SHOWN = 5

/** Upcoming events, one section per category. */
export function Reminders({ categories, events, onOpen, onChange }: {
  categories: Category[]
  events: JournalEvent[]
  onOpen: (event: JournalEvent) => void
  onChange: () => void
}) {
  const { t } = useTranslation()
  const [form, setForm] = useState<Category | null>(null)
  const upcoming = events.filter((e) => e.date >= today())
  const other = upcoming.filter((e) => e.categoryId === null)

  const list = (items: JournalEvent[]) =>
    items.length ? (
      <ul>
        {items.slice(0, SHOWN).map((e) => (
          <li key={e.id}>
            <button className="link" onClick={() => onOpen(e)}>
              <b>{formatDate(e.date, { day: 'numeric', month: 'short' })}</b> {e.title}
            </button>
          </li>
        ))}
      </ul>
    ) : (
      <p className="hint">{t('calendar.nothing')}</p>
    )

  return (
    <aside className="panel">
      <h2>{t('calendar.reminders')}</h2>
      {categories.map((c) => (
        <section key={c.id}>
          <h3 style={{ borderColor: c.color }}>
            {c.name}
            <button className="icon" onClick={() => setForm(c)} aria-label={t('common.edit')}>✎</button>
          </h3>
          {list(upcoming.filter((e) => e.categoryId === c.id))}
        </section>
      ))}
      {other.length > 0 && (
        <section>
          <h3>{t('calendar.noCategory')}</h3>
          {list(other)}
        </section>
      )}
      <button onClick={() => setForm({ id: 0, name: '', color: '#4a78c2' })}>+ {t('calendar.newCategory')}</button>

      {form && (
        <Modal title={t(form.id ? 'calendar.editCategory' : 'calendar.newCategory')} onClose={() => setForm(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!form.name.trim()) return
              void api.saveCategory({ ...form, name: form.name.trim() }).then(() => {
                setForm(null)
                onChange()
              })
            }}
          >
            <label>
              {t('fields.name')}
              <input autoFocus required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label>
              {t('fields.color')}
              <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
            </label>
            <div className="actions">
              {form.id > 0 && (
                <DeleteButton
                  name={form.name}
                  onConfirm={() => void api.deleteCategory(form.id).then(() => {
                    setForm(null)
                    onChange()
                  })}
                />
              )}
              <button type="button" onClick={() => setForm(null)}>{t('common.cancel')}</button>
              <button type="submit" className="primary">{t('common.save')}</button>
            </div>
          </form>
        </Modal>
      )}
    </aside>
  )
}
