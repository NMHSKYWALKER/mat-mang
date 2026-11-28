import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { TOUCH_LAYOUT_DEFAULTS, cssVar } from '../../src/input/touch-layout.ts';

describe('touch layout', () => {
  it('style.css starts from the same defaults as touch-layout.ts', async () => {
    const css = await readFile(new URL('../../src/style.css', import.meta.url), 'utf8');
    for (const [key, value] of Object.entries(TOUCH_LAYOUT_DEFAULTS)) {
      expect(css, `${cssVar(key)} in src/style.css`).toMatch(new RegExp(`${cssVar(key)}:\\s*${String(value).replace('.', '\\.')};`));
    }
  });

  it('names the CSS variables after the knobs', () => {
    expect(cssVar('padZone')).toBe('--pad-zone');
    expect(cssVar('padOpacity')).toBe('--pad-opacity');
  });
});
