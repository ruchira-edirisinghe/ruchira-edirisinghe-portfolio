"""
The moves everybody shares: a choice from KayKit Character Animations (CC0), and the ones made here with the hands
and feet led by targets and then written down as plain turns of the bones.

    called by people.py
"""
import math
import os

import bpy
from mathutils import Euler

TAU = math.tau
LIBRARY = {
    "Idle": ("General", "Idle_A"), "IdleB": ("General", "Idle_B"), "Use": ("General", "Interact"),
    "Cheer": ("Simulation", "Cheering"), "Wave": ("Simulation", "Waving"), "Sit": ("Simulation", "Sit_Floor_Idle"), "Chair": ("Simulation", "Sit_Chair_Idle"),
    "Walk": ("MovementBasic", "Walking_A"), "Stroll": ("MovementBasic", "Walking_C"), "Run": ("MovementBasic", "Running_A"),
    "Air": ("MovementBasic", "Jump_Idle"), "Cook": ("Tools", "Working_A"), "Fish": ("Tools", "Fishing_Idle"), "Pick": ("General", "PickUp"),
}


def targets(rig):
    t = {}
    for n in ("hand.l", "hand.r", "foot.l", "foot.r", "elbow.l", "elbow.r", "knee.l", "knee.r"):
        e = bpy.data.objects.new(n, None)
        bpy.context.scene.collection.objects.link(e)
        e.parent = rig
        t[n] = e
    for s in ("l", "r"):
        for bone, goal, pole in (("lowerarm.", "hand.", "elbow."), ("lowerleg.", "foot.", "knee.")):
            c = rig.pose.bones[bone + s].constraints.new("IK")
            c.target, c.chain_count, c.pole_target, c.pole_angle = t[goal + s], 2, t[pole + s], math.radians(-90)
        # soles stay level whatever the leg does
        e = bpy.data.objects.new("sole." + s, None)
        bpy.context.scene.collection.objects.link(e)
        e.matrix_world = rig.matrix_world @ rig.data.bones["foot." + s].matrix_local
        t["sole." + s] = e
        c = rig.pose.bones["foot." + s].constraints.new("COPY_ROTATION")
        c.target = e
    return t


HANG = {"l": (.42, -.06, .62), "r": (-.42, -.06, .62)}
STAND = {"l": (.17, .0, .145), "r": (-.17, .0, .145)}


def mix(a, b, k):
    return tuple(x + (y - x) * k for x, y in zip(a, b))


def ease(k):
    k = min(1, max(0, k))
    return k * k * (3 - 2 * k)


def pose(rig, t, f, lean=0., twist=0., roll=0., hips=(0, 0, 0), turn=0., hand=None, foot=None, head=(0, 0, 0), wrist=None, toes=None, elbow=None, knee=None):
    """One key. Degrees; +lean goes forwards, head is (nod, look to the left, tilt)."""
    pb = rig.pose.bones

    def rot(b, x=0., y=0., z=0.):
        pb[b].rotation_mode = "QUATERNION"
        pb[b].rotation_quaternion = Euler((math.radians(x), math.radians(y), math.radians(z))).to_quaternion()
        pb[b].keyframe_insert("rotation_quaternion", frame=f)
    pb["hips"].location = (hips[0], hips[2], -hips[1])
    pb["hips"].keyframe_insert("location", frame=f)
    rot("hips", lean * .3, turn, roll * .3)
    rot("spine", lean * .4, twist * .5, roll * .35)
    rot("chest", lean * .3, twist * .5, roll * .35)
    rot("head", head[0] - lean * .7, head[1], head[2] - roll * .6)
    w = wrist or {}
    for s in ("l", "r"):
        rot("hand." + s, *w.get(s, (0, 0, 0)))
        rot("foot." + s, *(toes or {}).get(s, (0, 0, 0)))
        x = 1 if s == "l" else -1
        for n, v in (("hand.", (hand or {}).get(s, HANG[s])), ("foot.", (foot or {}).get(s, STAND[s])), ("elbow.", (elbow or {}).get(s, (x * .9, .5, .7))), ("knee.", None)):
            if n == "knee.":
                q = (foot or {}).get(s, STAND[s])
                v = (knee or {}).get(s, (q[0] * 1.5, q[1] - 1, .35))
            t[n + s].location = v
            t[n + s].keyframe_insert("location", frame=f)


