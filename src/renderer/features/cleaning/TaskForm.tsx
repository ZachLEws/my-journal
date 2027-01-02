import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Frequency, Task, Unit } from '../../../shared/types'
import { FREQUENCIES } from '../../../shared/recurrence'
import { parts } from '../../../shared/dates'
import { monthName, weekdayName } from '../../core/i18n'
import { Modal } from '../../core/Modal'
import { api, useStore } from '../../core/store'

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
/** How many different starting months make sense: every 3 months can start in January, February or March. */
const CYCLE: Partial<Record<Frequency, number>> = { bimonthly: 2, quarterly: 3, fourmonthly: 4 }

export function TaskForm({ initial, onClose }: { initial: Task; onClose: () => void }) {
  const { t } = useTranslation()
  const { act } = useStore()
  const [task, setTask] = useState(initial)
  const saving = useRef(false)
  const set = (patch: Partial<Task>) => setTask({ ...task, ...patch })
  const { frequency, unit } = task
  const custom = frequency === 'custom'
  const byWeekday = frequency === 'weekly' || frequency === 'biweekly' || frequency === 'twoofthree' || (custom && unit === 'week')
  const byDay = !['daily', 'weekly', 'biweekly', 'twoofthree'].includes(frequency) && (!custom || unit === 'month')

  /** Month lists must match the frequency, so they are reset when it changes. */
  function changeFrequency(next: Frequency) {
    const month = parts(task.startDate)[1]
    const months =
      next === 'semiannual' ? [month, ((month + 5) % 12) + 1]
      : next === 'yearly' ? [month]
      : CYCLE[next] ? [((month - 1) % CYCLE[next]!) + 1]
      : []
    set({ frequency: next, months })
  }

  const monthSelect = (label: string, index: number, count = 12) => (
    <label>
      {label}
      <select
        value={task.months[index]}
        onChange={(e) => set({ months: task.months.map((m, i) => (i === index ? Number(e.target.value) : m)) })}
      >
        {range(count).map((m) => <option key={m} value={m + 1}>{monthName(m + 1)}</option>)}
      </select>
    </label>
  )

  return (
    <Modal title={t(initial.id ? 'cleaning.editTask' : 'cleaning.addTask')} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!task.name.trim() || saving.current) return
          saving.current = true
          void act(api.saveTask({ ...task, name: task.name.trim() })).then(onClose)
        }}
      >
        <label>
          {t('fields.name')}
          <input autoFocus required value={task.name} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <label>
          {t('cleaning.frequency')}
          <select value={frequency} onChange={(e) => changeFrequency(e.target.value as Frequency)}>
            {FREQUENCIES.map((f) => <option key={f} value={f}>{t(`frequency.${f}`)}</option>)}
          </select>
        </label>
        {custom && (
          <div className="row">
            <label>
              {t('cleaning.every')}
              <input type="number" min={1} max={120} required value={task.interval} onChange={(e) => set({ interval: Number(e.target.value) })} />
            </label>
            <label>
              {t('cleaning.unit')}
              <select value={unit} onChange={(e) => set({ unit: e.target.value as Unit })}>
                {(['day', 'week', 'month'] as const).map((u) => <option key={u} value={u}>{t(`unit.${u}`)}</option>)}
              </select>
            </label>
          </div>
        )}
        {byWeekday && (
          <label>
            {t('cleaning.weekday')}
            <select value={task.weekday} onChange={(e) => set({ weekday: Number(e.target.value) })}>
              {range(7).map((d) => <option key={d} value={d}>{weekdayName(d)}</option>)}
            </select>
          </label>
        )}
        {frequency === 'semiannual' && (
          <div className="row">
            {monthSelect(t('cleaning.firstMonth'), 0)}
            {monthSelect(t('cleaning.secondMonth'), 1)}
          </div>
        )}
        {frequency === 'yearly' && monthSelect(t('cleaning.month'), 0)}
        {CYCLE[frequency] && monthSelect(t('cleaning.firstMonth'), 0, CYCLE[frequency])}
        {byDay && (
          <label>
            {t('cleaning.dayOfMonth')}
            <input type="number" min={1} max={31} required value={task.dayOfMonth} onChange={(e) => set({ dayOfMonth: Number(e.target.value) })} />
          </label>
        )}
        <label>
          {t('cleaning.startDate')}
          <input type="date" required value={task.startDate} onChange={(e) => set({ startDate: e.target.value })} />
        </label>
        <div className="actions">
          <button type="button" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="primary">{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  )
}
