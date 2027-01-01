//--------------------------------------------------------------------------------------------------
// File		: image.js
// Desc		: 普通の画像との、やりとり
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.image = {
	//--------------------------------------------------------------------------------------------------
	// quantize
	// Desc		: 画像を、決まった数の色にする。色が多ければ、広がりの大きいところから分けていく（メディアンカット）
	// Param	: RGBA の並び
	//			: 色の数（透明を除く）
	// Return	: 色の配列
	//--------------------------------------------------------------------------------------------------
	quantize(rgba, count) {
		const used = new Map();
		for (let i = 0; i < rgba.length; i += 4) {
			if (rgba[i + 3] >= 128) {
				const color = ACE.color.fromRgb(rgba[i], rgba[i + 1], rgba[i + 2]);
				used.set(color, (used.get(color) || 0) + 1);
			}
		}
		const parts = [(c) => c >> 8, (c) => ((c >> 4) & 15) * 16, (c) => (c & 15) * 16];
		const range = (box, part) => {
			const values = box.map(([color]) => part(color));
			return Math.max(...values) - Math.min(...values);
		};
		const boxes = [Array.from(used)];
		while (boxes.length < count) {
			let best = -1;
			let bestRange = 0;
			let bestPart = null;
			boxes.forEach((box, no) => {
				for (const part of parts) {
					const size = (box.length > 1) ? range(box, part) : 0;
					if (size > bestRange) {
						[best, bestRange, bestPart] = [no, size, part];
					}
				}
			});
			if (best < 0) {
				break;
			}
			const box = boxes[best].sort((a, b) => bestPart(a[0]) - bestPart(b[0]));
			const half = box.reduce((sum, [, n]) => sum + n, 0) / 2;
			let sum = 0;
			let at = 0;
			while ((at < box.length - 1) && (sum + box[at][1] <= half)) {
				sum += box[at++][1];
			}
			at = Math.max(1, at);
			boxes.splice(best, 1, box.slice(0, at), box.slice(at));
		}
		return boxes.filter((box) => box.length > 0).map((box) => {
			const total = box.reduce((sum, [, n]) => sum + n, 0);
			const mean = (get) => box.reduce((sum, [color, n]) => sum + get(color) * n, 0) / total;
			return ACE.color.make(Math.round(mean((c) => c >> 8)), Math.round(mean((c) => (c >> 4) & 15)), Math.round(mean((c) => c & 15)));
		}).sort((a, b) => a - b);
	},
	//--------------------------------------------------------------------------------------------------
	// toClip
	// Desc		: 画像を、シートに置ける形にする。一番近い色を選ぶ。透けているところは 0 番
	// Param	: RGBA の並び
	//			: 幅
	//			: 高さ
	//			: パレット（0番は使わない）
	//			: 面の色の数
	//			: パレットの番号
	// Return	: 置けるもの
	//--------------------------------------------------------------------------------------------------
	toClip(rgba, w, h, palette, colors, bank) {
		const cache = new Map();
		const rgb = palette.map((color) => ACE.color.toRgb(color));
		const dots = new Uint8Array(w * h);
		for (let i = 0; i < w * h; i++) {
			if (rgba[i * 4 + 3] < 128) {
				continue;
			}
			const key = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
			if (!cache.has(key)) {
				let best = 1;
				let bestError = Infinity;
				for (let k = 1; k < rgb.length; k++) {
					const dr = rgb[k][0] - rgba[i * 4];
					const dg = rgb[k][1] - rgba[i * 4 + 1];
					const db = rgb[k][2] - rgba[i * 4 + 2];
					const error = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
					if (error < bestError) {
						[best, bestError] = [k, error];
					}
				}
				cache.set(key, best);
			}
			dots[i] = cache.get(key);
		}
		const cells = Math.ceil(w / ACE.CELL) * Math.ceil(h / ACE.CELL);
		return { w: w, h: h, dots: dots, banks: new Array(cells).fill(bank), colors: colors };
	},
	//--------------------------------------------------------------------------------------------------
	// render
	// Desc		: シートの四角を、画像にする。0番は透明
	// Param	: シート
	//			: 色の並び（パレットの colors）
	//			: 四角
	//			: パレットの番号。-1 なら、描いたときのまま
	// Return	: ImageData
	//--------------------------------------------------------------------------------------------------
	render(sheet, colors, area, bank) {
		const image = new ImageData(area.w, area.h);
		const rgb = Array.from(colors, (color) => ACE.color.toRgb(color));
		const isForced = (bank >= 0) && ACE.project.isBanked(sheet.info);
		for (let y = 0; y < area.h; y++) {
			for (let x = 0; x < area.w; x++) {
				const dot = sheet.dots[(area.y + y) * sheet.info.w + area.x + x];
				if (dot !== 0) {
					const color = rgb[isForced ? (bank * sheet.info.colors + dot) : ACE.project.colorAt(sheet, area.x + x, area.y + y)];
					const at = (y * area.w + x) * 4;
					image.data[at] = color[0];
					image.data[at + 1] = color[1];
					image.data[at + 2] = color[2];
					image.data[at + 3] = 255;
				}
			}
		}
		return image;
	},
	//--------------------------------------------------------------------------------------------------
	// toCanvas
	// Desc		: シートの四角を、そのまま描けるキャンバスにする
	// Param	: render と同じ
	// Return	: キャンバス
	//--------------------------------------------------------------------------------------------------
	toCanvas(sheet, colors, area, bank = -1) {
		const canvas = document.createElement('canvas');
		canvas.width = area.w;
		canvas.height = area.h;
		canvas.getContext('2d').putImageData(ACE.image.render(sheet, colors, area, bank), 0, 0);
		return canvas;
	}
};
