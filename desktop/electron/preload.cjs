const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('congvan', {
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  notify: (title, body) => ipcRenderer.invoke('app:notify', title, body),
});
