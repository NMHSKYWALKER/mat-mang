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
    bytes.push(0x21, 0xf9, 0x04, 0x04); // graphic control: disposal "leave in place", no transparency
    u16(Math.max(2, Math.round(f.delayCs)));
    bytes.push(0x00, 0x00);
    bytes.push(0x2c);
    u16(0);
    u16(0);
    u16(width);
    u16(height);
    bytes.push(0x00);
    bytes.push(minCodeSize);
    const data = lzw(indexed[n] as Uint8Array, minCodeSize);
    for (let p = 0; p < data.length; p += 255) {
      const chunk = data.subarray(p, p + 255);
      bytes.push(chunk.length, ...chunk);
    }
    bytes.push(0x00);
  });
  bytes.push(0x3b);
  return Buffer.from(bytes);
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
