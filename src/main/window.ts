import { BrowserWindow, ipcMain, screen, type Rectangle } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CANVAS, MIN_WIDTH, type WindowAction } from '../shared/canvas'
import icon from '../../build/icon.png?asset'

const RATIO = CANVAS.width / CANVAS.height

/** A rectangle with the book's proportions that fits on the screen it is on. */
function fit(x: number, y: number, width: number): Rectangle {
  const area = screen.getDisplayMatching({ x, y, width, height: Math.round(width / RATIO) }).workArea
  const w = Math.round(Math.max(MIN_WIDTH, Math.min(width, area.width, area.height * RATIO)))
  const h = Math.round(w / RATIO)
  const keep = (v: number, start: number, room: number) => Math.round(Math.min(Math.max(v, start), start + Math.max(0, room)))
  return { x: keep(x, area.x, area.width - w), y: keep(y, area.y, area.height - h), width: w, height: h }
}

const centred = (area: Rectangle, width: number) => {
  const size = fit(area.x, area.y, width)
  return { ...size, x: area.x + Math.round((area.width - size.width) / 2), y: area.y + Math.round((area.height - size.height) / 2) }
}

export function createWindow(dataDir: string) {
  const file = join(dataDir, 'window.json')
  let bounds: Rectangle
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    bounds = fit(saved.x, saved.y, saved.width)
  } catch {
    bounds = centred(screen.getPrimaryDisplay().workArea, CANVAS.width)
  }

  // No frame and no background: the book is the window.
  const window = new BrowserWindow({
    ...bounds,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false, // a transparent window cannot be resized by its edges; the page has a grip
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: 'My Journal',
    icon,
    webPreferences: { preload: join(__dirname, '../preload/index.js') }
  })
  window.once('ready-to-show', () => window.show())
  window.on('close', () => writeFileSync(file, JSON.stringify(window.getBounds())))
  return window
}

/** Moving, resizing and the buttons that a title bar would normally provide. */
export function handleWindowActions() {
  let start: Rectangle
  let before: Rectangle | null = null // size to return to after "maximize"

  ipcMain.on('window', (event, action: WindowAction, a = 0, b = 0) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return
    // The size is always given again: moving alone can make it drift on scaled screens.
    const place = (next: Rectangle) => window.setBounds(next)
    if (action === 'minimize') window.minimize()
    else if (action === 'close') window.close()
    else if (action === 'passthrough') window.setIgnoreMouseEvents(Boolean(a), { forward: true })
    else if (action === 'grab') start = window.getBounds()
    else if (action === 'move') place({ ...start, x: Math.round(start.x + a), y: Math.round(start.y + b) })
    else if (action === 'resize') place(fit(start.x, start.y, start.width + Math.max(a, b * RATIO)))
    else if (action === 'maximize') {
      const current = window.getBounds()
      const largest = centred(screen.getDisplayMatching(current).workArea, Infinity)
      if (before && current.width >= largest.width - 2) place(before)
      else {
        before = current
        place(largest)
      }
    }
  })
}
