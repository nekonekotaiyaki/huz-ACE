//--------------------------------------------------------------------------------------------------
// File		: view_form.js
// Desc		: フォームの画面。キャラジェネの枠の中を、部品として置いて重ね、1つのポーズ（フォーム）にする
//			: 頭と胴体を分けて描いて、ここで組み合わせる。アニメーションは、フォームの番号を並べて作る
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.MAGNET = 4;								// この数までずれていたら、くっつく

ACE.viewForm = {
	formNo: 0,
	picked: [],								// 選んでいる部品の番号
	clip: [],								// 写した部品
	drag: null,								// ドラッグの途中なら { kind, x, y, from, box }。kind は 'move' か 'pick'

	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: 使えるようにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		const view = ACE.viewForm;
		ACE.$('form-name').onchange = () => ACE.app.edit(() => {
			view.form().name = ACE.$('form-name').value || '名前なし';
		});
		ACE.$('form-add').onclick = view.addForm;
		ACE.$('form-new').onclick = view.newForm;
		ACE.$('form-delete').onclick = view.deleteForm;
		ACE.$('form-prev').onclick = () => view.moveForm(-1);
		ACE.$('form-next').onclick = () => view.moveForm(1);
		ACE.$('form-foot').onclick = () => view.align(false);
		ACE.$('form-center').onclick = () => view.align(true);

		ACE.$('part-add').onclick = view.addPart;
		ACE.$('part-delete').onclick = view.deleteParts;
		ACE.$('part-front').onclick = () => view.orderParts(1);
		ACE.$('part-back').onclick = () => view.orderParts(-1);
		ACE.$('part-flip-x').onclick = () => view.flipParts(true);
		ACE.$('part-flip-y').onclick = () => view.flipParts(false);
		for (const key of ['dx', 'dy']) {
			ACE.$('part-' + key).onchange = () => {
				const value = Math.max(-512, Math.min(512, Math.trunc(Number(ACE.$('part-' + key).value)) || 0));
				const move = value - (view.part() ? view.part()[key] : 0);
				view.nudge((key === 'dx') ? move : 0, (key === 'dy') ? move : 0);
			};
		}
		ACE.$('part-bank').append(new Option('描いたまま', -1), ...Array.from({ length: 16 }, (v, i) => new Option(i, i)));
		ACE.$('part-bank').onchange = () => view.editParts((part) => {
			part.bank = Number(ACE.$('part-bank').value);
		});
	},
	//--------------------------------------------------------------------------------------------------
	// form
	// Desc		: 選んでいるフォーム
	// Param	: なし
	// Return	: フォーム
	//--------------------------------------------------------------------------------------------------
	form() {
		return ACE.app.anim().forms[ACE.viewForm.formNo];
	},
	//--------------------------------------------------------------------------------------------------
	// part
	// Desc		: 選んでいる部品。いくつも選んでいれば、最後に選んだもの
	// Param	: なし
	// Return	: 部品。なければ undefined
	//--------------------------------------------------------------------------------------------------
	part() {
		return ACE.viewForm.form().parts[ACE.viewForm.picked[ACE.viewForm.picked.length - 1]];
	},
	//--------------------------------------------------------------------------------------------------
	// parts
	// Desc		: 選んでいる部品の全部
	// Param	: なし
	// Return	: 部品の配列
	//--------------------------------------------------------------------------------------------------
	parts() {
		return ACE.viewForm.picked.map((no) => ACE.viewForm.form().parts[no]);
	},
	//--------------------------------------------------------------------------------------------------
	// reset
	// Desc		: 選び直す。アニメーションやファイルが変わったとき
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	reset() {
		ACE.viewForm.formNo = 0;
		ACE.viewForm.picked = [];
	},
	//--------------------------------------------------------------------------------------------------
	// selectForm
	// Desc		: フォームを選ぶ
	// Param	: 番号
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	selectForm(no) {
		ACE.viewForm.formNo = no;
		ACE.viewForm.picked = [];
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// insertForm
	// Desc		: フォームを、今のもののすぐ後ろに入れて、選ぶ。コマの番号も直す
	// Param	: 部品の配列
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	insertForm(parts) {
		ACE.app.edit(() => {
			const view = ACE.viewForm;
			const forms = ACE.app.anim().forms;
			const at = view.formNo + 1;
			forms.splice(at, 0, { name: ACE.project.uniqueName(forms, 'フォーム' + (forms.length + 1)), parts: parts });
			ACE.project.eachFrame(ACE.app.anim(), (frame) => {
				frame.form += (frame.form >= at) ? 1 : 0;
			});
			view.formNo = at;
			view.picked = [];
		});
	},
	//--------------------------------------------------------------------------------------------------
	// addForm
	// Desc		: 今のフォームを写して足す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	addForm() {
		ACE.viewForm.insertForm(structuredClone(ACE.viewForm.form().parts));
	},
	//--------------------------------------------------------------------------------------------------
	// newForm
	// Desc		: 空のフォームを足す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	newForm() {
		ACE.viewForm.insertForm([]);
	},
	//--------------------------------------------------------------------------------------------------
	// moveForm
	// Desc		: フォームの順番を変える。コマの番号も直す
	// Param	: -1=前へ、1=後ろへ
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	moveForm(step) {
		const view = ACE.viewForm;
		const now = view.formNo;
		const to = now + step;
		if ((to >= 0) && (to < ACE.app.anim().forms.length)) {
			ACE.app.edit(() => {
				const forms = ACE.app.anim().forms;
				forms.splice(to, 0, forms.splice(now, 1)[0]);
				ACE.project.eachFrame(ACE.app.anim(), (frame) => {
					frame.form = (frame.form === now) ? to : ((frame.form === to) ? now : frame.form);
				});
				view.formNo = to;
			});
		}
	},
	//--------------------------------------------------------------------------------------------------
	// deleteForm
	// Desc		: 今のフォームを消す。使っているコマも消えるので、あれば聞く
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	async deleteForm() {
		const view = ACE.viewForm;
		const no = view.formNo;
		let count = 0;
		ACE.project.eachFrame(ACE.app.anim(), (frame) => {
			count += (frame.form === no) ? 1 : 0;
		});
		if ((count > 0) && (view.form().parts.length > 0) &&
			(await ACE.app.ask('「' + view.form().name + '」は、アニメーションの ' + count + ' コマで使っています。そのコマも消えます', ['消す', 'やめる']) !== 0)) {
			return;
		}
		ACE.app.edit(() => {
			ACE.project.deleteForm(ACE.app.anim(), no);
			view.formNo = Math.min(no, ACE.app.anim().forms.length - 1);
			view.picked = [];
			ACE.viewAnim.reset();
		});
	},
	//--------------------------------------------------------------------------------------------------
	// addPart
	// Desc		: シートの枠の中を、部品として、一番手前に置く。置く場所は、足もとか真ん中を、基準の点に合わせる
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
		const isCenter = (ACE.$('part-base').value === 'center');
		ACE.app.edit((sheet) => {
			const view = ACE.viewForm;
			view.picked = [view.form().parts.push({
				chargen: sheet.name, x: x, y: y, w: w, h: h,
				dx: -w / 2, dy: isCenter ? (-h / 2) : -h, flipX: false, flipY: false, bank: -1
			}) - 1];
		});
		if ((w !== cursor.w) || (h !== cursor.h)) {
			ACE.app.message('スプライトは 16×16 ごとなので、' + w + '×' + h + ' に広げて置きました');
		}
	},
	//--------------------------------------------------------------------------------------------------
	// editParts
	// Desc		: 選んでいる部品を、全部変える
	// Param	: 変える関数（部品）
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	editParts(change) {
		if (ACE.viewForm.picked.length > 0) {
			ACE.app.edit(() => ACE.viewForm.parts().forEach(change));
		}
	},
	//--------------------------------------------------------------------------------------------------
	// deleteParts
	// Desc		: 選んでいる部品を消す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	deleteParts() {
		const view = ACE.viewForm;
		if (view.picked.length > 0) {
			ACE.app.edit(() => {
				view.form().parts = view.form().parts.filter((part, no) => !view.picked.includes(no));
				view.picked = [];
			});
		}
	},
	//--------------------------------------------------------------------------------------------------
	// copyParts
	// Desc		: 選んでいる部品を写す。ほかのフォームにも貼れる
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	copyParts() {
		const view = ACE.viewForm;
		if (view.picked.length > 0) {
			const order = view.picked.slice().sort((a, b) => a - b);
			view.clip = order.map((no) => structuredClone(view.form().parts[no]));
			ACE.app.message('部品を ' + order.length + ' 個、写しました。ほかのフォームにも貼れます');
		}
	},
	//--------------------------------------------------------------------------------------------------
	// pasteParts
	// Desc		: 写した部品を、同じ場所に、一番手前に貼る
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	pasteParts() {
		const view = ACE.viewForm;
		if (view.clip.length > 0) {
			ACE.app.edit(() => {
				const parts = view.form().parts;
				view.picked = view.clip.map((part) => parts.push(structuredClone(part)) - 1);
			});
		}
	},
	//--------------------------------------------------------------------------------------------------
	// pickAll
	// Desc		: 部品を全部選ぶ
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	pickAll() {
		ACE.viewForm.picked = ACE.viewForm.form().parts.map((part, no) => no);
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// orderParts
	// Desc		: 選んでいる部品を、手前か奥へ、1つ動かす
	// Param	: 1=手前へ、-1=奥へ
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	orderParts(step) {
		const view = ACE.viewForm;
		if (view.picked.length === 0) {
			return;
		}
		ACE.app.edit(() => {
			const parts = view.form().parts;
			for (const no of view.picked.slice().sort((a, b) => (b - a) * step)) {
				const to = no + step;
				if ((to >= 0) && (to < parts.length) && !view.picked.includes(to)) {
					parts.splice(to, 0, parts.splice(no, 1)[0]);
					view.picked[view.picked.indexOf(no)] = to;
				}
			}
		});
	},
	//--------------------------------------------------------------------------------------------------
	// flipParts
	// Desc		: 選んでいる部品を反転する。いくつも選んでいれば、まとめて裏返す
	// Param	: 左右なら true
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	flipParts(isX) {
		const view = ACE.viewForm;
		const box = ACE.stage.boxOf(view.parts());
		view.editParts((part) => {
			if (isX) {
				part.flipX = !part.flipX;
				part.dx = box.x * 2 + box.w - part.dx - part.w;
			}
			else {
				part.flipY = !part.flipY;
				part.dy = box.y * 2 + box.h - part.dy - part.h;
			}
		});
	},
	//--------------------------------------------------------------------------------------------------
	// nudge
	// Desc		: 選んでいる部品を、少し動かす
	// Param	: X
	//			: Y
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	nudge(dx, dy) {
		ACE.viewForm.editParts((part) => {
			part.dx += dx;
			part.dy += dy;
		});
	},
	//--------------------------------------------------------------------------------------------------
	// align
	// Desc		: 選んでいる部品（なければ全部）を、まとめて基準の点に合わせる
	// Param	: 真ん中を合わせるなら true、足もとなら false
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	align(isCenter) {
		const view = ACE.viewForm;
		const parts = (view.picked.length > 0) ? view.picked : view.form().parts.map((part, no) => no);
		const box = ACE.stage.boxOf(parts.map((no) => view.form().parts[no]));
		if (box !== null) {
			ACE.app.edit(() => parts.forEach((no) => {
				view.form().parts[no].dx -= box.x + Math.floor(box.w / 2);
				view.form().parts[no].dy -= box.y + (isCenter ? Math.floor(box.h / 2) : box.h);
			}));
		}
	},
	//--------------------------------------------------------------------------------------------------
	// snap
	// Desc		: マグネット。動かす四角の端が、ほかの部品の端か、基準の線の近くなら、くっつく分を求める
	// Param	: 動かす四角
	//			: ほかの部品の配列
	// Return	: [X, Y] に足す量
	//--------------------------------------------------------------------------------------------------
	snap(box, others) {
		const near = (diffs) => diffs.reduce((best, diff) => (Math.abs(diff) < Math.abs(best)) ? diff : best, ACE.MAGNET + 1);
		const isBeside = (start, size, otherStart, otherSize) => (start <= otherStart + otherSize + ACE.MAGNET) && (otherStart <= start + size + ACE.MAGNET);
		const edges = (start, size, otherStart, otherSize) => [otherStart, otherStart + otherSize].flatMap((edge) => [edge - start, edge - start - size]);
		const xs = [-box.x - box.w / 2];
		const ys = [-box.y - box.h];
		for (const part of others) {
			if (isBeside(box.y, box.h, part.dy, part.h)) {
				xs.push(...edges(box.x, box.w, part.dx, part.w));
			}
			if (isBeside(box.x, box.w, part.dx, part.w)) {
				ys.push(...edges(box.y, box.h, part.dy, part.h));
			}
		}
		return [near(xs.map(Math.round)), near(ys)].map((diff) => (Math.abs(diff) > ACE.MAGNET) ? 0 : diff);
	},
	//--------------------------------------------------------------------------------------------------
	// onDown
	// Desc		: 部品をつかむ。Shift なら選び足す。何もないところからなら、四角で囲んで選ぶ
	//			: 右ボタンは、重なった部品を、手前から順に選ぶ
	// Param	: イベント
	//			: 点
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onDown(event, at) {
		const view = ACE.viewForm;
		const parts = view.form().parts;
		const hits = parts.map((part, no) => no).filter((no) => ACE.stage.hitPart(parts[no], at)).reverse();
		if (event.button === 2) {
			if (hits.length > 0) {
				view.picked = [hits[(hits.indexOf(view.picked[0]) + 1) % hits.length]];
				ACE.app.refresh();
			}
			return;
		}
		if (event.button !== 0) {
			return;
		}
		const held = hits.find((no) => view.picked.includes(no));
		if (event.shiftKey && (hits.length > 0)) {
			view.picked = view.picked.includes(hits[0]) ? view.picked.filter((no) => no !== hits[0]) : view.picked.concat(hits[0]);
		}
		else if ((held === undefined) && (hits.length > 0)) {
			view.picked = [hits[0]];
		}
		if (hits.length === 0) {
			view.drag = { kind: 'pick', x: at.x, y: at.y, from: event.shiftKey ? view.picked.slice() : [], box: null };
			view.picked = view.drag.from.slice();
		}
		else if (view.picked.length > 0) {
			view.drag = { kind: 'move', x: at.x, y: at.y, from: view.parts().map((part) => [part.dx, part.dy]), box: ACE.stage.boxOf(view.parts()) };
		}
		ACE.app.refresh();
	},
	//--------------------------------------------------------------------------------------------------
	// onMove
	// Desc		: つかんだ部品を動かす。囲んでいるなら、四角に触れた部品を選ぶ
	// Param	: イベント
	//			: 点
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	onMove(event, at) {
		const view = ACE.viewForm;
		const drag = view.drag;
		if (drag === null) {
			return;
		}
		if (drag.kind === 'pick') {
			const box = { x: Math.min(at.x, drag.x), y: Math.min(at.y, drag.y), w: Math.abs(at.x - drag.x) + 1, h: Math.abs(at.y - drag.y) + 1 };
			const inside = view.form().parts.map((part, no) => no).filter((no) => {
				const part = view.form().parts[no];
				return (part.dx < box.x + box.w) && (part.dx + part.w > box.x) && (part.dy < box.y + box.h) && (part.dy + part.h > box.y);
			});
			drag.box = box;
			view.picked = drag.from.concat(inside.filter((no) => !drag.from.includes(no)));
			view.refresh();
			return;
		}
		let dx = at.x - drag.x;
		let dy = at.y - drag.y;
		if (ACE.$('magnet').checked && ((dx !== 0) || (dy !== 0))) {
			const others = view.form().parts.filter((part, no) => !view.picked.includes(no));
			const [sx, sy] = view.snap({ x: drag.box.x + dx, y: drag.box.y + dy, w: drag.box.w, h: drag.box.h }, others);
			dx += sx;
			dy += sy;
		}
		if ((ACE.app.before !== null) || (dx !== 0) || (dy !== 0)) {
			ACE.app.begin();						// 動いたときだけ、取り消しの1回分にする
			view.parts().forEach((part, i) => {
				part.dx = drag.from[i][0] + dx;
				part.dy = drag.from[i][1] + dy;
			});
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
		if (ACE.viewForm.drag !== null) {
			ACE.viewForm.drag = null;
			ACE.app.end();
			ACE.app.refresh();
		}
	},
	//--------------------------------------------------------------------------------------------------
	// drawStage
	// Desc		: 組み立ての画面を描く
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawStage() {
		const view = ACE.viewForm;
		const g = ACE.$('stage').getContext('2d');
		const forms = ACE.app.anim().forms;
		const s = ACE.stage.zoom;
		const [ox, oy] = ACE.stage.origin();
		ACE.stage.drawBack(g, true);
		if (ACE.$('onion').checked && (view.formNo > 0)) {
			g.globalAlpha = 0.3;
			ACE.stage.drawParts(g, forms[view.formNo - 1].parts, ox, oy, s);
			g.globalAlpha = 1;
		}
		ACE.stage.drawParts(g, view.form().parts, ox, oy, s);
		g.strokeStyle = '#ffd35a';
		for (const part of view.parts()) {
			g.strokeRect(ox + part.dx * s - 0.5, oy + part.dy * s - 0.5, part.w * s + 1, part.h * s + 1);
		}
		if ((view.drag !== null) && (view.drag.kind === 'pick') && (view.drag.box !== null)) {
			const box = view.drag.box;
			g.strokeStyle = '#fff';
			g.setLineDash([4, 4]);
			g.strokeRect(ox + box.x * s + 0.5, oy + box.y * s + 0.5, box.w * s, box.h * s);
			g.setLineDash([]);
		}
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		const view = ACE.viewForm;
		if (ACE.app.mode !== 'form') {
			return;
		}
		ACE.$('form-name').value = view.form().name;
		const cost = ACE.sprite.cost(ACE.sprite.ofForm(view.form()));
		ACE.$('form-info').textContent = 'スプライト ' + cost.count + ' 枚、横 ' + cost.line + ' ドット';
		ACE.$('form-info').classList.toggle('over', (cost.count > ACE.sprite.ENTRY_MAX) || (cost.line > ACE.sprite.LINE_MAX));
		ACE.$('forms').replaceChildren(...ACE.app.anim().forms.map((form, no) =>
			ACE.stage.makeButton(form.parts, form.name, no === view.formNo, () => view.selectForm(no))));

		// 部品の一覧は、上が手前
		ACE.$('parts').replaceChildren(...view.form().parts.map((part, no) => {
			const button = document.createElement('button');
			const isLost = !ACE.project.find(ACE.app.project.chargens, part.chargen);
			button.append(ACE.stage.makeThumbnail([part], 20), isLost ? ('（' + part.chargen + ' がない）') : (part.chargen + '　' + part.w + '×' + part.h));
			button.className = view.picked.includes(no) ? 'on' : '';
			button.onclick = (event) => {
				const isAdding = event.shiftKey || event.ctrlKey;
				view.picked = !isAdding ? [no] : (view.picked.includes(no) ? view.picked.filter((other) => other !== no) : view.picked.concat(no));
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
