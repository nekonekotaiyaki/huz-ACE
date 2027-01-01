//--------------------------------------------------------------------------------------------------
// File		: view_sheet.js
// Desc		: 左のシート（キャラジェネ）。枠を動かして、編集するところを選ぶ
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.SHEET_SCALE = 2;
ACE.CURSOR_SIZES = [8, 16, 24, 32, 48, 64, 96, 128];

ACE.viewSheet = {
	showsGrid: true,

	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: 使えるようにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		const canvas = ACE.$('sheet');
		const move = (event) => {
			const info = ACE.app.sheet().info;
			const box = canvas.getBoundingClientRect();
			const x = (event.clientX - box.left) * info.w / box.width;
			const y = (event.clientY - box.top) * info.h / box.height;
			const area = ACE.app.cursor();
			ACE.app.setCursor(x - (area.w - info.unit) / 2, y - (area.h - info.unit) / 2);
		};
		canvas.onpointerdown = (event) => {
			canvas.setPointerCapture(event.pointerId);
			move(event);
		};
		canvas.onpointermove = (event) => {
			if ((event.buttons & 1) !== 0) {
				move(event);
			}
		};
		canvas.oncontextmenu = (event) => event.preventDefault();

		for (const [id, key] of [['cursor-w', 'w'], ['cursor-h', 'h']]) {
			ACE.$(id).onchange = () => {
				const area = ACE.app.cursor();
				const size = Number(ACE.$(id).value);
				ACE.app.setCursor(area.x, area.y, (key === 'w') ? size : area.w, (key === 'h') ? size : area.h);
			};
		}
		for (const button of document.querySelectorAll('[data-size]')) {
			button.onclick = () => {
				const size = Number(button.dataset.size);
				ACE.app.setCursor(ACE.app.cursor().x, ACE.app.cursor().y, size, size);
			};
		}
		ACE.$('grid').onchange = () => {
			ACE.viewSheet.showsGrid = ACE.$('grid').checked;
			ACE.app.refresh();
		};
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		const sheet = ACE.app.sheet();
		const info = sheet.info;
		const area = ACE.app.cursor();
		const canvas = ACE.$('sheet');
		const s = ACE.SHEET_SCALE;
		if ((canvas.width !== info.w * s) || (canvas.height !== info.h * s)) {
			canvas.width = info.w * s;
			canvas.height = info.h * s;
		}
		const g = canvas.getContext('2d');
		g.imageSmoothingEnabled = false;
		g.fillStyle = '#1b2036';
		g.fillRect(0, 0, canvas.width, canvas.height);
		g.drawImage(ACE.image.toCanvas(sheet, ACE.viewAnim.colorsOf(sheet), { x: 0, y: 0, w: info.w, h: info.h }), 0, 0, canvas.width, canvas.height);

		if (ACE.viewSheet.showsGrid) {
			g.fillStyle = 'rgba(160,180,255,0.16)';
			for (let x = info.unit; x < info.w; x += info.unit) {
				g.fillRect(x * s, 0, 1, canvas.height);
			}
			for (let y = info.unit; y < info.h; y += info.unit) {
				g.fillRect(0, y * s, canvas.width, 1);
			}
		}
		// SUP は、128x128 の面に分かれる
		if (info.chip === 'HuC6270') {
			g.fillStyle = 'rgba(143,176,255,0.7)';
			g.fillRect(ACE.sup.BLOCK * s, 0, 1, canvas.height);
			g.fillRect(0, ACE.sup.BLOCK * s, canvas.width, 1);
		}
		g.strokeStyle = '#000';
		g.strokeRect(area.x * s - 1.5, area.y * s - 1.5, area.w * s + 3, area.h * s + 3);
		g.strokeStyle = '#ffd35a';
		g.lineWidth = 2;
		g.strokeRect(area.x * s, area.y * s, area.w * s, area.h * s);
		g.lineWidth = 1;

		for (const [id, size] of [['cursor-w', area.w], ['cursor-h', area.h]]) {
			ACE.$(id).replaceChildren(...ACE.CURSOR_SIZES.filter((v) => (v % info.unit) === 0).map((v) => new Option(v, v, false, v === size)));
		}
		for (const button of document.querySelectorAll('[data-size]')) {
			const size = Number(button.dataset.size);
			button.disabled = (size < info.unit);
			button.classList.toggle('on', (area.w === size) && (area.h === size));
		}
		document.querySelectorAll('#tabs button').forEach((button, no) => {
			button.classList.toggle('on', ACE.PLANES[no].id === info.id);
			button.disabled = (ACE.app.mode === 'anim') && (ACE.PLANES[no].id !== 'sprite');
		});
		let text = info.chip + '　' + info.w + '×' + info.h + '　' + info.colors + '色　（' + area.x + ', ' + area.y + '）';
		if (info.chip === 'HuC6270') {
			const no = ACE.sup.patternNo(info, area.x, area.y);
			text += '　' + info.unit + '×' + info.unit + ' の ' + no + ' 番　先頭から +0x' + ACE.sup.address(info, no).toString(16).toUpperCase().padStart(4, '0') + ' ワード';
		}
		ACE.$('sheet-info').textContent = text;
	},
	//--------------------------------------------------------------------------------------------------
	// scrollToCursor
	// Desc		: 枠が見えるところまで、送る
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	scrollToCursor() {
		const box = ACE.$('sheet-scroll');
		const area = ACE.app.cursor();
		const top = area.y * ACE.SHEET_SCALE;
		const bottom = (area.y + area.h) * ACE.SHEET_SCALE;
		if (top < box.scrollTop) {
			box.scrollTop = top;
		}
		else if (bottom > box.scrollTop + box.clientHeight) {
			box.scrollTop = bottom - box.clientHeight;
		}
	}
};
