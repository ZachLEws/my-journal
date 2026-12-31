import { useEffect, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from './icons'

const shell = () => window.shell

/** Follows the pointer from a press until it is released, to move or resize the window. */
function drag(action: 'move' | 'resize', event: PointerEvent) {
  if (event.button !== 0) return
  event.preventDefault()
  const element = event.currentTarget as HTMLElement
  element.setPointerCapture(event.pointerId)
  const from = { x: event.screenX, y: event.screenY }
  shell().send('grab')
  const move = (e: globalThis.PointerEvent) => shell().send(action, e.screenX - from.x, e.screenY - from.y)
  const end = () => {
    element.removeEventListener('pointermove', move)
    element.removeEventListener('lostpointercapture', end)
  }
  element.addEventListener('pointermove', move)
  element.addEventListener('lostpointercapture', end)
}

/** Window buttons, the places to drag the book by and the resize grip. */
export function Frame() {
  const { t } = useTranslation()
  return (
    <>
      <div className="drag top" onPointerDown={(e) => drag('move', e)} />
      <div className="drag binding" onPointerDown={(e) => drag('move', e)} />
      <div className="window-buttons">
        {(['minimize', 'maximize', 'close'] as const).map((action) => (
          <button key={action} aria-label={t(`window.${action}`)} title={t(`window.${action}`)} onClick={() => shell().send(action)}>
            <Icon name={action} size={11} />
          </button>
        ))}
      </div>
      <div className="grip" title={t('window.resize')} onPointerDown={(e) => drag('resize', e)} />
    </>
  )
}

/** Clicks on the see-through parts of the window go to whatever is behind it. */
export function useClickThrough() {
  useEffect(() => {
    let through = false
    const check = (e: MouseEvent) => {
      if (e.buttons) return
      const under = document.elementFromPoint(e.clientX, e.clientY)
      const empty = !under || under.matches('html, body, #root, .stage, .holder, .book, .bookmarks, .bookmarks ul, .spread.shut')
      if (empty !== through) shell().send('passthrough', (through = empty) ? 1 : 0)
    }
    window.addEventListener('mousemove', check)
    return () => window.removeEventListener('mousemove', check)
  }, [])
}
