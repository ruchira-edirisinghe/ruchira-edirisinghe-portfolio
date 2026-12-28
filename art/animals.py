"""
The animals in the 3D world, shaped to go with the people from people.py: big heads, short legs, round bodies.

    blender -b --factory-startup -P art/animals.py -- - <output folder> [names,csv | all] [--look]

Each one is a handful of eggs and tapered rods melted together, with its colours in the vertices and a small skeleton
of its own. --look renders a picture instead of exporting. They face -Y; left is +X; a head ends at about 1.
"""
import math
import os
import sys

import bpy
import numpy as np
import openvdb as vdb
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from people import OUT, WHAT, Piece, rgb, tidy  # noqa: E402

LOOK = "--look" in sys.argv
A = lambda *p: np.array(p, float)  # noqa: E731


def lin(c):
    return np.array(rgb(c)) if isinstance(c, str) else np.array(c)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(p, s, seed=0):
    """Smooth blotches, about one every 1/s."""
    q = p * s + seed * 7.31
    return (np.sin(q[:, 0] * 2.1 + 1.3 * np.sin(q[:, 1] * 1.7 + seed)) + np.sin(q[:, 1] * 2.3 + 1.1 * np.sin(q[:, 2] * 1.9 + 2)) + np.sin(q[:, 2] * 2.2 + 1.2 * np.sin(q[:, 0] * 1.6 + 4))) / 3


class Clay:
    """Shapes melted into one skin. Each brings the bone it hangs on."""

    def __init__(self, soft=.07):
        self.s, self.k = [], soft

    def egg(self, at, r, bone, pitch=0.0, yaw=0.0, roll=0.0):
        self.s.append(("e", A(*at), A(*((r,) * 3 if isinstance(r, (int, float)) else r)), (pitch, yaw, roll), bone))
        return self

    def rod(self, a, b, ra, rb, bone):
        self.s.append(("c", A(*a), A(*b), (ra, rb), bone))
        return self

    def each(self, p):
        out = []
        for s in self.s:
            if s[0] == "e":
                from mathutils import Euler
                R = np.array(Euler((s[3][0], s[3][2], s[3][1])).to_matrix())
                q = (p - s[1]) @ R
                a, b = np.linalg.norm(q / s[2], axis=1), np.linalg.norm(q / s[2] ** 2, axis=1)
                out.append(a * (a - 1) / np.maximum(b, 1e-6))
            else:
                a, b, (ra, rb) = s[1], s[2], s[3]
                d = b - a
                h = np.clip(((p - a) @ d) / (d @ d), 0, 1)
                out.append(np.linalg.norm(p - a - h[:, None] * d, axis=1) - (ra + (rb - ra) * h))
        return np.array(out)

    def at(self, p):
        d = self.each(p)
        m = d.min(0)
        return m - self.k * np.log(np.exp(-(d - m) / self.k).sum(0)) * .55

    def on(self, origin, way):
        """Where a line from inside comes out, and which way the skin faces there."""
        o, d = A(*origin), A(*way) / np.linalg.norm(way)
        ts = np.linspace(0, 1, 900)[:, None]
        v = self.at(o + ts * d)
        i = int(np.argmax(v > 0))
        p = o + ts[i] * d
        e = np.eye(3) * .004
        n = np.array([self.at((p + e[j])[None])[0] - self.at((p - e[j])[None])[0] for j in range(3)])
        return p, n / np.linalg.norm(n)

    def mesh(self, h, colour, blend=.03):
        """Vertices, faces, a colour and the weights for every vertex."""
        lo = np.min([np.minimum(s[1], s[2]) - max(s[3]) if s[0] == "c" else s[1] - s[2].max() for s in self.s], 0) - .12
        hi = np.max([np.maximum(s[1], s[2]) + max(s[3]) if s[0] == "c" else s[1] + s[2].max() for s in self.s], 0) + .12
        n = np.ceil((hi - lo) / h).astype(int)
        g = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * h for i in range(3)], indexing="ij"), -1)
        f = self.at(g.reshape(-1, 3)).reshape(n).astype(np.float32)
        grid = vdb.FloatGrid(background=1.0)
        grid.copyFromArray(f)
        pts, _, quads = grid.convertToPolygons(isovalue=0.0, adaptivity=0.0)
        P = np.array(pts, float) * h + lo
        for _ in range(2):  # settle every vertex on the true skin
            e = np.eye(3) * .003
            G = np.stack([self.at(P + e[j]) - self.at(P - e[j]) for j in range(3)], 1) / .006
            P -= (self.at(P) / np.maximum((G * G).sum(1), .2))[:, None] * G
        d = self.each(P)
        bones = sorted({s[-1] for s in self.s})
        near = np.stack([np.min([d[i] for i, s in enumerate(self.s) if s[-1] == b], 0) for b in bones])
        w = np.exp(-(near - near.min(0)) / blend)
        w /= w.sum(0)
        N = G / np.maximum(np.linalg.norm(G, axis=1), 1e-6)[:, None]
        c = np.clip(colour(P, N), 0, 1)
        c = c * (.8 + .2 * step(-.9, .5, N[:, 2]))[:, None]
        return P, [tuple(q) for q in quads], c, bones, w


