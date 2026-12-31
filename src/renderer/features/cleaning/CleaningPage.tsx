import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Frequency, Task } from '../../../shared/types'
import { FREQUENCIES, taskState } from '../../../shared/recurrence'
import { parts, today, weekday } from '../../../shared/dates'
import { api, useLoad } from '../../core/api'
import { formatDate } from '../../core/i18n'
import { DeleteButton } from '../../core/Modal'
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

export function CleaningPage() {
  const { t } = useTranslation()
  const [tasks, reloadTasks] = useLoad<Task[]>(() => api.listTasks(), [])
  const [completions, reloadCompletions] = useLoad<{ taskId: number; date: string }[]>(() => api.listCompletions(), [])
  const [editing, setEditing] = useState<Task | null>(null)
  const short = (date: string) => formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <>
      <header className="page-header">
        <h1>{t('nav.cleaning')}</h1>
        <button className="primary" onClick={() => setEditing(newTask('weekly'))}>+ {t('cleaning.addTask')}</button>
      </header>
      <div className="sections">
        {FREQUENCIES.map((frequency) => (
          <section key={frequency} className="panel" data-frequency={frequency}>
            <h2>
              {t(`frequency.${frequency}`)}
              <button className="icon" onClick={() => setEditing(newTask(frequency))} aria-label={t('cleaning.addTask')}>+</button>
            </h2>
            {tasks.filter((task) => task.frequency === frequency).map((task) => {
              const done = new Set(completions.filter((c) => c.taskId === task.id).map((c) => c.date))
              const { state, last, next } = taskState(task, done, today())
              return (
                <div key={task.id} className={`task ${state}`}>
                  <input
                    type="checkbox"
                    aria-label={task.name}
                    disabled={!last}
                    checked={state === 'done'}
                    onChange={(e) => void api.setCompletion(task.id, last!, e.target.checked).then(reloadCompletions)}
                  />
                  <div>
                    <strong>{task.name}</strong>
                    <small>
                      {state === 'overdue' && t('cleaning.overdue', { date: short(last!) })}
                      {state === 'due' && t('cleaning.due')}
                      {(state === 'done' || state === 'upcoming') && next && t('cleaning.next', { date: short(next) })}
                    </small>
                  </div>
                  <button className="icon" onClick={() => setEditing(task)} aria-label={t('common.edit')}>✎</button>
                  <DeleteButton small name={task.name} onConfirm={() => void api.deleteTask(task.id).then(reloadTasks)} />
                </div>
              )
            })}
          </section>
        ))}
      </div>
      {editing && (
        <TaskForm
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reloadTasks()
          }}
        />
      )}
    </>
  )
}
