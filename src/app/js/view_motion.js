//--------------------------------------------------------------------------------------------------
// File		: view_motion.js
// Desc		: アニメーションのモード。キャラジェネの枠の中を、部品として置いて重ね、1コマにする。コマを並べて、動きにする
//			: 座標は、十字の位置（基準の点）から数える。足元を基準の点に合わせておくと、大きさの違うコマでも、ずれない
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.STAGE_W = 512;
ACE.STAGE_H = 480;
ACE.VSYNC_RATE = 60;

ACE.viewAnim = {
	motionNo: 0,
	frameNo: 0,
	partNo: -1,								// 選んでいる部品。なければ -1
	zoom: 4,
	isPlaying: false,
	playNo: 0,								// 再生しているコマ
	playTime: 0,							// そのコマを出してからの時間（1/60 秒）
	lastClock: 0,
	pan: { x: 0, y: 0 },					// 画面を送った量
	drag: null,								// 部品を動かしている途中なら、{ x, y, dx, dy }

	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: 使えるようにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		const view = ACE.viewAnim;
		ACE.$('motion').onchange = () => {
			view.reset();
			view.motionNo = ACE.$('motion').selectedIndex;
			ACE.app.refresh();
		};
		ACE.$('motion-name').onchange = () => ACE.app.edit(() => {
			view.motion().name = ACE.$('motion-name').value || '名前なし';
		});
		ACE.$('motion-add').onclick = () => ACE.app.edit(() => {
			const motions = ACE.app.anim().motions;
			motions.push(ACE.project.createMotion('動き' + (motions.length + 1)));
			view.reset();
			view.motionNo = motions.length - 1;
		});
		ACE.$('motion-delete').onclick = () => ACE.app.edit(() => {
			const motions = ACE.app.anim().motions;
			motions.splice(view.motionNo, 1);
			if (motions.length === 0) {
				motions.push(ACE.project.createMotion('動き1'));
			}
			view.reset();
		});
		ACE.$('frame-add').onclick = view.addFrame;
		ACE.$('frame-delete').onclick = () => ACE.app.edit(() => {
			const frames = view.motion().frames;
			if (frames.length > 1) {
				frames.splice(view.frameNo, 1);
			}
			else {
				frames[0].parts = [];
			}
			view.frameNo = Math.min(view.frameNo, frames.length - 1);
			view.partNo = -1;
		});
		ACE.$('frame-prev').onclick = () => view.moveFrame(-1);
		ACE.$('frame-next').onclick = () => view.moveFrame(1);
		ACE.$('frame-time').onchange = () => ACE.app.edit(() => {
			view.frame().time = Math.max(1, Math.min(999, Math.trunc(Number(ACE.$('frame-time').value)) || 1));
		});

		ACE.$('part-add').onclick = view.addPart;
		ACE.$('part-delete').onclick = view.deletePart;
		ACE.$('part-front').onclick = () => view.orderPart(1);
		ACE.$('part-back').onclick = () => view.orderPart(-1);
		ACE.$('part-flip-x').onclick = () => view.flipPart(true);
		ACE.$('part-flip-y').onclick = () => view.flipPart(false);
		for (const key of ['dx', 'dy']) {
			ACE.$('part-' + key).onchange = () => view.editPart((part) => {
				part[key] = Math.max(-512, Math.min(512, Math.trunc(Number(ACE.$('part-' + key).value)) || 0));
			});
		}
		ACE.$('part-bank').append(new Option('描いたまま', -1), ...Array.from({ length: 16 }, (v, i) => new Option(i, i)));
		ACE.$('part-bank').onchange = () => view.editPart((part) => {
			part.bank = Number(ACE.$('part-bank').value);
		});
		ACE.$('play').onclick = view.togglePlay;
		ACE.$('onion').onchange = () => ACE.app.refresh();
		ACE.$('stage-zoom').onchange = () => {
			view.zoom = Number(ACE.$('stage-zoom').value);
			view.pan = { x: 0, y: 0 };
			ACE.app.refresh();
		};

		const stage = ACE.$('stage');
		stage.onpointerdown = (event) => view.onDown(event);
		stage.onpointermove = (event) => view.onMove(event);
		stage.onpointerup = () => view.onUp();
		stage.onpointercancel = () => view.onUp();
		let from = null;
		ACE.grab.attach(stage, {
			zoom: view.zoomBy,
			start() {
				from = view.pan;
			},
			move(dx, dy) {
				view.pan = { x: from.x + Math.round(dx), y: from.y + Math.round(dy) };
				view.refresh();
			}
		});
		requestAnimationFrame(view.tick);
	},
	//--------------------------------------------------------------------------------------------------
	// zoomBy
	// Desc		: 1段、拡大か縮小をする。マウスの下は、同じ場所に残す
	// Param	: 1 なら拡大、-1 なら縮小
	//			: イベント。null なら、基準の点を中心にする
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	zoomBy(step, event) {
		const view = ACE.viewAnim;
		const select = ACE.$('stage-zoom');
		const zoom = ACE.grab.next(Array.from(select.options, (option) => Number(option.value)), view.zoom, step);
		const box = ACE.$('stage').getBoundingClientRect();
		const [ox, oy] = view.origin();
		if (event) {
			const x = event.clientX - box.left - ox;
			const y = event.clientY - box.top - oy;
			view.pan = { x: Math.round(view.pan.x + x - x * zoom / view.zoom), y: Math.round(view.pan.y + y - y * zoom / view.zoom) };
		}
		view.zoom = zoom;
		select.value = zoom;
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// motion
	// Desc		: 選んでいる動き
	// Param	: なし
	// Return	: 動き
	//--------------------------------------------------------------------------------------------------
	motion() {
		return ACE.app.anim().motions[ACE.viewAnim.motionNo];
	},
	//--------------------------------------------------------------------------------------------------
	// frame
	// Desc		: 選んでいるコマ
	// Param	: なし
	// Return	: コマ
	//--------------------------------------------------------------------------------------------------
	frame() {
		return ACE.viewAnim.motion().frames[ACE.viewAnim.frameNo];
	},
	//--------------------------------------------------------------------------------------------------
	// part
	// Desc		: 選んでいる部品
	// Param	: なし
	// Return	: 部品。なければ undefined
	//--------------------------------------------------------------------------------------------------
	part() {
		return ACE.viewAnim.frame().parts[ACE.viewAnim.partNo];
	},
	//--------------------------------------------------------------------------------------------------
	// reset
	// Desc		: 選び直す。アニメーションやファイルが変わったとき
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	reset() {
		ACE.viewAnim.stop();
		ACE.viewAnim.motionNo = 0;
		ACE.viewAnim.frameNo = 0;
		ACE.viewAnim.partNo = -1;
	},
	//--------------------------------------------------------------------------------------------------
	// stop
	// Desc		: 再生を止める
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	stop() {
		ACE.viewAnim.isPlaying = false;
		ACE.viewAnim.playNo = 0;
		ACE.viewAnim.playTime = 0;
	},
	//--------------------------------------------------------------------------------------------------
	// getSelect
	// Desc		: 取り消しのために、選んでいるものを控える
	// Param	: なし
	// Return	: 控え
	//--------------------------------------------------------------------------------------------------
	getSelect() {
		return [ACE.viewAnim.motionNo, ACE.viewAnim.frameNo, ACE.viewAnim.partNo];
	},
	//--------------------------------------------------------------------------------------------------
	// setSelect
	// Desc		: getSelect の控えに戻す
	// Param	: 控え
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setSelect(select) {
		ACE.viewAnim.stop();
		[ACE.viewAnim.motionNo, ACE.viewAnim.frameNo, ACE.viewAnim.partNo] = select;
	},
	//--------------------------------------------------------------------------------------------------
	// colorsOf
	// Desc		: キャラジェネに使う色の並び。16色の面なら、選んでいるパレット。ほかの面は、そのキャラジェネと組のパレット
	// Param	: キャラジェネ
	// Return	: 色の並び
	//--------------------------------------------------------------------------------------------------
	colorsOf(sheet) {
		const own = ACE.project.find(ACE.app.project.palettes, sheet.palette);
		return ((ACE.app.mode === 'anim') && !ACE.project.isBanked(sheet.info) && own) ? own.colors : ACE.app.palette().colors;
	},
	//--------------------------------------------------------------------------------------------------
	// addFrame
	// Desc		: コマを足す。今のコマを写して、すぐ後ろに入れる
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	addFrame() {
		ACE.app.edit(() => {
			const view = ACE.viewAnim;
			view.motion().frames.splice(view.frameNo + 1, 0, structuredClone(view.frame()));
			view.frameNo++;
		});
	},
	//--------------------------------------------------------------------------------------------------
	// moveFrame
	// Desc		: コマの順番を変える
	// Param	: -1=前へ、1=後ろへ
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	moveFrame(step) {
		const view = ACE.viewAnim;
		const to = view.frameNo + step;
		if ((to >= 0) && (to < view.motion().frames.length)) {
			ACE.app.edit(() => {
				const frames = view.motion().frames;
				frames.splice(to, 0, frames.splice(view.frameNo, 1)[0]);
				view.frameNo = to;
			});
		}
	},
	//--------------------------------------------------------------------------------------------------
	// selectFrame
	// Desc		: コマを選ぶ
	// Param	: 番号
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	selectFrame(no) {
		const view = ACE.viewAnim;
		view.stop();
		view.frameNo = no;
		view.partNo = Math.min(view.partNo, view.frame().parts.length - 1);
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// addPart
	// Desc		: シートの枠の中を、部品として、一番手前に置く。下の真ん中が、基準の点に来る
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	addPart() {
		// スプライトの番号は 16x16 ごとなので、枠がずれていれば、外側に広げて切り出す
		const unit = ACE.app.sheet().info.unit;
		const cursor = ACE.app.cursor();
		const x = Math.floor(cursor.x / unit) * unit;
		const y = Math.floor(cursor.y / unit) * unit;
		const w = Math.ceil((cursor.x + cursor.w) / unit) * unit - x;
		const h = Math.ceil((cursor.y + cursor.h) / unit) * unit - y;
		ACE.app.edit((sheet) => {
			const view = ACE.viewAnim;
			view.stop();
			view.partNo = view.frame().parts.push({
				chargen: sheet.name, x: x, y: y, w: w, h: h,
				dx: -w / 2, dy: -h, flipX: false, flipY: false, bank: -1
			}) - 1;
		});
		if ((w !== cursor.w) || (h !== cursor.h)) {
			ACE.app.message('スプライトは 16×16 ごとなので、' + w + '×' + h + ' に広げて置きました');
		}
	},
	//--------------------------------------------------------------------------------------------------
	// editPart
	// Desc		: 選んでいる部品を変える
	// Param	: 変える関数（部品）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	editPart(change) {
		if (ACE.viewAnim.part()) {
			ACE.app.edit(() => change(ACE.viewAnim.part()));
		}
	},
	//--------------------------------------------------------------------------------------------------
	// deletePart
	// Desc		: 選んでいる部品を消す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	deletePart() {
		const view = ACE.viewAnim;
		view.editPart(() => {
			view.frame().parts.splice(view.partNo, 1);
			view.partNo = Math.min(view.partNo, view.frame().parts.length - 1);
		});
	},
	//--------------------------------------------------------------------------------------------------
	// orderPart
	// Desc		: 選んでいる部品を、手前か奥へ、1つ動かす
	// Param	: 1=手前へ、-1=奥へ
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	orderPart(step) {
		const view = ACE.viewAnim;
		const to = view.partNo + step;
		if (view.part() && (to >= 0) && (to < view.frame().parts.length)) {
			view.editPart(() => {
				const parts = view.frame().parts;
				parts.splice(to, 0, parts.splice(view.partNo, 1)[0]);
				view.partNo = to;
			});
		}
	},
	//--------------------------------------------------------------------------------------------------
	// flipPart
	// Desc		: 選んでいる部品を反転する
	// Param	: 左右なら true
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	flipPart(isX) {
		ACE.viewAnim.editPart((part) => {
			if (isX) {
				part.flipX = !part.flipX;
			}
			else {
				part.flipY = !part.flipY;
			}
		});
	},
	//--------------------------------------------------------------------------------------------------
	// nudgePart
	// Desc		: 選んでいる部品を、少し動かす
	// Param	: X
	//			: Y
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	nudgePart(dx, dy) {
		ACE.viewAnim.editPart((part) => {
			part.dx += dx;
			part.dy += dy;
		});
	},
	//--------------------------------------------------------------------------------------------------
	// origin
	// Desc		: 基準の点の、画面の中の位置
	// Param	: なし
	// Return	: [X, Y]
	//--------------------------------------------------------------------------------------------------
	origin() {
		const pan = ACE.viewAnim.pan;
		return [ACE.STAGE_W / 2 + pan.x, Math.round(ACE.STAGE_H * 0.75) + pan.y];
	},
	//--------------------------------------------------------------------------------------------------
	// onDown
	// Desc		: 部品をつかむ。透明なところは、後ろの部品に抜ける
	// Param	: イベント
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onDown(event) {
		const view = ACE.viewAnim;
		const box = ACE.$('stage').getBoundingClientRect();
		const [ox, oy] = view.origin();
		const x = Math.floor((event.clientX - box.left - ox) / view.zoom);
		const y = Math.floor((event.clientY - box.top - oy) / view.zoom);
		if ((event.button !== 0) || (ACE.app.before !== null)) {
			return;
		}
		view.stop();
		const parts = view.frame().parts;
		view.partNo = -1;
		for (let no = parts.length - 1; (no >= 0) && (view.partNo < 0); no--) {
			const part = parts[no];
			const sheet = ACE.project.find(ACE.app.project.chargens, part.chargen);
			const px = part.flipX ? (part.w - 1 - (x - part.dx)) : (x - part.dx);
			const py = part.flipY ? (part.h - 1 - (y - part.dy)) : (y - part.dy);
			if (sheet && (px >= 0) && (py >= 0) && (px < part.w) && (py < part.h) && (sheet.dots[(part.y + py) * sheet.info.w + part.x + px] !== 0)) {
				view.partNo = no;
			}
		}
		if (view.partNo >= 0) {
			ACE.$('stage').setPointerCapture(event.pointerId);
			view.drag = { x: event.clientX, y: event.clientY, dx: view.part().dx, dy: view.part().dy };
		}
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// onMove
	// Desc		: つかんだ部品を動かす
	// Param	: イベント
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onMove(event) {
		const view = ACE.viewAnim;
		if (view.drag === null) {
			return;
		}
		const dx = view.drag.dx + Math.round((event.clientX - view.drag.x) / view.zoom);
		const dy = view.drag.dy + Math.round((event.clientY - view.drag.y) / view.zoom);
		if ((dx !== view.part().dx) || (dy !== view.part().dy)) {
			ACE.app.begin();						// 動いたときだけ、取り消しの1回分にする
			view.part().dx = dx;
			view.part().dy = dy;
			view.refresh();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// onUp
	// Desc		: 部品を離す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onUp() {
		if (ACE.viewAnim.drag !== null) {
			ACE.viewAnim.drag = null;
			ACE.app.end();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// togglePlay
	// Desc		: 再生する、止める
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	togglePlay() {
		const view = ACE.viewAnim;
		const isPlaying = !view.isPlaying;
		view.stop();
		view.isPlaying = isPlaying;
		view.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// tick
	// Desc		: 画面の書き換えごとに呼ばれる。時間の分だけ進める
	// Param	: 時刻（ミリ秒）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	tick(clock) {
		const view = ACE.viewAnim;
		requestAnimationFrame(view.tick);
		const passed = Math.min(0.25, (clock - view.lastClock) / 1000) * ACE.VSYNC_RATE;
		view.lastClock = clock;
		if (!view.isPlaying || (ACE.app.mode !== 'anim')) {
			return;
		}
		const frames = view.motion().frames;
		view.playTime += passed;
		while (view.playTime >= frames[view.playNo].time) {
			view.playTime -= frames[view.playNo].time;
			view.playNo = (view.playNo + 1) % frames.length;
		}
		view.drawStage();
	},
	//--------------------------------------------------------------------------------------------------
	// drawFrame
	// Desc		: 1コマを描く。部品は、並びの最初が一番奥
	// Param	: 描く先
	//			: コマ
	//			: 基準の点の X
	//			: 基準の点の Y
	//			: 倍率
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawFrame(g, frame, ox, oy, scale) {
		g.imageSmoothingEnabled = false;
		for (const part of frame.parts) {
			const sheet = ACE.project.find(ACE.app.project.chargens, part.chargen);
			if (!sheet || (part.y + part.h > sheet.info.h)) {
				continue;
			}
			const canvas = ACE.image.toCanvas(sheet, ACE.viewAnim.colorsOf(sheet), part, part.bank);
			g.save();
			g.translate(ox + (part.dx + (part.flipX ? part.w : 0)) * scale, oy + (part.dy + (part.flipY ? part.h : 0)) * scale);
			g.scale(part.flipX ? -scale : scale, part.flipY ? -scale : scale);
			g.drawImage(canvas, 0, 0);
			g.restore();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// drawStage
	// Desc		: 組み立ての画面を描く
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawStage() {
		const view = ACE.viewAnim;
		const g = ACE.$('stage').getContext('2d');
		const frames = view.motion().frames;
		const s = view.zoom;
		const [ox, oy] = view.origin();
		g.fillStyle = '#4d5878';
		g.fillRect(0, 0, ACE.STAGE_W, ACE.STAGE_H);
		g.fillStyle = 'rgba(0,0,0,0.3)';
		g.fillRect(0, oy, ACE.STAGE_W, 1);
		if (view.isPlaying) {
			view.drawFrame(g, frames[view.playNo], ox, oy, s);
			return;
		}
		g.fillRect(ox, 0, 1, ACE.STAGE_H);
		if (ACE.$('onion').checked && (frames.length > 1)) {
			g.globalAlpha = 0.3;
			view.drawFrame(g, frames[(view.frameNo + frames.length - 1) % frames.length], ox, oy, s);
			g.globalAlpha = 1;
		}
		view.drawFrame(g, view.frame(), ox, oy, s);
		const part = view.part();
		if (part) {
			g.strokeStyle = '#ffd35a';
			g.strokeRect(ox + part.dx * s - 0.5, oy + part.dy * s - 0.5, part.w * s + 1, part.h * s + 1);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// makeThumbnail
	// Desc		: コマの小さな絵を作る。中身が収まる大きさに縮める
	// Param	: コマ
	//			: 大きさ（ドット）
	// Return	: キャンバス
	//--------------------------------------------------------------------------------------------------
	makeThumbnail(frame, size) {
		const canvas = document.createElement('canvas');
		canvas.width = size;
		canvas.height = size;
		if (frame.parts.length > 0) {
			const left = Math.min(...frame.parts.map((p) => p.dx));
			const top = Math.min(...frame.parts.map((p) => p.dy));
			const w = Math.max(...frame.parts.map((p) => p.dx + p.w)) - left;
			const h = Math.max(...frame.parts.map((p) => p.dy + p.h)) - top;
			const scale = size / Math.max(w, h);
			ACE.viewAnim.drawFrame(canvas.getContext('2d'), frame, (size - w * scale) / 2 - left * scale, (size - h * scale) / 2 - top * scale, scale);
		}
		return canvas;
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		const view = ACE.viewAnim;
		ACE.$('stage-box').hidden = (ACE.app.mode !== 'anim');
		if (ACE.app.mode !== 'anim') {
			return;
		}
		const motion = view.motion();
		ACE.$('motion').replaceChildren(...ACE.app.anim().motions.map((m, no) => new Option(m.name, no, false, no === view.motionNo)));
		ACE.$('motion-name').value = motion.name;
		ACE.$('frames').replaceChildren(...motion.frames.map((frame, no) => {
			const button = document.createElement('button');
			const label = document.createElement('span');
			label.textContent = frame.time;
			button.append(view.makeThumbnail(frame, 40), label);
			button.className = 'frame' + ((no === view.frameNo) ? ' on' : '');
			button.onclick = () => view.selectFrame(no);
			return button;
		}));
		ACE.$('frame-time').value = view.frame().time;
		const total = motion.frames.reduce((sum, f) => sum + f.time, 0);
		ACE.$('motion-info').textContent = motion.frames.length + ' コマ　' + (total / ACE.VSYNC_RATE).toFixed(2) + ' 秒';
		ACE.$('play').textContent = view.isPlaying ? '■ 止める' : '▶ 再生';

		// 部品の一覧は、上が手前
		ACE.$('parts').replaceChildren(...view.frame().parts.map((part, no) => {
			const button = document.createElement('button');
			const isLost = !ACE.project.find(ACE.app.project.chargens, part.chargen);
			button.append(view.makeThumbnail({ parts: [part] }, 20), isLost ? ('（' + part.chargen + ' がない）') : (part.chargen + '　' + part.w + '×' + part.h));
			button.className = (no === view.partNo) ? 'on' : '';
			button.onclick = () => {
				view.stop();
				view.partNo = no;
				ACE.app.refresh();
			};
			return button;
		}).reverse());
		const part = view.part();
		for (const id of ['part-delete', 'part-front', 'part-back', 'part-flip-x', 'part-flip-y', 'part-dx', 'part-dy', 'part-bank']) {
			ACE.$(id).disabled = !part;
		}
		ACE.$('part-dx').value = part ? part.dx : '';
		ACE.$('part-dy').value = part ? part.dy : '';
		ACE.$('part-bank').value = part ? part.bank : -1;
		ACE.$('part-flip-x').classList.toggle('on', !!part && part.flipX);
		ACE.$('part-flip-y').classList.toggle('on', !!part && part.flipY);
		view.drawStage();
	}
};
