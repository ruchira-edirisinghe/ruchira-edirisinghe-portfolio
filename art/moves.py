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

    out += skis(rig, t) + rug(rig, t) + idles(rig, t) + meals(rig, t)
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
    """Sitting on a flying carpet with both legs out in front, side by side: hands on the thighs, or holding on to the front edge when it runs fast."""
    out = []
    add = lambda *a: out.append(clip(rig, t, *a))  # noqa: E731
    both = lambda x, y, z: {"l": (x, y, z), "r": (-x, y, z)}  # noqa: E731
    feet = both(.17, -.66, .13)
    toes = both(0, 0, 0)

    def sit(f, k, lean=4., hand=(.42, -.36, .34), nod=0.):
        b = math.sin(k * TAU)
        pose(rig, t, f, lean=lean + 1.5 * b, hips=(0, .06, -.27 + .006 * b), head=(nod - b, 0, 0), hand=both(hand[0], hand[1], hand[2] + .012 * b), foot=feet, toes=toes, knee=both(.2, -.5, 1.6), elbow=both(1.1, .4, .5))
    add("Rug", 70, sit)
    add("RugFast", 40, lambda f, k: sit(f, k, 24, (.34, -.62, .24), -6))
    return out


def both(x, y, z):
    """The same place for the left and the right."""
    return {"l": (x, y, z), "r": (-x, y, z)}


def wave_(k, n=1, p=0.):
    return math.sin(k * TAU * n + p)


# the finished people are this much smaller than their skeleton: the places for the hands below are in metres
SMALL = .7345
REST = {s: tuple(c * SMALL for c in HANG[s]) for s in HANG}


def metres(hand):
    return {s: tuple(c / SMALL for c in hand[s]) for s in hand}


# where the arm is told to bend for its elbow to hang down and back, well under the helmet
DROP = both(0, -1.4, -1)


