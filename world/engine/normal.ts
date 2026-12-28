/** Height map (the red of `s`) to normal map, wrapping round at the edges. */
export function bumps(s: Uint8ClampedArray, out: Uint32Array, w: number, h: number, k: number) {
  const q = k / 255;
  for (let j = 0; j < h; j++) {
    const up = ((j + h - 1) % h) * w, down = ((j + 1) % h) * w, row = j * w;
    for (let i = 0; i < w; i++) {
      const a = s[(row + (i ? i - 1 : w - 1)) * 4] - s[(row + (i + 1 < w ? i + 1 : 0)) * 4], b = s[(down + i) * 4] - s[(up + i) * 4]; if (!a && !b) { out[row + i] = 0xffff7f7f; continue; }
      const dx = a * q, dy = b * q, l = 127.5 / Math.sqrt(dx * dx + dy * dy + 1); out[row + i] = 0xff000000 | (l + 127.5) << 16 | (dy * l + 127.5) << 8 | (dx * l + 127.5);
    }
  }
}
