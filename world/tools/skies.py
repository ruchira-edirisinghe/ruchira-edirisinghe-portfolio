"""Packs HDR skies (Poly Haven .hdr, NASA starmap .exr) into WebP that keeps the bright range.
Usage: py world/tools/skies.py <folder with the .hdr/.exr files>   ->  public/world/sky/*.webp
A stored value q means light q*q / (1.004 - q*q) * 1.2 (see engine/sky.ts)."""
import os, sys
import numpy as np, cv2
SKIES = {'qwantani_moonrise_puresky': ('dusk', 4096, .5), 'belfast_sunset_puresky': ('storm', 4096, 1), 'kloppenheim_06_puresky': ('frost', 4096, 1), 'evening_road_01_puresky': ('gold', 4096, 1), 'qwantani_night_puresky': ('desert', 4096, 1), 'fireplace': ('hearth', 1024, 1), 'stars': ('stars', 4096, 1)}
src, out = sys.argv[1], 'public/world/sky'; os.makedirs(out, exist_ok=True)
for name, (to, w, _) in SKIES.items():
    p = next((os.path.join(src, name + e) for e in ('.hdr', '.exr') if os.path.exists(os.path.join(src, name + e))), None)
    if not p: print('missing', name); continue
    if p.endswith('.exr'):
        import OpenEXR; f = OpenEXR.File(p); ch = f.channels(); a = ch['RGB'].pixels if 'RGB' in ch else np.stack([ch[c].pixels for c in 'RGB'], -1); a = a[..., ::-1].astype(np.float32)
    else: a = cv2.imread(p, cv2.IMREAD_UNCHANGED)
    a = np.nan_to_num(np.maximum(a, 0)); a = cv2.resize(a, (w, w // 2), interpolation=cv2.INTER_AREA)
    med = float(np.exp(np.log(a.mean(-1) + 1e-5).mean())); k = {'stars': 1.6}.get(to, .22 / max(med, 1e-4)); a = a * k
    q = np.sqrt(a / 1.2 * 1.004 / (1 + a / 1.2)); cv2.imwrite(f'{out}/{to}.webp', np.clip(q * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 82])
    lum = a.mean(-1); y, x = np.unravel_index(cv2.GaussianBlur(np.minimum(lum, 400), (0, 0), 6).argmax(), lum.shape); ph, th = (x / w - .5) * 2 * np.pi, (.5 - y / (w // 2)) * np.pi
    print(to, os.path.getsize(f'{out}/{to}.webp') // 1024, 'KB', 'gain %.3g' % k, 'brightest dir', [round(float(v), 2) for v in (np.cos(th) * np.cos(ph), np.sin(th), np.cos(th) * np.sin(ph))], 'max %.0f' % lum.max())
