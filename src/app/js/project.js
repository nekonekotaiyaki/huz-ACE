//--------------------------------------------------------------------------------------------------
// File		: project.js
// Desc		: 編集しているもの全部。画面のことは知らない
//			: 5種類のデータは、別々に持つ。1つずつのファイルにも、まとめて1つのファイルにもできる
//			: - キャラジェネ（.ssg .scg .kpic .kcg .rpic）: 点の並び。面ごとに、何枚でも。16色の面は、マスごとに、どのパレットを使うかも持つ
//			: - パレット（.pal）: 256色。16色の面では、16色ずつ16本に分けて、スプライトと BG で分け合う
//			: - アニメーション（.frm と .anm）: フォームと、動き。絵は持たず、キャラジェネを名前で指す
//			:   フォームは、キャラジェネの一部を、部品として重ねた、1つのポーズ。動きは、フォームの番号を並べたもの
//			: - シーン（.clpk）: どのパレットを、実機の 512 色のどこへ送るか。色は持たず、名前で指す
//			: - マップ（.tmap）: キャラジェネの 8x8 を並べたもの。HuC6270 と KING の BAT の形
//--------------------------------------------------------------------------------------------------
'use strict';

// 面。SUP は HuC6270 のこと。SP がスプライト。colors は初めの色数で、choices の中から選び直せる（HuC6270 の BG は、2つ合わせると256色になる）
// w と h は、新しく作るときの大きさ。KING と RAINBOW は、読んだファイルに合わせて変わる
// 色数が 16 と 4 なら、マスのパレット番号（0〜15）と合わせて色が決まる。番号は、パレット番号 × 色数 + 点の値
// RAINBOW と、ほかの色数では、点の値がそのまま番号
ACE.PLANES = [
	{ id: 'sprite', name: 'SUP SP', chip: 'HuC6270', w: 256, h: 256, colors: 16, choices: [16, 256], unit: 16 },
	{ id: 'bg', name: 'SUP BG', chip: 'HuC6270', w: 256, h: 256, colors: 16, choices: [16, 256], unit: 8 },
	{ id: 'king', name: 'KING', chip: 'HuC6272', w: 256, h: 256, colors: 256, choices: [4, 16, 256], unit: 8 },
	{ id: 'rainbow', name: 'RAINBOW', chip: 'HuC6271', w: 256, h: 240, colors: 128, choices: [16, 32, 64, 128], unit: 8 }
];
ACE.CELL = 8;
ACE.BANK = 16;							// 1本のパレットの色の数
ACE.COLOR_MAX = 256;
ACE.FORMAT = 'huz-ace';					// まとめたファイル。1つずつなら、後ろに -cg、-pal、-anm が付く
ACE.FORMAT_VERSION = 5;