class Beast:
    def __init__(self, bones):
        self.p, self.bones = Piece(), bones

    def skin(self, clay, colour, h=.03, blend=.03, mat="soft"):
        P, F, C, B, W = clay.mesh(h, colour, blend)
        o, p = len(self.p.v), self.p
        q0, q1, q2 = P[F[0][0]], P[F[0][1]], P[F[0][2]]
        e = .01
        n = np.cross(q1 - q0, q2 - q0)
        out = clay.at((q0 + n / np.linalg.norm(n) * e)[None])[0] > clay.at((q0 - n / np.linalg.norm(n) * e)[None])[0]
        p.v += [tuple(x) for x in P]
        for f in F:
            f = f if out else tuple(reversed(f))
            p.f.append(tuple(o + i for i in f))
            p.c.append([tuple(C[i]) for i in f])
            p.m.append(mat)
        for i in range(len(P)):
            t = sorted(((W[j][i], b) for j, b in enumerate(B)), reverse=True)[:4]
            s = sum(x for x, _ in t)
            p.w.append({b: float(x / s) for x, b in t})

    def stick(self, clay, origin, way, r, c, bone, mat="shine", sink=.35, **k):
        """Lays a flattened egg on the skin."""
        at, n = clay.on(origin, way)
        yaw, pitch = math.atan2(n[0], -n[1]), math.asin(max(-1, min(1, n[2])))
        self.p.ball(tuple(at - n * r[1] * sink), r, c, bone, seg=18, rings=12, rot=(-pitch, 0, yaw), mat=mat, dark=1, **k)
        return at, n

    def eyes(self, clay, c, side=.42, up=.12, size=.05, bone="eyes", white=None):
        for s in (-1, 1):
            way = (side * s, -1, up)
            if white:
                self.stick(clay, c, way, (size * 1.5, size * .5, size * 1.6), white, "head", mat="soft", sink=.6)
            at, n = self.stick(clay, c, way, (size * .8, size * .5, size), "15120f", bone, sink=.2)
            self.p.ball(tuple(at + n * size * .42 + np.array([size * .22, 0, size * .4])), size * .2, "ffffff", bone, seg=8, rings=6, mat="glow", dark=1)

    def smile(self, clay, at, w=.05, c="4a2a24", drop=.05, r=.008):
        for s in (-1, 1):
            pts = []
            for i in range(7):
                u = i / 6
                p, n = clay.on(at, (s * u * w * 10 * .1, -.1, -drop - math.sin(u * math.pi) * .02 + u * .012))
                pts.append(tuple(p + n * .002))
            self.p.rod(pts, r, c, "head", seg=8)

    def finish(self, name):
        o = self.p.build(name)
        tidy(o)
        arm = bpy.data.armatures.new(name + "-rig")
        rig = bpy.data.objects.new("rig", arm)
        bpy.context.scene.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode="EDIT")
        for b, (at, up) in self.bones.items():
            e = arm.edit_bones.new(b)
            e.head, e.tail = at, (at[0], at[1], at[2] + .12)  # all upright, so that turning one is always the same sum
            if up:
                e.parent = arm.edit_bones[up]
        bpy.ops.object.mode_set(mode="OBJECT")
        o.parent = rig
        o.modifiers.new("rig", "ARMATURE").object = rig
        return rig, o


