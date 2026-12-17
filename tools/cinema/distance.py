"""Bake distant, optically diffuse tissue to tiny illumination maps in Blender 4.3."""

import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

directory, width, samples = sys.argv[sys.argv.index("--") + 1 :]
root = Path(directory)
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = "CYCLES"
s.cycles.samples = int(samples)
s.cycles.use_denoising = False
s.cycles.max_bounces = 1
s.cycles.sample_clamp_direct = 4
s.cycles.sample_clamp_indirect = 1.2
s.render.resolution_x = int(width)
s.render.resolution_y = int(width) // 2
s.render.resolution_percentage = 100
s.render.image_settings.file_format = "WEBP"
s.render.image_settings.color_mode = "RGB"
s.render.image_settings.quality = 91
s.view_settings.view_transform = "AgX"
s.world = bpy.data.worlds.new("Suspension")
s.world.use_nodes = True
s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.038, 0.124, 0.16, 1)

bpy.ops.object.camera_add(location=(0, 0, 0))
camera = s.camera = bpy.context.object
camera.data.type = "PANO"
camera.data.panorama_type = "EQUIRECTANGULAR"
camera.data.dof.use_dof = True
camera.data.dof.focus_distance = 1.96
camera.data.dof.aperture_fstop = 0.56

for pos, diam, power, color in [
    ((-5, 6, 3.5), 5, 1500, (1, 0.81, 0.58)),
    ((5, 2, -4), 3.5, 930, (0.34, 0.77, 1)),
    ((-3, 4, -6), 2, 2300, (1, 0.64, 0.35)),
    ((3, -3, 1), 4, 295, (0.49, 0.77, 1)),
]:
    bpy.ops.object.light_add(type="AREA", location=pos)
    lamp = bpy.context.object
    lamp.rotation_euler = (-Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    lamp.data.energy = power
    lamp.data.shape = "DISK"
    lamp.data.size = diam
    lamp.data.color = color
    lamp.visible_camera = False


def material(c):
    m = bpy.data.materials.new("Tissue")
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*c, 1)
    bsdf.inputs["Roughness"].default_value = 0.39
    return m


palette = [
    material(c)
    for c in [
        (0.69, 0.33, 0.16),
        (0.44, 0.253, 0.14),
        (0.46, 0.31, 0.145),
        (0.62, 0.365, 0.29),
        (0.57, 0.36, 0.26),
        (0.51, 0.311, 0.17),
        (0.38, 0.067, 0.037),
        (0.66, 0.36, 0.16),
        (0.69, 0.675, 0.55),
    ]
]

for name in ("cortex", "myelin"):
    points, faces, colors = [], [], []
    with (root / (name + ".raw")).open("rb") as f:
        offset = 0
        for _ in range(np.fromfile(f, dtype=np.uint32, count=1)[0]):
            n, m = np.fromfile(f, dtype=np.uint32, count=2)
            points.append(np.fromfile(f, dtype=np.float32, count=n).reshape(-1, 3))
            faces.append(np.fromfile(f, dtype=np.uint32, count=m).reshape(-1, 3) + offset)
            colors.append(np.fromfile(f, dtype=np.uint8, count=int(m) // 3))
            offset += len(points[-1])
    g = bpy.data.meshes.new(name)
    g.from_pydata(np.concatenate(points).tolist(), [], np.concatenate(faces).tolist())
    for mat in palette:
        g.materials.append(mat)
    g.polygons.foreach_set("use_smooth", np.ones(len(g.polygons), np.bool_))
    g.polygons.foreach_set("material_index", np.concatenate(colors).astype(np.int32))
    g.update()
    cells = []
    # Only optically distant structures are rendered here. Rotate the
    # populations independently of the close, live geometry in the player.
    for i, rotation in enumerate([(0.24, 0.98, 0.12), (-0.26, -1.74, 0.39), (0.75, 2.32, -0.31)]):
        if name == "myelin" and i == 2:
            break
        cell = bpy.data.objects.new(name, g)
        cell.scale = (2.47 + i * 1.16,) * 3
        cell.rotation_euler = rotation
        s.collection.objects.link(cell)
        cells.append(cell)
    s.render.filepath = str(root / (name + ".webp"))
    bpy.ops.render.render(write_still=True)
    for ob in cells:
        bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.meshes.remove(g)
