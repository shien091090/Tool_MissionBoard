const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('taskboard', {
  load: () => ipcRenderer.invoke('tb:load'),
  save: (state) => ipcRenderer.invoke('tb:save', state),
  setIgnoreMouse: (ignore) => ipcRenderer.send('tb:setIgnoreMouse', ignore),
  moveBy: (dx, dy) => ipcRenderer.send('tb:moveBy', dx, dy),
  setCollapsed: (collapsed) => ipcRenderer.send('tb:setCollapsed', collapsed),
  setScale: (pct) => ipcRenderer.send('tb:setScale', pct),
  setExtraWidth: (px) => ipcRenderer.send('tb:setExtraWidth', px),
  setAutoStart: (on) => ipcRenderer.send('tb:setAutoStart', on),
  quit: () => ipcRenderer.send('tb:quit'),
});
