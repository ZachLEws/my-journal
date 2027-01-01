import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Victory } from '../../../shared/types'
import { today } from '../../../shared/dates'
import { Page } from '../../core/book/Page'
import { formatDate } from '../../core/i18n'
import { DeleteButton, Modal } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { sectionName } from '../registry'
import { RecordForm } from '../school/forms'

const COLORS = ['#f2c14e', '#e8849f', '#8fc0a9', '#9fb4e0', '#c9a0dc', '#f29e74']
const PER_ROW = 5

/** Where the nth star lands: rows fill from the bottom, a little unevenly. */
function spot(n: number, total: number) {
  // The stars overlap more once the jar holds over thirty.
  const rows = Math.max(6, Math.ceil(total / PER_ROW))
  const row = Math.floor(n / PER_ROW)
  const jitter = (seed: number) => ((n * seed) % 11) - 5
  return {
    left: 50 + (n % PER_ROW) * 64 + (row % 2) * 12 + jitter(7),
    bottom: 14 + row * (372 / rows) + jitter(5),
    rotate: jitter(13) * 8
  }
}

export function VictoriesSpread() {
  const { t } = useTranslation()
  const { journal, act } = useStore()
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(today)
  const [openId, setOpenId] = useState<number | null>(null)
  const [editing, setEditing] = useState<Victory | null>(null)
  const list = [...journal.victories].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  const open = journal.victories.find((v) => v.id === openId)
  const long = (d: string) => formatDate(d, { day: 'numeric', month: 'long', year: 'numeric' })

  function add(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    void act(api.saveRecord('victory', { id: 0, title: title.trim(), details: '', date: date || today() }))
    setTitle('')
  }

  return (
    <>
      <Page side="left">
        <header className="page-title">
          <h1>{sectionName('victories', journal.settings, t)}</h1>
          <p className="hint">{t('victories.prompt')}</p>
        </header>
        <div className="page-body scroll">
          <form onSubmit={add}>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('victories.placeholder')} aria-label={t('victories.placeholder')} />
            <div className="row">
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={t('fields.date')} />
              <button type="submit" className="primary">{t('victories.add')}</button>
            </div>
          </form>
          <ul className="victory-list">
            {list.map((v) => (
              <li key={v.id}>
                <button className="link" onClick={() => setOpenId(v.id)}>★ {v.title}</button>
                <small>{long(v.date)}</small>
              </li>
            ))}
          </ul>
        </div>
      </Page>
      <Page side="right">
        <header className="page-title">
          <h1>{t('victories.jar')}</h1>
          <p className="hint">{t('victories.count', { count: list.length })}</p>
        </header>
        <div className="page-body">
          <div className="jar">
            <span className="jar-lid" />
            {journal.victories.map((v, i) => {
              const { left, bottom, rotate } = spot(i, journal.victories.length)
              return (
                <button
                  key={v.id}
                  className="paper-star"
                  style={{ left, bottom, rotate: `${rotate}deg`, color: COLORS[v.id % COLORS.length] }}
                  title={v.title}
                  aria-label={v.title}
                  onClick={() => setOpenId(v.id)}
                >
                  ★
                </button>
              )
            })}
          </div>
        </div>
      </Page>

      {open && !editing && (
        <Modal title={open.title} onClose={() => setOpenId(null)}>
          <p className="hint">{long(open.date)}</p>
          {open.details && <p className="text">{open.details}</p>}
          <div className="actions">
            <DeleteButton name={open.title} onConfirm={() => { setOpenId(null); void act(api.deleteRecord('victory', open.id)) }} />
            <button className="primary" onClick={() => setEditing(open)}>{t('common.edit')}</button>
          </div>
        </Modal>
      )}
      {editing && (
        <RecordForm kind="victory" title={t('victories.edit')} record={editing} onClose={() => setEditing(null)}>
          <label>
            {t('fields.title')}
            <input required value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
          </label>
          <label>
            {t('fields.date')}
            <input type="date" required value={editing.date} onChange={(e) => setEditing({ ...editing, date: e.target.value })} />
          </label>
          <label>
            {t('victories.details')}
            <textarea rows={5} value={editing.details} onChange={(e) => setEditing({ ...editing, details: e.target.value })} />
          </label>
        </RecordForm>
      )}
    </>
  )
}
