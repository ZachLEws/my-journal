import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { API_METHODS } from '../shared/types'
import { createApi } from './api'
import { readBackup, writeBackup } from './backup'
import { COVER_NAME, removeUnused } from './covers'
import { all, openDatabase } from './db'

// Lets tests run against a throwaway folder instead of the real journal.
if (process.env.JOURNAL_DATA_DIR) app.setPath('userData', process.env.JOURNAL_DATA_DIR)

protocol.registerSchemesAsPrivileged([{ scheme: 'cover', privileges: { standard: true, secure: true } }])

let window: BrowserWindow | null = null

function createWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1040,
    minHeight: 640,
    title: 'My Journal',
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js') }
  })
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  if (process.env.ELECTRON_RENDERER_URL) void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void window.loadFile(join(__dirname, '../renderer/index.html'))
}

function start() {
  const data = app.getPath('userData')
  const coverDir = join(data, 'covers')
  mkdirSync(coverDir, { recursive: true })
  const db = openDatabase(join(data, 'journal.db'))
  const used = all<{ cover: string }>(db, 'SELECT cover FROM items').map((r) => r.cover)
  void removeUnused(coverDir, new Set(used))

  protocol.handle('cover', (request) => {
    const name = new URL(request.url).pathname.slice(1)
    if (!COVER_NAME.test(name)) return new Response(null, { status: 404 })
    return net.fetch(pathToFileURL(join(coverDir, name)).href)
  })

  const filters = [{ name: 'My Journal', extensions: ['json'] }]
  const api = createApi(db, {
    coverDir,
    locale: app.getLocale(),
    async pickImage() {
      const result = await dialog.showOpenDialog(window!, {
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }]
      })
      return result.filePaths[0] ?? null
    },
    async exportBackup() {
      const { filePath } = await dialog.showSaveDialog(window!, { defaultPath: 'my-journal-backup.json', filters })
      if (!filePath) return false
      await writeBackup(db, coverDir, filePath)
      return true
    },
    async importBackup() {
      const { filePaths } = await dialog.showOpenDialog(window!, { properties: ['openFile'], filters })
      if (!filePaths[0]) return false
      // Keep a copy of what is about to be replaced.
      await writeBackup(db, coverDir, join(data, 'before-last-import.json'))
      await readBackup(db, coverDir, filePaths[0])
      return true
    }
  })

  ipcMain.handle('api', (_event, method: (typeof API_METHODS)[number], args: unknown[]) => {
    if (!API_METHODS.includes(method)) throw new Error('Unknown method')
    return (api[method] as (...a: unknown[]) => unknown)(...args)
  })

  createWindow()
}

// Two copies writing to the same database would be a problem, so only one instance runs.
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  void app.whenReady().then(() => {
    start()
    app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow())
  })
  app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit())
}
