import { contextBridge, ipcRenderer } from 'electron'

const api = {
  appInfo: {
    getVersion: (): Promise<string> => ipcRenderer.invoke('app:get-version'),
  },
}

contextBridge.exposeInMainWorld('wwtApi', api)
