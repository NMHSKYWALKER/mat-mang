// Shelf packer: deterministic, so the same sources always give byte-identical PNGs.

export interface PackInput {
  id: string;
  width: number;
  height: number;
}

export interface Placed extends PackInput {
  x: number;
  y: number;
}

export interface PackResult {
  width: number;
  height: number;
  placed: Placed[];
}

/**
 * Packs rectangles into rows ("shelves"), tallest first. `padding` transparent pixels
 * separate neighbours so nearest-neighbour sampling never bleeds between frames.
 */
export function packShelves(items: PackInput[], atlasWidth = 512, padding = 2): PackResult {
  const sorted = [...items].sort((a, b) => b.height - a.height || b.width - a.width || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const placed: Placed[] = [];
  let x = padding;
  let y = padding;
  let shelfHeight = 0;
  for (const item of sorted) {
    if (item.width + padding * 2 > atlasWidth) {
      throw new Error(`frame ${item.id} (${item.width}px) is wider than the atlas (${atlasWidth}px)`);
    }
    if (x + item.width + padding > atlasWidth) {
      y += shelfHeight + padding;
      x = padding;
      shelfHeight = 0;
    }
    placed.push({ ...item, x, y });
    x += item.width + padding;
    shelfHeight = Math.max(shelfHeight, item.height);
  }
  const used = y + shelfHeight + padding;
  // Round the height up to a multiple of 8 so small edits don't change the size constantly.
  const height = Math.max(8, Math.ceil(used / 8) * 8);
  return { width: atlasWidth, height, placed };
}
