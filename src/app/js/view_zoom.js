//--------------------------------------------------------------------------------------------------
// File		: view_zoom.js
// Desc		: 真ん中の、拡大した絵。ここで点を打つ。左で打ち、右で色を吸う（消すことにもできる）
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.ZOOM_SIZE = 512;

ACE.viewZoom = {
	start: null,							// 打ち始めた点（範囲の中の座標）
	last: null,
	base: null,								// 打ち始める前の、範囲の絵。図形を引き直すため
	paints: 0,								// 打っている色（点の値）
	hover: null,
	hand: {									// 拡大と、送る操作（grab.js から呼ばれる）
		from: null,
		zoom: (step, event) => ACE.viewZoom.zoomBy(step, event),
		start() {
			ACE.viewZoom.hand.from = Object.assign({}, ACE.app.cursor());
		},
		move(dx, dy) {
			const from = ACE.viewZoom.hand.from;
			const size = ACE.viewZoom.scale() * ACE.CELL;
			ACE.app.setCursor(from.x - Math.round(dx / size) * ACE.CELL, from.y - Math.round(dy / size) * ACE.CELL);
			ACE.viewSheet.scrollToCursor();
		}
	},

	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: 使えるようにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		const canvas = ACE.$('zoom');
		canvas.onpointerdown = (event) => ACE.viewZoom.onDown(event);
		canvas.onpointermove = (event) => ACE.viewZoom.onMove(event);
		canvas.onpointerup = () => ACE.viewZoom.onUp();
		canvas.onpointercancel = () => ACE.viewZoom.onUp();
		canvas.onpointerleave = () => {
			ACE.viewZoom.hover = null;
			ACE.viewZoom.refresh();
		};
		canvas.oncontextmenu = (event) => event.preventDefault();
		ACE.grab.attach(ACE.$('zoom-box'), ACE.viewZoom.hand);
		ACE.$('zoom-in').onclick = () => ACE.viewZoom.zoomBy(1, null);
		ACE.$('zoom-out').onclick = () => ACE.viewZoom.zoomBy(-1, null);
		for (const button of document.querySelectorAll('[data-tool]')) {
			button.onclick = () => ACE.viewZoom.setTool(button.dataset.tool);
		}
		ACE.$('right-erase').onchange = () => {
			ACE.app.rightErases = ACE.$('right-erase').checked;
		};
	},
	//--------------------------------------------------------------------------------------------------
	// setTool
	// Desc		: 道具を持ち替える
	// Param	: 道具
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setTool(tool) {
		ACE.app.tool = tool;
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// scale
	// Desc		: 拡大の倍率
	// Param	: なし
	// Return	: 倍率
	//--------------------------------------------------------------------------------------------------
	scale() {
		const area = ACE.app.cursor();
		return Math.floor(ACE.ZOOM_SIZE / Math.max(area.w, area.h));
	},
	//--------------------------------------------------------------------------------------------------
	// zoomBy
	// Desc		: 1段、拡大か縮小をする。枠の大きさが変わる。マウスの下の点は、なるべく同じ場所に残す
	// Param	: 1 なら拡大、-1 なら縮小
	//			: イベント。null なら、真ん中を中心にする
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	zoomBy(step, event) {
		const area = ACE.app.cursor();
		const info = ACE.app.sheet().info;
		const size = ACE.grab.next(ACE.CURSOR_SIZES, Math.max(area.w, area.h), -step);
		if (size === Math.max(area.w, area.h)) {
			return;
		}
		const scale = ACE.viewZoom.scale();
		const box = ACE.$('zoom').getBoundingClientRect();
		const inside = (value, limit) => Math.max(0, Math.min(limit - 1, value));
		const x = event ? inside((event.clientX - box.left) / scale, area.w) : (area.w / 2);
		const y = event ? inside((event.clientY - box.top) / scale, area.h) : (area.h / 2);
		const w = Math.min(size, info.w);
		const h = Math.min(size, info.h);
		const next = Math.floor(ACE.ZOOM_SIZE / Math.max(w, h));
		const at = (origin, dot) => Math.round((origin + dot - dot * scale / next) / ACE.CELL) * ACE.CELL;
		const colors = ACE.app.colors.slice();
		ACE.viewZoom.hover = null;
		ACE.app.setCursor(at(area.x, x), at(area.y, y), w, h);
		ACE.app.colors = colors;				// 拡大しただけで、選んだ色が変わらないように
		ACE.app.refresh();
		ACE.viewSheet.scrollToCursor();
	},
	//--------------------------------------------------------------------------------------------------
	// toDot
	// Desc		: マウスの位置を、範囲の中の点にする
	// Param	: イベント
	// Return	: { x, y, isIn }
	//--------------------------------------------------------------------------------------------------
	toDot(event) {
		const canvas = ACE.$('zoom');
		const box = canvas.getBoundingClientRect();
		const area = ACE.app.cursor();
		const x = Math.floor((event.clientX - box.left) * canvas.width / box.width / ACE.viewZoom.scale());
		const y = Math.floor((event.clientY - box.top) * canvas.height / box.height / ACE.viewZoom.scale());
		return { x: x, y: y, isIn: (x >= 0) && (y >= 0) && (x < area.w) && (y < area.h) };
	},
	//--------------------------------------------------------------------------------------------------
	// put
	// Desc		: 点を1つ打つ。透明なマスに打ったら、そのマスは、選んでいるパレットになる
	// Param	: 範囲の中の X
	//			: Y
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	put(x, y) {
		const sheet = ACE.app.sheet();
		const area = ACE.app.cursor();
		if ((x < 0) || (y < 0) || (x >= area.w) || (y >= area.h)) {
			return;
		}
		const px = area.x + x;
		const py = area.y + y;
		if (!ACE.select.has(px, py)) {
			return;
		}
		ACE.viewZoom.prepareBank(px, py);
		sheet.dots[py * sheet.info.w + px] = ACE.viewZoom.paints;
	},
	//--------------------------------------------------------------------------------------------------
	// prepareBank
	// Desc		: 透明なマスを、選んでいるパレットにする。絵があって、パレットが違うときは、知らせるだけ
	// Param	: シートの X
	//			: Y
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	prepareBank(px, py) {
		const sheet = ACE.app.sheet();
		const bank = ACE.app.bank();
		if (!ACE.project.isBanked(sheet.info) || (ACE.viewZoom.paints === 0) || (ACE.project.bankAt(sheet, px, py) === bank)) {
			return;
		}
		const unit = sheet.info.unit;
		const cell = { x: Math.floor(px / unit) * unit, y: Math.floor(py / unit) * unit, w: unit, h: unit };
		const use = (sheet.info.colors === ACE.BANK) ? ACE.app.palette().uses[bank] : '';
		if (ACE.project.isEmpty(sheet, cell)) {
			ACE.project.setBank(sheet, cell, bank);
			if ((use !== '') && (use !== sheet.info.id)) {
				ACE.app.message('パレット ' + bank + ' は、' + ACE.USES[use] + ' 用に取ってあります');
			}
		}
		else {
			ACE.app.message('このマスは、パレット ' + ACE.project.bankAt(sheet, px, py) + ' です。パレット ' + bank + ' に変えるなら、P を押します');
		}
	},
	//--------------------------------------------------------------------------------------------------
	// onDown
	// Desc		: 押したとき
	// Param	: イベント
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onDown(event) {
		const dot = ACE.viewZoom.toDot(event);
		let sheet = ACE.app.sheet();
		const area = ACE.app.cursor();
		const isRight = (event.button === 2);
		if (!dot.isIn || (ACE.app.before !== null) || (event.button === 1)) {
			return;
		}
		ACE.$('zoom').setPointerCapture(event.pointerId);
		if ((isRight && !ACE.app.rightErases) || (ACE.app.tool === 'pick')) {
			ACE.app.setColor(ACE.project.colorAt(sheet, area.x + dot.x, area.y + dot.y));
			return;
		}

		if (ACE.app.tool === 'select') {
			ACE.select.onDown(event, dot);
			return;
		}
		if (!ACE.select.has(area.x + dot.x, area.y + dot.y)) {
			ACE.app.message('選んだ範囲の中だけに描けます。Esc で、範囲を外せます');
			return;
		}

		ACE.app.begin();
		sheet = ACE.app.sheet();				// begin で、写しに入れ替わる。元のものは、取り消し用なので、変えてはいけない
		const color = ACE.app.color()[0];
		ACE.viewZoom.paints = isRight ? 0 : (color & (sheet.info.colors - 1));
		ACE.viewZoom.start = dot;
		ACE.viewZoom.last = dot;
		ACE.viewZoom.base = ACE.draw.copy(sheet, area);
		if (ACE.app.tool === 'replace') {
			ACE.draw.replace(sheet, ACE.app.target(), area.x + dot.x, area.y + dot.y, ACE.viewZoom.paints);
			ACE.viewZoom.onUp();
			return;
		}
		if (ACE.app.tool === 'fill') {
			ACE.viewZoom.prepareBank(area.x + dot.x, area.y + dot.y);
			ACE.draw.fill(sheet, ACE.app.target(), area.x + dot.x, area.y + dot.y, ACE.viewZoom.paints);
			ACE.viewZoom.onUp();
			return;
		}
		ACE.viewZoom.stroke(dot);
	},
	//--------------------------------------------------------------------------------------------------
	// onMove
	// Desc		: 動かしたとき
	// Param	: イベント
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onMove(event) {
		const dot = ACE.viewZoom.toDot(event);
		ACE.viewZoom.hover = dot.isIn ? dot : null;
		if (ACE.select.drag !== null) {
			ACE.select.onMove(event, dot);
			return;
		}
		if (ACE.viewZoom.start !== null) {
			ACE.viewZoom.stroke(dot);
			return;
		}
		if (((event.buttons & 2) !== 0) && dot.isIn && !ACE.app.rightErases) {
			const area = ACE.app.cursor();
			ACE.app.setColor(ACE.project.colorAt(ACE.app.sheet(), area.x + dot.x, area.y + dot.y));
			return;
		}
		ACE.viewZoom.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// stroke
	// Desc		: 今の点まで描く。図形は、元の絵に戻してから、引き直す
	// Param	: 点
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	stroke(dot) {
		const view = ACE.viewZoom;
		const from = view.start;
		if (ACE.app.tool === 'pen') {
			ACE.draw.line(view.last.x, view.last.y, dot.x, dot.y, view.put);
			view.last = dot;
		}
		else {
			const area = ACE.app.cursor();
			ACE.draw.paste(ACE.app.sheet(), area.x, area.y, view.base);
			if (ACE.app.tool === 'line') {
				ACE.draw.line(from.x, from.y, dot.x, dot.y, view.put);
			}
			else if ((ACE.app.tool === 'ellipse') || (ACE.app.tool === 'disc')) {
				ACE.draw.ellipse(from.x, from.y, dot.x, dot.y, ACE.app.tool === 'disc', view.put);
			}
			else {
				ACE.draw.rect(from.x, from.y, dot.x, dot.y, ACE.app.tool === 'box', view.put);
			}
		}
		view.refresh();
		ACE.viewSheet.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// onUp
	// Desc		: 離したとき
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onUp() {
		if (ACE.select.drag !== null) {
			ACE.select.onUp();
			return;
		}
		if (ACE.viewZoom.start !== null) {
			ACE.viewZoom.start = null;
			ACE.viewZoom.base = null;
			ACE.app.end();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		ACE.$('work').hidden = (ACE.app.mode !== 'dot');
		if (ACE.app.mode !== 'dot') {
			return;
		}
		const sheet = ACE.app.sheet();
		const area = ACE.app.cursor();
		const canvas = ACE.$('zoom');
		const s = ACE.viewZoom.scale();
		if ((canvas.width !== area.w * s) || (canvas.height !== area.h * s)) {
			canvas.width = area.w * s;
			canvas.height = area.h * s;
		}
		const g = canvas.getContext('2d');
		g.imageSmoothingEnabled = false;

		// 透明なところは、市松模様
		for (let y = 0; y < area.h; y++) {
			for (let x = 0; x < area.w; x++) {
				g.fillStyle = (((x >> 1) + (y >> 1)) & 1) ? '#252b46' : '#1e2339';
				g.fillRect(x * s, y * s, s, s);
			}
		}
		g.drawImage(ACE.image.toCanvas(sheet, ACE.app.palette().colors, area), 0, 0, canvas.width, canvas.height);

		// 目盛り。8ドットごとに、濃くする
		if (ACE.viewSheet.showsGrid) {
			for (let i = 1; i < Math.max(area.w, area.h); i++) {
				if ((s < 6) && ((i & 7) !== 0)) {
					continue;
				}
				g.fillStyle = ((i & 7) === 0) ? 'rgba(255,211,90,0.45)' : 'rgba(160,180,255,0.14)';
				g.fillRect(i * s, 0, 1, canvas.height);
				g.fillRect(0, i * s, canvas.width, 1);
			}
		}
		ACE.select.draw(g, s);
		const hover = ACE.viewZoom.hover;
		if ((hover !== null) && (hover.x < area.w) && (hover.y < area.h)) {
			g.strokeStyle = '#fff';
			g.strokeRect(hover.x * s + 0.5, hover.y * s + 0.5, s, s);
			const no = ACE.project.colorAt(sheet, area.x + hover.x, area.y + hover.y);
			ACE.$('zoom-info').textContent = '（' + hover.x + ', ' + hover.y + '）　' +
				ACE.viewPalette.nameOf(no) + (ACE.viewPalette.isClear(no) ? '（透明）' : '');
		}
		else {
			ACE.$('zoom-info').textContent = area.w + '×' + area.h + '　' + s + '倍';
		}
		const select = ACE.select.get();
		if (select !== null) {
			ACE.$('zoom-info').textContent = '範囲 ' + select.w + '×' + select.h + '　' + ACE.$('zoom-info').textContent;
		}
		for (const button of document.querySelectorAll('[data-tool]')) {
			button.classList.toggle('on', button.dataset.tool === ACE.app.tool);
		}
	}
};
