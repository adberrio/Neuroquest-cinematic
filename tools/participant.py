"""Render an original adult observer in controlled poses, using a CC0 base.
Run with Blender as described in docs/data.md. Only the portrait, hand and
costume are constructed. No study participant images or movements are used.
"""

import sys
import hashlib
import math
import random
from pathlib import Path
import bpy
from mathutils import Vector, Euler
from math import cos, sin, pi, radians

source, outdir, *frames = sys.argv[sys.argv.index("--") + 1 :]
assert (
    hashlib.sha256(Path(source).read_bytes()).hexdigest()
    == "8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c"
)
random.seed(5047)
rand = random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 38
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 2
scene.render.resolution_x = 304
scene.render.resolution_y = 416
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.world = bpy.data.worlds.new("Night")
scene.world.use_nodes = True
scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value = (0.006, 0.0055, 0.005, 1.0)
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"


def material(name, color, rough=0.47, grain=0, emission=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes
    p = n.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1.0)
    p.inputs["Roughness"].default_value = rough
    if grain:
        noise = n.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = grain
        bump = n.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.31
        bump.inputs["Distance"].default_value = 0.014
        m.node_tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        m.node_tree.links.new(bump.outputs["Normal"], p.inputs["Normal"])
    if emission:
        p.inputs["Emission Color"].default_value = (*color, 1)
        p.inputs["Emission Strength"].default_value = emission
    return m


skin = material("Warm clay", (0.272, 0.118, 0.062), 0.56, 150)
hair = material("Umber", (0.036, 0.017, 0.012), 0.42, 160)
black = material("Pupil", (0.003, 0.0015, 0.001), 0.4)
iris = material("Iris", (0.095, 0.043, 0.021), 0.21)
white = material("Sclera", (0.4, 0.32, 0.236), 0.32)
cloth = material("Indigo knit", (0.024, 0.035, 0.048), 0.79, 65)
keyboard = material("Response pad", (0.079, 0.066, 0.061), 0.54)
amber = material("Contact", (1, 0.56, 0.16), 0.45, emission=2.9)


def group(name, location):
    ob = bpy.data.objects.new(name, None)
    scene.collection.objects.link(ob)
    ob.location = location
    return ob


def assign(ob, mat, parent=None):
    ob.data.materials.append(mat)
    if parent:
        ob.parent = parent
        ob.matrix_parent_inverse = parent.matrix_world.inverted()
    if hasattr(ob.data, "polygons"):
        for f in ob.data.polygons:
            f.use_smooth = True
    return ob


def mesh(name, V, F, mat, parent=None, sub=1):
    geom = bpy.data.meshes.new(name)
    geom.from_pydata(V, [], F)
    geom.update()
    obj = bpy.data.objects.new(name, geom)
    scene.collection.objects.link(obj)
    if sub:
        obj.modifiers.new("Silhouette", "SUBSURF").render_levels = sub
    return assign(obj, mat, parent)


def sphere(pt, r, mat, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=44, ring_count=28, location=pt)
    ob = bpy.context.object
    ob.scale = r
    return assign(ob, mat, parent)


def cuboid(pt, r, mat, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=2, location=pt)
    obj = bpy.context.object
    obj.scale = r
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bevel = obj.modifiers.new("Round", "BEVEL")
    bevel.width = 0.027
    bevel.segments = 4
    return assign(obj, mat, parent)


def curves(name, rows, width, mat, parent=None):
    g = bpy.data.curves.new(name, "CURVE")
    g.dimensions = "3D"
    g.bevel_resolution = 1
    g.bevel_depth = width
    g.resolution_u = 4
    for pts in rows:
        line = g.splines.new("BEZIER")
        line.bezier_points.add(len(pts) - 1)
        for i, (point, p) in enumerate(zip(line.bezier_points, pts)):
            point.co = p
            point.radius = 0.08 + 0.92 * max(0, sin(pi * i / (len(pts) - 1))) ** 0.42
            point.handle_left_type = point.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, g)
    scene.collection.objects.link(obj)
    return assign(obj, mat, parent)


