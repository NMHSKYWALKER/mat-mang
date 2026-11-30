// Parser for the text-grid sprite format in art/*.art.
//
//   // comment (anywhere after whitespace)
//   sheet chicken
//   size 24 22              width height of every frame in this sheet
//   pivot 12 22             anchor in pixels from the frame's top-left (default: bottom centre)
//
//   palette                 local colours, added to art/palette.art
//     R #c0392b
//
//   frame idle              followed by exactly <height> rows of <width> characters
//   ........DDD.....
//
//   anim run run1 run2 fps 10 loop     frames, frame rate, loop | once (default once)
//
//   recolour red S #e78d6a s #bd6a4e   a copy of the whole sheet, "<sheet>-red", with these palette
//                                      keys in other colours (frames and anims the same)
//
// '.' is always transparent. Every other character must be in the palette.

export type RGBA = readonly [number, number, number, number];
export type Palette = ReadonlyMap<string, RGBA>;

export interface FrameDef {
  name: string;
  /** Row-major palette characters, length = width * height. */
  pixels: string[];
  line: number;
}

export interface AnimDef {
  name: string;
  frames: string[];
  fps: number;
  loop: boolean;
}

/** A recoloured copy of a sheet: the same frames and anims with some palette keys changed. */
export interface Recolour {
  name: string;
  colours: Map<string, RGBA>;
  line: number;
}

export interface SheetDef {
  name: string;
  width: number;
  height: number;
  pivotX: number;
  pivotY: number;
  palette: Map<string, RGBA>;
  frames: FrameDef[];
  anims: AnimDef[];
  file: string;
  /** Recoloured copies to build alongside it (loadSheets expands them into sheets of their own). */
  recolours?: Recolour[];
}

export class ArtError extends Error {
  constructor(file: string, line: number, message: string) {
    super(`${file}:${line}: ${message}`);
    this.name = 'ArtError';
  }
}

const TRANSPARENT = '.';

export function parseColor(hex: string): RGBA | null {
  const m = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(hex);
  if (!m || !m[1]) return null;
  const v = parseInt(m[1], 16);
  const a = m[2] ? parseInt(m[2], 16) : 255;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255, a];
}

function stripComment(raw: string): string {
  // `//` starts a comment everywhere, grid rows included ('/' is never a palette key).
  const i = raw.indexOf('//');
  return (i >= 0 ? raw.slice(0, i) : raw).trimEnd();
}

/** Parses a palette-only file (art/palette.art): lines of `<char> #rrggbb[aa]`. */
export function parsePalette(text: string, file: string): Map<string, RGBA> {
  const palette = new Map<string, RGBA>();
  text.split(/\r?\n/).forEach((raw, idx) => {
    const line = stripComment(raw).trim();
    if (!line) return;
    addPaletteEntry(palette, line, file, idx + 1);
  });
  return palette;
}

function addPaletteEntry(palette: Map<string, RGBA>, line: string, file: string, lineNo: number) {
  const parts = line.split(/\s+/);
  const key = parts[0] ?? '';
  const color = parseColor(parts[1] ?? '');
  if ([...key].length !== 1) throw new ArtError(file, lineNo, `palette key must be one character, got "${key}"`);
  if (key === '/') throw new ArtError(file, lineNo, `"/" can't be a palette key (it starts comments)`);
  if (key === TRANSPARENT) throw new ArtError(file, lineNo, `"." is reserved for transparent`);
  if (!color) throw new ArtError(file, lineNo, `bad colour "${parts[1] ?? ''}" (use #rrggbb or #rrggbbaa)`);
  if (palette.has(key)) throw new ArtError(file, lineNo, `palette key "${key}" defined twice`);
  palette.set(key, color);
}

