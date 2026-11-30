// Every fixed line of text the HUD shows, in one place, so the font test (tests/unit/font.test.ts)
// can check that the pixel font has every letter. Speech lines are in speech-lines.ts, and the
// round addresses in src/rounds/*.json.

import type { Dish } from './placeholders.ts';

export const DISH_TITLES: Record<Dish, string> = {
  luoc: 'GÀ LUỘC',
  nuong: 'GÀ NƯỚNG',
  vang: 'ĐỒ CHƠI CỦA CẬU VÀNG',
};

export const UI_TEXT = {
  round: 'ROUND',
  deaths: ' DEATHS',
  again: 'PRESS ANY KEY TO GO AGAIN',
  againTouch: 'TAP TO GO AGAIN',
  skip: 'PRESS ANY KEY TO SKIP',
  skipTouch: 'TAP TO SKIP',
  bossName: 'CHÚ BẢY',
  bossTitle: 'VUA NHẬU',
  /** Hell mode's best time, like the dino's high score. */
  hi: 'HI',
} as const;

/** Hell mode's timer and splits use digits, ':', '.', '-' and '+' (tests/unit/font.test.ts). */
export const TIMER_SAMPLE = '0123456789:.-+';

/** The share card (src/ui/share.ts): "ĐÃ THÀNH GÀ LUỘC", the count with "LẦN", and the footer. */
export const SHARE_TEXT = {
  became: 'ĐÃ THÀNH',
  times: 'LẦN',
  title: 'MẤT MẠNG',
} as const;
