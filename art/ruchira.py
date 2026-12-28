"""
The visitor's own head: Ruchira, under the helmet.

    node art/plain.mjs public/world/m/p/spaceman.glb <folder>/old.glb
    blender -b --factory-startup -P art/ruchira.py -- <folder>/old.glb <folder>/out [--look]
    node art/pack.mjs <folder>/out spaceman

Takes the astronaut as he is, removes the head and puts this one in its place: the same skeleton, suit and helmet.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from animals import A, Clay, lin, step  # noqa: E402
from people import Piece, material, tidy  # noqa: E402

ARGV = sys.argv[sys.argv.index("--") + 1:]
OLD, OUT, LOOK = ARGV[0], ARGV[1], "--look" in ARGV
SKIN, HAIR, BEARD = "d9a87c", "1d1512", "1f1613"

# ------------------------------------------------------------------ the face

face = Clay(.055)
face.egg((0, .03, 1.79), (.42, .44, .44), "head").egg((0, -.05, 1.6), (.365, .385, .33), "head")
face.egg((0, -.2, 1.4), (.225, .21, .15), "head").egg((0, -.315, 1.345), (.12, .1, .078), "head")
for s in (-1, 1):
    face.egg((.185 * s, -.285, 1.55), (.145, .13, .115), "head").egg((.17 * s, -.35, 1.775), (.15, .09, .05), "head")
    face.egg((.42 * s, .03, 1.615), (.06, .095, .13), "head", yaw=-.4 * s)
face.rod((0, 0, 1.15), (0, 0, 1.4), .17, .19, "head")

nose = Clay(.03)
nose.rod((0, -.4, 1.75), (0, -.485, 1.6), .036, .048, "head").egg((0, -.5, 1.575), (.058, .052, .046), "head")
for s in (-1, 1):
    nose.egg((.05 * s, -.462, 1.563), (.038, .044, .033), "head")
both = Clay(.035)
both.s = face.s + nose.s


def lay(x, z, out=0.0, on=face):
    """The point of the face right in front of x, z."""
    a, b = -.75, .1
    for _ in range(3):  # look along the line, then closer
        ys = np.linspace(a, b, 40)
        i = int(np.argmax(on.at(np.stack([np.full(40, x), ys, np.full(40, z)], 1)) < 0))
        a, b = ys[max(i - 1, 0)], ys[i]
    p, e = A(x, b, z), np.eye(3) * .006
    v = on.at(np.concatenate([p + e, p - e]))
    n = v[:3] - v[3:]
    return p + n / np.linalg.norm(n) * out


turn = lambda p: np.arctan2(np.abs(p[:, 0]), -(p[:, 1] - .0))  # noqa: E731  0 at the nose, a quarter at the ear
jaw = lambda p: np.interp(turn(p), [0, .4, .7, .9, 1.1, 1.25, 1.38, 1.5, 1.7], [1.374, 1.374, 1.377, 1.387, 1.41, 1.45, 1.515, 1.61, 1.8])  # noqa: E731


def skin(p, n):
    o = np.tile(lin(SKIN), (len(p), 1))
    mix = lambda o, c, w: o + (lin(c) - o) * w[:, None]  # noqa: E731
    front = 1 - step(-.12, .02, p[:, 1])
    for s in (-1, 1):  # a little warmth in the cheeks, the nose and the ears
        o = mix(o, "d48a66", .45 * (1 - step(.04, .17, np.linalg.norm(p - A(.23 * s, -.39, 1.555), axis=1))))
    o = mix(o, "cf8a66", .4 * (1 - step(.03, .09, np.linalg.norm(p - A(0, -.54, 1.57), axis=1))))
    o = mix(o, "c98a62", .5 * step(.43, .48, np.abs(p[:, 0])) * (p[:, 2] < 1.76))
    # the shadow of a beard, darker towards the jaw
    o = mix(o, "5b3c2c", .5 * front * (1 - step(-.01, .11, p[:, 2] - jaw(p))) * (p[:, 2] > 1.2))
    o = mix(o, "6a4634", .3 * front * (1 - step(.13, .2, np.abs(p[:, 0]))) * (1 - step(1.47, 1.54, p[:, 2])) * (p[:, 2] > 1.2))
    return mix(o, "8a5a3e", .3 * (1 - step(1.24, 1.34, p[:, 2])))


class Shell(Clay):
    """A thin layer over the face, wherever `where` is below nothing."""

    def __init__(self, thick, where):
        self.s, self.k, self.t, self.where = face.s, face.k, thick, where

    def at(self, p):
        f = super().at(p)
        w = self.where(p)
        return np.maximum(f - .003 - self.t * (1 - step(-.05, .0, w)), w)


def beard_at(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    wave = .006 * np.sin(x * 46) + .004 * np.sin(z * 60 + x * 20)
    return np.maximum(np.maximum((z - jaw(p) + wave) * .8, np.maximum(.3 * (turn(p) - 1.56), np.abs(x) - .4)), 1.235 - z + .25 * np.maximum(0, y + .2))


def tache_at(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    mid = 1.503 - .75 * x ** 2 - 3 * np.maximum(0, x - .13) ** 1.6
    half = .011 + .011 * step(0, .05, x) - .017 * step(.1, .185, x)
    return np.maximum(np.maximum(np.abs(z - mid) - half, x - .18), y + .2)


# ------------------------------------------------------------------ the hair

hair = Clay(.018)
hair.egg((0, .1, 1.9), (.445, .435, .36), "head").egg((0, .22, 1.72), (.415, .29, .27), "head").egg((0, .27, 1.56), (.3, .19, .16), "head")


def lock(pts, rr):
    P = [Vector(q) for q in pts]
    fine, R = [], []
    n = len(P)
    for i in range(n - 1):  # a smooth line through the points
        a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, n - 1)]
        for j in range(4):
            t = j / 4
            fine.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
            R.append(rr[i] + (rr[i + 1] - rr[i]) * t)
    fine.append(P[-1])
    R.append(rr[-1])
    for i in range(len(fine) - 1):
        hair.rod(fine[i], fine[i + 1], R[i], R[i + 1], "head")


rnd = np.random.default_rng(12)
# off the forehead: up, over and back, parted a little to one side
line = [(-.35, -.24, 1.93), (-.28, -.325, 2.0), (-.19, -.37, 2.035), (-.1, -.39, 2.02), (-.01, -.395, 2.0), (.08, -.39, 2.02), (.165, -.375, 2.04), (.255, -.335, 2.01), (.34, -.25, 1.94)]
for i, (x, y, z) in enumerate(line):
    d = math.tanh((x + .13) * 7)
    w, u = .03 * math.sin(i * 2.7 + 1), .03 * math.cos(i * 1.9)
    r = 1 + .16 * math.sin(i * 4.1)
    lock([(x, y + .035, z - .01), (x + .03 * d, y - .03 + w * .5, z + .08), (x * 1.04 + .06 * d + u, y + .09, 2.2 + w * .7 - .75 * x * x), (x * 1.04 + .075 * d - u, y + .29, 2.2 - w * .6 - .95 * x * x), (x * .98 + .06 * d + u, y + .5, 2.1 + w * .4 - .9 * x * x), (x * .95 + .03 * d, y + .62, 1.98 - .7 * x * x)], [.045, .07 * r, .085 * r, .075, .062, .02])
for i in range(7):  # the crown behind them
    x = -.33 + i * .11
    q = .03 * math.sin(i * 2.3)
    lock([(x, .0, 2.17 - .8 * x * x), (x * 1.06 + q, .19, 2.15 - .8 * x * x), (x * 1.05 - q, .37, 1.99 - .7 * x * x), (x * 1.02 + q, .47, 1.82 - .5 * x * x), (x - q, .49, 1.7)], [.05, .075, .072, .062, .02])
for s in (-1, 1):  # round the sides, ending in small flicks over the ears
    for j, (z, y0, r) in enumerate(((1.99, -.25, .062), (1.905, -.22, .062), (1.825, -.17, .055))):
        q = .02 * math.sin(j * 2.6 + s)
        lock([(s * (.365 + .012 * j), y0, z), (s * (.435 + q), y0 + .1, z + .03), (s * (.465 - q * .5), y0 + .22, z - .01), (s * (.455 + q), y0 + .34, z - .075), (s * (.51 + q * .5), y0 + .43, z - .1 - .02 * j)], [.03, r, r * 1.05, r * .9, .014])
    lock([(s * .385, -.12, 1.78), (s * .4, -.115, 1.69), (s * .388, -.11, 1.61)], [.034, .028, .008])
    lock([(s * .42, .1, 1.83), (s * .455, .2, 1.76), (s * .44, .28, 1.66), (s * .47, .33, 1.57)], [.05, .06, .05, .012])
for j in range(3):  # and down the back
    for i in range(6):
        x = -.33 + i * .132 + .03 * (j % 2)
        z = 1.84 - j * .125
        y = .485 - .75 * x * x - .045 * j
        q = .025 * math.sin(i * 2 + j)
        lock([(x, y - .05, z), (x * 1.03 + q, y, z - .07), (x - q, y - .03, z - .15), (x * 1.02 + q, y + .014, z - .2)], [.045, .066, .055, .014])


def hair_c(p, n):
    v = .5 + .5 * np.sin(p[:, 0] * 31 + 5 * np.sin(p[:, 1] * 7) + p[:, 2] * 13)
    return lin(HAIR) * (.75 + .6 * v + .8 * step(.2, 1, n[:, 2]))[:, None]


# ------------------------------------------------------------------ putting it together

p = Piece()


def put(clay, colour, h, mat="soft"):
    P, F, C, B, W = clay.mesh(h, colour)
    q = [P[i] for i in F[0][:3]]
    n = np.cross(q[1] - q[0], q[2] - q[0])
    n /= np.linalg.norm(n)
    out = clay.at((q[0] + n * .005)[None])[0] > clay.at((q[0] - n * .005)[None])[0]
    p.add([tuple(x) for x in P], [f if out else tuple(reversed(f)) for f in F], [(0, 0, 0)], "head", mat)
    k = len(F)
    for i, f in enumerate(F):
        p.c[len(p.c) - k + i] = [tuple(C[j]) for j in (f if out else tuple(reversed(f)))]


def patch(to, pts, c, mat="soft"):
    """A grid of points on the face, rows of the same length."""
    n, m = len(pts), len(pts[0])
    fs = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n - 1) for j in range(m - 1)]
    col = c if callable(c) else (lambda i, f, v: [tuple(lin(c))] * len(f))
    to.add([tuple(q) for r in pts for q in r], fs, col, "head", mat)


def line_on(to, xz, r, c, out=.0, mat="soft", seg=10):
    to.rod([tuple(lay(x, z, out)) for x, z in xz], r, c, "head", seg, mat)


put(both, skin, .03)
put(Shell(.03, beard_at), lambda q, n: lin(BEARD) * (.8 + .4 * (.5 + .5 * np.sin(q[:, 0] * 70 + q[:, 2] * 40)))[:, None], .023)
put(Shell(.02, tache_at), lambda q, n: np.tile(lin(BEARD), (len(q), 1)), .0125)
put(hair, hair_c, .034)
EYE = .087


def eye(s):
    """Middle, upper lid and lower lid of one eye."""
    cx, cz, up = .168 * s, 1.68, .004 if s > 0 else 0
    q = lambda x: max(0, 1 - ((x - cx) / EYE) ** 2)  # noqa: E731
    return cx, cz, up, lambda x: cz + up + .046 * q(x) ** .425 + .012 * s * (x - cx) / EYE, lambda x: cz - .03 * q(x) ** .7 + .012 * s * (x - cx) / EYE


for s in (-1, 1):  # what stays put
    line_on(p, [(s * (.165 + .012 * math.sin(i / 6 * math.pi)), 1.455 + .022 * i / 6) for i in range(7)], [.003, .005, .006, .006, .005, .003, .002], "a8714f", -.002)
    cx, cz, up, lid, bag = eye(s)
    ex = cx + np.linspace(-1, 1, 21) * EYE
    patch(p, [[lay(x, bag(x) + (lid(x) - bag(x)) * j / 6, .005) for x in ex] for j in range(7)], lambda i, f, v: [tuple(lin("f4eee6") * (.72 + .28 * min(1, max(0, (cz + .035 - v[k][2]) / .03)))) for k in f])
    line_on(p, [(x, bag(x) - .003) for x in ex], .0045, "8a5238", .001)
    line_on(p, [(x, lid(x) + .024 - .004 * abs(x - cx) / EYE) for x in ex[2:-2]], .0045, "a5683f", -.001)

# ------------------------------------------------------------------ what moves

SMILE = dict(w=.148, c=1.476, t=-.014, b=.066, th=.075)
FACES = {  # mouth: half its width, its corners, how far the lips go up and down from there, and how much of the teeth shows
    "joy": dict(w=.158, c=1.484, t=-.008, b=.1, th=.05),
    "wow": dict(w=.066, c=1.438, t=.042, b=.054, th=.016),
    "calm": dict(w=.112, c=1.456, t=-.016, b=.019, th=0),
    "ouch": dict(w=.128, c=1.416, t=.046, b=-.012, th=.075),
    "ah": dict(w=.098, c=1.455, t=.008, b=.056, th=.02),
    "oo": dict(w=.04, c=1.438, t=.024, b=.024, th=0),
    "firm": dict(w=.1, c=1.44, t=.006, b=.0, th=0),
    "blink": dict(shut=1), "up": dict(brow=.034), "down": dict(brow=-.017, slope=-.02), "worry": dict(brow=.012, slope=.034), "left": dict(look=.024), "right": dict(look=-.024),
}


def moving(shut=0, brow=0, slope=.008, look=0, **m):
    """Mouth, lids, irises and brows for one state of the face, always built the same way round."""
    f, m = Piece(), {**SMILE, **m}
    w, us = m["w"], np.linspace(-1, 1, 25)
    top, low = lambda u: m["c"] + m["t"] * (1 - u * u), lambda u: m["c"] - m["b"] * (1 - u * u)  # noqa: E731
    gap = lambda u: max(0, top(u) - low(u))  # noqa: E731
    row = lambda g, out: [lay(u * w, g(u), out) for u in us]  # noqa: E731
    patch(f, [row(lambda u: low(u) + gap(u) * j / 5, .003) for j in range(6)], "3d1114")
    tongue = lambda u: low(u) + gap(u) * .42 * max(0, 1 - (u / .72) ** 2)  # noqa: E731
    patch(f, [row(lambda u: low(u) + (tongue(u) - low(u)) * j / 3, .0045) for j in range(4)], "c8606a")
    edge = lambda u: max(low(u), top(u) - m["th"] * (1 - .35 * u * u))  # noqa: E731
    patch(f, [row(lambda u: edge(u) + (top(u) - edge(u)) * j / 3, .0062) for j in range(4)], lambda i, q, v: [tuple(lin("fbf6ec") * (1 if 5 < i % 24 < 18 else .82))] * len(q), "shine")
    line_on(f, [(u * w, top(u) + .003) for u in us], [.004] + [.0095] * 23 + [.004], "a8604c", .004)
    line_on(f, [(u * w, low(u) - .006) for u in us], [.004] + [.009 + .008 * (1 - abs(u)) for u in us[1:-1]] + [.004], "b9705a", .003)
    for s in (-1, 1):
        cx, cz, up, lid, bag = eye(s)
        ex = cx + np.linspace(-1, 1, 21) * EYE

        def disc(x0, z0, r, c, out, mat="shine", cut=True):
            rows = []
            for j in range(5):
                r_ = []
                for i in range(25):
                    a = -math.tau * i / 24
                    x, z = x0 + math.cos(a) * r * max(j, .02) / 4, z0 + math.sin(a) * r * max(j, .02) / 4
                    x = min(max(x, cx - EYE * .98), cx + EYE * .98)
                    if cut:
                        z = min(max(z, bag(x)), lid(x))
                    r_.append(lay(x, z, out))
                rows.append(r_)
            patch(f, rows, c, mat)
        ix, iz = cx - .004 * s + look, cz + .008
        disc(ix, iz, .046, "2b170d", .008)
        disc(ix, iz, .039, "6b3d20", .0095)
        disc(ix, iz, .021, "0c0706", .011)
        disc(ix + .015, iz + .017, .0095, "ffffff", .0135 if shut < .5 else -.04, "glow", False)
        at = lambda x: lid(x) + (bag(x) + .004 - lid(x)) * shut  # noqa: E731
        patch(f, [[lay(x, at(x) + (lid(x) + .006 - at(x)) * j / 5, .0155 if shut else .001) for x in ex] for j in range(6)], "cf9468")
        line_on(f, [(x, at(x) + .002) for x in ex], [.005] + [.0125] * 17 + [.011, .009, .004] if s > 0 else [.004, .009, .011] + [.0125] * 17 + [.005], "17100d", .004 + .012 * shut)
        # brows: thick near the nose, arched, thin at the end
        bx = [.066, .095, .135, .18, .222, .26, .29]
        bz = [1.788, 1.796, 1.805, 1.811, 1.808, 1.796, 1.778]
        for dz in (-.011, .008):
            line_on(f, [(s * x, z + dz * (1 - i / 7) + up * 2.5 + brow + slope * (1 - i / 3)) for i, (x, z) in enumerate(zip(bx, bz))], [.008, .019, .024, .024, .021, .015, .005], BEARD, .004)
    return f


def expressions():
    """The moving parts as one object, with a shape for every state."""
    o = moving().build("face")
    tidy(o)
    o.shape_key_add(name="Basis")
    for n, m in FACES.items():
        v = moving(**m).v
        assert len(v) == len(o.data.vertices), n
        k = o.shape_key_add(name=n)
        k.value = 0
        for i, q in enumerate(v):
            k.data[i].co = q
    return o


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=OLD)
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    body = next(o for o in bpy.data.objects if o.type == "MESH" and o.find_armature() and o.name != "helmet" and len(o.data.vertices) > 1000)
    print("HAVE", [(o.name, o.type, tuple(round(v, 3) for v in o.scale), o.parent and o.parent.name) for o in bpy.data.objects])
    for o in [o for o in bpy.data.objects if o.name.startswith("Icosphere")]:
        bpy.data.objects.remove(o, do_unlink=True)
    for m in ("soft", "shine", "glow", "visor"):  # our own, with the names the world knows
        old = bpy.data.materials.get(m)
        if old:
            old.name = m + "-old"
        material(m)
        if old:
            old.user_remap(bpy.data.materials[m])
    g = body.vertex_groups["head"].index
    b = bmesh.new()
    b.from_mesh(body.data)
    dl = b.verts.layers.deform.active
    bmesh.ops.delete(b, geom=[v for v in b.verts if v[dl].get(g, 0) > .5], context="VERTS")
    b.to_mesh(body.data)
    b.free()
    for a in list(body.data.color_attributes):
        if a.name != "Color":
            a.name = "Color"
            break
    # the head was drawn at full size; the body may have come back smaller or turned
    o = p.build("head")
    o.data.transform(body.matrix_world.inverted() @ Matrix.Scale(FULL(rig), 4))
    o.matrix_world = body.matrix_world
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    tidy(body)
    # the moving parts ride on the head bone, like the helmet
    f, k = expressions(), FULL(rig)
    f.vertex_groups.clear()
    f.parent, f.parent_type, f.parent_bone = rig, "BONE", "head"
    bpy.context.view_layer.update()
    f.matrix_world = Matrix.Scale(k, 4)
    for o in bpy.data.objects:
        if o.type == "MESH" and o.name.startswith("helmet"):
            straighten(o.data)
    print("MADE spaceman", sum(len(q.vertices) - 2 for q in body.data.polygons), "triangles", [m.name for m in body.data.materials])
    return rig, body


def straighten(me):
    """Normals that point away from their own face came in wrong, at the pole of a ball: they take the mean of the faces around."""
    around = {}
    for q in me.polygons:
        for i in q.vertices:
            around.setdefault(tuple(round(x, 4) for x in me.vertices[i].co), Vector()).__iadd__(q.normal * q.area)
    n, bad = [Vector(c.vector) for c in me.corner_normals], 0
    for q in me.polygons:
        for c in q.loop_indices:
            m = around[tuple(round(x, 4) for x in me.vertices[me.loops[c].vertex_index].co)]
            if m.length > 0 and (n[c].dot(q.normal) < .3 or q.area < 1e-9):
                n[c], bad = m.normalized(), bad + 1
    me.normals_split_custom_set(n)
    print("STRAIGHTENED", me.name, bad)


def FULL(rig):
    return 1.66 / 2.26


rig, body = main()
if LOOK:
    for o in list(bpy.data.objects):
        if o.name.startswith("helmet"):
            o.hide_render = "--helmet" not in ARGV
    s = bpy.context.scene
    s.render.engine = "BLENDER_EEVEE"
    s.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.5, .56, .66, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = .7
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN"))
    sun.data.energy = 2.6
    sun.rotation_euler = (.8, .2, -.5)
    s.collection.objects.link(sun)
    c = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    s.collection.objects.link(c)
    s.camera = c
    c.data.type = "ORTHO"
    c.data.ortho_scale = 1.15
    s.render.resolution_x = s.render.resolution_y = 640
    if "--faces" in ARGV:  # every mood from the front, in one go
        keys = next(o for o in bpy.data.objects if o.name.startswith("face")).data.shape_keys.key_blocks
        s.render.resolution_x = s.render.resolution_y = 400
        c.data.ortho_scale = .85
        c.location, c.rotation_euler = (0, -5, 1.47), (math.pi / 2 - .03, 0, 0)
        for i, mood in enumerate(("", "joy+up", "wow+up", "calm", "ouch+down", "ah", "oo+up", "firm+down", "calm+blink", "ouch+worry", "joy+left", "calm+right")):
            for k in keys[1:]:
                k.value = float(k.name in mood.split("+"))
            s.render.filepath = os.path.join(OUT, f"mood{i:02d}.png")
            bpy.ops.render.render(write_still=True)
        sys.exit()
    for i, a in enumerate((0, .6, 1.57, 3.14)):
        c.location = (math.sin(a) * 5, -math.cos(a) * 5, 1.42)
        c.rotation_euler = (math.pi / 2 - .03, 0, a)
        s.render.filepath = os.path.join(OUT, f"look{i}.png")
        bpy.ops.render.render(write_still=True)
else:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "spaceman.glb"), export_format="GLB", use_selection=True, export_animations=False, export_yup=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_tangents=False, export_morph=True, export_morph_normal=False)
