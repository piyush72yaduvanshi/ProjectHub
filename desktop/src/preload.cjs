'use strict';
const { contextBridge, ipcRenderer } = require('electron');
// This is installed only in the local launcher, never in the hosted portal.
contextBridge.exposeInMainWorld('desktopSetup', Object.freeze({
  settings: () => ipcRenderer.invoke('desktop:settings'),
  connect: address => ipcRenderer.invoke('desktop:connect', address),
  savePacket: data => ipcRenderer.invoke('desktop:save-packet', data)
}));
