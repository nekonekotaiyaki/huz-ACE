//--------------------------------------------------------------------------------------------------
// File		: main.js
// Desc		: 始まりと、キーの割り当て
//--------------------------------------------------------------------------------------------------
'use strict';

//--------------------------------------------------------------------------------------------------
// onKey
// Desc		: キーが押されたとき
// Param	: イベント
// Return	: なし
//--------------------------------------------------------------------------------------------------
ACE.onKey = (event) => {
	const app = ACE.app;
	const key = event.key.toLowerCase();
	const isTyping = (event.target.tagName === 'INPUT') && ((event.target.type === 'text') || (event.target.type === 'number'));
	if (ACE.$('ask').open) {
		return;
	}
	if (/^f[1-4]$/.test(key)) {
		event.preventDefault();
		app.setSheet(Number(key[1]) - 1);
		return;
	}
	if (event.ctrlKey || event.metaKey) {
		const commands = {
			s: () => app.save(event.shiftKey), o: app.open, n: app.create
		};
		if (!isTyping) {
			Object.assign(commands, {
				z: () => event.shiftKey ? app.step(app.redoList, app.undoList) : app.step(app.undoList, app.redoList),
				y: () => app.step(app.redoList, app.undoList), c: app.copy, v: app.paste
			});
		}
		if (commands[key]) {
			event.preventDefault();
			commands[key]();
		}
		return;
	}
	if (isTyping || event.altKey) {
		return;
	}

	const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
	if (arrows[key]) {
		const [dx, dy] = arrows[key];
		event.preventDefault();
		if (event.shiftKey) {
			app.shift(dx, dy);
		}
		else {
			const area = app.cursor();
			const unit = app.sheet().info.unit;
			app.setCursor(area.x + dx * unit, area.y + dy * unit);
			ACE.viewSheet.scrollToCursor();
		}
		return;
	}
	const commands = {
		b: () => ACE.viewZoom.setTool('pen'), l: () => ACE.viewZoom.setTool('line'), r: () => ACE.viewZoom.setTool('rect'),
		g: () => ACE.viewZoom.setTool('box'), e: () => ACE.viewZoom.setTool('ellipse'), f: () => ACE.viewZoom.setTool('fill'),
		i: () => ACE.viewZoom.setTool('pick'), x: app.swapColor, h: () => app.flip(true), v: () => app.flip(false),
		t: app.rotate, p: app.assignBank, a: ACE.viewMotion.addFrame, ' ': ACE.viewMotion.togglePlay, delete: app.erase
	};
	if (commands[key]) {
		event.preventDefault();
		commands[key]();
	}
};

//--------------------------------------------------------------------------------------------------
// start
// Desc		: 始まり
// Param	: なし
// Return	: なし
//--------------------------------------------------------------------------------------------------
ACE.start = () => {
	const app = ACE.app;
	ACE.SHEETS.forEach((info, no) => {
		const button = document.createElement('button');
		button.innerHTML = '<kbd>F' + (no + 1) + '</kbd> ';
		button.append(info.name);
		button.onclick = () => app.setSheet(no);
		ACE.$('tabs').append(button);
	});
	const commands = {
		new: app.create, open: app.open, save: () => app.save(false), 'save-as': () => app.save(true), sample: app.openSample,
		import: app.importImage, export: app.exportImage,
		undo: () => app.step(app.undoList, app.redoList), redo: () => app.step(app.redoList, app.undoList),
		copy: app.copy, paste: app.paste, erase: app.erase, 'flip-x': () => app.flip(true), 'flip-y': () => app.flip(false), rotate: app.rotate,
		left: () => app.shift(-1, 0), right: () => app.shift(1, 0), up: () => app.shift(0, -1), down: () => app.shift(0, 1),
		assign: app.assignBank
	};
	for (const id of Object.keys(commands)) {
		ACE.$(id).onclick = () => commands[id]();
	}
	// ボタンにフォーカスが残ると、スペースで、もう一度押されてしまう
	document.addEventListener('click', (event) => {
		const button = event.target.closest('button');
		if (button && !ACE.$('ask').contains(button)) {
			button.blur();
		}
	});
	for (const view of [ACE.viewSheet, ACE.viewZoom, ACE.viewPalette, ACE.viewMotion]) {
		app.views.push(view);
	}
	app.project = ACE.project.create();
	app.load(app.project, null, '名前なし.ace');
	for (const view of app.views) {
		view.init();
	}
	document.addEventListener('keydown', ACE.onKey);
	window.addEventListener('beforeunload', (event) => {
		if (!ACE.host.native && document.title.startsWith('●')) {
			event.preventDefault();
		}
	});
};
ACE.start();
