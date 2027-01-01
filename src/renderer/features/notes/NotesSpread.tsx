import { useEffect, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Journal, Note } from '../../../shared/types'
import { AutoText } from '../../core/AutoText'
import { Page, PAGE } from '../../core/book/Page'
import { DeleteButton } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { sectionName } from '../registry'

const COLORS = ['#fff2a8', '#ffc9d9', '#c8ecc4', '#c4e3f8', '#e0d0f5', '#ffd9b0']
const SIZE = 150
const TOP = 96

/** There is always one empty double page after the last note. */
export const noteSpreads = (journal: Journal) =>
  journal.notes.length ? Math.floor(Math.max(...journal.notes.map((n) => n.page)) / 2) + 2 : 1

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

function PostIt({ note }: { note: Note }) {
  const { t } = useTranslation()
  const { act } = useStore()
  const [at, setAt] = useState({ x: note.x, y: note.y })
  useEffect(() => setAt({ x: note.x, y: note.y }), [note.x, note.y])
  const save = (patch: Partial<Note>) => void act(api.saveRecord('note', { id: note.id, ...patch }))

  function grab(event: PointerEvent) {
    event.preventDefault()
    const handle = event.currentTarget as HTMLElement
    const page = handle.closest('.page') as HTMLElement
    // The book is scaled to the window, so screen distances are converted to page pixels.
    const scale = page.getBoundingClientRect().width / page.offsetWidth
    const from = { x: event.clientX, y: event.clientY }
    let next = at
    handle.setPointerCapture(event.pointerId)
    const move = (e: globalThis.PointerEvent) => {
      next = {
        x: clamp(note.x + (e.clientX - from.x) / scale, 0, PAGE.width - SIZE),
        y: clamp(note.y + (e.clientY - from.y) / scale, TOP, PAGE.height - SIZE - 20)
      }
      setAt(next)
    }
    const end = () => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('lostpointercapture', end)
      if (next !== at) save(next)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('lostpointercapture', end)
  }

  return (
    <div className="postit" style={{ left: at.x, top: at.y, background: note.color, rotate: `${((note.id * 7) % 9) - 4}deg` }}>
      <div className="postit-grip" onPointerDown={grab} title={t('notes.move')} />
      <AutoText value={note.text} onSave={(text) => save({ text })} aria-label={t('notes.text')} placeholder={t('notes.placeholder')} />
      <div className="postit-tools">
        {COLORS.map((color) => (
          <button key={color} className="swatch" style={{ background: color }} aria-label={`${t('fields.color')} ${color}`} onClick={() => save({ color })} />
        ))}
        <DeleteButton small name={note.text.slice(0, 30) || t('notes.note')} onConfirm={() => void act(api.deleteRecord('note', note.id))} />
      </div>
    </div>
  )
}

export function NotesSpread({ spread }: { spread: number }) {
  const { t } = useTranslation()
  const { journal, act } = useStore()

  const add = (page: number) => {
    const count = journal.notes.filter((n) => n.page === page).length
    // Three across, then down; a fourth row starts again slightly shifted.
    const x = 40 + (count % 3) * 160 + (Math.floor(count / 9) * 12)
    const y = TOP + (Math.floor(count / 3) % 3) * 196 + (Math.floor(count / 9) * 12)
    void act(api.saveRecord('note', { id: 0, text: '', color: COLORS[journal.notes.length % COLORS.length], x, y, page }))
  }

  return (
    <>
      {(['left', 'right'] as const).map((side, i) => {
        const page = spread * 2 + i
        return (
          <Page key={side} side={side}>
            <header className="page-title">
              {side === 'left' && <h1>{sectionName('notes', journal.settings, t)}</h1>}
              <button className="primary" onClick={() => add(page)}>+ {t('notes.add')}</button>
            </header>
            {journal.notes.filter((n) => n.page === page).map((n) => <PostIt key={n.id} note={n} />)}
          </Page>
        )
      })}
    </>
  )
}
