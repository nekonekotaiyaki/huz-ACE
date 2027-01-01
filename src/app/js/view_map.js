//--------------------------------------------------------------------------------------------------
// File		: view_map.js
// Desc		: マップの画面。左のシートの枠の中を、そのまま判子にして、マップに置いていく
//--------------------------------------------------------------------------------------------------
'use strict';

// 大きさ。HuC6270 は、この中の 128x64 まで。KING は、どれでも使える
ACE.MAP_SIZES = [[32, 32], [64, 32], [128, 32], [32, 64], [64, 64], [128, 64], [64, 128], [128, 128]];

ACE.viewMap = {
	tool: 'put',							// 'put'=置く、'fill'=四角に敷く、'bank'=パレットだけ、'clear'=消す、'pick'=吸う
	zoom: 2,
	bank: -1,								// 置くときのパレット。-1 なら、描いたときのまま
	start: null,							// 押し始めたマス
	last: null,
	hover: null,
	before: null,							// 四角を引き直すための、押す前のマス
	picture: null,							// 描いたマップの控え

	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: 使えるようにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		const view = ACE.viewMap;
		const canvas = ACE.$('map');
		canvas.onpointerdown = (event) => view.onDown(event);
		canvas.onpointermove = (event) => view.onMove(event);
		canvas.onpointerup = () => view.onUp();
		canvas.onpointercancel = () => view.onUp();
		canvas.onpointerleave = () => {
			view.hover = null;
			view.draw();
		};
		canvas.oncontextmenu = (event) => event.preventDefault();
		const box = ACE.$('map-scroll');
		let from = null;
		ACE.grab.attach(box, {
			zoom: view.zoomBy,
			start() {
				from = { x: box.scrollLeft, y: box.scrollTop };
			},
			move(dx, dy) {
				box.scrollLeft = from.x - dx;
				box.scrollTop = from.y - dy;
			}
		});
		for (const button of document.querySelectorAll('[data-map-tool]')) {
			button.onclick = () => view.setTool(button.dataset.mapTool);
		}
		ACE.$('map-bank').append(new Option('描いたまま', -1), ...Array.from({ length: 16 }, (none, i) => new Option(i, i)));
		ACE.$('map-bank').onchange = () => {
			view.bank = Number(ACE.$('map-bank').value);
			ACE.app.refresh();
		};
		ACE.$('map-zoom').onchange = () => {
			view.zoom = Number(ACE.$('map-zoom').value);
			ACE.app.refresh();
		};
		ACE.$('map-grid').onchange = () => ACE.app.refresh();
		ACE.$('map-all').onclick = view.putAll;
		ACE.$('map-size').append(...ACE.MAP_SIZES.map(([w, h]) => new Option(w + '×' + h + ' マス', w + 'x' + h)));
		ACE.$('map-size').onchange = () => {
			const [w, h] = ACE.$('map-size').value.split('x').map(Number);
			ACE.app.edit(() => ACE.map.resize(ACE.app.map(), w, h));
		};
	},
	//--------------------------------------------------------------------------------------------------
	// zoomBy
	// Desc		: 1段、拡大か縮小をする。マウスの下は、同じ場所に残す
	// Param	: 1 なら拡大、-1 なら縮小
	//			: イベント。null なら、真ん中を中心にする
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	zoomBy(step, event) {
		const view = ACE.viewMap;
		const box = ACE.$('map-scroll');
		const select = ACE.$('map-zoom');
		const zoom = ACE.grab.next(Array.from(select.options, (option) => Number(option.value)), view.zoom, step);
		const place = box.getBoundingClientRect();
		const x = event ? (event.clientX - place.left) : (box.clientWidth / 2);
		const y = event ? (event.clientY - place.top) : (box.clientHeight / 2);
		const left = (box.scrollLeft + x) * zoom / view.zoom - x;
		const top = (box.scrollTop + y) * zoom / view.zoom - y;
		view.zoom = zoom;
		view.hover = null;
		select.value = zoom;
		ACE.app.refresh();
		box.scrollLeft = left;
		box.scrollTop = top;
	},
	//--------------------------------------------------------------------------------------------------
	// setTool
	// Desc		: 道具を持ち替える
	// Param	: 道具
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setTool(tool) {
		ACE.viewMap.tool = tool;
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// isReady
	// Desc		: 置けるか。マップに使える面のシートがなければ、置けない
	// Param	: なし
	// Return	: 置けるなら true
	//--------------------------------------------------------------------------------------------------
	isReady() {
		return ACE.map.isUsable(ACE.app.sheet().info);
	},
	//--------------------------------------------------------------------------------------------------
	// stamp
	// Desc		: 今の判子
	// Param	: なし
	// Return	: { w, h, cells }
	//--------------------------------------------------------------------------------------------------
	stamp() {
		return ACE.map.stamp(ACE.app.sheet(), ACE.app.cursor(), ACE.viewMap.bank);
	},
	//--------------------------------------------------------------------------------------------------
	// putAll
	// Desc		: シートの全部を、左上から、見た目のとおりに並べる。1枚の絵を、そのまま出すとき
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	putAll() {
		const info = ACE.app.sheet().info;
		if (!ACE.viewMap.isReady()) {
			return;
		}
		ACE.app.edit((sheet) => ACE.map.put(ACE.app.map(), 0, 0, ACE.map.stamp(sheet, { x: 0, y: 0, w: info.w, h: info.h }, ACE.viewMap.bank)));
		ACE.app.message('シートの全部（' + (info.w >> 3) + '×' + (info.h >> 3) + ' マス）を、左上から並べました');
	},
	//--------------------------------------------------------------------------------------------------
	// toCell
	// Desc		: マウスの位置を、マスにする
	// Param	: イベント
	// Return	: { x, y }。外なら、はみ出した値
	//--------------------------------------------------------------------------------------------------
	toCell(event) {
		const box = ACE.$('map').getBoundingClientRect();
		const size = 8 * ACE.viewMap.zoom;
		return { x: Math.floor((event.clientX - box.left) / size), y: Math.floor((event.clientY - box.top) / size) };
	},
	//--------------------------------------------------------------------------------------------------
	// isIn
	// Desc		: マスが、マップの中か
	// Param	: マス
	// Return	: 中なら true
	//--------------------------------------------------------------------------------------------------
	isIn(cell) {
		return (cell.x >= 0) && (cell.y >= 0) && (cell.x < ACE.app.map().w) && (cell.y < ACE.app.map().h);
	},
	//--------------------------------------------------------------------------------------------------
	// onDown
	// Desc		: 押したとき。右ボタンは、いつでも吸う
	// Param	: イベント
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onDown(event) {
		const view = ACE.viewMap;
		const cell = view.toCell(event);
		if (!view.isIn(cell) || !view.isReady() || (ACE.app.before !== null) || (event.button === 1)) {
			return;
		}
		ACE.$('map').setPointerCapture(event.pointerId);
		if ((event.button === 2) || (view.tool === 'pick')) {
			view.pick(cell);
			return;
		}
		ACE.app.begin();
		view.start = cell;
		view.last = cell;
		view.before = ACE.app.map().cells.slice();
		view.stroke(cell);
	},
	//--------------------------------------------------------------------------------------------------
	// onMove
	// Desc		: 動かしたとき
	// Param	: イベント
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onMove(event) {
		const view = ACE.viewMap;
		const cell = view.toCell(event);
		view.hover = view.isIn(cell) ? cell : null;
		if (view.start !== null) {
			view.stroke(cell);
			return;
		}
		view.draw();
	},
	//--------------------------------------------------------------------------------------------------
	// onUp
	// Desc		: 離したとき
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onUp() {
		if (ACE.viewMap.start !== null) {
			ACE.viewMap.start = null;
			ACE.viewMap.before = null;
			ACE.app.end();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// stroke
	// Desc		: 今のマスまで置く
	// Param	: マス
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	stroke(cell) {
		const view = ACE.viewMap;
		const map = ACE.app.map();
		if (view.tool === 'fill') {
			view.spread(map, cell);
		}
		else {
			ACE.draw.line(view.last.x, view.last.y, cell.x, cell.y, (x, y) => view.putAt(map, x, y));
			view.last = cell;
		}
		view.picture = null;
		view.draw();
	},
	//--------------------------------------------------------------------------------------------------
	// putAt
	// Desc		: 1か所に置く。引きずったときは、判子どうしが重ならないように、押し始めた場所からの刻みにそろえる
	// Param	: マップ
	//			: マスの X
	//			: マスの Y
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	putAt(map, x, y) {
		const view = ACE.viewMap;
		if (view.tool === 'put') {
			const stamp = view.stamp();
			ACE.map.put(map, view.start.x + Math.floor((x - view.start.x) / stamp.w) * stamp.w, view.start.y + Math.floor((y - view.start.y) / stamp.h) * stamp.h, stamp);
			return;
		}
		if (!view.isIn({ x: x, y: y })) {
			return;
		}
		const at = y * map.w + x;
		if (view.tool === 'clear') {
			map.cells[at] = 0;
		}
		else if ((view.tool === 'bank') && ACE.project.isBanked(ACE.app.sheet().info)) {
			const bank = (view.bank >= 0) ? view.bank : ACE.app.bank();
			map.cells[at] = (bank << 12) | (map.cells[at] & 0xfff);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// spread
	// Desc		: 押し始めたマスから今のマスまでの四角に、判子を敷き詰める
	// Param	: マップ
	//			: マス
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	spread(map, cell) {
		const view = ACE.viewMap;
		const stamp = view.stamp();
		const left = Math.max(0, Math.min(view.start.x, cell.x));
		const top = Math.max(0, Math.min(view.start.y, cell.y));
		const right = Math.min(map.w - 1, Math.max(view.start.x, cell.x));
		const bottom = Math.min(map.h - 1, Math.max(view.start.y, cell.y));
		map.cells.set(view.before);
		for (let y = top; y <= bottom; y++) {
			for (let x = left; x <= right; x++) {
				map.cells[y * map.w + x] = stamp.cells[((y - top) % stamp.h) * stamp.w + (x - left) % stamp.w];
			}
		}
	},
	//--------------------------------------------------------------------------------------------------
	// pick
	// Desc		: マスのキャラクターを吸う。シートの枠が、そこへ動く
	// Param	: マス
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	pick(cell) {
		const map = ACE.app.map();
		const value = map.cells[cell.y * map.w + cell.x];
		const info = ACE.app.sheet().info;
		const place = ACE.map.tilePlace(info, value & 0xfff);
		if (place === null) {
			ACE.app.message('シートにない番号です（' + (value & 0xfff) + '）');
			return;
		}
		ACE.viewMap.bank = ACE.project.isBanked(info) ? (value >> 12) : -1;
		ACE.viewMap.tool = 'put';
		ACE.app.setCursor(place.x, place.y, 8, 8);
		ACE.viewSheet.scrollToCursor();
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		const view = ACE.viewMap;
		ACE.$('map-box').hidden = (ACE.app.mode !== 'map');
		if (ACE.app.mode !== 'map') {
			return;
		}
		const map = ACE.app.map();
		const isBanked = ACE.project.isBanked(ACE.app.sheet().info);
		for (const button of document.querySelectorAll('[data-map-tool]')) {
			button.classList.toggle('on', button.dataset.mapTool === view.tool);
		}
		ACE.$('map-bank').value = view.bank;
		ACE.$('map-bank').disabled = !isBanked;
		document.querySelector('[data-map-tool="bank"]').disabled = !isBanked;
		const size = map.w + 'x' + map.h;
		if (!Array.from(ACE.$('map-size').options).some((option) => option.value === size)) {
			ACE.$('map-size').append(new Option(map.w + '×' + map.h + ' マス', size));
		}
		ACE.$('map-size').value = size;
		view.picture = null;
		view.draw();
	},
	//--------------------------------------------------------------------------------------------------
	// draw
	// Desc		: マップと、置く場所の枠を描く
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	draw() {
		const view = ACE.viewMap;
		const map = ACE.app.map();
		const canvas = ACE.$('map');
		const size = 8 * view.zoom;
		if (ACE.app.mode !== 'map') {
			return;
		}
		if ((canvas.width !== map.w * size) || (canvas.height !== map.h * size)) {
			canvas.width = map.w * size;
			canvas.height = map.h * size;
		}
		if (view.picture === null) {
			view.picture = document.createElement('canvas');
			view.picture.width = map.w * 8;
			view.picture.height = map.h * 8;
			if (view.isReady()) {
				view.picture.getContext('2d').putImageData(ACE.map.render(map, ACE.app.sheet(), ACE.app.palette().colors), 0, 0);
			}
		}
		const g = canvas.getContext('2d');
		g.imageSmoothingEnabled = false;
		g.fillStyle = '#1b2036';
		g.fillRect(0, 0, canvas.width, canvas.height);
		g.drawImage(view.picture, 0, 0, canvas.width, canvas.height);
		if (ACE.$('map-grid').checked) {
			for (let x = 1; x < map.w; x++) {
				g.fillStyle = (x % 32 === 0) ? 'rgba(143,176,255,0.7)' : 'rgba(160,180,255,0.14)';
				g.fillRect(x * size, 0, 1, canvas.height);
			}
			for (let y = 1; y < map.h; y++) {
				g.fillStyle = (y % 32 === 0) ? 'rgba(143,176,255,0.7)' : 'rgba(160,180,255,0.14)';
				g.fillRect(0, y * size, canvas.width, 1);
			}
		}
		view.drawHover(g, size);
	},
	//--------------------------------------------------------------------------------------------------
	// drawHover
	// Desc		: マウスのあるマスに枠を出して、下に中身を出す
	// Param	: 描く先
	//			: 1マスの大きさ
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawHover(g, size) {
		const view = ACE.viewMap;
		const map = ACE.app.map();
		if (!view.isReady()) {
			ACE.$('map-info').textContent = 'マップには、SUP BG か KING のキャラジェネが要ります';
			return;
		}
		if (view.hover === null) {
			ACE.$('map-info').textContent = map.w + '×' + map.h + ' マス（' + (map.w * 8) + '×' + (map.h * 8) + ' ドット）　左で置く、右で吸う';
			return;
		}
		const area = ACE.app.cursor();
		const isStamp = (view.tool === 'put') && (view.start === null);
		g.strokeStyle = '#ffd35a';
		g.strokeRect(view.hover.x * size + 0.5, view.hover.y * size + 0.5, (isStamp ? (area.w >> 3) : 1) * size, (isStamp ? (area.h >> 3) : 1) * size);
		const value = map.cells[view.hover.y * map.w + view.hover.x];
		ACE.$('map-info').textContent = '（' + view.hover.x + ', ' + view.hover.y + '）　キャラクター ' + (value & 0xfff) + ' 番　パレット ' + (value >> 12) +
			'　0x' + value.toString(16).toUpperCase().padStart(4, '0');
	}
};
