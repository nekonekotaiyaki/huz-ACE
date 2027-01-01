//--------------------------------------------------------------------------------------------------
// File		: view_palette.js
// Desc		: 下のパレット。Y のつまみと、その明るさで出せる U と V の一覧から、色を選ぶ
//			: 
//			: YUV は、明るさを変えるだけで、画面に出せない色になって、色合いが転ぶ。一覧では、転ぶ色に印を付ける
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.PALETTE_CELL = 14;
ACE.UV_CELL = 14;

ACE.viewPalette = {
	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: 使えるようにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		const palette = ACE.$('palette');
		const pick = (event) => {
			const box = palette.getBoundingClientRect();
			const x = Math.floor((event.clientX - box.left) * 16 / box.width);
			const y = Math.floor((event.clientY - box.top) * (palette.height / ACE.PALETTE_CELL) / box.height);
			const no = y * 16 + x;
			if ((x < 0) || (x > 15) || (no < 0) || (no >= ACE.viewPalette.count())) {
				return;
			}
			if (event.button === 2) {
				ACE.app.color()[1] = no;			// 右は、控えの色
				ACE.app.refresh();
			}
			else {
				ACE.app.setColor(no);
			}
		};
		palette.onpointerdown = pick;
		palette.oncontextmenu = (event) => event.preventDefault();

		const uv = ACE.$('uv');
		const setUv = (event) => {
			const box = uv.getBoundingClientRect();
			const u = Math.max(0, Math.min(15, Math.floor((event.clientX - box.left) * 16 / box.width)));
			const v = Math.max(0, Math.min(15, 15 - Math.floor((event.clientY - box.top) * 16 / box.height)));
			ACE.viewPalette.change((color) => ACE.color.make(color >> 8, u, v));
		};
		uv.onpointerdown = (event) => {
			uv.setPointerCapture(event.pointerId);
			ACE.app.begin();
			setUv(event);
		};
		uv.onpointermove = (event) => {
			if (event.buttons !== 0) {
				setUv(event);
			}
		};
		uv.onpointerup = () => ACE.app.end();

		const y = ACE.$('y');
		y.oninput = () => {
			ACE.app.begin();
			ACE.viewPalette.change((color) => (Number(y.value) << 8) | (color & 0xff));
		};
		y.onchange = () => ACE.app.end();
		for (const [id, set] of [
			['y-number', (c, n) => ACE.color.make(Math.max(0, Math.min(255, n)), c >> 4, c)],
			['u-number', (c, n) => ACE.color.make(c >> 8, Math.max(0, Math.min(15, n)), c)],
			['v-number', (c, n) => ACE.color.make(c >> 8, c >> 4, Math.max(0, Math.min(15, n)))]]) {
			ACE.$(id).onchange = () => {
				ACE.app.begin();
				ACE.viewPalette.change((color) => set(color, Math.trunc(Number(ACE.$(id).value)) || 0));
				ACE.app.end();
			};
		}
		ACE.$('swap').onclick = ACE.app.swapColor;
		ACE.$('blend').onclick = ACE.viewPalette.blend;
	},
	//--------------------------------------------------------------------------------------------------
	// count
	// Desc		: パレットの色の数
	// Param	: なし
	// Return	: 数
	//--------------------------------------------------------------------------------------------------
	count() {
		return Math.max(ACE.app.sheet().info.colors, (ACE.app.sheet().info.colors === 16) ? 256 : 0);
	},
	//--------------------------------------------------------------------------------------------------
	// change
	// Desc		: 選んでいる色を変える
	// Param	: 今の色から、新しい色を作る関数
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	change(make) {
		const sheet = ACE.app.sheet();
		const no = ACE.app.color()[0];
		sheet.palette[no] = make(sheet.palette[no]);
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// blend
	// Desc		: 今の色から、控えの色までの間を、なめらかに埋める
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	blend() {
		const [a, b] = ACE.app.color();
		const low = Math.min(a, b);
		const high = Math.max(a, b);
		if (high - low < 2) {
			ACE.app.message('今の色と控えの色の間が、空いていません。控えは、右クリックで選びます');
			return;
		}
		ACE.app.edit((sheet) => {
			const from = sheet.palette[low];
			const to = sheet.palette[high];
			for (let i = low + 1; i < high; i++) {
				const t = (i - low) / (high - low);
				const mix = (get) => Math.round(get(from) + (get(to) - get(from)) * t);
				sheet.palette[i] = ACE.color.make(mix((c) => c >> 8), mix((c) => (c >> 4) & 15), mix((c) => c & 15));
			}
		});
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		const sheet = ACE.app.sheet();
		const [now, spare] = ACE.app.color();
		const color = sheet.palette[now];
		const count = ACE.viewPalette.count();

		const palette = ACE.$('palette');
		const s = ACE.PALETTE_CELL;
		palette.width = 16 * s;
		palette.height = (count / 16) * s;
		const g = palette.getContext('2d');
		for (let i = 0; i < count; i++) {
			g.fillStyle = ACE.color.css(sheet.palette[i]);
			g.fillRect((i & 15) * s, (i >> 4) * s, s - 1, s - 1);
		}
		const mark = (no, style) => {
			g.strokeStyle = '#000';
			g.strokeRect((no & 15) * s + 1.5, (no >> 4) * s + 1.5, s - 4, s - 4);
			g.strokeStyle = style;
			g.strokeRect((no & 15) * s + 0.5, (no >> 4) * s + 0.5, s - 2, s - 2);
		};
		if (sheet.info.colors === 16) {
			g.strokeStyle = 'rgba(255,211,90,0.8)';
			g.strokeRect(0.5, (now >> 4) * s - 0.5, 16 * s - 1, s);
		}
		mark(spare, '#8fb0ff');
		mark(now, '#fff');

		const uv = ACE.$('uv');
		const c = ACE.UV_CELL;
		uv.width = 16 * c;
		uv.height = 16 * c;
		const h = uv.getContext('2d');
		for (let v = 0; v < 16; v++) {
			for (let u = 0; u < 16; u++) {
				const cell = ACE.color.make(color >> 8, u, v);
				const x = u * c;
				const y = (15 - v) * c;
				h.fillStyle = ACE.color.css(cell);
				h.fillRect(x, y, c - 1, c - 1);
				if (ACE.color.isClipped(cell)) {
					h.fillStyle = 'rgba(0,0,0,0.55)';
					h.fillRect(x + c - 6, y + c - 6, 4, 4);
				}
			}
		}
		h.strokeStyle = '#000';
		h.strokeRect(((color >> 4) & 15) * c + 1.5, (15 - (color & 15)) * c + 1.5, c - 4, c - 4);
		h.strokeStyle = '#fff';
		h.strokeRect(((color >> 4) & 15) * c + 0.5, (15 - (color & 15)) * c + 0.5, c - 2, c - 2);

		ACE.$('now').style.background = ACE.color.css(color);
		ACE.$('spare').style.background = ACE.color.css(sheet.palette[spare]);
		ACE.$('y').value = color >> 8;
		ACE.$('y-number').value = color >> 8;
		ACE.$('u-number').value = (color >> 4) & 15;
		ACE.$('v-number').value = color & 15;
		ACE.$('color-info').textContent = ((sheet.info.colors === 16) ? ('パレット ' + (now >> 4) + ' の ' + (now & 15)) : (now + ' 番')) +
			((((sheet.info.colors === 16) ? (now & 15) : now) === 0) ? '（透明）' : '') + '　0x' + color.toString(16).toUpperCase().padStart(4, '0');
		ACE.$('color-warn').textContent = ACE.color.isClipped(color) ? '画面に出せない色です。色合いが変わって見えます' : '';
		ACE.$('assign').disabled = (sheet.info.colors !== 16);
	}
};
