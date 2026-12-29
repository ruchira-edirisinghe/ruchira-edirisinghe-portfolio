"""The strip of seven worlds on the tour button of the start page.

    py world/tools/tour.py <folder with tour-<world>.png, 960 x 640 each>
"""
import sys
from PIL import Image

WORLDS = ['station', 'library', 'sea', 'colombo', 'ice', 'gallery', 'signal']
S = 144
strip = Image.new('RGB', (S * len(WORLDS), S))
for i, w in enumerate(WORLDS):
    pic = Image.open(f'{sys.argv[1]}/tour-{w}.png').convert('RGB').crop((280, 120, 680, 520))
    strip.paste(pic.resize((S, S), Image.LANCZOS), (i * S, 0))
strip.save('public/world/img/tour.webp', quality=84, method=6)
