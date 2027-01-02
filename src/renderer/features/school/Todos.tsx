import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Todo } from '../../../shared/types'
import { fits, progressOf } from '../../../shared/progress'
import { Grip } from '../../core/Grip'
import { DeleteButton } from '../../core/Modal'
import { api, useStore } from '../../core/store'

const toNumber = (text: string) => (text.trim() ? Number(text) : null)

export function Todos({ workId }: { workId: number }) {
  const { t } = useTranslation()
  const { journal, act } = useStore()
  const [text, setText] = useState('')
  const [percent, setPercent] = useState('')
  const [refused, setRefused] = useState(false)
  const todos = journal.todos.filter((todo) => todo.workId === workId)
  const { shares, scaled } = progressOf(todos)
  const save = (record: Partial<Todo> & { id: number }) => void act(api.saveRecord('todo', record))

  function add(event: FormEvent) {
    event.preventDefault()
    if (!text.trim()) return
    const value = toNumber(percent)
    if (!fits(todos, 0, value)) return setRefused(true)
    setRefused(false)
    save({ id: 0, workId, text: text.trim(), percent: value, done: false })
    setText('')
    setPercent('')
  }

  return (
    <div className="todos">
      <ul>
        {todos.map((todo, i) => (
          <li key={todo.id} data-sort="todos" data-id={todo.id}>
            <Grip list="todos" id={todo.id} ids={todos.map((other) => other.id)} name={todo.text} />
            <input type="checkbox" checked={todo.done} aria-label={todo.text} onChange={(e) => save({ id: todo.id, done: e.target.checked })} />
            <input
              className="todo-text"
              defaultValue={todo.text}
              aria-label={t('school.task')}
              onBlur={(e) => e.target.value.trim() && e.target.value !== todo.text && save({ id: todo.id, text: e.target.value.trim() })}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            <input
              key={`${todo.percent}`}
              className="todo-share"
              type="number"
              min={1}
              max={100}
              step="any"
              defaultValue={todo.percent ?? ''}
              placeholder={`${Math.round(shares[i])}`}
              aria-label={`% ${todo.text}`}
              onBlur={(e) => {
                const value = toNumber(e.target.value)
                if (value === todo.percent) return
                if (!fits(todos, todo.id, value)) {
                  e.target.value = String(todo.percent ?? '')
                  return setRefused(true)
                }
                setRefused(false)
                save({ id: todo.id, percent: value })
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            <span>%</span>
            <DeleteButton small name={todo.text} onConfirm={() => void act(api.deleteRecord('todo', todo.id))} />
          </li>
        ))}
      </ul>
      <form className="row" onSubmit={add}>
        <input value={text} placeholder={t('school.newTask')} aria-label={t('school.newTask')} onChange={(e) => setText(e.target.value)} />
        <input className="todo-share" type="number" min={1} max={100} step="any" value={percent} placeholder="%" aria-label={t('school.share')} onChange={(e) => setPercent(e.target.value)} />
        <button type="submit">{t('school.add')}</button>
      </form>
      {refused && <p className="warning" role="alert">{t('school.over100')}</p>}
      {scaled && <p className="hint">{t('school.scaled')}</p>}
    </div>
  )
}
