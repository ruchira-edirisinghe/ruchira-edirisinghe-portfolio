"""Turns the words shown as 3D letters into outlines, so no font file ships.
Usage: py world/tools/letters.py <EpicPro.ttf>   ->  public/world/letters.json"""
import json, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

WORDS = ["UI/UX ENGINEER & GAME DEVELOPER", "COLOMBO", "GAMES", "ABOUT ME", "EXPERIENCE", "APPS & WEB", "GRAPHIC DESIGN", "CONTACT", "SAY HELLO", "OBSERVATORY", "MOON COURT", "VIBE CODING ENTHUSIAST", "ZENITRON GAMING", "TECH STACK"]
font = TTFont(sys.argv[1])
cmap, gs = font.getBestCmap(), font.getGlyphSet()
out = {}
for w in WORDS:
    x, pen = 0, SVGPathPen(gs, ntos=lambda v: str(round(v)))
    for ch in w:
        g = gs[cmap[ord(ch)]]
        g.draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))
        x += g.width + 30
    out[w] = {"d": pen.getCommands(), "w": round(x)}
from fontTools.pens.boundsPen import BoundsPen
bp = BoundsPen(gs); gs[cmap[ord("E")]].draw(bp)
out["_"] = {"cap": round(bp.bounds[3])}
json.dump(out, open("public/world/letters.json", "w"), separators=(",", ":"))
print(len(json.dumps(out)) // 1024, "KB", out["_"])
