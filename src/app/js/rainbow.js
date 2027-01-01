//--------------------------------------------------------------------------------------------------
// File		: rainbow.js
// Desc		: HuC6271（RAINBOW）の、パレットを使う絵のファイル（.rpic）。huz-c62tool の imageconv c6271 rle と同じもの
//			: 色の番号と、続く数で並べる（ランレングス）。16 ラインで1ブロック。幅は 256 だけ
//			: 色数が多いほど、続く数に使えるビットが減って、ファイルは大きくなる
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.rainbow = {
	TYPE_RPIC: 4,
	W: 256,
	LINES: 16,								// 1ブロックのライン数
	TAIL: 8,								// ブロックの終わりの 0。KING の先読みの分が入っている

	//--------------------------------------------------------------------------------------------------
	// encodeLine
	// Desc		: 1ラインを、並びにする
	// Param	: 点の並び（1ライン分）
	//			: 1ドットのビット数
	//			: 足す先の配列
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	encodeLine(line, bits, out) {
		const shift = 8 - bits;
		const limit = (1 << shift) - 1;
		for (let x = 0; x < line.length;) {
			let count = 1;
			while ((x + count < line.length) && (line[x + count] === line[x])) {
				count++;
			}
			const pack = (line[x] << shift) | (count & limit);
			if ((count > limit) || (pack === 0xff)) {
				// 続く数を、次のバイトに「数 - 1」で書く。0xff は目印と紛れるので、後ろに 0 を置く
				out.push(line[x] << shift, count - 1);
				if (count === 256) {
					out.push(0);
				}
			}
			else {
				out.push(pack);
			}
			x += count;
		}
	},
	//--------------------------------------------------------------------------------------------------
	// encode
	// Desc		: キャラジェネを、ファイルの中身にする
	// Param	: キャラジェネ
	// Return	: バイト列
	//--------------------------------------------------------------------------------------------------
	encode(sheet) {
		const rainbow = ACE.rainbow;
		const info = sheet.info;
		const bits = Math.round(Math.log2(info.colors));
		const out = [];
		for (let top = 0; top < info.h; top += rainbow.LINES) {
			const body = [];
			for (let y = top; y < top + rainbow.LINES; y++) {
				rainbow.encodeLine(sheet.dots.subarray(y * info.w, (y + 1) * info.w), bits, body);
			}
			while (body.length % 2 !== 0) {
				body.push(0);
			}
			for (let i = 0; i < rainbow.TAIL; i++) {
				body.push(0);
			}
			out.push(0xff, 0xf0 | (bits - 4), body.length >> 8, body.length & 0xff);
			for (const byte of body) {
				out.push(byte);
			}
		}
		const data = new Uint8Array(ACE.sup.HEAD + out.length);
		const head = new DataView(data.buffer);
		head.setUint8(0, rainbow.TYPE_RPIC);
		head.setUint8(1, bits);
		head.setUint16(2, out.length & 0xffff, true);
		head.setUint16(4, info.w, true);
		head.setUint16(6, info.h, true);
		head.setUint8(8, info.h / rainbow.LINES);
		data.set(out, ACE.sup.HEAD);
		return data;
	},
	//--------------------------------------------------------------------------------------------------
	// decode
	// Desc		: ファイルの中身から、キャラジェネを作る。合わないものは、Error を投げる
	// Param	: バイト列
	//			: 名前
	//			: 一緒に使うパレットの名前
	// Return	: キャラジェネ
	//--------------------------------------------------------------------------------------------------
	decode(data, name, palette) {
		const rainbow = ACE.rainbow;
		if ((data.length < ACE.sup.HEAD) || (data[0] !== rainbow.TYPE_RPIC)) {
			throw new Error('.rpic の形ではありません');
		}
		const head = new DataView(data.buffer, data.byteOffset, data.byteLength);
		const bits = head.getUint8(1);
		const w = head.getUint16(4, true);
		const h = head.getUint16(6, true);
		if (bits === 24) {
			throw new Error('DCT の絵で、パレットを使わないので、色を番号で直せません。imageconv c6271 rle で作ってください');
		}
		if ((bits < 4) || (bits > 7) || (w !== rainbow.W) || !ACE.project.isSheetSize(h, rainbow.LINES)) {
			throw new Error('扱えない大きさか色数です（' + w + '×' + h + '、' + bits + ' ビット）');
		}
		const sheet = ACE.project.createChargen(name, 'rainbow', palette, 1 << bits, w, h);
		const shift = 8 - bits;
		let at = ACE.sup.HEAD;
		for (let top = 0; top < h; top += rainbow.LINES) {
			if ((data[at] !== 0xff) || (data[at + 1] !== (0xf0 | (bits - 4)))) {
				throw new Error((top / rainbow.LINES) + ' 番目のブロックが壊れています');
			}
			const end = at + 4 + ((data[at + 2] << 8) | data[at + 3]);
			if (end > data.length) {
				throw new Error('ファイルが途中で切れています');
			}
			at += 4;
			let to = top * w;
			const last = to + rainbow.LINES * w;
			while ((to < last) && (at < end)) {
				const dot = data[at] >> shift;
				let count = data[at++] & ((1 << shift) - 1);
				if (count === 0) {
					count = data[at++] + 1;
					at += (count === 256) ? 1 : 0;
				}
				sheet.dots.fill(dot, to, Math.min(last, to + count));
				to += count;
			}
			at = end;
		}
		return sheet;
	}
};
