"""Original botanical illustration for the opening metaphor, Blender 4.3.
Run: blender -b -t 2 -P tools/branches.py -- /absolute/output/branches.webp
No anatomical data are constructed by this script.
"""

import bpy
import random
import math
import sys
from mathutils import Vector

random.seed(756438)
r = random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 2
scene.render.resolution_x = 1856
scene.render.resolution_y = 1152
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 96
scene.render.filepath = sys.argv[-1]
scene.world = bpy.data.worlds.new("Dusky sky")
scene.world.use_nodes = True
sky = scene.world.node_tree.nodes.get("Background")
sky.inputs["Color"].default_value = (0.019, 0.02, 0.023, 1)
sky.inputs["Strength"].default_value = 0.28
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"

coords = []
faces = []
UP = Vector((0, 0, 1))


def pipe(points, radii, count, swirl):
    previous = None
    for i, (p, rad) in enumerate(zip(points, radii)):
        tangent = (points[min(i + 1, len(points) - 1)] - points[max(0, i - 1)]).normalized()
        u = (
            tangent.cross(Vector((0, 1, 0))).normalized()
            if previous is None
            else (previous - previous.dot(tangent) * tangent).normalized()
        )
        v = tangent.cross(u).normalized()
        idx = len(coords)
        for j in range(count):
            a = j * math.tau / count
            w = rad * (1 + 0.06 * math.cos(5 * a + swirl + i * 0.2) + r(-0.03, 0.03))
            coords.append(tuple(p + w * (math.cos(a) * u + math.sin(a) * v)))
            if i > 0:
                k = (j + 1) % count
                faces.append((idx + j - count, idx + k - count, idx + k, idx + j))
        previous = u


def grow(start, dirv, length, rad, level, side):
    d = dirv.normalized()
    points = [start.copy()]
    radii = [rad * 1.07]
    steps = 7 if level > 2 else 5
    for i in range(steps):
        breeze = Vector((r(-1, 1), r(-1, 1) * 0.72, r(-0.6, 1)))
        d = (d + breeze * r(0.07, 0.22) + UP * 0.018).normalized()
        points.append(points[-1] + d * length / steps * r(0.83, 1.22))
        radii.append(rad * (1 - (0.48 if level else 0.91) * (i + 1) / steps))
    pipe(points, radii, 12 if level >= 6 else 7 if level >= 4 else 4, r(0, 6.3))
    if not level:
        return
    branches = (
        [steps, steps - 2, rint(1, steps - 2)]
        if level >= 4 or r(0, 1) < 0.42
        else [steps, rint(2, steps - 1)]
    )
    for k, j in enumerate(branches):
        sign = side if k % 2 else -side
        dv = (points[j] - points[j - 1]).normalized()
        xz = Vector((dv.z, 0, -dv.x))
        angle = r(0.10, 0.41) if k == 0 else r(0.45, 1.16)
        vec = dv * math.cos(angle) + math.sin(angle) * sign * xz
        vec.y += r(-0.64, 0.64)
        vec.z += r(0.03, 0.21)
        if level < 3:
            vec.z += 0.09
        grow(
            points[j] - 0.33 * radii[j] * dv,
            vec,
            length * r(0.65, 0.82) * (0.84 if k > 1 else 1),
            radii[j] * r(0.73, 1.02),
            level - 1,
            sign,
        )


rint = random.randint
pipe(
    [
        Vector(p)
        for p in (
            (0.22, 0, -2),
            (0.13, 0.08, -1.1),
            (0.01, 0, -0.35),
            (-0.08, 0, 0.35),
            (0, 0, 1),
            (-0.09, 0, 1.46),
            (0.14, 0.02, 2.05),
            (0.17, 0.07, 2.55),
            (0.48, 0, 3.0),
        )
    ],
    [0.5, 0.415, 0.37, 0.325, 0.292, 0.248, 0.215, 0.163, 0.1],
    20,
    0,
)
for i, (pos, d, le, th, side) in enumerate(
    [
        ((0.01, 0, 0.67), (-1.4, -0.35, 0.68), 1.96, 0.18, -1),
        ((0, 0, 1.04), (1.36, 0.3, 0.62), 1.98, 0.19, 1),
        ((-0.08, 0, 1.4), (-0.8, 0.25, 1.0), 1.76, 0.197, -1),
        ((0.07, 0, 1.8), (0.32, 0.85, 1.17), 1.53, 0.133, 1),
        ((0.14, 0, 2.1), (-0.37, -0.3, 1.38), 1.6, 0.15, -1),
        ((0.17, 0, 2.4), (1.26, -0.43, 1.23), 1.63, 0.13, 1),
        ((0.41, 0, 2.9), (0.12, -0.15, 1.47), 1.39, 0.116, -1),
        ((-0.08, 0, 0.43), (0.6, -0.85, 0.66), 1.52, 0.09, 1),
    ]
):
    grow(Vector(pos), Vector(d), le, th, 6, side)
