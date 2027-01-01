//--------------------------------------------------------------------------------------------------
// File		: stage.js
// Desc		: フォームとアニメーションの画面で、一緒に使うところ。部品を重ねて描く、拡大する、送る
//			: 座標は、十字の位置（基準の点）から数える。足元を基準の点に合わせておくと、大きさの違うポーズでも、ずれない
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.STAGE_W = 512;
ACE.STAGE_H = 480;

ACE.stage = {
	zoom: 4,
	pan: { x: 0, y: 0 },					// 画面を送った量

	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: 使えるようにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		const stage = ACE.$('stage');
		const view = () => (ACE.app.mode === 'form') ? ACE.viewForm : ACE.viewAnim;
		let from = null;
		ACE.grab.attach(stage, {
			zoom: ACE.stage.zoomBy,
			start() {
				from = ACE.stage.pan;
			},
			move(dx, dy) {
				ACE.stage.pan = { x: from.x + Math.round(dx), y: from.y + Math.round(dy) };
				view().refresh();
			}
		});
		stage.onpointerdown = (event) => {
			if (ACE.app.before === null) {
				stage.setPointerCapture(event.pointerId);
				view().onDown(event, ACE.stage.toPoint(event));
			}
		};
		stage.onpointermove = (event) => view().onMove(event, ACE.stage.toPoint(event));
		stage.onpointerup = () => view().onUp();
		stage.onpointercancel = () => view().onUp();
		stage.oncontextmenu = (event) => event.preventDefault();
		ACE.$('onion').onchange = () => ACE.app.refresh();
		ACE.$('stage-zoom').onchange = () => {
			ACE.stage.zoom = Number(ACE.$('stage-zoom').value);
			ACE.stage.pan = { x: 0, y: 0 };
			ACE.app.refresh();
		};
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 画面の出し入れ
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		const mode = ACE.app.mode;
		ACE.$('stage-box').hidden = !ACE.app.isAnimating();
		ACE.$('anim-tools').hidden = !ACE.app.isAnimating();
		for (const id of ['form-box', 'form-tools', 'part-box', 'magnet-label', 'form-info']) {
			ACE.$(id).hidden = (mode !== 'form');
		}
		for (const id of ['frame-box', 'frame-tools', 'use-box', 'play-tools']) {
			ACE.$(id).hidden = (mode !== 'anim');
		}
	},
	//--------------------------------------------------------------------------------------------------
	// zoomBy
	// Desc		: 1段、拡大か縮小をする。マウスの下は、同じ場所に残す
	// Param	: 1 なら拡大、-1 なら縮小
	//			: イベント。null なら、基準の点を中心にする
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	zoomBy(step, event) {
		const select = ACE.$('stage-zoom');
		const old = ACE.stage.zoom;
		const zoom = ACE.grab.next(Array.from(select.options, (option) => Number(option.value)), old, step);
		if (event) {
			const box = ACE.$('stage').getBoundingClientRect();
			const [ox, oy] = ACE.stage.origin();
			const pan = ACE.stage.pan;
			const x = event.clientX - box.left - ox;
			const y = event.clientY - box.top - oy;
			ACE.stage.pan = { x: Math.round(pan.x + x - x * zoom / old), y: Math.round(pan.y + y - y * zoom / old) };
		}
		ACE.stage.zoom = zoom;
		select.value = zoom;
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// origin
	// Desc		: 基準の点の、画面の中の位置
	// Param	: なし
	// Return	: [X, Y]
	//--------------------------------------------------------------------------------------------------
	origin() {
		return [ACE.STAGE_W / 2 + ACE.stage.pan.x, Math.round(ACE.STAGE_H * 0.75) + ACE.stage.pan.y];
	},
	//--------------------------------------------------------------------------------------------------
	// toPoint
	// Desc		: マウスの位置を、基準の点から数えたドットにする
	// Param	: イベント
	// Return	: { x, y }
	//--------------------------------------------------------------------------------------------------
	toPoint(event) {
		const box = ACE.$('stage').getBoundingClientRect();
		const [ox, oy] = ACE.stage.origin();
		return { x: Math.floor((event.clientX - box.left - ox) / ACE.stage.zoom), y: Math.floor((event.clientY - box.top - oy) / ACE.stage.zoom) };
	},
	//--------------------------------------------------------------------------------------------------
	// colorsOf
	// Desc		: キャラジェネに使う色の並び。16本に分けて使う面なら、選んでいるパレット。ほかの面は、そのキャラジェネと組のパレット
	// Param	: キャラジェネ
	// Return	: 色の並び
	//--------------------------------------------------------------------------------------------------
	colorsOf(sheet) {
		const own = ACE.project.find(ACE.app.project.palettes, sheet.palette);
		return (ACE.app.isAnimating() && !ACE.project.isBanked(sheet.info) && own) ? own.colors : ACE.app.palette().colors;
	},
	//--------------------------------------------------------------------------------------------------
	// hitPart
	// Desc		: 部品の、透明でないところか
	// Param	: 部品
	//			: 点（基準の点から）
	// Return	: そうなら true
	//--------------------------------------------------------------------------------------------------
	hitPart(part, at) {
		const sheet = ACE.project.find(ACE.app.project.chargens, part.chargen);
		const px = part.flipX ? (part.w - 1 - (at.x - part.dx)) : (at.x - part.dx);
		const py = part.flipY ? (part.h - 1 - (at.y - part.dy)) : (at.y - part.dy);
		return !!sheet && (px >= 0) && (py >= 0) && (px < part.w) && (py < part.h) &&
			(part.y + py < sheet.info.h) && (sheet.dots[(part.y + py) * sheet.info.w + part.x + px] !== 0);
	},
	//--------------------------------------------------------------------------------------------------
	// boxOf
	// Desc		: 部品の全部が入る四角
	// Param	: 部品の配列
	// Return	: { x, y, w, h }。部品がなければ null
	//--------------------------------------------------------------------------------------------------
	boxOf(parts) {
		if (parts.length === 0) {
			return null;
		}
		const x = Math.min(...parts.map((part) => part.dx));
		const y = Math.min(...parts.map((part) => part.dy));
		return { x: x, y: y, w: Math.max(...parts.map((part) => part.dx + part.w)) - x, h: Math.max(...parts.map((part) => part.dy + part.h)) - y };
	},
	//--------------------------------------------------------------------------------------------------
	// drawParts
	// Desc		: 部品を重ねて描く。並びの最初が、一番奥
	// Param	: 描く先
	//			: 部品の配列
	//			: 基準の点の X
	//			: 基準の点の Y
	//			: 倍率
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawParts(g, parts, ox, oy, scale) {
		g.imageSmoothingEnabled = false;
		for (const part of parts) {
			const sheet = ACE.project.find(ACE.app.project.chargens, part.chargen);
			if (!sheet || (part.y + part.h > sheet.info.h)) {
				continue;
			}
			const canvas = ACE.image.toCanvas(sheet, ACE.stage.colorsOf(sheet), part, part.bank);
			g.save();
			g.translate(ox + (part.dx + (part.flipX ? part.w : 0)) * scale, oy + (part.dy + (part.flipY ? part.h : 0)) * scale);
			g.scale(part.flipX ? -scale : scale, part.flipY ? -scale : scale);
			g.drawImage(canvas, 0, 0);
			g.restore();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// drawBack
	// Desc		: 背景と、基準の十字を描く
	// Param	: 描く先
	//			: 縦の線も描くなら true
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawBack(g, isCross) {
		const [ox, oy] = ACE.stage.origin();
		g.fillStyle = '#4d5878';
		g.fillRect(0, 0, ACE.STAGE_W, ACE.STAGE_H);
		g.fillStyle = 'rgba(0,0,0,0.3)';
		g.fillRect(0, oy, ACE.STAGE_W, 1);
		if (isCross) {
			g.fillRect(ox, 0, 1, ACE.STAGE_H);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// makeThumbnail
	// Desc		: 小さな絵を作る。中身が収まる大きさに縮める
	// Param	: 部品の配列
	//			: 大きさ（ドット）
	// Return	: キャンバス
	//--------------------------------------------------------------------------------------------------
	makeThumbnail(parts, size) {
		const canvas = document.createElement('canvas');
		const box = ACE.stage.boxOf(parts);
		canvas.width = size;
		canvas.height = size;
		if (box !== null) {
			const scale = size / Math.max(box.w, box.h);
			ACE.stage.drawParts(canvas.getContext('2d'), parts, (size - box.w * scale) / 2 - box.x * scale, (size - box.h * scale) / 2 - box.y * scale, scale);
		}
		return canvas;
	},
	//--------------------------------------------------------------------------------------------------
	// makeButton
	// Desc		: 小さな絵の付いたボタンを作る
	// Param	: 部品の配列
	//			: 下に出す文字
	//			: 選んでいるなら true
	//			: 押したときの関数
	// Return	: ボタン
	//--------------------------------------------------------------------------------------------------
	makeButton(parts, text, isOn, onClick) {
		const button = document.createElement('button');
		const label = document.createElement('span');
		label.textContent = text;
		button.append(ACE.stage.makeThumbnail(parts, 40), label);
		button.className = 'frame' + (isOn ? ' on' : '');
		button.title = text;
		button.onclick = onClick;
		return button;
	}
};
