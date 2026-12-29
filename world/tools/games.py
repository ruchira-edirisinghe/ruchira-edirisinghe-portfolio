"""The posters and game boxes in the gaming room, in one sheet: 28 covers (2:3), under them a spine for each, under those the strip along the top of a box.
    py world/tools/games.py <folder with the covers, named as below> public/world/img/games.webp"""
import sys
from colorsys import rgb_to_hsv, hsv_to_rgb
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2]); W, H, COLS, ROWS, SPINE, BAND = 420, 630, 7, 4, 420, 42
# the order is the number each game goes by in world/worlds/games.ts
GAMES = [('gta-vi', 'Grand Theft Auto VI'), ('valorant', 'Valorant'), ('marvel-rivals', 'Marvel Rivals'), ('007-first-light', '007 First Light'), ('ghost-of-yotei', 'Ghost of Yotei'), ('astro-bot', 'Astro Bot'), ('marvel-s-spider-man-2', 'Marvel’s Spider-Man 2'),
         ('god-of-war-ragnar-k', 'God of War Ragnarök'), ('death-stranding-2', 'Death Stranding 2'), ('red-dead-redemption-2', 'Red Dead Redemption 2'), ('elden-ring', 'Elden Ring'), ('cyberpunk-2077', 'Cyberpunk 2077'), ('horizon-forbidden-west', 'Horizon Forbidden West'), ('stellar-blade', 'Stellar Blade'),
         ('the-last-of-us-part-ii-remastered', 'The Last of Us Part II'), ('grand-theft-auto-v', 'Grand Theft Auto V'), ('ghost-of-tsushima-director-s-cut', 'Ghost of Tsushima'), ('black-myth-wukong', 'Black Myth: Wukong'), ('returnal', 'Returnal'), ('helldivers-2', 'Helldivers 2'), ('ratchet-clank-rift-apart', 'Ratchet & Clank'),
         ('resident-evil-4', 'Resident Evil 4'), ('assassin-s-creed-shadows', 'Assassin’s Creed Shadows'), ('uncharted-legacy-of-thieves', 'Uncharted'), ('hogwarts-legacy', 'Hogwarts Legacy'), ('marvel-s-spider-man-miles-morales', 'Spider-Man: Miles Morales'), ('god-of-war', 'God of War'), ('days-gone', 'Days Gone')]
FONT = Path(__file__).resolve().parents[2] / 'public/world/fonts/montserrat.woff2'
def font(px, w=800):
    f = ImageFont.truetype(str(FONT), px)
    try: f.set_variation_by_axes([w])
    except OSError: pass
    return f
def fit(m):
    """To 2:3 without losing the name: a square cover keeps three quarters of its width, and its first and last lines are drawn out to fill what is missing above and below."""
    w, h = m.size
    if abs(w / h - 1) < .05:
        k = int(w * .75); m = m.crop(((w - k) // 2, 0, (w - k) // 2 + k, h)); need = k * H // W; up = (need - h) // 2; o = Image.new('RGB', (k, need)); o.paste(m.crop((0, 2, k, 3)).resize((k, up)), (0, 0)); o.paste(m, (0, up)); o.paste(m.crop((0, h - 3, k, h - 2)).resize((k, need - h - up)), (0, up + h)); m = o
    w, h = m.size; k = max(W / w, H / h); m = m.resize((round(w * k), round(h * k)), Image.LANCZOS); x, y = (m.width - W) // 2, (m.height - H) // 2; return m.crop((x, y, x + W, y + H))
def tone(m):
    """The strongest colour on a cover, dark enough for white letters."""
    best = max(m.resize((60, 90)).quantize(12).convert('RGB').getcolors(9999), key=lambda c: c[0] ** .5 * (.15 + rgb_to_hsv(*[v / 255 for v in c[1]])[1]) * (.2 + max(c[1]) / 255))[1]; h, s, v = rgb_to_hsv(*[q / 255 for q in best]); return tuple(round(q * 255) for q in hsv_to_rgb(h, min(1, s * 1.1), min(.5, max(.2, v * .8))))
s = Image.new('RGB', (W * COLS, H * ROWS + SPINE + BAND), '#0b1a4a'); cw = W * COLS // len(GAMES)
for i, (id, name) in enumerate(GAMES):
    m = fit(Image.open(next(SRC.glob(id + '.*'))).convert('RGB')); s.paste(m, (i % COLS * W, i // COLS * H))
    # drawn lying down at its real shape, one to eight, then stood up and stretched to its cell
    L, D = 1008, 126; p = Image.new('RGB', (L, D), tone(m)); d = ImageDraw.Draw(p); d.rectangle((0, 0, 118, D), fill='#f4f5f8'); d.text((59, D // 2), 'PS5', font=font(46), fill='#0b0c10', anchor='mm'); px = 68
    while d.textlength(name.upper(), font=font(px)) > L - 190: px -= 2
    d.text((150, D // 2), name.upper(), font=font(px), fill='#fff', anchor='lm'); s.paste(p.transpose(Image.ROTATE_270).resize((cw, SPINE), Image.LANCZOS), (i * cw, H * ROWS))
d = ImageDraw.Draw(s); d.rectangle((0, H * ROWS + SPINE, s.width, s.height), fill='#f4f5f8'); d.text((16, H * ROWS + SPINE + BAND // 2), 'PS5', font=font(32), fill='#0b0c10', anchor='lm')
s.save(OUT, quality=82, method=6); print(s.size, OUT.stat().st_size // 1024, 'KB')
