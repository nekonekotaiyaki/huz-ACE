//--------------------------------------------------------------------------------------------------
// File		: grab.js
// Desc		: 絵の拡大と、つかんで送るところ。ドット、アニメーション、マップの、3つの画面で同じ操作にする
//			: ホイールで、マウスの場所を中心に拡大する。真ん中のボタンか、スペースを押しながらのドラッグで送る
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.WHEEL_STEP = 50;							// この量だけ回ったら、1段。タッチパッドは、細かく届くので、ためる

ACE.grab = {
	isSpace: false,							// スペースを押しているか

	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: スペースを見張る
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		document.addEventListener('keyup', (event) => {
			if (event.key === ' ') {
				ACE.grab.setSpace(false);
			}
		});
		window.addEventListener('blur', () => ACE.grab.setSpace(false));
	},
	//--------------------------------------------------------------------------------------------------
	// setSpace
	// Desc		: スペースを押しているかを決める。押している間は、手の形のカーソルになる
	// Param	: 押しているなら true
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setSpace(isDown) {
		ACE.grab.isSpace = isDown;
		document.body.classList.toggle('grab', isDown);
	},
	//--------------------------------------------------------------------------------------------------
	// attach
	// Desc		: 画面に、拡大と、送る操作を付ける
	// Param	: 画面
	//			: { zoom(段, イベント), start(), move(右へ何ドット分, 下へ) }。start は、送る前の場所を控える
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	attach(element, view) {
		let rest = 0;
		let from = null;
		element.addEventListener('wheel', (event) => {
			event.preventDefault();
			if (ACE.app.before !== null) {
				return;						// 描いている途中
			}
			rest = (Math.sign(rest) === -Math.sign(event.deltaY)) ? 0 : rest;
			rest += event.deltaY * ((event.deltaMode === 0) ? 1 : ACE.WHEEL_STEP);
			if (Math.abs(rest) >= ACE.WHEEL_STEP) {
				view.zoom((rest < 0) ? 1 : -1, event);
				rest = 0;
			}
		}, { passive: false });
		element.addEventListener('pointerdown', (event) => {
			if (((event.button !== 1) && !(ACE.grab.isSpace && (event.button === 0))) || (ACE.app.before !== null)) {
				return;
			}
			event.preventDefault();
			event.stopImmediatePropagation();
			element.setPointerCapture(event.pointerId);
			from = { x: event.clientX, y: event.clientY };
			view.start();
		}, true);
		element.addEventListener('pointermove', (event) => {
			if (from !== null) {
				event.stopImmediatePropagation();
				view.move(event.clientX - from.x, event.clientY - from.y);
			}
		}, true);
		for (const name of ['pointerup', 'pointercancel']) {
			element.addEventListener(name, (event) => {
				if (from !== null) {
					event.stopImmediatePropagation();
					from = null;
				}
			}, true);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// next
	// Desc		: 段の並びから、次のものを選ぶ
	// Param	: 段の並び（小さい順）
	//			: 今の値
	//			: 1 なら大きいほう、-1 なら小さいほう
	// Return	: 次の値。端なら、今のまま
	//--------------------------------------------------------------------------------------------------
	next(list, now, step) {
		const rest = list.filter((value) => (step > 0) ? (value > now) : (value < now));
		return (rest.length === 0) ? now : ((step > 0) ? rest[0] : rest[rest.length - 1]);
	}
};
