"""
Everybody in the 3D world, built on Kay Lousberg's KayKit Adventurers and KayKit Character Animations (both CC0).

    blender -b --factory-startup -P art/people.py -- <kaykit folder> <output folder> [names,csv | moves | all] [--look]

<kaykit folder> holds the two unpacked packs. Every person is one mesh on the shared Rig_Medium skeleton with its
colours in the vertices, so nobody needs a texture. The astronaut's helmet is its own object on the head bone and
comes off. `moves` writes the animations once, for everyone. --look renders a picture instead of exporting.
The person faces -Y; .l is +X. One unit is not a metre here: a head of hair ends at about 2.2.
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Matrix, Vector

ARGV = sys.argv[sys.argv.index("--") + 1:]
KK, OUT = ARGV[0], ARGV[1]
WHAT = ARGV[2] if len(ARGV) > 2 else "all"
LOOK = "--look" in ARGV
KAY = os.path.join(KK, "adv/KayKit_Adventurers_2.0_FREE/Characters/gltf")
ANIMS = os.path.join(KK, "anim/KayKit_Character_Animations_1.1/Animations/gltf/Rig_Medium")
TAU = math.tau


# ------------------------------------------------------------------ colour

def rgb(h):
    h = h.lstrip("#")
    return tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)))


def shade(c, k):
    return tuple(min(1, x * k) for x in c)


# ------------------------------------------------------------------ pieces made here

class Piece:
    """Loose geometry with a colour per corner, a weight per vertex and one of the few materials."""

    def __init__(self):
        self.v, self.f, self.c, self.w, self.m = [], [], [], [], []

    def add(self, verts, faces, colour, weight, mat="soft"):
        o = len(self.v)
        self.v += [tuple(p) for p in verts]
        for i, f in enumerate(faces):
            self.f.append(tuple(o + k for k in f))
            c = colour(i, f, verts) if callable(colour) else colour
            self.c.append(c)
            self.m.append(mat)
        for p in verts:
            self.w.append(weight(p) if callable(weight) else {weight: 1.0})

    def ball(self, at, r, c, bone, seg=16, rings=10, p=2.0, rot=(0, 0, 0), keep=None, mat="soft", dark=.72):
        """An egg, or with p > 2 a soft box. `keep` can leave parts of it out."""
        col = rgb(c) if isinstance(c, str) else c
        r = (r, r, r) if isinstance(r, (int, float)) else r
        R = Euler(rot).to_matrix()
        se = lambda x: math.copysign(abs(x) ** (2 / p), x)  # noqa: E731
        vs, un = [], []
        for j in range(rings + 1):
            a = -math.pi / 2 + math.pi * j / rings
            for i in range(seg):
                b = TAU * i / seg
                u = Vector((se(math.cos(a)) * se(math.cos(b)), se(math.cos(a)) * se(math.sin(b)), se(math.sin(a))))
                un.append(u)
                vs.append(Vector(at) + R @ Vector((u.x * r[0], u.y * r[1], u.z * r[2])))
        fs = []
        for j in range(rings):
            for i in range(seg):
                a, b = j * seg + i, j * seg + (i + 1) % seg
                f = (a, b, b + seg, a + seg)
                if keep and not all(keep(un[k]) for k in f):
                    continue
                fs.append(f)
        lo, hi = min(p_.z for p_ in vs), max(p_.z for p_ in vs)
        self.add(vs, fs, lambda i, f, v: [shade(col, dark + (1 - dark) * (v[k].z - lo) / max(1e-6, hi - lo)) for k in f], bone, mat)

    def rings(self, rs, c, bone, seg=20, axis="z", cap=True, mat="soft"):
        """A tube through rings of (place along the axis, centre a, centre b, radius a, radius b)."""
        vs = []
        for t, ca, cb, ra, rb in rs:
            for i in range(seg):
                a = TAU * i / seg
                x, y = ca + ra * math.sin(a), cb - rb * math.cos(a)
                vs.append(Vector((x, y, t)) if axis == "z" else Vector((t, x, y)))
        fs = []
        up = 1 if rs[-1][0] > rs[0][0] else -1
        if axis == "x":
            up = up
        for j in range(len(rs) - 1):
            for i in range(seg):
                a, b = j * seg + i, j * seg + (i + 1) % seg
                fs.append((a, b, b + seg, a + seg) if up > 0 else (a, a + seg, b + seg, b))
        n = len(rs) - 1
        if cap:
            fs.append(tuple(reversed(range(seg))) if up > 0 else tuple(range(seg)))
            fs.append(tuple(n * seg + i for i in range(seg)) if up > 0 else tuple(n * seg + i for i in reversed(range(seg))))
        if callable(c):
            self.add(vs, fs, lambda i, f, v: [c(min(n - 1, i // seg), i % seg)] * len(f), bone, mat)
        else:
            col = rgb(c) if isinstance(c, str) else c
            self.add(vs, fs, [col] * 99, bone, mat)

    def torus(self, at, R, r, c, bone, seg=24, sub=8, rot=(0, 0, 0), squash=1.0, mat="soft"):
        col = rgb(c) if isinstance(c, str) else c
        M = Euler(rot).to_matrix()
        vs = [Vector(at) + M @ Vector(((R + r * math.cos(q)) * math.cos(a), (R + r * math.cos(q)) * math.sin(a) * squash, r * math.sin(q))) for a in (TAU * i / seg for i in range(seg)) for q in (TAU * j / sub for j in range(sub))]
        fs = [(i * sub + j, ((i + 1) % seg) * sub + j, ((i + 1) % seg) * sub + (j + 1) % sub, i * sub + (j + 1) % sub) for i in range(seg) for j in range(sub)]
        self.add(vs, fs, [col] * 4, bone, mat)

    def rod(self, pts, r, c, bone, seg=8, mat="soft", ring=None):
        """A round line through points; r may be a list. A closed ring gives the way its hole faces, so that it never twists and its ends meet."""
        P = [Vector(p) for p in pts]
        rr = r if isinstance(r, (list, tuple)) else [r] * len(P)
        vs, up, n = [], Vector(ring or (.31, .2, .93)).normalized(), len(P) - 1
        for i, p in enumerate(P):
            d = (P[1 if ring and i == n else min(i + 1, n)] - P[n - 1 if ring and i == 0 else max(i - 1, 0)]).normalized()
            s = d.cross(up).normalized()
            t = s.cross(d)
            vs += [p + (s * math.cos(TAU * k / seg) + t * math.sin(TAU * k / seg)) * rr[i] for k in range(seg)]
        fs = [(j * seg + i, (j + 1) * seg + i, (j + 1) * seg + (i + 1) % seg, j * seg + (i + 1) % seg) for j in range(len(P) - 1) for i in range(seg)]
        fs += [tuple(range(seg)), tuple((len(P) - 1) * seg + i for i in reversed(range(seg)))]
        self.add(vs, fs, [rgb(c) if isinstance(c, str) else c] * 99, bone, mat)

    def build(self, name):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        mats = sorted(set(self.m))
        for m in mats:
            me.materials.append(material(m))
        ca = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
        for p, c, m in zip(me.polygons, self.c, self.m):
            p.material_index = mats.index(m)
            p.use_smooth = True
            for k, li in enumerate(p.loop_indices):
                ca.data[li].color = (*c[k], 1)
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        for i, w in enumerate(self.w):
            for b, k in w.items():
                if k > .002:
                    (o.vertex_groups.get(b) or o.vertex_groups.new(name=b)).add([i], k, "REPLACE")
        return o


def material(name):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        t, p = m.node_tree, m.node_tree.nodes["Principled BSDF"]
        a = t.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "Color"
        t.links.new(a.outputs["Color"], p.inputs["Base Color"])
        p.inputs["Roughness"].default_value = {"soft": .62, "shine": .12, "glow": .5, "visor": .04}[name]
        if name == "glow":
            t.links.new(a.outputs["Color"], p.inputs["Emission Color"])
            p.inputs["Emission Strength"].default_value = 3
        if name == "visor":
            p.inputs["Alpha"].default_value = .22
            m.surface_render_method = "BLENDED"
    return m


# ------------------------------------------------------------------ the KayKit parts, dressed

GONE = None
HEAD = {(0, 0): "skin", (1, 0): "hair", (2, 0): "eyes", (3, 0): GONE}
CELLS = {
    "Barbarian": {"Head": HEAD, "Body": {(0, 0): "skin", (7, 0): "hair", (7, 1): "pants", (6, 1): GONE, (1, 3): GONE, (3, 0): GONE}, "Arm": {(0, 0): "sleeve", (7, 2): "hand", (3, 0): GONE}},
    "Knight": {"Head": HEAD, "Body": {(3, 0): "main", (7, 1): "main2", (7, 0): "trim", (6, 0): "belt", (2, 1): GONE, (0, 1): GONE, (1, 1): GONE}, "Arm": {(3, 0): "sleeve", (4, 0): "sleeve", (7, 0): "cuff", (6, 0): "cuff"}},
    "Mage": {"Head": HEAD, "Body": {(0, 1): "main", (7, 1): "main2", (4, 0): "trim", (3, 0): "trim", (5, 0): "belt", (2, 2): GONE, (0, 2): GONE}, "Arm": {(0, 1): "sleeve", (4, 0): "cuff", (7, 2): "hand"}},
    "Ranger": {"Head": HEAD, "Body": {(5, 0): "main", (6, 0): "main", (7, 1): "main2", (3, 0): GONE, (7, 0): GONE, (0, 1): "scarf"}, "Arm": {(0, 0): "fore", (6, 0): "sleeve", (7, 2): "hand", (1, 1): "hand", (7, 0): GONE, (3, 0): GONE}},
    "Rogue": {"Head": HEAD, "Body": {(0, 1): "main", (7, 1): "main2", (5, 0): "belt", (6, 0): "belt", (3, 0): GONE, (1, 1): "scarf"}, "Arm": {(0, 1): "sleeve", (0, 0): "sleeve", (7, 2): "hand", (1, 1): "hand", (5, 0): "cuff", (3, 0): GONE}},
}
LEG = {(3, 2): "boot", (7, 1): "pants", (3, 0): "boot", (6, 0): "pants", (7, 0): "boot", (6, 1): "boot", (3, 1): GONE, (2, 1): "pants"}


def kay(body):
    """The parts of one KayKit body, loaded once and kept hidden."""
    col = bpy.data.collections.get("kay_" + body)
    if not col:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(KAY, body + ".glb"))
        col = bpy.data.collections.new("kay_" + body)
        for o in [o for o in bpy.data.objects if o not in before]:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            col.objects.link(o)
    return {o.name.split("_")[-1].split(".")[0]: o for o in col.objects if o.type == "MESH"}


def part(body, which, look):
    """A copy of one part with this person's colours; a role set to None is left out."""
    src = kay(body)[which]
    o = src.copy()
    o.data = src.data.copy()
    bpy.context.scene.collection.objects.link(o)
    mw = src.matrix_world.copy()
    if src.parent_type == "BONE" and src.parent_bone:
        (o.vertex_groups.get(src.parent_bone) or o.vertex_groups.new(name=src.parent_bone)).add(range(len(o.data.vertices)), 1, "REPLACE")
    o.parent = None
    for m in list(o.modifiers):
        o.modifiers.remove(m)
    o.matrix_world = Matrix()
    o.data.transform(mw)
    me = o.data
    uv = me.uv_layers.active.data
    kind = "Leg" if which.startswith("Leg") else "Arm" if which.startswith("Arm") else which
    table = LEG if kind == "Leg" else CELLS[body][kind]
    ca = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    drop = []
    for f in me.polygons:
        n = f.loop_total
        u = sum(uv[i].uv.x for i in f.loop_indices) / n
        v = 1 - sum(uv[i].uv.y for i in f.loop_indices) / n
        role = table.get((int(u * 8), int(v * 4)), "main" if kind == "Body" else "cuff" if kind == "Arm" else "hair" if kind == "Head" else "boot")
        z = sum(me.vertices[i].co.z for i in f.vertices) / n
        if role == "boot" and z > look.get("shoe_top", .15):
            role = "pants" if look.get("shoe_top") is None or z > look["shoe_top"] else role
        c = look.get(role, look["main"]) if role else None
        if c is None:
            drop.append(f.index)
            continue
        c = rgb(look.get(c, c))
        for i in f.loop_indices:
            rel = ((1 - uv[i].uv.y) * 4) % 1
            ca.data[i].color = (*shade(c, 1.06 - .36 * min(1, max(0, rel))), 1)
        f.material_index = 0
    if which == "Head":  # the pack's people frown: lift the inner ends of the brows
        for v in me.vertices:
            x, y, z = v.co
            if y < -.4 and 1.68 < z < 1.92 and .06 < abs(x) < .42:
                v.co.z -= .5 * (abs(x) - .2) * min(1, (-.4 - y) / .03)
    me.materials.clear()
    me.materials.append(material("soft"))
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    for a in [a for a in me.attributes if a.name not in ("Color", "position", "custom_normal", "sharp_face", "sharp_edge", "material_index", ".edge_verts", ".corner_vert", ".corner_edge") and not a.is_required and not a.name.startswith(".")]:
        try:
            me.attributes.remove(a)
        except RuntimeError:
            pass
    if drop:
        import bmesh
        b = bmesh.new()
        b.from_mesh(me)
        b.faces.ensure_lookup_table()
        bmesh.ops.delete(b, geom=[b.faces[i] for i in drop], context="FACES")
        b.to_mesh(me)
        b.free()
    return o