def idles(rig, t):
    """
    What the visitor does when left alone. The helmet is half a metre across every way and the arms are short, so no
    hand goes higher than the shoulders unless it is well out to the side, and none is ever led to the head.
    """
    out = []
    add = lambda *a: out.append(clip(rig, t, *a))  # noqa: E731
    env = lambda k, a=.14: ease(k / a) * (1 - ease((k - 1 + a) / a))  # noqa: E731
    fold = lambda e, h: {s: mix(REST[s], h[s], e) for s in ("l", "r")}  # noqa: E731

    def look(f, k):
        q = wave_(k) * (1 - .3 * abs(wave_(k, 2)))
        pose(rig, t, f, twist=14 * q, turn=4 * q, hips=(.015 * q, 0, -.01), head=(-4 * abs(q), 34 * q, 5 * q))
    add("Look", 120, look)

    def stretch(f, k):
        e, b = env(k, .22), wave_(k, 2)
        up = ease(k / .3) * (1 - ease((k - .72) / .28))
        pose(rig, t, f, lean=-10 * up, twist=16 * b * e, roll=5 * b * e, hips=(0, 0, .02 * up), head=(-6 * up, 6 * b * e, 0), hand=metres(fold(up, both(.56, .07, .83))), elbow=DROP)
    add("Stretch", 110, stretch)

    def check(f, k):
        # the left forearm comes up in front, and the right hand taps at the panel on it
        e = env(k, .16)
        tap = max(0, wave_(k, 7)) * e if .22 < k < .72 else 0
        pose(rig, t, f, lean=5 * e, twist=-5 * e, roll=2 * e, head=(8 * e, 6 * e, 4 * wave_(k, 1) * e),
             hand=metres({"l": mix(REST["l"], (.2, -.31, .6), e), "r": mix(REST["r"], (-.14, -.32 - .02 * tap, .7 - .035 * tap), e)}), elbow=DROP)
    add("Check", 120, check)

    def kick(f, k):
        # a pebble by the right boot: back, through, and a look where it went
        back, go = ease((k - .16) / .16) * (1 - ease((k - .34) / .1)), ease((k - .34) / .1) * (1 - ease((k - .56) / .22))
        w = ease(k / .16) * (1 - ease((k - .8) / .2))
        pose(rig, t, f, lean=6 * back - 7 * go, roll=5 * w, hips=(.05 * w, 0, -.012 * w), head=(9 * (1 - ease((k - .4) / .1)) * w - 4 * go, -8 * w, 0),
             hand=metres({"l": mix(REST["l"], (.48, -.1 - .12 * back, .74), w), "r": mix(REST["r"], (-.48, .02 + .1 * go, .72), w)}), foot={"l": STAND["l"], "r": (-.17, .24 * back - .3 * go, .145 + .09 * back + .11 * go)}, toes={"r": (-14 * go + 16 * back, 0, 0)}, elbow=DROP)
    add("Kick", 100, kick)

    def dance(f, k):
        e = env(k, .1)
        b, h = wave_(k, 4), abs(wave_(k, 4))
        pose(rig, t, f, lean=3 * e, twist=13 * b * e, roll=-6 * b * e, hips=(.06 * b * e, 0, (-.04 + .035 * h) * e), head=(4 * wave_(k, 8) * e, 9 * wave_(k, 2) * e, 7 * b * e),
             hand=metres({"l": mix(REST["l"], (.42, -.24, .64 + .15 * b), e), "r": mix(REST["r"], (-.42, -.24, .64 - .15 * b), e)}),
             foot={"l": (.19, 0, .145 + .06 * max(0, -b) * e), "r": (-.19, 0, .145 + .06 * max(0, b) * e)}, elbow=DROP)
    add("Dance", 150, dance)

    def juggle(f, k):
        # the hands go round in small circles, half a turn apart; what they throw is drawn by the page
        e = env(k, .1)
        c = lambda p: (.05 * math.cos(k * TAU * 6 + p), .05 * math.sin(k * TAU * 6 + p))  # noqa: E731
        l, r = c(0), c(math.pi)
        pose(rig, t, f, lean=2 * e, twist=3 * wave_(k, 6) * e, hips=(.012 * wave_(k, 3) * e, 0, -.02 * e), head=(-6 * e, 5 * wave_(k, 6) * e, 0),
             hand=metres({"l": mix(REST["l"], (.33 + l[0], -.27, .58 + l[1]), e), "r": mix(REST["r"], (-.33 - r[0], -.27, .58 + r[1]), e)}), elbow=DROP)
    add("Juggle", 180, juggle)

    def rock(f, k):
        # hands on the hips, heel to toe
        e, b = env(k, .16), wave_(k, 3)
        pose(rig, t, f, lean=3 * b * e, hips=(0, -.02 * b * e, .012 * abs(b) * e), head=(-5 * e, 16 * wave_(k) * e, 5 * wave_(k, 1, 1.) * e), hand=metres(fold(e, both(.44, .0, .5))), elbow=both(1.4, .5, .62), toes=both(5 * b * e, 0, 0))
    add("Rock", 130, rock)

    def jog(f, k):
        e = env(k, .1)
        b = wave_(k, 6)
        lift = lambda q: .13 * max(0, q) * e  # noqa: E731
        pose(rig, t, f, lean=5 * e, twist=9 * b * e, hips=(0, 0, .02 * abs(b) * e - .015 * e), head=(0, -4 * b * e, 0), hand=metres({"l": mix(REST["l"], (.38, -.08 - .17 * b, .6 + .05 * b), e), "r": mix(REST["r"], (-.38, -.08 + .17 * b, .6 - .05 * b), e)}),
             foot={"l": (.17, -.05 * max(0, -b) * e, .145 + lift(-b)), "r": (-.17, -.05 * max(0, b) * e, .145 + lift(b))}, elbow=DROP)
    add("Jog", 130, jog)

    def guitar(f, k):
        e = env(k, .1)
        s, n = wave_(k, 8), wave_(k, 2)
        pose(rig, t, f, lean=(3 + 3 * abs(wave_(k, 4))) * e, twist=(-10 + 5 * n) * e, roll=4 * n * e, hips=(.03 * n * e, 0, (-.045 + .02 * abs(wave_(k, 4))) * e), head=(5 * wave_(k, 8) * e, -8 * e, 6 * n * e),
             hand=metres({"l": mix(REST["l"], (.5, -.24 - .03 * n, .74 + .02 * n), e), "r": mix(REST["r"], (-.2, -.35, .5 + .07 * s), e)}), foot={"l": (.22, -.05 * e, .145), "r": (-.2, .05 * e, .145 + .03 * max(0, wave_(k, 4)) * e)}, elbow=DROP)
    add("Guitar", 150, guitar)

    def hail(f, k):
        # a wave that fits a helmet: the arm is held out to the side, straight, and it is the whole arm that waves
        e, w = env(k, .16), wave_(k, 4)
        pose(rig, t, f, lean=-2 * e, roll=5 * e + 1.5 * w * e, twist=-4 * e, head=(-3 * e, -5 * e, (4 + 2 * w) * e), hand=metres({"l": REST["l"], "r": mix(REST["r"], (-.555 + .01 * w, -.04, .9 + .06 * w), e)}), elbow=DROP, wrist={"r": (0, 0, 16 * w * e)})
    add("Hail", 80, hail)

    def balance(f, k):
        # on one leg, very nearly over, and a quick hop back
        e = env(k, .16)
        b = wave_(k, 3) * (.35 + .65 * k)
        pose(rig, t, f, roll=7 * b * e, lean=2 * e, hips=(-.09 * e, 0, -.01 * e), head=(2 * e, 0, -6 * b * e), hand=metres({"l": mix(REST["l"], (.55, .02, .76 + .1 * b), e), "r": mix(REST["r"], (-.55, .02, .76 - .1 * b), e)}), foot={"l": (.17, -.14 * e, .145 + .15 * e), "r": (-.15, 0, .145)}, elbow=DROP)
    add("Balance", 130, balance)

    # the same on a board, on skis and on the carpet, without letting go of any of them
    def ride(f, k, sway, arm):
        e, b = env(k, .16), wave_(k)
        q = wave_(k, sway)
        pose(rig, t, f, lean=10, hips=(-.01 + .02 * q * e, .03, -.11 - .03 * abs(q) * e), twist=26 - 12 * b * e, head=(4, 48 - 44 * max(0, b) * e, 4 * q * e), roll=(3 + 4 * arm) * q * e,
             hand={"l": (.6, -.2, .82 + arm * .1 * q * e), "r": (-.56, .02, .78 - arm * .1 * q * e)}, foot={"l": (.36, .0, .145), "r": (-.34, .02, .145)}, elbow={"l": (.7, .6, .5), "r": (-.7, .7, .5)})
    add("RideLook", 120, lambda f, k: ride(f, k, 2, .25))
    add("RideSway", 110, lambda f, k: ride(f, k, 4, 1))

    def skis_(f, k):
        e, b = env(k, .16), wave_(k)
        pose(rig, t, f, lean=7, twist=10 * b * e, hips=(.03 * wave_(k, 2) * e, .02, -.035 - .03 * abs(wave_(k, 4)) * e), head=(2, 30 * b * e, 0), hand=both(.56, -.32, .8), foot=both(.22, .0, .145), elbow=both(1., .3, .8))
    add("SkiLook", 120, skis_)

    def sit(f, k):
        e, b = env(k, .16), wave_(k)
        pose(rig, t, f, lean=4 - 7 * e, twist=8 * b * e, hips=(0, .06, -.27), head=(-5 * e, 30 * b * e, 5 * wave_(k, 2) * e), hand=both(.42, -.36, .34), foot=both(.17, -.66, .13), toes={"l": (12 * wave_(k, 4) * e, 0, 0), "r": (-12 * wave_(k, 4) * e, 0, 0)}, knee=both(.2, -.5, 1.6), elbow=both(1.1, .4, .5))
    add("RugLook", 120, sit)
    return out