# Convert the source's Y-up coordinates to a Z-up portrait with forward +X.
vs = []
faces = []
part = None
for line in Path(source).read_text().splitlines():
    if line.startswith("g "):
        part = line.split()[1]
    if line.startswith("v "):
        x, y, z = map(float, line.split()[1:])
        vs.append(Vector((z, x, y)))
    if line.startswith("f ") and part == "body":
        faces.append([int(v.split("/")[0]) - 1 for v in line.split()[1:]])


def excerpt(name, accept, transform, mat, parent):
    f = [q for q in faces if all(accept(*vs[i]) for i in q)]
    ids = sorted(set(sum(f, [])))
    remap = {i: k for k, i in enumerate(ids)}
    return mesh(
        name, [transform(vs[i]) for i in ids], [[remap[i] for i in q] for q in f], mat, parent, 2
    )


neck = group("Look", (0.18, 0, 6.07))
wrist = group("Press", (1.215, -0.97, 4.65))
bpy.context.view_layer.update()
excerpt("Portrait", lambda x, y, z: z > 5.89 and (abs(y) < 0.58 or z > 6.38), lambda p: p, skin, neck)
eyeNodes = []
for sign in (-1, 1):
    origin = (1.245, sign * 0.308, 7.284)
    gaze = group("Gaze", origin)
    gaze.parent = neck
    gaze.matrix_parent_inverse = neck.matrix_world.inverted()
    bpy.context.view_layer.update()
    eyeNodes.append(gaze)
    sphere(origin, (0.161, 0.161, 0.161), white, gaze)
    sphere((1.397, origin[1], 7.284), (0.014, 0.064, 0.064), iris, gaze)
    sphere((1.409, origin[1], 7.284), (0.006, 0.03, 0.03), black, gaze)
    if sign < 0:
        curves(
            "Brow",
            [
                [
                    (1.489, sign * 0.117, 7.441),
                    (1.444, sign * 0.295, 7.489),
                    (1.325, sign * 0.465, 7.504),
                    (1.18, sign * 0.58, 7.452),
                ]
            ],
            0.039,
            hair,
            neck,
        )
    curves(
        "Lid",
        [
            [
                (1.405, sign * 0.178, 7.268),
                (1.425, sign * 0.29, 7.345),
                (1.371, sign * 0.392, 7.332),
                (1.321, sign * 0.49, 7.28),
            ]
        ],
        0.011,
        hair,
        neck,
    )


# Swept hair from a fitted cap to a low tie at the nape.
def scalp(a, t, extra=0):
    limit = 1.97 - 0.865 * math.cos(a) - 0.23 * math.exp(-((math.cos(a) / 0.24) ** 2))
    polar = limit * t
    return Vector(
        (
            0.485 + (1.086 + extra) * math.cos(a) * sin(polar),
            (0.825 + extra) * sin(a) * sin(polar),
            7.49 + (1.11 + extra) * cos(polar),
        )
    )


N = 80
cap = [scalp(i * 2 * pi / N, k / 26) for k in range(27) for i in range(N)]
mesh(
    "Hair",
    cap,
    [
        (k * N + i, k * N + (i + 1) % N, (k + 1) * N + (i + 1) % N, (k + 1) * N + i)
        for k in range(26)
        for i in range(N)
    ],
    hair,
    neck,
)
sphere((-0.61, 0, 7.42), (0.465, 0.493, 0.487), hair, neck)
for sign in (-1, 1):
    rows = []
    for i in range(280):
        a = rand(0.01, 2.43)
        extra = rand(0.004, 0.051) if i > 9 else rand(0.04, 0.11)
        start = rand(0.935, 1.02)
        pts = []
        for j in range(10):
            u = j / 9
            angle = a + (3.02 - a) * u**1.42
            v = start * (1 - u) + u * 0.67 - 0.15 * sin(pi * u)
            pts.append(scalp(sign * angle, v, extra * sin(pi * u) + rand(-0.003, 0.003)))
        rows.append(pts)
    curves("Hair locks", rows, 0.007, hair, neck)
    curves(
        "Temple",
        [
            [
                (1.085, 0.557 * sign, 7.915),
                (0.864, 0.759 * sign, 7.62),
                (0.65, 0.78 * sign, 7.37),
                (0.541, 0.77 * sign, 6.984),
            ]
        ],
        0.05,
        hair,
        neck,
    )
