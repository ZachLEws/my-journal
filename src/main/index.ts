import { app, BrowserWindow, dialog, ipcMain, net, protocol, session, shell } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { API_METHODS } from '../shared/types'
import { createApi } from './api'
import { readBackup, writeBackup } from './backup'
import { COVER_NAME, removeUnused, usedImages } from './covers'
import { openDatabase } from './db'
import { createWindow, handleWindowActions } from './window'

// Lets tests run against a throwaway folder instead of the real journal.
if (process.env.JOURNAL_DATA_DIR) app.setPath('userData', process.env.JOURNAL_DATA_DIR)

protocol.registerSchemesAsPrivileged([{ scheme: 'cover', privileges: { standard: true, secure: true } }])

let window: BrowserWindow | null = null

function openWindow() {
  window = createWindow(app.getPath('userData'))
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  // Nowhere but the journal itself; it reloads after an import.
  window.webContents.on('will-navigate', (event) => {
    if (event.url !== window?.webContents.getURL()) event.preventDefault()
  })
  // The development server, never followed by an installed app.
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void window.loadFile(join(__dirname, '../renderer/index.html'))
}

function start() {
  const data = app.getPath('userData')
  const coverDir = join(data, 'covers')
  mkdirSync(coverDir, { recursive: true })
  const db = openDatabase(join(data, 'journal.db'))
  void removeUnused(coverDir, new Set(usedImages(db)))

  // The journal asks for no camera, microphone, location or notifications.
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, allow) => allow(false))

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
    async pickFiles(one) {
      const result = await dialog.showOpenDialog(window!, { properties: one ? ['openFile'] : ['openFile', 'multiSelections'] })
      return result.filePaths
    },
    async openFile(path) {
      const problem = await shell.openPath(path)
      if (problem) shell.showItemInFolder(path)
    },
    showFile: (path) => shell.showItemInFolder(path),
    openExternal: (url) => shell.openExternal(url),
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

  handleWindowActions()
  openWindow()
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
    app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && openWindow())
  })
  app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit())
}
