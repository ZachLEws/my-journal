import { useState, type CSSProperties, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Board, Group } from '../../../shared/types'
import { tabShade, textOn } from '../../../shared/theme'
import { useStore } from '../store'
import { Icon } from '../icons'
import { BoardForm } from '../../features/mood/BoardForm'
import { groupKey, groupLayout, groupName } from '../../features/groups'
import { sectionName } from '../../features/registry'

type Dragged = { type: 'group' | 'section'; id: string }

export function Bookmarks({ current }: { current: string }) {
  const { t } = useTranslation()
  const { journal, ui, setUi, set, go } = useStore()
  const [renaming, setRenaming] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [dragged, setDragged] = useState<Dragged | null>(null)
  const [form, setForm] = useState<Board | null>(null)
  const { settings } = journal
  const groups = groupLayout(settings)
  const names = settings.names
  const shownBoard = ui.mood.board ?? journal.boards.find((b) => b.isCalendar)?.id ?? journal.boards[0]?.id

  const save = (next: Group[]) => void set({ groups: next })

  /** Drops on a main bookmark: a group changes place, a section joins it. */
  const dropOnGroup = (target: Group) => {
    if (!dragged) return
    if (dragged.type === 'group') {
      if (dragged.id === target.id) return
      const moved = groups.find((g) => g.id === dragged.id)!
      const next = groups.filter((g) => g !== moved)
      // Moving down lands after the target, moving up lands before it.
      next.splice(next.indexOf(target) + (groups.indexOf(moved) < groups.indexOf(target) ? 1 : 0), 0, moved)
      save(next)
    } else if (!target.sections.includes(dragged.id)) {
      save(groups.map((g) => ({ id: g.id, sections: g === target ? [...g.sections, dragged.id] : g.sections.filter((s) => s !== dragged.id) })))
    }
  }

  /** Drops on a section inside a group: the dragged section takes that place. */
  const dropOnSection = (target: Group, section: string) => {
    if (dragged?.type !== 'section' || dragged.id === section) return
    const down = target.sections.indexOf(dragged.id) >= 0 && target.sections.indexOf(dragged.id) < target.sections.indexOf(section)
    save(groups.map((g) => {
      const sections = g.sections.filter((s) => s !== dragged.id)
      if (g === target) sections.splice(sections.indexOf(section) + (down ? 1 : 0), 0, dragged.id)
      return { id: g.id, sections }
    }))
  }

  const draggable = (item: Dragged | null, drop: () => void) => ({
    draggable: item !== null,
    onDragStart: (e: DragEvent) => {
      e.stopPropagation()
      e.dataTransfer.effectAllowed = 'move'
      setDragged(item)
    },
    onDragOver: (e: DragEvent) => dragged && e.preventDefault(),
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      drop()
      setDragged(null)
    },
    onDragEnd: () => setDragged(null)
  })

  const rename = () => {
    const next = { ...names }
    if (draft.trim()) next[renaming!] = draft.trim()
    else delete next[renaming!]
    setRenaming(null)
    void set({ names: next })
  }

  const renameBox = (placeholder: string) => (
    <input
      autoFocus
      value={draft}
      aria-label={t('bookmarks.name')}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={rename}
      onKeyDown={(e) => {
        if (e.key === 'Enter') rename()
        if (e.key === 'Escape') setRenaming(null)
      }}
    />
  )

  const pencil = (key: string, label = t('bookmarks.rename')) => (
    <button
      className="tab-rename"
      aria-label={label}
      onClick={() => {
        setDraft(names[key] ?? '')
        setRenaming(key)
      }}
    >
      <Icon name="edit" size={14} />
    </button>
  )

  const paint = (key: string, index: number) => {
    const color = settings.tabColors[key] ?? tabShade(settings.theme, index)
    return { '--tab': color, '--tab-ink': textOn(color) } as CSSProperties
  }

  const boards = () => (
    <ul className="sub-tabs boards">
      {journal.boards.map((b) => (
        <li key={b.id}>
          <button className={b.id === shownBoard ? 'active' : ''} onClick={() => setUi((u) => ({ ...u, mood: { ...u.mood, board: b.id } }))}>
            {b.name}
          </button>
        </li>
      ))}
      <li>
        <button onClick={() => setForm({ id: 0, name: '', isCalendar: false })}>+ {t('mood.newBoard')}</button>
      </li>
    </ul>
  )

  /** A main bookmark: cover, index, settings, or a group. */
  const main = ({ key, section, label, icon, index, group }: {
    key: string
    section: string
    label: string
    icon: string
    index: number
    group?: Group
  }) => {
    const single = !group || group.sections.length === 1
    const active = group ? group.sections.includes(current) : current === section
    return (
      <li key={group?.id ?? key} className={`tab ${active ? 'active' : ''}`} style={paint(key, index)}>
        {renaming === key ? (
          renameBox(label)
        ) : (
          <div className="tab-row" {...(group ? draggable({ type: 'group', id: group.id }, () => dropOnGroup(group)) : {})}>
            <button
              className="tab-main"
              data-section={single ? section : undefined}
              data-group={group?.id}
              title={label}
              onClick={() => section && go(section)}
            >
              <Icon name={icon} />
              <span>{label}</span>
            </button>
            {active && section !== 'cover' && (single ? pencil(key) : pencil(key, t('bookmarks.renameGroup')))}
          </div>
        )}
        {active && single && section === 'mood' && boards()}
        {active && !single && (
          <ul className="sub-tabs">
            {group.sections.map((id) => (
              <li key={id}>
                {renaming === id ? (
                  renameBox(t(`nav.${id}`))
                ) : (
                  <div
                    className={`sub-row ${current === id ? 'active' : ''}`}
                    style={settings.tabColors[id] ? paint(id, index) : undefined}
                    {...draggable({ type: 'section', id }, () => dropOnSection(group, id))}
                  >
                    <button data-section={id} title={sectionName(id, settings, t)} onClick={() => go(id)}>
                      <Icon name={id} size={14} />
                      <span>{sectionName(id, settings, t)}</span>
                    </button>
                    {current === id && pencil(id)}
                  </div>
                )}
                {current === id && id === 'mood' && boards()}
              </li>
            ))}
          </ul>
        )}
      </li>
    )
  }

  const fixed = (id: string, index: number) =>
    main({ key: id, section: id, label: sectionName(id, settings, t), icon: id, index })

  return (
    <nav className="bookmarks" aria-label={t('bookmarks.label')}>
      <ul>
        {fixed('cover', 0)}
        {fixed('index', 1)}
        {groups.map((group, i) =>
          main({
            key: groupKey(group),
            section: group.sections[0] ?? '',
            label: groupName(group, settings, t),
            icon: group.sections.length === 1 ? group.sections[0] : group.id,
            index: i + 2,
            group
          })
        )}
      </ul>
      <ul className="bottom">{fixed('settings', 3)}</ul>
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
