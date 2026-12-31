import { PAGE } from './Page'

/** Half of a copy of the open book, used as one face of the turning sheet. */
function half(source: HTMLElement, side: 'left' | 'right', className: string) {
  const face = document.createElement('div')
  face.className = className
  const copy = source.cloneNode(true) as HTMLElement
  copy.removeAttribute('id')
  copy.style.left = side === 'left' ? '0' : `${-PAGE.width}px`
  face.append(copy)
  return face
}

/**
 * Turns one sheet from the old spread to the new one. The new spread is already underneath;
 * the old page stays visible on the far side until the sheet lands on it.
 */
export function turnSheet(book: HTMLElement, before: HTMLElement, after: HTMLElement, forward: boolean) {
  book.querySelector('.flip')?.remove()
  after.style.clipPath = ''
  // Opening the cover: the inside left page only appears once the sheet lands on it.
  if (before.classList.contains('shut')) after.style.clipPath = 'inset(-10px -10px -10px 50%)'
  const [near, far] = forward ? (['right', 'left'] as const) : (['left', 'right'] as const)
  const layer = document.createElement('div')
  layer.className = 'flip'
  layer.setAttribute('aria-hidden', 'true')
  layer.inert = true
  const sheet = document.createElement('div')
  sheet.className = `sheet ${near}`
  sheet.append(half(before, near, 'face front'), half(after, far, 'face back'))
  layer.append(half(before, far, `still ${far}`), sheet)
  book.append(layer)
  const turn = sheet.animate(
    [{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${forward ? -180 : 180}deg)` }],
    { duration: 650, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' }
  )
  turn.onfinish = () => {
    layer.remove()
    after.style.clipPath = ''
  }
}