def frame(hip, sh, neck, head, tail, ears, eyes, lx=.13, leg=.3):
    """A skeleton for something on four legs."""
    b = {"root": ((0, 0, 0), None), "body": ((0, (hip + sh) / 2, leg + .1), "root"), "neck": (neck, "body"), "head": (head, "neck"), "eyes": (eyes, "head"), "tail": (tail[0], "body"), "tail2": (tail[1], "tail")}
    for s, n in ((1, "l"), (-1, "r")):
        b["ear" + n] = ((ears[0] * s, ears[1], ears[2]), "head")
        b["leg" + "f" + n] = ((lx * s, sh, leg), "root")
        b["leg" + "b" + n] = ((lx * s, hip, leg), "root")
    return b


# ------------------------------------------------------------------ who

def dog(coat, belly, mask, ear, up=False, bushy=False, saddle=None, tongue=False, collar="d8402f", snout=None):
    b = Beast(frame(.24, -.17, (0, -.2, .5), (0, -.3, .62), ((0, .38, .5), (0, .52, .66)), (.19, -.33, .92), (0, -.54, .8)))
    c = Clay(.07)
    c.rod((0, .22, .38), (0, -.14, .42), .2, .22, "body").rod((0, -.2, .48), (0, -.3, .66), .17, .19, "neck")
    H = (0, -.36, .77)
    c.egg(H, (.29, .255, .25), "head").egg((0, -.42, .68), (.24, .2, .15), "head").egg((0, -.6, .685), (.125, .125, .09), "head")
    for s, n in ((1, "l"), (-1, "r")):
        for y, k in ((-.18, "f"), (.24, "b")):
            c.rod((.125 * s, y, .3), (.13 * s, y, .09), .092, .076, "leg" + k + n).egg((.13 * s, y - .035, .052), (.085, .11, .056), "leg" + k + n)
    if bushy:
        c.rod((0, .4, .5), (0, .55, .66), .075, .11, "tail").rod((0, .55, .66), (0, .5, .84), .11, .05, "tail2")
    else:
        c.rod((0, .38, .48), (0, .52, .62), .058, .052, "tail").rod((0, .52, .62), (0, .57, .8), .052, .036, "tail2")
    K, B, M, S = lin(coat), lin(belly), lin(mask), lin(saddle or coat)

    def col(p, n):
        o = np.tile(K, (len(p), 1))
        mix = lambda o, c, w: o + (c - o) * w[:, None]  # noqa: E731
        trunk = step(-.14, .0, p[:, 1]) * step(.38, .47, p[:, 2]) * (1 - step(.36, .44, p[:, 1]))
        o = mix(o, S, trunk)
        low = 1 - step(.27, .33, p[:, 2] + .015 * noise(p, 11, 2))
        chest = (1 - step(-.3, -.22, p[:, 1])) * (1 - step(.5, .58, p[:, 2])) * (1 - step(.1, .16, np.abs(p[:, 0])))
        o = mix(o, B, np.maximum(low * (np.abs(p[:, 0]) < .085) + (1 - step(.14, .19, p[:, 2])), chest))
        blaze = (1 - step(.045 + .02 * (p[:, 2] - .7), .075, np.abs(p[:, 0]))) * (1 - step(-.5, -.42, p[:, 1])) * step(.6, .7, p[:, 2])
        muz = 1 - step(.15, .175, np.linalg.norm((p - A(0, -.6, .67)) * A(1, 1, 1.1), axis=1))
        face = blaze if not up else step(.0, .05, .17 - np.linalg.norm((np.abs(p) - A(.11, .5, .72)) * A(1, .7, 1), axis=1)) * (p[:, 1] < -.4)
        o = mix(o, M, np.maximum(muz, face * (p[:, 1] < -.35)))
        if bushy:
            o = mix(o, B, step(.72, .8, p[:, 2]) * (p[:, 1] > .42))
        else:
            o = mix(o, B, step(.72, .76, p[:, 2]) * (p[:, 1] > .42))
        return o
    b.skin(c, col, .027)
    for s, n in ((1, "l"), (-1, "r")):
        e = Clay(.03)
        if up:
            e.rod((.17 * s, -.32, .94), (.215 * s, -.33, 1.13), .085, .022, "ear" + n)
            e.egg((.165 * s, -.31, .92), (.09, .05, .08), "ear" + n)
        else:
            e.egg((.29 * s, -.33, .77), (.052, .1, .17), "ear" + n, roll=-.2 * s).rod((.21 * s, -.33, .95), (.27 * s, -.33, .88), .045, .055, "ear" + n)
        E1 = lin(ear)
        pink = lin("e8a59a")
        b.skin(e, lambda p, m: np.where(up * ((m[:, 1] < -.55) & (np.abs(np.abs(p[:, 0]) - .19) < .045) & (p[:, 2] < 1.07))[:, None], pink, E1), .022)
    b.eyes(c, H, .42, .1, .05)
    b.stick(c, (0, -.6, .7), (0, -1, .35), (.052, .036, .038), "1a1514", "head", sink=.1)
    b.smile(c, (0, -.58, .68), .055, drop=.035)
    if tongue:
        b.p.ball((0, -.69, .6), (.036, .022, .055), "f07f8c", "head", seg=14, rings=10, rot=(-.35, 0, 0), dark=.9)
    if collar:
        b.p.torus((0, -.225, .545), .232, .027, collar, "neck", seg=40, sub=12, rot=(.42, 0, 0))
        b.p.ball((0, -.462, .43), (.038, .026, .042), "f2c14a", "neck", seg=16, rings=12, mat="shine", dark=1)
    return b