def clip(rig, t, name, frames, fn, step=1):
    rig.animation_data_create()
    act = bpy.data.actions.new(name + "_key")
    rig.animation_data.action = act
    for e in t.values():
        e.animation_data_create()
        e.animation_data.action = bpy.data.actions.new(name + e.name)
    for f in range(0, frames + 1, step):
        fn(f, f / frames)
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="POSE")
    for b in rig.pose.bones:
        b.select = True
    bpy.ops.nla.bake(frame_start=0, frame_end=frames, only_selected=True, visual_keying=True, clear_constraints=False, use_current_action=False, bake_types={"POSE"})
    bpy.ops.object.mode_set(mode="OBJECT")
    out = rig.animation_data.action
    out.name = name
    out.use_fake_user = True
    rig.animation_data.action = None
    for e in t.values():
        a = e.animation_data.action
        e.animation_data.action = None
        bpy.data.actions.remove(a)
    if act.name != out.name:
        bpy.data.actions.remove(act)
    return out


def made(rig):
    t = targets(rig)
    out = []
    add = lambda *a: out.append(clip(rig, t, *a))  # noqa: E731
    s1 = lambda k, n=1, p=0.: math.sin(k * TAU * n + p)  # noqa: E731

    def talk(f, k):
        a, b = max(0, s1(k)), max(0, s1(k, 1, math.pi))
        a, b = a ** .7, b ** .7
        pose(rig, t, f, lean=2 + 2 * s1(k, 2), twist=5 * s1(k), hips=(.012 * s1(k), 0, -.015 + .012 * s1(k, 4)), head=(3 * s1(k, 4), 6 * s1(k, 1, .5), 4 * s1(k, 2)),
             hand={"l": mix(HANG["l"], (.42 + .05 * s1(k, 4), -.42, .98 + .05 * s1(k, 4)), a), "r": mix(HANG["r"], (-.4 - .06 * s1(k, 4), -.44, 1.0 + .06 * s1(k, 4)), b)})
    add("Talk", 84, talk)

    def look(f, k):
        q = s1(k) * (1 - .3 * abs(s1(k, 2)))
        pose(rig, t, f, twist=14 * q, turn=4 * q, hips=(.015 * q, 0, -.01), head=(-4 * abs(q), 34 * q, 5 * q),
             hand={"l": HANG["l"], "r": mix(HANG["r"], (-.3, -.46, 1.5), ease(max(0, q) * 1.6))})
    add("Look", 120, look)

    # both hands to the helmet, up it goes, and under the left arm
    held = {"l": (.62, -.2, .78), "r": HANG["r"]}
    grip = {"l": (.56, -.22, 1.38), "r": (-.56, -.22, 1.38)}
    high = {"l": (.5, -.24, 1.72), "r": (-.5, -.24, 1.72)}

    def off(f, k):
        a, b, c = ease(k / .3), ease((k - .34) / .2), ease((k - .58) / .42)
        hand = {s: mix(mix(mix(HANG[s], grip[s], a), high[s], b), held[s], c) for s in ("l", "r")}
        pose(rig, t, f, lean=8 * a * (1 - b) - 6 * b * (1 - c), hips=(0, 0, -.05 * a * (1 - b) + .02 * b * (1 - c)), roll=-3 * c, head=(10 * a * (1 - b) - 8 * b * (1 - c), 0, 0), hand=hand)
    add("HelmetOff", 34, off)
    add("HelmetOn", 34, lambda f, k: off(f, 1 - k))

    # the cup comes up, three sips, and a happy breath out
    low, mouth = (-.36, -.42, .92), (-.13, -.6, 1.36)

    def drink(f, k):
        a = ease(k / .12)
        up = max(ease((k - .16) / .1) * (1 - ease((k - .42) / .08)), ease((k - .56) / .09) * (1 - ease((k - .8) / .08)))
        tip = up * (.8 + .2 * s1(k, 9))
        z = 1 - ease((k - .93) / .07)
        joy = ease((k - .86) / .05) * z
        pose(rig, t, f, lean=-7 * tip + 3 * joy, roll=-3, hips=(0, 0, -.012 + .012 * s1(k, 3)), head=(-15 * tip + 7 * joy * s1(k, 8), 0, 5 * joy),
             hand={"l": held["l"], "r": mix(HANG["r"], mix(low, mouth, up), a * z)}, wrist={"r": (0, 0, 0)}, elbow={"r": (-1.0, .1, .75), "l": (.9, .5, .7)})
    add("Drink", 150, drink)

    # standing across a board, left foot leading. The board points along +x
    def ride(f, k, crouch=.11, arms=0., sway=1.):
        b = s1(k)
        pose(rig, t, f, lean=10 + 60 * (crouch - .11), hips=(-.01, .03, -crouch + .012 * b * sway), twist=26, head=(4, 48, 0), roll=2 * b * sway,
             hand={"l": (.66, -.2, .86 + arms + .03 * b * sway), "r": (-.6, .02, .82 + arms - .03 * b * sway)}, foot={"l": (.36, .0, .145), "r": (-.34, .02, .145)}, elbow={"l": (.7, .6, .5), "r": (-.7, .7, .5)})
    add("Ride", 60, ride)
    add("Surf", 60, lambda f, k: ride(f, k, .2, .12, 1.8))
    add("Tuck", 40, lambda f, k: ride(f, k, .25, -.12, .8))

    def push(f, k):
        # the back foot comes off, kicks along the ground and is lifted home again
        a, b = ease(k / .22), ease((k - .72) / .28)
        sw = ease((k - .2) / .42)
        on = a * (1 - b)
        foot = mix((-.34, .02, .145), (.1 - .78 * sw, -.3, .06 + .16 * max(0, (k - .55) / .2 if k > .55 else (.2 - k) / .2 if k < .2 else 0)), on)
        ride_l = {"l": (.62, -.25 + .2 * on * (sw - .5), .84), "r": mix((-.6, .02, .82), (-.1 - .4 * sw, -.45, .8), on)}
        pose(rig, t, f, lean=12 + 8 * on, hips=(.1 * on, -.04 * on + .03, -.12 - .03 * on), twist=26 + 30 * on, turn=26 * on, head=(2, 48 - 34 * on, 0), hand=ride_l, foot={"l": (.32, .0, .145), "r": foot})
    add("Push", 30, push)

    def hop(f, k):
        a = ease(k / .25) * (1 - ease((k - .7) / .3))
        ride(f, .0, .2 + .06 * a, .4 * a, 0)
    add("Ollie", 20, hop)

    def float_(f, k):
        b, c = s1(k), s1(k, 1, 1.4)
        pose(rig, t, f, lean=6 + 5 * b, roll=4 * c, head=(-6, 8 * c, 4 * b), hand={"l": (.66, -.12, 1.0 + .12 * b), "r": (-.64, -.16, 1.02 + .12 * c)}, foot={"l": (.22, .1 + .08 * b, .2), "r": (-.2, .22 - .08 * c, .26)})
    add("Float", 110, float_)

    def paint(f, k):
        x, z = s1(k, 2), s1(k, 3, .7)
        pose(rig, t, f, lean=4, twist=5 * x, head=(2 + 3 * z, -5 + 5 * x, 5 * s1(k)), hand={"l": (.42, -.4, .84), "r": (-.24 + .16 * x, -.58, 1.12 + .12 * z)})
    add("Paint", 96, paint)

    def page(f, k):
        x = max(0, s1(k)) ** 3
        pose(rig, t, f, lean=5, head=(13, -5 * s1(k), 2), hand={"l": (.25, -.5, .9), "r": mix((-.25, -.5, .9), (-.02, -.54, 1.0), x)})
    add("Read", 120, page)

    out += skis(rig, t) + rug(rig, t)
    free(rig, t)
    return out