# High collar and shoulders
sphere((-0.39, 0, 4.13), (1.34, 1.98, 1.55), cloth)
sphere((-0.38, -1.38, 4.29), (0.95, 0.874, 1.52), cloth)
levels = [
    (4.03, 0.71, 1.89),
    (4.55, 0.855, 2.0),
    (4.97, 0.862, 1.91),
    (5.28, 0.79, 1.84),
    (5.52, 0.769, 1.56),
    (5.73, 0.723, 1.24),
    (5.81, 0.715, 0.885),
    (5.9, 0.665, 0.727),
    (6.04, 0.628, 0.714),
    (6.1, 0.626, 0.69),
    (6.13, 0.608, 0.676),
    (6.1, 0.572, 0.652),
    (6.01, 0.539, 0.6),
]
collar = [
    (
        0.149 + rx * cos(i * pi / 32),
        ry * sin(i * pi / 32),
        z + 0.039 * sin(i * pi / 16) + 0.031 * cos(i * pi / 8),
    )
    for z, rx, ry in levels
    for i in range(64)
]
mesh(
    "Collar",
    collar,
    [
        (k * 64 + i, k * 64 + (i + 1) % 64, (k + 1) * 64 + (i + 1) % 64, (k + 1) * 64 + i)
        for i in range(64)
        for k in range(len(levels) - 1)
    ],
    cloth,
)


# Pose a separate crop of the right hand at a response key.
def place_hand(p):
    a = p - Vector((1.757, -4.312, 2.452))
    q = Euler((radians(-54), radians(-14), radians(26))).to_matrix() @ a * 0.89
    q.z -= 0.5 * max(0, q.x - 0.92) ** 1.2
    return wrist.location + q


excerpt("Response hand", lambda x, y, z: y < -3.83 and z < 3.12, place_hand, skin, wrist)
sphere((0.11, -0.97, 4.49), (1.34, 0.401, 0.409), cloth)
cuboid((1.8, -1.22, 3.917), (1.56, 0.93, 0.08), keyboard)
buttons = []
for i in range(4):
    buttons.append(cuboid((2.52, -1.81 + i * 0.396, 4.084), (0.278, 0.171, 0.093), keyboard))


def aim(ob, at):
    ob.rotation_euler = (Vector(at) - ob.location).to_track_quat("-Z", "Y").to_euler()


def area(pt, target, color, power, size):
    bpy.ops.object.light_add(type="AREA", location=pt)
    ob = bpy.context.object
    ob.data.color = color
    ob.data.energy = power
    ob.data.shape = "DISK"
    ob.data.size = size
    aim(ob, target)
    return ob


area((4.05, 1.85, 7.7), (1, 0, 6.5), (1, 0.73, 0.48), 414, 3.1)
area((2.8, -4.6, 8), (0.62, 0, 6.9), (1, 0.82, 0.68), 29, 4)
area((-3.2, 2.1, 10.18), (0, 0, 6.7), (0.98, 0.81, 0.67), 365, 2.4)
area((3.9, 0.7, 4.82), (1.55, -1.4, 4.0), (1, 0.78, 0.53), 56, 1.7)
bpy.ops.object.camera_add(location=(4.55, -16.5, 8.81))
camera = bpy.context.object
camera.data.type = "ORTHO"
camera.data.ortho_scale = 5.91
aim(camera, (0.982, 0, 6.213))
scene.camera = camera
for frame in frames or ["0"]:
    i = int(frame)
    f = min(i / 17, 1.0)
    press = max(0, min(1, (i - 17) / 7))
    neck.rotation_euler = (0.002, radians(0.8 + f * 7), radians(-1.5 - 4 * f))
    for e in eyeNodes:
        e.rotation_euler = (0, radians(-4 + f * 14), radians(-3 + f * 4))
    wrist.rotation_euler.y = radians(press * 7.5)
    for n in (buttons[1],):
        n.location.z = 4.084 - 0.04 * press
        n.data.materials[0] = amber if press > 0.92 else keyboard
    scene.render.filepath = str(Path(outdir) / ("pose-%02d.png" % i))
    bpy.ops.render.render(write_still=True)
