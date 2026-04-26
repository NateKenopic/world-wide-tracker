const { contextBridge, ipcRenderer } = require('electron')

const api = {
  appInfo: {
    getVersion: () => ipcRenderer.invoke('app:get-version'),
  },
}

contextBridge.exposeInMainWorld('wwtApi', api)
