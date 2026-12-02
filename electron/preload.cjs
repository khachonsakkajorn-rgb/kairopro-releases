const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kairoDesktop', {
  isDesktop: true,
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke('kairo:getVersion'),
  checkForUpdates: (customFeedUrl) =>
    ipcRenderer.invoke('kairo:checkUpdate', customFeedUrl),
  downloadUpdate: () => ipcRenderer.invoke('kairo:downloadUpdate'),
  installUpdate: () => ipcRenderer.invoke('kairo:installUpdate'),
  setFeedUrl: (url) => ipcRenderer.invoke('kairo:setFeedUrl', url),
  translateTexts: (texts) => ipcRenderer.invoke('kairo:translateTexts', texts),
  updateTrayTicker: (text) => ipcRenderer.invoke('kairo:updateTrayTicker', text),
  openExternal: (url) => ipcRenderer.invoke('kairo:openExternal', url),
  onUpdateStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('kairo:updateStatus', handler);
    return () => ipcRenderer.removeListener('kairo:updateStatus', handler);
  },
});
