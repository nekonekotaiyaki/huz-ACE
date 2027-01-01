//--------------------------------------------------------------------------------------------------
// File		: view_motion.js
// Desc		: アニメーションの画面。フォームを並べて、動きにする。コマは、フォームの番号と、長さと、ずらす量だけを持つ
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.VSYNC_RATE = 60;

ACE.viewAnim = {
	motionNo: 0,
	frameNo: 0,
	isFresh: false,							// 足したばかりの動きで、まだフォームを選んでいない
	isPlaying: false,
	playNo: 0,								// 再生しているコマ
	playTime: 0,							// そのコマを出してからの時間（1/60 秒）
	playCount: 0,							// 終わりまで出した回数
	lastClock: 0,
	drag: null,								// コマをずらしている途中なら、{ x, y, dx, dy }

	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: 使えるようにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		const view = ACE.viewAnim;
		const number = (id, low, high) => Math.max(low, Math.min(high, Math.trunc(Number(ACE.$(id).value)) || 0));
		ACE.$('motion').onchange = () => {
			const no = ACE.$('motion').selectedIndex;
			view.reset();
			view.motionNo = no;
			ACE.app.refresh();
		};
		ACE.$('motion-name').onchange = () => ACE.app.edit(() => {
			view.motion().name = ACE.$('motion-name').value || '名前なし';
		});
		ACE.$('motion-loop').onchange = () => ACE.app.edit(() => {
			view.motion().loop = number('motion-loop', 0, 999);
		});
		ACE.$('motion-add').onclick = () => ACE.app.edit(() => {
			const motions = ACE.app.anim().motions;
			motions.push(ACE.project.createMotion('動き' + (motions.length + 1)));
			view.reset();
			view.motionNo = motions.length - 1;
			view.isFresh = true;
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
		ACE.$('frame-delete').onclick = view.deleteFrame;
		ACE.$('frame-prev').onclick = () => view.moveFrame(-1);
		ACE.$('frame-next').onclick = () => view.moveFrame(1);
		ACE.$('frame-time').onchange = () => ACE.app.edit(() => {
			view.frame().time = number('frame-time', 1, 999) || 1;
		});
		for (const key of ['dx', 'dy']) {
			ACE.$('frame-' + key).onchange = () => ACE.app.edit(() => {
				view.frame()[key] = number('frame-' + key, -512, 512);
			});
		}
		ACE.$('frame-form').onchange = () => ACE.app.edit(() => {
			view.frame().form = ACE.$('frame-form').selectedIndex;
		});
		ACE.$('frame-edit').onclick = () => {
			ACE.viewForm.selectForm(view.frame().form);
			ACE.app.setMode('form');
		};
		ACE.$('play').onclick = view.togglePlay;
		requestAnimationFrame(view.tick);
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
	// reset
	// Desc		: 選び直す。アニメーションやファイルが変わったとき
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	reset() {
		ACE.viewAnim.stop();
		ACE.viewAnim.isFresh = false;
		ACE.viewAnim.motionNo = 0;
		ACE.viewAnim.frameNo = 0;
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
		ACE.viewAnim.playCount = 0;
	},
	//--------------------------------------------------------------------------------------------------
	// insertFrame
	// Desc		: コマを、今のコマのすぐ後ろに入れて、選ぶ
	// Param	: コマ
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	insertFrame(frame) {
		ACE.app.edit(() => {
			const view = ACE.viewAnim;
			view.stop();
			view.motion().frames.splice(view.frameNo + 1, 0, frame);
			view.frameNo++;
		});
	},
	//--------------------------------------------------------------------------------------------------
	// addFrame
	// Desc		: 今のコマを写して足す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	addFrame() {
		ACE.viewAnim.insertFrame(structuredClone(ACE.viewAnim.frame()));
	},
	//--------------------------------------------------------------------------------------------------
	// useForm
	// Desc		: フォームを、コマとして足す。足したばかりの動きなら、最初のコマを、そのフォームにする
	// Param	: フォームの番号
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	useForm(no) {
		const view = ACE.viewAnim;
		const frames = view.motion().frames;
		const isFirst = (frames.length === 1) && (view.isFresh || (ACE.app.anim().forms[frames[0].form].parts.length === 0));
		view.isFresh = false;
		if (isFirst) {
			ACE.app.edit(() => {
				view.frame().form = no;
			});
			return;
		}
		view.insertFrame({ time: view.frame().time, form: no, dx: 0, dy: 0 });
	},
	//--------------------------------------------------------------------------------------------------
	// deleteFrame
	// Desc		: 今のコマを消す。最後の1コマは残す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	deleteFrame() {
		const view = ACE.viewAnim;
		if (view.motion().frames.length < 2) {
			ACE.app.message('最後の1コマは、消せません');
			return;
		}
		ACE.app.edit(() => {
			view.stop();
			view.motion().frames.splice(view.frameNo, 1);
			view.frameNo = Math.min(view.frameNo, view.motion().frames.length - 1);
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
		ACE.viewAnim.stop();
		ACE.viewAnim.frameNo = no;
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// nudge
	// Desc		: 今のコマを、少しずらす
	// Param	: X
	//			: Y
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	nudge(dx, dy) {
		ACE.app.edit(() => {
			ACE.viewAnim.frame().dx += dx;
			ACE.viewAnim.frame().dy += dy;
		});
	},
	//--------------------------------------------------------------------------------------------------
	// onDown
	// Desc		: 絵をつかむ。ポーズはそのままで、コマの場所だけがずれる
	// Param	: イベント
	//			: 点
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onDown(event, at) {
		const view = ACE.viewAnim;
		if (event.button !== 0) {
			return;
		}
		view.stop();
		view.drag = { x: at.x, y: at.y, dx: view.frame().dx, dy: view.frame().dy };
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// onMove
	// Desc		: つかんだ絵を動かす
	// Param	: イベント
	//			: 点
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onMove(event, at) {
		const view = ACE.viewAnim;
		if (view.drag === null) {
			return;
		}
		const dx = view.drag.dx + at.x - view.drag.x;
		const dy = view.drag.dy + at.y - view.drag.y;
		if ((dx !== view.frame().dx) || (dy !== view.frame().dy)) {
			ACE.app.begin();						// 動いたときだけ、取り消しの1回分にする
			view.frame().dx = dx;
			view.frame().dy = dy;
			view.refresh();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// onUp
	// Desc		: 離したとき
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
		const motion = view.motion();
		view.playTime += passed;
		while (view.playTime >= motion.frames[view.playNo].time) {
			view.playTime -= motion.frames[view.playNo].time;
			view.playNo = (view.playNo + 1) % motion.frames.length;
			view.playCount += (view.playNo === 0) ? 1 : 0;
			if ((motion.loop > 0) && (view.playCount >= motion.loop)) {
				view.stop();
				view.frameNo = motion.frames.length - 1;	// 決めた回数で終わったら、最後のコマで止まる
				ACE.app.refresh();
				return;
			}
		}
		view.drawStage();
	},
	//--------------------------------------------------------------------------------------------------
	// drawFrame
	// Desc		: 1コマを描く
	// Param	: 描く先
	//			: コマ
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawFrame(g, frame) {
		const s = ACE.stage.zoom;
		const [ox, oy] = ACE.stage.origin();
		ACE.stage.drawParts(g, ACE.app.anim().forms[frame.form].parts, ox + frame.dx * s, oy + frame.dy * s, s);
	},
	//--------------------------------------------------------------------------------------------------
	// drawStage
	// Desc		: 画面を描く
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawStage() {
		const view = ACE.viewAnim;
		const g = ACE.$('stage').getContext('2d');
		const frames = view.motion().frames;
		ACE.stage.drawBack(g, !view.isPlaying);
		if (view.isPlaying) {
			view.drawFrame(g, frames[view.playNo]);
			return;
		}
		if (ACE.$('onion').checked && (frames.length > 1)) {
			g.globalAlpha = 0.3;
			view.drawFrame(g, frames[(view.frameNo + frames.length - 1) % frames.length]);
			g.globalAlpha = 1;
		}
		view.drawFrame(g, view.frame());
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		const view = ACE.viewAnim;
		if (ACE.app.mode !== 'anim') {
			return;
		}
		const motion = view.motion();
		const forms = ACE.app.anim().forms;
		const frame = view.frame();
		ACE.$('motion').replaceChildren(...ACE.app.anim().motions.map((m, no) => new Option(m.name, no, false, no === view.motionNo)));
		ACE.$('motion-name').value = motion.name;
		ACE.$('motion-loop').value = motion.loop;
		ACE.$('frames').replaceChildren(...motion.frames.map((item, no) =>
			ACE.stage.makeButton(forms[item.form].parts, item.time, no === view.frameNo, () => view.selectFrame(no))));
		ACE.$('uses').replaceChildren(...forms.map((form, no) =>
			ACE.stage.makeButton(form.parts, form.name, no === frame.form, () => view.useForm(no))));
		ACE.$('frame-form').replaceChildren(...forms.map((form, no) => new Option(form.name, no, false, no === frame.form)));
		ACE.$('frame-time').value = frame.time;
		ACE.$('frame-dx').value = frame.dx;
		ACE.$('frame-dy').value = frame.dy;
		const total = motion.frames.reduce((sum, item) => sum + item.time, 0);
		ACE.$('motion-info').textContent = motion.frames.length + ' コマ　' + (total / ACE.VSYNC_RATE).toFixed(2) + ' 秒';
		ACE.$('play').textContent = view.isPlaying ? '■ 止める' : '▶ 再生';
		view.drawStage();
	}
};