def cat(coat="e8944a", dark="b9622a", belly="fbeedd"):
    b = Beast(frame(.2, -.14, (0, -.16, .42), (0, -.24, .54), ((0, .3, .42), (0, .5, .5)), (.15, -.28, .85), (0, -.46, .7), .1, .24))
    c = Clay(.06)
    c.rod((0, .18, .31), (0, -.12, .33), .165, .165, "body").rod((0, -.16, .38), (0, -.24, .56), .13, .15, "neck")
    H = (0, -.29, .69)
    c.egg(H, (.29, .24, .225), "head").egg((.065, -.485, .625), (.075, .06, .055), "head").egg((-.065, -.485, .625), (.075, .06, .055), "head")
    for s, n in ((1, "l"), (-1, "r")):
        for y, k in ((-.15, "f"), (.2, "b")):
            c.rod((.1 * s, y, .25), (.1 * s, y, .07), .072, .06, "leg" + k + n).egg((.1 * s, y - .03, .042), (.066, .088, .045), "leg" + k + n)
    c.rod((0, .3, .38), (0, .5, .46), .05, .048, "tail").rod((0, .5, .46), (0, .58, .68), .048, .046, "tail2").rod((0, .58, .68), (0, .5, .8), .046, .04, "tail2")
    K, D, B = lin(coat), lin(dark), lin(belly)

    def col(p, n):
        o = np.tile(K, (len(p), 1))
        st = step(.35, .6, np.sin(p[:, 1] * 34 + np.sin(p[:, 0] * 9) * .8)) * step(.32, .4, p[:, 2]) * (p[:, 1] > -.1) * (p[:, 1] < .33)
        top = step(.2, .5, np.sin(p[:, 0] * 46 + math.pi / 2)) * step(.79, .84, p[:, 2]) * (np.abs(p[:, 0]) < .15) * (p[:, 1] < -.2)
        cheek = step(.2, .6, np.sin(p[:, 2] * 62)) * step(.23, .26, np.abs(p[:, 0])) * (p[:, 2] < .72) * (p[:, 1] < -.18)
        tl = step(.2, .5, np.sin((p[:, 2] + p[:, 1]) * 30)) * (p[:, 1] > .36)
        w = np.clip(st + top + cheek + tl, 0, 1)[:, None]
        o = o + (D - o) * w
        muz = 1 - step(.105, .13, np.linalg.norm((p - A(0, -.5, .6)) * A(.72, 1, 1), axis=1))
        low = np.maximum(muz, np.maximum(1 - step(.085, .11, p[:, 2]), (1 - step(.24, .3, p[:, 2])) * (np.abs(p[:, 0]) < .06)))
        chest = (1 - step(-.25, -.2, p[:, 1])) * (p[:, 2] < .47) * (1 - step(.08, .12, np.abs(p[:, 0])))
        return o + (B - o) * np.maximum(low, chest)[:, None]
    b.skin(c, col, .025)
    for s, n in ((1, "l"), (-1, "r")):
        e = Clay(.03).rod((.16 * s, -.27, .86), (.2 * s, -.28, .99), .078, .018, "ear" + n)
        b.skin(e, lambda p, m: np.where(((m[:, 1] < -.5) & (p[:, 2] < .965) & (np.abs(np.abs(p[:, 0]) - .177) < .045))[:, None], lin("f2a7a0"), K), .02)
        for i in range(3):
            b.p.rod([(s * .1, -.52, .62 - i * .012), (s * .22, -.54, .635 - i * .025), (s * .33, -.5, .635 - i * .045)], [.0045, .004, .002], "fffaf0", "head", seg=6)
    b.eyes(c, H, .46, .1, .052)
    b.stick(c, (0, -.44, .655), (0, -1, .1), (.026, .018, .019), "e0767c", "head", sink=.1)
    b.smile(c, (0, -.47, .63), .045, drop=.03, r=.006)
    b.p.torus((0, -.19, .465), .172, .022, "3f8fd0", "neck", seg=32, sub=10, rot=(.42, 0, 0))
    b.p.ball((0, -.372, .385), .032, "f2c14a", "neck", seg=16, rings=12, mat="shine", dark=1)
    return b


