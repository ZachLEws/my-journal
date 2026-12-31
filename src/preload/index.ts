import { contextBridge, ipcRenderer } from 'electron'
import { API_METHODS } from '../shared/types'
import type { WindowAction } from '../shared/canvas'

contextBridge.exposeInMainWorld(
  'journal',
  Object.fromEntries(
    API_METHODS.map((method) => [method, (...args: unknown[]) => ipcRenderer.invoke('api', method, args)])
  )
)

contextBridge.exposeInMainWorld('shell', {
  send: (action: WindowAction, a?: number, b?: number) => ipcRenderer.send('window', action, a, b)
})