# ------------------------------------------------------------------ clothes and things to wear

def spine_w(p):
    """Weights for something round the trunk, by height."""
    z = p.z
    if z < .52:
        return {"hips": 1}
    if z < .72:
        k = (z - .52) / .2
        return {"hips": 1 - k, "spine": k}
    if z < 1:
        k = (z - .72) / .28
        return {"spine": 1 - k, "chest": k}
    return {"chest": 1}


def leg_w(p):
    s = min(1, max(0, (p.x / .4 + 1) / 2))
    s = s * s * (3 - 2 * s)
    k = min(1, max(0, (.56 - p.z) / .3))
    return {"hips": 1 - k, "upperleg.l": k * s * .5, "upperleg.r": k * (1 - s) * .5, "lowerleg.l": k * s * .5, "lowerleg.r": k * (1 - s) * .5}


def arm_w(p):
    x, s = abs(p.x), ".l" if p.x > 0 else ".r"
    if x < .2:
        k = max(0, min(1, (x - .1) / .1))
        return {"chest": 1 - k * .6, "upperarm" + s: k * .6}
    if x < .5:
        k = max(0, min(1, (x - .4) / .1))
        return {"upperarm" + s: 1 - k, "lowerarm" + s: k}
    k = max(0, min(1, (x - .69) / .06))
    return {"lowerarm" + s: 1 - k, "hand" + s: k}


