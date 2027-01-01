//--------------------------------------------------------------------------------------------------
// File		: sprite.js
// Desc		: フォームと動きを、実機用のファイルにする。数は、どれも下の桁が先。見出しは、どちらも 16 バイト
//			: .frm: 種類 28、0、中身のバイト数（16bit）、フォームの数（16bit）、使うキャラジェネの数（16bit）、0 が 8 バイト
//			:   目次 1つ 4 バイト: 最初のスプライト（全体で何枚目か）、枚数
//			:   スプライト 1枚 8 バイト: Y と X のずれ（符号付き）、番号、属性。HuC6270 のスプライトの表と、同じ並び
//			:     番号: 下の 12 ビットは、表に書く形（16x16 の番号 × 2。キャラジェネの先頭が 0）。上の4ビットは、何番のキャラジェネか
//			:     属性: 表に書く形。大きさ、反転、パレット。手前のスプライトが先
//			: .anm: 種類 27、0、中身のバイト数、動きの数、フォームの数、0 が 8 バイト
//			:   目次 1つ 8 バイト: 最初のコマ（全体で何コマ目か）、コマ数、繰り返す回数（0 なら、ずっと）、0
//			:   コマ 8 バイト: フォームの番号、長さ（1/60 秒）、X と Y のずらす量（符号付き）
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.sprite = {
	TYPE_ANM: 27,
	TYPE_FRM: 28,
	CELL: 16,
	ENTRY_MAX: 64,							// 1つの HuC6270 で出せる枚数
	LINE_MAX: 256,							// 1ラインに出せる幅（ドット）
	FLIP_Y: 0x8000,							// 属性のビット
	FLIP_X: 0x0800,
	WIDE: 0x0100,
	TALL: { 16: 0x0000, 32: 0x1000, 64: 0x3000 },

	//--------------------------------------------------------------------------------------------------
	// findFit
	// Desc		: 絵のあるマスを全部おおえる、一番小さい1枚を探す。チップの決まりで、幅 32 は 32 の、高さ 32 と 64 は、それぞれの倍数の場所からしか出せない
	// Param	: 絵のあるマスの配列（{ x, y, bank }。シートの中のドット）
	//			: 入れてよいマスか調べる関数（X, Y）
	// Return	: { x, y, w, h }。1枚で出せなければ null
	//--------------------------------------------------------------------------------------------------
	findFit(cells, canUse) {
		const size = ACE.sprite.CELL;
		if (cells.some((cell) => cell.bank !== cells[0].bank)) {
			return null;						// 1枚に、パレットは1本
		}
		const left = Math.min(...cells.map((cell) => cell.x));
		const top = Math.min(...cells.map((cell) => cell.y));
		const right = Math.max(...cells.map((cell) => cell.x)) + size;
		const bottom = Math.max(...cells.map((cell) => cell.y)) + size;
		for (const w of [16, 32]) {
			for (const h of [16, 32, 64]) {
				const x = left - left % w;
				const y = top - top % h;
				let isGood = (x + w >= right) && (y + h >= bottom);
				for (let cy = y; isGood && (cy < y + h); cy += size) {
					for (let cx = x; cx < x + w; cx += size) {
						isGood = isGood && canUse(cx, cy);
					}
				}
				if (isGood) {
					return { x: x, y: y, w: w, h: h };
				}
			}
		}
		return null;
	},
	//--------------------------------------------------------------------------------------------------
	// split
	// Desc		: 部品を、HuC6270 が1枚で出せる大きさに分ける。透明なところは、出さない
	// Param	: シート
	//			: 部品
	// Return	: { x, y, w, h, bank } の配列。場所は、シートの中
	//--------------------------------------------------------------------------------------------------
	split(sheet, part) {
		const size = ACE.sprite.CELL;
		const isInside = (x, y) => (x >= part.x) && (y >= part.y) && (x < part.x + part.w) && (y < part.y + part.h);
		const isClear = (x, y) => ACE.project.isEmpty(sheet, { x: x, y: y, w: size, h: size });
		const canUse = (x, y) => isInside(x, y) || isClear(x, y);		// 部品の外でも、透明なら、入っても見えない
		const result = [];
		const cover = (x, y, w, h) => {
			const cells = [];
			for (let cy = y; cy < y + h; cy += size) {
				for (let cx = x; cx < x + w; cx += size) {
					if (isInside(cx, cy) && !isClear(cx, cy)) {
						cells.push({ x: cx, y: cy, bank: (part.bank >= 0) ? part.bank : ACE.project.bankAt(sheet, cx, cy) });
					}
				}
			}
			if (cells.length === 0) {
				return;
			}
			const fit = ACE.sprite.findFit(cells, canUse);
			if (fit !== null) {
				result.push(Object.assign(fit, { bank: ACE.project.isBanked(sheet.info) ? cells[0].bank : 0 }));
			}
			else if (h > size) {
				cover(x, y, w, h / 2);
				cover(x, y + h / 2, w, h / 2);
			}
			else {
				cover(x, y, w / 2, h);
				cover(x + w / 2, y, w / 2, h);
			}
		};
		for (let y = part.y - part.y % 64; y < part.y + part.h; y += 64) {
			for (let x = part.x - part.x % 32; x < part.x + part.w; x += 32) {
				cover(x, y, 32, 64);
			}
		}
		return result;
	},
	//--------------------------------------------------------------------------------------------------
	// ofForm
	// Desc		: フォームを、スプライトの並びにする。手前が先（HuC6270 は、表の先のものが手前）
	// Param	: フォーム
	// Return	: { chargen, sheet, dx, dy, w, h, no, attribute } の配列
	//--------------------------------------------------------------------------------------------------
	ofForm(form) {
		const result = [];
		for (const part of form.parts.slice().reverse()) {
			const sheet = ACE.project.find(ACE.app.project.chargens, part.chargen);
			if (!sheet || (sheet.info.id !== 'sprite')) {
				continue;
			}
			for (const piece of ACE.sprite.split(sheet, part)) {
				const x = piece.x - part.x;
				const y = piece.y - part.y;
				result.push({
					chargen: part.chargen, sheet: sheet, w: piece.w, h: piece.h,
					dx: part.dx + (part.flipX ? (part.w - x - piece.w) : x), dy: part.dy + (part.flipY ? (part.h - y - piece.h) : y),
					no: ACE.sup.patternNo(sheet.info, piece.x, piece.y),
					attribute: piece.bank | ((piece.w === 32) ? ACE.sprite.WIDE : 0) | ACE.sprite.TALL[piece.h] |
						(part.flipX ? ACE.sprite.FLIP_X : 0) | (part.flipY ? ACE.sprite.FLIP_Y : 0)
				});
			}
		}
		return result;
	},
	//--------------------------------------------------------------------------------------------------
	// cost
	// Desc		: 出すのに、どのくらいかかるか
	// Param	: スプライトの並び
	// Return	: { count, line }。枚数と、一番混んだラインの幅（ドット）
	//--------------------------------------------------------------------------------------------------
	cost(sprites) {
		let line = 0;
		for (const top of new Set(sprites.map((sprite) => sprite.dy))) {
			const width = sprites.filter((sprite) => (sprite.dy <= top) && (top < sprite.dy + sprite.h)).reduce((sum, sprite) => sum + sprite.w, 0);
			line = Math.max(line, width);
		}
		return { count: sprites.length, line: line };
	},
	//--------------------------------------------------------------------------------------------------
	// chargensOf
	// Desc		: フォームで使っているキャラジェネ。.frm の中の番号の順
	// Param	: アニメーション
	// Return	: 名前の配列
	//--------------------------------------------------------------------------------------------------
	chargensOf(anim) {
		const used = new Set(anim.forms.flatMap((form) => form.parts.map((part) => part.chargen)));
		return ACE.app.project.chargens.map((item) => item.name).filter((name) => used.has(name));
	},
	//--------------------------------------------------------------------------------------------------
	// makeFile
	// Desc		: 見出しと、16bit の並びから、ファイルの中身を作る
	// Param	: 種類
	//			: 数1
	//			: 数2
	//			: 16bit の並び
	// Return	: バイト列
	//--------------------------------------------------------------------------------------------------
	makeFile(type, count, other, words) {
		const size = words.length * 2;
		if (size > 0xffff) {
			throw new Error('大きすぎて、1つのファイルに入りません');
		}
		const data = new Uint8Array(ACE.sup.HEAD + size);
		const view = new DataView(data.buffer);
		view.setUint8(0, type);
		view.setUint16(2, size, true);
		view.setUint16(4, count, true);
		view.setUint16(6, other, true);
		words.forEach((word, i) => view.setUint16(ACE.sup.HEAD + i * 2, word & 0xffff, true));
		return data;
	},
	//--------------------------------------------------------------------------------------------------
	// encodeForms
	// Desc		: フォームの全部を、.frm の中身にする。書けないものは、Error を投げる
	// Param	: アニメーション
	// Return	: バイト列
	//--------------------------------------------------------------------------------------------------
	encodeForms(anim) {
		const chargens = ACE.sprite.chargensOf(anim);
		const entries = [];
		const body = [];
		for (const form of anim.forms) {
			for (const part of form.parts) {
				const sheet = ACE.project.find(ACE.app.project.chargens, part.chargen);
				if (!sheet || (sheet.info.id !== 'sprite')) {
					throw new Error('「' + form.name + '」の部品の「' + part.chargen + '」が、SUP SP にありません');
				}
			}
			const sprites = ACE.sprite.ofForm(form);
			if (sprites.length > ACE.sprite.ENTRY_MAX) {
				throw new Error('「' + form.name + '」は ' + sprites.length + ' 枚あります。一度に出せるのは ' + ACE.sprite.ENTRY_MAX + ' 枚までです');
			}
			entries.push(body.length / 4, sprites.length);
			for (const sprite of sprites) {
				body.push(sprite.dy, sprite.dx, (chargens.indexOf(sprite.chargen) << 12) | (sprite.no * 2), sprite.attribute);
			}
		}
		if (chargens.length > 16) {
			throw new Error('キャラジェネは、16 枚までです');
		}
		return ACE.sprite.makeFile(ACE.sprite.TYPE_FRM, anim.forms.length, chargens.length, entries.concat(body));
	},
	//--------------------------------------------------------------------------------------------------
	// encodeMotions
	// Desc		: 動きの全部を、.anm の中身にする
	// Param	: アニメーション
	// Return	: バイト列
	//--------------------------------------------------------------------------------------------------
	encodeMotions(anim) {
		const entries = [];
		const body = [];
		for (const motion of anim.motions) {
			entries.push(body.length / 4, motion.frames.length, motion.loop, 0);
			for (const frame of motion.frames) {
				body.push(frame.form, frame.time, frame.dx, frame.dy);
			}
		}
		return ACE.sprite.makeFile(ACE.sprite.TYPE_ANM, anim.motions.length, anim.forms.length, entries.concat(body));
	}
};
