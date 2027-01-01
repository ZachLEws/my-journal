import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from './store'

/** Chooses between turning pages and dragging a slider, for one section. */
export function ViewSwitch({ section }: { section: string }) {
  const { t } = useTranslation()
  const { journal, set, go } = useStore()
  const slider = journal.settings.views[section] === 'slider'
  if (window.phone) return null
  return (
    <div className="segmented">
      {(['pages', 'slider'] as const).map((view) => (
        <button
          key={view}
          className={(view === 'slider') === slider ? 'active' : ''}
          onClick={() => {
            void set({ views: { ...journal.settings.views, [section]: view } })
            go(section, 0)
          }}
        >
          {t(`view.${view}`)}
        </button>
      ))}
    </div>
  )
}

/** Every page side by side, scrolled with a bar instead of being turned. */
export function Slider<P>({ pages, render }: { pages: P[]; render: (page: P | undefined, index: number) => ReactNode }) {
  const { t } = useTranslation()
  const [position, setPosition] = useState(0)
  const track = useRef<HTMLDivElement>(null)
  const slide = (value: number) => {
    const element = track.current!
    element.scrollLeft = (value / 1000) * (element.scrollWidth - element.clientWidth)
    setPosition(value)
  }
  return (
    <>
      <div className="slider-track" ref={track} onScroll={(e) => {
        const el = e.currentTarget
        setPosition((el.scrollLeft / Math.max(1, el.scrollWidth - el.clientWidth)) * 1000)
      }}>
        {(pages.length ? pages : [undefined]).map((page, i) => (
          <div key={i} className="slide">{render(page, i)}</div>
        ))}
      </div>
      <input className="slider-bar" type="range" min={0} max={1000} value={position} disabled={pages.length <= 2} aria-label={t('view.slider')} onChange={(e) => slide(Number(e.target.value))} />
    </>
  )
}