ACE.project = {
	//--------------------------------------------------------------------------------------------------
	// create
	// Desc		: 空のプロジェクトを作る
	// Param	: なし
	// Return	: { chargens, palettes, anims, scenes, maps }
	//--------------------------------------------------------------------------------------------------
	create() {
		return {
			chargens: [
				ACE.project.createChargen('SP1', 'sprite', 'パレット1'),
				ACE.project.createChargen('BG1', 'bg', 'パレット1'),
				ACE.project.createChargen('KING1', 'king', 'KINGの色'),
				ACE.project.createChargen('RAINBOW1', 'rainbow', 'RAINBOWの色')
			],
			palettes: ['パレット1', 'KINGの色', 'RAINBOWの色'].map(ACE.project.createPalette),
			anims: [ACE.project.createAnim('アニメ1', 'パレット1')],
			scenes: [ACE.project.createScene('シーン1')],
			maps: [ACE.project.createMap('マップ1', 'BG1')]
		};
	},
	//--------------------------------------------------------------------------------------------------
	// createChargen
	// Desc		: 空のキャラジェネを作る
	// Param	: 名前
	//			: 面の id
	//			: 一緒に使うパレットの名前
	//			: 色数（省くと、面の初めの色数）
	//			: 幅（省くと、面の初めの大きさ）
	//			: 高さ
	// Return	: キャラジェネ。info は、面の写しで、色数だけが違うことがある
	//--------------------------------------------------------------------------------------------------
	createChargen(name, plane, palette, colors, w, h) {
		const base = ACE.PLANES.find((p) => p.id === plane);
		const info = Object.assign({}, base, {
			colors: base.choices.includes(colors) ? colors : base.colors, w: w || base.w, h: h || base.h
		});
		return {
			name: name,
			info: info,
			palette: palette,
			dots: new Uint8Array(info.w * info.h),
			banks: new Uint8Array((info.w / ACE.CELL) * (info.h / ACE.CELL))
		};
	},
	//--------------------------------------------------------------------------------------------------
	// isBanked
	// Desc		: マスごとに、16本のパレットから選ぶ面か。16色と、KING の4色。RAINBOW は、16色でも、1枚に1本
	// Param	: 面の情報
	// Return	: そうなら true
	//--------------------------------------------------------------------------------------------------
	isBanked(info) {
		return (info.colors <= 16) && (info.id !== 'rainbow');
	},
	//--------------------------------------------------------------------------------------------------
	// isSheetSize
	// Desc		: シートの幅や高さに使える大きさか
	// Param	: 大きさ
	//			: この倍数であること
	// Return	: 使えるなら true
	//--------------------------------------------------------------------------------------------------
	isSheetSize(size, unit) {
		return Number.isInteger(size) && (size > 0) && (size <= 512) && (size % unit === 0);
	},
	//--------------------------------------------------------------------------------------------------
	// setColors
	// Desc		: 色数を変える。増やすときは、見た目が変わらない。減らすと、入らない番号の色が変わる
	//			: 16色のパレットを選ぶ面では、マスごとに、一番多く使っているパレットに寄せる
	// Param	: キャラジェネ
	//			: 色数
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setColors(sheet, colors) {
		const info = sheet.info;
		if ((info.colors === colors) || !info.choices.includes(colors)) {
			return;
		}
		const next = Object.assign({}, info, { colors: colors });
		const isBanked = ACE.project.isBanked(next);
		for (let cy = 0; cy < info.h; cy += ACE.CELL) {
			for (let cx = 0; cx < info.w; cx += ACE.CELL) {
				const counts = new Array(16).fill(0);
				const bank = ACE.project.bankAt(sheet, cx, cy);
				for (let i = 0; i < ACE.CELL * ACE.CELL; i++) {
					const at = (cy + (i >> 3)) * info.w + cx + (i & 7);
					const dot = sheet.dots[at];
					const no = bank * info.colors + dot;
					counts[Math.floor(no / colors) & 15] += (dot !== 0) ? 1 : 0;
					sheet.dots[at] = (dot === 0) ? 0 : (no & (colors - 1));
				}
				sheet.banks[(cy >> 3) * (info.w >> 3) + (cx >> 3)] = isBanked ? counts.indexOf(Math.max(...counts)) : 0;
			}
		}
		sheet.info = next;
	},
	//--------------------------------------------------------------------------------------------------
	// createPalette
	// Desc		: パレットを作る。灰色の段階と、色の見本を入れておく
	// Param	: 名前
	// Return	: パレット。uses は、1本ごとの使い道（''、'sprite'、'bg'）
	//--------------------------------------------------------------------------------------------------
	createPalette(name) {
		const colors = new Uint16Array(ACE.COLOR_MAX);
		for (let i = 0; i < ACE.COLOR_MAX; i++) {
			const bank = i >> 4;
			const step = i & 15;
			const y = Math.round(step * 255 / 15);
			if (step === 0) {
				colors[i] = ACE.color.BLACK;
			}
			else if (bank === 0) {
				colors[i] = ACE.color.make(y, 8, 8);
			}
			else {
				// 2本目からは、色相を少しずつ回す
				const angle = (bank - 1) * Math.PI * 2 / 15;
				const power = 5 * Math.sin(Math.PI * step / 15);
				colors[i] = ACE.color.make(y, Math.round(8 + Math.cos(angle) * power), Math.round(8 + Math.sin(angle) * power));
			}
		}
		return { name: name, colors: colors, uses: new Array(16).fill('') };
	},
	//--------------------------------------------------------------------------------------------------
	// createAnim
	// Desc		: 空のアニメーションを作る
	// Param	: 名前
	//			: 使うパレットの名前
	// Return	: アニメーション
	//--------------------------------------------------------------------------------------------------
	createAnim(name, palette) {
		return { name: name, palette: palette, forms: [{ name: 'フォーム1', parts: [] }], motions: [ACE.project.createMotion('動き1')] };
	},
	//--------------------------------------------------------------------------------------------------
	// createScene
	// Desc		: 空のシーンを作る
	// Param	: 名前
	// Return	: シーン。entries は、{ palette, from, count, to } の配列
	//--------------------------------------------------------------------------------------------------
	createScene(name) {
		return { name: name, entries: [] };
	},
	//--------------------------------------------------------------------------------------------------
	// createMap
	// Desc		: 空のマップを作る
	// Param	: 名前
	//			: 使うキャラジェネの名前
	//			: 横のマスの数（省くと 64）
	//			: 縦のマスの数（省くと 32）
	// Return	: マップ。cells は、BAT の形（パレットの番号 × 0x1000 + キャラクターの番号）。番号は、キャラジェネの先頭が 0
	//--------------------------------------------------------------------------------------------------
	createMap(name, chargen, w = 64, h = 32) {
		return { name: name, chargen: chargen, w: w, h: h, cells: new Uint16Array(w * h) };
	},
	//--------------------------------------------------------------------------------------------------
	// fixEntry
	// Desc		: シーンの1本の数を、パレットの 256 色と、送り先の 512 色に収める
	// Param	: 1本
	// Return	: 直したもの（同じもの）
	//--------------------------------------------------------------------------------------------------
	fixEntry(entry) {
		const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
		entry.from = clamp(entry.from, 0, ACE.COLOR_MAX - 1);
		entry.count = clamp(entry.count, 1, ACE.COLOR_MAX - entry.from);
		entry.to = clamp(entry.to, 0, ACE.scene.SLOTS - entry.count);
		return entry;
	},
	//--------------------------------------------------------------------------------------------------
	// createMotion
	// Desc		: 動きを作る。最初のフォームのコマが1つ、入っている。loop は、繰り返す回数。0 なら、ずっと
	// Param	: 名前
	// Return	: 動き
	//--------------------------------------------------------------------------------------------------
	createMotion(name) {
		return { name: name, loop: 0, frames: [{ time: 8, form: 0, dx: 0, dy: 0 }] };
	},
	//--------------------------------------------------------------------------------------------------
	// find
	// Desc		: 名前で探す
	// Param	: 配列
	//			: 名前
	// Return	: 見つかったもの。なければ undefined
	//--------------------------------------------------------------------------------------------------
	find(list, name) {
		return list.find((item) => item.name === name);
	},
	//--------------------------------------------------------------------------------------------------
	// uniqueName
	// Desc		: ほかと重ならない名前にする
	// Param	: 配列
	//			: 付けたい名前
	//			: 比べないもの（名前を変える本人）
	// Return	: 名前
	//--------------------------------------------------------------------------------------------------
	uniqueName(list, name, self) {
		const base = name.trim() || '名前なし';
		let result = base;
		for (let no = 2; list.some((item) => (item !== self) && (item.name === result)); no++) {
			result = base + '-' + no;
		}
		return result;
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
		return ACE.project.isBanked(sheet.info) ? sheet.banks[(y >> 3) * (sheet.info.w >> 3) + (x >> 3)] : 0;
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
		return ACE.project.bankAt(sheet, x, y) * sheet.info.colors + sheet.dots[y * sheet.info.w + x];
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
	// toData
	// Desc		: 1つのデータを、ファイルに書ける形にする
	// Param	: 種類（'cg'、'pal'、'anm'、'clpk'、'tmap'）
	//			: データ
	// Return	: 書ける形
	//--------------------------------------------------------------------------------------------------
	toData(kind, item) {
		if (kind === 'cg') {
			return {
				name: item.name, plane: item.info.id, colors: item.info.colors, palette: item.palette, w: item.info.w, h: item.info.h,
				dots: ACE.project.pack(item.dots), banks: ACE.project.pack(item.banks)
			};
		}
		if (kind === 'pal') {
			return { name: item.name, colors: Array.from(item.colors), uses: item.uses };
		}
		if (kind === 'clpk') {
			return { name: item.name, entries: item.entries };
		}
		if (kind === 'tmap') {
			return { name: item.name, chargen: item.chargen, w: item.w, h: item.h, cells: ACE.project.pack(ACE.map.toBytes(item.cells)) };
		}
		return { name: item.name, palette: item.palette, forms: item.forms, motions: item.motions };
	},
	//--------------------------------------------------------------------------------------------------
	// fromData
	// Desc		: ファイルの形から戻す。合わないものは、Error を投げる
	// Param	: 種類
	//			: 書ける形
	// Return	: データ
	//--------------------------------------------------------------------------------------------------
	fromData(kind, data) {
		const number = (value, low, high) => Math.max(low, Math.min(high, Math.trunc(Number(value)) || 0));
		const name = String(data.name || '名前なし');
		if (kind === 'cg') {
			const info = ACE.PLANES.find((p) => p.id === data.plane);
			const isFree = info && (info.chip !== 'HuC6270') && ACE.project.isSheetSize(data.w, ACE.CELL) && ACE.project.isSheetSize(data.h, ACE.CELL);
			if (!info || (!isFree && ((data.w !== info.w) || (data.h !== info.h)))) {
				throw new Error('キャラジェネの面か大きさが合いません');
			}
			const chargen = ACE.project.createChargen(name, info.id, String(data.palette || ''), data.colors, data.w, data.h);
			chargen.dots = ACE.project.unpack(data.dots, chargen.dots.length).map((dot) => dot & (chargen.info.colors - 1));
			chargen.banks = ACE.project.unpack(data.banks, chargen.banks.length).map((bank) => bank & 15);
			return chargen;
		}
		if (kind === 'pal') {
			const palette = ACE.project.createPalette(name);
			palette.colors.forEach((color, i) => {
				palette.colors[i] = number(data.colors[i], 0, 0xffff);
			});
			palette.uses = palette.uses.map((use, i) => ['sprite', 'bg'].includes((data.uses || [])[i]) ? data.uses[i] : '');
			return palette;
		}
		if (kind === 'clpk') {
			const scene = ACE.project.createScene(name);
			scene.entries = (data.entries || []).map((entry) => ACE.project.fixEntry({
				palette: String(entry.palette), from: number(entry.from, 0, 255), count: number(entry.count, 1, 256), to: number(entry.to, 0, 511)
			}));
			return scene;
		}
		if (kind === 'tmap') {
			if (!ACE.map.isSize(data.w) || !ACE.map.isSize(data.h)) {
				throw new Error('マップの大きさが合いません');
			}
			const map = ACE.project.createMap(name, String(data.chargen || ''), data.w, data.h);
			map.cells = ACE.map.fromBytes(ACE.project.unpack(data.cells, data.w * data.h * 2));
			return map;
		}
		const source = Array.isArray(data.forms) ? data : ACE.project.makeForms(data);
		const anim = ACE.project.createAnim(name, String(data.palette || ''));
		const forms = source.forms.map((form) => ({
			name: String(form.name),
			parts: form.parts.map((part) => {
				const w = number(part.w, ACE.CELL, 256);
				const h = number(part.h, ACE.CELL, 512);
				return {
					chargen: String(part.chargen), x: number(part.x, 0, 256 - w), y: number(part.y, 0, 512 - h), w: w, h: h,
					dx: number(part.dx, -512, 512), dy: number(part.dy, -512, 512),
					flipX: !!part.flipX, flipY: !!part.flipY, bank: number(part.bank, -1, 15)
				};
			})
		}));
		if (forms.length > 0) {
			anim.forms = forms;
		}
		const motions = (source.motions || []).map((motion) => ({
			name: String(motion.name),
			loop: number(motion.loop, 0, 999),
			frames: motion.frames.map((frame) => ({
				time: number(frame.time, 1, 999), form: number(frame.form, 0, anim.forms.length - 1),
				dx: number(frame.dx, -512, 512), dy: number(frame.dy, -512, 512)
			}))
		})).filter((motion) => motion.frames.length > 0);
		if (motions.length > 0) {
			anim.motions = motions;
		}
		return anim;
	},
	//--------------------------------------------------------------------------------------------------
	// makeForms
	// Desc		: フォームのなかった頃の、コマが部品を直接持つ形を、フォームと動きに分ける。同じポーズは、1つにまとめる
	//			: 場所だけが違うポーズも同じものとして、違いは、コマのずらす量にする
	// Param	: 読んだもの（変えない）
	// Return	: { forms, motions }
	//--------------------------------------------------------------------------------------------------
	makeForms(data) {
		const forms = [];
		const known = new Map();				// ポーズの中身 → フォームの番号
		const motions = (data.motions || []).map((motion) => ({
			name: motion.name, loop: 0,
			frames: motion.frames.map((frame, i) => {
				const [x, y] = (frame.parts.length > 0) ? [frame.parts[0].dx, frame.parts[0].dy] : [0, 0];
				const key = JSON.stringify(frame.parts.map((part) => [
					part.chargen, part.x, part.y, part.w, part.h, part.dx - x, part.dy - y, !!part.flipX, !!part.flipY, part.bank
				]));
				if (!known.has(key)) {
					known.set(key, forms.length);
					forms.push({ name: ACE.project.uniqueName(forms, motion.name + '-' + (i + 1)), parts: frame.parts });
				}
				const no = known.get(key);
				const base = (frame.parts.length > 0) ? forms[no].parts[0] : { dx: 0, dy: 0 };
				return { time: frame.time, form: no, dx: x - base.dx, dy: y - base.dy };
			})
		}));
		return { forms: forms, motions: motions };
	},
	//--------------------------------------------------------------------------------------------------
	// eachFrame
	// Desc		: アニメーションの、全部のコマを渡す
	// Param	: アニメーション
	//			: 1つごとに呼ぶ関数（コマ）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	eachFrame(anim, visit) {
		for (const motion of anim.motions) {
			motion.frames.forEach(visit);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// deleteForm
	// Desc		: フォームを消す。使っているコマも消して、番号を詰める。空になったら、空のものを1つ入れる
	// Param	: アニメーション
	//			: フォームの番号
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	deleteForm(anim, no) {
		anim.forms.splice(no, 1);
		if (anim.forms.length === 0) {
			anim.forms.push({ name: 'フォーム1', parts: [] });
		}
		for (const motion of anim.motions) {
			motion.frames = motion.frames.filter((frame) => frame.form !== no);
			if (motion.frames.length === 0) {
				motion.frames = ACE.project.createMotion('').frames;
			}
		}
		ACE.project.eachFrame(anim, (frame) => {
			frame.form -= (frame.form > no) ? 1 : 0;
		});
	},
	//--------------------------------------------------------------------------------------------------
	// itemToText
	// Desc		: 1つのデータを、1つのファイルの中身にする
	// Param	: 種類
	//			: データ
	// Return	: 文字列
	//--------------------------------------------------------------------------------------------------
	itemToText(kind, item) {
		return JSON.stringify(Object.assign({ format: ACE.FORMAT + '-' + kind, version: ACE.FORMAT_VERSION }, ACE.project.toData(kind, item)), null, '\t');
	},
	//--------------------------------------------------------------------------------------------------
	// itemFromText
	// Desc		: itemToText を元に戻す
	// Param	: 種類
	//			: 文字列
	// Return	: データ
	//--------------------------------------------------------------------------------------------------
	itemFromText(kind, text) {
		const data = JSON.parse(text);
		if (!data || (data.format !== ACE.FORMAT + '-' + kind)) {
			throw new Error('種類の違うファイルです');
		}
		ACE.project.checkVersion(data);
		return ACE.project.fromData(kind, data);
	},
	//--------------------------------------------------------------------------------------------------
	// checkVersion
	// Desc		: 新しすぎるファイルなら、Error を投げる
	// Param	: 読んだもの
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	checkVersion(data) {
		if (data.version > ACE.FORMAT_VERSION) {
			throw new Error('新しい版の ACE で作ったファイルです');
		}
	},
	//--------------------------------------------------------------------------------------------------
	// toText
	// Desc		: 全部をまとめて、1つのファイルの中身にする
	// Param	: プロジェクト
	// Return	: 文字列
	//--------------------------------------------------------------------------------------------------
	toText(project) {
		return JSON.stringify({
			format: ACE.FORMAT,
			version: ACE.FORMAT_VERSION,
			chargens: project.chargens.map((item) => ACE.project.toData('cg', item)),
			palettes: project.palettes.map((item) => ACE.project.toData('pal', item)),
			anims: project.anims.map((item) => ACE.project.toData('anm', item)),
			scenes: project.scenes.map((item) => ACE.project.toData('clpk', item)),
			maps: project.maps.map((item) => ACE.project.toData('tmap', item))
		}, null, '\t');
	},
	//--------------------------------------------------------------------------------------------------
	// fromText
	// Desc		: toText を元に戻す。合わないものは、Error を投げる
	// Param	: 文字列
	// Return	: プロジェクト
	//--------------------------------------------------------------------------------------------------
	fromText(text) {
		const data = JSON.parse(text);
		if (!data || (data.format !== ACE.FORMAT)) {
			throw new Error('ACE のファイルではありません');
		}
		ACE.project.checkVersion(data);
		if (data.version === 1) {
			ACE.project.fromVersion1(data);
		}
		if (data.version < 4) {
			ACE.project.splitTall(data);
		}
		const project = {
			chargens: data.chargens.map((item) => ACE.project.fromData('cg', item)),
			palettes: data.palettes.map((item) => ACE.project.fromData('pal', item)),
			anims: data.anims.map((item) => ACE.project.fromData('anm', item)),
			scenes: (data.scenes || []).map((item) => ACE.project.fromData('clpk', item)),
			maps: (data.maps || []).map((item) => ACE.project.fromData('tmap', item))
		};
		if (project.maps.length === 0) {
			const chargen = project.chargens.find((item) => ACE.map.isUsable(item.info)) || project.chargens[0];
			project.maps.push(ACE.project.createMap('マップ1', chargen.name));		// マップのなかった頃のファイル
		}
		if (project.scenes.length === 0) {
			project.scenes.push(ACE.project.createScene('シーン1'));		// シーンのなかった頃のファイル
		}
		if ((project.chargens.length === 0) || (project.palettes.length === 0) || (project.anims.length === 0)) {
			throw new Error('中身が足りません');
		}
		return project;
	},
	//--------------------------------------------------------------------------------------------------
	// fromVersion1
	// Desc		: 最初の試作のファイルを、2番目の版の形に直す。面ごとに、絵とパレットと動きが1つずつ入っている
	// Param	: 読んだもの。直したものに変わる
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	fromVersion1(data) {
		data.chargens = [];
		data.palettes = [];
		data.anims = [];
		for (const info of ACE.PLANES) {
			const sheet = data.sheets[info.id];
			if (!sheet) {
				continue;
			}
			const name = info.name + '1';
			const palette = info.name + 'の色';
			data.chargens.push({ name: name, plane: info.id, palette: palette, w: sheet.w, h: sheet.h, dots: sheet.dots, banks: sheet.banks });
			data.palettes.push({ name: palette, colors: sheet.palette });
			const motions = sheet.motions.filter((motion) => motion.frames.length > 0).map((motion) => ({
				name: motion.name,
				frames: motion.frames.map((f) => ({
					time: f.time,
					parts: [{ chargen: name, x: f.x, y: f.y, w: f.w, h: f.h, dx: f.dx, dy: f.dy, bank: -1 }]
				}))
			}));
			if (motions.length > 0) {
				data.anims.push({ name: info.name + 'の動き', palette: palette, motions: motions });
			}
		}
		if (data.anims.length === 0) {
			data.anims.push({ name: 'アニメ1', palette: data.palettes[0].name });
		}
	},
	//--------------------------------------------------------------------------------------------------
	// splitTall
	// Desc		: 3番目の版までの、高さ 512 の絵を、256 ずつの2枚に分ける。部品も、分けた先を指すように直す
	// Param	: 読んだもの。直したものに変わる
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	splitTall(data) {
		const HALF = 256;
		const tails = new Map();				// 元の名前 → 下の半分の名前
		const result = [];
		for (const item of data.chargens) {
			const info = ACE.PLANES.find((p) => p.id === item.plane);
			if (!info || (info.h !== HALF) || (item.h !== HALF * 2)) {
				result.push(item);
				continue;
			}
			const dots = ACE.project.unpack(item.dots, info.w * HALF * 2);
			const banks = ACE.project.unpack(item.banks, (info.w >> 3) * (HALF >> 3) * 2);
			const half = (name, no) => Object.assign({}, item, {
				name: name, h: HALF,
				dots: ACE.project.pack(dots.slice(dots.length / 2 * no, dots.length / 2 * (no + 1))),
				banks: ACE.project.pack(banks.slice(banks.length / 2 * no, banks.length / 2 * (no + 1)))
			});
			result.push(half(item.name, 0));
			if (dots.subarray(dots.length / 2).some((dot) => dot !== 0)) {
				const name = ACE.project.uniqueName(data.chargens.concat(result), item.name + '-下');
				tails.set(item.name, name);
				result.push(half(name, 1));
			}
		}
		data.chargens = result;

		const splitPart = (part) => {
			if (!tails.has(part.chargen) || (part.y + part.h <= HALF)) {
				return [part];
			}
			if (part.y >= HALF) {
				return [Object.assign({}, part, { chargen: tails.get(part.chargen), y: part.y - HALF })];
			}
			// 境目をまたぐ部品は、2つに分ける。上下反転していれば、置く順も逆になる
			const h = HALF - part.y;
			const rest = part.h - h;
			return [
				Object.assign({}, part, { h: h, dy: part.dy + (part.flipY ? rest : 0) }),
				Object.assign({}, part, { chargen: tails.get(part.chargen), y: 0, h: rest, dy: part.dy + (part.flipY ? 0 : h) })
			];
		};
		for (const anim of data.anims) {
			for (const motion of anim.motions || []) {
				for (const frame of motion.frames) {
					frame.parts = frame.parts.flatMap(splitPart);
				}
			}
		}
	}
};
