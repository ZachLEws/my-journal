import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Category, Course, Work } from '../../../shared/types'
import { today } from '../../../shared/dates'
import { upcoming, type Occurrence } from '../../../shared/events'
import { Grip } from '../../core/Grip'
import { Icon } from '../../core/icons'
import { formatDate } from '../../core/i18n'
import { DeleteButton, Modal } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { tooClose } from '../../../shared/theme'
import { CourseForm, WorkForm } from '../school/forms'
import { workSpread } from '../school/pages'
import { EventForm, newEvent } from './EventForm'

/** The right-hand page: categories, their subcategories and what is coming up in each. */
export function Categories({ onOpen }: { onOpen: (occurrence: Occurrence) => void }) {
  const { t } = useTranslation()
  const { journal, act, go } = useStore()
  const [form, setForm] = useState<Category | null>(null)
  const [course, setCourse] = useState<Course | null>(null)
  const [newWork, setNewWork] = useState<Work | null>(null)
  const [adding, setAdding] = useState<number | null>(null)
  const next = upcoming(journal.events, journal.exceptions, today())
  const other = next.filter((o) => o.event.categoryId === null)
  const blank = (parentId: number | null): Category => ({ id: 0, name: '', color: '#c2577a', parentId })

  const list = (items: Occurrence[]) => (
    <ul>
      {items.map((o) => (
        <li key={o.event.id}>
          <button className="link" onClick={() => onOpen(o)}>
            <b>{formatDate(o.date, { day: 'numeric', month: 'short' })}</b> {o.event.title}
          </button>
        </li>
      ))}
    </ul>
  )

  const own = journal.categories.filter((c) => !c.courseId)
  // Subjects and categories share one list, in any order.
  const top = journal.categories.filter((c) => c.parentId === null)
  const topIds = top.map((c) => c.id)

  const plus = (label: string, onClick: () => void) => (
    <button className="icon" onClick={onClick} aria-label={label} title={label}><Icon name="plus" size={15} /></button>
  )

  /** A course: its own events, then its exams and assignments. */
  const subject = (category: Category, c: Course) => {
    return (
      <section key={category.id} className="subject" data-category={c.name} data-sort="categories" data-id={category.id}>
        <h3 style={{ borderColor: category.color }}>
          <Grip list="categories" id={category.id} ids={topIds} name={c.name} />
          <span>{c.name}</span>
          {plus(t('calendar.addIn', { name: c.name }), () => setAdding(category.id))}
          <button className="icon" onClick={() => setCourse(c)} aria-label={`${t('common.edit')} ${c.name}`}><Icon name="edit" size={15} /></button>
        </h3>
        {list(next.filter((o) => o.event.categoryId === category.id))}
        {(['exam', 'work'] as const).map((kind) => (
          <div key={kind} className="subcategory" data-kind={kind}>
            <h3 style={{ borderColor: category.color }}>
              <i className="kind-dot" style={{ background: journal.settings.schoolColors[kind] }} />
              <span>{t(`calendar.group_${kind}`)}</span>
              {plus(`${t(`school.add_${kind}`)} · ${c.name}`, () => setNewWork({ id: 0, courseId: c.id, kind, title: '', date: '', notes: '', ideas: '' }))}
            </h3>
            <ul>
              {journal.works
                .filter((w) => w.courseId === c.id && w.kind === kind && (!w.date || w.date >= today()))
                .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
                .map((w) => (
                  <li key={w.id}>
                    <button className="link" onClick={() => go('school', workSpread(journal, w.id))}>
                      {w.date && <b>{formatDate(w.date, { day: 'numeric', month: 'short' })}</b>} {w.title}
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </section>
    )
  }

  const heading = (c: Category, color: string, group: string, ids: number[]) => (
    <h3 style={{ borderColor: color }}>
      <Grip list="categories" group={group} id={c.id} ids={ids} name={c.name} />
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
      {top.map((category) => {
        const course = journal.courses.find((c) => c.id === category.courseId)
        if (course) return subject(category, course)
        const subs = own.filter((c) => c.parentId === category.id)
        return (
          <section key={category.id} data-category={category.name} data-sort="categories" data-id={category.id}>
            {heading(category, category.color, 'categories', topIds)}
            {list(next.filter((o) => o.event.categoryId === category.id))}
            {subs.map((sub) => (
              <div key={sub.id} className="subcategory" data-category={sub.name} data-sort={`categories-${category.id}`} data-id={sub.id}>
                {heading(sub, category.color, `categories-${category.id}`, subs.map((s) => s.id))}
                {list(next.filter((o) => o.event.categoryId === sub.id))}
              </div>
            ))}
          </section>
        )
      })}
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
                  {own.filter((c) => c.parentId === null && c.id !== form.id).map((c) => (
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
                <DeleteButton name={form.name} message={t('calendar.deleteCategory', { name: form.name })} onConfirm={() => void act(api.deleteCategory(form.id)).then(() => setForm(null))} />
              )}
              <button type="button" onClick={() => setForm(null)}>{t('common.cancel')}</button>
              <button type="submit" className="primary" disabled={reserved}>{t('common.save')}</button>
            </div>
          </form>
        </Modal>
      )}
      {course && <CourseForm initial={course} onClose={() => setCourse(null)} />}
      {newWork && <WorkForm initial={newWork} onClose={() => setNewWork(null)} />}
      {adding !== null && (
        <EventForm
          editing={{ ...newEvent(today()), event: { ...newEvent(today()).event, categoryId: adding } }}
          onClose={() => setAdding(null)}
        />
      )}
    </div>
  )
}
