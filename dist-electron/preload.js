import { contextBridge, ipcRenderer } from 'electron';
const api = {
    appInfo: {
        getVersion: () => ipcRenderer.invoke('app:get-version'),
    },
};
contextBridge.exposeInMainWorld('wwtApi', api);
//# sourceMappingURL=preload.js.map