# ACE

The **character editor** of the Huz Project. Draw graphics for the HuC62 chipset with YUV palettes, and animate them.

> **This is a prototype**, made to try out the screen layout and the feel. You can draw, animate and save. Exporting to a form that games can use is not there yet.

[日本語](README_jp.md)

## Features
- **Planes** (F1–F4): sprites and BG (HuC6270, 16 colors), KING (HuC6272, 256 colors), RAINBOW (HuC6271, 128 colors)
- **Sheet:** move the frame on the left to choose what to edit, from 8×8 up to 128×128
- **Drawing:** left click draws, right click picks a color (or erases, if you prefer). Lines, boxes, ellipses, fill, flip, rotate, 1-dot shift, undo
- **Palette:** every color available at the current brightness (Y) is listed. Colors that fall outside the displayable range, and so change hue, are marked
- **Motion:** turn the frame contents into animation cells, set their length and position, and play them on the spot, with onion skin
- **Images:** import PNG and others with color reduction, and export PNG

The user interface is in Japanese.

## Running
Node.js is required.
```
npm install
npm start
```
It also works by opening `src/app/index.html` in a browser (saving becomes a download).

## License
Copyright (C) 2027 Huz Project

GNU General Public License v3.0 or later (GPL-3.0-or-later). See [LICENSE](LICENSE) for the full text.

Electron is not included; `npm install` fetches it (MIT License).