def free(rig, t):
    for e in t.values():
        bpy.data.objects.remove(e, do_unlink=True)
    for b in rig.pose.bones:
        for c in list(b.constraints):
            b.constraints.remove(c)


def skis(rig, t):
    """
    On two skis with a pole in each hand, facing the way they run. Ski and SkiTuck are not played but dialled:
    their first key is a full turn to the right, the middle runs straight and the last is a full turn to the left.
    SkiPush is dialled through one shove of both poles.
    """
    out = []
    add = lambda *a: out.append(clip(rig, t, *a))  # noqa: E731
    wide = {"l": (.22, .0, .145), "r": (-.22, .0, .145)}
    both = lambda x, y, z: {"l": (x, y, z), "r": (-x, y, z)}  # noqa: E731

    def stand(f, k):
        b = math.sin(k * TAU)
        pose(rig, t, f, lean=7 + 1.5 * b, hips=(0, .02, -.035 + .01 * b), head=(2 - 2 * b, 0, 0), hand=both(.6, -.36, .86 + .015 * b), foot=wide, elbow=both(1., .3, .8))
    add("SkiStand", 60, stand)

    def turn(f, k, lean, drop, x, y, z, out_=.12):
        c = k * 2 - 1
        q = abs(c)
        # hips into the turn, shoulders level, the outer hand forward and the inner one low
        hand = {"l": (x - .02 * c, y + .1 * c, z - .1 * c), "r": (-x - .02 * c, y - .1 * c, z + .1 * c)}
        pose(rig, t, f, lean=lean, hips=(out_ * c, .07 + .02 * q, -drop - .03 * q), roll=-13 * c, twist=-8 * c, head=(2, 20 * c, 3 * c), hand=hand,
             foot={"l": (.22, .03 * -c, .145), "r": (-.22, .03 * c, .145)}, elbow=both(1., .35, .75))
    add("Ski", 20, lambda f, k: turn(f, k, 22, .1, .6, -.36, .92))
    add("SkiTuck", 20, lambda f, k: turn(f, k, 46, .17, .26, -.66, .86, .1))

    def push(f, k):
        # up and forwards with both hands, then the whole body falls onto the poles
        up = ease(k / .24) * (1 - ease((k - .24) / .2))
        down = ease((k - .24) / .36) * (1 - ease((k - .68) / .32))
        hand = both(*mix(mix((.6, -.36, .92), (.44, -.6, 1.3), up), (.56, .3, .66), down))
        pose(rig, t, f, lean=20 - 12 * up + 26 * down, hips=(0, .05 + .06 * down, -.08 + .05 * up - .1 * down), head=(4 - 6 * down, 0, 0), hand=hand, foot=wide, elbow=both(1., .5, .9))
    add("SkiPush", 30, push)

    def hop(f, k):
        a = ease(k / .3) * (1 - ease((k - .72) / .28))
        pose(rig, t, f, lean=20 + 16 * a, hips=(0, .05, -.1 + .02 * a), head=(0, 0, 0), hand=both(.6 + .14 * a, -.3, .92 + .22 * a), foot={"l": (.22, .04 * a, .145 + .13 * a), "r": (-.22, .04 * a, .145 + .13 * a)}, elbow=both(1., .35, .75))
    add("SkiHop", 20, hop)
    return out


