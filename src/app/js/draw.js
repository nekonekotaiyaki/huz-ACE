//--------------------------------------------------------------------------------------------------
// File		: draw.js
// Desc		: 点を打つ計算。シートの決まった四角の中だけを変える
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.draw = {
	//--------------------------------------------------------------------------------------------------
	// line
	// Desc		: 線の上の点を、順に渡す
	// Param	: 始まりの X
	//			: 始まりの Y
	//			: 終わりの X
	//			: 終わりの Y
	//			: 点ごとに呼ぶ関数（X, Y）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	line(x0, y0, x1, y1, put) {
		const dx = Math.abs(x1 - x0);
		const dy = -Math.abs(y1 - y0);
		const sx = (x0 < x1) ? 1 : -1;
		const sy = (y0 < y1) ? 1 : -1;
		let error = dx + dy;
		for (;;) {
			put(x0, y0);
			if ((x0 === x1) && (y0 === y1)) {
				break;
			}
			const e2 = error * 2;
			if (e2 >= dy) {
				error += dy;
				x0 += sx;
			}
			if (e2 <= dx) {
				error += dx;
				y0 += sy;
			}
		}
	},
	//--------------------------------------------------------------------------------------------------
	// rect
	// Desc		: 四角。塗るか、枠だけか
	// Param	: 角の X
	//			: 角の Y
	//			: 向かいの角の X
	//			: 向かいの角の Y
	//			: 塗るなら true
	//			: 点ごとに呼ぶ関数
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	rect(x0, y0, x1, y1, isFill, put) {
		const left = Math.min(x0, x1);
		const right = Math.max(x0, x1);
		const top = Math.min(y0, y1);
		const bottom = Math.max(y0, y1);
		for (let y = top; y <= bottom; y++) {
			for (let x = left; x <= right; x++) {
				if (isFill || (x === left) || (x === right) || (y === top) || (y === bottom)) {
					put(x, y);
				}
			}
		}
	},
	//--------------------------------------------------------------------------------------------------
	// ellipse
	// Desc		: 四角に入る楕円。塗るか、枠だけか
	// Param	: 角の X
	//			: 角の Y
	//			: 向かいの角の X
	//			: 向かいの角の Y
	//			: 塗るなら true
	//			: 点ごとに呼ぶ関数
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	ellipse(x0, y0, x1, y1, isFill, put) {
		const left = Math.min(x0, x1);
		const top = Math.min(y0, y1);
		const w = Math.abs(x1 - x0) + 1;
		const h = Math.abs(y1 - y0) + 1;
		const isIn = (x, y) => {
			const nx = (x + 0.5 - w / 2) / (w / 2);
			const ny = (y + 0.5 - h / 2) / (h / 2);
			return (x >= 0) && (y >= 0) && (x < w) && (y < h) && (nx * nx + ny * ny <= 1);
		};
		for (let y = 0; y < h; y++) {
			for (let x = 0; x < w; x++) {
				if (isIn(x, y) && (isFill || !(isIn(x - 1, y) && isIn(x + 1, y) && isIn(x, y - 1) && isIn(x, y + 1)))) {
					put(left + x, top + y);
				}
			}
		}
	},
	//--------------------------------------------------------------------------------------------------
	// fill
	// Desc		: つながった同じ色の点を、塗る
	// Param	: シート
	//			: 塗ってよい四角
	//			: 始まりの X（シートの座標）
	//			: 始まりの Y
	//			: 色の番号
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	fill(sheet, area, x, y, color) {
		const w = sheet.info.w;
		const from = sheet.dots[y * w + x];
		if (from === color) {
			return;
		}
		const stack = [[x, y]];
		while (stack.length > 0) {
			const [px, py] = stack.pop();
			if ((px < area.x) || (py < area.y) || (px >= area.x + area.w) || (py >= area.y + area.h) || (sheet.dots[py * w + px] !== from)) {
				continue;
			}
			sheet.dots[py * w + px] = color;
			stack.push([px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// replace
	// Desc		: 範囲の中の、同じ色の点を、全部別の色にする。16色の面では、同じパレットのマスだけ
	// Param	: シート
	//			: 範囲
	//			: 見つける色を決める点の X（シートの座標）
	//			: Y
	//			: 新しい色の番号
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	replace(sheet, area, x, y, color) {
		const from = ACE.project.colorAt(sheet, x, y);
		for (let py = area.y; py < area.y + area.h; py++) {
			for (let px = area.x; px < area.x + area.w; px++) {
				if (ACE.project.colorAt(sheet, px, py) === from) {
					sheet.dots[py * sheet.info.w + px] = color;
				}
			}
		}
	},
	//--------------------------------------------------------------------------------------------------
	// copy
	// Desc		: 四角を写し取る
	// Param	: シート
	//			: 四角
	// Return	: 写したもの
	//--------------------------------------------------------------------------------------------------
	copy(sheet, area) {
		const dots = new Uint8Array(area.w * area.h);
		const banks = [];
		for (let y = 0; y < area.h; y++) {
			for (let x = 0; x < area.w; x++) {
				dots[y * area.w + x] = sheet.dots[(area.y + y) * sheet.info.w + area.x + x];
			}
		}
		for (let y = 0; y < area.h; y += ACE.CELL) {
			for (let x = 0; x < area.w; x += ACE.CELL) {
				banks.push(ACE.project.bankAt(sheet, area.x + x, area.y + y));
			}
		}
		return { w: area.w, h: area.h, dots: dots, banks: banks, colors: sheet.info.colors };
	},
	//--------------------------------------------------------------------------------------------------
	// paste
	// Desc		: 写したものを置く。シートからはみ出す分は、捨てる
	// Param	: シート
	//			: X
	//			: Y
	//			: 写したもの
	// Return	: 1つのスプライトの中で、パレットが混ざって、そろえ直したら true
	//--------------------------------------------------------------------------------------------------
	paste(sheet, px, py, clip) {
		const mask = sheet.info.colors - 1;
		for (let y = 0; (y < clip.h) && (py + y < sheet.info.h); y++) {
			for (let x = 0; (x < clip.w) && (px + x < sheet.info.w); x++) {
				sheet.dots[(py + y) * sheet.info.w + px + x] = clip.dots[y * clip.w + x] & mask;
			}
		}
		if (ACE.project.isBanked(sheet.info) && (clip.colors === sheet.info.colors)) {
			for (let y = 0; (y < clip.h) && (py + y < sheet.info.h); y += ACE.CELL) {
				for (let x = 0; (x < clip.w) && (px + x < sheet.info.w); x += ACE.CELL) {
					const bank = clip.banks[(y >> 3) * (clip.w >> 3) + (x >> 3)];
					sheet.banks[((py + y) >> 3) * (sheet.info.w >> 3) + ((px + x) >> 3)] = bank;
				}
			}
			return ACE.draw.unifyBanks(sheet, { x: px, y: py, w: clip.w, h: clip.h });
		}
		return false;
	},
	//--------------------------------------------------------------------------------------------------
	// unifyBanks
	// Desc		: 16x16 で1本のパレットを使う面（スプライト）で、1つの中に混ざったパレットを、点の多いほうにそろえる
	// Param	: シート
	//			: 四角
	// Return	: 絵のあるところが混ざっていたら true
	//--------------------------------------------------------------------------------------------------
	unifyBanks(sheet, area) {
		const unit = sheet.info.unit;
		let isMixed = false;
		if (unit === ACE.CELL) {
			return false;
		}
		for (let top = area.y - area.y % unit; top < Math.min(sheet.info.h, area.y + area.h); top += unit) {
			for (let left = area.x - area.x % unit; left < Math.min(sheet.info.w, area.x + area.w); left += unit) {
				const counts = new Array(16).fill(0);
				for (let i = 0; i < unit * unit; i++) {
					const x = left + i % unit;
					const y = top + Math.floor(i / unit);
					counts[ACE.project.bankAt(sheet, x, y)] += (sheet.dots[y * sheet.info.w + x] !== 0) ? 1 : 0;
				}
				const most = Math.max(...counts);
				if (most > 0) {
					ACE.project.setBank(sheet, { x: left, y: top, w: unit, h: unit }, counts.indexOf(most));
					isMixed = isMixed || (counts.filter((count) => count > 0).length > 1);
				}
				else {
					ACE.project.setBank(sheet, { x: left, y: top, w: unit, h: unit }, ACE.project.bankAt(sheet, Math.max(left, area.x), Math.max(top, area.y)));
				}
			}
		}
		return isMixed;
	},
	//--------------------------------------------------------------------------------------------------
	// remap
	// Desc		: 四角の中の点を、並べ替える（反転、回転、ずらし）
	// Param	: シート
	//			: 四角
	//			: 行き先の点から、元の点を求める関数（X, Y → [X, Y]）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	remap(sheet, area, from) {
		const clip = ACE.draw.copy(sheet, area);
		for (let y = 0; y < area.h; y++) {
			for (let x = 0; x < area.w; x++) {
				const [fx, fy] = from(x, y);
				sheet.dots[(area.y + y) * sheet.info.w + area.x + x] = clip.dots[fy * area.w + fx];
			}
		}
	}
};
