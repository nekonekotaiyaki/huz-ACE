# ACE

The **character editor** of the Huz Project. Draw graphics for the HuC62 chipset with YUV palettes, and animate them.

> **This is a prototype**, made to try out the screen layout and the feel. The screens and the file formats may still change.

[日本語](README_jp.md)

## Features
There are five kinds of data, kept apart from each other.

| Data | Contents | Single file |
|---|---|---|
| Character generator | Dots. Any number of sheets for each plane. SUP sheets are 256×256, made of four 128×128 blocks | `.ssg` (SUP SP), `.scg` (SUP BG), `.kpic` (KING internal dot), `.kcg` (KING external block), `.rpic` (RAINBOW) |
| Palette | 256 colors. 16-color planes use it as 16 rows of 16, shared by sprites and BG | `.clut`, or `.pal` to keep the row labels |
| Animation | Forms (poses, each made by layering parts of character generators) and motions (lists of forms) | `.frm` and `.anm` |
| Map | 8×8 characters laid out as a BAT, for SUP BG and KING external blocks | `.tmap` |
| Scene | Which colors of which palette go where in the 512 colors of the real machine. Overlapping entries are for swapping | `.clpk` |

All of these except `.pal`, `.frm`, `.anm`, `.clpk` and `.tmap` are the same formats that `imageconv` of huz-c62tool makes. Pick a picture and its `.clut` together to load both, edit the colors, then write them back. Pictures without a palette (KING 64K and 16M colors, RAINBOW DCT) are not supported.

Without the 16-byte header, `.ssg` and `.scg` can be sent to VRAM as they are. They carry no palette row numbers, since those belong to the BAT and the sprite table.

### `.clpk` (CLUT pack)
All numbers are little endian.

| Offset | Size | Contents |
|---|---|---|
| 0 | 1 | Type, 30 |
| 1 | 1 | 0 |
| 2 | 2 | Bytes after the header |
| 4 | 2 | Number of entries |
| 6 | 2 | 1 |
| 8 | 8 | 0 |
| 16 | 4 × entries | Directory: destination (2 bytes, 0–511) and number of colors (2 bytes) |
| then | 2 × all colors | YUV844 colors, in directory order |

With huz-c62sdk, each entry can be passed as it is to `nt_write_palette(destination, colors, count)`.

### `.frm` (forms)
Lists of sprites. Each part is split into the sizes the HuC6270 can show as one sprite (16×16 to 32×64), and clear areas are left out.

| Offset | Size | Contents |
|---|---|---|
| 0 | 1 | Type, 28 |
| 1 | 1 | 0 |
| 2 | 2 | Bytes after the header |
| 4 | 2 | Number of forms |
| 6 | 2 | Number of character generators used |
| 8 | 8 | 0 |
| 16 | 4 × forms | Directory: first sprite (counted over the whole file) and number of sprites, 2 bytes each |
| then | 8 × sprites | Y offset, X offset (signed), pattern, attribute, 2 bytes each. Front first |

A sprite has the same layout as an entry of the HuC6270 sprite table. Add the position to the offsets, and the address of the character generator ÷ 32 to the lower 12 bits of the pattern. The upper 4 bits of the pattern tell which character generator (always 0 if only one is used). The attribute holds the size, flips and palette, ready to write.

### `.anm` (motions)
| Offset | Size | Contents |
|---|---|---|
| 0 | 1 | Type, 27 |
| 1 | 1 | 0 |
| 2 | 2 | Bytes after the header |
| 4 | 2 | Number of motions |
| 6 | 2 | Number of forms |
| 8 | 8 | 0 |
| 16 | 8 × motions | Directory: first cell (counted over the whole file), number of cells, repeat count (0 for forever), 0, 2 bytes each |
| then | 8 × cells | Form number, time (1/60 second), X offset, Y offset (signed), 2 bytes each |

### `.tmap` (map)
| Offset | Size | Contents |
|---|---|---|
| 0 | 1 | Type, 29 |
| 1 | 1 | 0 |
| 2 | 2 | Bytes after the header |
| 4 | 2 | Width in cells |
| 6 | 2 | Height in cells |
| 8 | 8 | 0 |
| 16 | 2 × cells | Left to right, top to bottom. Upper 4 bits are the palette number, lower 12 bits the character number |

Character numbers count from the top of the character generator. An application adds the number of the place it loaded the characters at, then sends the words to the BAT.

"Save" (保存) puts everything in one `.ace` file. Single files are read and written with the buttons on the right.

- **Planes** (F1–F4): SUP SP (HuC6270 sprites) and SUP BG (both 16 colors × 16, or 256 × 1), KING (4 × 16, 16 × 16, or 256 colors), RAINBOW (16, 32, 64, or 128 colors)
- In every mode, the wheel (or + and -) zooms, and dragging with the middle button scrolls. In dot and map mode, Space + drag scrolls too
- **Dot mode** (F5): move the frame on the sheet to choose what to edit. Left click draws, right click picks a color (or erases, if you prefer). Select (M) picks any rectangle: drag to move it, Alt + drag to copy it, and drawing stays inside it until Esc. Lines, boxes, ellipses, fill, color replacement, flip, rotate, 1-dot shift
- **Form mode** (F6): place the frame contents as parts and layer them into one pose. Draw the head and the body separately, then combine them here. Select several parts to move, flip or copy them together. Each part can use another palette row. The magnet makes parts stick together
- **Animation mode** (F7): click forms to line them up as cells. A cell holds only a form number, a time and an offset, so fixing one form fixes every cell that uses it
- **Map mode** (F8): stamp the frame contents to lay out characters. Right click picks up what is there. "全部を並べる" lays out the whole sheet as it looks
- **Palette:** the selected row is shown large, with numbers. Make a color with the Y, U and V sliders, or from RGB. Click two colors in a row to swap their places, make a gradient between them, or sort the range by brightness or hue. Dots can be renumbered along, so that the picture keeps its look. Each row can be labeled for SP or BG
- **Images:** import PNG and others with color reduction, into all 256 colors or just a part such as 64, so that several characters can share one palette, and export PNG
- If you close without saving, the next start resumes where you left off

The user interface is in Japanese. See [README_jp.md](README_jp.md) for the keys.

## Running
Node.js is required.
```
npm install
npm start
```
`npm run html` makes a single file, `dist/ACE.html`, that works just by opening it in a browser (saving becomes a download).

## License
Copyright (C) 2027 Huz Project

GNU General Public License v3.0 or later (GPL-3.0-or-later). See [LICENSE](LICENSE) for the full text.

Electron is not included; `npm install` fetches it (MIT License).
