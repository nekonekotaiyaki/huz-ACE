//--------------------------------------------------------------------------------------------------
// File		: main.js
// Desc		: Electron の外枠。窓と、ファイルの読み書き。編集の中身は src/app にある
//--------------------------------------------------------------------------------------------------
'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const fs = require('fs/promises');
const path = require('path');

let gWindow = null;
let gIsDirty = false;
const gAllowed = new Set();					// 画面の側が、選ぶ画面を出さずに書いてよい場所。人が選んだものだけ

//--------------------------------------------------------------------------------------------------
// createWindow
// Desc		: 窓を作る
// Param	: なし
// Return	: なし
//--------------------------------------------------------------------------------------------------
function createWindow() {
	gWindow = new BrowserWindow({
		width: 1480,
		height: 960,
		backgroundColor: '#12162a',
		webPreferences: {
			preload: path.join(__dirname, 'preload.js'),
			contextIsolation: true,
			nodeIntegration: false,
			sandbox: true
		}
	});
	gWindow.loadFile(path.join(__dirname, '..', 'app', 'index.html'));

	// この窓で開くのは、自分の画面だけ
	gWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
	gWindow.webContents.on('will-navigate', (event) => event.preventDefault());
	if (!app.isPackaged) {
		gWindow.webContents.on('before-input-event', (event, input) => {
			if ((input.type === 'keyDown') && (input.key === 'F12')) {
				gWindow.webContents.toggleDevTools();
			}
		});
	}
	gWindow.on('close', (event) => {
		if (gIsDirty && (dialog.showMessageBoxSync(gWindow, {
			type: 'question',
			message: '保存していない変更があります。閉じてよいですか？',
			buttons: ['閉じる', 'やめる'],
			defaultId: 1,
			cancelId: 1
		}) !== 0)) {
			event.preventDefault();
		}
	});
}

ipcMain.handle('open', async (event, title, extensions, isMany) => {
	const result = await dialog.showOpenDialog(gWindow, {
		properties: isMany ? ['openFile', 'multiSelections'] : ['openFile'], filters: [{ name: title, extensions: extensions }]
	});
	const files = [];
	for (const file of result.canceled ? [] : result.filePaths) {
		const data = await fs.readFile(file);
		gAllowed.add(file);
		files.push({ name: path.basename(file), path: file, data: new Uint8Array(data) });
	}
	return files;
});

ipcMain.handle('save', async (event, file, name, title, extension, data) => {
	if (!gAllowed.has(file)) {
		const result = await dialog.showSaveDialog(gWindow, { defaultPath: name, filters: [{ name: title, extensions: [extension] }] });
		if (result.canceled) {
			return null;
		}
		file = result.filePath;
	}
	// 書いている途中で止まっても、前のファイルが残るように、別の名前で書いてから、入れ替える
	await fs.writeFile(file + '.tmp', data);
	await fs.rename(file + '.tmp', file);
	gAllowed.add(file);
	return { name: path.basename(file), path: file };
});

ipcMain.on('dirty', (event, isDirty) => {
	gIsDirty = isDirty;
});

app.whenReady().then(() => {
	Menu.setApplicationMenu(null);
	createWindow();
});
app.on('window-all-closed', () => app.quit());
