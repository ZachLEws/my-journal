import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { addDays, addMonths, daysInMonth, iso, parts, today, weekday } from '../../../shared/dates'
import { occurrences, type Occurrence } from '../../../shared/events'
import { tasksDue } from '../../../shared/recurrence'
import { PERIOD_COLORS } from '../../../shared/theme'
import type { Task, Work } from '../../../shared/types'
import { textOn } from '../../../shared/theme'
import { workSpread } from '../school/pages'
import { Page } from '../../core/book/Page'
import { Icon } from '../../core/icons'
import { formatDate, monthName, weekdayName, formatTime } from '../../core/i18n'
import { Modal } from '../../core/Modal'
import { api, useStore, type CalendarView } from '../../core/store'
import { sectionName } from '../registry'
import { Categories } from './Categories'
import { colorOf, courseColorOf } from './colors'
import { EventForm, newEvent, type Editing } from './EventForm'

const CHIPS = 3
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

export function CalendarSpread() {
  const { t } = useTranslation()
  const { journal, ui, setUi, act, go } = useStore()
  const [dayOpen, setDayOpen] = useState<string | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [deleting, setDeleting] = useState<Occurrence | null>(null)
  const { view, cursor } = ui.calendar
  const [year, month] = parts(cursor)

  const show = (patch: Partial<typeof ui.calendar>) => setUi((u) => ({ ...u, calendar: { ...u.calendar, ...patch } }))
  const move = (step: number) => {
    if (view === 'year') show({ cursor: addMonths(cursor, 12 * step) })
    else if (view === 'month') show({ cursor: addMonths(cursor, step) })
    else show({ cursor: addDays(cursor, view === 'week' ? 7 * step : step) })
  }

  const first = iso(year, month, 1)
  const weekStart = addDays(cursor, -weekday(cursor))
  const gridStart = view === 'week' ? weekStart : addDays(first, -weekday(first))
  const cells = view === 'week' ? 7 : Math.ceil((weekday(first) + daysInMonth(year, month)) / 7) * 7
  const [from, to] =
    view === 'day' ? [cursor, cursor] : view === 'year' ? [cursor, addDays(cursor, -1)] : [gridStart, addDays(gridStart, cells - 1)]
  const found = occurrences(journal.events, journal.exceptions, from, to)
  const onDay = (date: string) =>
    date >= from && date <= to ? found.filter((o) => o.date === date) : occurrences(journal.events, journal.exceptions, date, date)

  // Day numbers take the color of that day's mood.
  const moodBoard = journal.boards.find((b) => b.isCalendar)?.id
  const colors = new Map(journal.legend.map((l) => [l.id, l.color]))
  const moods = new Map(journal.marks.filter((m) => m.boardId === moodBoard).map((m) => [m.date, colors.get(m.legendId)]))
  const number = (date: string) => {
    const mood = moods.get(date)
    return (
      <span className={`day-number ${date === today() ? 'today' : ''} ${mood ? 'mood' : ''}`} style={{ background: mood }}>
        {parts(date)[2]}
      </span>
    )
  }

  const periodColor = (task: Task) => journal.settings.periodColors[task.frequency] ?? PERIOD_COLORS[task.frequency]
  const done = new Set(journal.completions.map((c) => `${c.taskId} ${c.date}`))

  const schoolOn = (date: string) => journal.works.filter((w) => w.date === date)
  // The course gives the color, the dot tells an exam from an assignment.
  const schoolColor = (work: Work) => courseColorOf(journal.categories, work.courseId)
  const dot = (work: Work) => <i className="kind-dot" style={{ background: journal.settings.schoolColors[work.kind] }} title={t(`school.${work.kind}`)} />
  const openWork = (work: Work) => go('school', workSpread(journal, work.id))

  /** Everything on a date: school first, then events, then the cleaning tasks that fall due. */
  const chips = (date: string) => [
    ...schoolOn(date).map((work) => (
      <span
        key={`work${work.id}`}
        className={`chip school-chip ${work.kind}`}
        style={{ background: schoolColor(work), color: textOn(schoolColor(work)) }}
        onClick={(e) => {
          e.stopPropagation()
          openWork(work)
        }}
      >
        <span>{work.title}</span>
        {dot(work)}
      </span>
    )),
    ...onDay(date).map(({ event }) => (
      <span key={event.id} className="chip" style={{ background: colorOf(journal.categories, event.categoryId) }}>
        {formatTime(event.time, journal.settings.timeFormat)} {event.title}
      </span>
    )),
    ...tasksDue(journal.tasks, date).map((task) => (
      <span key={`task${task.id}`} className={`chip task-chip ${done.has(`${task.id} ${date}`) ? 'done' : ''}`} style={{ borderColor: periodColor(task) }}>
        {task.name}
      </span>
    ))
  ]

  const remove = (o: Occurrence) =>
    o.event.repeat ? setDeleting(o) : void act(api.deleteEvent(o.event.id))

  const agenda = (date: string) => (
    <div className="agenda">
      {onDay(date).map((o) => (
        <div key={o.event.id} className="agenda-row" style={{ borderColor: colorOf(journal.categories, o.event.categoryId) }}>
          <div>
            <strong>{formatTime(o.event.time, journal.settings.timeFormat)} {o.event.title}</strong>
            {o.event.repeat && <small>{t(`frequency.${o.event.repeat}`)}</small>}
            {o.event.notes && <p className="text">{o.event.notes}</p>}
          </div>
          <button className="icon" onClick={() => setEditing(o)} aria-label={t('common.edit')}><Icon name="edit" size={16} /></button>
          <button className="icon" onClick={() => remove(o)} aria-label={t('common.delete')}><Icon name="trash" size={16} /></button>
        </div>
      ))}
      {schoolOn(date).map((work) => (
        <div key={`work${work.id}`} className="agenda-row" style={{ borderColor: schoolColor(work) }}>
          <div>
            <strong>{work.title}</strong>
            <small>{t(`school.${work.kind}`)} · {journal.courses.find((c) => c.id === work.courseId)?.name}</small>
          </div>
          {dot(work)}
          <button onClick={() => openWork(work)}>{t('school.openPage')}</button>
        </div>
      ))}
      {tasksDue(journal.tasks, date).map((task) => (
        <label key={`task${task.id}`} className="agenda-row check" style={{ borderColor: periodColor(task) }}>
          <input
            type="checkbox"
            checked={done.has(`${task.id} ${date}`)}
            // A task cannot be ticked before its day.
            disabled={date > today()}
            onChange={(e) => void act(api.setCompletion(task.id, date, e.target.checked))}
          />
          <div>
            <strong>{task.name}</strong>
            <small>{t('nav.cleaning')} · {t(`frequency.${task.frequency}`)}</small>
          </div>
        </label>
      ))}
      {!chips(date).length && <p className="hint">{t('calendar.nothing')}</p>}
      <button className="primary" onClick={() => setEditing(newEvent(date))}>+ {t('calendar.addEvent')}</button>
    </div>
  )

  const short = (date: string) => formatDate(date, { day: 'numeric', month: 'short' })
  const title =
    view === 'year' ? String(year)
    : view === 'month' ? `${monthName(month)} ${year}`
    : view === 'day' ? formatDate(cursor, { weekday: 'long', day: 'numeric', month: 'long' })
    : `${short(weekStart)} – ${short(addDays(weekStart, 6))}`

  return (
    <>
      <Page side="left">
        <header className="page-title">
          <h1>{sectionName('calendar', journal.settings, t)}</h1>
          <div className="segmented">
            {(['year', 'month', 'week', 'day'] as CalendarView[]).map((v) => (
              <button key={v} className={view === v ? 'active' : ''} onClick={() => show({ view: v })}>{t(`calendar.${v}`)}</button>
            ))}
          </div>
          <div className="toolbar">
            <button className="icon" onClick={() => move(-1)} aria-label={t('common.previous')}><Icon name="left" /></button>
            <strong className="period">{title}</strong>
            <button className="icon" onClick={() => move(1)} aria-label={t('common.next')}><Icon name="right" /></button>
            <span className="spacer" />
            <button onClick={() => show({ cursor: today() })}>{t('calendar.today')}</button>
          </div>
        </header>

        <div className="page-body">
          {view === 'month' && (
            <div className="month">
              {range(7).map((d) => <span key={d} className="weekday">{weekdayName(d, 'short')}</span>)}
              {range(cells).map((i) => {
                const date = addDays(gridStart, i)
                const list = chips(date)
                return (
                  <button key={date} data-date={date} className={`day ${parts(date)[1] !== month ? 'faded' : ''}`} onClick={() => setDayOpen(date)}>
                    {number(date)}
                    {list.slice(0, CHIPS)}
                    {list.length > CHIPS && <span className="more">{t('calendar.more', { count: list.length - CHIPS })}</span>}
                  </button>
                )
              })}
            </div>
          )}

          {view === 'week' && (
            <div className="week">
              {range(7).map((i) => {
                const date = addDays(weekStart, i)
                return (
                  <button key={date} data-date={date} className="week-day" onClick={() => setDayOpen(date)}>
                    <span className="weekday">{weekdayName(i, 'short')}</span>
                    {number(date)}
                    <span className="chips">{chips(date)}</span>
                  </button>
                )
              })}
            </div>
          )}

          {view === 'day' && (
            <>
              <p>{number(cursor)}</p>
              {agenda(cursor)}
            </>
          )}

          {view === 'year' && (
            <div className="year">
              {range(12).map((i) => (
                <button key={i} className="mini-month" onClick={() => show({ view: 'month', cursor: iso(year, i + 1, 1) })}>
                  <strong>{monthName(i + 1)}</strong>
                  <span className="mini-grid">
                    {range(weekday(iso(year, i + 1, 1))).map((b) => <span key={`blank${b}`} />)}
                    {range(daysInMonth(year, i + 1)).map((d) => <span key={d}>{number(iso(year, i + 1, d + 1))}</span>)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Page>

      <Page side="right">
        <header className="page-title">
          <h1>{t('calendar.categories')}</h1>
          <button className="primary" onClick={() => setEditing(newEvent(view === 'day' ? cursor : today()))}>+ {t('calendar.addEvent')}</button>
        </header>
        <div className="page-body scroll">
          <Categories onOpen={setEditing} />
        </div>
      </Page>

      {dayOpen && (
        <Modal title={formatDate(dayOpen, { weekday: 'long', day: 'numeric', month: 'long' })} onClose={() => setDayOpen(null)}>
          {agenda(dayOpen)}
        </Modal>
      )}
      {editing && <EventForm editing={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <Modal title={t('common.confirmTitle')} onClose={() => setDeleting(null)}>
          <p>{t('repeat.delete', { name: deleting.event.title, date: formatDate(deleting.date, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>
          <div className="actions">
            <button onClick={() => setDeleting(null)}>{t('common.cancel')}</button>
            <button className="danger" onClick={() => void act(api.skipOccurrence(deleting.event.id, deleting.date)).then(() => setDeleting(null))}>
              {t('repeat.deleteOne')}
            </button>
            <button className="danger" onClick={() => void act(api.deleteEvent(deleting.event.id)).then(() => setDeleting(null))}>
              {t('repeat.deleteAll')}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
