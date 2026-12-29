"""The planet across from the moon over the court: Saturn as Cassini saw it in July 2008, cut out of the dark round it.
Made from https://science.nasa.gov/photojournal/saturn-four-years-on/ (PIA11141):
  py world/tools/saturn.py <PIA11141.jpg> public/world/img/saturn.webp"""
import sys
import numpy as np
from PIL import Image
m = Image.open(sys.argv[1]).convert('RGB'); a = np.asarray(m, np.float32) / 255; h, w = a.shape[:2]; lum = a.max(-1)
y, x = np.mgrid[0:h, 0:w].astype(np.float32); k = w / 900
# the disc is solid whether it is lit or not; the rings are as solid as they are bright; its small moons are left out
disc = ((x / k - 455) / 162) ** 2 + ((y / k - 221) / 152) ** 2; ring = ((x / k - 449) / 386) ** 2 + ((y / k - 214) / 42) ** 2
soft = np.clip((lum - .035) / .09, 0, 1); inside = np.clip((1.0 - disc) * 40, 0, 1)
al = np.where(ring < 1, soft, 0); al = np.maximum(al, np.where(disc < 1.04, np.maximum(soft, inside * np.clip((x / k - 288) / 30, 0, 1)), 0))
rgb = np.clip(a * 1.22, 0, 1) ** .94
rgb[int(118 * k * 1.4):int(125 * k * 1.4), int(311 * k):int(320 * k)] = rgb[int(118 * k * 1.4):int(125 * k * 1.4), int(321 * k):int(330 * k)]
box = (int(56 * k), int(56 * k), int(842 * k), int(384 * k)); W = 2048; size = (W, round(W * (box[3] - box[1]) / (box[2] - box[0])))
# colour and solidity are made smaller apart, and colours stay multiplied by it, so that no line comes up round the edge
part = lambda v, mode: np.asarray(Image.fromarray((np.clip(v, 0, 1) * 255 + .5).astype(np.uint8), mode).crop(box).resize(size, Image.LANCZOS))
A = part(al, 'L'); C = np.minimum(part(rgb * al[..., None], 'RGB'), A[..., None]); im = Image.fromarray(np.dstack([C, A]), 'RGBA'); im.save(sys.argv[2], quality=90, method=6, exact=True); print(im.size)
