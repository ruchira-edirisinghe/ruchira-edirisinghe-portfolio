"""The moon over the court: its near side, lit from the left, with every crater
casting its shadow. Made from NASA's CGI Moon Kit (https://svs.gsfc.nasa.gov/4720):
  py world/tools/moon.py <lroc_color_2k.jpg> <ldem_16_uint.tif> public/world/img/moon.webp"""
import sys
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
col = np.asarray(Image.open(sys.argv[1]).convert('RGB'), np.float32) / 255
el = np.asarray(Image.open(sys.argv[2]), np.float32) * .5 / 1737400
S, N = 1536, 3072
y, x = np.mgrid[0:N, 0:N].astype(np.float32); x = (x + .5) / N * 2 - 1; y = 1 - (y + .5) / N * 2
x, y = x * 1.004, y * 1.004; rr = x * x + y * y; ins = rr < 1; z = np.sqrt(np.maximum(0, 1 - rr))

def look(m, lon, lat):
    h, w = m.shape[:2]; u = (lon / (2 * np.pi) + .5) * w - .5; v = (.5 - lat / np.pi) * h - .5
    i = np.floor(u).astype(int); j = np.floor(v).astype(int); a, b = u - i, v - j
    if m.ndim == 3: a, b = a[..., None], b[..., None]
    j0, j1 = np.clip(j, 0, h - 1), np.clip(j + 1, 0, h - 1)
    return (m[j0, i % w] * (1 - a) + m[j0, (i + 1) % w] * a) * (1 - b) + (m[j1, i % w] * (1 - a) + m[j1, (i + 1) % w] * a) * b

lat, lon = np.arcsin(np.clip(y, -1, 1)), np.arctan2(x, z)
# slopes east and north, a good deal steeper than they are, as every picture of the moon has them
h, w = el.shape; dlon = 2 * np.pi / w; clat = np.maximum(.05, np.cos((.5 - (np.arange(h) + .5) / h) * np.pi))[:, None]
ge = (np.roll(el, -1, 1) - np.roll(el, 1, 1)) / (2 * dlon) / clat; gn = -np.gradient(el, axis=0) / dlon
UP = 3.2; e, n = look(ge, lon, lat) * UP, look(gn, lon, lat) * UP
P = np.stack([x, y, z], -1); E = np.stack([np.cos(lon), 0 * x, -np.sin(lon)], -1); No = np.stack([-np.sin(lat) * np.sin(lon), np.cos(lat), -np.sin(lat) * np.cos(lon)], -1)
nm = P - E * e[..., None] - No * n[..., None]; nm /= np.linalg.norm(nm, axis=-1, keepdims=True)
L = np.array([-.74, .3, .6]); L /= np.linalg.norm(L); d = (nm * L).sum(-1); flat = (P * L).sum(-1)
# shadows: walk towards the sun and see whether anything stands in its way
base = look(el, lon, lat); lit = np.ones_like(x)
for k in range(1, 26):
    t = .0022 * k ** 1.25; Q = P * (1 + base[..., None] * UP) + L * t; q = np.linalg.norm(Q, axis=-1)
    over = 1 + look(el, np.arctan2(Q[..., 0], Q[..., 2]), np.arcsin(np.clip(Q[..., 1] / q, -1, 1))) * UP - q; lit = np.minimum(lit, np.clip(1 - over / .0014, 0, 1))
c = look(col, lon, lat); g = c.mean(-1, keepdims=True); c = np.clip(g + (c - g) * 1.5, 0, 1); c = np.clip((c - .1) * 1.3, .02, 1) ** 1.12
sun = np.clip(d, 0, None) * lit * np.clip(flat * 9 + .5, 0, 1); sun = sun ** .82
out = c * (sun[..., None] * np.array([1.62, 1.56, 1.52]) + np.array([.03, .034, .052]))
out = np.clip(1 - np.exp(-out * 1.5), 0, 1); out[~ins] = 0
im = Image.fromarray((np.clip(out, 0, 1) ** (1 / 1.12) * 255 + .5).astype(np.uint8)).resize((S, S), Image.LANCZOS); im.save(sys.argv[3], quality=86, method=6); print(sys.argv[3], im.size)
