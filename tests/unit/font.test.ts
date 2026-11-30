import { readFile, readdir } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { composeVietnamese, missing, parseFont, renderText, toBMFont, VIETNAMESE_CAPITALS, VIETNAMESE_LOWERCASE } from '../../scripts/art/font.ts';
import { getCourse } from '../../src/rounds/index.ts';
import { DISH_TITLES, SHARE_TEXT, TIMER_SAMPLE, UI_TEXT } from '../../src/view/ui-text.ts';
import { SPEECH_LINES } from '../../src/view/speech-lines.ts';

// A tiny font: 3×3 capitals, one-pixel marks.
const TINY = `
font tiny
cap 3
below 2
markgap 1
stackgap 0
stack right 1 0
mark grave
#
mark acute
#
mark hook
#
mark tilde
##
mark dot
#
mark breve
#.#
mark circ
.#.
${['A', 'E', 'I', 'O', 'U', 'Y', 'Ơ', 'Ư', 'Đ'].map((c) => `glyph ${c}\n###\n#.#\n###`).join('\n')}
`;

describe('pixel font', () => {
  it('builds all 67 Vietnamese capitals from base letters and marks', () => {
    const font = parseFont(TINY, 'tiny');
    expect(composeVietnamese(font)).toHaveLength(64); // + Ơ Ư Đ, which are drawn
    expect(missing(font, VIETNAMESE_CAPITALS.join(''))).toEqual([]);
  });

  it('puts marks above the letter, the dot below the baseline, and a tone right of the circumflex', () => {
    const font = parseFont(TINY, 'tiny');
    composeVietnamese(font);
    const a = font.glyphs.get('Á')!;
    expect(a.y0).toBe(-2); // one row of gap, then the mark
    const dot = font.glyphs.get('Ạ')!;
    expect(dot.y0 + dot.h).toBe(5); // cap 3, one row of gap, the dot
    const stacked = font.glyphs.get('Ấ')!;
    expect(stacked.adv).toBe(3); // the tone hangs over, the pen doesn't move further
    expect(stacked.x0 + stacked.w).toBe(5); // circumflex at 0..2, then a column of gap, then the tone
  });

  it('lays out text with the gap and the space', () => {
    const font = parseFont(TINY, 'tiny');
    expect(renderText(font, 'AA').adv).toBe(7);
    expect(renderText(font, 'A A').adv).toBe(10); // 3, the gap, a space of 3, 3
    expect(() => renderText(font, 'Q')).toThrow(/no "Q"/);
  });

  it('reads every font draft, and each can write every card and banner', async () => {
    const dir = 'art/drafts';
    const files = (await readdir(dir)).filter((f) => f.endsWith('.font'));
    const lines = 'GÀ LUỘC GÀ NƯỚNG ĐỒ CHƠI CỦA CẬU VÀNG CHÚ BẢY · VUA NHẬU ROUND 10 123/4/5/6/7/8/9/10/11/12 PRESS ANY KEY TO GO AGAIN TAP SKIP DEATHS: 47';
    for (const f of files) {
      const font = parseFont(await readFile(`${dir}/${f}`, 'utf8'), f);
      composeVietnamese(font);
      expect(missing(font, lines + VIETNAMESE_CAPITALS.join('')), f).toEqual([]);
      // A font with lowercase has all of it, and can write the speech bubbles as they are.
      if (font.glyphs.has('a')) {
        const bubbles = 'Á à! Con gà này! Đứng lại! ĐỨNG LẠI!!! Ông ơi! Ợợợ… Hự! Trời ơi… VÀNG ƠI!';
        expect(missing(font, 'abcdefghijklmnopqrstuvwxyz' + VIETNAMESE_LOWERCASE.join('') + bubbles), f).toEqual([]);
      }
    }
  });

  it('the game font (art/font.font) has every letter the game shows', async () => {
    const font = parseFont(await readFile('art/font.font', 'utf8'), 'font.font');
    composeVietnamese(font);
    const texts = [
      ...Object.values(DISH_TITLES),
      ...Object.values(UI_TEXT),
      ...SPEECH_LINES.map((l) => l.text),
      ...getCourse().map((r) => r.address),
      '0123456789 · R hits B: slow', // the numbers on the cards, and the debug line
      TIMER_SAMPLE, // Hell mode's timer and splits
      ...Object.values(SHARE_TEXT),
      'ĐÃ THÀNH GÀ LUỘC 47 LẦN · NMHSKYWALKER.GITHUB.IO/MAT-MANG', // a share card, all of it
    ];
    expect(missing(font, texts.join(''))).toEqual([]);
  });

  it('exports a bitmap font with capitals on one baseline and the gap in the advance', () => {
    const font = parseFont(TINY, 'tiny');
    composeVietnamese(font);
    const bm = toBMFont(font, 'tiny.png');
    const char = (c: string) => {
      const m = new RegExp(`<char id="${c.codePointAt(0)}" ([^/]*)/>`).exec(bm.xml);
      return Object.fromEntries([...(m?.[1] ?? '').matchAll(/(\w+)="(-?\d+)"/g)].map(([, k, v]) => [k, Number(v)]));
    };
    const base = Number(/base="(\d+)"/.exec(bm.xml)?.[1]);
    expect(char('A').yoffset).toBe(base - 3); // cap 3
    expect(char('Á').yoffset).toBe(base - 5); // the mark sits one row above
    expect(char('A').xadvance).toBe(4); // 3 wide, then the gap
    expect(char(' ').xadvance).toBe(font.space);
    expect(bm.xml.match(/<char /g)).toHaveLength(font.glyphs.size + 1);
    expect(bm.rgba.length).toBe(bm.width * bm.height * 4);
  });
});