def sarong(p, c1, c2, thread=None, hem=.13, check=True):
    a, b, t = rgb(c1), rgb(c2), rgb(thread or c2)
    zs = [.6 - (.6 - hem) * i / 9 for i in range(10)]

    def col(j, i):
        if check:
            return b if (i % 5 == 0) != (j % 3 == 1) else t if i % 5 == 2 else a
        return b if j in (7,) else t if j == 8 else a
    p.rings([(z, 0, .01, .4 + .05 * k / 9 + (.012 if k == 0 else 0), .35 + .05 * k / 9) for k, z in enumerate(zs)], col, leg_w, seg=30, cap=False)
    p.rings([(.58, 0, .01, .405, .355), (.62, 0, .01, .43, .38), (.66, 0, .01, .405, .355)], shade(a, .8), "hips", seg=30, cap=False)


def sash(p, c, edge):
    """The fall of a saree: over the left shoulder, across the front and down the back."""
    a, b = rgb(c), rgb(edge)
    vs, fs, n, m = [], [], 26, 4
    for i in range(n + 1):
        t = i / n
        ang = -math.pi * .5 + (t - .5) * 3.6
        z = .62 + .6 * math.sin(min(1, max(0, t * 1.12)) * math.pi) ** .8 if t < .9 else .62 + .6 * math.sin(1.008 * math.pi * .9) ** .8 - (t - .9) * 1.4
        z = max(z, .5)
        for j in range(m + 1):
            q = (j / m - .5) * .3
            r = .43 - .14 * max(0, (z + q - .85)) / .4
            vs.append(Vector((-math.cos(ang) * r * 1.02, math.sin(ang) * r * .9 + .01, min(1.22, z + q))))
    for i in range(n):
        for j in range(m):
            k = i * (m + 1) + j
            fs.append((k, k + m + 1, k + m + 2, k + 1))
    p.add(vs, fs, lambda i, f, v: [b if i % m in (0,) else a] * 4, spine_w)
    p.add(vs, [tuple(reversed(f)) for f in fs], lambda i, f, v: [b if i % m in (0,) else a] * 4, spine_w)


def bun(p, c="1a1412", flower=None, at=(0, .52, 1.78), r=.2):
    p.ball(at, (r, r * .85, r), c, "head", 14, 9)
    if flower:
        for i in range(7):
            a = TAU * i / 7
            p.ball((at[0] + math.cos(a) * r * .8, at[1] - .02, at[2] + math.sin(a) * r * .8), .055, flower, "head", 8, 6)


def smile(p, head, c="5a2a22", z=1.375, w=.13, up=.05):
    """A small smile laid on the face."""
    pts = []
    for i in range(9):
        k = i / 8 * 2 - 1
        q = Vector((k * w, -1, z + up * k * k))
        hit, at, *_ = head.ray_cast(q, Vector((0, 1, 0)))
        if hit:
            pts.append((at.x, at.y - .004, at.z))
    if len(pts) > 2:
        p.rod(pts, [.008] + [.017] * (len(pts) - 2) + [.008], c, "head", 6)


def curls(p, c="17110f", n=74, seed=3, low=1.62, r=.125, front=-.36):
    """Tight round curls over the top of the head."""
    k = 0
    for i in range(n * 2):
        z = 1 - (i + .5) / (n * 2) * 2
        a = i * 2.39996 + seed
        q = math.sqrt(1 - z * z)
        x, y, h = math.cos(a) * q * .5, math.sin(a) * q * .47 + .02, 1.76 + z * .42
        if h < low + (.36 if y < -.2 else .08 if y < .1 else -.1):
            continue
        if y < front and h < 2.02:
            continue
        w = 1 + .22 * math.sin(i * 7.3)
        p.ball((x, y, h), r * w, shade(rgb(c), 1 + .5 * abs(math.sin(i * 3.1))), "head", 8, 5, dark=.55)
        k += 1
    return k


def cap(p, c, peak, badge=None, high=.24):
    """A uniform cap with a shiny peak."""
    p.rings([(2.0, 0, .02, .545, .535), (2.09, 0, .02, .555, .545)], peak, "head", 24)
    p.rings([(2.08, 0, .02, .555, .545), (2.08 + high * .5, 0, 0, .65, .64), (2.08 + high * .8, 0, .02, .62, .6), (2.08 + high, 0, .04, .4, .4)], c, "head", 24)
    p.ball((0, -.5, 2.02), (.4, .26, .05), peak, "head", 18, 8, rot=(.28, 0, 0), mat="shine")
    if badge:
        p.ball((0, -.6, 2.17), (.075, .04, .085), badge, "head", 10, 8, mat="shine")


def straw(p, c="d9b36a", band="8a3a24", R=.86):
    p.rings([(1.99, 0, .02, R, R), (2.03, 0, .02, R * .97, R * .97), (2.09, 0, .02, .54, .53)], lambda j, i: shade(rgb(c), .82 + .18 * (i % 2)), "head", 30)
    p.rings([(2.08, 0, .02, .55, .54), (2.16, 0, .02, .54, .53)], band, "head", 30)
    p.rings([(2.15, 0, .02, .54, .53), (2.3, 0, .02, .48, .47), (2.38, 0, .02, .3, .3), (2.4, 0, .02, .05, .05)], lambda j, i: shade(rgb(c), .86 + .14 * (i % 2)), "head", 30)


def hardhat(p, c="f2b21d"):
    p.ball((0, .02, 1.98), (.6, .6, .42), c, "head", 24, 12, keep=lambda u: u.z > -.02, mat="shine", dark=.85)
    p.rings([(1.96, 0, -.04, .66, .7), (2.0, 0, -.04, .65, .69)], shade(rgb(c), .9), "head", 24)
    p.rod([(0, -.52, 2.2), (0, -.3, 2.36), (0, 0, 2.43), (0, .3, 2.37), (0, .54, 2.2)], .06, c, "head", 8)
    p.ball((0, -.58, 2.13), (.1, .06, .08), "fff3c4", "head", 12, 8, mat="glow")


def woolly(p, c, trim):
    def rib(j, i):
        return shade(rgb(c if j < 4 else trim), .84 + .16 * (i % 2))
    p.rings([(1.96, 0, .02, .57, .56), (2.1, 0, .02, .57, .56), (2.22, 0, .02, .5, .49), (2.32, 0, .02, .34, .33), (2.38, 0, .02, .1, .1)], rib, "head", 32)
    p.rings([(1.93, 0, .02, .585, .575), (1.96, 0, .02, .62, .61), (2.06, 0, .02, .62, .61), (2.09, 0, .02, .58, .57)], lambda j, i: shade(rgb(trim), .84 + .16 * (i % 2)), "head", 32)
    p.ball((0, .02, 2.45), .13, trim, "head", 12, 8)
    p.torus((0, 0, 1.2), .33, .1, c, "chest", 24, 8, squash=.92)
    p.ball((.16, -.38, 1.0), (.09, .05, .2), c, "chest", 10, 8, p=3)
    p.ball((.16, -.38, .82), (.095, .055, .035), trim, "chest", 10, 6, p=3)


def beret(p, c):
    p.ball((.06, .04, 2.13), (.62, .58, .16), c, "head", 24, 10, rot=(-.08, .14, 0))
    p.ball((.08, .04, 2.29), (.04, .04, .06), c, "head", 8, 6)


