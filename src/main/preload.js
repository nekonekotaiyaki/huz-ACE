//--------------------------------------------------------------------------------------------------
// File		: preload.js
// Desc		: 画面の側（src/app）に渡す、外枠の機能。これ以外は、画面の側から使えない
//--------------------------------------------------------------------------------------------------
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('aceHost', {
	open: (title, extensions, isMany) => ipcRenderer.invoke('open', title, extensions, isMany),
	save: (path, name, title, extension, data) => ipcRenderer.invoke('save', path, name, title, extension, data),
	setDirty: (isDirty) => ipcRenderer.send('dirty', isDirty)
});
