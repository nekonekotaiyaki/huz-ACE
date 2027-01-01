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
	const isAnim = (app.mode === 'anim');
	const isForm = (app.mode === 'form');
	const isDot = (app.mode === 'dot');
	const isMap = (app.mode === 'map');
	const isTyping = (event.target.tagName === 'INPUT') && ((event.target.type === 'text') || (event.target.type === 'number'));
	if (ACE.$('ask').open || ACE.$('keys').open || ACE.$('scene').open) {
		return;
	}
	if (/^f[1-8]$/.test(key)) {
		const no = Number(key[1]);
		event.preventDefault();
		if (no <= 4) {
			app.selectPlane(no - 1);
		}
		else {
			app.setMode(['dot', 'form', 'anim', 'map'][no - 5]);
		}
		return;
	}
	if (event.ctrlKey || event.metaKey) {
		const commands = {
			s: () => app.save(event.shiftKey), o: app.open
		};
		if (!isTyping) {
			Object.assign(commands, {
				z: () => event.shiftKey ? app.step(app.redoList, app.undoList) : app.step(app.undoList, app.redoList),
				y: () => app.step(app.redoList, app.undoList)
			});
			if (isForm) {
				Object.assign(commands, { c: ACE.viewForm.copyParts, v: ACE.viewForm.pasteParts, a: ACE.viewForm.pickAll });
			}
			if (isDot) {
				Object.assign(commands, { c: app.copy, x: app.cut, v: app.paste, a: ACE.select.all, d: ACE.select.clear });
			}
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
		if (isAnim || (isForm && ACE.viewForm.part())) {
			const step = event.shiftKey ? 8 : 1;
			(isAnim ? ACE.viewAnim : ACE.viewForm).nudge(dx * step, dy * step);
		}
		else if (isDot && (app.tool === 'select') && (ACE.select.get() !== null)) {
			const step = event.shiftKey ? 8 : 1;
			ACE.select.nudge(dx * step, dy * step);
		}
		else if (event.shiftKey && isDot) {
			app.shift(dx, dy);
		}
		else {
			const area = app.cursor();
			const unit = ACE.CELL;
			app.setCursor(area.x + dx * unit, area.y + dy * unit, area.w, area.h, true);
			ACE.viewSheet.scrollToCursor();
		}
		return;
	}
	const zooms = { '+': 1, ';': 1, '=': 1, '-': -1 };		// 「;」と「=」は、Shift なしの「+」
	if (zooms[key]) {
		event.preventDefault();
		(app.isAnimating() ? ACE.stage : (isMap ? ACE.viewMap : ACE.viewZoom)).zoomBy(zooms[key], null);
		return;
	}
	if ((key === ' ') && !isAnim) {
		event.preventDefault();
		ACE.grab.setSpace(true);
		return;
	}
	const stepColor = (step) => app.setColor((app.color()[0] + step + ACE.viewPalette.count()) % ACE.viewPalette.count());
	const common = {
		',': () => stepColor(-1), '.': () => stepColor(1), x: app.swapColor
	};
	if (!isMap) {
		Object.assign(common, { h: () => app.flip(true), v: () => app.flip(false) });
	}
	const commands = Object.assign(common, isAnim ? {
		n: ACE.viewAnim.addFrame, ' ': ACE.viewAnim.togglePlay, delete: ACE.viewAnim.deleteFrame
	} : isForm ? {
		a: ACE.viewForm.addPart, n: ACE.viewForm.addForm, delete: ACE.viewForm.deleteParts
	} : isMap ? {
		b: () => ACE.viewMap.setTool('put'), g: () => ACE.viewMap.setTool('fill'), p: () => ACE.viewMap.setTool('bank'),
		e: () => ACE.viewMap.setTool('clear'), i: () => ACE.viewMap.setTool('pick')
	} : {
		m: () => ACE.viewZoom.setTool('select'), escape: ACE.select.clear,
		b: () => ACE.viewZoom.setTool('pen'), l: () => ACE.viewZoom.setTool('line'), r: () => ACE.viewZoom.setTool('rect'),
		g: () => ACE.viewZoom.setTool('box'), e: () => ACE.viewZoom.setTool('ellipse'), d: () => ACE.viewZoom.setTool('disc'), c: () => ACE.viewZoom.setTool('replace'), f: () => ACE.viewZoom.setTool('fill'),
		i: () => ACE.viewZoom.setTool('pick'), t: app.rotate, p: app.assignBank, delete: app.erase
	});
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
	ACE.PLANES.forEach((info, no) => {
		const button = document.createElement('button');
		button.innerHTML = '<kbd>F' + (no + 1) + '</kbd> ';
		button.append(info.name);
		button.onclick = () => app.selectPlane(no);
		ACE.$('tabs').append(button);
	});
	const commands = {
		'mode-dot': () => app.setMode('dot'), 'mode-form': () => app.setMode('form'), 'mode-anim': () => app.setMode('anim'), 'mode-map': () => app.setMode('map'),
		new: app.create, open: app.open, save: () => app.save(false), 'save-as': () => app.save(true), sample: app.openSample,
		import: app.importImage, export: app.exportImage,
		undo: () => app.step(app.undoList, app.redoList), redo: () => app.step(app.redoList, app.undoList),
		copy: app.copy, paste: app.paste, erase: app.erase, 'flip-x': () => app.flip(true), 'flip-y': () => app.flip(false), rotate: app.rotate,
		'shift-left': () => app.shift(-1, 0), 'shift-right': () => app.shift(1, 0),
		'shift-up': () => app.shift(0, -1), 'shift-down': () => app.shift(0, 1),
		assign: app.assignBank, 'show-keys': () => ACE.$('keys').showModal()
	};
	for (const id of Object.keys(commands)) {
		ACE.$(id).onclick = () => commands[id]();
	}
	// ボタンや選ぶ欄にフォーカスが残ると、キーの操作が、そちらに取られてしまう
	document.addEventListener('click', (event) => {
		const button = event.target.closest('button');
		if (button && !ACE.$('ask').contains(button)) {
			button.blur();
		}
	});
	document.addEventListener('change', (event) => {
		if ((event.target.tagName === 'SELECT') || (event.target.type === 'range') || (event.target.type === 'color')) {
			event.target.blur();
		}
	});
	app.project = ACE.project.create();
	for (const view of [ACE.viewData, ACE.viewSheet, ACE.viewZoom, ACE.viewPalette, ACE.stage, ACE.viewForm, ACE.viewAnim, ACE.viewScene, ACE.viewMap]) {
		view.init();
		app.views.push(view);
	}
	if (!app.resume()) {
		app.load(app.project, null, '名前なし.ace');
	}
	document.addEventListener('keydown', ACE.onKey);
	ACE.grab.init();
	window.addEventListener('beforeunload', (event) => {
		app.store();
		if (!ACE.host.native && app.isDirty) {
			event.preventDefault();
		}
	});
};
ACE.start();
