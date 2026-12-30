"""
Writes the ski moves (or `rug`, sitting on the carpet, `idles` or `meals`) on their own, on the skeleton of a finished person, so the big packs are not needed.

    node art/plain.mjs public/world/m/p/spaceman.glb <folder>/spaceman.glb
    blender -b --factory-startup -P art/skis.py -- <folder>/spaceman.glb <folder>/skis.glb [skis | rug | idles | meals]
    node art/join.mjs <folder>/skis.glb
"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import moves  # noqa: E402

SRC, OUT, WHAT = (sys.argv[sys.argv.index("--") + 1:] + ["skis"])[:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = 30
bpy.ops.import_scene.gltf(filepath=SRC)
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
for o in [o for o in bpy.data.objects if o is not rig]:
    bpy.data.objects.remove(o, do_unlink=True)
t = moves.targets(rig)
acts = getattr(moves, WHAT)(rig, t)
moves.free(rig, t)
moves.write(rig, acts, OUT)
