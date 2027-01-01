import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Category } from '../../../shared/types'
import { today } from '../../../shared/dates'
import { upcoming, type Occurrence } from '../../../shared/events'
import { Icon } from '../../core/icons'
import { formatDate } from '../../core/i18n'
import { DeleteButton, Modal } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { tooClose } from '../../../shared/theme'
import { tree } from './colors'

const SHOWN = 3

/** The right-hand page: categories, their subcategories and what is coming up in each. */
export function Categories({ onOpen }: { onOpen: (occurrence: Occurrence) => void }) {
  const { t } = useTranslation()
  const { journal, act } = useStore()
  const [form, setForm] = useState<Category | null>(null)
  const next = upcoming(journal.events, journal.exceptions, today())
  const other = next.filter((o) => o.event.categoryId === null)
  const blank = (parentId: number | null): Category => ({ id: 0, name: '', color: '#c2577a', parentId })

  const list = (items: Occurrence[]) => (
    <ul>
      {items.slice(0, SHOWN).map((o) => (
        <li key={o.event.id}>
          <button className="link" onClick={() => onOpen(o)}>
            <b>{formatDate(o.date, { day: 'numeric', month: 'short' })}</b> {o.event.title}
          </button>
        </li>
      ))}
    </ul>
  )

  const heading = (c: Category, color: string) => (
    <h3 style={{ borderColor: color }}>
      <span>{c.name}</span>
      {c.parentId === null && (
        <button className="icon" onClick={() => setForm(blank(c.id))} aria-label={t('calendar.newSub', { name: c.name })} title={t('calendar.newSub', { name: c.name })}>
          <Icon name="plus" size={15} />
        </button>
      )}
      <button className="icon" onClick={() => setForm(c)} aria-label={`${t('common.edit')} ${c.name}`}><Icon name="edit" size={15} /></button>
    </h3>
  )

  const hasSubs = form !== null && journal.categories.some((c) => c.parentId === form.id)
  const { work, exam } = journal.settings.schoolColors
  const reserved = form !== null && form.parentId === null && (tooClose(form.color, work) || tooClose(form.color, exam))

  return (
    <div className="categories">
      {tree(journal.categories).map(({ category, subs }) => (
        <section key={category.id} data-category={category.name}>
          {heading(category, category.color)}
          {list(next.filter((o) => o.event.categoryId === category.id))}
          {subs.map((sub) => (
            <div key={sub.id} className="subcategory" data-category={sub.name}>
              {heading(sub, category.color)}
              {list(next.filter((o) => o.event.categoryId === sub.id))}
            </div>
          ))}
        </section>
      ))}
      {other.length > 0 && (
        <section>
          <h3><span>{t('calendar.noCategory')}</span></h3>
          {list(other)}
        </section>
      )}
      <button onClick={() => setForm(blank(null))}>+ {t('calendar.newCategory')}</button>

      {form && (
        <Modal title={t(form.id ? 'calendar.editCategory' : 'calendar.newCategory')} onClose={() => setForm(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (form.name.trim() && !reserved) void act(api.saveCategory({ ...form, name: form.name.trim() })).then(() => setForm(null))
            }}
          >
            <label>
              {t('fields.name')}
              <input autoFocus required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            {!hasSubs && (
              <label>
                {t('calendar.parent')}
                <select value={form.parentId ?? ''} onChange={(e) => setForm({ ...form, parentId: Number(e.target.value) || null })}>
                  <option value="">{t('calendar.noParent')}</option>
                  {journal.categories.filter((c) => c.parentId === null && c.id !== form.id).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
            )}
            {form.parentId === null && (
              <label>
                {t('fields.color')}
                <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
              </label>
            )}
            {reserved && <p className="warning" role="alert">{t('calendar.reserved')}</p>}
            <div className="actions">
              {form.id > 0 && (
                <DeleteButton name={form.name} onConfirm={() => void act(api.deleteCategory(form.id)).then(() => setForm(null))} />
              )}
              <button type="button" onClick={() => setForm(null)}>{t('common.cancel')}</button>
              <button type="submit" className="primary" disabled={reserved}>{t('common.save')}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
