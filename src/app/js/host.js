//--------------------------------------------------------------------------------------------------
// File		: host.js
// Desc		: ファイルの読み書き。Electron の中なら本物のファイルを、ブラウザなら、選んで読む、ダウンロードで書く
//--------------------------------------------------------------------------------------------------
'use strict';

ACE.host = {
	native: window.aceHost || null,			// preload.js が用意する

	//--------------------------------------------------------------------------------------------------
	// open
	// Desc		: ファイルを選んで読む
	// Param	: 種類の説明
	//			: 拡張子の配列
	// Return	: { name, path, data }。やめたら null
	//--------------------------------------------------------------------------------------------------
	open(title, extensions) {
		if (ACE.host.native) {
			return ACE.host.native.open(title, extensions);
		}
		return new Promise((resolve) => {
			const input = document.createElement('input');
			input.type = 'file';
			input.accept = extensions.map((e) => '.' + e).join(',');
			input.onchange = async () => {
				const file = input.files[0];
				resolve(file ? { name: file.name, path: null, data: new Uint8Array(await file.arrayBuffer()) } : null);
			};
			input.oncancel = () => resolve(null);
			input.click();
		});
	},
	//--------------------------------------------------------------------------------------------------
	// save
	// Desc		: ファイルに書く
	// Param	: 前に保存した場所。なければ null で、場所を聞く
	//			: 初めの名前
	//			: 種類の説明
	//			: 拡張子
	//			: バイト列
	// Return	: { name, path }。やめたら null
	//--------------------------------------------------------------------------------------------------
	save(path, name, title, extension, data) {
		if (ACE.host.native) {
			return ACE.host.native.save(path, name, title, extension, data);
		}
		const link = document.createElement('a');
		link.href = URL.createObjectURL(new Blob([data]));
		link.download = name;
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 1000);
		return Promise.resolve({ name: name, path: null });
	},
	//--------------------------------------------------------------------------------------------------
	// setDirty
	// Desc		: 保存していない変更があるかを、外枠に知らせる。閉じるときに確かめるため
	// Param	: あるなら true
	//			: ファイルの名前
	// Return	: なし
	//--------------------------------------------------------------------------------------------------
	setDirty(isDirty, name) {
		document.title = (isDirty ? '● ' : '') + name + ' - ACE';
		if (ACE.host.native) {
			ACE.host.native.setDirty(isDirty);
		}
	}
};
