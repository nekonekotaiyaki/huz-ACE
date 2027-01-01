//--------------------------------------------------------------------------------------------------
// File		: select.js
// Desc		: 範囲選択。拡大した絵の中を、ドット単位の四角で選ぶ。場所は、シートの中の座標で持つ
//			: 選んだ中身は、ドラッグか矢印で動かせる。動かしている絵の下は、残っている（ほかの操作をするまで）
//			: 範囲があるときは、点を打つのも、反転や消すのも、その中だけになる
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.select = {
	area: null,								// 選んだ範囲。なければ null
	owner: '',								// 範囲のあるシートの名前
	drag: null,								// ドラッグの途中なら { kind, x, y, from, isCopy }。kind は 'make'（選ぶ）か 'move'（動かす）
	float: null,							// 動かした絵。{ sheet, clip, dots, banks }。dots と banks は、絵をどけた下

	//--------------------------------------------------------------------------------------------------
	// get
	// Desc		: 今のシートの範囲
	// Param	: なし
	// Return	: 四角。選んでいなければ null
	//--------------------------------------------------------------------------------------------------
	get() {
		const isHere = (ACE.select.area !== null) && (ACE.select.owner === ACE.app.sheet().name) && (ACE.app.mode === 'dot');
		const info = ACE.app.sheet().info;
		return (isHere && (ACE.select.area.x + ACE.select.area.w <= info.w) && (ACE.select.area.y + ACE.select.area.h <= info.h)) ? ACE.select.area : null;
	},
	//--------------------------------------------------------------------------------------------------
	// set
	// Desc		: 範囲を決める
	// Param	: 四角。null なら、外す
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	set(area) {
		ACE.select.area = area;
		ACE.select.owner = ACE.app.sheet().name;
		ACE.select.float = null;
	},
	//--------------------------------------------------------------------------------------------------
	// clear
	// Desc		: 範囲を外す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	clear() {
		ACE.select.set(null);
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// all
	// Desc		: 枠の中を、全部選ぶ
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	all() {
		ACE.select.set(Object.assign({}, ACE.app.cursor()));
		ACE.viewZoom.setTool('select');
	},
	//--------------------------------------------------------------------------------------------------
	// has
	// Desc		: 点が、打ってよいところか
	// Param	: シートの X
	//			: Y
	// Return	: 範囲がないか、範囲の中なら true
	//--------------------------------------------------------------------------------------------------
	has(x, y) {
		const area = ACE.select.get();
		return (area === null) || ((x >= area.x) && (y >= area.y) && (x < area.x + area.w) && (y < area.y + area.h));
	},
	//--------------------------------------------------------------------------------------------------
	// copy
	// Desc		: 四角を、1ドットごとのパレットも一緒に写し取る
	// Param	: シート
	//			: 四角
	// Return	: 写したもの。isFree が true
	//--------------------------------------------------------------------------------------------------
	copy(sheet, area) {
		const clip = { w: area.w, h: area.h, dots: new Uint8Array(area.w * area.h), banks: new Uint8Array(area.w * area.h), colors: sheet.info.colors, isFree: true };
		for (let i = 0; i < clip.dots.length; i++) {
			const x = area.x + i % area.w;
			const y = area.y + Math.floor(i / area.w);
			clip.dots[i] = sheet.dots[y * sheet.info.w + x];
			clip.banks[i] = ACE.project.bankAt(sheet, x, y);
		}
		return clip;
	},
	//--------------------------------------------------------------------------------------------------
	// drop
	// Desc		: 写したものを置く。透明なところは、下の絵が残る。空いているマスは、置く絵のパレットにする
	// Param	: シート
	//			: X
	//			: Y
	//			: 写したもの
	// Return	: 下の絵とパレットが違って、色が変わったら true
	//--------------------------------------------------------------------------------------------------
	drop(sheet, px, py, clip) {
		const info = sheet.info;
		const unit = info.unit;
		const isBanked = ACE.project.isBanked(info);
		const isSame = (clip.colors === info.colors);
		let isMixed = false;
		if (isBanked) {
			for (let top = py - py % unit; top < Math.min(info.h, py + clip.h); top += unit) {
				for (let left = px - px % unit; left < Math.min(info.w, px + clip.w); left += unit) {
					const counts = new Array(16).fill(0);
					for (let y = Math.max(top, py); y < Math.min(top + unit, py + clip.h); y++) {
						for (let x = Math.max(left, px); x < Math.min(left + unit, px + clip.w); x++) {
							const i = (y - py) * clip.w + x - px;
							counts[isSame ? clip.banks[i] : ACE.app.bank()] += (clip.dots[i] !== 0) ? 1 : 0;
						}
					}
					const most = Math.max(...counts);
					const cell = { x: left, y: top, w: unit, h: unit };
					if ((most > 0) && ACE.project.isEmpty(sheet, cell)) {
						ACE.project.setBank(sheet, cell, counts.indexOf(most));
					}
					const bank = ACE.project.bankAt(sheet, left, top);
					isMixed = isMixed || (isSame && counts.some((count, no) => (count > 0) && (no !== bank)));
				}
			}
		}
		clip.dots.forEach((dot, i) => {
			const x = px + i % clip.w;
			const y = py + Math.floor(i / clip.w);
			if ((dot !== 0) && (x < info.w) && (y < info.h)) {
				sheet.dots[y * info.w + x] = dot & (info.colors - 1);
			}
		});
		return isMixed;
	},
	//--------------------------------------------------------------------------------------------------
	// lift
	// Desc		: 選んだ絵を、持ち上げる。begin のあとで呼ぶ。前に動かしたままなら、その続きになる
	// Param	: 元の場所にも残すなら true
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	lift(isCopy) {
		const sheet = ACE.app.sheet();
		const area = ACE.select.area;
		const old = ACE.select.float;
		if ((old !== null) && !isCopy) {
			return;
		}
		const clip = (old !== null) ? old.clip : ACE.select.copy(sheet, area);
		const float = { sheet: sheet, clip: clip, dots: sheet.dots.slice(), banks: sheet.banks.slice() };
		if (!isCopy) {
			for (let y = area.y; y < area.y + area.h; y++) {
				float.dots.fill(0, y * sheet.info.w + area.x, y * sheet.info.w + area.x + area.w);
			}
		}
		ACE.select.float = float;
	},
	//--------------------------------------------------------------------------------------------------
	// check
	// Desc		: 持ち上げた絵が、まだ続きとして使えるか調べる。ほかの操作をすると、シートが写しに入れ替わるので分かる
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	check() {
		if ((ACE.select.float !== null) && (ACE.select.float.sheet !== ACE.app.sheet())) {
			ACE.select.float = null;
		}
	},
	//--------------------------------------------------------------------------------------------------
	// place
	// Desc		: 持ち上げた絵を、置き直す。begin のあとで呼ぶ
	// Param	: X
	//			: Y
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	place(x, y) {
		const sheet = ACE.app.sheet();
		const area = ACE.select.area;
		const float = ACE.select.float;
		sheet.dots.set(float.dots);
		sheet.banks.set(float.banks);
		ACE.select.area = {
			x: Math.max(0, Math.min(sheet.info.w - area.w, x)), y: Math.max(0, Math.min(sheet.info.h - area.h, y)), w: area.w, h: area.h
		};
		float.sheet = sheet;
		if (ACE.select.drop(sheet, ACE.select.area.x, ACE.select.area.y, float.clip)) {
			ACE.app.message('下の絵とパレットが違うので、色が変わっています（' + sheet.info.unit + '×' + sheet.info.unit + ' ごとに、パレットは1本）');
		}
	},
	//--------------------------------------------------------------------------------------------------
	// nudge
	// Desc		: 選んだ絵を、少し動かす
	// Param	: X
	//			: Y
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	nudge(dx, dy) {
		if (ACE.app.before !== null) {
			return;
		}
		const area = ACE.select.area;
		ACE.select.check();
		ACE.app.begin();
		ACE.select.lift(false);
		ACE.select.place(area.x + dx, area.y + dy);
		ACE.app.end();
	},
	//--------------------------------------------------------------------------------------------------
	// paste
	// Desc		: 写したものを、動かせる絵として置く。範囲があればその場所に、なければ枠の真ん中に
	// Param	: 写したもの
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	paste(clip) {
		const info = ACE.app.sheet().info;
		const cursor = ACE.app.cursor();
		const now = ACE.select.get();
		const w = Math.min(clip.w, info.w);
		const h = Math.min(clip.h, info.h);
		const x = now ? now.x : (cursor.x + Math.max(0, (cursor.w - w) >> 1));
		const y = now ? now.y : (cursor.y + Math.max(0, (cursor.h - h) >> 1));
		ACE.app.edit((sheet) => {
			ACE.select.set({ x: x, y: y, w: w, h: h });
			ACE.select.float = { sheet: sheet, clip: clip, dots: sheet.dots.slice(), banks: sheet.banks.slice() };
			ACE.select.place(x, y);
		});
		ACE.viewZoom.setTool('select');
	},
	//--------------------------------------------------------------------------------------------------
	// toSheet
	// Desc		: 枠の中の点を、シートの点にする。枠の外なら、端にそろえる
	// Param	: 点
	// Return	: { x, y }
	//--------------------------------------------------------------------------------------------------
	toSheet(dot) {
		const area = ACE.app.cursor();
		return { x: area.x + Math.max(0, Math.min(area.w - 1, dot.x)), y: area.y + Math.max(0, Math.min(area.h - 1, dot.y)) };
	},
	//--------------------------------------------------------------------------------------------------
	// onDown
	// Desc		: 押したとき。範囲の中なら動かす、外なら選び直す
	// Param	: イベント
	//			: 枠の中の点
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onDown(event, dot) {
		const at = ACE.select.toSheet(dot);
		const area = ACE.select.get();
		ACE.select.check();
		if ((area !== null) && ACE.select.has(at.x, at.y)) {
			ACE.select.drag = { kind: 'move', x: at.x, y: at.y, from: area, isCopy: event.altKey };
			return;
		}
		ACE.select.set(null);
		ACE.select.drag = { kind: 'make', x: at.x, y: at.y };
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// onMove
	// Desc		: ドラッグの途中
	// Param	: イベント
	//			: 枠の中の点
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onMove(event, dot) {
		const drag = ACE.select.drag;
		if (drag.kind === 'make') {
			const at = ACE.select.toSheet(dot);
			ACE.select.set({
				x: Math.min(at.x, drag.x), y: Math.min(at.y, drag.y), w: Math.abs(at.x - drag.x) + 1, h: Math.abs(at.y - drag.y) + 1
			});
			ACE.viewZoom.refresh();
			return;
		}
		const cursor = ACE.app.cursor();
		const x = drag.from.x + cursor.x + dot.x - drag.x;
		const y = drag.from.y + cursor.y + dot.y - drag.y;
		if ((ACE.app.before !== null) || (x !== ACE.select.area.x) || (y !== ACE.select.area.y)) {
			if (ACE.app.before === null) {
				ACE.app.begin();					// 動いたときだけ、取り消しの1回分にする
				ACE.select.lift(drag.isCopy);
			}
			ACE.select.place(x, y);
			ACE.viewZoom.refresh();
			ACE.viewSheet.refresh();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// onUp
	// Desc		: 離したとき
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onUp() {
		ACE.select.drag = null;
		ACE.app.end();
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// draw
	// Desc		: 範囲の点線を描く
	// Param	: 描く先
	//			: 1ドットの大きさ
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	draw(g, s) {
		const area = ACE.select.get();
		const cursor = ACE.app.cursor();
		if (area === null) {
			return;
		}
		g.save();
		g.lineWidth = 1;
		for (const [color, offset] of [['#000', 0], ['#fff', 4]]) {
			g.strokeStyle = color;
			g.setLineDash([4, 4]);
			g.lineDashOffset = offset;
			g.strokeRect((area.x - cursor.x) * s + 0.5, (area.y - cursor.y) * s + 0.5, area.w * s - 1, area.h * s - 1);
		}
		g.restore();
	}
};
