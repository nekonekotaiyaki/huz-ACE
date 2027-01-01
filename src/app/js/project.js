//--------------------------------------------------------------------------------------------------
// File		: project.js
// Desc		: 編集しているもの全部。画面のことは知らない
//			: シート（キャラジェネ）は、面ごとに1枚。点は色の番号で持つ。16色の面は、8x8 のマスごとに、どのパレットを使うかも持つ
//--------------------------------------------------------------------------------------------------
'use strict';

// 面。colors が 16 なら、点の値は 0〜15 で、マスのパレット番号と合わせて色が決まる。それより多ければ、点の値がそのまま番号
ACE.SHEETS = [
	{ id: 'sprite', name: 'スプライト', chip: 'HuC6270', w: 256, h: 512, colors: 16, unit: 16 },
	{ id: 'bg', name: 'BG', chip: 'HuC6270', w: 256, h: 512, colors: 16, unit: 8 },
	{ id: 'king', name: 'KING', chip: 'HuC6272', w: 256, h: 512, colors: 256, unit: 8 },
	{ id: 'rainbow', name: 'RAINBOW', chip: 'HuC6271', w: 256, h: 240, colors: 128, unit: 8 }
];
ACE.CELL = 8;
ACE.BANK = 16;							// 1本のパレットの色の数
ACE.FORMAT = 'huz-ace';
ACE.FORMAT_VERSION = 1;

