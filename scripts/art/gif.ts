// Minimal animated GIF89a encoder for the art review pages (no dependency needed).
// Frames are opaque RGBA (bake the background in first); at most 256 colours across all frames.
// The LZW coder follows omggif's (MIT) encoder.

export interface GifFrame {
  rgba: Uint8Array;
  /** Frame duration in hundredths of a second. */
  delayCs: number;
}

export function encodeGif(width: number, height: number, frames: GifFrame[]): Buffer {
  if (!frames.length) throw new Error('gif: no frames');

  // One global palette for every frame.
  const index = new Map<number, number>();
  const colours: number[] = [];
  const indexed = frames.map((f) => {
    const out = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i++) {
      const rgb = ((f.rgba[i * 4] ?? 0) << 16) | ((f.rgba[i * 4 + 1] ?? 0) << 8) | (f.rgba[i * 4 + 2] ?? 0);
      let k = index.get(rgb);
      if (k === undefined) {
        k = colours.length;
        if (k >= 256) throw new Error('gif: more than 256 colours');
        index.set(rgb, k);
        colours.push(rgb);
      }
      out[i] = k;
    }
    return out;
  });

  let bits = 1;
  while (1 << bits < colours.length) bits++;
  const tableSize = 1 << bits;
  const minCodeSize = Math.max(2, bits);

  const bytes: number[] = [];
  const u16 = (v: number) => bytes.push(v & 255, (v >> 8) & 255);
  const str = (s: string) => bytes.push(...[...s].map((c) => c.charCodeAt(0)));

  str('GIF89a');
  u16(width);
  u16(height);
  bytes.push(0x80 | 0x70 | (bits - 1), 0, 0); // global table, 8-bit colour resolution
  for (let i = 0; i < tableSize; i++) {
    const c = colours[i] ?? 0;
    bytes.push((c >> 16) & 255, (c >> 8) & 255, c & 255);
  }
  // Loop forever (NETSCAPE2.0 extension).
  bytes.push(0x21, 0xff, 0x0b);
  str('NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  frames.forEach((f, n) => {
    // Each frame after the first only stores the box of pixels that changed (the earlier frame is
    // left in place under it), which keeps full-screen scene GIFs small.
    const cur = indexed[n] as Uint8Array;
    const box = n === 0 ? { x: 0, y: 0, w: width, h: height } : changedBox(indexed[n - 1] as Uint8Array, cur, width, height);
    bytes.push(0x21, 0xf9, 0x04, 0x04); // graphic control: disposal "leave in place", no transparency
    u16(Math.max(2, Math.round(f.delayCs)));
    bytes.push(0x00, 0x00);
    bytes.push(0x2c);
    u16(box.x);
    u16(box.y);
    u16(box.w);
    u16(box.h);
    bytes.push(0x00);
    bytes.push(minCodeSize);
    const sub = box.w === width && box.h === height ? cur : new Uint8Array(box.w * box.h);
    if (sub !== cur) for (let y = 0; y < box.h; y++) sub.set(cur.subarray((box.y + y) * width + box.x, (box.y + y) * width + box.x + box.w), y * box.w);
    const data = lzw(sub, minCodeSize);
    for (let p = 0; p < data.length; p += 255) {
      const chunk = data.subarray(p, p + 255);
      bytes.push(chunk.length, ...chunk);
    }
    bytes.push(0x00);
  });
  bytes.push(0x3b);
  return Buffer.from(bytes);
}

/** The smallest box holding every pixel that differs between two frames (1×1 if none do). */
function changedBox(prev: Uint8Array, cur: Uint8Array, width: number, height: number) {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (prev[i] === cur[i]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return { x: 0, y: 0, w: 1, h: 1 };
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function lzw(pixels: Uint8Array, minCodeSize: number): Uint8Array {
  const out: number[] = [];
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let table = new Map<number, number>();
  let cur = 0;
  let shift = 0;
  const emit = (code: number) => {
    cur |= code << shift;
    shift += codeSize;
    while (shift >= 8) {
      out.push(cur & 255);
      cur >>>= 8;
      shift -= 8;
    }
  };

  emit(clearCode);
  let code = pixels[0] ?? 0;
  for (let i = 1; i < pixels.length; i++) {
    const k = pixels[i] ?? 0;
    const key = (code << 8) | k;
    const found = table.get(key);
    if (found !== undefined) {
      code = found;
      continue;
    }
    emit(code);
    if (nextCode === 4096) {
      emit(clearCode);
      nextCode = eoiCode + 1;
      codeSize = minCodeSize + 1;
      table = new Map();
    } else {
      if (nextCode >= 1 << codeSize) codeSize++;
      table.set(key, nextCode++);
    }
    code = k;
  }
  emit(code);
  emit(eoiCode);
  if (shift > 0) out.push(cur & 255);
  return Uint8Array.from(out);
}
