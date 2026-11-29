// The pixel font: a text-grid format, a composer for the Vietnamese letters, and a text renderer.
//
//   // comment
//   font a                 name
//   cap 7                  rows of a capital (and a digit); every glyph grid has these rows
//   below 2                rows under the baseline a glyph may use (comma, dot below, descenders)
//   gap 1                  empty columns between letters
//   space 3                width of a space
//   markgap 1              empty rows between a letter's top and the mark over it
//   stackgap 0             empty rows between two stacked marks (Ắ: the acute over the breve)
//   dotgap 1               empty rows between the baseline and the dot below (Ạ)
//   stack right 1 -1       circumflex + acute/grave/hook: the tone sits right of the circumflex,
//                          moved (dx, dy). The Vietnamese way, and it saves height.
//   stack above            … or stacks over it, like every other pair
//
//   mark acute [dx N]      a mark: grave acute hook tilde dot breve circ
//   .#                     its grid, any size; centred on the letter (dx nudges it)
//   #.
//
//   glyph A [rise N] [anchor N]
//   .###.                  `cap` rows (+ `below` rows if it goes under the baseline). `rise` adds
//   #...#                  rows above the cap. `anchor` is the column marks centre on (default: the
//   …                      middle), for letters whose body isn't centred (Ơ, Ư with their horns).
//
// '#' is ink, '.' is empty. Ơ, Ư and Đ are drawn as glyphs; every other accented letter is built
// from its base letter plus marks (`composeVietnamese`), so a mark is drawn once.

export const MARKS = ['grave', 'acute', 'hook', 'tilde', 'dot', 'breve', 'circ'] as const;
export type MarkName = (typeof MARKS)[number];

/** A bitmap with its ink placed relative to the pen: x from the pen, y from the cap top (down +). */
export interface Glyph {
  /** Pen advance (without the font's gap). */
  adv: number;
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** 1 = ink, row-major w × h. */
  px: Uint8Array;
  /** The column marks centre on (relative to the pen). */
  anchor: number;
}

export interface Mark {
  w: number;
  h: number;
  px: Uint8Array;
  dx: number;
}

export interface FontDef {
  name: string;
  file: string;
  caption: string[];
  cap: number;
  below: number;
  gap: number;
  space: number;
  markGap: number;
  stackGap: number;
  dotGap: number;
  stack: { mode: 'above' } | { mode: 'right'; dx: number; dy: number };
  glyphs: Map<string, Glyph>;
  marks: Map<MarkName, Mark>;
}

export class FontError extends Error {
  constructor(file: string, line: number, message: string) {
    super(`${file}:${line}: ${message}`);
    this.name = 'FontError';
  }
}

const stripComment = (raw: string) => {
  const i = raw.indexOf('//');
  return (i >= 0 ? raw.slice(0, i) : raw).trimEnd();
};

