import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Thought, ThoughtCategory } from '../../../shared/types'
import { today } from '../../../shared/dates'
import { Page } from '../../core/book/Page'
import { formatDate } from '../../core/i18n'
import { Grip } from '../../core/Grip'
import { Icon } from '../../core/icons'
import { DeleteButton } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { sectionName } from '../registry'
import { RecordForm } from '../school/forms'

export function BrainSpread() {
  const { t } = useTranslation()
  const { journal, act } = useStore()
  const [text, setText] = useState('')
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [editing, setEditing] = useState<Thought | null>(null)
  const [category, setCategory] = useState<ThoughtCategory | null>(null)
  const categories = journal.thoughtCategories
  const newest = [...journal.thoughts].reverse()
  const nameOf = (id: number | null) => categories.find((c) => c.id === id)?.name

  function add(event: FormEvent) {
    event.preventDefault()
    if (!text.trim()) return
    void act(api.saveRecord('thought', { id: 0, text: text.trim(), categoryId, date: today() }))
    setText('')
  }

  const options = (
    <>
      <option value="">{t('brain.uncategorized')}</option>
      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </>
  )

  const thought = (item: Thought, label: boolean) => (
    <li key={item.id} className="thought">
      <div>
        <p className="text">{item.text}</p>
        <small>
          {formatDate(item.date, { day: 'numeric', month: 'short', year: 'numeric' })}
          {label && nameOf(item.categoryId) && ` · ${nameOf(item.categoryId)}`}
        </small>
      </div>
      <button className="icon" onClick={() => setEditing(item)} aria-label={t('common.edit')}><Icon name="edit" size={14} /></button>
      <DeleteButton small name={item.text.slice(0, 40)} onConfirm={() => void act(api.deleteRecord('thought', item.id))} />
    </li>
  )

  const loose = newest.filter((item) => item.categoryId === null)

  return (
    <>
      <Page side="left">
        <header className="page-title">
          <h1>{sectionName('brain', journal.settings, t)}</h1>
        </header>
        <div className="page-body scroll">
          <form onSubmit={add} className="brain-add">
            <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('brain.placeholder')} aria-label={t('brain.placeholder')} />
            <div className="row">
              <select aria-label={t('fields.category')} value={categoryId ?? ''} onChange={(e) => setCategoryId(Number(e.target.value) || null)}>{options}</select>
              <button type="submit" className="primary">{t('brain.add')}</button>
            </div>
          </form>
          <ul className="thoughts everything">{newest.map((item) => thought(item, true))}</ul>
        </div>
      </Page>
      <Page side="right">
        <header className="page-title">
          <h1>{t('calendar.categories')}</h1>
          <button onClick={() => setCategory({ id: 0, name: '' })}>+ {t('calendar.newCategory')}</button>
        </header>
        <div className="page-body scroll">
          {categories.map((c) => (
            <section key={c.id} className="thought-category" data-category={c.name} data-sort="thoughtCategories" data-id={c.id}>
              <h2>
                <Grip list="thoughtCategories" id={c.id} ids={categories.map((other) => other.id)} name={c.name} />
                <span>{c.name}</span>
                <button className="icon" onClick={() => setCategory(c)} aria-label={`${t('common.edit')} ${c.name}`}><Icon name="edit" size={15} /></button>
                <DeleteButton small name={c.name} onConfirm={() => void act(api.deleteRecord('thoughtCategory', c.id))} />
              </h2>
              <ul className="thoughts">{newest.filter((item) => item.categoryId === c.id).map((item) => thought(item, false))}</ul>
            </section>
          ))}
          {loose.length > 0 && (
            <section className="thought-category" data-category="">
              <h2><span>{t('brain.uncategorized')}</span></h2>
              <ul className="thoughts">{loose.map((item) => thought(item, false))}</ul>
            </section>
          )}
        </div>
      </Page>

      {category && (
        <RecordForm kind="thoughtCategory" title={t(category.id ? 'calendar.editCategory' : 'calendar.newCategory')} record={category} onClose={() => setCategory(null)}>
          <label>
            {t('fields.name')}
            <input required value={category.name} onChange={(e) => setCategory({ ...category, name: e.target.value })} />
          </label>
        </RecordForm>
      )}
      {editing && (
        <RecordForm kind="thought" title={t('brain.edit')} record={editing} onClose={() => setEditing(null)}>
          <label>
            {t('brain.text')}
            <textarea required rows={6} value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} />
          </label>
          <label>
            {t('fields.category')}
            <select value={editing.categoryId ?? ''} onChange={(e) => setEditing({ ...editing, categoryId: Number(e.target.value) || null })}>{options}</select>
          </label>
        </RecordForm>
      )}
    </>
  )
}
