import { useState, type CSSProperties, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Board } from '../../../shared/types'
import { useStore } from '../store'
import { tabShade, textOn } from '../../../shared/theme'
import { Icon } from '../icons'
import { BoardForm } from '../../features/mood/BoardForm'
import { SECTIONS, sectionName, sectionOrder } from '../../features/registry'

export function Bookmarks({ current }: { current: string }) {
  const { t } = useTranslation()
  const { journal, ui, setUi, set, go } = useStore()
  const [renaming, setRenaming] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [dragged, setDragged] = useState<string | null>(null)
  const [form, setForm] = useState<Board | null>(null)
  const order = sectionOrder(journal.settings)
  const names = journal.settings.names
  const shownBoard = ui.mood.board ?? journal.boards.find((b) => b.isCalendar)?.id ?? journal.boards[0]?.id

  const drop = (target: string) => {
    if (!dragged || dragged === target) return
    const next = order.filter((id) => id !== dragged)
    // Moving down lands after the target, moving up lands before it.
    next.splice(next.indexOf(target) + (order.indexOf(dragged) < order.indexOf(target) ? 1 : 0), 0, dragged)
    setDragged(null)
    void set({ order: next })
  }

  const rename = () => {
    const next = { ...names }
    if (draft.trim()) next[renaming!] = draft.trim()
    else delete next[renaming!]
    setRenaming(null)
    void set({ names: next })
  }

  const tab = (id: string, index: number, movable: boolean) => {
    const label = sectionName(id, journal.settings, t)
    const color = journal.settings.tabColors[id] ?? tabShade(journal.settings.theme, index)
    return (
      <li key={id} className={`tab ${current === id ? 'active' : ''}`} style={{ '--tab': color, '--tab-ink': textOn(color) } as CSSProperties}>
        {renaming === id ? (
          <input
            autoFocus
            value={draft}
            aria-label={t('bookmarks.name')}
            placeholder={t(`nav.${id}`)}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={rename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') rename()
              if (e.key === 'Escape') setRenaming(null)
            }}
          />
        ) : (
          <div
            className="tab-row"
            draggable={movable}
            onDragStart={(e: DragEvent) => {
              e.dataTransfer.effectAllowed = 'move'
              setDragged(id)
            }}
            onDragOver={(e) => movable && dragged && e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              drop(id)
            }}
            onDragEnd={() => setDragged(null)}
          >
            <button className="tab-main" data-section={id} title={label} onClick={() => go(id)}>
              <Icon name={id} />
              <span>{label}</span>
            </button>
            {current === id && id !== 'cover' && (
              <button
                className="tab-rename"
                aria-label={t('bookmarks.rename')}
                onClick={() => {
                  setDraft(names[id] ?? '')
                  setRenaming(id)
                }}
              >
                <Icon name="edit" size={14} />
              </button>
            )}
          </div>
        )}
        {id === 'mood' && current === 'mood' && (
          <ul className="sub-tabs">
            {journal.boards.map((b) => (
              <li key={b.id}>
                <button
                  className={b.id === shownBoard ? 'active' : ''}
                  onClick={() => setUi((u) => ({ ...u, mood: { ...u.mood, board: b.id } }))}
                >
                  {b.name}
                </button>
              </li>
            ))}
            <li>
              <button onClick={() => setForm({ id: 0, name: '', isCalendar: false })}>+ {t('mood.newBoard')}</button>
            </li>
          </ul>
        )}
      </li>
    )
  }

  return (
    <nav className="bookmarks" aria-label={t('bookmarks.label')}>
      <ul>
        {tab('cover', 0, false)}
        {tab('index', 1, false)}
        {order.map((id, i) => tab(id, i + 2, true))}
      </ul>
      <ul className="bottom">{tab('settings', 3, false)}</ul>
      {form && (
        <BoardForm
          initial={form}
          onClose={() => setForm(null)}
          onDone={(id) => {
            setForm(null)
            setUi((u) => ({ ...u, mood: { ...u.mood, board: id } }))
          }}
        />
      )}
    </nav>
  )
}

export const hasSection = (id: string) => id === 'cover' || SECTIONS.some((s) => s.id === id)
