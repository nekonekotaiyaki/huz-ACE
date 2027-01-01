//--------------------------------------------------------------------------------------------------
// File		: scene.js
// Desc		: シーン。どのパレットの何番から何色を、実機の 512 色の、どこへ送るか
//			: 書くと、.clpk（CLUT のまとまり）になる。数は、どれも下の桁が先
//			:   見出し 16 バイト: 種類 30、0、中身のバイト数（16bit）、本数（16bit）、1（16bit）、0 が 8 バイト
//			:   目次 1本 4 バイト: 送り先の番号（16bit、0〜511）、色数（16bit）
//			:   色: YUV844 の 16bit を、目次の順に、続けて
//			: 送り先が重なってもよい。同じ場所の色を差し替える（昼と夜、キャラの入れ替え）ためのもの
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.scene = {
	TYPE_CLPK: 30,
	ENTRY: 4,								// 目次の1本のバイト数
	SLOTS: 512,								// 実機のパレットの色の数

	//--------------------------------------------------------------------------------------------------
	// encode
	// Desc		: シーンを、ファイルの中身にする。書けないものは、Error を投げる
	// Param	: シーン
	//			: パレットの配列
	// Return	: バイト列
	//--------------------------------------------------------------------------------------------------
	encode(scene, palettes) {
		const entries = scene.entries;
		if (entries.length === 0) {
			throw new Error('「' + scene.name + '」に、まだ何も入っていません。「色の送り先」で足してください');
		}
		const lists = entries.map((entry) => {
			const palette = ACE.project.find(palettes, entry.palette);
			if (!palette) {
				throw new Error('パレット「' + entry.palette + '」がありません');
			}
			return palette.colors.slice(entry.from, entry.from + entry.count);
		});
		const size = lists.reduce((sum, list) => sum + ACE.scene.ENTRY + list.length * 2, 0);
		if (size > 0xffff) {
			throw new Error('本数が多すぎます');
		}
		const data = new Uint8Array(ACE.sup.HEAD + size);
		const view = new DataView(data.buffer);
		view.setUint8(0, ACE.scene.TYPE_CLPK);
		view.setUint16(2, size, true);
		view.setUint16(4, entries.length, true);
		view.setUint16(6, 1, true);
		let at = ACE.sup.HEAD;
		for (const entry of entries) {
			view.setUint16(at, entry.to, true);
			view.setUint16(at + 2, entry.count, true);
			at += ACE.scene.ENTRY;
		}
		for (const list of lists) {
			for (const color of list) {
				view.setUint16(at, color, true);
				at += 2;
			}
		}
		return data;
	},
	//--------------------------------------------------------------------------------------------------
	// decode
	// Desc		: ファイルの中身を、1本ずつに分ける。合わないものは、Error を投げる
	// Param	: バイト列
	// Return	: [{ to, colors }] の配列
	//--------------------------------------------------------------------------------------------------
	decode(data) {
		const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
		if ((data.length < ACE.sup.HEAD) || (view.getUint8(0) !== ACE.scene.TYPE_CLPK)) {
			throw new Error('.clpk の形ではありません');
		}
		const count = view.getUint16(4, true);
		let at = ACE.sup.HEAD + count * ACE.scene.ENTRY;
		if (data.length < at) {
			throw new Error('ファイルが途中で切れています');
		}
		const sets = [];
		for (let i = 0; i < count; i++) {
			const to = view.getUint16(ACE.sup.HEAD + i * ACE.scene.ENTRY, true);
			const size = view.getUint16(ACE.sup.HEAD + i * ACE.scene.ENTRY + 2, true);
			if ((size === 0) || (to + size > ACE.scene.SLOTS)) {
				throw new Error((i + 1) + ' 本目の送り先が、512 色に収まりません');
			}
			if (data.length < at + size * 2) {
				throw new Error('ファイルが途中で切れています');
			}
			const start = at;
			sets.push({ to: to, colors: Array.from({ length: size }, (none, k) => view.getUint16(start + k * 2, true)) });
			at += size * 2;
		}
		return sets;
	},
	//--------------------------------------------------------------------------------------------------
	// build
	// Desc		: 1本ずつの色から、シーンと、そのパレットを作る。1本は、送り先と同じ並びの場所に置く。重なるものは、別のパレットにする
	// Param	: 名前
	//			: [{ to, colors }] の配列
	//			: 今あるパレット（名前が重ならないようにする）
	// Return	: { scene, palettes }
	//--------------------------------------------------------------------------------------------------
	build(name, sets, existing) {
		const scene = { name: name, entries: [] };
		const made = [];						// { palette, page, used }
		const put = (to, colors) => {
			const isInside = ((to & 255) + colors.length <= ACE.COLOR_MAX);
			const from = isInside ? (to & 255) : 0;
			const page = isInside ? (to >> 8) : -1;
			let place = made.find((item) => (item.page === page) && item.used.slice(from, from + colors.length).every((used) => !used));
			if (!place) {
				const palette = ACE.project.createPalette(ACE.project.uniqueName(existing.concat(made.map((item) => item.palette)), name));
				palette.colors.fill(ACE.color.BLACK);
				place = { palette: palette, page: page, used: new Array(ACE.COLOR_MAX).fill(false) };
				made.push(place);
			}
			place.palette.colors.set(colors, from);
			place.used.fill(true, from, from + colors.length);
			scene.entries.push({ palette: place.palette.name, from: from, count: colors.length, to: to });
		};
		for (const set of sets) {
			for (let i = 0; i < set.colors.length; i += ACE.COLOR_MAX) {
				put(set.to + i, set.colors.slice(i, i + ACE.COLOR_MAX));
			}
		}
		return { scene: scene, palettes: made.map((item) => item.palette) };
	},
	//--------------------------------------------------------------------------------------------------
	// layout
	// Desc		: 512 色の、それぞれに、どの本が入るか。重なったところは、先の本が入っていて、後の本は差し替え用
	// Param	: シーン
	// Return	: { first, count } の配列。first は本の番号（空きは -1）、count は重なりの数
	//--------------------------------------------------------------------------------------------------
	layout(scene) {
		const slots = Array.from({ length: ACE.scene.SLOTS }, () => ({ first: -1, count: 0 }));
		scene.entries.forEach((entry, no) => {
			for (let i = entry.to; i < entry.to + entry.count; i++) {
				slots[i].first = (slots[i].count === 0) ? no : slots[i].first;
				slots[i].count++;
			}
		});
		return slots;
	},
	//--------------------------------------------------------------------------------------------------
	// findSpace
	// Desc		: 空いている場所を探す。16 の倍数から始まるところ
	// Param	: シーン
	//			: 色数
	// Return	: 番号。なければ 0
	//--------------------------------------------------------------------------------------------------
	findSpace(scene, count) {
		const slots = ACE.scene.layout(scene);
		for (let to = 0; to + count <= ACE.scene.SLOTS; to += ACE.BANK) {
			if (slots.slice(to, to + count).every((slot) => slot.count === 0)) {
				return to;
			}
		}
		return 0;
	}
};