def rug(rig, t):
    """Cross-legged on a flying carpet: hands on the knees, or holding on to the front edge when it runs fast."""
    out = []
    add = lambda *a: out.append(clip(rig, t, *a))  # noqa: E731
    both = lambda x, y, z: {"l": (x, y, z), "r": (-x, y, z)}  # noqa: E731
    feet = {"l": (-.1, -.42, .12), "r": (.1, -.3, .1)}
    toes = {"l": (0, 0, -50), "r": (0, 0, 50)}

    def sit(f, k, lean=4., hand=(.42, -.36, .34), nod=0.):
        b = math.sin(k * TAU)
        pose(rig, t, f, lean=lean + 1.5 * b, hips=(0, .06, -.27 + .006 * b), head=(nod - b, 0, 0), hand=both(hand[0], hand[1], hand[2] + .012 * b), foot=feet, toes=toes, knee=both(1.3, -.5, .3), elbow=both(1.1, .4, .5))
    add("Rug", 70, sit)
    add("RugFast", 40, lambda f, k: sit(f, k, 24, (.34, -.62, .24), -6))
    return out


def library(anims):
    keep, files = [], {}
    for name, (lib, act) in LIBRARY.items():
        files.setdefault(lib, []).append((name, act))
    for lib, want in files.items():
        objs, acts = set(bpy.data.objects), set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=os.path.join(anims, f"Rig_Medium_{lib}.glb"))
        new = [a for a in bpy.data.actions if a not in acts]
        for name, act in want:
            a = next(x for x in new if x.name.split(".")[0] == act or x.name.startswith(act + "_"))
            a = a.copy()
            a.name = name
            a.use_fake_user = True
            keep.append(a)
        for o in [o for o in bpy.data.objects if o not in objs]:
            bpy.data.objects.remove(o, do_unlink=True)
        for a in new:
            bpy.data.actions.remove(a)
    return keep


def everything(rig, anims):
    return made(rig) + library(anims)


def use(rig, a):
    for b in rig.pose.bones:
        b.location, b.rotation_quaternion, b.scale = (0, 0, 0), (1, 0, 0, 0), (1, 1, 1)
    rig.animation_data_create()
    rig.animation_data.action = a
    if a.slots:
        rig.animation_data.action_slot = a.slots[0]


def export(rig, anims, out):
    write(rig, everything(rig, anims), os.path.join(out, "moves.glb"))


def write(rig, acts, path):
    rig.animation_data.action = None
    while rig.animation_data.nla_tracks:
        rig.animation_data.nla_tracks.remove(rig.animation_data.nla_tracks[0])
    for a in acts:
        tr = rig.animation_data.nla_tracks.new()
        tr.name = a.name
        st = tr.strips.new(a.name, int(a.frame_range[0]), a)
        if a.slots:
            st.action_slot = a.slots[0]
        tr.mute = True
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True, export_optimize_animation_size=True, export_yup=True)
    print("MOVES", [a.name for a in acts])
    bpy.data.objects.remove(rig, do_unlink=True)