/** Reads `#`/`.` grid rows from `lines` starting at `i`, until a non-grid line. */
function readGrid(lines: string[], i: number, file: string): { rows: string[]; next: number } {
  const rows: string[] = [];
  while (i < lines.length) {
    const t = stripComment(lines[i] ?? '').trim();
    if (!t || !/^[#.]+$/.test(t)) break;
    if (rows.length && t.length !== rows[0]!.length) throw new FontError(file, i + 1, `row is ${t.length} wide, expected ${rows[0]!.length}`);
    rows.push(t);
    i++;
  }
  return { rows, next: i };
}

const bits = (rows: string[]) => Uint8Array.from(rows.join('').split(''), (c) => (c === '#' ? 1 : 0));

export function parseFont(text: string, file: string): FontDef {
  const lines = text.split(/\r?\n/);
  const caption: string[] = [];
  for (const l of lines) {
    const m = /^\/\/ ?(.*)$/.exec(l.trim());
    if (!m) break;
    caption.push(m[1] ?? '');
  }
  const font: FontDef = {
    name: '',
    file,
    caption,
    cap: 0,
    below: 0,
    gap: 1,
    space: 3,
    markGap: 1,
    stackGap: 0,
    dotGap: 1,
    stack: { mode: 'above' },
    glyphs: new Map(),
    marks: new Map(),
  };
  const num = (v: string | undefined, line: number, what: string) => {
    const n = Number(v);
    if (!Number.isInteger(n)) throw new FontError(file, line, `${what} needs a whole number`);
    return n;
  };

  let i = 0;
  while (i < lines.length) {
    const lineNo = i + 1;
    const line = stripComment(lines[i] ?? '').trim();
    i++;
    if (!line) continue;
    const [cmd, ...args] = line.split(/\s+/);
    switch (cmd) {
      case 'font':
        font.name = args[0] ?? '';
        break;
      case 'cap':
      case 'below':
      case 'gap':
      case 'space':
      case 'markgap':
      case 'stackgap':
      case 'dotgap': {
        const key = ({ markgap: 'markGap', stackgap: 'stackGap', dotgap: 'dotGap' } as const)[cmd as 'markgap'] ?? (cmd as 'cap');
        font[key] = num(args[0], lineNo, cmd);
        break;
      }
      case 'stack':
        if (args[0] === 'above') font.stack = { mode: 'above' };
        else if (args[0] === 'right') font.stack = { mode: 'right', dx: num(args[1], lineNo, 'stack right dx'), dy: num(args[2], lineNo, 'stack right dy') };
        else throw new FontError(file, lineNo, 'stack above | stack right <dx> <dy>');
        break;
      case 'mark': {
        const name = args[0] as MarkName;
        if (!MARKS.includes(name)) throw new FontError(file, lineNo, `unknown mark "${args[0]}" (${MARKS.join(' ')})`);
        let dx = 0;
        for (let k = 1; k < args.length; k += 2) {
          if (args[k] === 'dx') dx = num(args[k + 1], lineNo, 'dx');
          else throw new FontError(file, lineNo, `unknown mark option "${args[k]}"`);
        }
        const { rows, next } = readGrid(lines, i, file);
        if (!rows.length) throw new FontError(file, lineNo, `mark ${name} has no grid`);
        i = next;
        font.marks.set(name, { w: rows[0]!.length, h: rows.length, px: bits(rows), dx });
        break;
      }
      case 'glyph': {
        const ch = args[0];
        if (!ch || [...ch].length !== 1) throw new FontError(file, lineNo, 'glyph needs one character');
        if (font.glyphs.has(ch)) throw new FontError(file, lineNo, `glyph "${ch}" defined twice`);
        let rise = 0;
        let anchor: number | null = null;
        for (let k = 1; k < args.length; k += 2) {
          if (args[k] === 'rise') rise = num(args[k + 1], lineNo, 'rise');
          else if (args[k] === 'anchor') anchor = num(args[k + 1], lineNo, 'anchor');
          else throw new FontError(file, lineNo, `unknown glyph option "${args[k]}"`);
        }
        if (!font.cap) throw new FontError(file, lineNo, 'declare "cap" before the first glyph');
        const { rows, next } = readGrid(lines, i, file);
        i = next;
        const h = rows.length;
        if (h !== rise + font.cap && h !== rise + font.cap + font.below) {
          throw new FontError(file, lineNo, `glyph "${ch}" is ${h} rows; expected ${rise + font.cap} (or ${rise + font.cap + font.below} with the rows below)`);
        }
        const w = rows[0]!.length;
        font.glyphs.set(ch, { adv: w, x0: 0, y0: -rise, w, h, px: bits(rows), anchor: anchor ?? Math.floor((w - 1) / 2) });
        break;
      }
      default:
        throw new FontError(file, lineNo, `unknown directive "${cmd}"`);
    }
  }
  if (!font.name) throw new FontError(file, 1, 'missing "font <name>"');
  return font;
}

// ── composing the Vietnamese letters ───────────────────────────────────────

const COMBINING: Record<MarkName, string> = {
  grave: '̀',
  acute: '́',
  hook: '̉',
  tilde: '̃',
  dot: '̣',
  breve: '̆',
  circ: '̂',
};
const TONES: (MarkName | null)[] = [null, 'grave', 'acute', 'hook', 'tilde', 'dot'];
/** The 12 Vietnamese vowels as a drawn base glyph plus a vowel mark (capitals, then lowercase). */
const VOWELS: [string, MarkName | null][] = [
  ['A', null],
  ['A', 'breve'],
  ['A', 'circ'],
  ['E', null],
  ['E', 'circ'],
  ['I', null],
  ['O', null],
  ['O', 'circ'],
  ['Ơ', null],
  ['U', null],
  ['U', 'circ'], // not Vietnamese; skipped below (Û isn't produced by any tone)
  ['Ư', null],
  ['Y', null],
  ['a', null],
  ['a', 'breve'],
  ['a', 'circ'],
  ['e', null],
  ['e', 'circ'],
  ['i', null], // built on the dotless ı, except ị, which keeps its dot
  ['o', null],
  ['o', 'circ'],
  ['ơ', null],
  ['u', null],
  ['ư', null],
  ['y', null],
];

interface Ink {
  x: number;
  y: number;
}

function inkOf(g: { x0: number; y0: number; w: number; h: number; px: Uint8Array }): Ink[] {
  const out: Ink[] = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.px[y * g.w + x]) out.push({ x: g.x0 + x, y: g.y0 + y });
  return out;
}

function fromInk(ink: Ink[], adv: number, anchor: number): Glyph {
  const xs = ink.map((p) => p.x);
  const ys = ink.map((p) => p.y);
  const x0 = Math.min(0, ...xs);
  const y0 = Math.min(0, ...ys);
  const w = Math.max(adv, ...xs.map((x) => x + 1)) - x0;
  const h = Math.max(1, ...ys.map((y) => y + 1)) - y0;
  const px = new Uint8Array(w * h);
  for (const p of ink) px[(p.y - y0) * w + (p.x - x0)] = 1;
  return { adv, x0, y0, w, h, px, anchor };
}

/** Puts marks on a base glyph: upper marks in order (vowel mark first, then the tone), dot below. */
export function compose(font: FontDef, base: Glyph, marks: MarkName[]): Glyph {
  const ink = inkOf(base);
  // The letter's top under the mark (so a horn beside it doesn't push the mark up).
  const topUnder = (x: number, w: number) => Math.min(...ink.filter((p) => p.x >= x - 1 && p.x <= x + w).map((p) => p.y), font.cap);
  let prev: { name: MarkName; x: number; y: number; w: number; h: number } | null = null;
  for (const name of marks) {
    const m = font.marks.get(name);
    if (!m) throw new Error(`${font.file}: font "${font.name}" has no "${name}" mark`);
    let x = base.anchor - Math.floor((m.w - 1) / 2) + m.dx;
    let y: number;
    if (name === 'dot') {
      y = font.cap + font.dotGap;
    } else if (!prev) {
      y = topUnder(x, m.w) - font.markGap - m.h;
    } else if (font.stack.mode === 'right' && prev.name === 'circ' && (name === 'acute' || name === 'grave' || name === 'hook')) {
      x = prev.x + prev.w + font.stack.dx;
      y = prev.y + font.stack.dy;
    } else {
      y = prev.y - font.stackGap - m.h;
    }
    for (let yy = 0; yy < m.h; yy++) for (let xx = 0; xx < m.w; xx++) if (m.px[yy * m.w + xx]) ink.push({ x: x + xx, y: y + yy });
    if (name !== 'dot') prev = { name, x, y, w: m.w, h: m.h };
  }
  return fromInk(ink, base.adv, base.anchor);
}

/** Adds every Vietnamese letter the font can build from its base letters. Returns the characters added. */
export function composeVietnamese(font: FontDef): string[] {
  const added: string[] = [];
  for (const [letter, vowelMark] of VOWELS) {
    if (letter === 'U' && vowelMark === 'circ') continue;
    if (!font.glyphs.has(letter)) continue;
    for (const tone of TONES) {
      const marks = [vowelMark, tone].filter((m): m is MarkName => !!m);
      if (!marks.length) continue;
      const ch = (letter + marks.map((m) => COMBINING[m]).join('')).normalize('NFC');
      // A glyph drawn in the font file wins (ỵ, whose dot would land on the tail).
      if ([...ch].length !== 1 || font.glyphs.has(ch)) continue;
      const baseCh = letter === 'i' && tone !== 'dot' ? 'ı' : letter;
      const base = font.glyphs.get(baseCh);
      if (!base) continue;
      font.glyphs.set(ch, compose(font, base, marks));
      added.push(ch);
    }
  }
  return added;
}

/** All 67 Vietnamese capitals with marks (and Đ), in alphabet order. */
export const VIETNAMESE_CAPITALS = [...'ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ'];
/** …and the 67 lowercase. */
export const VIETNAMESE_LOWERCASE = [...VIETNAMESE_CAPITALS.join('').toLowerCase()];

// ── text ────────────────────────────────────────────────────────────────────

export interface TextBitmap {
  w: number;
  /** Where the bitmap's left column sits relative to the pen start (≤ 0: a mark hangs out left). */
  x0: number;
  /** Ink rows above the cap top (the marks). */
  above: number;
  h: number;
  px: Uint8Array;
  /** Width of the letters alone (pen travel), for centring. */
  adv: number;
}

/** Lays out one line. `track` adds extra columns between letters. Unknown characters throw. */
export function renderText(font: FontDef, text: string, track = 0): TextBitmap {
  const ink: Ink[] = [];
  let pen = 0;
  const chars = [...text.normalize('NFC')];
  chars.forEach((ch, i) => {
    if (ch === ' ') {
      pen += font.space + track;
      return;
    }
    const g = font.glyphs.get(ch);
    if (!g) throw new Error(`font "${font.name}" has no "${ch}" (U+${ch.codePointAt(0)!.toString(16).toUpperCase()})`);
    for (const p of inkOf(g)) ink.push({ x: pen + p.x, y: p.y });
    pen += g.adv + (i < chars.length - 1 ? font.gap + track : 0);
  });
  const ys = ink.map((p) => p.y);
  const top = Math.min(0, ...ys);
  const bottom = Math.max(font.cap, ...ys.map((y) => y + 1));
  const xs = ink.map((p) => p.x);
  const left = Math.min(0, ...xs);
  const w = Math.max(pen, ...xs.map((x) => x + 1)) - left;
  const h = bottom - top;
  const px = new Uint8Array(Math.max(1, w) * h);
  for (const p of ink) px[(p.y - top) * w + (p.x - left)] = 1;
  return { w, x0: left, above: -top, h, px, adv: pen };
}

/** Characters in `text` the font can't draw. */
export function missing(font: FontDef, text: string): string[] {
  return [...new Set([...text.normalize('NFC')].filter((c) => c !== ' ' && c !== '\n' && !font.glyphs.has(c)))];
}

// ── the bitmap font the game loads ─────────────────────────────────────────

/**
 * The font as a BMFont (white glyphs on a transparent PNG, plus the XML Phaser's `load.bitmapFont`
 * reads). Each line's top is the highest mark in the font, so no glyph pokes above it:
 *   info size   = the cap height: Phaser draws at fontSize / size, so fontSize 2 × size is 2×.
 *   common base = the baseline, from the line's top. A capital's yoffset is base − cap.
 * xadvance includes the gap between letters; the space advances by `space` alone, as in renderText.
 */
export function toBMFont(font: FontDef, file: string): { rgba: Uint8Array; width: number; height: number; xml: string } {
  const chars = [...font.glyphs.entries()].sort(([a], [b]) => a.codePointAt(0)! - b.codePointAt(0)!);
  const above = Math.max(0, ...chars.map(([, g]) => -g.y0));
  const below = Math.max(font.cap, ...chars.map(([, g]) => g.y0 + g.h)) - font.cap;
  // Shelves in code-point order, 1 px apart.
  const width = 256;
  let x = 1;
  let y = 1;
  let rowH = 0;
  const placed = chars.map(([ch, g]) => {
    if (x + g.w + 1 > width) {
      x = 1;
      y += rowH + 1;
      rowH = 0;
    }
    const at = { ch, g, x, y };
    x += g.w + 1;
    rowH = Math.max(rowH, g.h);
    return at;
  });
  let height = y + rowH + 1;
  height = 2 ** Math.ceil(Math.log2(height)); // power of two: the safest size for every GPU
  const rgba = new Uint8Array(width * height * 4);
  for (const p of placed) {
    for (let yy = 0; yy < p.g.h; yy++) {
      for (let xx = 0; xx < p.g.w; xx++) {
        if (p.g.px[yy * p.g.w + xx]) rgba.set([255, 255, 255, 255], ((p.y + yy) * width + p.x + xx) * 4);
      }
    }
  }
  const attr = (o: Record<string, string | number>) =>
    Object.entries(o)
      .map(([k, v]) => `${k}="${v}"`)
      .join(' ');
  const lines = placed.map((p) =>
    `    <char ${attr({ id: p.ch.codePointAt(0)!, x: p.x, y: p.y, width: p.g.w, height: p.g.h, xoffset: p.g.x0, yoffset: above + p.g.y0, xadvance: p.g.adv + font.gap, page: 0, chnl: 15 })}/>`,
  );
  lines.unshift(`    <char ${attr({ id: 32, x: 0, y: 0, width: 0, height: 0, xoffset: 0, yoffset: 0, xadvance: font.space, page: 0, chnl: 15 })}/>`);
  const xml = `<?xml version="1.0"?>
<!-- Generated from art/${font.name}.font by scripts/art/build-fonts.ts. Don't edit. -->
<font>
  <info ${attr({ face: font.name, size: font.cap, bold: 0, italic: 0, charset: '', unicode: 1, stretchH: 100, smooth: 0, aa: 1, padding: '0,0,0,0', spacing: '1,1' })}/>
  <common ${attr({ lineHeight: above + font.cap + below + 1, base: above + font.cap, scaleW: width, scaleH: height, pages: 1, packed: 0 })}/>
  <pages>
    <page id="0" file="${file}"/>
  </pages>
  <chars count="${lines.length}">
${lines.join('\n')}
  </chars>
</font>
`;
  return { rgba, width, height, xml };
}
