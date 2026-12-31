import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Frequency, Journal, Task } from '../../../shared/types'
import { FREQUENCIES, taskState } from '../../../shared/recurrence'
import { parts, today, weekday } from '../../../shared/dates'
import { Page } from '../../core/book/Page'
import { Icon } from '../../core/icons'
import { formatDate } from '../../core/i18n'
import { DeleteButton } from '../../core/Modal'
import { api, useStore } from '../../core/store'
import { sectionName } from '../registry'
import { cleaningPages, type Block } from './pages'
import { TaskForm } from './TaskForm'

const newTask = (frequency: Frequency): Task => {
  const now = today()
  const [, month, day] = parts(now)
  const cycle = { bimonthly: 2, quarterly: 3, fourmonthly: 4 }[frequency as string]
  return {
    id: 0, name: '', frequency, interval: 3, unit: 'day', weekday: weekday(now), dayOfMonth: day,
    months:
      frequency === 'semiannual' ? [month, ((month + 5) % 12) + 1]
      : frequency === 'yearly' ? [month]
      : cycle ? [((month - 1) % cycle) + 1]
      : [],
    startDate: now
  }
}

const pagesOf = (journal: Journal) => cleaningPages(journal.tasks, journal.settings.cleaningPeriod)
export const cleaningSpreads = (journal: Journal) => Math.ceil(pagesOf(journal).length / 2)

export function CleaningSpread({ spread }: { spread: number }) {
  const { t } = useTranslation()
  const { journal, act, set, go } = useStore()
  const [editing, setEditing] = useState<Task | null>(null)
  const pages = pagesOf(journal)
  const period = journal.settings.cleaningPeriod
  const short = (date: string) => formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' })

  const blocks = (list: Block[] = []) =>
    list.map(({ frequency, tasks }) => (
      <section key={frequency} className="task-group" data-frequency={frequency}>
        <h2>
          {t(`frequency.${frequency}`)}
          <button className="icon" onClick={() => setEditing(newTask(frequency))} aria-label={`${t('cleaning.addTask')} (${t(`frequency.${frequency}`)})`}>
            <Icon name="plus" />
          </button>
        </h2>
        {tasks.map((task) => {
          const done = new Set(journal.completions.filter((c) => c.taskId === task.id).map((c) => c.date))
          const { state, last, next } = taskState(task, done, today())
          return (
            <div key={task.id} className={`task ${state}`}>
              <input
                type="checkbox"
                aria-label={task.name}
                disabled={!last}
                checked={state === 'done'}
                onChange={(e) => void act(api.setCompletion(task.id, last!, e.target.checked))}
              />
              <div>
                <strong>{task.name}</strong>
                <small>
                  {state === 'overdue' && t('cleaning.overdue', { date: short(last!) })}
                  {state === 'due' && t('cleaning.due')}
                  {(state === 'done' || state === 'upcoming') && next && t('cleaning.next', { date: short(next) })}
                </small>
              </div>
              <button className="icon" onClick={() => setEditing(task)} aria-label={t('common.edit')}><Icon name="edit" size={16} /></button>
              <DeleteButton small name={task.name} onConfirm={() => void act(api.deleteTask(task.id))} />
            </div>
          )
        })}
      </section>
    ))

  return (
    <>
      <Page side="left">
        <header className="page-title">
          <h1>{sectionName('cleaning', journal.settings, t)}</h1>
          <label className="inline">
            {t('cleaning.show')}
            <select
              value={period}
              onChange={(e) => {
                void set({ cleaningPeriod: e.target.value as Frequency | 'all' })
                go('cleaning', 0)
              }}
            >
              <option value="all">{t('cleaning.all')}</option>
              {FREQUENCIES.map((f) => <option key={f} value={f}>{t(`frequency.${f}`)}</option>)}
            </select>
          </label>
        </header>
        <div className="page-body">{blocks(pages[spread * 2])}</div>
      </Page>
      <Page side="right">
        <header className="page-title">
          <button className="primary" onClick={() => setEditing(newTask(period === 'all' ? 'weekly' : period))}>+ {t('cleaning.addTask')}</button>
        </header>
        <div className="page-body">{blocks(pages[spread * 2 + 1])}</div>
      </Page>
      {editing && <TaskForm initial={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