def cow(coat="f4ead9", patch="8a5233", pink="f0a9a2"):
    b = Beast(frame(.36, -.24, (0, -.36, .7), (0, -.5, .82), ((0, .6, .74), (0, .68, .5)), (.24, -.56, 1.02), (0, -.82, 1.02), .19, .42))
    c = Clay(.09)
    c.rod((0, .3, .6), (0, -.2, .62), .3, .31, "body").egg((0, .05, .52), (.3, .34, .24), "body").rod((0, -.32, .68), (0, -.48, .84), .22, .22, "neck")
    H = (0, -.58, .97)
    c.egg(H, (.27, .25, .26), "head").egg((0, -.78, .85), (.2, .15, .135), "head")
    for s, n in ((1, "l"), (-1, "r")):
        for y, k in ((-.24, "f"), (.36, "b")):
            c.rod((.18 * s, y, .42), (.185 * s, y, .1), .12, .098, "leg" + k + n)
    c.rod((0, .58, .74), (0, .68, .62), .04, .03, "tail").rod((0, .68, .62), (0, .7, .44), .03, .028, "tail2").egg((0, .7, .38), (.055, .055, .09), "tail2")
    K, D, P = lin(coat), lin(patch), lin(pink)

    def col(p, n):
        o = np.tile(K, (len(p), 1))
        w = step(.08, .24, noise(p, 2.7, 1.4)) * (p[:, 2] > .22) * (p[:, 1] > -.42)
        w = np.maximum(w, step(0, .075, p[:, 0]) * (p[:, 1] < -.38) * step(.84, .9, p[:, 2] + .3 * p[:, 0]))
        w = np.maximum(w, (p[:, 1] > .62) * (p[:, 2] < .45))
        o = o + (D - o) * w[:, None]
        m = 1 - step(.175, .2, np.linalg.norm((p - A(0, -.8, .84)) * A(.85, 1, 1.15), axis=1))
        o = o + (P - o) * m[:, None]
        hoof = 1 - step(.095, .11, p[:, 2])
        return o + (lin("4a3a34") - o) * hoof[:, None]
    b.skin(c, col, .032, .04)
    b.p.ball((0, .24, .33), (.12, .12, .09), pink, "body", seg=20, rings=14, dark=.9)
    for s, n in ((1, "l"), (-1, "r")):
        e = Clay(.03).egg((.34 * s, -.55, 1.03), (.13, .045, .07), "ear" + n, roll=.25 * s)
        b.skin(e, lambda p, m: np.where(((m[:, 1] < -.5) & (np.abs(np.abs(p[:, 0]) - .34) < .085) & (np.abs(p[:, 2] - 1.03) < .04))[:, None], P, D if s > 0 else K), .024)
        b.p.rod([(.13 * s, -.54, 1.19), (.19 * s, -.545, 1.25), (.215 * s, -.55, 1.32), (.2 * s, -.555, 1.38)], [.048, .042, .03, .012], "e8d6b0", "head", seg=16)
        b.stick(c, (0, -.8, .87), (.42 * s, -1, .28), (.024, .014, .03), "9a5552", "head", mat="soft", sink=.3)
    b.eyes(c, H, .5, .16, .056)
    b.smile(c, (0, -.8, .85), .09, drop=.055, c="9a5552", r=.009)
    b.p.torus((0, -.43, .74), .235, .024, "b8402f", "neck", seg=40, sub=12, rot=(.75, 0, 0))
    b.p.rings([(.44, 0, -.6, .07, .07), (.5, 0, -.6, .06, .06), (.55, 0, -.6, .045, .045), (.575, 0, -.6, .02, .02)], "f2c14a", "neck", seg=24, mat="shine")
    return b


