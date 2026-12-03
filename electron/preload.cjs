const { contextBridge, ipcRenderer } = require('electron');

const config = ipcRenderer.sendSync('openstudio:config');

contextBridge.exposeInMainWorld('openstudio', {
  apiBase: config.apiBase,
  token: config.token,
  version: config.version,
  logsPath: config.logsPath,
  voicebox: config.voicebox,
  platform: process.platform,
  openExternal: (url) => ipcRenderer.invoke('openstudio:open-external', url),
  revealPath: (path) => ipcRenderer.invoke('openstudio:reveal-path', path),
  revealLogs: () => ipcRenderer.invoke('openstudio:reveal-logs'),
});
