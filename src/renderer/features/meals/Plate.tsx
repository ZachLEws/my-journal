import { useState, type PointerEvent } from 'react'
import type { Meal } from '../../../shared/types'
import { coverUrl } from '../../core/items'
import { LocalImage } from '../../core/LocalImage'

type Crop = Pick<Meal, 'picture' | 'zoom' | 'x' | 'y'>

/** The picture covers the whole circle, so it can only be moved as far as its edges allow. */
export function limit({ zoom, x, y }: Crop, ratio: number) {
  const within = (v: number, side: number) => Math.max(-(side * zoom - 1) / 2, Math.min((side * zoom - 1) / 2, v))
  return { x: within(x, Math.max(1, ratio)), y: within(y, Math.max(1, 1 / ratio)) }
}

/** A round picture on a plate, the rim left showing around it. `onMove` makes it draggable. */
export function Plate({ crop, name, onMove }: { crop: Crop; name: string; onMove?: (offset: { x: number; y: number }) => void }) {
  const [ratio, setRatio] = useState(1)
  const offset = limit(crop, ratio)

  function grab(event: PointerEvent) {
    if (!onMove || !crop.picture) return
    event.preventDefault()
    const circle = event.currentTarget as HTMLElement
    const size = circle.getBoundingClientRect().width
    const from = { x: event.clientX, y: event.clientY }
    circle.setPointerCapture(event.pointerId)
    const move = (e: globalThis.PointerEvent) =>
      onMove(limit({ ...crop, x: offset.x + (e.clientX - from.x) / size, y: offset.y + (e.clientY - from.y) / size }, ratio))
    const end = () => {
      circle.removeEventListener('pointermove', move)
      circle.removeEventListener('lostpointercapture', end)
    }
    circle.addEventListener('pointermove', move)
    circle.addEventListener('lostpointercapture', end)
  }

  return (
    <span className="plate">
      <span className={`food ${onMove && crop.picture ? 'movable' : ''}`} onPointerDown={grab}>
        {crop.picture ? (
          <LocalImage
            src={coverUrl(crop.picture)}
            alt={name}
            draggable={false}
            onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || 1)}
            style={{
              width: `${Math.max(1, ratio) * crop.zoom * 100}%`,
              height: `${Math.max(1, 1 / ratio) * crop.zoom * 100}%`,
              left: `${50 + offset.x * 100}%`,
              top: `${50 + offset.y * 100}%`
            }}
          />
        ) : (
          <span className="empty">{name}</span>
        )}
      </span>
    </span>
  )
}
