// Speech bubbles: the characters' lines over their heads (the game has no voices). One bubble
// per speaker, so a new line replaces the last. A bubble follows its speaker and stays inside
// the screen. When the speaker is above the screen (the auntie falling from the sky), it sits at
// the top edge and points up. It pops up, then fades.
// It's drawn in the front layer, so at night it keeps its colours, like the characters.

import Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config.ts';
import { speechLine, type LineId, type SpeechLine, type Speaker } from './speech-lines.ts';
import type { Stage } from './stage.ts';
import { capHeight, inkBox, pixelText } from './text.ts';

export interface Point {
  x: number;
  y: number;
}

/** Every line shown, newest last (the automated tests read it). */
export const saidLog: string[] = [];

const SPEAKERS: readonly Speaker[] = ['auntie', 'husband', 'dog'];
/** The pixel font's scale: shouted lines are twice the size. */
const SCALE = 1;
const SHOUT_SCALE = 2;
/** Padding around the text's pixels (marks included), more for a shout. */
const pad = (scale: number) => ({ x: 3 + scale, y: 2 + scale });
const TAIL = 5; // px from the bubble to the head
const MARGIN = 3; // px kept from the screen edges
const POP = 0.08; // s rising into place
const FADE = 0.15; // s fading out at the end
const FILL = 0xffffff;

/** How long a line stays up unless the caller says (s): longer lines a little longer. */
export function lineSeconds(text: string): number {
  return Phaser.Math.Clamp(0.7 + 0.06 * text.length, 0.9, 1.8);
}

interface Bubble {
  g: Phaser.GameObjects.Graphics;
  text: Phaser.GameObjects.BitmapText;
  line: SpeechLine | null;
  t: number;
  seconds: number;
  /** Where the speaker's head was last drawn (world px). */
  at: Point | null;
}

export class Bubbles {
  private readonly bubbles = {} as Record<Speaker, Bubble>;

  constructor(scene: Phaser.Scene, stage: Stage) {
    for (const who of SPEAKERS) {
      const g = scene.add.graphics().setDepth(30).setVisible(false);
      const text = pixelText(scene, '', COLORS.ink, SCALE).setDepth(31).setVisible(false);
      stage.front.add([g, text]);
      this.bubbles[who] = { g, text, line: null, t: 0, seconds: 0, at: null };
    }
  }

  /** Shows a line over its speaker, for `seconds` (by default, by its length). */
  say(id: LineId, seconds?: number): void {
    const line = speechLine(id);
    const b = this.bubbles[line.who];
    b.line = line;
    b.t = 0;
    b.seconds = seconds ?? lineSeconds(line.text);
    b.text.setFontSize(capHeight(b.text.scene) * (line.shout ? SHOUT_SCALE : SCALE)).setText(line.text);
    saidLog.push(id);
    if (saidLog.length > 100) saidLog.shift();
  }

  /** Takes every bubble down (a new attempt, a skipped cutscene). */
  clear(): void {
    for (const who of SPEAKERS) this.hide(this.bubbles[who]);
  }

  /** The line a speaker is saying now, if any. */
  saying(who: Speaker): string | null {
    return this.bubbles[who].line?.id ?? null;
  }

  /**
   * @param heads where each speaker's head was drawn this frame (world px); a speaker not drawn
   *   this frame keeps its bubble where it last was
   * @param scrollX the camera's left edge (world px)
   */
  update(heads: Partial<Record<Speaker, Point>>, scrollX: number, dt: number): void {
    for (const who of SPEAKERS) {
      const b = this.bubbles[who];
      const head = heads[who];
      if (head) b.at = { x: head.x, y: head.y };
      if (!b.line) continue;
      b.t += dt;
      if (b.t >= b.seconds || !b.at) {
        this.hide(b);
        continue;
      }
      this.draw(b, b.at, scrollX);
    }
  }

  private hide(b: Bubble) {
    b.line = null;
    b.g.clear().setVisible(false);
    b.text.setVisible(false);
  }

  private draw(b: Bubble, at: Point, scrollX: number) {
    // Sized to the text's pixels, so "Ợợợ…" and "ĐỨNG LẠI!!!" keep their marks inside.
    const ink = inkBox(b.text);
    const p = pad(b.text.fontSize / capHeight(b.text.scene));
    const w = ink.w + p.x * 2;
    const h = ink.h + p.y * 2;
    const left = Phaser.Math.Clamp(Math.round(at.x - w / 2), scrollX + MARGIN, scrollX + GAME_WIDTH - MARGIN - w);
    const rise = b.t < POP ? Math.round((1 - b.t / POP) * 3) : 0;
    let top = Math.round(at.y - TAIL - h) + rise;
    // Above the screen: pinned to the top edge, pointing up at the speaker.
    const up = top < MARGIN;
    if (up) top = MARGIN;
    const left2 = left + w;
    const tx = Phaser.Math.Clamp(Math.round(at.x), left + 5, left2 - 6);
    const lean = Phaser.Math.Clamp(Math.round(at.x) - tx, -3, 3);

    const { g } = b;
    g.clear().setVisible(true);
    g.setAlpha(Math.min(1, (b.seconds - b.t) / FADE));
    // Outline (ink), then the white bubble inside it.
    g.fillStyle(COLORS.ink);
    g.fillRoundedRect(left - 1, top - 1, w + 2, h + 2, 4);
    if (up) g.fillTriangle(tx - 4, top, tx + 4, top, tx + lean, top - TAIL - 1);
    else g.fillTriangle(tx - 4, top + h, tx + 4, top + h, tx + lean, top + h + TAIL + 1);
    g.fillStyle(FILL);
    g.fillRoundedRect(left, top, w, h, 3);
    if (up) g.fillTriangle(tx - 3, top + 1, tx + 3, top + 1, tx + lean, top - TAIL + 1);
    else g.fillTriangle(tx - 3, top + h - 1, tx + 3, top + h - 1, tx + lean, top + h + TAIL - 1);

    b.text.setPosition(left + p.x - ink.x, top + p.y - ink.y).setAlpha(g.alpha).setVisible(true);
  }
}
