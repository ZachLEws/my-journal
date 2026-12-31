import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Board, LegendEntry } from '../../../shared/types'
import { daysInMonth, iso, parts, today, weekday } from '../../../shared/dates'
import { api, useLoad } from '../../core/api'
import { formatDate, monthName, weekdayName } from '../../core/i18n'
import { DeleteButton, Modal } from '../../core/Modal'

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

export function MoodPage() {
  const { t } = useTranslation()
  const [year, month0] = parts(today())
  const [boards, reloadBoards] = useLoad<Board[]>(() => api.listBoards(), [])
  const [selected, setSelected] = useState<number | null>(null)
  const [view, setView] = useState<'year' | 'month'>('year')
  const [shownYear, setYear] = useState(year)
  const [month, setMonth] = useState(month0)
  const [picking, setPicking] = useState<string | null>(null)
  const [form, setForm] = useState<Board | null>(null)

  const board = boards.find((b) => b.id === selected) ?? boards.find((b) => b.isCalendar) ?? boards[0]
  const boardId = board?.id ?? 0
  const [legend, reloadLegend] = useLoad<LegendEntry[]>(() => api.listLegend(boardId), [], [boardId])
  const [marks, reloadMarks] = useLoad(() => api.listMarks(boardId, shownYear), [], [boardId, shownYear])

  const entries = new Map(legend.map((l) => [l.id, l]))
  const byDate = new Map(marks.map((m) => [m.date, entries.get(m.legendId)]))

  const move = (step: number) => {
    if (view === 'year') return setYear(shownYear + step)
    const total = shownYear * 12 + month - 1 + step
    setYear(Math.floor(total / 12))
    setMonth((total % 12) + 1)
  }

  const cell = (date: string, content?: number) => {
    const entry = byDate.get(date)
    const label = [formatDate(date, { day: 'numeric', month: 'long' }), entry?.label].filter(Boolean).join(' · ')
    return (
      <button
        className={`mood-cell ${date === today() ? 'today' : ''}`}
        data-date={date}
        style={{ background: entry?.color }}
        title={label}
        aria-label={label}
        onClick={() => setPicking(date)}
      >
        {content}
      </button>
    )
  }

  const pick = async (legendId: number | null) => {
    await api.setMark(boardId, picking!, legendId)
    setPicking(null)
    reloadMarks()
  }

  return (
    <>
      <header className="page-header">
        <h1>{t('nav.mood')}</h1>
        <div className="segmented">
          {boards.map((b) => (
            <button key={b.id} className={b.id === boardId ? 'active' : ''} onClick={() => setSelected(b.id)}>{b.name}</button>
          ))}
        </div>
        <button onClick={() => setForm({ id: 0, name: '', isCalendar: false })}>+ {t('mood.newBoard')}</button>
      </header>

      {board && (
        <>
          <div className="toolbar">
            <div className="segmented">
              {(['year', 'month'] as const).map((v) => (
                <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>{t(`calendar.${v}`)}</button>
              ))}
            </div>
            <button className="icon" onClick={() => move(-1)} aria-label={t('common.previous')}>‹</button>
            <strong>{view === 'year' ? shownYear : `${monthName(month)} ${shownYear}`}</strong>
            <button className="icon" onClick={() => move(1)} aria-label={t('common.next')}>›</button>
            <span className="spacer" />
            <button onClick={() => setForm(board)}>{t('mood.editBoard')}</button>
          </div>

          <div className="mood-layout">
            {view === 'year' ? (
              <table className="mood-year">
                <thead>
                  <tr><th />{MONTHS.map((m) => <th key={m}>{monthName(m, 'short')}</th>)}</tr>
                </thead>
                <tbody>
                  {range(31).map((day) => (
                    <tr key={day}>
                      <th>{day}</th>
                      {MONTHS.map((m) => (
                        <td key={m}>{day <= daysInMonth(shownYear, m) && cell(iso(shownYear, m, day))}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="mood-month">
                {range(7).map((d) => <span key={d} className="weekday">{weekdayName(d - 1, 'short')}</span>)}
                {range(weekday(iso(shownYear, month, 1))).map((i) => <span key={`blank${i}`} />)}
                {range(daysInMonth(shownYear, month)).map((day) => (
                  <div key={day}>{cell(iso(shownYear, month, day), day)}</div>
                ))}
              </div>
            )}

            <aside className="panel">
              <h2>{t('mood.legend')}</h2>
              {legend.map((entry) => (
                <LegendRow key={entry.id} entry={entry} onChange={() => { reloadLegend(); reloadMarks() }} />
              ))}
              <button onClick={() => void api.saveLegendEntry({ id: 0, boardId, color: '#8ab4d8', label: '' }).then(reloadLegend)}>
                + {t('mood.addColor')}
              </button>
            </aside>
          </div>
        </>
      )}

      {picking && (
        <Modal title={formatDate(picking, { day: 'numeric', month: 'long', year: 'numeric' })} onClose={() => setPicking(null)}>
          <div className="choices">
            {legend.map((l) => (
              <button key={l.id} onClick={() => void pick(l.id)}>
                <span className="swatch" style={{ background: l.color }} />{l.label}
              </button>
            ))}
            {!legend.length && <p className="hint">{t('mood.noColors')}</p>}
          </div>
          <div className="actions"><button onClick={() => void pick(null)}>{t('mood.clear')}</button></div>
        </Modal>
      )}

      {form && (
        <BoardForm
          initial={form}
          onClose={() => setForm(null)}
          onDone={(id) => {
            setForm(null)
            setSelected(id)
            reloadBoards()
          }}
        />
      )}
    </>
  )
}

function LegendRow({ entry, onChange }: { entry: LegendEntry; onChange: () => void }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(entry)
  const save = (next: LegendEntry) => void api.saveLegendEntry(next).then(onChange)
  return (
    <div className="legend-row">
      <input
        type="color"
        value={draft.color}
        aria-label={t('fields.color')}
        onChange={(e) => setDraft({ ...draft, color: e.target.value })}
        onBlur={() => save(draft)}
      />
      <input
        value={draft.label}
        placeholder={t('mood.meaning')}
        onChange={(e) => setDraft({ ...draft, label: e.target.value })}
        onBlur={() => save(draft)}
      />
      <DeleteButton small name={draft.label || t('fields.color')} onConfirm={() => void api.deleteLegendEntry(entry.id).then(onChange)} />
    </div>
  )
}

function BoardForm({ initial, onClose, onDone }: { initial: Board; onClose: () => void; onDone: (id: number | null) => void }) {
  const { t } = useTranslation()
  const [board, setBoard] = useState(initial)
  return (
    <Modal title={t(initial.id ? 'mood.editBoard' : 'mood.newBoard')} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (board.name.trim()) void api.saveBoard({ ...board, name: board.name.trim() }).then(onDone)
        }}
      >
        <label>
          {t('fields.name')}
          <input autoFocus required value={board.name} onChange={(e) => setBoard({ ...board, name: e.target.value })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={board.isCalendar} onChange={(e) => setBoard({ ...board, isCalendar: e.target.checked })} />
          {t('mood.colorsCalendar')}
        </label>
        <div className="actions">
          {initial.id > 0 && <DeleteButton name={initial.name} onConfirm={() => void api.deleteBoard(initial.id).then(() => onDone(null))} />}
          <button type="button" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="primary">{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  )
}
