import { bumps } from './normal';

/** Turns a height picture into a normal map, away from the main thread. Upside down, the way the graphics card reads it. */
addEventListener('message', async ({ data }: MessageEvent<{ id: number; p: ImageBitmap; k: number }>) => {
  const { id, p, k } = data, w = p.width, h = p.height, x = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!; x.drawImage(p, 0, 0); p.close(); const im = new ImageData(w, h);
  bumps(x.getImageData(0, 0, w, h).data, new Uint32Array(im.data.buffer), w, h, k); const b = await createImageBitmap(im, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); postMessage({ id, b }, { transfer: [b] });
});
