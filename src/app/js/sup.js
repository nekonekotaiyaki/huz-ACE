//--------------------------------------------------------------------------------------------------
// File		: sup.js
// Desc		: HuC6270 の形のファイル。huz-c62tool の imageconv と同じもの
//			: .ssg はスプライト（16x16）、.scg は BG（8x8）、.clut は色の並び
//			:
//			: 絵は、128x128 の面に分けて、左上、右上、左下、右下の順に並ぶ。16色なら、1面が 8KB
//			: 面の中は、BG は左上から横へ。スプライトは、2つずつ（32ドット）の列を、上から下へ
//			: （32 ドット幅や、縦に長いスプライトが、続いた番号になる）
//			: 256色は、下位4ビットの分を全部、そのあとに、上位4ビットの分を全部。2つの HuC6270 に分けて送る
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.sup = {
	TYPE_SSG: 0,
	TYPE_SCG: 1,
	TYPE_CLUT: 31,
	HEAD: 16,								// 先頭の見出しのバイト数
	BLOCK: 128,								// 面の幅と高さ
	BLOCK_BYTES: 0x2000,					// 1面の大きさ。16色分

	//--------------------------------------------------------------------------------------------------
	// patternNo
	// Desc		: 絵の中の位置から、VRAM に送ったときの番号を求める。1枚目の先頭が 0
	// Param	: 面の情報
	//			: X
	//			: Y
	// Return	: 番号
	//--------------------------------------------------------------------------------------------------
	patternNo(info, x, y) {
		const block = (y >> 7) * (info.w >> 7) + (x >> 7);
		const col = (x & 127) >> ((info.unit === 16) ? 4 : 3);
		const row = (y & 127) >> ((info.unit === 16) ? 4 : 3);
		return (info.unit === 16) ? (block * 64 + (col >> 1) * 16 + row * 2 + (col & 1)) : (block * 256 + row * 16 + col);
	},
	//--------------------------------------------------------------------------------------------------
	// address
	// Desc		: 番号から、先頭から数えた VRAM の番地（ワード）を求める
	// Param	: 面の情報
	//			: 番号
	// Return	: 番地
	//--------------------------------------------------------------------------------------------------
	address(info, no) {
		return no * ((info.unit === 16) ? 64 : 16);
	},
	//--------------------------------------------------------------------------------------------------
	// eachPattern
	// Desc		: 絵の全部のキャラクターを、ファイルに並ぶ順に渡す
	// Param	: 幅の面の数
	//			: 高さの面の数
	//			: キャラクターの大きさ（8 か 16）
	//			: 1つごとに呼ぶ関数（左上の X, Y）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	eachPattern(blocksW, blocksH, unit, visit) {
		for (let block = 0; block < blocksW * blocksH; block++) {
			const left = (block % blocksW) * ACE.sup.BLOCK;
			const top = Math.floor(block / blocksW) * ACE.sup.BLOCK;
			for (let i = 0; i < (ACE.sup.BLOCK / unit) ** 2; i++) {
				if (unit === 16) {
					visit(left + ((i >> 4) * 2 + (i & 1)) * 16, top + ((i >> 1) & 7) * 16);
				}
				else {
					visit(left + (i & 15) * 8, top + (i >> 4) * 8);
				}
			}
		}
	},
	//--------------------------------------------------------------------------------------------------
	// bitOf
	// Desc		: 点の1ビットが入る場所。BG は、2ビット分が1ワードに入る。スプライトは、1ビット分が1ワード
	// Param	: キャラクターの大きさ
	//			: 点の X
	//			: 点の Y
	//			: ビット（0〜3）
	// Return	: [バイトの位置, ビットの位置]
	//--------------------------------------------------------------------------------------------------
	bitOf(unit, x, y, bit) {
		if (unit === 16) {
			return [bit * 32 + y * 2 + ((x < 8) ? 1 : 0), 7 - (x & 7)];		// ワードは、下の桁が先
		}
		return [(bit >> 1) * 16 + y * 2 + (bit & 1), 7 - x];
	},
	//--------------------------------------------------------------------------------------------------
	// encode
	// Desc		: キャラジェネを、ファイルの中身にする。後ろの使っていない面は、省く（番号は変わらない）
	// Param	: キャラジェネ
	// Return	: バイト列
	//--------------------------------------------------------------------------------------------------
	encode(sheet) {
		const sup = ACE.sup;
		const info = sheet.info;
		const isFree = (x, y) => ACE.project.isEmpty(sheet, { x: x, y: y, w: sup.BLOCK, h: sup.BLOCK });
		const blocksH = (isFree(0, sup.BLOCK) && isFree(sup.BLOCK, sup.BLOCK)) ? 1 : 2;
		const blocksW = ((blocksH === 1) && isFree(sup.BLOCK, 0)) ? 1 : 2;
		const planes = (info.colors === 256) ? 2 : 1;
		const size = blocksW * blocksH * planes * sup.BLOCK_BYTES;
		const data = new Uint8Array(sup.HEAD + size);
		const head = new DataView(data.buffer);
		head.setUint8(0, (info.unit === 16) ? sup.TYPE_SSG : sup.TYPE_SCG);
		head.setUint8(1, planes * 4);
		head.setUint16(4, blocksW * sup.BLOCK, true);
		head.setUint16(6, blocksH * sup.BLOCK, true);
		head.setUint32(8, size, true);
		head.setUint8(12, blocksW);
		head.setUint8(13, blocksH);

		let at = sup.HEAD;
		for (let plane = 0; plane < planes; plane++) {
			sup.eachPattern(blocksW, blocksH, info.unit, (left, top) => {
				for (let i = 0; i < info.unit * info.unit; i++) {
					const x = i % info.unit;
					const y = Math.floor(i / info.unit);
					const dot = sheet.dots[(top + y) * info.w + left + x] >> (plane * 4);
					for (let bit = 0; bit < 4; bit++) {
						if (((dot >> bit) & 1) !== 0) {
							const [byte, shift] = sup.bitOf(info.unit, x, y, bit);
							data[at + byte] |= 1 << shift;
						}
					}
				}
				at += info.unit * info.unit / 2;
			});
		}
		return data;
	},
	//--------------------------------------------------------------------------------------------------
	// decode
	// Desc		: ファイルの中身から、キャラジェネを作る。合わないものは、Error を投げる
	// Param	: バイト列
	//			: 名前
	//			: 一緒に使うパレットの名前
	//			: 16色のとき、マスに付けるパレットの番号
	// Return	: キャラジェネ
	//--------------------------------------------------------------------------------------------------
	decode(data, name, palette, bank) {
		const sup = ACE.sup;
		if (data.length < sup.HEAD) {
			throw new Error('ファイルが短すぎます');
		}
		const head = new DataView(data.buffer, data.byteOffset, data.byteLength);
		const type = head.getUint8(0);
		const planes = head.getUint8(1) / 4;
		const blocksW = head.getUint8(12);
		const blocksH = head.getUint8(13);
		if (((type !== sup.TYPE_SSG) && (type !== sup.TYPE_SCG)) || ![1, 2].includes(planes) || ![1, 2].includes(blocksW) || ![1, 2].includes(blocksH)) {
			throw new Error('.ssg か .scg の形ではありません');
		}
		if (data.length < sup.HEAD + blocksW * blocksH * planes * sup.BLOCK_BYTES) {
			throw new Error('ファイルが途中で切れています');
		}
		const sheet = ACE.project.createChargen(name, (type === sup.TYPE_SSG) ? 'sprite' : 'bg', palette, 16 ** planes);
		const info = sheet.info;
		let at = sup.HEAD;
		for (let plane = 0; plane < planes; plane++) {
			sup.eachPattern(blocksW, blocksH, info.unit, (left, top) => {
				for (let i = 0; i < info.unit * info.unit; i++) {
					const x = i % info.unit;
					const y = Math.floor(i / info.unit);
					for (let bit = 0; bit < 4; bit++) {
						const [byte, shift] = sup.bitOf(info.unit, x, y, bit);
						sheet.dots[(top + y) * info.w + left + x] |= ((data[at + byte] >> shift) & 1) << (bit + plane * 4);
					}
				}
				at += info.unit * info.unit / 2;
			});
		}
		sheet.banks.fill((planes === 1) ? bank : 0);
		return sheet;
	},
	//--------------------------------------------------------------------------------------------------
	// encodeClut
	// Desc		: 色の並びを、.clut の中身にする
	// Param	: 色の配列（16 か 256）
	// Return	: バイト列
	//--------------------------------------------------------------------------------------------------
	encodeClut(colors) {
		const data = new Uint8Array(ACE.sup.HEAD + colors.length * 2);
		const view = new DataView(data.buffer);
		view.setUint8(0, ACE.sup.TYPE_CLUT);
		view.setUint8(1, Math.round(Math.log2(colors.length)));
		view.setUint16(2, colors.length * 2, true);
		view.setUint16(4, colors.length, true);
		view.setUint16(6, 1, true);
		colors.forEach((color, i) => view.setUint16(ACE.sup.HEAD + i * 2, color, true));
		return data;
	},
	//--------------------------------------------------------------------------------------------------
	// decodeClut
	// Desc		: .clut の中身から、色の並びを取り出す。合わないものは、Error を投げる
	// Param	: バイト列
	// Return	: 色の配列
	//--------------------------------------------------------------------------------------------------
	decodeClut(data) {
		const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
		if ((data.length < ACE.sup.HEAD) || (view.getUint8(0) !== ACE.sup.TYPE_CLUT)) {
			throw new Error('.clut の形ではありません');
		}
		const count = Math.min(view.getUint16(2, true), data.length - ACE.sup.HEAD) >> 1;
		return Array.from({ length: count }, (none, i) => view.getUint16(ACE.sup.HEAD + i * 2, true));
	}
};
