import type { KeyboardEvent, PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Ordered } from '../../shared/types'
import { Icon } from './icons'
import { api, useStore } from './store'

/**
 * The handle that drags a row to another place in its list. Rows carry `data-sort={group}` and
 * `data-id`; `ids` are those of the group, as shown. Pointer events, so that a finger works too.
 */
export function Grip({ list, group = list, id, ids, name, save }: {
  list: Ordered
  group?: string
  id: number
  ids: number[]
  name: string
  save?: (ids: number[]) => Promise<unknown> // when the order shown is kept some other way
}) {
  const { t } = useTranslation()
  const { act } = useStore()

  const move = (to: number) => {
    const from = ids.indexOf(id)
    if (to < 0 || to >= ids.length || to === from) return
    const next = ids.filter((other) => other !== id)
    next.splice(to, 0, id)
    void act(save ? save(next) : api.reorder(list, next))
  }

  const drag = (start: PointerEvent<HTMLButtonElement>) => {
    if (start.button !== 0) return
    start.preventDefault()
    start.stopPropagation()
    const handle = start.currentTarget
    handle.setPointerCapture(start.pointerId)
    const row = handle.closest('[data-sort]')
    const box = handle.closest('.scroll')
    let target: Element | null = null
    const mark = (next: Element | null) => {
      target?.classList.remove('drop-target')
      target = next
      target?.classList.add('drop-target')
    }
    const over = (e: globalThis.PointerEvent) => {
      if (box) {
        const { top, bottom } = box.getBoundingClientRect()
        if (e.clientY < top + 30) box.scrollTop -= 12
        if (e.clientY > bottom - 30) box.scrollTop += 12
      }
      // The closest row of the same group: a category dragged over a subcategory lands on its parent.
      let found = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-sort]') ?? null
      while (found && found.getAttribute('data-sort') !== group) found = found.parentElement?.closest('[data-sort]') ?? null
      mark(found === row ? null : found)
    }
    const end = (e: globalThis.PointerEvent) => {
      handle.removeEventListener('pointermove', over)
      handle.removeEventListener('pointerup', end)
      handle.removeEventListener('pointercancel', end)
      const dropped = target
      mark(null)
      if (e.type === 'pointerup' && dropped) move(ids.indexOf(Number(dropped.getAttribute('data-id'))))
    }
    handle.addEventListener('pointermove', over)
    handle.addEventListener('pointerup', end)
    handle.addEventListener('pointercancel', end)
  }

  const key = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    e.stopPropagation()
    move(ids.indexOf(id) + (e.key === 'ArrowUp' ? -1 : 1))
  }

  const label = t('common.move', { name })
  return (
    <button type="button" className="grip-handle" aria-label={label} title={label} onPointerDown={drag} onKeyDown={key}>
      <Icon name="grip" size={14} />
    </button>
  )
}