export function parseSheet(text: string, file: string, globalPalette: Palette = new Map()): SheetDef {
  const lines = text.split(/\r?\n/);
  let name = '';
  let width = 0;
  let height = 0;
  let pivot: [number, number] | null = null;
  const localPalette = new Map<string, RGBA>();
  const frames: FrameDef[] = [];
  const anims: AnimDef[] = [];
  const recolours: Recolour[] = [];

  let mode: 'top' | 'palette' = 'top';
  let i = 0;
  while (i < lines.length) {
    const lineNo = i + 1;
    const raw = lines[i] ?? '';
    const line = stripComment(raw);
    i++;
    if (!line.trim()) continue;

    const indented = /^\s/.test(line);
    if (mode === 'palette' && indented) {
      addPaletteEntry(localPalette, line.trim(), file, lineNo);
      continue;
    }
    mode = 'top';

    const [cmd, ...args] = line.trim().split(/\s+/);
    switch (cmd) {
      case 'sheet':
        if (!args[0] || !/^[a-z0-9_-]+$/.test(args[0])) throw new ArtError(file, lineNo, 'sheet name must be lowercase letters, digits, - or _');
        name = args[0];
        break;
      case 'size': {
        width = Number(args[0]);
        height = Number(args[1]);
        if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
          throw new ArtError(file, lineNo, 'size needs two positive integers: size <width> <height>');
        }
        break;
      }
      case 'pivot': {
        const x = Number(args[0]);
        const y = Number(args[1]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw new ArtError(file, lineNo, 'pivot needs two numbers: pivot <x> <y>');
        pivot = [x, y];
        break;
      }
      case 'palette':
        mode = 'palette';
        break;
      case 'frame': {
        const frameName = args[0];
        if (!frameName) throw new ArtError(file, lineNo, 'frame needs a name');
        if (!width || !height) throw new ArtError(file, lineNo, 'declare "size" before the first frame');
        if (frames.some((f) => f.name === frameName)) throw new ArtError(file, lineNo, `frame "${frameName}" defined twice`);
        const pixels: string[] = [];
        for (let row = 0; row < height; row++) {
          const gridLineNo = i + 1;
          const gridRaw = lines[i];
          i++;
          if (gridRaw === undefined) throw new ArtError(file, gridLineNo, `frame "${frameName}" ends after ${row} rows, expected ${height}`);
          const chars = [...stripComment(gridRaw).trim()];
          if (chars.length !== width) {
            throw new ArtError(file, gridLineNo, `frame "${frameName}" row ${row + 1} is ${chars.length} wide, expected ${width}`);
          }
          pixels.push(...chars);
        }
        frames.push({ name: frameName, pixels, line: lineNo });
        break;
      }
      case 'anim': {
        const animName = args[0];
        if (!animName) throw new ArtError(file, lineNo, 'anim needs a name');
        const rest = args.slice(1);
        const fpsAt = rest.indexOf('fps');
        if (fpsAt < 1) throw new ArtError(file, lineNo, 'anim syntax: anim <name> <frame...> fps <n> [loop|once]');
        const fps = Number(rest[fpsAt + 1]);
        if (!(fps > 0)) throw new ArtError(file, lineNo, 'fps must be a positive number');
        const flags = rest.slice(fpsAt + 2);
        for (const flag of flags) {
          if (flag !== 'loop' && flag !== 'once') throw new ArtError(file, lineNo, `unknown anim flag "${flag}"`);
        }
        if (anims.some((a) => a.name === animName)) throw new ArtError(file, lineNo, `anim "${animName}" defined twice`);
        anims.push({ name: animName, frames: rest.slice(0, fpsAt), fps, loop: flags.includes('loop') });
        break;
      }
      case 'recolour': {
        const recolourName = args[0];
        if (!recolourName || !/^[a-z0-9_-]+$/.test(recolourName)) throw new ArtError(file, lineNo, 'recolour syntax: recolour <name> <key> #rrggbb [<key> #rrggbb ...]');
        if (recolours.some((r) => r.name === recolourName)) throw new ArtError(file, lineNo, `recolour "${recolourName}" defined twice`);
        const pairs = args.slice(1);
        if (!pairs.length || pairs.length % 2) throw new ArtError(file, lineNo, 'recolour syntax: recolour <name> <key> #rrggbb [<key> #rrggbb ...]');
        const colours = new Map<string, RGBA>();
        for (let k = 0; k < pairs.length; k += 2) {
          const key = pairs[k]!;
          const colour = parseColor(pairs[k + 1]!);
          if ([...key].length !== 1) throw new ArtError(file, lineNo, `recolour key must be one character, got "${key}"`);
          if (!colour) throw new ArtError(file, lineNo, `bad colour "${pairs[k + 1]}" (use #rrggbb or #rrggbbaa)`);
          colours.set(key, colour);
        }
        recolours.push({ name: recolourName, colours, line: lineNo });
        break;
      }
      default:
        throw new ArtError(file, lineNo, `unknown directive "${cmd}" (grid rows must follow a "frame" line)`);
    }
  }

  if (!name) throw new ArtError(file, 1, 'missing "sheet <name>"');
  if (!frames.length) throw new ArtError(file, 1, 'sheet has no frames');

  const palette = new Map(globalPalette);
  for (const [k, v] of localPalette) {
    if (palette.has(k)) throw new ArtError(file, 1, `local palette key "${k}" shadows art/palette.art`);
    palette.set(k, v);
  }

  for (const frame of frames) {
    frame.pixels.forEach((ch, idx) => {
      if (ch !== TRANSPARENT && !palette.has(ch)) {
        const row = Math.floor(idx / width);
        throw new ArtError(file, frame.line + 1 + row, `"${ch}" is not in the palette (frame "${frame.name}")`);
      }
    });
  }
  for (const anim of anims) {
    for (const f of anim.frames) {
      if (!frames.some((fr) => fr.name === f)) throw new ArtError(file, 1, `anim "${anim.name}" uses unknown frame "${f}"`);
    }
  }

  for (const r of recolours) {
    for (const k of r.colours.keys()) {
      if (!localPalette.has(k)) throw new ArtError(file, r.line, `recolour "${r.name}": "${k}" is not in this sheet's palette`);
    }
  }

  const [pivotX, pivotY] = pivot ?? [Math.floor(width / 2), height];
  return { name, width, height, pivotX, pivotY, palette, frames, anims, file, ...(recolours.length ? { recolours } : {}) };
}

/** Renders one frame to RGBA bytes. */
export function frameToRGBA(sheet: SheetDef, frame: FrameDef): Uint8Array {
  const out = new Uint8Array(sheet.width * sheet.height * 4);
  frame.pixels.forEach((ch, idx) => {
    if (ch === TRANSPARENT) return;
    const c = sheet.palette.get(ch);
    if (!c) return;
    out.set(c, idx * 4);
  });
  return out;
}
