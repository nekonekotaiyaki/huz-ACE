//--------------------------------------------------------------------------------------------------
// File		: view_palette.js
// Desc		: 下のパレット。左の一覧で1本を選び、真ん中で、その16色を大きく出して、選んだ色を変える。右は、2色を選んで、入れ替え、グラデーション、並べ替え
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.PALETTE_CELL = 14;
ACE.PALETTE_LABEL_W = 20;				// 番号の欄の幅
ACE.USE_W = 30;							// 使い道の欄の幅
ACE.USES = { '': '', sprite: 'SP', bg: 'BG' };

// 色の3つの成分。最大の値と、取り出し方、入れ方
ACE.CHANNELS = [
	{ id: 'y', max: 255, get: (c) => c >> 8, set: (c, n) => ACE.color.make(n, c >> 4, c) },
	{ id: 'u', max: 15, get: (c) => (c >> 4) & 15, set: (c, n) => ACE.color.make(c >> 8, n, c) },
	{ id: 'v', max: 15, get: (c) => c & 15, set: (c, n) => ACE.color.make(c >> 8, c >> 4, n) }
];

ACE.viewPalette = {
	dragFrom: -1,							// 大きい16色の上で、ドラッグを始めた位置。していなければ -1
	dragTo: -1,
	bankClip: null,							// 写した1本

	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: 使えるようにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		const palette = ACE.$('palette');
		palette.onpointerdown = (event) => {
			const box = palette.getBoundingClientRect();
			const x = Math.floor((event.clientX - box.left - ACE.PALETTE_LABEL_W) / ACE.PALETTE_CELL);
			const y = Math.floor((event.clientY - box.top) / ACE.PALETTE_CELL);
			if ((y < 0) || (y * 16 >= ACE.viewPalette.count())) {
				return;
			}
			if (x > 15) {
				if (ACE.viewPalette.size() === ACE.BANK) {
					ACE.viewPalette.nextUse(y);
				}
			}
			else if (x < 0) {
				ACE.viewPalette.pick(y * 16 + (ACE.app.color()[0] & 15), false);	// 番号を押したら、色の位置はそのままで、行だけ変える
			}
			else {
				ACE.viewPalette.pick(y * 16 + x, (event.button === 2) || event.shiftKey);
			}
		};
		palette.oncontextmenu = (event) => event.preventDefault();

		for (let i = 0; i < 16; i++) {
			const button = document.createElement('button');
			const chip = document.createElement('span');
			const label = document.createElement('small');
			button.append(chip, label);
			button.onpointerdown = (event) => ACE.viewPalette.onRowDown(event, i);
			button.onpointerenter = () => ACE.viewPalette.onRowEnter(i);
			button.oncontextmenu = (event) => event.preventDefault();
			ACE.$('row').append(button);
		}

		for (const channel of ACE.CHANNELS) {
			const slider = ACE.$(channel.id);
			const number = ACE.$(channel.id + '-number');
			slider.oninput = () => {
				ACE.app.begin();
				ACE.viewPalette.change((color) => channel.set(color, Number(slider.value)));
			};
			slider.onchange = () => ACE.app.end();
			number.onchange = () => {
				ACE.app.begin();
				ACE.viewPalette.change((color) => channel.set(color, Math.max(0, Math.min(channel.max, Math.trunc(Number(number.value)) || 0))));
				ACE.app.end();
			};
		}
		ACE.$('sort-range').onchange = () => ACE.app.refresh();
		const rgb = ACE.$('rgb');
		rgb.oninput = () => {
			const value = parseInt(rgb.value.slice(1), 16);
			ACE.app.begin();
			ACE.viewPalette.change(() => ACE.color.fromRgb(value >> 16, (value >> 8) & 255, value & 255));
		};
		rgb.onchange = () => ACE.app.end();

		window.addEventListener('pointerup', ACE.viewPalette.onRowUp);

		const commands = {
			'swap': ACE.app.swapColor, 'swap-2': ACE.app.swapColor,
			'exchange': ACE.viewPalette.exchange, 'blend': ACE.viewPalette.blend, 'copy-color': ACE.viewPalette.copyColor,
			'color-prev': () => ACE.viewPalette.step(-1), 'color-next': () => ACE.viewPalette.step(1),
			'sort-dark': () => ACE.viewPalette.sort('dark'), 'sort-light': () => ACE.viewPalette.sort('light'),
			'sort-hue': () => ACE.viewPalette.sort('hue'), 'sort-reverse': () => ACE.viewPalette.sort('reverse'),
			'bank-copy': ACE.viewPalette.copyBank, 'bank-paste': ACE.viewPalette.pasteBank
		};
		for (const id of Object.keys(commands)) {
			ACE.$(id).onclick = () => commands[id]();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// pick
	// Desc		: 色を選ぶ。前に選んでいた色は、2色目になる。続けて2つ選べば、その2色を使う操作ができる
	// Param	: 番号（0〜255）
	//			: 2色目として選ぶなら true
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	pick(no, isSecond) {
		if (isSecond) {
			ACE.app.color()[1] = no;
		}
		else if (no !== ACE.app.color()[0]) {
			ACE.app.colors = [no, ACE.app.color()[0]];
		}
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// onRowDown
	// Desc		: 大きい16色を押したとき。左なら、そのままドラッグして、場所を動かせる
	// Param	: イベント
	//			: 位置（0〜15）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onRowDown(event, i) {
		const view = ACE.viewPalette;
		const isSecond = (event.button === 2) || event.shiftKey;
		event.preventDefault();
		event.target.releasePointerCapture(event.pointerId);	// 隣の色の上に来たことが、分かるようにする
		view.pick((ACE.app.color()[0] & 0xf0) + i, isSecond);
		if ((event.button === 0) && !isSecond) {
			view.dragFrom = i;
			view.dragTo = i;
		}
	},
	//--------------------------------------------------------------------------------------------------
	// onRowEnter
	// Desc		: ドラッグしたまま、別の色の上に来た
	// Param	: 位置（0〜15）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onRowEnter(i) {
		if (ACE.viewPalette.dragFrom >= 0) {
			ACE.viewPalette.dragTo = i;
			ACE.viewPalette.drawRow();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// onRowUp
	// Desc		: 離したとき。動いていれば、そこへ移す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onRowUp() {
		const view = ACE.viewPalette;
		const from = view.dragFrom;
		const to = view.dragTo;
		view.dragFrom = -1;
		view.dragTo = -1;
		if ((from >= 0) && (from !== to)) {
			view.move((ACE.app.color()[0] & 0xf0) + from, (ACE.app.color()[0] & 0xf0) + to);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// isSameBank
	// Desc		: 2色が、同じ1本の中にあるか。分けて使わないパレットなら、いつもそう
	// Param	: 番号
	//			: 番号
	// Return	: 同じなら true
	//--------------------------------------------------------------------------------------------------
	isSameBank(a, b) {
		return ACE.viewPalette.bankOf(a) === ACE.viewPalette.bankOf(b);
	},
	//--------------------------------------------------------------------------------------------------
	// arrange
	// Desc		: 色の場所を入れ替える。「絵の見た目を保つ」なら、絵の点の番号も、同じように直す
	// Param	: 新しい並び。[新しい番号, 今の番号] の配列
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	arrange(pairs) {
		const moved = pairs.filter(([to, from]) => to !== from);
		if (moved.length === 0) {
			return;
		}
		if (moved.some(([to]) => ACE.viewPalette.isClear(to))) {
			ACE.app.message('透明の番号は、動かせません');
			return;
		}
		if (moved.some(([to, from]) => Math.max(to, from) >= ACE.viewPalette.count())) {
			ACE.app.message('この絵で使える色は、' + ACE.viewPalette.count() + ' 色までです');
			return;
		}
		const isSame = moved.every(([to, from]) => ACE.viewPalette.isSameBank(to, from));
		const keeps = ACE.$('keep-look').checked && isSame;
		ACE.app.edit(() => {
			const project = ACE.app.project;
			const palette = ACE.app.palette();
			const old = palette.colors.slice();
			const goes = Array.from({ length: ACE.COLOR_MAX }, (none, i) => i);		// 今の番号 → 新しい番号
			for (const [to, from] of moved) {
				palette.colors[to] = old[from];
				goes[from] = to;
			}
			ACE.app.colors = ACE.app.colors.map((no) => goes[no]);
			if (keeps) {
				project.chargens = project.chargens.map((sheet) => (sheet.palette === palette.name) ? ACE.viewPalette.renumber(sheet, goes) : sheet);
			}
		});
		ACE.app.message(!ACE.$('keep-look').checked ? '色だけを動かしました' : (keeps
			? '絵の番号も、一緒に直しました。同じ絵を、ほかのパレットの色でも使っているなら、そちらも同じように動かしてください'
			: '違うパレットの間なので、色だけを動かしました'));
	},
	//--------------------------------------------------------------------------------------------------
	// renumber
	// Desc		: 絵の点の番号を直したものを作る。元の絵は変えない
	// Param	: キャラジェネ
	//			: 今の番号から、新しい番号を引く表（256個）
	// Return	: 新しいキャラジェネ
	//--------------------------------------------------------------------------------------------------
	renumber(sheet, goes) {
		const dots = sheet.dots.slice();
		const w = sheet.info.w;
		for (let i = 0; i < dots.length; i++) {
			if (dots[i] !== 0) {
				const no = goes[ACE.project.colorAt(sheet, i % w, Math.trunc(i / w))];
				if (ACE.project.isBanked(sheet.info) || (no < sheet.info.colors)) {
					dots[i] = no & (sheet.info.colors - 1);
				}
			}
		}
		return Object.assign({}, sheet, { dots: dots });
	},
	//--------------------------------------------------------------------------------------------------
	// exchange
	// Desc		: 選んだ2色の、場所を入れ替える。選んでいる場所は、そのまま（色だけが入れ替わって見える）
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	exchange() {
		const [a, b] = ACE.app.color();
		ACE.viewPalette.arrange([[a, b], [b, a]]);
		ACE.app.colors = [a, b];
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// move
	// Desc		: 色を、別の場所へ移す。間の色は、1つずつずれる
	// Param	: 今の番号
	//			: 移す先の番号
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	move(from, to) {
		const step = (from < to) ? 1 : -1;
		const pairs = [[to, from]];
		for (let no = from; no !== to; no += step) {
			pairs.push([no, no + step]);
		}
		ACE.viewPalette.arrange(pairs);
	},
	//--------------------------------------------------------------------------------------------------
	// step
	// Desc		: 選んでいる色を、1つ前か後ろへ移す
	// Param	: -1=前へ、1=後ろへ
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	step(step) {
		const now = ACE.app.color()[0];
		const to = now + step;
		if ((to >= 0) && (to < ACE.viewPalette.count()) && ACE.viewPalette.isSameBank(now, to)) {
			ACE.viewPalette.move(now, to);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// range
	// Desc		: 並べ替える範囲。選んだ2色の間か、今の16色の全部。透明の番号は除く
	// Param	: なし
	// Return	: 番号の配列。2色が別のパレットなら、空
	//--------------------------------------------------------------------------------------------------
	range() {
		const [a, b] = ACE.app.color();
		const isAll = (ACE.$('sort-range').value === 'all');
		const count = Math.min(ACE.BANK, ACE.viewPalette.size());
		const low = isAll ? (a - a % count) : Math.min(a, b);
		const high = isAll ? (low + count - 1) : Math.max(a, b);
		if (!isAll && !ACE.viewPalette.isSameBank(a, b)) {
			return [];
		}
		return Array.from({ length: high - low + 1 }, (none, i) => low + i).filter((no) => !ACE.viewPalette.isClear(no));
	},
	//--------------------------------------------------------------------------------------------------
	// findSpares
	// Desc		: まだ使っていない番号を探す。黒のままで、どの絵にも出てこないもの
	// Param	: 探す番号の配列
	// Return	: 使っていない番号の配列
	//--------------------------------------------------------------------------------------------------
	findSpares(list) {
		const palette = ACE.app.palette();
		const used = new Set();
		for (const sheet of ACE.app.project.chargens) {
			if (sheet.palette === palette.name) {
				for (let i = 0; i < sheet.dots.length; i++) {
					if (sheet.dots[i] !== 0) {
						used.add(ACE.project.colorAt(sheet, i % sheet.info.w, Math.trunc(i / sheet.info.w)));
					}
				}
			}
		}
		return list.filter((no) => (palette.colors[no] === ACE.color.BLACK) && !used.has(no));
	},
	//--------------------------------------------------------------------------------------------------
	// sort
	// Desc		: 並べ替える
	// Param	: 'dark'=暗い順、'light'=明るい順、'hue'=色合いの順（灰色が先）、'reverse'=今の逆
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	sort(kind) {
		const colors = ACE.app.palette().colors;
		const list = ACE.viewPalette.range();
		if (list.length < 2) {
			ACE.app.message('並べ替える範囲の、両端の2色を選びます。同じパレットの中で選んでください');
			return;
		}
		const hue = (no) => {
			const u = ((colors[no] >> 4) & 15) - 8;
			const v = (colors[no] & 15) - 8;
			return (Math.hypot(u, v) < 1.5) ? -10 : Math.atan2(u, v);
		};
		const light = (no) => colors[no] >> 8;
		// 空きは、並べ替えに入れず、後ろに残す
		const spares = ACE.viewPalette.findSpares(list);
		const from = list.filter((no) => !spares.includes(no));
		if (kind === 'reverse') {
			from.reverse();
		}
		else {
			const compare = {
				dark: (a, b) => light(a) - light(b),
				light: (a, b) => light(b) - light(a),
				hue: (a, b) => (hue(a) - hue(b)) || (light(a) - light(b))
			};
			from.sort(compare[kind]);
		}
		const order = from.concat(spares);
		ACE.viewPalette.arrange(list.map((to, i) => [to, order[i]]));
	},
	//--------------------------------------------------------------------------------------------------
	// blend
	// Desc		: 選んだ2色の間を、なめらかにつなぐ
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	blend() {
		const [a, b] = ACE.app.color();
		const low = Math.min(a, b);
		const high = Math.max(a, b);
		if ((high - low < 2) || !ACE.viewPalette.isSameBank(a, b) || ACE.viewPalette.isClear(low)) {
			ACE.app.message('同じパレットの中で、間の空いた2色を選びます（透明の番号は除く）。2色目は、右クリックか Shift + クリックです');
			return;
		}
		ACE.app.edit(() => {
			const colors = ACE.app.palette().colors;
			for (let i = low + 1; i < high; i++) {
				const t = (i - low) / (high - low);
				const mix = (channel) => Math.round(channel.get(colors[low]) + (channel.get(colors[high]) - channel.get(colors[low])) * t);
				colors[i] = ACE.color.make(...ACE.CHANNELS.map(mix));
			}
		});
	},
	//--------------------------------------------------------------------------------------------------
	// copyColor
	// Desc		: 2色目の色を、選んでいる番号に写す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	copyColor() {
		ACE.app.edit(() => {
			const colors = ACE.app.palette().colors;
			colors[ACE.app.color()[0]] = colors[ACE.app.color()[1]];
		});
	},
	//--------------------------------------------------------------------------------------------------
	// copyBank
	// Desc		: 今の16色を、まるごと写し取る
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	copyBank() {
		const first = ACE.app.color()[0] & 0xf0;
		ACE.viewPalette.bankClip = ACE.app.palette().colors.slice(first, first + 16);
		ACE.app.message('16色を写しました。ほかの行を選んで、「16色を貼る」を押します');
	},
	//--------------------------------------------------------------------------------------------------
	// pasteBank
	// Desc		: 写し取った16色を、今の16色に貼る
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	pasteBank() {
		if (ACE.viewPalette.bankClip !== null) {
			ACE.app.edit(() => ACE.app.palette().colors.set(ACE.viewPalette.bankClip, ACE.app.color()[0] & 0xf0));
		}
	},
	//--------------------------------------------------------------------------------------------------
	// nameOf
	// Desc		: 色の呼び方
	// Param	: 番号（0〜255）
	// Return	: 「パレット 1 の 5番」など
	//--------------------------------------------------------------------------------------------------
	nameOf(no) {
		return ACE.viewPalette.isBanked() ? ('パレット ' + ACE.viewPalette.bankOf(no) + ' の ' + (no % ACE.viewPalette.size()) + ' 番') : (no + ' 番');
	},
	//--------------------------------------------------------------------------------------------------
	// isClear
	// Desc		: 透明になる番号か
	// Param	: 番号（0〜255）
	// Return	: 透明なら true
	//--------------------------------------------------------------------------------------------------
	isClear(no) {
		return (no % ACE.viewPalette.size()) === 0;
	},
	//--------------------------------------------------------------------------------------------------
	// count
	// Desc		: パレットの色の数
	// Param	: なし
	// Return	: 数
	//--------------------------------------------------------------------------------------------------
	count() {
		return ACE.viewPalette.isBanked() ? (ACE.viewPalette.size() * 16) : ACE.app.sheet().info.colors;
	},
	//--------------------------------------------------------------------------------------------------
	// size
	// Desc		: 1本のパレットの色の数。分けて使わない面なら、全部で1本
	// Param	: なし
	// Return	: 数
	//--------------------------------------------------------------------------------------------------
	size() {
		if (!ACE.viewPalette.isBanked()) {
			return ACE.COLOR_MAX;
		}
		return (ACE.app.mode === 'anim') ? ACE.BANK : ACE.app.sheet().info.colors;
	},
	//--------------------------------------------------------------------------------------------------
	// bankOf
	// Desc		: その色が、何本目のパレットにあるか
	// Param	: 番号
	// Return	: 何本目か
	//--------------------------------------------------------------------------------------------------
	bankOf(no) {
		return Math.floor(no / ACE.viewPalette.size());
	},
	//--------------------------------------------------------------------------------------------------
	// isBanked
	// Desc		: 16本に分けて使うパレットか。アニメーションでは、いつもそう
	// Param	: なし
	// Return	: そうなら true
	//--------------------------------------------------------------------------------------------------
	isBanked() {
		return (ACE.app.mode === 'anim') || ACE.project.isBanked(ACE.app.sheet().info);
	},
	//--------------------------------------------------------------------------------------------------
	// nextUse
	// Desc		: 1本のパレットの使い道を変える。なし → SP → BG の順
	// Param	: パレットの番号
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	nextUse(bank) {
		ACE.app.edit(() => {
			const order = Object.keys(ACE.USES);
			const uses = ACE.app.palette().uses;
			uses[bank] = order[(order.indexOf(uses[bank]) + 1) % order.length];
		});
	},
	//--------------------------------------------------------------------------------------------------
	// change
	// Desc		: 選んでいる色を変える
	// Param	: 今の色から、新しい色を作る関数
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	change(make) {
		const colors = ACE.app.palette().colors;
		const no = ACE.app.color()[0];
		colors[no] = make(colors[no]);
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// drawOverview
	// Desc		: 左の一覧を描く。1行が1本。左端が番号、右端が使い道
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawOverview() {
		const colors = ACE.app.palette().colors;
		const isBanked = ACE.viewPalette.isBanked();
		const [now, spare] = ACE.app.color();
		const count = ACE.viewPalette.count();
		const isWhole = isBanked && (ACE.viewPalette.size() === ACE.BANK);		// 1行が、ちょうど1本
		const canvas = ACE.$('palette');
		const s = ACE.PALETTE_CELL;
		const left = ACE.PALETTE_LABEL_W;
		canvas.width = left + 16 * s + ACE.USE_W;
		canvas.height = Math.ceil(count / 16) * s;
		const g = canvas.getContext('2d');
		g.font = '10px sans-serif';
		g.textBaseline = 'middle';
		for (let y = 0; y < count / 16; y++) {
			const isNow = (y === (now >> 4));
			g.fillStyle = isNow ? '#ffd35a' : '#1b2036';
			g.fillRect(0, y * s, left - 2, s - 1);
			g.fillStyle = isNow ? '#1b1605' : '#98a1c4';
			g.fillText(isWhole ? y : (y * 16), 2, y * s + s / 2, left - 4);
			for (let x = 0; x < Math.min(16, count); x++) {
				g.fillStyle = ACE.color.css(colors[y * 16 + x]);
				g.fillRect(left + x * s, y * s, s - 1, s - 1);
			}
			if (isWhole) {
				const use = ACE.app.palette().uses[y];
				g.fillStyle = (use === 'sprite') ? '#a3562f' : ((use === 'bg') ? '#2f6a8a' : '#1b2036');
				g.fillRect(left + 16 * s + 2, y * s, ACE.USE_W - 2, s - 1);
				g.fillStyle = '#fff';
				g.fillText(ACE.USES[use], left + 16 * s + 4, y * s + s / 2, ACE.USE_W - 5);
			}
		}
		for (const [no, style] of [[spare, '#8fb0ff'], [now, '#fff']]) {
			g.strokeStyle = '#000';
			g.strokeRect(left + (no & 15) * s + 1.5, (no >> 4) * s + 1.5, s - 4, s - 4);
			g.strokeStyle = style;
			g.strokeRect(left + (no & 15) * s + 0.5, (no >> 4) * s + 0.5, s - 2, s - 2);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// drawRow
	// Desc		: 選んでいる1本を、大きく出す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawRow() {
		const colors = ACE.app.palette().colors;
		const isBanked = ACE.viewPalette.isBanked();
		const [now, spare] = ACE.app.color();
		const first = now & 0xf0;
		ACE.$('row-title').textContent = isBanked ? ('パレット ' + ACE.viewPalette.bankOf(now)) : (first + '〜' + (first + Math.min(16, ACE.viewPalette.count()) - 1) + ' 番');
		Array.from(ACE.$('row').children).forEach((button, i) => {
			const no = first + i;
			button.hidden = (no >= ACE.viewPalette.count());
			const isClear = ACE.viewPalette.isClear(no);
			const isInside = ACE.viewPalette.isSameBank(now, spare) && (no > Math.min(now, spare)) && (no < Math.max(now, spare));
			button.className = ((no === now) ? 'now' : '') + ((no === spare) ? ' spare' : '') + (isInside ? ' inside' : '') +
				(((i === ACE.viewPalette.dragTo) && (i !== ACE.viewPalette.dragFrom)) ? ' drop' : '');
			button.title = ACE.viewPalette.nameOf(no) + (isClear ? '（透明）' : '');
			button.firstChild.className = isClear ? 'clear' : '';
			button.firstChild.style.background = isClear ? '' : ACE.color.css(colors[no]);
			button.lastChild.textContent = isClear ? '透明' : (isBanked ? (no % ACE.viewPalette.size()) : no);
		});
	},
	//--------------------------------------------------------------------------------------------------
	// drawEditor
	// Desc		: 「この色を変える」を描く。つまみの帯には、そこへ動かしたときの色を出す
	// Param	: 今の色
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawEditor(color) {
		for (const channel of ACE.CHANNELS) {
			const slider = ACE.$(channel.id);
			const stops = Array.from({ length: 16 }, (none, i) => ACE.color.css(channel.set(color, Math.round(i * channel.max / 15))));
			slider.value = channel.get(color);
			slider.style.background = 'linear-gradient(to right,' + stops.join(',') + ')';
			ACE.$(channel.id + '-number').value = channel.get(color);
		}
		if (document.activeElement !== ACE.$('rgb')) {
			ACE.$('rgb').value = '#' + ACE.color.toRgb(color).map((n) => n.toString(16).padStart(2, '0')).join('');
		}
	},
	//--------------------------------------------------------------------------------------------------
	// drawPair
	// Desc		: 2色を使うボタンに、何番に効くかを出す。使えないときは、押せなくして、わけを出す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawPair() {
		const view = ACE.viewPalette;
		const [now, spare] = ACE.app.color();
		const isSame = view.isSameBank(now, spare);
		const label = (no) => (view.isBanked() ? (isSame ? '' : (view.bankOf(no) + ' の ')) + (no % view.size()) : no) + '番';
		const low = Math.min(now, spare);
		const high = Math.max(now, spare);
		const isAll = (ACE.$('sort-range').value === 'all');

		let reason = '';
		if (now === spare) {
			reason = '大きい色を、続けて2つクリックすると、2色を選べます';
		}
		else if (view.isClear(now) || view.isClear(spare)) {
			reason = '透明の番号が入っています。ほかの色を選んでください';
		}
		else if (!isSame) {
			reason = '2色が、別のパレットにあります。間をつなぐ、並べ替えるには、同じパレットから選びます';
		}
		else if (high - low < 2) {
			reason = '隣どうしなので、間をつなぐ色がありません';
		}
		const isPair = (now !== spare) && !view.isClear(now) && !view.isClear(spare);

		ACE.$('pair-now').textContent = label(now);
		ACE.$('pair-spare').textContent = label(spare);
		ACE.$('pair-note').textContent = reason;
		ACE.$('exchange').textContent = label(now) + 'と' + label(spare) + 'を入れ替える';
		ACE.$('exchange').disabled = !isPair;
		ACE.$('blend').textContent = isSame ? (label(low) + '〜' + label(high) + 'をグラデーションに') : '間をグラデーションに';
		ACE.$('blend').disabled = !isPair || !isSame || (high - low < 2);
		ACE.$('copy-color').textContent = label(spare) + 'の色を、' + label(now) + 'に写す';
		ACE.$('copy-color').disabled = !isPair;
		ACE.$('sort-range').options[0].textContent = isSame ? (label(low) + '〜' + label(high) + 'を') : '2色の間を';
		for (const id of ['sort-dark', 'sort-light', 'sort-hue', 'sort-reverse']) {
			ACE.$(id).disabled = !isAll && (!isPair || !isSame);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		const view = ACE.viewPalette;
		const colors = ACE.app.palette().colors;
		const [now, spare] = ACE.app.color();
		const color = colors[now];
		view.drawOverview();
		view.drawRow();
		view.drawEditor(color);

		// 今の色は、絵のそば（道具の下）にも、同じように出す
		for (const [id, no] of [['now', now], ['now-2', now], ['now-3', now], ['spare', spare], ['spare-2', spare]]) {
			ACE.$(id).classList.toggle('clear', view.isClear(no));
			ACE.$(id).style.background = view.isClear(no) ? '' : ACE.color.css(colors[no]);
		}
		ACE.$('color-info').textContent = view.nameOf(now);
		view.drawPair();
		ACE.$('bank-paste').disabled = (view.bankClip === null);
		ACE.$('color-hex').textContent = '0x' + color.toString(16).toUpperCase().padStart(4, '0');
		ACE.$('tool-color-info').textContent = view.isBanked() ? (view.bankOf(now) + ' の ' + (now % view.size()) + ' 番') : (now + ' 番');
		ACE.$('color-warn').textContent = view.isClear(now) ? 'この番号は透明です。打つと、消えます。色は、1番から使います'
			: (ACE.color.isClipped(color) ? '画面に出せない色です。色合いが変わって見えます' : '');
		ACE.$('assign').disabled = !view.isBanked() || (ACE.app.mode !== 'dot');
	}
};
