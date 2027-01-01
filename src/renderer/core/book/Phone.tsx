import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../icons'
import { PAGE } from './Page'

/** Room around the book for its binding. */
const EDGE = 7
const BAR = 52

export type Side = 'left' | 'right'

/** A tall screen shows one page at a time; a wide one shows the open book. */
export function usePhoneFit(phone: boolean) {
  const measure = () => {
    // The screen, not the window: the keyboard must not turn a tall screen into a wide one.
    const single = window.screen.height > window.screen.width
    const width = (single ? PAGE.width : PAGE.width * 2) + EDGE * 2
    const height = PAGE.height + EDGE * 2
    const room = single ? window.screen.height - BAR - 80 : window.innerHeight - BAR
    return { single, width, height, scale: Math.min(window.innerWidth / width, room / height) }
  }
  const [fit, setFit] = useState(measure)
  useLayoutEffect(() => {
    if (!phone) return
    const update = () => setFit(measure())
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [phone])
  return fit
}

/** What must keep its own sideways drags. */
const DRAGGABLE = 'input, textarea, select, .postit, .decoration, .food.movable, .cover-tools'

/** The book on a phone, with the bookmarks in a drawer and the page buttons below. */
export function PhoneBook({ fit, side, closed, current, editing, onStep, bookmarks, children }: {
  fit: ReturnType<typeof usePhoneFit>
  side: Side
  closed: boolean
  current: string
  editing: boolean
  onStep: (by: 1 | -1) => void
  bookmarks: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const start = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => setOpen(false), [current])

  useEffect(() => {
    window.__journalBack = () => {
      const dialog = [...document.querySelectorAll('dialog[open]')].pop()
      if (dialog) dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
      else if (open) setOpen(false)
      else if (!closed) onStep(-1)
      else return false
      return true
    }
    // Leaving the app saves what is being typed.
    const leave = () => document.hidden && (document.activeElement as HTMLElement | null)?.blur()
    document.addEventListener('visibilitychange', leave)
    return () => document.removeEventListener('visibilitychange', leave)
  })

  const touchStart = (e: TouchEvent) => {
    const busy = (e.target as Element).closest(DRAGGABLE)
    start.current = !busy && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
  }
  const touchEnd = (e: TouchEvent) => {
    const from = start.current
    start.current = null
    if (!from) return
    const x = e.changedTouches[0].clientX - from.x
    const y = e.changedTouches[0].clientY - from.y
    if (Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y)) onStep(x < 0 ? 1 : -1)
  }

  const shift = fit.single && side === 'right' ? PAGE.width : 0
  return (
    <div className={`phone ${fit.single ? 'single' : ''}`}>
      <main onTouchStart={touchStart} onTouchEnd={touchEnd}>
        <div className="phone-view" style={{ width: fit.width * fit.scale, height: fit.height * fit.scale }}>
          <div className="phone-scale" style={{ transform: `scale(${fit.scale}) translate(${EDGE - shift}px, ${EDGE}px)` }}>
            {children}
          </div>
        </div>
      </main>
      <footer>
        <button className="icon" onClick={() => setOpen(true)} aria-label={t('bookmarks.label')}>
          <Icon name="index" size={24} />
        </button>
        <button className="icon" disabled={closed || editing} onClick={() => onStep(-1)} aria-label={t('book.previous')}>‹</button>
        <button className="icon" disabled={editing} onClick={() => onStep(1)} aria-label={t('book.next')}>›</button>
      </footer>
      <div className={`drawer ${open ? 'open' : ''}`} onClick={() => setOpen(false)}>
        <div onClick={(e) => e.stopPropagation()}>{bookmarks}</div>
      </div>
    </div>
  )
}
