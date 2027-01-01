import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Journal, Settings } from '../shared/types'
import { api, initialUi, StoreContext, type Store } from './core/store'
import { Bookmarks } from './core/book/Bookmarks'
import { turnSheet } from './core/book/flip'
import { PAGE, PageNumber } from './core/book/Page'
import { Frame, useClickThrough } from './core/frame'
import { CoverPage } from './features/cover/CoverPage'
import { CANVAS, MARGIN, TABS } from '../shared/canvas'
import { bookOrder, SECTIONS } from './features/registry'

export function App({ initial }: { initial: Journal }) {
  const { t } = useTranslation()
  const [journal, setJournal] = useState(initial)
  const [ui, setUi] = useState(initialUi)
  const [nav, setNav] = useState({ section: 'cover', spread: 0 })
  const [editingCover, setEditingCover] = useState(false)
  const [failed, setFailed] = useState(false)
  const [scale, setScale] = useState(1)
  const book = useRef<HTMLDivElement>(null)
  const spreadRef = useRef<HTMLDivElement>(null)
  const turning = useRef<{ before: HTMLElement; forward: boolean } | null>(null)

  const reload = useCallback(async () => setJournal(await api.load()), [])
  const act = useCallback(async <T,>(change: Promise<T>) => {
    const result = await change
    await reload()
    return result
  }, [reload])
  const set = useCallback((patch: Partial<Settings>) => act(api.setSettings(patch)), [act])

  const order = bookOrder(journal.settings)
  const count = (id: string) => SECTIONS.find((s) => s.id === id)?.spreads(journal, ui) ?? 1
  const spread = Math.min(nav.spread, count(nav.section) - 1)
  let firstPage = 1
  for (const id of order.slice(1, order.indexOf(nav.section))) firstPage += 2 * count(id)
  firstPage += 2 * spread

  const go = (section: string, to = 0) => {
    const here = order.indexOf(nav.section)
    const there = order.indexOf(section)
    if (there === here && to === spread) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!still && spreadRef.current) {
      turning.current = {
        before: spreadRef.current.cloneNode(true) as HTMLElement,
        forward: there > here || (there === here && to > spread)
      }
    }
    setEditingCover(false)
    setNav({ section, spread: to })
  }

  const step = (by: 1 | -1) => {
    const next = spread + by
    if (next >= 0 && next < count(nav.section)) return go(nav.section, next)
    const id = order[order.indexOf(nav.section) + by]
    if (id) go(id, by > 0 ? 0 : count(id) - 1)
  }

  // The new pages are in place but not painted yet: lay the turning sheet over them.
  useLayoutEffect(() => {
    const turn = turning.current
    turning.current = null
    if (turn && book.current && spreadRef.current) turnSheet(book.current, turn.before, spreadRef.current, turn.forward)
  }, [nav])

  // The window keeps the proportions of the book, which is scaled to fill it.
  useLayoutEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / CANVAS.width, window.innerHeight / CANVAS.height))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  useClickThrough()

  // The colors chosen in Settings, used by the whole stylesheet.
  const { theme, furniture, schoolColors } = journal.settings
  useLayoutEffect(() => {
    for (const [name, value] of Object.entries({ ...theme, ...furniture, ...schoolColors })) {
      document.documentElement.style.setProperty(`--${name}`, value)
    }
  }, [theme, furniture, schoolColors])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const busy = document.querySelector('dialog[open]') || (e.target as HTMLElement).closest('input, textarea, select')
      if (busy || editingCover) return
      if (e.key === 'ArrowRight') step(1)
      if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    const show = () => setFailed(true)
    window.addEventListener('unhandledrejection', show)
    return () => window.removeEventListener('unhandledrejection', show)
  }, [])

  const store: Store = { journal, ui, setUi, act, set, go }
  const Section = SECTIONS.find((s) => s.id === nav.section)
  const closed = nav.section === 'cover'
  const side = journal.settings.bookmarkSide

  return (
    <StoreContext.Provider value={store}>
      <div className="stage" style={{ width: CANVAS.width, height: CANVAS.height, transform: `scale(${scale})` }}>
        {failed && (
          <p className="error" role="alert">
            {t('common.error')} <button className="icon" onClick={() => setFailed(false)}>OK</button>
          </p>
        )}
        <div className={`holder ${closed && !editingCover ? 'closed' : ''} tabs-${side}`} style={{ left: MARGIN + (side === 'left' ? TABS : 0), top: MARGIN }}>
          <div className="book" ref={book} style={{ width: PAGE.width * 2, height: PAGE.height }}>
            <div className={`spread ${closed ? 'shut' : ''}`} ref={spreadRef} data-section={nav.section} data-spread={spread}>
              {closed ? (
                <CoverPage editing={editingCover} setEditing={setEditingCover} scale={scale} />
              ) : (
                Section && (
                  <PageNumber.Provider value={firstPage}>
                    <Section.Spread key={nav.section} spread={spread} />
                  </PageNumber.Provider>
                )
              )}
            </div>
            {!(closed && editingCover) && (
              <>
                {!closed && <button className="turn previous" onClick={() => step(-1)} aria-label={t('book.previous')} />}
                <button className="turn next" onClick={() => step(1)} aria-label={t('book.next')} />
              </>
            )}
          </div>
          <Bookmarks current={nav.section} />
          <Frame />
        </div>
      </div>
    </StoreContext.Provider>
  )
}
