// The share card (the user asked for it, 2026-11-30): a picture of a dish you've become, "ĐÃ THÀNH
// GÀ LUỘC 47 LẦN", in the offline page's greys and the game's pixel font. On a phone it goes to the
// share sheet; elsewhere (or where sharing files isn't allowed, like a page that isn't https) it
// downloads as a PNG. Made on the device: nothing is uploaded.

import type Phaser from 'phaser';
import type { DishId } from '../save.ts';
import { DISH_TITLES, SHARE_TEXT } from '../view/ui-text.ts';
import { drawText, fontCap, frameSize, paintDish, textWidth } from './atlas.ts';

/** 1200×630: the size link previews and share sheets expect. */
export const SHARE_W = 1200;
export const SHARE_H = 630;
/** Where the game lives (the public site), for the card's footer. */
export const GAME_URL = 'nmhskywalker.github.io/mat-mang';
const PAPER = '#f7f7f7';
const INK = '#535353';
const MID = '#a0a0a0';
const LIGHT = '#dadada';

/** "ĐÃ THÀNH GÀ LUỘC" and "47 LẦN": the two lines of the card. */
export function shareLines(dish: DishId, count: number): [string, string] {
  return [`${SHARE_TEXT.became} ${DISH_TITLES[dish]}`, `${count} ${SHARE_TEXT.times}`];
}

/** The card, drawn on a new canvas. */
export function drawShareCard(game: Phaser.Game, dish: DishId, count: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_W;
  canvas.height = SHARE_H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, SHARE_W, SHARE_H);

  // The dish on its plate (Cậu Vàng's: the feathers, and him sitting beside them, as on the death card).
  const art = 7;
  const dishArt = document.createElement('canvas');
  paintDish(dishArt, game, dish, art);
  const plateY = 70;
  // Centred on the plate (where the death card centres it), so Cậu Vàng sits off to the right.
  const plate = frameSize(game, `card-dish/${dish}1`) ?? { w: 48, h: 40 };
  const plateLeftInArt = dish === 'vang' ? 0 : (dishArt.width - plate.w * art) / 2;
  ctx.drawImage(dishArt, Math.round(SHARE_W / 2 - (plate.w * art) / 2 - plateLeftInArt), plateY + plate.h * art - dishArt.height);
  // The ground line under it, like the dino's.
  const groundY = plateY + plate.h * art + 14;
  ctx.fillStyle = LIGHT;
  ctx.fillRect(120, groundY, SHARE_W - 240, 4);

  // "ĐÃ THÀNH GÀ LUỘC" / "47 LẦN", as big as fits.
  const [line1, line2] = shareLines(dish, count);
  const cap = fontCap(game);
  const widest = Math.max(textWidth(game, line1), textWidth(game, line2), 1);
  const scale = Math.max(2, Math.min(6, Math.floor((SHARE_W - 160) / widest)));
  let y = groundY + 40;
  drawText(ctx, game, line1, SHARE_W / 2, y, scale, INK, 'center');
  y += cap * scale + 3 * scale + 14;
  drawText(ctx, game, line2, SHARE_W / 2, y, scale, INK, 'center');

  // The game's name and where to play it, in the corner.
  drawText(ctx, game, `${SHARE_TEXT.title} · ${GAME_URL.toUpperCase()}`, SHARE_W - 40, SHARE_H - 40 - cap * 2, 2, MID, 'right');
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no PNG'))), 'image/png'));

/** What happened: shared through the sheet, downloaded, or nothing (cancelled). */
export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

/** Makes the card and shares it (phone) or downloads it (computer, or no file sharing). */
export async function shareDish(game: Phaser.Game, dish: DishId, count: number): Promise<ShareOutcome> {
  const blob = await toBlob(drawShareCard(game, dish, count));
  const name = `mat-mang-${dish}-${count}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const data: ShareData = { files: [file], title: SHARE_TEXT.title, text: `${shareLines(dish, count).join(' ')} · https://${GAME_URL}/` };
  // Only touch devices get the sheet: on a computer, a download is what people expect.
  if (matchMedia('(pointer: coarse)').matches && typeof nav.share === 'function' && nav.canShare?.(data)) {
    try {
      await nav.share(data);
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      // Anything else (not allowed here): fall back to the download.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
