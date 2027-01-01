import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Journal, Memory } from '../../../shared/types'
import { chunk } from '../../../shared/filter'
import { today } from '../../../shared/dates'
import { Page } from '../../core/book/Page'
import { formatDate } from '../../core/i18n'
import { coverUrl } from '../../core/items'
import { LocalImage } from '../../core/LocalImage'
import { DeleteButton, Modal } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { sectionName } from '../registry'
import { RecordForm } from '../school/forms'

const PER_PAGE = 4

export const memorySpreads = (journal: Journal) => Math.max(1, Math.ceil(journal.memories.length / (PER_PAGE * 2)))

export function MemoriesSpread({ spread }: { spread: number }) {
  const { t } = useTranslation()
  const { journal, act } = useStore()
  const [openId, setOpenId] = useState<number | null>(null)
  const [editing, setEditing] = useState<Memory | null>(null)
  const newest = [...journal.memories].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  const pages = chunk(newest, PER_PAGE)
  const open = journal.memories.find((m) => m.id === openId)
  const long = (d: string) => (d ? formatDate(d, { day: 'numeric', month: 'long', year: 'numeric' }) : '')

  const polaroids = (list: Memory[] = []) => (
    <div className="polaroids">
      {list.map((m) => (
        <button key={m.id} className="polaroid" onClick={() => setOpenId(m.id)}>
          <span className="photo">
            {m.pictures[0] ? <LocalImage src={coverUrl(m.pictures[0])} alt="" /> : <span className="text">{m.story.slice(0, 90)}</span>}
            {m.pictures.length > 1 && <b>+{m.pictures.length - 1}</b>}
          </span>
          <strong>{m.title}</strong>
          <small>{long(m.date)}</small>
        </button>
      ))}
    </div>
  )

  const addPicture = async () => {
    const name = await api.pickCover()
    if (name) setEditing((m) => m && { ...m, pictures: [...m.pictures, name] })
  }

  return (
    <>
      <Page side="left">
        <header className="page-title">
          <h1>{sectionName('memories', journal.settings, t)}</h1>
          <button className="primary" onClick={() => setEditing({ id: 0, title: '', story: '', date: today(), pictures: [] })}>+ {t('memories.add')}</button>
          {!newest.length && <p className="hint">{t('common.empty')}</p>}
        </header>
        <div className="page-body">{polaroids(pages[spread * 2])}</div>
      </Page>
      <Page side="right">
        <header className="page-title" />
        <div className="page-body">{polaroids(pages[spread * 2 + 1])}</div>
      </Page>

      {open && !editing && (
        <Modal title={open.title} onClose={() => setOpenId(null)}>
          <p className="hint">{long(open.date)}</p>
          <div className="album">
            {open.pictures.map((p) => <LocalImage key={p} src={coverUrl(p)} alt="" />)}
          </div>
          {open.story && <p className="text">{open.story}</p>}
          <div className="actions">
            <DeleteButton name={open.title} onConfirm={() => { setOpenId(null); void act(api.deleteRecord('memory', open.id)) }} />
            <button className="primary" onClick={() => setEditing(open)}>{t('common.edit')}</button>
          </div>
        </Modal>
      )}
      {editing && (
        <RecordForm kind="memory" title={t(editing.id ? 'memories.edit' : 'memories.add')} record={editing} onClose={() => setEditing(null)}>
          <label>
            {t('memories.caption')}
            <input required value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
          </label>
          <label>
            {t('fields.date')}
            <input type="date" value={editing.date} onChange={(e) => setEditing({ ...editing, date: e.target.value })} />
          </label>
          <label>
            {t('memories.story')}
            <textarea rows={5} value={editing.story} onChange={(e) => setEditing({ ...editing, story: e.target.value })} />
          </label>
          <div className="album small">
            {editing.pictures.map((p) => (
              <span key={p}>
                <LocalImage src={coverUrl(p)} alt="" />
                <button type="button" onClick={() => setEditing({ ...editing, pictures: editing.pictures.filter((x) => x !== p) })}>
                  {t('fields.removeCover')}
                </button>
              </span>
            ))}
          </div>
          <button type="button" onClick={() => void addPicture()}>+ {t('memories.picture')}</button>
        </RecordForm>
      )}
    </>
  )
}
