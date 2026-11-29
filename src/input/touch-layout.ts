// The touch zones' layout: how wide the steering side is, and the size and place of ◀ ▶. These
// are CSS variables on #touch that src/style.css reads, so the debug panel (?debug → Touch) can
// change them live on a real phone. The defaults here and in style.css must match (a unit test
// checks). Picked 2026-11-29 without thumbs-on testing: bigger pads, a wider gap so a thumb
// resting on ▶ doesn't brake, and clear of Android's edge gestures.

export const touchLayout = {
  padZone: 45, // % of the screen width that steers (◀ ▶); the rest jumps and ducks
  padSize: 18, // ◀ ▶ size, % of the screen height (within 3.5–5 px per step, for odd screens)
  padBottom: 7, // space under ◀ ▶, % of the screen height
  padLeft: 4, // space left of ◀, % of the screen width
  padGap: 20, // px between ◀ and ▶
  padOpacity: 0.28, // how strongly ◀ ▶ show
};

export type TouchLayout = typeof touchLayout;
export const TOUCH_LAYOUT_DEFAULTS: Readonly<TouchLayout> = { ...touchLayout };

/** padZone → --pad-zone */
export const cssVar = (key: string) => `--${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

/** Writes the layout onto the touch root (the debug panel does this; style.css has the defaults). */
export function applyTouchLayout(root: HTMLElement, layout: TouchLayout = touchLayout): void {
  for (const [key, value] of Object.entries(layout)) root.style.setProperty(cssVar(key), String(value));
}
