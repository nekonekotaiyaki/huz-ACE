//--------------------------------------------------------------------------------------------------
// File		: app.js
// Desc		: 編集の状態と、操作。画面の部品（view_*.js）は、ここを呼んで、ここから描き直しを頼まれる
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.UNDO_MAX = 200;
ACE.$ = (id) => document.getElementById(id);

ACE.app = {
	project: null,
	sheetNo: 0,
	cursors: [],							// 面ごとの、編集する範囲
	colors: [],								// 面ごとの、選んでいる色と、控えの色（0〜255）
	tool: 'pen',
	rightErases: false,						// 右クリックで、色を吸う代わりに、透明にする
	clip: null,
	undoList: [],
	redoList: [],
	before: null,							// 変える前の控え
	path: null,
	name: '名前なし.ace',
	views: [],								// 描き直す部品

	//--------------------------------------------------------------------------------------------------
	// sheet
	// Desc		: 今の面のシート
	// Param	: なし
	// Return	: シート
	//--------------------------------------------------------------------------------------------------
	sheet() {
		return ACE.app.project.sheets[ACE.app.sheetNo];
	},
	//--------------------------------------------------------------------------------------------------
	// cursor
	// Desc		: 今の面の、編集する範囲
	// Param	: なし
	// Return	: 四角
	//--------------------------------------------------------------------------------------------------
	cursor() {
		return ACE.app.cursors[ACE.app.sheetNo];
	},
	//--------------------------------------------------------------------------------------------------
	// color
	// Desc		: 選んでいる色。[0] が今の色、[1] が控え
	// Param	: なし
	// Return	: 番号の配列
	//--------------------------------------------------------------------------------------------------
	color() {
		return ACE.app.colors[ACE.app.sheetNo];
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 全部の部品を描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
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
	// load
	// Desc		: プロジェクトを入れ替える
	// Param	: プロジェクト
	//			: ファイルの場所（なければ null）
	//			: ファイルの名前
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	load(project, path, name) {
		ACE.app.project = project;
		ACE.app.cursors = ACE.SHEETS.map((info) => ({ x: 0, y: 0, w: 32, h: 32 }));
		ACE.app.colors = ACE.SHEETS.map(() => [15, 1]);
		ACE.app.undoList = [];
		ACE.app.redoList = [];
		ACE.app.before = null;
		ACE.app.path = path;
		ACE.app.name = name;
		ACE.host.setDirty(false, name);
		ACE.viewMotion.reset();
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// snapshot
	// Desc		: 今の面を、丸ごと写す。取り消しに使う
	// Param	: なし
	// Return	: 控え
	//--------------------------------------------------------------------------------------------------
	snapshot() {
		const sheet = ACE.app.sheet();
		return {
			sheetNo: ACE.app.sheetNo,
			dots: sheet.dots.slice(),
			banks: sheet.banks.slice(),
			palette: sheet.palette.slice(),
			motions: JSON.stringify(sheet.motions)
		};
	},
	//--------------------------------------------------------------------------------------------------
	// restore
	// Desc		: 控えに戻す
	// Param	: 控え
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	restore(shot) {
		const sheet = ACE.app.project.sheets[shot.sheetNo];
		sheet.dots = shot.dots.slice();
		sheet.banks = shot.banks.slice();
		sheet.palette = shot.palette.slice();
		sheet.motions = JSON.parse(shot.motions);
		ACE.app.sheetNo = shot.sheetNo;
	},
	//--------------------------------------------------------------------------------------------------
	// begin
	// Desc		: 変え始める。このあと end までが、取り消しの1回分
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	begin() {
		if (ACE.app.before === null) {
			ACE.app.before = ACE.app.snapshot();
		}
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
		ACE.host.setDirty(true, ACE.app.name);
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// edit
	// Desc		: 1回で済む変更をする
	// Param	: 変える関数（シート、編集する範囲）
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
		const shot = from.pop();
		ACE.app.sheetNo = shot.sheetNo;
		to.push(ACE.app.snapshot());
		ACE.app.restore(shot);
		ACE.host.setDirty(true, ACE.app.name);
		ACE.viewMotion.clamp();
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// setCursor
	// Desc		: 編集する範囲を決める。シートからはみ出さないようにする
	// Param	: X
	//			: Y
	//			: 幅（省くと今のまま）
	//			: 高さ
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setCursor(x, y, w, h) {
		const info = ACE.app.sheet().info;
		const cursor = ACE.app.cursor();
		if (ACE.app.before !== null) {
			return;
		}
		cursor.w = Math.min(info.w, w || cursor.w);
		cursor.h = Math.min(info.h, h || cursor.h);
		cursor.x = Math.max(0, Math.min(info.w - cursor.w, Math.floor(x / info.unit) * info.unit));
		cursor.y = Math.max(0, Math.min(info.h - cursor.h, Math.floor(y / info.unit) * info.unit));

		// 絵のあるところへ動いたら、そこのパレットを選ぶ
		const sheet = ACE.app.sheet();
		if ((info.colors === 16) && !ACE.project.isEmpty(sheet, cursor)) {
			const bank = ACE.project.bankAt(sheet, cursor.x, cursor.y);
			ACE.app.colors[ACE.app.sheetNo] = ACE.app.color().map((color) => bank * ACE.BANK + (color & 15));
		}
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// setSheet
	// Desc		: 面を切り替える
	// Param	: 番号（0〜）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setSheet(no) {
		if (ACE.app.before === null) {
			ACE.app.sheetNo = no;
			ACE.viewMotion.reset();
			ACE.app.refresh();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// setColor
	// Desc		: 色を選ぶ
	// Param	: 番号（0〜255）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setColor(no) {
		ACE.app.color()[0] = no;
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// swapColor
	// Desc		: 今の色と、控えの色を入れ替える
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	swapColor() {
		ACE.app.color().reverse();
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// flip
	// Desc		: 左右か上下に反転する
	// Param	: 左右なら true
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	flip(isX) {
		ACE.app.edit((sheet, area) => ACE.draw.remap(sheet, area, (x, y) => isX ? [area.w - 1 - x, y] : [x, area.h - 1 - y]));
	},
	//--------------------------------------------------------------------------------------------------
	// rotate
	// Desc		: 右に90度回す。正方形のときだけ
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	rotate() {
		const area = ACE.app.cursor();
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
		ACE.app.edit((sheet, area) => ACE.draw.remap(sheet, area, (x, y) => [(x - dx + area.w) % area.w, (y - dy + area.h) % area.h]));
	},
	//--------------------------------------------------------------------------------------------------
	// assignBank
	// Desc		: 範囲のマスを、選んでいるパレットにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	assignBank() {
		if (ACE.app.sheet().info.colors === 16) {
			ACE.app.edit((sheet, area) => ACE.project.setBank(sheet, area, ACE.app.color()[0] >> 4));
		}
	},
	//--------------------------------------------------------------------------------------------------
	// copy
	// Desc		: 範囲を写し取る
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	copy() {
		ACE.app.clip = ACE.draw.copy(ACE.app.sheet(), ACE.app.cursor());
		ACE.app.message(ACE.app.clip.w + '×' + ACE.app.clip.h + ' を写しました。貼りたい場所へ枠を動かして、貼り付けます');
	},
	//--------------------------------------------------------------------------------------------------
	// paste
	// Desc		: 写したものを、枠の左上に置く
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	paste() {
		if (ACE.app.clip !== null) {
			ACE.app.edit((sheet, area) => ACE.draw.paste(sheet, area.x, area.y, ACE.app.clip));
		}
	},
	//--------------------------------------------------------------------------------------------------
	// erase
	// Desc		: 範囲を透明にする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	erase() {
		ACE.app.edit((sheet, area) => ACE.draw.rect(area.x, area.y, area.x + area.w - 1, area.y + area.h - 1, true, (x, y) => {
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
		if (!document.title.startsWith('●')) {
			return true;
		}
		return (await ACE.app.ask('保存していない変更があります。捨ててよいですか？', ['捨てる', 'やめる'])) === 0;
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
			ACE.app.cursors[0] = { x: 0, y: 0, w: 32, h: 32 };
			ACE.app.colors[0] = [18, 17];
			ACE.app.setCursor(0, 0);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// open
	// Desc		: ファイルを開く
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
	// Desc		: 保存する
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
				ACE.host.setDirty(false, file.name);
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

		const choice = await ACE.app.ask(bitmap.width + '×' + bitmap.height + ' の画像です。色をどうしますか？', ['パレットも作る', '今のパレットに合わせる', 'やめる']);
		if ((choice < 0) || (choice > 1)) {
			return;
		}
		ACE.app.edit((sheet) => {
			const bank = (info.colors === 16) ? (ACE.app.color()[0] >> 4) : 0;
			const first = bank * ACE.BANK;
			if (choice === 0) {
				const made = ACE.image.quantize(rgba, info.colors - 1);
				for (let i = 1; i < info.colors; i++) {
					sheet.palette[first + i] = made[i - 1] || ACE.color.BLACK;
				}
			}
			const palette = Array.from(sheet.palette.slice(first, first + info.colors));
			ACE.draw.paste(sheet, area.x, area.y, ACE.image.toClip(rgba, w, h, palette, info.colors, bank));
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
		const info = ACE.app.sheet().info;
		const choice = await ACE.app.ask('PNG にします。0番の色は、透明になります', ['枠の中だけ', 'シート全部', 'やめる']);
		if ((choice < 0) || (choice > 1)) {
			return;
		}
		const area = (choice === 0) ? ACE.app.cursor() : { x: 0, y: 0, w: info.w, h: info.h };
		const blob = await new Promise((resolve) => ACE.image.toCanvas(ACE.app.sheet(), area).toBlob(resolve, 'image/png'));
		const file = await ACE.host.save(null, info.id + '.png', 'PNG', 'png', new Uint8Array(await blob.arrayBuffer()));
		if (file) {
			ACE.app.message(file.name + ' に書き出しました');
		}
	}
};
