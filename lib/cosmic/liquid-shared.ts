/* What both sides of the liquid stage know (lib/cosmic/liquid.ts, liquid-core.ts). */
export type Mark = 'logotype' | 'monogram';
type RGB = [number, number, number];

/** The skies: a nebula's gas, a second gas through it and its glow. */
export const PALETTES: { a: RGB; b: RGB; c: RGB }[] = [
  { a: [0.26, 0.11, 0.6], b: [0.05, 0.32, 0.78], c: [0.86, 0.4, 1] }, // 0 violet deep
  { a: [0.04, 0.42, 0.66], b: [0.62, 0.1, 0.52], c: [0.36, 0.88, 1] }, // 1 cyan and magenta
  { a: [0.6, 0.2, 0.1], b: [0.28, 0.07, 0.46], c: [1, 0.64, 0.32] }, // 2 ember
  { a: [0.09, 0.13, 0.42], b: [0.34, 0.14, 0.6], c: [0.42, 0.78, 1] }, // 3 calm navy (the site's own)
  { a: [0.03, 0.38, 0.36], b: [0.1, 0.14, 0.52], c: [0.4, 1, 0.82] }, // 4 teal
  { a: [0.5, 0.08, 0.38], b: [0.2, 0.1, 0.55], c: [1, 0.5, 0.86] }, // 5 rose
  { a: [0.05, 0.4, 0.22], b: [0.35, 0.3, 0.06], c: [1, 0.85, 0.4] }, // 6 emerald and gold
  { a: [0.1, 0.28, 0.45], b: [0.25, 0.3, 0.5], c: [0.75, 0.9, 1] }, // 7 ice
  { a: [0.5, 0.05, 0.12], b: [0.15, 0.08, 0.5], c: [1, 0.4, 0.4] }, // 8 crimson and indigo
  { a: [0.45, 0.25, 0.08], b: [0.35, 0.1, 0.35], c: [1, 0.75, 0.45] }, // 9 golden dusk
];

export const MARKS = {
  logotype: { src: '/Images/logo.svg', w: 1034, h: 237 },
  monogram: { src: '/Images/logo-mark.svg', w: 256, h: 228 },
} as const;

/** Where the mark sits, in CSS pixels (its letters, not the padded texture). */
export function logoBox(mark: Mark, vw: number, vh: number) {
  const m = MARKS[mark];
  // A short screen (a phone on its side) keeps the logotype smaller and higher,
  // leaving room for the tagline and the readout under it.
  const short = vh < 520;
  const w = mark === 'logotype' ? Math.min(vw * 0.84, 980, vh * (short ? 1.3 : 1.6)) : Math.min(vw * 0.408, 180, vh * 0.312);
  const h = (w * m.h) / m.w;
  const cx = vw / 2, cy = vh * (mark === 'logotype' ? (short ? 0.4 : 0.45) : 0.46);
  return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy };
}
