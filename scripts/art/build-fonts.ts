// Builds art/*.font into bitmap fonts for the game: public/assets/fonts/<name>.png + <name>.xml.
// Called by the art build (scripts/art/build.ts), so `npm run art` and the dev server's watcher
// rebuild the font whenever the .font file is saved.

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';
import { composeVietnamese, parseFont, toBMFont, type FontDef } from './font.ts';

export const FONT_OUT_DIR = path.join('public', 'assets', 'fonts');

export async function loadFonts(root = process.cwd()): Promise<FontDef[]> {
  const dir = path.join(root, 'art');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.font')).sort();
  const fonts: FontDef[] = [];
  for (const f of files) {
    const font = parseFont(await readFile(path.join(dir, f), 'utf8'), `art/${f}`);
    if (font.name !== path.basename(f, '.font')) throw new Error(`art/${f}: the font's name ("${font.name}") must match its file name`);
    composeVietnamese(font);
    fonts.push(font);
  }
  return fonts;
}

/** Writes each font; returns the files that changed (unchanged bytes aren't rewritten). */
export async function buildFonts(opts: { root?: string; log?: (msg: string) => void } = {}): Promise<string[]> {
  const root = opts.root ?? process.cwd();
  const changed: string[] = [];
  const outDir = path.join(root, FONT_OUT_DIR);
  for (const font of await loadFonts(root)) {
    const bm = toBMFont(font, `${font.name}.png`);
    const png = new PNG({ width: bm.width, height: bm.height });
    png.data.set(bm.rgba);
    for (const [name, data] of [
      [`${font.name}.png`, PNG.sync.write(png, { colorType: 6 })],
      [`${font.name}.xml`, Buffer.from(bm.xml)],
    ] as const) {
      const file = path.join(outDir, name);
      const prev = await readFile(file).catch(() => null);
      if (prev?.equals(data)) continue;
      await mkdir(outDir, { recursive: true });
      await writeFile(file, data);
      changed.push(file);
    }
    opts.log?.(`font: ${font.name}, ${font.glyphs.size} characters → ${path.relative(root, outDir)}/${font.name}.png (${bm.width}×${bm.height})${changed.length ? '' : ' (unchanged)'}`);
  }
  return changed;
}