def glasses(p, c="1b1b20", y=-.5, z=1.6, r=.125):
    for s in (-1, 1):
        p.torus((s * .2, y - .01, z), r, .02, c, "head", 18, 6, rot=(math.pi / 2, 0, 0))
        p.rod([(s * (.2 + r), y, z + .02), (s * .5, y + .3, z + .04)], .018, c, "head", 6)
    p.rod([(-.2 + r, y - .01, z + .02), (.2 - r, y - .01, z + .02)], .018, c, "head", 6)


def headphones(p, c, pad="22242b", R=.66, at=1.62):
    p.rod([(math.sin(a) * R * .95, .02, at + math.cos(a) * R * 1.04) for a in (-math.pi / 2 + math.pi * i / 16 for i in range(17))], .045, c, "head", 8)
    for s in (-1, 1):
        p.ball((s * .6, .02, at), (.09, .17, .17), c, "head", 14, 10)
        p.ball((s * .55, .02, at), (.07, .15, .15), pad, "head", 14, 10)
    p.rod([(-.6, -.05, at - .1), (-.5, -.45, at - .24), (-.2, -.58, at - .27)], .02, pad, "head", 6)
    p.ball((-.17, -.59, at - .27), .05, pad, "head", 8, 6)


def apron(p, c, trim):
    """Front cloth from chest to knees."""
    vs, fs, W, H = [], [], 12, 9
    for j in range(H + 1):
        z = 1.02 - .74 * j / H
        half = (.42 + .52 * min(1, j / 4)) if j < 4 else .98
        for i in range(W + 1):
            a = (i / W - .5) * 2 * half
            rx, ry = .445, .4
            if z > .85:
                rx, ry = .41, .375
            if z < .5:
                rx, ry = .45 + (.5 - z) * .1, .41 + (.5 - z) * .16
            vs.append(Vector((math.sin(a) * rx, -math.cos(a) * ry, z)))
    for j in range(H):
        for i in range(W):
            k = j * (W + 1) + i
            fs.append((k, k + W + 1, k + W + 2, k + 1))
    col = lambda i, f, v: [rgb(trim) if i % W in (0, W - 1) or i // W in (0, H - 1) else rgb(c)] * 4  # noqa: E731
    w = lambda q: spine_w(q) if q.z > .56 else leg_w(q)  # noqa: E731
    p.add(vs, fs, col, w)
    p.add(vs, [tuple(reversed(f)) for f in fs], col, w)
    p.torus((0, 0, .72), .43, .025, trim, "spine", 26, 6, squash=.88)
    for s in (-1, 1):
        p.rod([(s * .17, -.36, 1.02), (s * .25, -.22, 1.2), (s * .2, .1, 1.24)], .025, trim, "chest", 6)


def satchel(p, c, strap):
    p.ball((.46, .02, .62), (.09, .2, .17), c, "hips", 14, 10, p=4)
    p.ball((.5, .02, .68), (.07, .205, .1), strap, "hips", 14, 8, p=4)
    p.rod([(.44, 0, .76), (.3, -.36, .95), (-.05, -.36, 1.12), (-.24, -.14, 1.22), (-.2, .2, 1.18), (.1, .36, 1.0), (.4, .16, .78)], .03, strap, spine_w, 6)


def rucksack(p, c, flap, roll=None):
    p.ball((0, .5, .84), (.31, .19, .34), c, "chest", 18, 12, p=4)
    p.ball((0, .5, 1.08), (.32, .2, .13), flap, "chest", 18, 8, p=4)
    p.ball((0, .68, .74), (.2, .08, .15), flap, "chest", 14, 8, p=4)
    if roll:
        p.rod([(-.36, .5, 1.27), (.36, .5, 1.27)], .1, roll, "chest", 12)
    for s in (-1, 1):
        p.rod([(s * .22, .34, 1.12), (s * .26, .05, 1.22), (s * .25, -.27, 1.08), (s * .25, -.36, .88), (s * .32, -.1, .7), (s * .26, .32, .66)], .035, flap, spine_w, 6)


def collar(p, c, tie=None):
    for s in (-1, 1):
        p.ball((s * .12, -.31, 1.17), (.13, .05, .06), c, "chest", 10, 6, p=3, rot=(.3, s * .5, s * .35))
    if tie:
        p.ball((0, -.36, 1.13), (.05, .04, .045), tie, "chest", 8, 6, p=3)
        p.ball((0, -.385, .95), (.06, .03, .15), tie, "chest", 10, 8, p=3)


def patch(p, c, c2, x=.2, z=.98):
    y = -.345
    p.ball((x, y - .02, z), (.085, .03, .085), c, "chest", 12, 8, rot=(0, 0, .35))
    p.ball((x + .005, y - .042, z), (.05, .022, .05), c2, "chest", 10, 6, rot=(0, 0, .35))


def epaulettes(p, c):
    for s in (-1, 1):
        p.ball((s * .27, 0, 1.225), (.11, .1, .03), c, "chest", 10, 6, p=3, rot=(0, s * .3, 0))


def braids(p, c, tie):
    for s in (-1, 1):
        for i in range(5):
            p.ball((s * (.5 + .03 * i), .08 - .02 * i, 1.42 - .13 * i), .1 - .008 * i, c, "head", 10, 7)
        p.ball((s * .62, 0, .8), .06, tie, "head", 8, 6)


def grey_beard(p, c="e4e0d8"):
    """A wizard's beard, down to the belt."""
    rows = []
    for j in range(9):
        k = j / 8
        rows.append((1.45 - k * .95, 0, -.45 - .03 * math.sin(k * 3), .33 * (1 - k) ** .7 + .02, .15 * (1 - k * .6)))
    p.rings(list(reversed(rows)), lambda j, i: shade(rgb(c), .82 + .18 * (i % 2)), lambda q: {"head": max(0, min(1, (q.z - .95) / .35)), "chest": 1 - max(0, min(1, (q.z - .95) / .35))}, 18)
    for s in (-1, 1):
        p.rod([(s * .02, -.55, 1.42), (s * .15, -.57, 1.4), (s * .28, -.52, 1.32), (s * .34, -.47, 1.2)], [.05, .06, .045, .01], c, "head", 8)


def wizard_hat(p, c, band, star="f4d27a"):
    p.rings([(1.98, 0, .02, .86, .84), (2.02, 0, .02, .84, .82), (2.08, 0, .02, .56, .55)], c, "head", 28)
    p.rings([(2.07, 0, .02, .565, .555), (2.18, 0, .02, .54, .53)], band, "head", 28)
    p.rings([(2.17, 0, .02, .54, .53), (2.4, .01, .05, .42, .41), (2.62, .03, .1, .3, .29), (2.84, .08, .2, .19, .18), (3.0, .17, .32, .1, .1), (3.06, .27, .42, .04, .04)], c, "head", 24)
    for x, y, z in ((-.2, -.42, 2.3), (.24, -.3, 2.48), (-.05, -.24, 2.66)):
        p.ball((x, y, z), (.045, .03, .045), star, "head", 8, 6, mat="glow")


# ------------------------------------------------------------------ the astronaut

def suit(p, white="f1f0ec", grey="8c919b", accent="ff7a1f", dark="2a2d36", pack=True):
    """A puffy space suit: soft rings, big boots, mitts, a chest panel and a neat pack."""
    W, D = rgb(white), rgb(grey)

    def body(j, i):
        return rgb(accent) if j == 5 else shade(W, .9 + .1 * (j / 14))
    zs = [(.35, .2, .2), (.4, .33, .3), (.47, .415, .365), (.55, .435, .385), (.61, .425, .375), (.625, .445, .395), (.665, .445, .395), (.68, .425, .375), (.78, .43, .385), (.9, .44, .39), (1.0, .425, .375), (1.09, .37, .335), (1.16, .32, .3), (1.2, .27, .26)]
    p.rings([(z, 0, .01, a, b) for z, a, b in zs], body, spine_w, 28)
    p.rings([(1.15, 0, .01, .35, .33), (1.19, 0, .01, .39, .37), (1.24, 0, .01, .39, .37), (1.27, 0, .01, .35, .33)], grey, "chest", 28)
    for s in (-1, 1):
        rs = [(.16, .1), (.22, .145), (.29, .155), (.36, .14), (.41, .15), (.45, .16), (.49, .15), (.56, .15), (.63, .14)]
        p.rings([(s * x, .0, 1.107, r, r) for x, r in (rs if s > 0 else rs)], lambda j, i: rgb(accent) if j == 2 else W, arm_w, 18, axis="x")
        p.rings([(s * .62, 0, 1.107, .15, .15), (s * .64, 0, 1.107, .165, .165), (s * .69, 0, 1.107, .165, .165), (s * .71, 0, 1.107, .14, .14)], grey, arm_w, 18, axis="x")
        p.ball((s * .82, -.01, 1.1), (.14, .125, .125), grey, "hand" + (".l" if s > 0 else ".r"), 14, 10, p=2.4)
        p.ball((s * .79, -.13, 1.12), (.055, .08, .055), grey, "hand" + (".l" if s > 0 else ".r"), 10, 7)
        b = ".l" if s > 0 else ".r"
        x = s * .19

        def lw(q, b=b):
            k = min(1, max(0, (q.z - .24) / .1))
            return {"upperleg" + b: k, "lowerleg" + b: 1 - k}
        p.rings([(z, x, .01, r, r) for z, r in ((.13, .15), (.18, .165), (.25, .172), (.29, .155), (.33, .172), (.42, .185), (.5, .17), (.54, .1))], W, lw, 18)
        p.rings([(.12, x, .0, .165, .165), (.14, x, .0, .185, .19), (.2, x, .0, .185, .19), (.22, x, .0, .165, .165)], accent, "lowerleg" + b, 18)
        p.ball((x, -.05, .09), (.165, .235, .13), grey, "foot" + b, 16, 10, p=2.5, keep=lambda u: u.z > -.8)
        p.rings([(0, x, -.05, .165, .235), (.045, x, -.05, .175, .245)], dark, "foot" + b, 18)
    # chest panel
    p.ball((0, -.4, .87), (.2, .07, .135), dark, "chest", 16, 10, p=5)
    p.ball((0, -.415, .87), (.175, .07, .11), "d9dadd", "chest", 16, 10, p=5)
    for i, c in enumerate(("ff4b3a", "ffc23a", "35c98f")):
        p.ball((-.1 + i * .072, -.485, .915), .026, c, "chest", 10, 6, mat="glow")
    p.ball((.0, -.483, .835), (.12, .012, .03), "8fe3ff", "chest", 12, 6, p=5, mat="glow")
    for s in (-1, 1):
        p.rod([(s * .16, -.42, .8), (s * .27, -.42, .72), (s * .38, -.28, .78), (s * .4, -.1, .9), (s * .36, .15, .95), (s * .28, .36, .95)], .032, accent if s > 0 else grey, spine_w, 8)
    patch(p, "1f5fbf", "f4f4f2", .27, 1.06)
    if pack:
        p.ball((0, .5, .84), (.33, .19, .37), white, "chest", 18, 12, p=5)
        p.ball((0, .56, .84), (.23, .155, .27), "dcdde0", "chest", 16, 10, p=5)
        for s in (-1, 1):
            p.rings([(.5, s * .29, .55, .06, .06), (.53, s * .29, .55, .1, .1), (1.1, s * .29, .55, .1, .1), (1.15, s * .29, .55, .06, .06)], lambda j, i: rgb(accent) if j in (0, 2) else rgb(white), "chest", 14)
        p.ball((0, .715, .95), (.1, .02, .03), "ffb25a", "chest", 12, 6, p=4, mat="glow")
        p.ball((0, .71, .76), (.15, .02, .09), dark, "chest", 12, 6, p=5)


def helmet(p, white="f4f3ef", accent="ff7a1f", dark="2a2d36"):
    """A round helmet, open at the front behind a clear dome. Drawn outwards from the middle of the opening, so its rim is a clean line."""
    at, R, N, M = Vector((0, 0, 1.74)), (.735, .71, .665), 44, 16

    def on(phi, k, grow=1.0, pw=2.15):
        """phi goes round the opening; k is 0 at its middle, 1 at the rim and 2 at the back of the head."""
        up = min(1, max(0, (math.sin(phi) + .6) / 1.2))   # lower at the brow, without a step at the sides
        rim = .98 - .1 * abs(math.sin(phi)) ** 2 - .06 * up * up * (3 - 2 * up)
        th = rim * k if k <= 1 else rim + (math.pi - rim) * (k - 1)
        d = Vector((math.sin(th) * math.cos(phi), -math.cos(th), math.sin(th) * math.sin(phi) - .02))
        q = sum(abs(d[i] / R[i]) ** pw for i in range(3)) ** (-1 / pw) * grow
        return at + d * q

    def skin_(k0, k1, m, grow, c, mat, flip=False, bottom=None):
        vs = [on(TAU * i / N, k0 + (k1 - k0) * j / m, grow) for j in range(m + 1) for i in range(N)]
        fs = []
        for j_ in range(m):
            for i_ in range(N):
                a, b = j_ * N + i_, j_ * N + (i_ + 1) % N
                fs.append((a, b, b + N, a + N) if flip else (a, a + N, b + N, b))
        col = rgb(c)
        p.add(vs, fs, lambda i, f, v: [shade(rgb(bottom) if bottom and v[k].z < 1.2 else col, .9 + .1 * min(1, max(0, (v[k].z - 1.1) / 1.3))) for k in f], "head", mat)
    skin_(1, 2, M, 1, white, "soft", bottom=dark)
    skin_(1, 1.9, 10, .95, "4a4e5a", "soft", flip=True)
    p.rod([on(TAU * i / 48, 1, .99) for i in range(49)], .05, accent, "head", 10, ring=(0, 1, 0))
    p.rod([on(TAU * i / 48, 1.09, 1.0) for i in range(49)], .03, "8c919b", "head", 8, ring=(0, 1, 0))
    skin_(0.001, 1, 10, 1.0, "ffffff", "visor")
    for s in (-1, 1):
        p.rings([(s * .68, 0, 1.7, .17, .17), (s * .74, 0, 1.7, .19, .19), (s * .79, 0, 1.7, .15, .15)], "8c919b", "head", 18, axis="x")
        p.ball((s * .79, 0, 1.7), (.03, .09, .09), accent, "head", 12, 8)
    p.rod([(.69, .05, 1.86), (.74, .1, 2.15), (.76, .14, 2.32)], [.02, .015, .012], "8c919b", "head", 6)
    p.ball((.76, .14, 2.35), .045, "ff5a3a", "head", 10, 7, mat="glow")
    p.rings([(1.13, 0, .0, .38, .37), (1.17, 0, .0, .45, .43), (1.22, 0, .0, .47, .45)], "8c919b", "head", 28)


# ------------------------------------------------------------------ visitors from elsewhere

def alien_head(p, kind, skin, dark, light):
    """Four relatives: soft big heads on the same small body."""
    c = skin
    if kind == "stalks":     # eyes on stalks, a wide smile
        p.ball((0, 0, 1.6), (.56, .5, .42), c, "head", 26, 16, p=2.3)
        for s in (-1, 1):
            p.rod([(s * .22, -.05, 1.9), (s * .27, -.08, 2.12), (s * .3, -.1, 2.24)], [.11, .08, .1], c, "head", 12)
            p.ball((s * .31, -.12, 2.34), .2, "f7f6ee", "head", 18, 12, mat="shine", dark=.9)
            p.ball((s * .31, -.24, 2.35), (.11, .09, .12), "0b0d12", "head", 14, 10, mat="shine")
            p.ball((s * .27, -.32, 2.39), .028, "ffffff", "head", 8, 6, mat="glow")
        p.rod([(-.3, -.42, 1.56), (-.15, -.49, 1.47), (0, -.51, 1.44), (.15, -.49, 1.47), (.3, -.42, 1.56)], .024, dark, "head", 8)
        for x, z in ((-.4, 1.66), (.4, 1.66)):
            p.ball((x, -.36, z), (.09, .04, .055), light, "head", 10, 6)
        for i in range(5):
            p.ball((-.3 + i * .15, .3 - abs(i - 2) * .03, 1.97 - abs(i - 2) * .04), .07, light, "head", 10, 7)
    if kind == "one":        # one great eye and a pair of fins
        p.ball((0, 0, 1.7), (.55, .5, .52), c, "head", 26, 18, p=2.4)
        p.ball((0, -.36, 1.74), (.29, .2, .29), "f7f6ee", "head", 22, 14, mat="shine", dark=.92)
        p.ball((0, -.51, 1.74), (.17, .07, .18), "3a7de0", "head", 18, 10, mat="shine")
        p.ball((0, -.555, 1.74), (.1, .04, .11), "0b0d12", "head", 14, 8, mat="shine")
        p.ball((-.06, -.59, 1.8), .03, "ffffff", "head", 8, 6, mat="glow")
        p.rod([(-.13, -.47, 1.36), (0, -.49, 1.33), (.13, -.47, 1.36)], .022, dark, "head", 8)
        for s in (-1, 1):
            p.ball((s * .6, .04, 1.78), (.16, .05, .24), light, "head", 12, 10, rot=(0, s * .5, 0))
            p.ball((s * .72, .04, 1.6), (.12, .045, .14), c, "head", 12, 8, rot=(0, s * 1.0, 0))
        p.rod([(0, .02, 2.18), (.02, 0, 2.36), (.1, -.05, 2.48)], [.05, .035, .03], c, "head", 8)
        p.ball((.13, -.07, 2.53), .075, "ffe27a", "head", 12, 8, mat="glow")
    if kind == "tendrils":   # four eyes and soft tendrils for hair
        p.ball((0, 0, 1.68), (.53, .49, .5), c, "head", 26, 18, p=2.3)
        for x, z, r in ((-.2, 1.62, .14), (.2, 1.62, .14), (-.13, 1.88, .085), (.13, 1.88, .085)):
            p.ball((x, -.415 + (z - 1.6) * .1, z), (r, r * .6, r * 1.2), "0b0d12", "head", 16, 12, mat="shine")
            p.ball((x - r * .3, -.415 + (z - 1.6) * .1 - r * .58, z + r * .5), r * .22, "ffffff", "head", 8, 6, mat="glow")
        p.rod([(-.1, -.475, 1.38), (0, -.485, 1.36), (.1, -.475, 1.38)], .02, dark, "head", 8)
        for i in range(9):
            a = math.pi * (.06 + .88 * i / 8)
            x, y = math.cos(a) * .42, math.sin(a) * .34 + .06
            p.rod([(x, y, 1.98), (x * 1.3, y * 1.35, 2.02), (x * 1.42, y * 1.5, 1.8), (x * 1.36, y * 1.42, 1.5), (x * 1.5, y * 1.5, 1.32)], [.09, .1, .09, .07, .035], light if i % 2 else c, "head", 10)
    if kind == "sprout":     # a pear-shaped head with two leafy feelers
        p.ball((0, 0, 1.58), (.55, .5, .4), c, "head", 26, 16, p=2.3)
        p.ball((0, .02, 1.88), (.42, .4, .34), c, "head", 22, 14, dark=.95)
        for s in (-1, 1):
            p.ball((s * .22, -.42, 1.66), (.15, .09, .19), "0b0d12", "head", 18, 12, rot=(0, s * -.25, s * .2), mat="shine")
            p.ball((s * .22 - .05, -.51, 1.74), .035, "ffffff", "head", 8, 6, mat="glow")
            p.rod([(s * .14, 0, 2.15), (s * .2, -.02, 2.36), (s * .34, -.04, 2.5)], [.05, .035, .03], c, "head", 8)
            p.ball((s * .43, -.05, 2.54), (.15, .05, .085), light, "head", 12, 8, rot=(0, s * -.3, 0))
            p.ball((s * .41, -.36, 1.48), (.075, .04, .05), "ff9fb0", "head", 10, 6)
        p.rod([(-.12, -.475, 1.44), (0, -.5, 1.4), (.12, -.475, 1.44)], .022, dark, "head", 8)
    for i, (x, y, z) in enumerate(((.36, .28, 1.9), (-.3, .36, 1.78), (.1, .46, 1.72), (-.4, .2, 1.95))):
        if kind not in ("tendrils",):
            p.ball((x, y, z - (.1 if kind == "stalks" else 0)), (.07, .06, .07), light, "head", 10, 7)


# ------------------------------------------------------------------ everybody

SK = {"a": "b9784e", "b": "9c623e", "c": "c98d62", "d": "7e4e30"}
BASE = {"eyes": "120e0d", "hair": "1d1613", "shoe_top": .15, "scarf": "main", "belt": "main2", "cuff": "sleeve", "hand": "skin", "fore": "skin", "main2": None}


def who(head, body, arms, extra=None, h=1.62, **k):
    look = dict(BASE)
    look.update(k)
    look["skin"] = SK.get(look.get("skin", "a"), look.get("skin", "a"))
    look.setdefault("sleeve", look["main"])
    look.setdefault("trim", look["main"])
    look.setdefault("pants", "3a3f4c")
    look.setdefault("boot", "2a2320")
    if look["main2"] is None:
        look["main2"] = "%02x%02x%02x" % tuple(int(int(look["main"].lstrip("#")[i:i + 2], 16) * .72) for i in (0, 2, 4))
    return {"head": head, "body": body, "arms": arms, "extra": extra, "h": h, "look": look}


PEOPLE = {
    # the ship
    "captain": who("Mage", "Mage", "Mage", lambda p: (cap(p, "f3f1ea", "16213a", "f2b93b"), epaulettes(p, "f2b93b"), patch(p, "f2b93b", "16213a")), main="1f3560", trim="f2b93b", belt="16213a", pants="16213a", boot="111318", skin="c"),
    "sailor": who("Ranger", "Ranger", "Mage", lambda p: (headphones(p, "ff7a1f"), patch(p, "f4f4f2", "1f5fbf")), main="e07a2c", scarf="2a2d36", pants="b85f1f", cuff="2a2d36", skin="b"),
    "mechanic": who("Rogue", "Rogue", "Mage", lambda p: (patch(p, "f4f4f2", "ff7a1f"), rucksack(p, "50555f", "2a2d36")), main="3f8f8a", scarf="f4c13a", belt="2a2d36", pants="2f6f6b", cuff="2a2d36", skin="a"),
    # the library
    "keeper": who("Barbarian", "Mage", "Mage", lambda p: (wizard_hat(p, "3b2468", "c79a4a"), grey_beard(p)), main="3b2468", trim="c79a4a", belt="c79a4a", hair="e4e0d8", pants="241640", boot="3a2a1c", skin="a", h=1.62),
    "scholar": who("Mage", "Mage", "Mage", lambda p: (bun(p, "b9b4aa", None, (0, .42, 2.02), .24), glasses(p, "c79a4a")), main="1f5a52", trim="d9c184", belt="7a4a2a", hair="b9b4aa", pants="16403b", skin="b", h=1.58),
    "pupil": who("Rogue", "Rogue", "Mage", lambda p: (braids(p, "1d1613", "d8342c"), collar(p, "ffffff", "8a1f2a"), rucksack(p, "8a3a24", "5e2417")), main="f4f2ec", scarf="f4f2ec", belt="1f2f55", pants="f4f2ec", boot="20202a", shoe_top=.1, skin="c", h=1.3),
    # Colombo
    "cook": who("Mage", "Ranger", "Ranger", lambda p: (sarong(p, "9a1a3e", "f2c14e", "ffe9a0", check=False), apron(p, "f6efe0", "d9782a"), bun(p, "1d1613", "fff8ee", (0, .5, 1.86))), main="9a1a3e", scarf="9a1a3e", pants="skin", boot="skin", skin="b"),
    "vendor": who("Barbarian", "Ranger", "Ranger", lambda p: (apron(p, "f4f1ea", "b3271d"), sarong(p, "2e64c2", "102e6a", "eaf0fa"), p.rings([(1.95, 0, .0, .55, .53), (2.1, 0, .0, .56, .54), (2.12, 0, .0, .6, .58), (2.24, 0, .0, .66, .63), (2.34, 0, .02, .6, .58), (2.4, 0, .03, .3, .3)], lambda j, i: shade(rgb("f8f6f0"), 1 if j < 1 else .88 + .12 * (i % 2)), "head", 26)), main="f4f1ea", scarf="b3271d", hair="1d1613", pants="skin", boot="skin", skin="b"),
    "driver": who("Ranger", "Ranger", "Ranger", lambda p: (sarong(p, "2f7f4b", "123e24", "f0cf72"),), main="e8b23a", scarf="c23a24", pants="skin", boot="skin", skin="d"),
    "walker": who("Rogue", "Rogue", "Mage", lambda p: (sash(p, "2f9f96", "f2c14e"), sarong(p, "2f9f96", "f2c14e", "ffe9a0", check=False)), main="7a1f4a", scarf="7a1f4a", belt="7a1f4a", pants="skin", boot="c79a4a", shoe_top=.08, skin="a"),
    "officer": who("Knight", "Knight", "Mage", lambda p: (cap(p, "b99b62", "1a1c22", "e6e8ec"), epaulettes(p, "1a1c22"), p.rod([(-.02, -.38, .98), (-.12, -.4, .9), (-.22, -.35, 1.05)], .018, "f4f4f2", "chest", 6)), main="c2a56c", trim="c2a56c", belt="1a1c22", pants="a88b54", boot="15161b", skin="b", h=1.68),
    "commuter": who("Mage", "Mage", "Mage", lambda p: (satchel(p, "8a4a2a", "5e2f1a"),), main="e2618f", trim="ffd9e4", belt="b83e6c", pants="2a2f45", boot="20202a", skin="a"),
    "fisher": who("Barbarian", "Barbarian", "Barbarian", lambda p: (straw(p), sarong(p, "c22a2e", "5e0e16", "f7e3be")), main="b9793a", sleeve="skin", hair="cfc9be", pants="skin", boot="skin", cuff="skin", skin="d"),
    "guide": who("Knight", "Knight", "Mage", lambda p: (straw(p, "e9dcc0", "2a4a7a", .8), satchel(p, "7a5230", "5a3a20")), main="4f7a4a", trim="4f7a4a", belt="7a5230", pants="cbb68a", boot="5a3a20", skin="b"),
    "student": who("Ranger", "Ranger", "Ranger", lambda p: (rucksack(p, "2f5f8a", "1b3a5a"), headphones(p, "e23d3d"),), main="e8e4da", scarf="e23d3d", pants="35507c", boot="e8e4da", skin="b", h=1.56),
    "boy": who("Knight", "Knight", "Ranger", lambda p: (curls(p, n=60), ), main="2f7fd0", trim="2f7fd0", belt="2f7fd0", hair="1d1613", pants="skin", boot="skin", skin="a", h=1.22),
    # the ice
    "archivist": who("Rogue", "Rogue", "Mage", lambda p: (woolly(p, "c8442c", "f1e6d2"),), main="b9402c", scarf="f1e6d2", belt="6a2418", pants="4a3a34", cuff="f1e6d2", hand="2a2d36", boot="3a2a22", skin="c"),
    "climber": who("Barbarian", "Knight", "Mage", lambda p: (woolly(p, "2f5f8a", "e9b44c"), rucksack(p, "e07a2c", "2a2d36", "e9b44c")), main="2f5f8a", trim="e9b44c", belt="2a2d36", hair="1d1613", pants="2a3444", cuff="e9b44c", hand="2a2d36", boot="4a3626", skin="b", h=1.68),
    # the clouds
    "curator": who("Mage", "Mage", "Mage", lambda p: (glasses(p, "d8342c"), bun(p, "1d1613", None, (0, .3, 2.2), .22)), main="22242d", trim="c79a4a", belt="c79a4a", pants="22242d", boot="8a1f2a", skin="c"),
    "pilot": who("Ranger", "Ranger", "Mage", lambda p: (p.ball((0, .03, 1.92), (.6, .58, .42), "7a4a2a", "head", 26, 14, keep=lambda u: u.z > -.45 and not (u.y < -.35 and u.z < .3)), [(p.torus((s * .21, -.52, 2.06), .14, .035, "c79a4a", "head", 18, 8, rot=(math.pi / 2 - .3, 0, 0)), p.ball((s * .21, -.53, 2.06), (.125, .04, .125), "8fd0ea", "head", 14, 8, rot=(-.3, 0, 0), mat="shine")) for s in (-1, 1)]), main="a86a3a", scarf="f4f1ea", pants="5a4632", cuff="f1e6d2", boot="3a2a1c", skin="b"),
    "painter": who("Rogue", "Rogue", "Ranger", lambda p: (beret(p, "d8342c"), apron(p, "e9e2d0", "8a7a5a"), [p.ball((x, -.425, z), (.045, .015, .04), c, spine_w, 8, 6) for x, z, c in ((-.15, .8, "2f7fd0"), (.1, .7, "f2c14e"), (.2, .9, "d8342c"), (-.05, .58, "35a86a"))]), main="f4f1ea", scarf="f4f1ea", belt="f4f1ea", pants="3f5f8a", boot="8a4a2a", skin="a"),
    # the red field
    "engineer": who("Barbarian", "Knight", "Mage", lambda p: (hardhat(p), p.torus((0, .0, .8), .375, .03, "f5f0d0", "spine", 26, 6, squash=.93), p.torus((0, .0, .94), .352, .03, "f5f0d0", "chest", 26, 6, squash=.9)), main="ff8a1f", trim="ff8a1f", belt="2a2d36", hair="1d1613", pants="35507c", cuff="2a2d36", boot="6a4326", skin="d", h=1.66),
}

ALIENS = {
    "vikk": ("stalks", "e08a5a", "6a2a1a", "f6c06a", who("Knight", "Ranger", "Ranger", lambda p: (p.rod([(-.2, -.2, 1.2), (-.12, -.38, .95), (.12, -.38, .95), (.2, -.2, 1.2)], .02, "2a2320", "chest", 6), p.ball((0, -.43, .9), (.13, .07, .09), "2a2d36", "chest", 12, 8, p=5), p.ball((0, -.5, .9), (.06, .05, .06), "8fd0ea", "chest", 12, 8, mat="shine"), satchel(p, "7a5230", "5a3a20")), main="35b0c9", scarf="35b0c9", pants="f1e6c8", boot="8a5a34", skin="e08a5a", h=1.58)),
    "blip": ("one", "6f8fe0", "22306a", "b6c8ff", who("Knight", "Mage", "Mage", lambda p: (p.torus((0, 0, 1.2), .33, .09, "d8342c", "chest", 24, 8, squash=.92), p.ball((-.16, -.38, 1.0), (.09, .05, .2), "d8342c", "chest", 10, 8, p=3)), main="22242d", trim="6f7480", belt="22242d", pants="22242d", boot="15161b", skin="6f8fe0", h=1.62)),
    "zuri": ("tendrils", "9a7ae0", "3a2468", "d7a8ff", who("Knight", "Rogue", "Mage", lambda p: (headphones(p, "f4f4f2", "2a2d36", .62, 1.66), patch(p, "7dffb0", "2a2d36")), main="e9e6f4", scarf="3a2468", belt="3a2468", pants="cfc9e4", cuff="3a2468", boot="3a2468", skin="9a7ae0", h=1.6)),
    "ooru": ("sprout", "74c69a", "1f5a42", "c8f08a", who("Knight", "Ranger", "Ranger", lambda p: (rucksack(p, "f2b23a", "b8781f", "e8e4da"),), main="f4c9d6", scarf="f07a9a", pants="3f5f8a", boot="f4f1ea", skin="74c69a", h=1.5)),
}


def make(name, rig):
    """Builds one person on the rig. Returns the objects."""
    p, parts, h = Piece(), [], None
    if name == "spaceman":
        look = who("Barbarian", "Barbarian", "Barbarian", main="ffffff", hair="17110f", skin="b")["look"]
        parts.append(part("Barbarian", "Head", look))
        curls(p, r=.13)
        suit(p)
        hp = Piece()
        helmet(hp)
        h = 1.72 / 2.2 * 2.2 / 2.42 * 1.0
        scale = 1.66 / 2.26
    else:
        kind = None
        if name in ALIENS:
            kind, c, d, l, spec = ALIENS[name]
            alien_head(p, kind, c, d, l)
        else:
            spec = PEOPLE[name]
            parts.append(part(spec["head"], "Head", spec["look"]))
        for w in ("Body",):
            parts.append(part(spec["body"], w, spec["look"]))
        if name in PEOPLE and spec["head"] in ("Knight", "Mage", "Rogue"):
            smile(p, parts[0])
        if spec["body"] == "Ranger":  # what was under the belt that came off
            m = rgb(spec["look"]["main"])
            p.rings([(.47, 0, .0, .36, .325), (.5, 0, .0, .378, .342), (.6, 0, .0, .385, .35), (.7, 0, .0, .372, .336), (.73, 0, .0, .35, .315)], shade(m, .9), spine_w, 28)
        for w in ("ArmLeft", "ArmRight"):
            parts.append(part(spec["arms"], w, spec["look"]))
        for w in ("LegLeft", "LegRight"):
            parts.append(part("Rogue", w, spec["look"]))
        if spec["extra"]:
            spec["extra"](p)
        scale = spec["h"] / 2.2
    if p.v:
        parts.append(p.build("made"))
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    me = parts[0]
    me.name = me.data.name = name
    tidy(me)
    me.parent = rig
    me.modifiers.new("Armature", "ARMATURE").object = rig
    out = [me]
    if name == "spaceman":
        ho = hp.build("helmet")
        tidy(ho)
        ho.vertex_groups.clear()
        # its origin sits in the middle of the helmet, on the head bone
        mid = Vector((0, 0, 1.74))
        ho.data.transform(Matrix.Translation(-mid))
        ho.parent = rig
        ho.parent_type = "BONE"
        ho.parent_bone = "head"
        bpy.context.view_layer.update()
        ho.matrix_world = rig.matrix_world @ Matrix.Translation(mid)
        out.append(ho)
    rig.scale = (scale,) * 3
    tris = sum(len(q.vertices) - 2 for o in out for q in o.data.polygons)
    print("MADE", name, "tris", tris, "mats", [m.name for m in me.data.materials])
    return out


def tidy(o):
    """One slot per material."""
    me = o.data
    names = [m.name for m in me.materials]
    uniq = list(dict.fromkeys(names))
    idx = [uniq.index(names[p.material_index]) for p in me.polygons]
    me.materials.clear()
    for n in uniq:
        me.materials.append(bpy.data.materials[n])
    for p, i in zip(me.polygons, idx):
        p.material_index = i
    me.color_attributes.active_color_index = [a.name for a in me.color_attributes].index("Color")
    me.color_attributes.render_color_index = me.color_attributes.active_color_index


def new_rig():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(KAY, "Barbarian.glb"))
    new = [o for o in bpy.data.objects if o not in before]
    rig = next(o for o in new if o.type == "ARMATURE")
    for o in new:
        if o is not rig:
            bpy.data.objects.remove(o, do_unlink=True)
    rig.name = "rig"
    return rig


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    everyone = ["spaceman", *PEOPLE, *ALIENS]
    names = everyone if WHAT == "all" else [n for n in WHAT.split(",") if n in everyone]
    if WHAT in ("all", "moves") and not LOOK:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import moves
        moves.export(new_rig(), ANIMS, OUT)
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
        cols = 7
        for i, n in enumerate(names):
            for back in ((0, 1) if len(names) <= 4 else (0,)):
                rig = new_rig()
                make(n, rig)
                for b, z in (("upperarm.l", 1), ("upperarm.r", -1)):
                    rig.pose.bones[b].rotation_mode = "XYZ"
                    rig.pose.bones[b].rotation_euler = (math.radians(0), 0, math.radians(-58 * z) if False else 0)
                k = i * 2 + back if len(names) <= 4 else i
                rig.location = ((k % cols) * 1.5, 0, -(k // cols) * 2.35)
                rig.rotation_mode = "XYZ"
                rig.rotation_euler = (0, 0, .4 + math.pi * back)
        n = len(names) * (2 if len(names) <= 4 else 1)
        rows = (n - 1) // cols + 1
        c = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
        s.collection.objects.link(c)
        s.camera = c
        c.data.type = "ORTHO"
        width = min(n, cols) * 1.5
        s.render.resolution_x, s.render.resolution_y = int(width * 190), int(rows * 2.35 * 190)
        c.data.ortho_scale = max(width, rows * 2.35)
        c.location = (width / 2 - .75, -30, 1.0 - (rows - 1) * 2.35 / 2 + 6)
        c.rotation_euler = (math.pi / 2 - .19, 0, 0)
        s.render.filepath = os.path.join(OUT, "look.png")
        bpy.ops.render.render(write_still=True)
    else:
        for n in names:
            rig = new_rig()
            obs = make(n, rig)
            bpy.ops.object.select_all(action="DESELECT")
            for o in [rig, *obs]:
                o.select_set(True)
            bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, n + ".glb"), export_format="GLB", use_selection=True, export_animations=False, export_yup=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_tangents=False)
            for o in [*obs, rig]:
                bpy.data.objects.remove(o, do_unlink=True)
