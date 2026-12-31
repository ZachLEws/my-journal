import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Category, JournalEvent } from '../../../shared/types'
import { addDays, addMonths, daysInMonth, iso, parts, today, weekday } from '../../../shared/dates'
import { api, useLoad } from '../../core/api'
import { formatDate, monthName, weekdayName } from '../../core/i18n'
import { DeleteButton, Modal } from '../../core/Modal'
import { EventForm } from './EventForm'
import { Reminders } from './Reminders'

type View = 'year' | 'month' | 'week' | 'day'
const CHIPS = 3
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

async function moodColors(year: number) {
  const board = (await api.listBoards()).find((b) => b.isCalendar)
  if (!board) return new Map<string, string>()
  const legend = new Map((await api.listLegend(board.id)).map((l) => [l.id, l.color]))
  // A month or week can cross into the neighbouring year.
  const marks = (await Promise.all([year - 1, year, year + 1].map((y) => api.listMarks(board.id, y)))).flat()
  return new Map(marks.map((m) => [m.date, legend.get(m.legendId)!]))
}

export function CalendarPage() {
  const { t } = useTranslation()
  const [view, setView] = useState<View>('month')
  const [cursor, setCursor] = useState(today())
  const [dayOpen, setDayOpen] = useState<string | null>(null)
  const [editing, setEditing] = useState<JournalEvent | null>(null)
  const [events, reloadEvents] = useLoad<JournalEvent[]>(() => api.listEvents(), [])
  const [categories, reloadCategories] = useLoad<Category[]>(() => api.listCategories(), [])
  const [year, month] = parts(cursor)
  const [moods] = useLoad(() => moodColors(year), new Map<string, string>(), [year])

  const colorOf = (e: JournalEvent) => categories.find((c) => c.id === e.categoryId)?.color ?? '#7d746a'
  const on = (date: string) => events.filter((e) => e.date === date)
  const newEvent = (date: string): JournalEvent => ({ id: 0, title: '', date, time: '', categoryId: null, notes: '' })

  const move = (step: number) => {
    if (view === 'year') setCursor(addMonths(cursor, 12 * step))
    else if (view === 'month') setCursor(addMonths(cursor, step))
    else setCursor(addDays(cursor, view === 'week' ? 7 * step : step))
  }

  const weekStart = addDays(cursor, -weekday(cursor))
  const title =
    view === 'year' ? String(year)
    : view === 'month' ? `${monthName(month)} ${year}`
    : view === 'day' ? formatDate(cursor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : `${formatDate(weekStart, { day: 'numeric', month: 'short' })} – ${formatDate(addDays(weekStart, 6), { day: 'numeric', month: 'short', year: 'numeric' })}`

  const number = (date: string) => {
    const mood = moods.get(date)
    return (
      <span className={`day-number ${date === today() ? 'today' : ''} ${mood ? 'mood' : ''}`} style={{ background: mood }}>
        {parts(date)[2]}
      </span>
    )
  }

  const day = (date: string, limit: number, faded = false) => {
    const list = on(date)
    return (
      <button key={date} data-date={date} className={`day ${faded ? 'faded' : ''}`} onClick={() => setDayOpen(date)}>
        {number(date)}
        {list.slice(0, limit).map((e) => (
          <span key={e.id} className="chip" style={{ background: colorOf(e) }}>{e.time} {e.title}</span>
        ))}
        {list.length > limit && <span className="more">{t('calendar.more', { count: list.length - limit })}</span>}
      </button>
    )
  }

  const agenda = (date: string) => (
    <div className="agenda">
      {on(date).map((e) => (
        <div key={e.id} className="agenda-row" style={{ borderColor: colorOf(e) }}>
          <div>
            <strong>{e.time} {e.title}</strong>
            {e.notes && <p className="text">{e.notes}</p>}
          </div>
          <button onClick={() => setEditing(e)}>{t('common.edit')}</button>
          <DeleteButton name={e.title} onConfirm={() => void api.deleteEvent(e.id).then(reloadEvents)} />
        </div>
      ))}
      {!on(date).length && <p className="hint">{t('calendar.nothing')}</p>}
      <button className="primary" onClick={() => setEditing(newEvent(date))}>+ {t('calendar.addEvent')}</button>
    </div>
  )

  const first = iso(year, month, 1)
  const gridStart = addDays(first, -weekday(first))
  const cells = Math.ceil((weekday(first) + daysInMonth(year, month)) / 7) * 7
  const weekdays = range(7).map((d) => <span key={d} className="weekday">{weekdayName(d, 'short')}</span>)

  return (
    <>
      <header className="page-header">
        <h1>{t('nav.calendar')}</h1>
        <div className="segmented">
          {(['year', 'month', 'week', 'day'] as const).map((v) => (
            <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>{t(`calendar.${v}`)}</button>
          ))}
        </div>
        <button className="primary" onClick={() => setEditing(newEvent(view === 'day' ? cursor : today()))}>
          + {t('calendar.addEvent')}
        </button>
      </header>
      <div className="toolbar">
        <button className="icon" onClick={() => move(-1)} aria-label={t('common.previous')}>‹</button>
        <strong>{title}</strong>
        <button className="icon" onClick={() => move(1)} aria-label={t('common.next')}>›</button>
        <button onClick={() => setCursor(today())}>{t('calendar.today')}</button>
      </div>

      {view === 'year' && (
        <div className="year">
          {range(12).map((i) => (
            <button
              key={i}
              className="mini-month"
              onClick={() => {
                setCursor(iso(year, i + 1, 1))
                setView('month')
              }}
            >
              <strong>{monthName(i + 1)}</strong>
              <span className="mini-grid">
                {range(weekday(iso(year, i + 1, 1))).map((b) => <span key={`blank${b}`} />)}
                {range(daysInMonth(year, i + 1)).map((d) => <span key={d}>{number(iso(year, i + 1, d + 1))}</span>)}
              </span>
            </button>
          ))}
        </div>
      )}

      {(view === 'month' || view === 'week') && (
        <div className="calendar-layout">
          {view === 'month' ? (
            <div className="month">
              {weekdays}
              {range(cells).map((i) => {
                const date = addDays(gridStart, i)
                return day(date, CHIPS, parts(date)[1] !== month)
              })}
            </div>
          ) : (
            <div className="month week">
              {weekdays}
              {range(7).map((i) => day(addDays(weekStart, i), Infinity))}
            </div>
          )}
          <Reminders
            categories={categories}
            events={events}
            onOpen={setEditing}
            onChange={() => {
              reloadCategories()
              reloadEvents()
            }}
          />
        </div>
      )}

      {view === 'day' && (
        <>
          <p>{number(cursor)}</p>
          {agenda(cursor)}
        </>
      )}

      {dayOpen && (
        <Modal title={formatDate(dayOpen, { weekday: 'long', day: 'numeric', month: 'long' })} onClose={() => setDayOpen(null)}>
          {agenda(dayOpen)}
        </Modal>
      )}
      {editing && (
        <EventForm
          initial={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reloadEvents()
          }}
        />
      )}
    </>
  )
}
