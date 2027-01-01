//--------------------------------------------------------------------------------------------------
// File		: king.js
// Desc		: HuC6272（KING）の形のファイル。huz-c62tool の imageconv と同じもの
//			: .kpic は内部ドット。左上から横へ、1ドットずつ並ぶ
//			: .kcg は外部ブロック。128x128 の面に分けて、その中を、8x8 のキャラクターごとに並べる
//			: どちらも、2、4、8 ビットのどれか。左のドットが、ワードの上の桁に入る
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.king = {
	TYPE_KCG: 2,
	TYPE_KPIC: 3,

	//--------------------------------------------------------------------------------------------------
	// bitsOf
	// Desc		: 色数から、1ドットのビット数を求める
	// Param	: 色数
	// Return	: ビット数
	//--------------------------------------------------------------------------------------------------
	bitsOf(colors) {
		return Math.round(Math.log2(colors));
	},
	//--------------------------------------------------------------------------------------------------
	// eachDot
	// Desc		: .kcg のドットを、ファイルに並ぶ順に渡す。呼ぶ側は、ビット数を掛ければ、場所が分かる
	// Param	: 幅の面の数
	//			: 高さの面の数
	//			: 1ドットごとに呼ぶ関数（X, Y）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	eachDot(blocksW, blocksH, visit) {
		ACE.sup.eachPattern(blocksW, blocksH, ACE.CELL, (left, top) => {
			for (let i = 0; i < ACE.CELL * ACE.CELL; i++) {
				visit(left + (i & 7), top + (i >> 3));
			}
		});
	},
	//--------------------------------------------------------------------------------------------------
	// place
	// Desc		: 何番目かのドットが入る場所
	// Param	: 何番目か
	//			: ビット数
	// Return	: [バイトの位置, ビットの位置]
	//--------------------------------------------------------------------------------------------------
	place(index, bits) {
		const at = index * bits;
		return [(at >> 3) ^ 1, 8 - bits - (at & 7)];				// ワードは、下の桁が先
	},
	//--------------------------------------------------------------------------------------------------
	// encode
	// Desc		: キャラジェネを、ファイルの中身にする
	// Param	: キャラジェネ
	//			: .kcg なら true、.kpic なら false
	// Return	: バイト列
	//--------------------------------------------------------------------------------------------------
	encode(sheet, isTiled) {
		const info = sheet.info;
		const bits = ACE.king.bitsOf(info.colors);
		const blocksW = isTiled ? Math.ceil(info.w / ACE.sup.BLOCK) : 0;
		const blocksH = isTiled ? Math.ceil(info.h / ACE.sup.BLOCK) : 0;
		const count = isTiled ? (blocksW * blocksH * ACE.sup.BLOCK * ACE.sup.BLOCK) : (info.w * info.h);
		const size = count * bits / 8;
		const data = new Uint8Array(ACE.sup.HEAD + size);
		const head = new DataView(data.buffer);
		head.setUint8(0, isTiled ? ACE.king.TYPE_KCG : ACE.king.TYPE_KPIC);
		head.setUint8(1, bits);
		head.setUint16(4, info.w, true);
		head.setUint16(6, info.h, true);
		head.setUint32(8, size, true);
		head.setUint8(12, blocksW);
		head.setUint8(13, blocksH);

		let index = 0;
		const put = (x, y) => {
			const [byte, shift] = ACE.king.place(index++, bits);
			if ((x < info.w) && (y < info.h)) {
				data[ACE.sup.HEAD + byte] |= sheet.dots[y * info.w + x] << shift;
			}
		};
		if (isTiled) {
			ACE.king.eachDot(blocksW, blocksH, put);
		}
		else {
			for (let i = 0; i < count; i++) {
				put(i % info.w, Math.floor(i / info.w));
			}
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
		if (data.length < ACE.sup.HEAD) {
			throw new Error('ファイルが短すぎます');
		}
		const head = new DataView(data.buffer, data.byteOffset, data.byteLength);
		const isTiled = (head.getUint8(0) === ACE.king.TYPE_KCG);
		const bits = head.getUint8(1);
		const w = head.getUint16(4, true);
		const h = head.getUint16(6, true);
		const blocksW = head.getUint8(12);
		const blocksH = head.getUint8(13);
		if (!isTiled && (head.getUint8(0) !== ACE.king.TYPE_KPIC)) {
			throw new Error('.kpic か .kcg の形ではありません');
		}
		if ((bits === 16) || (bits === 24)) {
			throw new Error('パレットを使わない形（64K 色か 16M 色）なので、色を番号で直せません。imageconv の --bpp を 8 か 4 か 2 にしてください');
		}
		if (![2, 4, 8].includes(bits) || !ACE.project.isSheetSize(w, 8) || !ACE.project.isSheetSize(h, 1)) {
			throw new Error('扱えない大きさか色数です（' + w + '×' + h + '、' + bits + ' ビット）。幅は 8 の倍数で、256 までです');
		}
		if (isTiled && ((blocksW !== Math.ceil(w / ACE.sup.BLOCK)) || (blocksH !== Math.ceil(h / ACE.sup.BLOCK)))) {
			throw new Error('面の数が、絵の大きさと合いません');
		}
		const count = isTiled ? (blocksW * blocksH * ACE.sup.BLOCK * ACE.sup.BLOCK) : (w * h);
		if (data.length < ACE.sup.HEAD + count * bits / 8) {
			throw new Error('ファイルが途中で切れています');
		}
		// 高さが半端なら、下に透明を足して、8 の倍数にする
		const sheet = ACE.project.createChargen(name, 'king', palette, 1 << bits, w, Math.ceil(h / ACE.CELL) * ACE.CELL);
		let index = 0;
		const get = (x, y) => {
			const [byte, shift] = ACE.king.place(index++, bits);
			if ((x < w) && (y < h)) {
				sheet.dots[y * w + x] = (data[ACE.sup.HEAD + byte] >> shift) & ((1 << bits) - 1);
			}
		};
		if (isTiled) {
			ACE.king.eachDot(blocksW, blocksH, get);
		}
		else {
			for (let i = 0; i < count; i++) {
				get(i % w, Math.floor(i / w));
			}
		}
		sheet.banks.fill(ACE.project.isBanked(sheet.info) ? bank : 0);
		return sheet;
	}
};
