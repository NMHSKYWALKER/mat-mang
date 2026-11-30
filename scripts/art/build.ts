// Builds art/*.art into one texture atlas for the game (and art/*.font into bitmap fonts, see build-fonts.ts):
//   public/assets/sprites/sprites.png   all frames, packed
//   public/assets/sprites/sprites.json  Phaser "JSON Hash" atlas (frame names "<sheet>/<frame>")
//   public/assets/sprites/anims.json    Phaser animation JSON (keys "<sheet>/<anim>")
// With `preview: true` it also writes enlarged contact sheets to art-preview/ for checking the art.
//
// One atlas (not one per character) because mobile WebGL batches a single texture at a time.

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';
import { frameToRGBA, parsePalette, parseSheet, type SheetDef } from './parse.ts';
import { packShelves } from './pack.ts';
import { writePreviews } from './preview.ts';
import { buildFonts } from './build-fonts.ts';

export const ART_DIR = 'art';
export const OUT_DIR = path.join('public', 'assets', 'sprites');
export const PREVIEW_DIR = 'art-preview';
export const ATLAS_KEY = 'sprites';
/** Every phone GPU in use takes a texture this big (px each way); bigger ones are not a given. */
export const MAX_ATLAS = 2048;

export interface BuildOptions {
  root?: string;
  preview?: boolean;
  log?: (msg: string) => void;
}

export interface BuildResult {
  sheets: SheetDef[];
  frameCount: number;
  animCount: number;
  changed: string[];
}

export async function loadSheets(root = process.cwd()): Promise<SheetDef[]> {
  const artDir = path.join(root, ART_DIR);
  const paletteFile = path.join(artDir, 'palette.art');
  const globalPalette = parsePalette(await readFile(paletteFile, 'utf8'), path.relative(root, paletteFile));
  const files = (await readdir(artDir)).filter((f) => f.endsWith('.art') && f !== 'palette.art').sort();
  const sheets: SheetDef[] = [];
  for (const f of files) {
    const full = path.join(artDir, f);
    const sheet = parseSheet(await readFile(full, 'utf8'), path.relative(root, full), globalPalette);
    // A sheet, then its recoloured copies ("husband-red": the same frames with the skin redder).
    const copies = (sheet.recolours ?? []).map((r) => ({ ...sheet, name: `${sheet.name}-${r.name}`, palette: new Map([...sheet.palette, ...r.colours]), recolours: undefined }));
    for (const s of [sheet, ...copies]) {
      if (sheets.some((other) => other.name === s.name)) throw new Error(`${f}: sheet name "${s.name}" is already used`);
      sheets.push(s);
    }
  }
  return sheets;
}

/** Writes a file only when its bytes changed, so the dev server doesn't reload for nothing. */
async function writeIfChanged(file: string, data: Buffer | string, changed: string[]) {
  const next = typeof data === 'string' ? Buffer.from(data) : data;
  try {
    const prev = await readFile(file);
    if (prev.equals(next)) return;
  } catch {
    // missing: write it
  }
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, next);
  changed.push(file);
}

export async function buildArt(opts: BuildOptions = {}): Promise<BuildResult> {
  const root = opts.root ?? process.cwd();
  const log = opts.log ?? (() => {});
  const sheets = await loadSheets(root);

  const items = sheets.flatMap((s) => s.frames.map((f) => ({ id: `${s.name}/${f.name}`, width: s.width, height: s.height, sheet: s, frame: f })));
  // The narrowest atlas that stays within MAX_ATLAS both ways.
  const packed = [512, 1024, MAX_ATLAS].map((w) => packShelves(items, w)).find((p) => p.height <= MAX_ATLAS);
  if (!packed) throw new Error(`the frames don't fit a ${MAX_ATLAS}×${MAX_ATLAS} atlas`);
  const byId = new Map(items.map((it) => [it.id, it]));

  const png = new PNG({ width: packed.width, height: packed.height });
  png.data.fill(0);
  const frames: Record<string, unknown> = {};
  for (const p of packed.placed) {
    const it = byId.get(p.id);
    if (!it) continue;
    const rgba = frameToRGBA(it.sheet, it.frame);
    for (let row = 0; row < it.height; row++) {
      const src = row * it.width * 4;
      const dst = ((p.y + row) * packed.width + p.x) * 4;
      png.data.set(rgba.subarray(src, src + it.width * 4), dst);
    }
    frames[p.id] = {
      frame: { x: p.x, y: p.y, w: it.width, h: it.height },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: it.width, h: it.height },
      sourceSize: { w: it.width, h: it.height },
      pivot: { x: it.sheet.pivotX / it.width, y: it.sheet.pivotY / it.height },
    };
  }

  // Keep frame order stable (by id) in the JSON regardless of packing order.
  const orderedFrames = Object.fromEntries(Object.keys(frames).sort().map((k) => [k, frames[k]]));
  const atlas = {
    frames: orderedFrames,
    meta: { app: 'mat-mang art pipeline', image: `${ATLAS_KEY}.png`, format: 'RGBA8888', size: { w: packed.width, h: packed.height }, scale: '1' },
  };

  const anims = {
    anims: sheets.flatMap((s) =>
      s.anims.map((a) => ({
        key: `${s.name}/${a.name}`,
        type: 'frame',
        frames: a.frames.map((f) => ({ key: ATLAS_KEY, frame: `${s.name}/${f}` })),
        frameRate: a.fps,
        repeat: a.loop ? -1 : 0,
      })),
    ),
  };

  const changed: string[] = [];
  const outDir = path.join(root, OUT_DIR);
  await writeIfChanged(path.join(outDir, `${ATLAS_KEY}.png`), PNG.sync.write(png, { colorType: 6 }), changed);
  await writeIfChanged(path.join(outDir, `${ATLAS_KEY}.json`), JSON.stringify(atlas, null, 1) + '\n', changed);
  await writeIfChanged(path.join(outDir, 'anims.json'), JSON.stringify(anims, null, 1) + '\n', changed);

  // The pixel font (art/*.font) is built alongside the sprites.
  changed.push(...(await buildFonts({ root, log })));

  if (opts.preview) {
    const written = await writePreviews(sheets, path.join(root, PREVIEW_DIR));
    log(`previews: ${written.map((w) => path.relative(root, w)).join(', ')}`);
  }

  const frameCount = items.length;
  const animCount = anims.anims.length;
  log(`art: ${sheets.length} sheets, ${frameCount} frames, ${animCount} anims → ${path.relative(root, outDir)}/${ATLAS_KEY}.png (${packed.width}×${packed.height})${changed.length ? '' : ' (unchanged)'}`);
  return { sheets, frameCount, animCount, changed };
}