def goat(coat="f3eee4", shade_="cdbfa8"):
    b = Beast(frame(.24, -.18, (0, -.22, .56), (0, -.34, .7), ((0, .4, .6), (0, .47, .68)), (.2, -.38, .9), (0, -.6, .88), .13, .36))
    c = Clay(.07)
    c.rod((0, .2, .48), (0, -.14, .5), .2, .2, "body").rod((0, -.22, .56), (0, -.32, .74), .15, .16, "neck")
    H = (0, -.39, .85)
    c.egg(H, (.235, .225, .225), "head").egg((0, -.59, .765), (.135, .13, .1), "head")
    for s, n in ((1, "l"), (-1, "r")):
        for y, k in ((-.18, "f"), (.24, "b")):
            c.rod((.12 * s, y, .38), (.125 * s, y, .07), .082, .062, "leg" + k + n)
    c.rod((0, .38, .58), (0, .48, .7), .055, .035, "tail")
    c.egg((0, -.3, .52), (.12, .1, .13), "neck")
    K, D = lin(coat), lin(shade_)

    def col(p, n):
        o = np.tile(K, (len(p), 1))
        w = np.maximum(step(.6, .68, p[:, 2] + .03 * noise(p, 8)) * (np.abs(p[:, 0]) < .1) * (p[:, 1] > -.15), 1 - step(.2, .26, p[:, 2] + .02 * noise(p, 10)))
        o = o + (D - o) * w[:, None]
        m = 1 - step(.12, .15, np.linalg.norm((p - A(0, -.63, .75)) * A(.9, 1, 1.1), axis=1))
        o = o + (lin("f0cfc0") - o) * m[:, None]
        return o + (lin("4a4038") - o) * (1 - step(.075, .088, p[:, 2]))[:, None]
    b.skin(c, col, .027)
    for s, n in ((1, "l"), (-1, "r")):
        e = Clay(.03).egg((.3 * s, -.37, .86), (.12, .04, .06), "ear" + n, roll=.45 * s)
        b.skin(e, lambda p, m: np.where(((m[:, 1] < -.5) & (np.abs(np.abs(p[:, 0]) - .3) < .075))[:, None], lin("eeb6a8"), K), .022)
        b.p.rod([(.085 * s, -.39, 1.04), (.11 * s, -.36, 1.13), (.14 * s, -.28, 1.2), (.17 * s, -.18, 1.21), (.185 * s, -.11, 1.17)], [.046, .043, .036, .026, .01], "a98a62", "head", seg=18)
        b.stick(c, (0, -.6, .79), (.3 * s, -1, .3), (.016, .01, .02), "a5665c", "head", mat="soft", sink=.3)
    t = Clay(.03).rod((0, -.6, .67), (0, -.62, .54), .05, .012, "head")
    b.skin(t, lambda p, n: np.tile(lin("fffaf0"), (len(p), 1)), .02)
    b.eyes(c, H, .5, .12, .048)
    b.smile(c, (0, -.6, .76), .06, drop=.035, c="a5665c")
    b.p.torus((0, -.265, .635), .196, .023, "2f8f7a", "neck", seg=36, sub=10, rot=(.5, 0, 0))
    b.p.ball((0, -.468, .52), .038, "f2c14a", "neck", seg=16, rings=12, mat="shine", dark=1)
    return b


