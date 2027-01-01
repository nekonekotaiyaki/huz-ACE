//--------------------------------------------------------------------------------------------------
// File		: app.js
// Desc		: 編集の状態と、操作。画面の部品（view_*.js）は、ここを呼んで、ここから描き直しを頼まれる
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.UNDO_MAX = 200;
ACE.STORE_KEY = 'huz-ace';				// 閉じても続きから始められるように、ブラウザの中に控えておく場所
ACE.$ = (id) => document.getElementById(id);

// 5種類のデータの、扱いの違い
ACE.KINDS = {
	cg: { list: 'chargens', no: 'chargenNo', title: 'キャラジェネ', extensions: ['ssg', 'scg', 'kpic', 'kcg', 'rpic', 'cg', 'clut'] },
	pal: { list: 'palettes', no: 'paletteNo', title: 'パレット', extensions: ['clut', 'pal'] },
	anm: { list: 'anims', no: 'animNo', title: 'アニメーション', extensions: ['anm'] },
	clpk: { list: 'scenes', no: 'sceneNo', title: 'シーン', extensions: ['clpk'] },
	tmap: { list: 'maps', no: 'mapNo', title: 'マップ', extensions: ['tmap'] }
};

ACE.app = {
	project: null,
	mode: 'dot',							// 'dot'、'form'、'anim'、'map' のどれか
	chargenNo: 0,							// 編集しているもの
	paletteNo: 0,
	animNo: 0,
	sceneNo: 0,
	mapNo: 0,
	cursors: new Map(),						// キャラジェネごとの、枠（名前で引く）
	colors: [15, 1],						// 選んでいる色と、2色目（0〜255）
	tool: 'pen',
	rightErases: false,						// 右クリックで、色を吸う代わりに、透明にする
	clip: null,
	undoList: [],
	redoList: [],
	before: null,							// 変える前の控え
	path: null,
	name: '名前なし.ace',
	isDirty: false,
	storeTimer: 0,
	views: [],								// 描き直す部品

	//--------------------------------------------------------------------------------------------------
	// sheet
	// Desc		: 編集しているキャラジェネ
	// Param	: なし
	// Return	: キャラジェネ
	//--------------------------------------------------------------------------------------------------
	sheet() {
		return ACE.app.project.chargens[ACE.app.chargenNo];
	},
	//--------------------------------------------------------------------------------------------------
	// palette
	// Desc		: 編集しているパレット
	// Param	: なし
	// Return	: パレット
	//--------------------------------------------------------------------------------------------------
	palette() {
		return ACE.app.project.palettes[ACE.app.paletteNo];
	},
	//--------------------------------------------------------------------------------------------------
	// anim
	// Desc		: 編集しているアニメーション
	// Param	: なし
	// Return	: アニメーション
	//--------------------------------------------------------------------------------------------------
	anim() {
		return ACE.app.project.anims[ACE.app.animNo];
	},
	//--------------------------------------------------------------------------------------------------
	// scene
	// Desc		: 編集しているシーン
	// Param	: なし
	// Return	: シーン
	//--------------------------------------------------------------------------------------------------
	scene() {
		return ACE.app.project.scenes[ACE.app.sceneNo];
	},
	//--------------------------------------------------------------------------------------------------
	// map
	// Desc		: 編集しているマップ
	// Param	: なし
	// Return	: マップ
	//--------------------------------------------------------------------------------------------------
	map() {
		return ACE.app.project.maps[ACE.app.mapNo];
	},
	//--------------------------------------------------------------------------------------------------
	// followMap
	// Desc		: マップの使うキャラジェネに切り替える。なければ、使える面のものを探す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	followMap() {
		const list = ACE.app.project.chargens;
		let no = list.findIndex((item) => (item.name === ACE.app.map().chargen) && ACE.map.isUsable(item.info));
		no = (no >= 0) ? no : list.findIndex((item) => ACE.map.isUsable(item.info));
		ACE.app.chargenNo = (no >= 0) ? no : ACE.app.chargenNo;
	},
	//--------------------------------------------------------------------------------------------------
	// cursor
	// Desc		: 編集する範囲
	// Param	: なし
	// Return	: 四角
	//--------------------------------------------------------------------------------------------------
	cursor() {
		const name = ACE.app.sheet().name;
		if (!ACE.app.cursors.has(name)) {
			ACE.app.cursors.set(name, { x: 0, y: 0, w: 32, h: 32 });
		}
		// 小さいシートに入れ替わっていたら、中に収める
		const info = ACE.app.sheet().info;
		const cursor = ACE.app.cursors.get(name);
		cursor.w = Math.min(cursor.w, info.w);
		cursor.h = Math.min(cursor.h, info.h);
		cursor.x = Math.min(cursor.x, info.w - cursor.w);
		cursor.y = Math.min(cursor.y, info.h - cursor.h);
		return cursor;
	},
	//--------------------------------------------------------------------------------------------------
	// target
	// Desc		: 反転、消す、写すなどの、働く範囲
	// Param	: なし
	// Return	: 選んだ範囲。なければ、枠
	//--------------------------------------------------------------------------------------------------
	target() {
		return ACE.select.get() || ACE.app.cursor();
	},
	//--------------------------------------------------------------------------------------------------
	// color
	// Desc		: 選んでいる色。[0] が今の色、[1] が2色目
	// Param	: なし
	// Return	: 番号の配列
	//--------------------------------------------------------------------------------------------------
	color() {
		return ACE.app.colors;
	},
	//--------------------------------------------------------------------------------------------------
	// bank
	// Desc		: 選んでいる色が、何本目のパレットにあるか。分けて使わない面なら 0
	// Param	: なし
	// Return	: 何本目か
	//--------------------------------------------------------------------------------------------------
	bank() {
		return ACE.viewPalette.bankOf(ACE.app.colors[0]);
	},
	//--------------------------------------------------------------------------------------------------
	// isAnimating
	// Desc		: スプライトを組み立てる画面か。フォームとアニメーション
	// Param	: 画面（省くと、今の画面）
	// Return	: そうなら true
	//--------------------------------------------------------------------------------------------------
	isAnimating(mode = ACE.app.mode) {
		return (mode === 'form') || (mode === 'anim');
	},
	//--------------------------------------------------------------------------------------------------
	// resetAnim
	// Desc		: フォームと動きの、選んでいるものを、最初に戻す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	resetAnim() {
		ACE.viewForm.reset();
		ACE.viewAnim.reset();
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 全部の部品を描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		// 色数の少ない面では、その中の色だけを選べる
		ACE.app.colors = ACE.app.colors.map((no) => no % ACE.viewPalette.count());
		for (const view of ACE.app.views) {
			view.refresh();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// message
	// Desc		: 下の帯に、知らせを出す
	// Param	: 文
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	message(text) {
		ACE.$('message').textContent = text;
	},
	//--------------------------------------------------------------------------------------------------
	// setDirty
	// Desc		: 保存していない変更があるかを決める。あれば、少し後で、控えを取る
	// Param	: あるなら true
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setDirty(isDirty) {
		ACE.app.isDirty = isDirty;
		ACE.host.setDirty(isDirty, ACE.app.name);
		clearTimeout(ACE.app.storeTimer);
		ACE.app.storeTimer = setTimeout(ACE.app.store, 800);
	},
	//--------------------------------------------------------------------------------------------------
	// store
	// Desc		: 続きから始められるように、控えを取る。取れなくても、編集は続けられる
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	store() {
		try {
			localStorage.setItem(ACE.STORE_KEY, JSON.stringify({
				name: ACE.app.name, isDirty: ACE.app.isDirty, text: ACE.project.toText(ACE.app.project)
			}));
		}
		catch (error) {
			console.warn(error);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// resume
	// Desc		: 控えがあれば、続きから始める
	// Param	: なし
	// Return	: 始めたら true
	//--------------------------------------------------------------------------------------------------
	resume() {
		try {
			const saved = JSON.parse(localStorage.getItem(ACE.STORE_KEY));
			if (!saved || !saved.isDirty) {
				return false;
			}
			ACE.app.load(ACE.project.fromText(saved.text), null, saved.name);
			ACE.app.setDirty(true);
			ACE.app.message('前回の続きから始めました。最初からなら「新規」を押します');
			return true;
		}
		catch (error) {
			return false;
		}
	},
	//--------------------------------------------------------------------------------------------------
	// load
	// Desc		: プロジェクトを入れ替える
	// Param	: プロジェクト
	//			: ファイルの場所（なければ null）
	//			: ファイルの名前
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	load(project, path, name) {
		ACE.app.project = project;
		ACE.app.chargenNo = 0;
		ACE.app.animNo = 0;
		ACE.app.sceneNo = 0;
		ACE.app.mapNo = 0;
		ACE.app.cursors = new Map();
		ACE.app.colors = [15, 1];
		ACE.app.undoList = [];
		ACE.app.redoList = [];
		ACE.app.before = null;
		ACE.app.path = path;
		ACE.app.name = name;
		ACE.app.followPalette(ACE.app.sheet().palette);
		ACE.app.resetAnim();
		ACE.app.setDirty(false);
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// followPalette
	// Desc		: 名前のパレットに切り替える。なければ、今のまま
	// Param	: 名前
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	followPalette(name) {
		const no = ACE.app.project.palettes.findIndex((palette) => palette.name === name);
		ACE.app.paletteNo = (no >= 0) ? no : Math.min(ACE.app.paletteNo, ACE.app.project.palettes.length - 1);
	},
	//--------------------------------------------------------------------------------------------------
	// snapshot
	// Desc		: 今の状態の控え。中身は写さず、どれがあったかだけを持つ（変える側が、写しを作ってから変える）
	// Param	: なし
	// Return	: 控え
	//--------------------------------------------------------------------------------------------------
	snapshot() {
		const app = ACE.app;
		return {
			chargens: app.project.chargens.slice(), palettes: app.project.palettes.slice(), anims: app.project.anims.slice(), scenes: app.project.scenes.slice(), maps: app.project.maps.slice(),
			chargenNo: app.chargenNo, paletteNo: app.paletteNo, animNo: app.animNo, sceneNo: app.sceneNo, mapNo: app.mapNo, mode: app.mode,
			formNo: ACE.viewForm.formNo, picked: ACE.viewForm.picked.slice(), motionNo: ACE.viewAnim.motionNo, frameNo: ACE.viewAnim.frameNo
		};
	},
	//--------------------------------------------------------------------------------------------------
	// restore
	// Desc		: 控えに戻す
	// Param	: 控え
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	restore(shot) {
		const app = ACE.app;
		app.project = { chargens: shot.chargens, palettes: shot.palettes, anims: shot.anims, scenes: shot.scenes, maps: shot.maps };
		app.chargenNo = shot.chargenNo;
		app.paletteNo = shot.paletteNo;
		app.animNo = shot.animNo;
		app.sceneNo = shot.sceneNo;
		app.mapNo = shot.mapNo;
		app.mode = shot.mode;
		ACE.app.resetAnim();
		ACE.viewForm.formNo = shot.formNo;
		ACE.viewForm.picked = shot.picked;
		ACE.viewAnim.motionNo = shot.motionNo;
		ACE.viewAnim.frameNo = shot.frameNo;
	},
	//--------------------------------------------------------------------------------------------------
	// begin
	// Desc		: 変え始める。このあと end までが、取り消しの1回分
	//			: 編集しているものを、写しに入れ替える。元のものは、控えの側に残る
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	begin() {
		const app = ACE.app;
		if (app.before !== null) {
			return;
		}
		app.before = app.snapshot();
		const project = app.project;
		const sheet = app.sheet();
		const palette = app.palette();
		const map = app.map();
		app.project = {
			chargens: project.chargens.map((item) => (item === sheet) ? Object.assign({}, item, { dots: item.dots.slice(), banks: item.banks.slice() }) : item),
			palettes: project.palettes.map((item) => (item === palette) ? { name: item.name, colors: item.colors.slice(), uses: item.uses.slice() } : item),
			anims: project.anims.map((item) => structuredClone(item)),
			scenes: project.scenes.map((item) => structuredClone(item)),
			maps: project.maps.map((item) => (item === map) ? Object.assign({}, item, { cells: item.cells.slice() }) : item)
		};
	},
	//--------------------------------------------------------------------------------------------------
	// end
	// Desc		: 変え終わった
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	end() {
		if (ACE.app.before === null) {
			return;
		}
		ACE.app.undoList.push(ACE.app.before);
		if (ACE.app.undoList.length > ACE.UNDO_MAX) {
			ACE.app.undoList.shift();
		}
		ACE.app.before = null;
		ACE.app.redoList = [];
		ACE.app.setDirty(true);
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// edit
	// Desc		: 1回で済む変更をする
	// Param	: 変える関数（キャラジェネ、編集する範囲）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	edit(change) {
		if (ACE.app.before !== null) {
			return;								// 描いている途中は、ほかの変更をしない
		}
		ACE.app.begin();
		change(ACE.app.sheet(), ACE.app.cursor());
		ACE.app.end();
	},
	//--------------------------------------------------------------------------------------------------
	// step
	// Desc		: 取り消す、やり直す
	// Param	: 取り出す側
	//			: 控えを入れる側
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	step(from, to) {
		if ((from.length === 0) || (ACE.app.before !== null)) {
			return;
		}
		to.push(ACE.app.snapshot());
		ACE.app.restore(from.pop());
		ACE.app.setDirty(true);
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// setMode
	// Desc		: ドット、フォーム、アニメーション、マップを切り替える
	// Param	: 'dot'、'form'、'anim'、'map' のどれか
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setMode(mode) {
		if (ACE.app.before !== null) {
			return;
		}
		ACE.app.mode = mode;

		// 動かすのは、スプライトだけ。ほかの面を開いていたら、スプライトに移る
		const no = ACE.app.project.chargens.findIndex((item) => item.info.id === 'sprite');
		if (ACE.app.isAnimating(mode) && (ACE.app.sheet().info.id !== 'sprite') && (no >= 0)) {
			ACE.app.chargenNo = no;
		}
		if (mode === 'map') {
			ACE.app.followMap();
		}
		ACE.app.followPalette(ACE.app.isAnimating(mode) ? ACE.app.anim().palette : ACE.app.sheet().palette);
		ACE.viewAnim.stop();
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// select
	// Desc		: 編集するものを切り替える
	// Param	: 種類（'cg'、'pal'、'anm'、'clpk'、'tmap'）
	//			: 番号
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	select(kind, no) {
		const app = ACE.app;
		if (app.before !== null) {
			return;
		}
		app[ACE.KINDS[kind].no] = no;
		if (kind === 'pal') {
			// 一緒に使うパレットとして、覚えておく。次に開いたときも、この組になる
			const user = app.isAnimating() ? app.anim() : app.sheet();
			user.palette = app.palette().name;
		}
		else if ((kind === 'anm') || ((kind === 'cg') && !app.isAnimating())) {
			app.followPalette(((kind === 'anm') ? app.anim() : app.sheet()).palette);
		}
		if ((kind === 'cg') && (app.mode === 'map') && ACE.map.isUsable(app.sheet().info)) {
			app.map().chargen = app.sheet().name;		// 選んだキャラジェネで、マップを描く
		}
		if ((kind === 'tmap') && (app.mode === 'map')) {
			app.followMap();
			app.followPalette(app.sheet().palette);
		}
		if (kind === 'anm') {
			ACE.app.resetAnim();
		}
		app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// selectPlane
	// Desc		: 面を切り替える。その面のキャラジェネが何枚かあれば、押すたびに次へ。なければ作る
	// Param	: 面の番号（0〜3）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	selectPlane(planeNo) {
		const list = ACE.app.project.chargens;
		const info = ACE.PLANES[planeNo];
		if (ACE.app.isAnimating() && (info.id !== 'sprite')) {
			ACE.app.message('アニメーションに使えるのは、SUP SP だけです');
			return;
		}
		if ((ACE.app.mode === 'map') && !ACE.map.isUsable(info)) {
			ACE.app.message('マップに使えるのは、SUP BG と KING だけです');
			return;
		}
		const numbers = list.map((item, no) => no).filter((no) => list[no].info.id === info.id);
		if (numbers.length === 0) {
			ACE.app.addChargen(info.id);
			return;
		}
		ACE.app.select('cg', numbers[(numbers.indexOf(ACE.app.chargenNo) + 1) % numbers.length]);
	},
	//--------------------------------------------------------------------------------------------------
	// addChargen
	// Desc		: キャラジェネを足す
	// Param	: 面の id
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	addChargen(plane) {
		ACE.app.edit(() => {
			const list = ACE.app.project.chargens;
			const info = ACE.PLANES.find((p) => p.id === plane);
			const near = list.find((item) => item.info.id === info.id) || ACE.app.sheet();
			list.push(ACE.project.createChargen(ACE.project.uniqueName(list, info.name.replace('SUP ', '') + '1'), plane, near.palette));
			ACE.app.chargenNo = list.length - 1;
		});
	},
	//--------------------------------------------------------------------------------------------------
	// setSheetColors
	// Desc		: 今のキャラジェネの色数を変える
	// Param	: 色数
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setSheetColors(colors) {
		ACE.app.edit((sheet) => ACE.project.setColors(sheet, colors));
	},
	//--------------------------------------------------------------------------------------------------
	// addItem
	// Desc		: 足す。パレットは、今のものを写す（色違いを作るのに便利）
	// Param	: 種類
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	addItem(kind) {
		if (kind === 'cg') {
			ACE.app.addChargen(ACE.app.sheet().info.id);
			return;
		}
		ACE.app.edit(() => {
			const list = ACE.app.project[ACE.KINDS[kind].list];
			if (kind === 'pal') {
				const from = ACE.app.palette();
				list.push({ name: ACE.project.uniqueName(list, from.name), colors: from.colors.slice(), uses: from.uses.slice() });
			}
			else if (kind === 'tmap') {
				const from = ACE.app.map();
				list.push(ACE.project.createMap(ACE.project.uniqueName(list, 'マップ1'), from.chargen, from.w, from.h));
			}
			else if (kind === 'clpk') {
				list.push(ACE.project.createScene(ACE.project.uniqueName(list, 'シーン1')));
			}
			else {
				list.push(ACE.project.createAnim(ACE.project.uniqueName(list, 'アニメ1'), ACE.app.palette().name));
				ACE.app.resetAnim();
			}
			ACE.app[ACE.KINDS[kind].no] = list.length - 1;
		});
	},
	//--------------------------------------------------------------------------------------------------
	// renameItem
	// Desc		: 名前を変える。その名前で指しているところも、一緒に変える
	// Param	: 種類
	//			: 新しい名前
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	renameItem(kind, text) {
		ACE.app.edit(() => {
			const project = ACE.app.project;
			const list = project[ACE.KINDS[kind].list];
			const item = list[ACE.app[ACE.KINDS[kind].no]];
			const from = item.name;
			item.name = ACE.project.uniqueName(list, text, item);
			if (kind === 'cg') {
				ACE.app.cursors.set(item.name, ACE.app.cursors.get(from) || { x: 0, y: 0, w: 32, h: 32 });
				ACE.project.eachPart(project, (part) => {
					part.chargen = (part.chargen === from) ? item.name : part.chargen;
				});
				project.maps = project.maps.map((map) => (map.chargen === from) ? Object.assign({}, map, { chargen: item.name }) : map);
			}
			else if (kind === 'pal') {
				project.chargens = project.chargens.map((c) => (c.palette === from) ? Object.assign({}, c, { palette: item.name }) : c);
				for (const anim of project.anims) {
					anim.palette = (anim.palette === from) ? item.name : anim.palette;
				}
				for (const scene of project.scenes) {
					for (const entry of scene.entries) {
						entry.palette = (entry.palette === from) ? item.name : entry.palette;
					}
				}
			}
		});
	},
	//--------------------------------------------------------------------------------------------------
	// deleteItem
	// Desc		: 消す。最後の1つは消せない
	// Param	: 種類
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async deleteItem(kind) {
		const info = ACE.KINDS[kind];
		const list = ACE.app.project[info.list];
		const name = list[ACE.app[info.no]].name;
		if (list.length < 2) {
			ACE.app.message('最後の1つなので、消せません');
			return;
		}
		let count = 0;
		let maps = [];
		if (kind === 'cg') {
			ACE.project.eachPart(ACE.app.project, (part) => {
				count += (part.chargen === name) ? 1 : 0;
			});
			maps = ACE.app.project.maps.filter((map) => (map.chargen === name) && map.cells.some((cell) => cell !== 0));
		}
		const scenes = (kind === 'pal') ? ACE.app.project.scenes.filter((scene) => scene.entries.some((entry) => entry.palette === name)) : [];
		const note = (scenes.length > 0) ? ('シーン「' + scenes.map((scene) => scene.name).join('」「') + '」で使っています。') : (count > 0) ? ('アニメーションの ' + count + ' 個の部品で使っています。その部品は、表示されなくなります。') : '';
		const mapNote = (maps.length > 0) ? ('マップ「' + maps.map((map) => map.name).join('」「') + '」の絵にも使っています。') : '';
		if ((await ACE.app.ask('「' + name + '」を消しますか？ ' + note + mapNote, ['消す', 'やめる'])) !== 0) {
			return;
		}
		ACE.app.edit(() => {
			ACE.app.project[info.list].splice(ACE.app[info.no], 1);
			ACE.app[info.no] = Math.max(0, ACE.app[info.no] - 1);
			if (ACE.app.mode === 'map') {
				ACE.app.followMap();
			}
			ACE.app.followPalette(ACE.app.isAnimating() ? ACE.app.anim().palette : ACE.app.sheet().palette);
			if (kind === 'anm') {
				ACE.app.resetAnim();
			}
		});
	},
	//--------------------------------------------------------------------------------------------------
	// readItem
	// Desc		: ファイルから読んで、足す。同じ名前があれば、入れ替えるか聞く。キャラジェネは、.clut も一緒に、何枚でも選べる
	// Param	: 種類
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async readItem(kind) {
		const info = ACE.KINDS[kind];
		if (kind === 'clpk') {
			await ACE.app.readScene();
			return;
		}
		const files = await ACE.host.openAll(info.title, info.extensions);
		const extensionOf = (file) => file.name.toLowerCase().split('.').pop();
		const baseOf = (file) => file.name.replace(/\.[^.]*$/, '');
		const cluts = files.filter((file) => extensionOf(file) === 'clut');
		const others = files.filter((file) => extensionOf(file) !== 'clut');
		const names = [];
		try {
			if (others.length === 0) {
				if (cluts.length > 0) {
					ACE.app.readClut(ACE.sup.decodeClut(cluts[0].data), cluts[0].name);
				}
				return;
			}
			for (const file of others) {
				// 同じ名前の .clut か、1つだけ選んだ .clut を、その絵の色にする
				const clut = cluts.find((other) => baseOf(other) === baseOf(file)) || ((cluts.length === 1) ? cluts[0] : null);
				const colors = clut ? ACE.sup.decodeClut(clut.data) : null;
				const item = (kind === 'tmap') ? ACE.map.decode(file.data, baseOf(file), ACE.app.map().chargen) : (kind === 'cg')
					? ACE.app.decodePicture(extensionOf(file), file.data, baseOf(file), colors ? 0 : (ACE.app.colors[0] >> 4))
					: ACE.app.decodeText(kind, file.data);
				if (await ACE.app.putItem(kind, item, colors, clut ? baseOf(clut) : '')) {
					names.push(item.name);
				}
			}
			if (names.length > 0) {
				const isBare = (kind === 'cg') && (cluts.length === 0) && (extensionOf(others[0]) !== 'cg');
				ACE.app.message('「' + names.join('」「') + '」を読みました' + (isBare ? '。色は、今のパレットのままです（.clut も一緒に選ぶと、色も入ります）' : ''));
			}
		}
		catch (error) {
			ACE.app.message('読めませんでした: ' + error.message);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// readScene
	// Desc		: .clpk を読む。中の色は、新しいパレットにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async readScene() {
		const file = await ACE.host.open('シーン', ACE.KINDS.clpk.extensions);
		if (!file) {
			return;
		}
		try {
			const sets = ACE.scene.decode(file.data);
			ACE.app.edit(() => {
				const project = ACE.app.project;
				const made = ACE.scene.build(file.name.replace(/\.[^.]*$/, ''), sets, project.palettes);
				made.scene.name = ACE.project.uniqueName(project.scenes, made.scene.name);
				project.palettes.push(...made.palettes);
				project.scenes.push(made.scene);
				ACE.app.sceneNo = project.scenes.length - 1;
			});
			ACE.app.message('「' + ACE.app.scene().name + '」を読みました。色は、新しいパレットに入っています');
		}
		catch (error) {
			ACE.app.message('読めませんでした: ' + error.message);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// decodeText
	// Desc		: ACE の保存の形（文字のファイル）から読む。実機用の .anm は、Error にする
	// Param	: 種類
	//			: バイト列
	// Return	: データ
	//--------------------------------------------------------------------------------------------------
	decodeText(kind, data) {
		if ((kind === 'anm') && (data[0] === ACE.sprite.TYPE_ANM)) {
			throw new Error('実機用の .anm です。直すときは、元の .ace を開いてください');
		}
		return ACE.project.itemFromText(kind, new TextDecoder().decode(data));
	},
	//--------------------------------------------------------------------------------------------------
	// decodePicture
	// Desc		: 拡張子に合わせて、キャラジェネを作る
	// Param	: 拡張子
	//			: バイト列
	//			: 名前
	//			: 16色のとき、マスに付けるパレットの番号
	// Return	: キャラジェネ
	//--------------------------------------------------------------------------------------------------
	decodePicture(extension, data, name, bank) {
		const palette = ACE.app.palette().name;
		switch (extension) {
		case 'ssg':
		case 'scg':
			return ACE.sup.decode(data, name, palette, bank);
		case 'kpic':
		case 'kcg':
			return ACE.king.decode(data, name, palette, bank);
		case 'rpic':
			return ACE.rainbow.decode(data, name, palette);
		default:
			return ACE.project.itemFromText('cg', new TextDecoder().decode(data));
		}
	},
	//--------------------------------------------------------------------------------------------------
	// putItem
	// Desc		: 読んだものを足す。同じ名前があれば、入れ替えるか聞く
	// Param	: 種類
	//			: 読んだもの
	//			: 一緒に読んだ色。なければ null
	//			: その色の、パレットの名前
	// Return	: やめたら false
	//--------------------------------------------------------------------------------------------------
	async putItem(kind, item, colors, colorsName) {
		const info = ACE.KINDS[kind];
		const at = ACE.app.project[info.list].findIndex((other) => other.name === item.name);
		const choice = (at < 0) ? 1 : await ACE.app.ask('「' + item.name + '」は、もうあります', ['入れ替える', '別の名前で足す', 'やめる']);
		if ((choice < 0) || (choice > 1)) {
			return false;
		}
		ACE.app.edit(() => {
			const list = ACE.app.project[info.list];
			if (colors !== null) {
				// 同じ名前で、同じ色のパレットがあれば、それを使う（1つの .clut を、何枚もの絵で使うとき）
				const palettes = ACE.app.project.palettes;
				const made = ACE.project.createPalette(colorsName);
				made.colors.fill(ACE.color.BLACK);
				made.colors.set(colors.slice(0, ACE.COLOR_MAX));
				const old = palettes.findIndex((palette) => palette.name === colorsName);
				if ((old >= 0) && (choice === 0)) {
					made.uses = palettes[old].uses;
					palettes[old] = made;
				}
				else if ((old < 0) || palettes[old].colors.some((color, no) => color !== made.colors[no])) {
					made.name = ACE.project.uniqueName(palettes, colorsName);
					palettes.push(made);
				}
				item.palette = made.name;
			}
			if (choice === 0) {
				list[at] = item;
				ACE.app[info.no] = at;
			}
			else {
				item.name = ACE.project.uniqueName(list, item.name);
				list.push(item);
				ACE.app[info.no] = list.length - 1;
			}
			if (kind === 'cg') {
				ACE.app.followPalette(item.palette);
				if ((ACE.app.mode === 'map') && ACE.map.isUsable(item.info)) {
					ACE.app.map().chargen = item.name;
				}
			}
			if ((kind === 'tmap') && (ACE.app.mode === 'map')) {
				ACE.app.followMap();
			}
			if (kind === 'anm') {
				ACE.app.resetAnim();
			}
		});
		return true;
	},
	//--------------------------------------------------------------------------------------------------
	// writeItem
	// Desc		: 今のものを、1つのファイルに書く
	// Param	: 種類
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async writeItem(kind) {
		const info = ACE.KINDS[kind];
		const item = ACE.app.project[info.list][ACE.app[info.no]];
		if (kind === 'cg') {
			let extension = { sprite: 'ssg', bg: 'scg', king: 'kpic', rainbow: 'rpic' }[item.info.id];
			if (extension === 'kpic') {
				const choice = await ACE.app.ask('「' + item.name + '」を書きます', ['ドット（.kpic、内部ドット）', 'キャラジェネ（.kcg、外部ブロック）', 'やめる']);
				if ((choice < 0) || (choice > 1)) {
					return;
				}
				extension = (choice === 0) ? 'kpic' : 'kcg';
			}
			const data = (item.info.id === 'king') ? ACE.king.encode(item, extension === 'kcg')
				: ((extension === 'rpic') ? ACE.rainbow.encode(item) : ACE.sup.encode(item));
			await ACE.app.write(item.name + '.' + extension, info.title, extension, data);
			return;
		}
		if (kind === 'tmap') {
			await ACE.app.write(item.name + '.tmap', info.title, 'tmap', ACE.map.encode(item));
			return;
		}
		if (kind === 'anm') {
			await ACE.app.writeAnim(item);
			return;
		}
		if (kind === 'clpk') {
			try {
				await ACE.app.write(item.name + '.clpk', info.title, 'clpk', ACE.scene.encode(item, ACE.app.project.palettes));
			}
			catch (error) {
				ACE.app.message('書けませんでした: ' + error.message);
			}
			return;
		}
		if (kind === 'pal') {
			// 1本で使う面なら、その絵の色数分。16色ずつの面なら、選んでいる1本
			const count = Math.min(ACE.viewPalette.size(), ACE.viewPalette.count());
			const first = ACE.app.bank() * count;
			const choice = await ACE.app.ask('「' + item.name + '」を書きます',
				[first + '〜' + (first + count - 1) + '番の' + count + '色（.clut）', '256色（.clut）', '使い道の印も一緒に（.pal、ACE 用）', 'やめる']);
			if ((choice < 0) || (choice > 2)) {
				return;
			}
			if (choice < 2) {
				const colors = (choice === 0) ? item.colors.slice(first, first + count) : item.colors;
				const tail = ((choice === 0) && ACE.viewPalette.isBanked()) ? ('-' + ACE.app.bank()) : '';
				await ACE.app.write(item.name + tail + '.clut', 'CLUT', 'clut', ACE.sup.encodeClut(Array.from(colors)));
				return;
			}
		}
		await ACE.app.write(item.name + '.' + kind, info.title, kind, new TextEncoder().encode(ACE.project.itemToText(kind, item)));
	},
	//--------------------------------------------------------------------------------------------------
	// readClut
	// Desc		: .clut の色を、今のパレットに入れる。分けて使う面なら、選んでいるパレットの先頭から。ほかは 0 番から
	// Param	: 色の配列
	//			: ファイルの名前
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	readClut(list, name) {
		const first = (list.length >= ACE.COLOR_MAX) ? 0 : ((ACE.app.bank() * ACE.viewPalette.size()) & 0xff);
		const count = Math.min(list.length, ACE.COLOR_MAX - first);
		ACE.app.edit(() => ACE.app.palette().colors.set(list.slice(0, count), first));
		ACE.app.message(name + ' の ' + count + ' 色を、「' + ACE.app.palette().name + '」の ' + first + ' 番から入れました');
	},
	//--------------------------------------------------------------------------------------------------
	// writeAnim
	// Desc		: アニメーションを、実機用の .frm と .anm に書く
	// Param	: アニメーション
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async writeAnim(anim) {
		const choice = await ACE.app.ask('「' + anim.name + '」を、実機用に書きます（続きを作るための保存は、上の「保存」で）',
			['両方', 'フォームだけ（.frm）', '動きだけ（.anm）', 'やめる']);
		if ((choice < 0) || (choice > 2)) {
			return;
		}
		try {
			const forms = ACE.sprite.encodeForms(anim);
			const motions = ACE.sprite.encodeMotions(anim);
			if (choice !== 2) {
				await ACE.app.write(anim.name + '.frm', 'フォーム', 'frm', forms);
			}
			if (choice !== 1) {
				await ACE.app.write(anim.name + '.anm', '動き', 'anm', motions);
			}
			const names = ACE.sprite.chargensOf(anim);
			if ((choice !== 2) && (names.length > 1)) {
				ACE.app.message('書きました。キャラジェネの番号は、' + names.map((name, no) => no + ' が「' + name + '」').join('、') + 'です');
			}
		}
		catch (error) {
			ACE.app.message('書けませんでした: ' + error.message);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// write
	// Desc		: ファイルに書いて、結果を知らせる
	// Param	: 初めの名前
	//			: 種類の説明
	//			: 拡張子
	//			: バイト列
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async write(name, title, extension, data) {
		try {
			const file = await ACE.host.save(null, name.replace(/[\\/:*?"<>|]/g, '_'), title, extension, data);
			if (file) {
				ACE.app.message(file.name + ' に書きました');
			}
		}
		catch (error) {
			ACE.app.message('書けませんでした: ' + error.message);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// keepInBlock
	// Desc		: 128 の線をまたがない位置にする。線の左右（上下）は、VRAM では離れた番号なので、1枚のスプライトにならない
	// Param	: 置きたい位置
	//			: 矢印キーで1つ進めるなら、今の位置。ほかは -1
	//			: 枠の大きさ
	// Return	: 位置
	//--------------------------------------------------------------------------------------------------
	keepInBlock(to, now, size) {
		const block = ACE.sup.BLOCK;
		const line = Math.ceil(to / block) * block;
		if ((size > block) || (to + size <= line) || (to === line)) {
			return to;
		}
		// 線の手前にぴったり付いていて、さらに進むなら、線の向こうへ。逆も同じ
		if ((now === line - size) && (to > now)) {
			return line;
		}
		if ((now === line) && (to < now)) {
			return line - size;
		}
		return (to - (line - size) <= line - to) ? (line - size) : line;
	},
	//--------------------------------------------------------------------------------------------------
	// setCursor
	// Desc		: 編集する範囲を決める。シートからはみ出さないようにする。動く刻みは、どの面も 8 ドット。SUP SP では、128 の線もまたがない
	// Param	: X
	//			: Y
	//			: 幅（省くと今のまま）
	//			: 高さ
	//			: 矢印キーで1つ進めるなら true（128 の線に着いていれば、向こうへ越える）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setCursor(x, y, w, h, isStep = false) {
		const sheet = ACE.app.sheet();
		const info = sheet.info;
		const cursor = ACE.app.cursor();
		if (ACE.app.before !== null) {
			return;
		}
		cursor.w = Math.min(info.w, w || cursor.w);
		cursor.h = Math.min(info.h, h || cursor.h);
		const fit = (at, now, size, limit) => {
			const to = Math.max(0, Math.min(limit - size, Math.floor(at / ACE.CELL) * ACE.CELL));
			return (info.id === 'sprite') ? ACE.app.keepInBlock(to, isStep ? now : -1, size) : to;
		};
		cursor.x = fit(x, cursor.x, cursor.w, info.w);
		cursor.y = fit(y, cursor.y, cursor.h, info.h);

		// 絵のあるところへ動いたら、そこのパレットを選ぶ
		if (ACE.project.isBanked(info) && !ACE.project.isEmpty(sheet, cursor)) {
			const bank = ACE.project.bankAt(sheet, cursor.x, cursor.y);
			ACE.app.colors = ACE.app.colors.map((color) => bank * info.colors + (color % info.colors));
		}
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// setColor
	// Desc		: 色を選ぶ
	// Param	: 番号（0〜255）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setColor(no) {
		ACE.app.colors[0] = no;
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// swapColor
	// Desc		: 今の色と、2色目を持ち替える
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	swapColor() {
		ACE.app.colors.reverse();
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// flip
	// Desc		: 左右か上下に反転する。アニメーションでは、選んでいる部品
	// Param	: 左右なら true
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	flip(isX) {
		if (ACE.app.mode === 'form') {
			ACE.viewForm.flipParts(isX);
			return;
		}
		if (ACE.app.mode === 'anim') {
			ACE.app.message('裏返すのは、フォームの画面です');
			return;
		}
		const area = ACE.app.target();
		ACE.app.edit((sheet) => ACE.draw.remap(sheet, area, (x, y) => isX ? [area.w - 1 - x, y] : [x, area.h - 1 - y]));
	},
	//--------------------------------------------------------------------------------------------------
	// rotate
	// Desc		: 右に90度回す。正方形のときだけ
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	rotate() {
		const area = ACE.app.target();
		if (area.w !== area.h) {
			ACE.app.message('回せるのは、範囲が正方形のときだけです');
			return;
		}
		ACE.app.edit((sheet) => ACE.draw.remap(sheet, area, (x, y) => [y, area.h - 1 - x]));
	},
	//--------------------------------------------------------------------------------------------------
	// shift
	// Desc		: 1ドットずらす。はみ出した分は、反対側から出る
	// Param	: X の向き
	//			: Y の向き
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	shift(dx, dy) {
		const area = ACE.app.target();
		ACE.app.edit((sheet) => ACE.draw.remap(sheet, area, (x, y) => [(x - dx + area.w) % area.w, (y - dy + area.h) % area.h]));
	},
	//--------------------------------------------------------------------------------------------------
	// assignBank
	// Desc		: 範囲のマスを、選んでいるパレットにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	assignBank() {
		if (ACE.project.isBanked(ACE.app.sheet().info)) {
			ACE.app.edit((sheet) => ACE.project.setBank(sheet, ACE.app.target(), ACE.app.bank()));
		}
	},
	//--------------------------------------------------------------------------------------------------
	// copy
	// Desc		: 範囲を写し取る
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	copy() {
		const area = ACE.select.get();
		if (area !== null) {
			ACE.app.clip = ACE.select.copy(ACE.app.sheet(), area);
			ACE.app.message(area.w + '×' + area.h + ' を写しました。貼ると、動かせます');
			return;
		}
		ACE.app.clip = ACE.draw.copy(ACE.app.sheet(), ACE.app.cursor());
		ACE.app.message(ACE.app.clip.w + '×' + ACE.app.clip.h + ' を写しました。貼りたい場所へ枠を動かして、貼り付けます');
	},
	//--------------------------------------------------------------------------------------------------
	// cut
	// Desc		: 選んだ範囲か枠の中を、写して消す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	cut() {
		ACE.app.copy();
		ACE.app.erase();
	},
	//--------------------------------------------------------------------------------------------------
	// paste
	// Desc		: 写したものを、枠の左上に置く
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	paste() {
		if ((ACE.app.clip !== null) && ACE.app.clip.isFree) {
			ACE.select.paste(ACE.app.clip);
		}
		else if (ACE.app.clip !== null) {
			let isMixed = false;
			ACE.app.edit((sheet, area) => {
				isMixed = ACE.draw.paste(sheet, area.x, area.y, ACE.app.clip);
			});
			if (isMixed) {
				ACE.app.message('スプライトは 16×16 ごとにパレット1本なので、多いほうのパレットにそろえました');
			}
		}
	},
	//--------------------------------------------------------------------------------------------------
	// erase
	// Desc		: 範囲を透明にする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	erase() {
		const area = ACE.app.target();
		ACE.app.edit((sheet) => ACE.draw.rect(area.x, area.y, area.x + area.w - 1, area.y + area.h - 1, true, (x, y) => {
			sheet.dots[y * sheet.info.w + x] = 0;
		}));
	},
	//--------------------------------------------------------------------------------------------------
	// isSafeToDiscard
	// Desc		: 保存していない変更を、捨ててよいか確かめる
	// Param	: なし
	// Return	: よければ true
	//--------------------------------------------------------------------------------------------------
	async isSafeToDiscard() {
		return !ACE.app.isDirty || ((await ACE.app.ask('保存していない変更があります。捨ててよいですか？', ['捨てる', 'やめる'])) === 0);
	},
	//--------------------------------------------------------------------------------------------------
	// ask
	// Desc		: 選んでもらう
	// Param	: 文
	//			: 選ぶものの配列
	// Return	: 選んだ番号。閉じたら -1
	//--------------------------------------------------------------------------------------------------
	ask(text, choices) {
		const dialog = ACE.$('ask');
		ACE.$('ask-text').textContent = text;
		ACE.$('ask-choices').replaceChildren();
		return new Promise((resolve) => {
			let result = -1;
			choices.forEach((choice, no) => {
				const button = document.createElement('button');
				button.textContent = choice;
				button.onclick = () => {
					result = no;
					dialog.close();
				};
				ACE.$('ask-choices').append(button);
			});
			dialog.onclose = () => resolve(result);
			dialog.showModal();
		});
	},
	//--------------------------------------------------------------------------------------------------
	// create
	// Desc		: 新しく始める
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async create() {
		if (await ACE.app.isSafeToDiscard()) {
			ACE.app.load(ACE.project.create(), null, '名前なし.ace');
		}
	},
	//--------------------------------------------------------------------------------------------------
	// openSample
	// Desc		: 見本を開く
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async openSample() {
		if (await ACE.app.isSafeToDiscard()) {
			ACE.app.load(ACE.project.fromText(ACE.SAMPLE), null, '見本.ace');
			ACE.app.colors = [18, 17];
			ACE.app.setCursor(0, 0);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// open
	// Desc		: まとめたファイルを開く
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async open() {
		if (!(await ACE.app.isSafeToDiscard())) {
			return;
		}
		const file = await ACE.host.open('ACE のファイル', ['ace']);
		if (!file) {
			return;
		}
		try {
			ACE.app.load(ACE.project.fromText(new TextDecoder().decode(file.data)), file.path, file.name);
			ACE.app.message(file.name + ' を開きました');
		}
		catch (error) {
			ACE.app.message('開けませんでした: ' + error.message);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// save
	// Desc		: 全部をまとめて保存する
	// Param	: 場所を聞き直すなら true
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async save(isNew) {
		try {
			const data = new TextEncoder().encode(ACE.project.toText(ACE.app.project));
			const file = await ACE.host.save(isNew ? null : ACE.app.path, ACE.app.name, 'ACE のファイル', 'ace', data);
			if (file) {
				ACE.app.path = file.path;
				ACE.app.name = file.name;
				ACE.app.setDirty(false);
				ACE.app.message(file.name + ' に保存しました');
			}
		}
		catch (error) {
			ACE.app.message('保存できませんでした: ' + error.message);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// importImage
	// Desc		: 画像を、枠の左上に取り込む
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async importImage() {
		const file = await ACE.host.open('画像', ['png', 'bmp', 'gif', 'jpg']);
		if (!file) {
			return;
		}
		let bitmap;
		try {
			bitmap = await createImageBitmap(new Blob([file.data]));
		}
		catch (error) {
			ACE.app.message('画像として読めませんでした');
			return;
		}
		const info = ACE.app.sheet().info;
		const area = ACE.app.cursor();
		const w = Math.min(bitmap.width, info.w - area.x);
		const h = Math.min(bitmap.height, info.h - area.y);
		const canvas = document.createElement('canvas');
		canvas.width = w;
		canvas.height = h;
		const context = canvas.getContext('2d');
		context.drawImage(bitmap, 0, 0);
		const rgba = context.getImageData(0, 0, w, h).data;

		// 使う番号。16色の面なら、選んでいる1本。それより多い面では、選んでいる色の入る範囲だけにもできる（1枚の中に、何人分かの色を分けて持つため）
		let count = Math.min(ACE.BANK, info.colors);
		if (info.colors > ACE.BANK) {
			const counts = [info.colors, 128, 64, 32, 16].filter((n, i) => (i === 0) || (n < info.colors));
			const names = counts.map((n) => {
				const first = Math.floor(ACE.app.colors[0] / n) * n;
				return (n === info.colors) ? ('全部（' + n + '色）') : (n + '色（' + first + '〜' + (first + n - 1) + '番）');
			});
			const no = await ACE.app.ask('この画像に、何色使いますか？ 範囲は、選んでいる色（' + ACE.app.colors[0] + '番）のあるところです', names);
			if (no < 0) {
				return;
			}
			count = counts[no];
		}
		const first = Math.floor(ACE.app.colors[0] / count) * count;
		const slots = Array.from({ length: count }, (none, i) => first + i).filter((no) => !ACE.viewPalette.isClear(no));
		const bank = ACE.project.isBanked(info) ? ACE.app.bank() : 0;
		const target = '「' + ACE.app.palette().name + '」' + 'の ' + slots[0] + '〜' + slots[slots.length - 1] + '番';
		const choice = await ACE.app.ask(bitmap.width + '×' + bitmap.height + ' の画像です。色をどうしますか？', [target + ' を作り直す', '今の色に合わせる', 'やめる']);
		if ((choice < 0) || (choice > 1)) {
			return;
		}
		ACE.app.edit((sheet) => {
			const colors = ACE.app.palette().colors;
			if (choice === 0) {
				const made = ACE.image.quantize(rgba, slots.length);
				slots.forEach((no, i) => {
					colors[no] = made[i] || ACE.color.BLACK;
				});
			}
			const clip = ACE.image.toClip(rgba, w, h, [ACE.color.BLACK].concat(slots.map((no) => colors[no])), info.colors, bank);
			clip.dots = clip.dots.map((dot) => (dot === 0) ? 0 : (slots[dot - 1] & (info.colors - 1)));
			ACE.draw.paste(sheet, area.x, area.y, clip);
		});
		if ((w < bitmap.width) || (h < bitmap.height)) {
			ACE.app.message('シートに入らない分は、切り捨てました');
		}
	},
	//--------------------------------------------------------------------------------------------------
	// exportImage
	// Desc		: PNG に書き出す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async exportImage() {
		const sheet = ACE.app.sheet();
		const choice = await ACE.app.ask('PNG にします。0番の色は、透明になります', ['枠の中だけ', 'シート全部', 'やめる']);
		if ((choice < 0) || (choice > 1)) {
			return;
		}
		const area = (choice === 0) ? ACE.app.cursor() : { x: 0, y: 0, w: sheet.info.w, h: sheet.info.h };
		const canvas = ACE.image.toCanvas(sheet, ACE.app.palette().colors, area);
		const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
		await ACE.app.write(sheet.name + '.png', 'PNG', 'png', new Uint8Array(await blob.arrayBuffer()));
	}
};

//--------------------------------------------------------------------------------------------------
// eachPart
// Desc		: 全部のアニメーションの、全部の部品を、順に渡す
// Param	: プロジェクト
//			: 部品ごとに呼ぶ関数
// Return	: なし
//--------------------------------------------------------------------------------------------------
ACE.project.eachPart = (project, visit) => {
	for (const anim of project.anims) {
		for (const form of anim.forms) {
			form.parts.forEach(visit);
		}
	}
};
