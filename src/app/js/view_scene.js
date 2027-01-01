//--------------------------------------------------------------------------------------------------
// File		: view_scene.js
// Desc		: シーンの中身を決める窓。左に、実機の 512 色の並び。右に、1本ごとの行
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.SCENE_CELL_W = 14;
ACE.SCENE_CELL_H = 11;
ACE.SCENE_LABEL_W = 30;

ACE.viewScene = {
	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: 使えるようにする
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		ACE.$('scene-open').onclick = () => {
			ACE.viewScene.refresh();
			ACE.$('scene').showModal();
		};
		ACE.$('scene-close').onclick = () => ACE.$('scene').close();
		ACE.$('scene-add').onclick = () => ACE.app.edit(() => {
			const scene = ACE.app.scene();
			const count = ACE.viewPalette.count();
			scene.entries.push({ palette: ACE.app.palette().name, from: 0, count: count, to: ACE.scene.findSpace(scene, count) });
		});
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		const scene = ACE.app.scene();
		ACE.$('scene-title').textContent = 'シーン「' + scene.name + '」の色の送り先';
		ACE.$('scene-rows').replaceChildren(...scene.entries.map((entry, no) => ACE.viewScene.makeRow(entry, no)));
		ACE.viewScene.drawMap(scene);
	},
	//--------------------------------------------------------------------------------------------------
	// makeRow
	// Desc		: 1本の行を作る
	// Param	: 1本
	//			: 何本目か
	// Return	: 行
	//--------------------------------------------------------------------------------------------------
	makeRow(entry, no) {
		const row = document.createElement('tr');
		const cell = (...items) => {
			const element = document.createElement('td');
			element.append(...items);
			row.append(element);
		};
		const number = (key, title, step, low, high) => {
			const input = document.createElement('input');
			input.type = 'number';
			input.step = step;
			input.min = low;
			input.max = high;
			input.value = entry[key];
			input.setAttribute('aria-label', (no + 1) + ' 本目の' + title);
			input.onchange = () => ACE.viewScene.change(no, key, Math.trunc(Number(input.value)) || 0);
			return input;
		};
		const select = document.createElement('select');
		select.setAttribute('aria-label', (no + 1) + ' 本目のパレット');
		const names = ACE.app.project.palettes.map((palette) => palette.name);
		if (!names.includes(entry.palette)) {
			select.append(new Option('（なし）' + entry.palette, entry.palette, false, true));
		}
		select.append(...names.map((name) => new Option(name, name, false, name === entry.palette)));
		select.onchange = () => ACE.viewScene.change(no, 'palette', select.value);
		const remove = document.createElement('button');
		remove.textContent = '消す';
		remove.onclick = () => ACE.app.edit(() => ACE.app.scene().entries.splice(no, 1));

		cell(no + 1);
		cell(select);
		cell(number('from', '元の番号', ACE.BANK, 0, ACE.COLOR_MAX - 1));
		cell(number('count', '色数', ACE.BANK, 0, ACE.COLOR_MAX));
		cell(number('to', '送り先', ACE.BANK, 0, ACE.scene.SLOTS - 1));
		cell(remove);
		return row;
	},
	//--------------------------------------------------------------------------------------------------
	// change
	// Desc		: 1本の中身を変える。はみ出す数は、収まるように直す
	// Param	: 何本目か
	//			: 変えるもの（'palette'、'from'、'count'、'to'）
	//			: 値
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	change(no, key, value) {
		ACE.app.edit(() => {
			const entry = ACE.app.scene().entries[no];
			entry[key] = value;
			ACE.project.fixEntry(entry);
		});
	},
	//--------------------------------------------------------------------------------------------------
	// drawMap
	// Desc		: 実機の 512 色の並びを描く。重なったところには、印を付ける
	// Param	: シーン
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	drawMap(scene) {
		const canvas = ACE.$('scene-map');
		const w = ACE.SCENE_CELL_W;
		const h = ACE.SCENE_CELL_H;
		const left = ACE.SCENE_LABEL_W;
		canvas.width = left + 16 * w;
		canvas.height = ACE.scene.SLOTS / 16 * h;
		const g = canvas.getContext('2d');
		g.font = '10px sans-serif';
		g.textBaseline = 'middle';
		const palettes = scene.entries.map((entry) => ACE.project.find(ACE.app.project.palettes, entry.palette));
		ACE.scene.layout(scene).forEach((slot, i) => {
			const x = left + (i & 15) * w;
			const y = (i >> 4) * h;
			if ((i & 15) === 0) {
				g.fillStyle = '#98a1c4';
				g.fillText(i, 2, y + h / 2);
			}
			const entry = scene.entries[slot.first];
			const palette = palettes[slot.first];
			g.fillStyle = palette ? ACE.color.css(palette.colors[entry.from + i - entry.to]) : '#2a3050';
			g.fillRect(x, y, w - 1, h - 1);
			if (slot.count > 1) {
				g.fillStyle = '#ffd35a';
				g.fillRect(x + w - 5, y, 4, 4);
			}
		});
	}
};
