// The pixel ◀ ▶ buttons: a key with cut corners and two-pixel strokes (the weight of the font and
// the death card's restart arrow), with a stepped arrow inside. Grey UI like the cards, so it's
// drawn in one colour: style.css paints the page's ink through it as a mask, which inverts at
// night with the rest of the page. Held, the key fills and the arrow shows through.
//
// The buttons hold no text, so a long press on Android has nothing to select.

/** ▶ at rest. `#` is the key's outline, `T` the arrow; ◀ is the mirror image. */
const RIGHT = [
  '..###############..',
  '.#################.',
  '##...............##',
  '##...............##',
  '##...............##',
  '##....T..........##',
  '##....TTT........##',
  '##....TTTTT......##',
  '##....TTTTTTT....##',
  '##....TTTTTTTT...##',
  '##....TTTTTTT....##',
  '##....TTTTT......##',
  '##....TTT........##',
  '##....T..........##',
  '##...............##',
  '##...............##',
  '##...............##',
  '.#################.',
  '..###############..',
];

const mirror = (rows: string[]) => rows.map((r) => [...r].reverse().join(''));

/** Held: the key's inside fills, and the arrow is cut out of it. */
function pressed(rows: string[]): string[] {
  return rows.map((r, y) => {
    if (y < 2 || y > rows.length - 3) return r;
    return [...r].map((ch, x) => (x < 2 || x > r.length - 3 ? ch : ch === 'T' ? '.' : '#')).join('');
  });
}

/** The rows as an SVG of crisp one-pixel runs, as a CSS url(). */
export function maskUrl(rows: string[]): string {
  const rects: string[] = [];
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/[^.]+/g)) rects.push(`<rect x="${m.index}" y="${y}" width="${m[0].length}" height="1"/>`);
  });
  const w = rows[0]!.length;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${rows.length}" shape-rendering="crispEdges">${rects.join('')}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export const PAD_ART = {
  right: RIGHT,
  left: mirror(RIGHT),
  rightOn: pressed(RIGHT),
  leftOn: pressed(mirror(RIGHT)),
};

/** Gives each button its art (style.css reads --art and --art-on). */
export function paintPadButtons(left: HTMLElement, right: HTMLElement): void {
  left.style.setProperty('--art', maskUrl(PAD_ART.left));
  left.style.setProperty('--art-on', maskUrl(PAD_ART.leftOn));
  right.style.setProperty('--art', maskUrl(PAD_ART.right));
  right.style.setProperty('--art-on', maskUrl(PAD_ART.rightOn));
}
