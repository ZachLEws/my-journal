import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Board, LegendEntry } from '../../../shared/types'
import { daysInMonth, iso, today, weekday } from '../../../shared/dates'
import { Page } from '../../core/book/Page'
import { Grip } from '../../core/Grip'
import { Icon } from '../../core/icons'
import { formatDate, monthName, weekdayName } from '../../core/i18n'
import { DeleteButton, Modal } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { sectionName } from '../registry'
import { BoardForm } from './BoardForm'

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

export function MoodSpread() {
  const { t } = useTranslation()
  const { journal, ui, setUi, act } = useStore()
  const [picking, setPicking] = useState<string | null>(null)
  const [form, setForm] = useState<Board | null>(null)
  const { view, year, month } = ui.mood
  const show = (patch: Partial<typeof ui.mood>) => setUi((u) => ({ ...u, mood: { ...u.mood, ...patch } }))

  const { boards } = journal
  const board = boards.find((b) => b.id === ui.mood.board) ?? boards.find((b) => b.isCalendar) ?? boards[0]
  const legend = journal.legend.filter((l) => l.boardId === board?.id)
  const entries = new Map(legend.map((l) => [l.id, l]))
  const byDate = new Map(journal.marks.filter((m) => m.boardId === board?.id).map((m) => [m.date, entries.get(m.legendId)]))

  const move = (step: number) => {
    if (view === 'year') return show({ year: year + step })
    const total = year * 12 + month - 1 + step
    show({ year: Math.floor(total / 12), month: (total % 12) + 1 })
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

  const pick = (legendId: number | null) => {
    const date = picking!
    setPicking(null)
    void act(api.setMark(board.id, date, legendId))
  }

  return (
    <>
      <Page side="left">
        <header className="page-title">
          <h1>{board?.name ?? sectionName('mood', journal.settings, t)}</h1>
          <div className="toolbar">
            <button className="icon" onClick={() => move(-1)} aria-label={t('common.previous')}><Icon name="left" /></button>
            <strong className="period">{view === 'year' ? year : `${monthName(month)} ${year}`}</strong>
            <button className="icon" onClick={() => move(1)} aria-label={t('common.next')}><Icon name="right" /></button>
            <span className="spacer" />
            <div className="segmented">
              {(['year', 'month'] as const).map((v) => (
                <button key={v} className={view === v ? 'active' : ''} onClick={() => show({ view: v })}>{t(`calendar.${v}`)}</button>
              ))}
            </div>
          </div>
        </header>
        <div className="page-body">
          {!board ? (
            <p className="hint">{t('mood.noBoard')}</p>
          ) : view === 'year' ? (
            <table className="mood-year">
              <thead>
                <tr><th />{MONTHS.map((m) => <th key={m}>{monthName(m, 'narrow')}</th>)}</tr>
              </thead>
              <tbody>
                {range(31).map((day) => (
                  <tr key={day}>
                    <th>{day}</th>
                    {MONTHS.map((m) => <td key={m}>{day <= daysInMonth(year, m) && cell(iso(year, m, day))}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="mood-month">
              {range(7).map((d) => <span key={d} className="weekday">{weekdayName(d - 1, 'short')}</span>)}
              {range(weekday(iso(year, month, 1))).map((i) => <span key={`blank${i}`} />)}
              {range(daysInMonth(year, month)).map((day) => <div key={day}>{cell(iso(year, month, day), day)}</div>)}
            </div>
          )}
        </div>
      </Page>

      <Page side="right">
        <header className="page-title">
          <h1>{t('mood.legend')}</h1>
          <button onClick={() => setForm(board ?? { id: 0, name: '', isCalendar: true })}>{t(board ? 'mood.editBoard' : 'mood.newBoard')}</button>
        </header>
        <div className="page-body scroll">
          {board && (
            <>
              {legend.map((entry) => <LegendRow key={entry.id} entry={entry} ids={legend.map((l) => l.id)} />)}
              <button onClick={() => void act(api.saveLegendEntry({ id: 0, boardId: board.id, color: '#e59ab0', label: '' }))}>
                + {t('mood.addColor')}
              </button>
            </>
          )}
        </div>
      </Page>

      {picking && (
        <Modal title={formatDate(picking, { day: 'numeric', month: 'long', year: 'numeric' })} onClose={() => setPicking(null)}>
          <div className="choices">
            {legend.map((l) => (
              <button key={l.id} onClick={() => pick(l.id)}>
                <span className="swatch" style={{ background: l.color }} />{l.label}
              </button>
            ))}
            {!legend.length && <p className="hint">{t('mood.noColors')}</p>}
          </div>
          <div className="actions"><button onClick={() => pick(null)}>{t('mood.clear')}</button></div>
        </Modal>
      )}
      {form && (
        <BoardForm
          initial={form}
          onClose={() => setForm(null)}
          onDone={(id) => {
            setForm(null)
            show({ board: id })
          }}
        />
      )}
    </>
  )
}

function LegendRow({ entry, ids }: { entry: LegendEntry; ids: number[] }) {
  const { t } = useTranslation()
  const { act } = useStore()
  const [draft, setDraft] = useState(entry)
  const save = () => {
    if (draft.color !== entry.color || draft.label !== entry.label) void act(api.saveLegendEntry(draft))
  }
  return (
    <div className="legend-row" data-sort="legend" data-id={entry.id}>
      <Grip list="legend" id={entry.id} ids={ids} name={entry.label || t('fields.color')} />
      <input type="color" value={draft.color} aria-label={t('fields.color')} onChange={(e) => setDraft({ ...draft, color: e.target.value })} onBlur={save} />
      <input value={draft.label} placeholder={t('mood.meaning')} onChange={(e) => setDraft({ ...draft, label: e.target.value })} onBlur={save} />
      <DeleteButton small name={draft.label || t('fields.color')} onConfirm={() => void act(api.deleteLegendEntry(entry.id))} />
    </div>
  )
}
