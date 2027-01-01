import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Decoration } from '../../../shared/types'
import { PAGE } from '../../core/book/Page'
import { Icon, Sticker, STICKERS } from '../../core/icons'
import { coverUrl } from '../../core/items'
import { LocalImage } from '../../core/LocalImage'
import { api, useStore } from '../../core/store'

type Grab = 'move' | 'resize' | 'rotate'

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

export function CoverPage({ editing, setEditing, scale }: { editing: boolean; setEditing: (v: boolean) => void; scale: number }) {
  const { t } = useTranslation()
  const { journal, act, set } = useStore()
  const [list, setList] = useState(journal.decorations)
  const [selected, setSelected] = useState<number | null>(null)
  const latest = useRef(list)
  useEffect(() => {
    latest.current = journal.decorations
    setList(journal.decorations)
  }, [journal.decorations])

  const show = (next: Decoration[]) => {
    latest.current = next
    setList(next)
  }
  const keep = () => void act(api.saveDecorations(latest.current))
  const update = (index: number, patch: Partial<Decoration>) => show(latest.current.map((d, i) => (i === index ? { ...d, ...patch } : d)))
  const current = selected === null ? undefined : list[selected]

  const add = (patch: Pick<Decoration, 'kind' | 'content' | 'w' | 'h'>) => {
    show([...latest.current, { x: (PAGE.width - patch.w) / 2, y: (PAGE.height - patch.h) / 2, rotation: 0, color: '#7a2f4b', font: 'hand', size: 40, ...patch }])
    setSelected(latest.current.length - 1)
    keep()
  }
  /** Moves the selected decoration to the front or the back. */
  const restack = (front: boolean) => {
    const rest = latest.current.filter((_, i) => i !== selected)
    show(front ? [...rest, current!] : [current!, ...rest])
    setSelected(front ? rest.length : 0)
    keep()
  }
  const remove = () => {
    show(latest.current.filter((_, i) => i !== selected))
    setSelected(null)
    keep()
  }

  function grab(event: PointerEvent, index: number, mode: Grab) {
    if (!editing) return
    event.preventDefault()
    event.stopPropagation()
    setSelected(index)
    const start = latest.current[index]
    const element = (event.currentTarget as HTMLElement).closest('.decoration')!
    const box = element.getBoundingClientRect()
    const centre = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    const from = { x: event.clientX, y: event.clientY }
    let moved = false

    const move = (e: globalThis.PointerEvent) => {
      // The book is scaled to the window, so screen distances are converted to page pixels.
      const dx = (e.clientX - from.x) / scale
      const dy = (e.clientY - from.y) / scale
      moved = true
      if (mode === 'move') {
        update(index, { x: clamp(start.x + dx, -start.w / 2, PAGE.width - start.w / 2), y: clamp(start.y + dy, -start.h / 2, PAGE.height - start.h / 2) })
      } else if (mode === 'resize') {
        const angle = (-start.rotation * Math.PI) / 180
        const w = Math.max(30, start.w + dx * Math.cos(angle) - dy * Math.sin(angle))
        const h = Math.max(24, start.h + dx * Math.sin(angle) + dy * Math.cos(angle))
        update(index, { w, h })
      } else {
        update(index, { rotation: Math.round((Math.atan2(e.clientY - centre.y, e.clientX - centre.x) * 180) / Math.PI + 90) })
      }
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      if (moved) keep()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
  }

  const content = (d: Decoration) => {
    if (d.kind === 'image') return <LocalImage src={coverUrl(d.content)} alt="" draggable={false} />
    if (d.kind === 'sticker') return <Sticker name={d.content} />
    return <span className={`cover-text ${d.font}`} style={{ color: d.color, fontSize: d.size }}>{d.content}</span>
  }

  return (
    <>
      <section className="cover-page" style={{ '--cover': journal.settings.coverColor } as CSSProperties} onPointerDown={() => setSelected(null)}>
        <div className="cover-area">
          {list.map((d, i) => (
            <div
              key={i}
              className={`decoration ${d.kind} ${editing && selected === i ? 'selected' : ''}`}
              data-content={d.content}
              style={{ left: d.x, top: d.y, width: d.w, height: d.h, transform: `rotate(${d.rotation}deg)` }}
              onPointerDown={(e) => grab(e, i, 'move')}
            >
              {content(d)}
              {editing && selected === i && (
                <>
                  <span className="handle rotate" title={t('cover.rotate')} onPointerDown={(e) => grab(e, i, 'rotate')} />
                  <span className="handle resize" title={t('cover.resize')} onPointerDown={(e) => grab(e, i, 'resize')} />
                </>
              )}
            </div>
          ))}
        </div>
        <button
          className="decorate"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            setSelected(null)
            setEditing(!editing)
          }}
        >
          <Icon name="edit" size={15} /> {t(editing ? 'cover.done' : 'cover.decorate')}
        </button>
      </section>

      {editing && (
        <aside className="cover-tools">
          <h2>{t('cover.add')}</h2>
          <div className="row">
            <button onClick={() => add({ kind: 'text', content: t('cover.newText'), w: 260, h: 70 })}>{t('cover.text')}</button>
            <button onClick={() => void api.pickCover().then((name) => name && add({ kind: 'image', content: name, w: 220, h: 220 }))}>
              {t('cover.picture')}
            </button>
          </div>
          <div className="stickers">
            {STICKERS.map((name) => {
              const tape = name === 'tape' || name === 'stripes'
              return (
                <button key={name} aria-label={t(`sticker.${name}`)} title={t(`sticker.${name}`)} onClick={() => add({ kind: 'sticker', content: name, w: tape ? 160 : 100, h: tape ? 44 : 100 })}>
                  <Sticker name={name} />
                </button>
              )
            })}
          </div>
          <label className="inline">
            {t('cover.color')}
            <input type="color" value={journal.settings.coverColor} onChange={(e) => void set({ coverColor: e.target.value })} />
          </label>

          {current && (
            <div className="selection">
              <h2>{t('cover.selected')}</h2>
              {current.kind === 'text' && (
                <>
                  <label>
                    {t('cover.text')}
                    <textarea rows={2} value={current.content} onChange={(e) => update(selected!, { content: e.target.value })} onBlur={keep} />
                  </label>
                  <div className="row">
                    <label>
                      {t('cover.font')}
                      <select
                        value={current.font}
                        onChange={(e) => {
                          update(selected!, { font: e.target.value as Decoration['font'] })
                          keep()
                        }}
                      >
                        <option value="hand">{t('cover.hand')}</option>
                        <option value="serif">{t('cover.serif')}</option>
                      </select>
                    </label>
                    <label>
                      {t('fields.color')}
                      <input type="color" value={current.color} onChange={(e) => update(selected!, { color: e.target.value })} onBlur={keep} />
                    </label>
                  </div>
                  <label>
                    {t('cover.size')}
                    <input type="range" min={14} max={120} value={current.size} onChange={(e) => update(selected!, { size: Number(e.target.value) })} onPointerUp={keep} onKeyUp={keep} />
                  </label>
                </>
              )}
              <div className="row">
                <button onClick={() => restack(true)}>{t('cover.front')}</button>
                <button onClick={() => restack(false)}>{t('cover.back')}</button>
                <button className="danger" onClick={remove}>{t('common.delete')}</button>
              </div>
            </div>
          )}
        </aside>
      )}
    </>
  )
}