m = bpy.data.meshes.new("Winter tree")
m.from_pydata(coords, [], faces)
m.update()
tree = bpy.data.objects.new("Branches", m)
scene.collection.objects.link(tree)
for poly in m.polygons:
    poly.use_smooth = True


def mat(name):
    a = bpy.data.materials.new(name)
    a.use_nodes = True
    return a, a.node_tree.nodes, a.node_tree.links


bark, n, links = mat("Chestnut bark")
tree.data.materials.append(bark)
p = n.get("Principled BSDF")
p.inputs["Base Color"].default_value = (0.074, 0.037, 0.016, 1)
p.inputs["Roughness"].default_value = 0.72
tex = n.new("ShaderNodeTexNoise")
tex.inputs["Scale"].default_value = 19
tex.inputs["Detail"].default_value = 4
uv = n.new("ShaderNodeTexCoord")
v = n.new("ShaderNodeVectorMath")
v.operation = "MULTIPLY"
v.inputs[1].default_value = (1, 1, 0.28)
bump = n.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.65
bump.inputs["Distance"].default_value = 0.068
links.new(uv.outputs["Object"], v.inputs[0])
links.new(v.outputs[0], tex.inputs[0])
links.new(tex.outputs["Fac"], bump.inputs["Height"])
links.new(bump.outputs[0], p.inputs["Normal"])

bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 10, 4), rotation=(math.pi / 2, 0, 0))
bg, n, links = mat("Evening mist")
bpy.context.object.data.materials.append(bg)
coord = n.new("ShaderNodeTexCoord")
v = n.new("ShaderNodeVectorMath")
v.operation = "DISTANCE"
v.inputs[1].default_value = (0.42, 0.51, 0.0)
links.new(coord.outputs["UV"], v.inputs[0])
cloud = n.new("ShaderNodeTexNoise")
cloud.inputs["Scale"].default_value = 5
cloud.inputs["Detail"].default_value = 5
links.new(coord.outputs["UV"], cloud.inputs[0])
add = n.new("ShaderNodeMath")
add.operation = "MULTIPLY_ADD"
add.inputs[1].default_value = 0.2
links.new(cloud.outputs["Fac"], add.inputs[0])
links.new(v.outputs["Value"], add.inputs[2])
ramp = n.new("ShaderNodeValToRGB")
ramp.color_ramp.interpolation = "EASE"
a, b = ramp.color_ramp.elements
a.position = 0.08
a.color = (1.32, 0.83, 0.46, 1)
b.position = 0.54
b.color = (0.004, 0.004, 0.005, 1)
x = ramp.color_ramp.elements.new(0.29)
x.color = (0.29, 0.162, 0.072, 1)
links.new(add.outputs[0], ramp.inputs["Fac"])
e = n.new("ShaderNodeEmission")
links.new(ramp.outputs["Color"], e.inputs["Color"])
links.new(e.outputs["Emission"], n.get("Material Output").inputs["Surface"])
bpy.context.object.visible_diffuse = False


def aim(ob, look):
    ob.rotation_euler = (Vector(look) - ob.location).to_track_quat("-Z", "Y").to_euler()


bpy.ops.object.light_add(type="AREA", location=(-5, 3, 6))
sun = bpy.context.object
sun.data.energy = 1100
sun.data.shape = "DISK"
sun.data.size = 3
sun.data.color = (1, 0.76, 0.46)
aim(sun, (0, 0, 3))
bpy.ops.object.light_add(type="AREA", location=(4, -3, 8))
fill = bpy.context.object
fill.data.energy = 170
fill.data.size = 4
fill.data.color = (1, 0.76, 0.56)
aim(fill, (0, 0, 3))
bpy.ops.object.camera_add(location=(0.12, -10, 0.78))
cam = bpy.context.object
cam.data.lens = 40
cam.data.dof.use_dof = True
cam.data.dof.focus_distance = 10.27
cam.data.dof.aperture_fstop = 0.8
aim(cam, (0, 0, 3.31))
scene.camera = cam
print("Tree vertices", len(coords))
bpy.ops.render.render(write_still=True)