def deer(coat="c98250", belly="fbeedb"):
    b = Beast(frame(.24, -.18, (0, -.22, .66), (0, -.32, .86), ((0, .37, .66), (0, .43, .72)), (.18, -.36, 1.08), (0, -.56, 1.04), .115, .46))
    c = Clay(.065)
    c.rod((0, .2, .56), (0, -.14, .58), .185, .185, "body").rod((0, -.2, .64), (0, -.31, .88), .13, .135, "neck")
    H = (0, -.37, 1.0)
    c.egg(H, (.235, .215, .215), "head").egg((0, -.555, .925), (.115, .12, .085), "head")
    for s, n in ((1, "l"), (-1, "r")):
        for y, k in ((-.18, "f"), (.24, "b")):
            c.rod((.11 * s, y, .46), (.115 * s, y, .06), .078, .05, "leg" + k + n)
    c.egg((0, .39, .68), (.06, .06, .085), "tail", pitch=-.5)
    K, B = lin(coat), lin(belly)
    r = np.random.default_rng(6)
    dots = []
    for _ in range(400):
        a, y = r.uniform(-1.25, 1.25), r.uniform(-.16, .36)
        q = A(math.sin(a) * .2, y, .57 + math.cos(a) * .2)
        if all(np.linalg.norm(q - d) > .075 for d in dots):
            dots.append(q)

    def col(p, n):
        o = np.tile(K, (len(p), 1))
        d = np.min([np.linalg.norm(p - q, axis=1) for q in dots], 0)
        o = o + (B - o) * ((1 - step(.022, .034, d)) * (p[:, 2] > .55))[:, None]
        low = np.maximum((1 - step(.4, .46, p[:, 2])) * (np.abs(p[:, 0]) < .075) * (p[:, 2] > .3), (p[:, 1] > .38) * (n[:, 2] < .45))
        muz = (1 - step(.11, .14, np.linalg.norm((p - A(0, -.57, .885)) * A(.85, 1, 1.2), axis=1)))
        chest = (1 - step(-.33, -.27, p[:, 1])) * (p[:, 2] < .84) * (p[:, 2] > .5) * (1 - step(.06, .1, np.abs(p[:, 0])))
        o = o + (B - o) * np.maximum(np.maximum(low, muz), chest)[:, None]
        return o + (lin("4a3228") - o) * (1 - step(.075, .09, p[:, 2]))[:, None]
    b.skin(c, col, .024)
    for s, n in ((1, "l"), (-1, "r")):
        e = Clay(.03).egg((.275 * s, -.35, 1.12), (.13, .04, .065), "ear" + n, roll=-.45 * s)
        b.skin(e, lambda p, m: np.where(((m[:, 1] < -.5) & (np.abs(np.abs(p[:, 0]) - .275) < .085))[:, None], lin("f3c5b0"), K), .022)
        b.p.rod([(.085 * s, -.35, 1.18), (.12 * s, -.33, 1.28), (.2 * s, -.31, 1.36), (.22 * s, -.32, 1.48)], [.03, .027, .024, .013], "8a6242", "head", seg=14)
        b.p.rod([(.125 * s, -.33, 1.285), (.105 * s, -.36, 1.36), (.11 * s, -.38, 1.42)], [.022, .019, .011], "8a6242", "head", seg=12)
        b.p.rod([(.2 * s, -.31, 1.36), (.28 * s, -.31, 1.42)], [.021, .011], "8a6242", "head", seg=12)
        for pt in ((.22 * s, -.32, 1.48), (.11 * s, -.38, 1.42), (.28 * s, -.31, 1.42)):
            b.p.ball(pt, .014, "c9a67c", "head", seg=10, rings=8)
    b.eyes(c, H, .48, .1, .054)
    b.stick(c, (0, -.56, .935), (0, -1, .3), (.045, .032, .033), "1f1614", "head", sink=.1)
    b.smile(c, (0, -.56, .92), .05, drop=.03)
    return b


