//--------------------------------------------------------------------------------------------------
// File		: view_motion.js
// Desc		: 右の、動き。シートの範囲を並べて、1枚ずつ、出す長さと位置を決めて、再生する
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.MOTION_SCALE = 2;
ACE.VSYNC_RATE = 60;
ACE.DEFAULT_TIME = 8;

ACE.viewMotion = {
	motionNo: 0,
	frameNo: -1,							// 選んでいるコマ。なければ -1
	isPlaying: false,
	playNo: 0,								// 再生しているコマ
	playTime: 0,							// そのコマを出してからの時間（1/60 秒）
	lastClock: 0,

	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: 使えるようにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		const view = ACE.viewMotion;
		ACE.$('motion').onchange = () => {
			view.motionNo = ACE.$('motion').selectedIndex;
			view.frameNo = -1;
			view.playNo = 0;
			ACE.app.refresh();
		};
		ACE.$('motion-name').onchange = () => ACE.app.edit(() => {
			view.motion().name = ACE.$('motion-name').value || '名前なし';
		});
		ACE.$('motion-add').onclick = () => ACE.app.edit((sheet) => {
			sheet.motions.push({ name: '動き' + (sheet.motions.length + 1), frames: [] });
			view.motionNo = sheet.motions.length - 1;
			view.frameNo = -1;
		});
		ACE.$('motion-delete').onclick = () => ACE.app.edit((sheet) => {
			sheet.motions.splice(view.motionNo, 1);
			if (sheet.motions.length === 0) {
				sheet.motions.push({ name: '動き1', frames: [] });
			}
			view.clamp();
		});
		ACE.$('frame-add').onclick = view.addFrame;
		ACE.$('frame-delete').onclick = () => view.editFrame((frames) => {
			frames.splice(view.frameNo, 1);
			view.clamp();
		});
		ACE.$('frame-prev').onclick = () => view.moveFrame(-1);
		ACE.$('frame-next').onclick = () => view.moveFrame(1);
		for (const [id, key, low, high] of [['frame-time', 'time', 1, 999], ['frame-dx', 'dx', -256, 256], ['frame-dy', 'dy', -256, 256]]) {
			ACE.$(id).onchange = () => view.editFrame((frames) => {
				frames[view.frameNo][key] = Math.max(low, Math.min(high, Math.trunc(Number(ACE.$(id).value)) || 0));
			});
		}
		ACE.$('play').onclick = view.togglePlay;
		ACE.$('onion').onchange = () => ACE.app.refresh();
		requestAnimationFrame(view.tick);
	},
	//--------------------------------------------------------------------------------------------------
	// motion
	// Desc		: 選んでいる動き
	// Param	: なし
	// Return	: 動き
	//--------------------------------------------------------------------------------------------------
	motion() {
		return ACE.app.sheet().motions[ACE.viewMotion.motionNo];
	},
	//--------------------------------------------------------------------------------------------------
	// reset
	// Desc		: 選び直す。面やファイルが変わったとき
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	reset() {
		ACE.viewMotion.motionNo = 0;
		ACE.viewMotion.frameNo = -1;
		ACE.viewMotion.playNo = 0;
		ACE.viewMotion.playTime = 0;
	},
	//--------------------------------------------------------------------------------------------------
	// clamp
	// Desc		: 選んでいるものが、なくなっていたら、近いものにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	clamp() {
		const view = ACE.viewMotion;
		view.motionNo = Math.min(view.motionNo, ACE.app.sheet().motions.length - 1);
		view.frameNo = Math.min(view.frameNo, view.motion().frames.length - 1);
	},
	//--------------------------------------------------------------------------------------------------
	// addFrame
	// Desc		: 今の枠の中を、コマにして足す。選んでいるコマの後ろに入る
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	addFrame() {
		const view = ACE.viewMotion;
		ACE.app.edit((sheet, area) => {
			const frames = view.motion().frames;
			const near = frames[view.frameNo] || frames[frames.length - 1] || { time: ACE.DEFAULT_TIME, dx: 0, dy: 0 };
			const at = (view.frameNo < 0) ? frames.length : (view.frameNo + 1);
			frames.splice(at, 0, { x: area.x, y: area.y, w: area.w, h: area.h, time: near.time, dx: near.dx, dy: near.dy });
			view.frameNo = at;
		});
	},
	//--------------------------------------------------------------------------------------------------
	// editFrame
	// Desc		: 選んでいるコマを変える
	// Param	: 変える関数（コマの配列）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	editFrame(change) {
		if (ACE.viewMotion.frameNo >= 0) {
			ACE.app.edit(() => change(ACE.viewMotion.motion().frames));
		}
	},
	//--------------------------------------------------------------------------------------------------
	// moveFrame
	// Desc		: 選んでいるコマの順番を変える
	// Param	: -1=前へ、1=後ろへ
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	moveFrame(step) {
		const view = ACE.viewMotion;
		const to = view.frameNo + step;
		if ((view.frameNo < 0) || (to < 0) || (to >= view.motion().frames.length)) {
			return;
		}
		view.editFrame((frames) => {
			frames.splice(to, 0, frames.splice(view.frameNo, 1)[0]);
			view.frameNo = to;
		});
	},
	//--------------------------------------------------------------------------------------------------
	// select
	// Desc		: コマを選ぶ。枠も、そこへ動く
	// Param	: 番号
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	select(no) {
		const frame = ACE.viewMotion.motion().frames[no];
		ACE.viewMotion.frameNo = no;
		ACE.app.setCursor(frame.x, frame.y, frame.w, frame.h);
		ACE.viewSheet.scrollToCursor();
	},
	//--------------------------------------------------------------------------------------------------
	// ghost
	// Desc		: 拡大した絵に透かして出す、1つ前のコマ
	// Param	: なし
	// Return	: { area, dx, dy }。出さないなら null
	//--------------------------------------------------------------------------------------------------
	ghost() {
		const view = ACE.viewMotion;
		const frames = view.motion().frames;
		if (!ACE.$('onion').checked || (view.frameNo < 0) || (frames.length < 2)) {
			return null;
		}
		const now = frames[view.frameNo];
		const area = ACE.app.cursor();
		if ((now.x !== area.x) || (now.y !== area.y)) {
			return null;							// 枠が、ほかのところへ動いている
		}
		const before = frames[(view.frameNo + frames.length - 1) % frames.length];
		return { area: before, dx: before.dx - now.dx, dy: before.dy - now.dy };
	},
	//--------------------------------------------------------------------------------------------------
	// togglePlay
	// Desc		: 再生する、止める
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	togglePlay() {
		const view = ACE.viewMotion;
		view.isPlaying = !view.isPlaying;
		view.playNo = 0;
		view.playTime = 0;
		view.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// tick
	// Desc		: 画面の書き換えごとに呼ばれる。時間の分だけ進める
	// Param	: 時刻（ミリ秒）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	tick(clock) {
		const view = ACE.viewMotion;
		requestAnimationFrame(view.tick);
		const passed = Math.min(0.25, (clock - view.lastClock) / 1000) * ACE.VSYNC_RATE;
		view.lastClock = clock;
		const frames = view.motion().frames;
		if (!view.isPlaying || (frames.length === 0)) {
			return;
		}
		view.playNo %= frames.length;
		view.playTime += passed;
		while (view.playTime >= frames[view.playNo].time) {
			view.playTime -= frames[view.playNo].time;
			view.playNo = (view.playNo + 1) % frames.length;
		}
		view.drawScreen();
	},
	//--------------------------------------------------------------------------------------------------
	// drawScreen
	// Desc		: 再生の画面を描く。十字の位置が、基準の点。コマの左上が、そこから (dx, dy) だけずれる
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawScreen() {
		const view = ACE.viewMotion;
		const canvas = ACE.$('screen');
		const g = canvas.getContext('2d');
		const s = ACE.MOTION_SCALE;
		const frames = view.motion().frames;
		const frame = frames[view.isPlaying ? (view.playNo % Math.max(1, frames.length)) : view.frameNo];
		g.imageSmoothingEnabled = false;
		g.fillStyle = '#4d5878';
		g.fillRect(0, 0, canvas.width, canvas.height);
		if (frames.length === 0) {
			return;
		}
		// 全部のコマが、真ん中に収まるように置く
		const left = Math.min(...frames.map((f) => f.dx));
		const top = Math.min(...frames.map((f) => f.dy));
		const right = Math.max(...frames.map((f) => f.dx + f.w));
		const bottom = Math.max(...frames.map((f) => f.dy + f.h));
		const ox = Math.round((canvas.width / s - (right - left)) / 2) - left;
		const oy = Math.round((canvas.height / s - (bottom - top)) / 2) - top;
		g.fillStyle = 'rgba(0,0,0,0.35)';
		g.fillRect(0, (oy + bottom) * s, canvas.width, 1);
		g.fillRect(ox * s - 4, oy * s, 9, 1);
		g.fillRect(ox * s, oy * s - 4, 1, 9);
		if (frame) {
			g.drawImage(ACE.image.toCanvas(ACE.app.sheet(), frame), (ox + frame.dx) * s, (oy + frame.dy) * s, frame.w * s, frame.h * s);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		const view = ACE.viewMotion;
		const sheet = ACE.app.sheet();
		const motion = view.motion();
		ACE.$('motion').replaceChildren(...sheet.motions.map((m, no) => new Option(m.name, no, false, no === view.motionNo)));
		ACE.$('motion-name').value = motion.name;
		ACE.$('frames').replaceChildren(...motion.frames.map((frame, no) => {
			const button = document.createElement('button');
			const canvas = ACE.image.toCanvas(sheet, frame);
			const size = 44 / Math.max(frame.w, frame.h);
			canvas.style.width = (frame.w * size) + 'px';
			canvas.style.height = (frame.h * size) + 'px';
			const label = document.createElement('span');
			label.textContent = frame.time;
			button.append(canvas, label);
			button.className = 'frame' + ((no === view.frameNo) ? ' on' : '');
			button.onclick = () => view.select(no);
			return button;
		}));
		const frame = motion.frames[view.frameNo];
		for (const [id, key] of [['frame-time', 'time'], ['frame-dx', 'dx'], ['frame-dy', 'dy']]) {
			ACE.$(id).disabled = !frame;
			ACE.$(id).value = frame ? frame[key] : '';
		}
		for (const id of ['frame-delete', 'frame-prev', 'frame-next']) {
			ACE.$(id).disabled = !frame;
		}
		const total = motion.frames.reduce((sum, f) => sum + f.time, 0);
		ACE.$('motion-info').textContent = motion.frames.length + ' コマ　' + (total / ACE.VSYNC_RATE).toFixed(2) + ' 秒';
		ACE.$('play').textContent = view.isPlaying ? '■ 止める' : '▶ 再生';
		view.drawScreen();
	}
};
