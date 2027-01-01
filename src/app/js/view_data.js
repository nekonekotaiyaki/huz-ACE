//--------------------------------------------------------------------------------------------------
// File		: view_data.js
// Desc		: データの一覧。キャラジェネ、パレット、アニメーション、シーン、マップを、選ぶ、足す、名前を変える、消す、1つずつ読み書きする
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.viewData = {
	//--------------------------------------------------------------------------------------------------
	// init
	// Desc		: 使えるようにする。どれも、同じ並びのボタンを作る
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	init() {
		for (const kind of Object.keys(ACE.KINDS)) {
			const box = ACE.$('data-' + kind);
			const bar = (...items) => {
				const element = document.createElement('div');
				element.className = 'bar';
				element.append(...items);
				box.append(element);
			};
			const button = (text, title, action) => {
				const element = document.createElement('button');
				element.textContent = text;
				element.title = title;
				element.onclick = action;
				return element;
			};
			const title = document.createElement('b');
			title.textContent = ACE.KINDS[kind].title;
			const select = document.createElement('select');
			select.id = 'select-' + kind;
			select.setAttribute('aria-label', ACE.KINDS[kind].title);
			select.onchange = () => ACE.app.select(kind, select.selectedIndex);
			const name = document.createElement('input');
			name.type = 'text';
			name.id = 'name-' + kind;
			name.setAttribute('aria-label', ACE.KINDS[kind].title + 'の名前');
			name.onchange = () => ACE.app.renameItem(kind, name.value);
			bar(title, select);
			bar(name);
			if (kind === 'cg') {
				const colors = document.createElement('select');
				colors.id = 'sheet-colors';
				colors.setAttribute('aria-label', '色数');
				colors.onchange = () => ACE.app.setSheetColors(Number(colors.value));
				bar('色数', colors);
			}
			if (kind === 'tmap') {
				const size = document.createElement('select');
				size.id = 'map-size';
				size.setAttribute('aria-label', 'マップの大きさ');
				bar('大きさ', size);
			}
			if (kind === 'clpk') {
				const open = button('色の送り先…', 'どのパレットを、実機の 512 色のどこへ送るかを決める', null);
				open.id = 'scene-open';
				bar(open);
			}
			bar(button('足す', (kind === 'pal') ? '今のパレットを写して足す' : '空のものを足す', () => ACE.app.addItem(kind)),
				button('消す', '今のものを消す', () => ACE.app.deleteItem(kind)),
				button('読む', '.' + ACE.KINDS[kind].extensions.join('、.') + ' のファイルを読む', () => ACE.app.readItem(kind)),
				button('書く', 'ファイルに書く', () => ACE.app.writeItem(kind)));
		}
	},
	//--------------------------------------------------------------------------------------------------
	// refresh
	// Desc		: 描き直す
	// Param	: なし
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	refresh() {
		for (const kind of Object.keys(ACE.KINDS)) {
			const info = ACE.KINDS[kind];
			const list = ACE.app.project[info.list];
			const no = ACE.app[info.no];
			ACE.$('select-' + kind).replaceChildren(...list.map((item, i) => new Option(item.name, i, false, i === no)));
			ACE.$('name-' + kind).value = list[no].name;
		}
		const sheetInfo = ACE.app.sheet().info;
		ACE.$('sheet-colors').replaceChildren(...sheetInfo.choices.map((n) =>
			new Option(((n <= 16) && (sheetInfo.id !== 'rainbow')) ? (n + '色 × 16本') : (n + '色 × 1本'), n, false, n === sheetInfo.colors)));
		ACE.$('sheet-colors').disabled = (sheetInfo.choices.length < 2);
		ACE.$('mode-dot').classList.toggle('on', ACE.app.mode === 'dot');
		ACE.$('mode-anim').classList.toggle('on', ACE.app.mode === 'anim');
		ACE.$('anim-tools').hidden = (ACE.app.mode !== 'anim');
		ACE.$('dot-tools').hidden = (ACE.app.mode !== 'dot');
		ACE.$('part-box').hidden = (ACE.app.mode !== 'anim');
		ACE.$('data-clpk').hidden = (ACE.app.mode !== 'dot');
		ACE.$('data-anm').hidden = (ACE.app.mode === 'map');
		ACE.$('data-tmap').hidden = (ACE.app.mode !== 'map');
		ACE.$('mode-map').classList.toggle('on', ACE.app.mode === 'map');
	}
};