def goose(coat="fbf8f1", bill="f29a38"):
    b = Beast({"root": ((0, 0, 0), None), "body": ((0, .02, .3), "root"), "neck": ((0, -.17, .46), "body"), "head": ((0, -.24, .74), "neck"), "eyes": ((0, -.36, .84), "head"), "tail": ((0, .3, .42), "body"), "wingl": ((.2, -.1, .5), "body"), "wingr": ((-.2, -.1, .5), "body"), "legfl": ((.1, .02, .2), "root"), "legfr": ((-.1, .02, .2), "root")})
    c = Clay(.07)
    c.egg((0, .04, .36), (.23, .31, .22), "body").rod((0, -.17, .44), (0, -.23, .7), .125, .1, "neck").egg((0, .32, .45), (.1, .12, .06), "tail", pitch=.5)
    H = (0, -.27, .81)
    c.egg(H, (.18, .175, .165), "head")
    K = lin(coat)
    b.skin(c, lambda p, n: K + (lin("e6ddd0") - K) * (1 - step(.2, .3, p[:, 2]))[:, None], .026)
    for s, n in ((1, "l"), (-1, "r")):
        e = Clay(.03).egg((.225 * s, .06, .4), (.05, .22, .125), "wing" + n, pitch=.22, yaw=.08 * s).egg((.21 * s, .24, .42), (.035, .12, .06), "wing" + n, pitch=.4)
        b.skin(e, lambda p, m: K + (lin("d9d3c8") - K) * step(.12, .22, p[:, 1])[:, None], .022)
        b.p.rod([(.1 * s, .02, .2), (.1 * s, .02, .04)], [.034, .028], "e8862c", "legf" + n, seg=14)
        b.p.ball((.1 * s, -.05, .022), (.075, .11, .024), "f29a38", "legf" + n, seg=20, rings=10)
    beak = Clay(.03).egg((0, -.45, .785), (.085, .11, .038), "head").egg((0, -.42, .815), (.055, .06, .04), "head")
    b.skin(beak, lambda p, n: np.tile(lin(bill), (len(p), 1)), .018)
    b.eyes(c, H, .62, .16, .036)
    b.p.torus((0, -.205, .57), .118, .026, "d8402f", "neck", seg=32, sub=10, rot=(.22, 0, 0))
    b.p.ball((.05, -.33, .55), (.04, .03, .035), "d8402f", "neck", seg=14, rings=10)
    for s in (-1, 1):
        b.p.ball((.05 + s * .055, -.34, .53), (.05, .02, .03), "e2503c", "neck", seg=14, rings=10, rot=(0, .5 * s, 0))
    return b


ALL = {
    "dog": lambda: dog("d99a5b", "f8e6c8", "f8e6c8", "a8672f", collar="2f8f7a", tongue=True),
    "beagle": lambda: dog("c9793c", "fffaf0", "fffaf0", "9a5226", saddle="3a2a26", tongue=True),
    "husky": lambda: dog("7d8898", "fbfaf6", "fbfaf6", "5d6878", up=True, bushy=True, collar="e8632a"),
    "cat": cat, "cow": cow, "goat": goat, "deer": deer, "goose": goose,
}


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    names = list(ALL) if WHAT == "all" else [n for n in WHAT.split(",") if n in ALL]
    rigs = []
    for n in names:
        rig, o = ALL[n]().finish(n)
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        print("MADE", n, len(o.data.vertices), "vertices", tris, "triangles", flush=True)
        rigs.append(rig)
        if not LOOK:
            bpy.ops.object.select_all(action="DESELECT")
            rig.select_set(True)
            o.select_set(True)
            bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, n + ".glb"), export_format="GLB", use_selection=True, export_animations=False, export_yup=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_tangents=False)
            for q in (o, rig):
                bpy.data.objects.remove(q, do_unlink=True)
    if LOOK:
        s = bpy.context.scene
        s.render.engine = "BLENDER_EEVEE"
        s.view_settings.view_transform = "Standard"
        w = bpy.data.worlds.new("w")
        s.world = w
        w.use_nodes = True
        w.node_tree.nodes["Background"].inputs[0].default_value = (.5, .56, .66, 1)
        w.node_tree.nodes["Background"].inputs[1].default_value = .75
        sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN"))
        sun.data.energy = 2.6
        sun.rotation_euler = (.8, .2, -.5)
        s.collection.objects.link(sun)
        cols, W, R = 4, 1.7, 1.75
        for i, rig in enumerate(rigs):
            rig.location = ((i % cols) * W, 0, -(i // cols) * R)
            rig.rotation_euler = (0, 0, .75)
        rows = (len(rigs) - 1) // cols + 1
        c = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
        s.collection.objects.link(c)
        s.camera = c
        c.data.type = "ORTHO"
        width = min(len(rigs), cols) * W
        s.render.resolution_x, s.render.resolution_y = int(width * 230), int(rows * R * 230)
        c.data.ortho_scale = max(width, rows * R)
        c.location = (width / 2 - W / 2, -30, .62 - (rows - 1) * R / 2 + 6)
        c.rotation_euler = (math.pi / 2 - .19, 0, 0)
        s.render.filepath = os.path.join(OUT, "look.png")
        bpy.ops.render.render(write_still=True)
