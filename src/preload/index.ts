import { contextBridge, ipcRenderer } from 'electron'
import { API_METHODS } from '../shared/types'

contextBridge.exposeInMainWorld(
  'journal',
  Object.fromEntries(
    API_METHODS.map((method) => [method, (...args: unknown[]) => ipcRenderer.invoke('api', method, args)])
  )
)