def meals(rig, t):
    """The latch at the collar, after which the helmet flies by itself, and the ways to eat and drink. Hands stop at the chin."""
    out = []
    add = lambda *a: out.append(clip(rig, t, *a))  # noqa: E731

    def off(f, k):
        a, b, c = ease(k / .26), ease((k - .36) / .22), ease((k - .72) / .28)
        latch, wide = both(.21, -.29, .6), both(.5, -.14, .7)
        pose(rig, t, f, lean=5 * a * (1 - b) - 5 * b * (1 - c), hips=(0, 0, -.02 * a * (1 - b)), head=(5 * a * (1 - b) - 9 * b * (1 - c), 12 * b * (1 - c), 0),
             hand=metres({s: mix(mix(mix(REST[s], latch[s], a), wide[s], b), REST[s], c) for s in ("l", "r")}), elbow=DROP)
    add("HelmetOff", 40, off)
    add("HelmetOn", 40, lambda f, k: off(f, 1 - k))

    # on the way up and down the hands swing a little further out, round the beard
    swing = lambda v, u: (v[0], v[1] - .035 * math.sin(u * math.pi), v[2])  # noqa: E731
    low, chin = both(.16, -.32, .62), both(.15, -.385, .875)

    def drink(f, k):
        # the cup in the right hand, the left one under it
        a = ease(k / .1) * (1 - ease((k - .93) / .07))
        up = max(ease((k - .16) / .1) * (1 - ease((k - .42) / .08)), ease((k - .56) / .09) * (1 - ease((k - .8) / .08)))
        joy = ease((k - .86) / .05) * (1 - ease((k - .93) / .07))
        pose(rig, t, f, lean=-6 * up + 3 * joy, hips=(0, 0, -.012 + .012 * wave_(k, 3)), head=(-9 * up + 6 * joy * wave_(k, 8), 0, 5 * joy), hand=metres({s: mix(REST[s], swing(mix(low[s], chin[s], up), up), a) for s in ("l", "r")}), elbow=DROP)
    add("Drink", 150, drink)

    bites = (.13, .36, .59)

    def eat(f, k):
        a = ease(k / .09) * (1 - ease((k - .82) / .08))
        up = max(ease((k - b) / .06) * (1 - ease((k - b - .09) / .06)) for b in bites)
        chew = max((ease((k - b - .1) / .03) * (1 - ease((k - b - .21) / .03)) for b in bites))
        joy = ease((k - .84) / .05) * (1 - ease((k - .95) / .05))
        pose(rig, t, f, lean=5 * up - 4 * joy, hips=(.015 * wave_(k, 3), 0, -.012 - .02 * joy * abs(wave_(k, 12))), roll=3 * wave_(k, 3) * chew, head=(-4 * up + 3 * chew * wave_(k, 26) - 5 * joy, 7 * chew * wave_(k, 3), 5 * joy * wave_(k, 12)),
             hand=metres({s: mix(mix(REST[s], swing(mix(low[s], both(.16, -.41, .872)[s], up), up), a), both(.46, -.2, .72)[s], joy) for s in ("l", "r")}), elbow=DROP)
    add("Eat", 170, eat)

    def scoop(f, k):
        # a box in the left hand; the right one digs in it and comes up
        a = ease(k / .09) * (1 - ease((k - .84) / .08))
        up = max(ease((k - b) / .07) * (1 - ease((k - b - .1) / .06)) for b in bites)
        dig = max(math.sin(min(1, max(0, (k - b + .08) / .08)) * math.pi) for b in bites)
        chew = max((ease((k - b - .11) / .03) * (1 - ease((k - b - .21) / .03)) for b in bites))
        joy = ease((k - .86) / .05) * (1 - ease((k - .95) / .05))
        box, over = (.23, -.33, .55), (-.19, -.32, .7)
        r = mix(mix(over, (-.16, -.33, .64), dig), (-.18, -.36, .85), up)
        pose(rig, t, f, lean=4 * dig + 3 * up - 4 * joy, hips=(.012 * wave_(k, 3), 0, -.012 - .02 * joy * abs(wave_(k, 12))), head=(6 * dig * (1 - up) - 4 * up + 3 * chew * wave_(k, 26) - 5 * joy, 6 * chew * wave_(k, 3), 5 * joy * wave_(k, 12)),
             hand=metres({"l": mix(REST["l"], box, a), "r": mix(REST["r"], r, a)}), elbow=DROP)
    add("Scoop", 170, scoop)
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