ACE.project = {
	//--------------------------------------------------------------------------------------------------
	// create
	// Desc		: 空のプロジェクトを作る
	// Param	: なし
	// Return	: プロジェクト
	//--------------------------------------------------------------------------------------------------
	create() {
		return { sheets: ACE.SHEETS.map((info) => ACE.project.createSheet(info)) };
	},
	//--------------------------------------------------------------------------------------------------
	// createSheet
	// Desc		: 空のシートを作る。パレットは、灰色の段階と、色の見本を入れておく
	// Param	: 面
	// Return	: シート
	//--------------------------------------------------------------------------------------------------
	createSheet(info) {
		const count = Math.max(info.colors, 256);
		const palette = new Uint16Array(count);
		for (let i = 0; i < count; i++) {
			const bank = i >> 4;
			const step = i & 15;
			const y = Math.round(step * 255 / 15);
			if (bank === 0) {
				palette[i] = ACE.color.make(y, 8, 8);
			}
			else {
				// 2本目からは、色相を少しずつ回す
				const angle = (bank - 1) * Math.PI * 2 / 15;
				const power = 5 * Math.sin(Math.PI * step / 15);
				palette[i] = ACE.color.make(y, Math.round(8 + Math.cos(angle) * power), Math.round(8 + Math.sin(angle) * power));
			}
			if (step === 0) {
				palette[i] = ACE.color.BLACK;
			}
		}
		return {
			info: info,
			dots: new Uint8Array(info.w * info.h),
			banks: new Uint8Array((info.w / ACE.CELL) * (info.h / ACE.CELL)),
			palette: palette,
			motions: [{ name: '動き1', frames: [] }]
		};
	},
	//--------------------------------------------------------------------------------------------------
	// bankAt
	// Desc		: その点のマスが使う、パレットの番号
	// Param	: シート
	//			: X
	//			: Y
	// Return	: 番号（16色でない面は 0）
	//--------------------------------------------------------------------------------------------------
	bankAt(sheet, x, y) {
		return (sheet.info.colors === 16) ? sheet.banks[(y >> 3) * (sheet.info.w >> 3) + (x >> 3)] : 0;
	},
	//--------------------------------------------------------------------------------------------------
	// colorAt
	// Desc		: その点の、パレットの中の番号（0〜255）
	// Param	: シート
	//			: X
	//			: Y
	// Return	: 番号
	//--------------------------------------------------------------------------------------------------
	colorAt(sheet, x, y) {
		return ACE.project.bankAt(sheet, x, y) * ACE.BANK + sheet.dots[y * sheet.info.w + x];
	},
	//--------------------------------------------------------------------------------------------------
	// setBank
	// Desc		: 四角の中のマスの、パレットの番号を決める。面の単位（スプライトなら 16x16）に広げる
	// Param	: シート
	//			: 四角 { x, y, w, h }
	//			: 番号
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setBank(sheet, area, bank) {
		const unit = sheet.info.unit;
		const x0 = Math.floor(area.x / unit) * unit;
		const y0 = Math.floor(area.y / unit) * unit;
		const x1 = Math.min(sheet.info.w, Math.ceil((area.x + area.w) / unit) * unit);
		const y1 = Math.min(sheet.info.h, Math.ceil((area.y + area.h) / unit) * unit);
		for (let y = y0; y < y1; y += ACE.CELL) {
			for (let x = x0; x < x1; x += ACE.CELL) {
				sheet.banks[(y >> 3) * (sheet.info.w >> 3) + (x >> 3)] = bank;
			}
		}
	},
	//--------------------------------------------------------------------------------------------------
	// isEmpty
	// Desc		: 四角の中が、全部透明か
	// Param	: シート
	//			: 四角
	// Return	: 透明なら true
	//--------------------------------------------------------------------------------------------------
	isEmpty(sheet, area) {
		for (let y = area.y; y < Math.min(sheet.info.h, area.y + area.h); y++) {
			for (let x = area.x; x < Math.min(sheet.info.w, area.x + area.w); x++) {
				if (sheet.dots[y * sheet.info.w + x] !== 0) {
					return false;
				}
			}
		}
		return true;
	},
	//--------------------------------------------------------------------------------------------------
	// pack
	// Desc		: 点の並びを、同じ値の続きをまとめて（PackBits）、文字にする
	// Param	: バイト列
	// Return	: 文字列（BASE64）
	//--------------------------------------------------------------------------------------------------
	pack(data) {
		const out = [];
		let i = 0;
		while (i < data.length) {
			let run = 1;
			while ((run < 128) && (i + run < data.length) && (data[i + run] === data[i])) {
				run++;
			}
			if (run >= 2) {
				out.push(257 - run, data[i]);
				i += run;
				continue;
			}
			let count = 1;
			while ((count < 128) && (i + count < data.length) &&
				((i + count + 1 >= data.length) || (data[i + count] !== data[i + count + 1]))) {
				count++;
			}
			out.push(count - 1);
			for (let k = 0; k < count; k++) {
				out.push(data[i + k]);
			}
			i += count;
		}
		let text = '';
		for (let k = 0; k < out.length; k += 4096) {
			text += String.fromCharCode.apply(null, out.slice(k, k + 4096));
		}
		return btoa(text);
	},
	//--------------------------------------------------------------------------------------------------
	// unpack
	// Desc		: pack を元に戻す
	// Param	: 文字列
	//			: 元のバイト数
	// Return	: バイト列
	//--------------------------------------------------------------------------------------------------
	unpack(text, size) {
		const raw = atob(text);
		const data = new Uint8Array(size);
		let pos = 0;
		let i = 0;
		while ((i < raw.length) && (pos < size)) {
			const head = raw.charCodeAt(i++);
			if (head < 128) {
				for (let k = 0; (k <= head) && (pos < size); k++) {
					data[pos++] = raw.charCodeAt(i++);
				}
			}
			else {
				const value = raw.charCodeAt(i++);
				for (let k = 0; (k < 257 - head) && (pos < size); k++) {
					data[pos++] = value;
				}
			}
		}
		return data;
	},
	//--------------------------------------------------------------------------------------------------
	// toText
	// Desc		: 保存する形（JSON）にする
	// Param	: プロジェクト
	// Return	: 文字列
	//--------------------------------------------------------------------------------------------------
	toText(project) {
		const sheets = {};
		for (const sheet of project.sheets) {
			sheets[sheet.info.id] = {
				w: sheet.info.w,
				h: sheet.info.h,
				dots: ACE.project.pack(sheet.dots),
				banks: ACE.project.pack(sheet.banks),
				palette: Array.from(sheet.palette),
				motions: sheet.motions
			};
		}
		return JSON.stringify({ format: ACE.FORMAT, version: ACE.FORMAT_VERSION, sheets: sheets }, null, '\t');
	},
	//--------------------------------------------------------------------------------------------------
	// fromText
	// Desc		: 保存した形から読む。合わないものは、Error を投げる
	// Param	: 文字列
	// Return	: プロジェクト
	//--------------------------------------------------------------------------------------------------
	fromText(text) {
		const data = JSON.parse(text);
		if (!data || (data.format !== ACE.FORMAT) || !data.sheets) {
			throw new Error('ACE のファイルではありません');
		}
		if (data.version > ACE.FORMAT_VERSION) {
			throw new Error('新しい版の ACE で作ったファイルです');
		}
		const project = ACE.project.create();
		const number = (value, low, high) => Math.max(low, Math.min(high, Math.trunc(Number(value)) || 0));
		for (const sheet of project.sheets) {
			const from = data.sheets[sheet.info.id];
			if (!from) {
				continue;
			}
			if ((from.w !== sheet.info.w) || (from.h !== sheet.info.h)) {
				throw new Error('シートの大きさが合いません');
			}
			const mask = sheet.info.colors - 1;
			sheet.dots = ACE.project.unpack(from.dots, sheet.dots.length).map((dot) => dot & mask);
			sheet.banks = ACE.project.unpack(from.banks, sheet.banks.length).map((bank) => bank & 15);
			for (let i = 0; i < sheet.palette.length; i++) {
				sheet.palette[i] = from.palette[i];
			}
			sheet.motions = (from.motions || []).map((motion) => ({
				name: String(motion.name),
				frames: motion.frames.map((frame) => {
					const w = number(frame.w, ACE.CELL, sheet.info.w);
					const h = number(frame.h, ACE.CELL, sheet.info.h);
					return {
						x: number(frame.x, 0, sheet.info.w - w), y: number(frame.y, 0, sheet.info.h - h), w: w, h: h,
						time: number(frame.time, 1, 999), dx: number(frame.dx, -256, 256), dy: number(frame.dy, -256, 256)
					};
				})
			}));
			if (sheet.motions.length === 0) {
				sheet.motions.push({ name: '動き1', frames: [] });
			}
		}
		return project;
	}
};
