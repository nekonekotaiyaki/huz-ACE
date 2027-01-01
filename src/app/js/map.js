//--------------------------------------------------------------------------------------------------
// File		: map.js
// Desc		: マップ。キャラジェネの 8x8 を並べた、BAT の形。HuC6270 の BG と、KING の外部ブロックで、1マスの形は同じ
//			:   1マス 16bit: 上の4ビットがパレットの番号、下の 12 ビットがキャラクターの番号
//			: 書くと、.tmap になる。数は、どれも下の桁が先
//			:   見出し 16 バイト: 種類 29、0、中身のバイト数（16bit）、横のマスの数（16bit）、縦（16bit）、0 が 8 バイト
//			:   マス: 左上から横へ。番号は、キャラジェネの先頭が 0。アプリは、置いた場所の番号を足して送る
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.map = {
	TYPE_TMAP: 29,

	//--------------------------------------------------------------------------------------------------
	// isUsable
	// Desc		: マップに使える面か
	// Param	: 面の情報
	// Return	: 使えるなら true
	//--------------------------------------------------------------------------------------------------
	isUsable(info) {
		return (info.id === 'bg') || (info.id === 'king');
	},
	//--------------------------------------------------------------------------------------------------
	// isSize
	// Desc		: 横や縦のマスの数に使えるか。2のべき乗で、128 まで
	// Param	: マスの数
	// Return	: 使えるなら true
	//--------------------------------------------------------------------------------------------------
	isSize(count) {
		return [1, 2, 4, 8, 16, 32, 64, 128].includes(count);
	},
	//--------------------------------------------------------------------------------------------------
	// tileNo
	// Desc		: シートの中の位置から、キャラクターの番号を求める
	// Param	: 面の情報
	//			: X
	//			: Y
	// Return	: 番号
	//--------------------------------------------------------------------------------------------------
	tileNo(info, x, y) {
		const block = (y >> 7) * Math.ceil(info.w / ACE.sup.BLOCK) + (x >> 7);
		return block * 256 + ((y & 127) >> 3) * 16 + ((x & 127) >> 3);
	},
	//--------------------------------------------------------------------------------------------------
	// tilePlace
	// Desc		: 番号から、シートの中の位置を求める
	// Param	: 面の情報
	//			: 番号
	// Return	: { x, y }。シートの外なら null
	//--------------------------------------------------------------------------------------------------
	tilePlace(info, no) {
		const blocksW = Math.ceil(info.w / ACE.sup.BLOCK);
		const block = no >> 8;
		const x = (block % blocksW) * ACE.sup.BLOCK + (no & 15) * 8;
		const y = Math.floor(block / blocksW) * ACE.sup.BLOCK + ((no >> 4) & 15) * 8;
		return ((x < info.w) && (y < info.h)) ? { x: x, y: y } : null;
	},
	//--------------------------------------------------------------------------------------------------
	// stamp
	// Desc		: シートの枠の中を、マップに置く形にする
	// Param	: シート
	//			: 枠
	//			: パレットの番号。-1 なら、描いたときのまま
	// Return	: { w, h, cells }
	//--------------------------------------------------------------------------------------------------
	stamp(sheet, area, bank) {
		const w = area.w >> 3;
		const h = area.h >> 3;
		const cells = Array.from({ length: w * h }, (none, i) => {
			const x = area.x + (i % w) * 8;
			const y = area.y + Math.floor(i / w) * 8;
			const own = ACE.project.isBanked(sheet.info) ? ((bank >= 0) ? bank : ACE.project.bankAt(sheet, x, y)) : 0;
			return (own << 12) | ACE.map.tileNo(sheet.info, x, y);
		});
		return { w: w, h: h, cells: cells };
	},
	//--------------------------------------------------------------------------------------------------
	// put
	// Desc		: 置く。はみ出す分は捨てる
	// Param	: マップ
	//			: マスの X
	//			: マスの Y
	//			: 置くもの
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	put(map, cx, cy, stamp) {
		stamp.cells.forEach((cell, i) => {
			const x = cx + i % stamp.w;
			const y = cy + Math.floor(i / stamp.w);
			if ((x >= 0) && (y >= 0) && (x < map.w) && (y < map.h)) {
				map.cells[y * map.w + x] = cell;
			}
		});
	},
	//--------------------------------------------------------------------------------------------------
	// resize
	// Desc		: 大きさを変える。左上をそろえて、はみ出す分は捨てる
	// Param	: マップ
	//			: 横のマスの数
	//			: 縦のマスの数
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	resize(map, w, h) {
		const old = { w: map.w, h: map.h, cells: map.cells };
		map.w = w;
		map.h = h;
		map.cells = new Uint16Array(w * h);
		for (let y = 0; y < Math.min(h, old.h); y++) {
			map.cells.set(old.cells.subarray(y * old.w, y * old.w + Math.min(w, old.w)), y * w);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// render
	// Desc		: マップの全体を、画像にする。0番の色は透明
	// Param	: マップ
	//			: シート
	//			: 色の並び
	// Return	: ImageData
	//--------------------------------------------------------------------------------------------------
	render(map, sheet, colors) {
		const info = sheet.info;
		const image = new ImageData(map.w * 8, map.h * 8);
		const out = new Uint32Array(image.data.buffer);		// 並びは、下の桁から R G B A
		const rgba = Uint32Array.from(colors, (color) => {
			const [red, green, blue] = ACE.color.toRgb(color);
			return ((255 << 24) | (blue << 16) | (green << 8) | red) >>> 0;
		});
		const isBanked = ACE.project.isBanked(info);
		map.cells.forEach((cell, i) => {
			const place = ACE.map.tilePlace(info, cell & 0xfff);
			if (place === null) {
				return;
			}
			const base = isBanked ? ((cell >> 12) * info.colors) : 0;
			const left = (i % map.w) * 8;
			const top = Math.floor(i / map.w) * 8;
			for (let y = 0; y < 8; y++) {
				for (let x = 0; x < 8; x++) {
					const dot = sheet.dots[(place.y + y) * info.w + place.x + x];
					if (dot !== 0) {
						out[(top + y) * map.w * 8 + left + x] = rgba[base + dot];
					}
				}
			}
		});
		return image;
	},
	//--------------------------------------------------------------------------------------------------
	// toBytes
	// Desc		: マスの並びを、バイト列にする。下の桁が先
	// Param	: マスの並び
	// Return	: バイト列
	//--------------------------------------------------------------------------------------------------
	toBytes(cells) {
		const data = new Uint8Array(cells.length * 2);
		cells.forEach((cell, i) => {
			data[i * 2] = cell & 0xff;
			data[i * 2 + 1] = cell >> 8;
		});
		return data;
	},
	//--------------------------------------------------------------------------------------------------
	// fromBytes
	// Desc		: toBytes を元に戻す
	// Param	: バイト列
	// Return	: マスの並び
	//--------------------------------------------------------------------------------------------------
	fromBytes(data) {
		return Uint16Array.from({ length: data.length >> 1 }, (none, i) => data[i * 2] | (data[i * 2 + 1] << 8));
	},
	//--------------------------------------------------------------------------------------------------
	// encode
	// Desc		: マップを、ファイルの中身にする
	// Param	: マップ
	// Return	: バイト列
	//--------------------------------------------------------------------------------------------------
	encode(map) {
		const data = new Uint8Array(ACE.sup.HEAD + map.cells.length * 2);
		const view = new DataView(data.buffer);
		view.setUint8(0, ACE.map.TYPE_TMAP);
		view.setUint16(2, map.cells.length * 2, true);
		view.setUint16(4, map.w, true);
		view.setUint16(6, map.h, true);
		data.set(ACE.map.toBytes(map.cells), ACE.sup.HEAD);
		return data;
	},
	//--------------------------------------------------------------------------------------------------
	// decode
	// Desc		: ファイルの中身から、マップを作る。合わないものは、Error を投げる
	// Param	: バイト列
	//			: 名前
	//			: 使うキャラジェネの名前
	// Return	: マップ
	//--------------------------------------------------------------------------------------------------
	decode(data, name, chargen) {
		const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
		if ((data.length < ACE.sup.HEAD) || (view.getUint8(0) !== ACE.map.TYPE_TMAP)) {
			throw new Error('.tmap の形ではありません');
		}
		const w = view.getUint16(4, true);
		const h = view.getUint16(6, true);
		if (!ACE.map.isSize(w) || !ACE.map.isSize(h)) {
			throw new Error('扱えない大きさです（' + w + '×' + h + '）');
		}
		if (data.length < ACE.sup.HEAD + w * h * 2) {
			throw new Error('ファイルが途中で切れています');
		}
		const map = ACE.project.createMap(name, chargen, w, h);
		map.cells = ACE.map.fromBytes(data.subarray(ACE.sup.HEAD, ACE.sup.HEAD + w * h * 2));
		return map;
	}
};
