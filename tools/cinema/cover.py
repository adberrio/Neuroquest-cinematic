"""Render the menu specimen in Blender 4.3 using the V2 detail mesh from mesh.mjs."""

import sys
from pathlib import Path
import numpy as np
import bpy
from mathutils import Vector

raw, output, width, samples = sys.argv[sys.argv.index("--") + 1 :]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = int(samples)
scene.cycles.use_denoising = False
scene.cycles.adaptive_threshold = 0.017
scene.cycles.adaptive_min_samples = min(48, int(samples))
scene.cycles.max_bounces = 3
scene.cycles.sample_clamp_indirect = 2
scene.render.resolution_x = int(width)
scene.render.resolution_y = int(width) * 7 // 8
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = "WEBP" if output.endswith("webp") else "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.quality = 94
scene.world = bpy.data.worlds.new("Night")
scene.world.use_nodes = True
scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value = (
    0.006,
    0.008,
    0.013,
    1.0,
)
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"


def tissue(i):
    m = bpy.data.materials.new("Pia")
    m.use_nodes = True
    nodes, link = m.node_tree.nodes, m.node_tree.links.new
    surface = nodes.get("Principled BSDF")
    surface.inputs["Roughness"].default_value = 0.45
    surface.inputs["IOR"].default_value = 1.38
    surface.inputs["Subsurface Weight"].default_value = 0.17
    surface.inputs["Subsurface Scale"].default_value = 0.035
    surface.subsurface_method = "BURLEY"
    texcoord = nodes.new("ShaderNodeTexCoord")

    def noise(scale, detail, distortion):
        n = nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = 0.62
        n.inputs["Distortion"].default_value = distortion
        link(texcoord.outputs["Object"], n.inputs["Vector"])
        return n.outputs["Fac"]

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.006
    bump.inputs["Strength"].default_value = 0.42
    link(noise(138, 3, 0.45), bump.inputs["Height"])
    link(bump.outputs["Normal"], surface.inputs["Normal"])
    shade = nodes.new("ShaderNodeValToRGB")
    gradient = shade.color_ramp.elements
    gradient[0].color = (0.23, 0.083, 0.05, 1)
    gradient[0].position = 0.25
    gradient[1].color = (0.68, 0.456, 0.315, 1)
    gradient[1].position = 0.75
    gradient.new(0.46).color = (0.50, 0.27, 0.19, 1)
    if i >= 2:
        gradient[1].color = (0.41, 0.19, 0.10, 1)
    link(noise(5.8, 6, 0.23), shade.inputs["Fac"])
    link(shade.outputs[0], surface.inputs["Base Color"])
    return m


def refine(p, faces):
    # One tangent-guided midpoint per shared edge. Keep every measured
    # template vertex. The interpolated points only soften the still's rim.
    v0, v1, v2 = p[faces].transpose(1, 0, 2)
    normals = np.zeros_like(p)
    face_normals = np.cross(v1 - v0, v2 - v0)
    for ids in faces.T:
        np.add.at(normals, ids, face_normals)
    normals /= np.maximum(1e-8, np.linalg.norm(normals, axis=1, keepdims=True))
    edges = np.sort(faces[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), axis=1)
    pairs, inv = np.unique(edges, return_inverse=True, axis=0)
    u, v = pairs.T
    delta = p[v] - p[u]

    def perp(i):
        return normals[i] * (delta * normals[i]).sum(axis=1, keepdims=True)

    mid = (p[u] + p[v]) * 0.5 + (perp(v) - perp(u)) * 0.117
    a, b, c = faces.T
    d, e, f = (inv.reshape(-1, 3) + len(p)).T
    cells = np.array([[a, d, f], [d, b, e], [f, e, c], [d, e, f]]).transpose(0, 2, 1)
    return np.concatenate([p, mid]), cells.reshape(-1, 3)


with Path(raw).open("rb") as data:
    for i in range(5):
        size, nf = np.fromfile(data, dtype=np.uint32, count=2)
        assert max(size, nf) < 500000
        p = np.fromfile(data, dtype=np.float32, count=size).reshape(-1, 3)
        f = np.fromfile(data, dtype=np.uint32, count=nf).reshape(-1, 3)
        p = (p[:, [0, 2, 1]] - [0, 17, 4]) * [0.01, -0.01, 0.01]
        p, f = refine(p, f)
        geo = bpy.data.meshes.new("Surface")
        geo.from_pydata(p.tolist(), [], f.tolist())
        geo.polygons.foreach_set("use_smooth", np.ones(len(f), np.bool_))
        geo.update()
        ob = bpy.data.objects.new("FreeSurfer surface", geo)
        scene.collection.objects.link(ob)
        ob.data.materials.append(tissue(i))
        print(i, len(p), len(f), flush=True)

bpy.ops.object.camera_add(location=(-4.9, 1.46, 0.88))
camera = scene.camera = bpy.context.object
camera.rotation_euler = (Vector((0, 0, 0)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera.data.lens = 89
rotation = camera.rotation_euler.to_matrix()


def light(x, y, distance, diameter, energy, color, height=None):
    pos = rotation @ Vector((x, y, distance))
    bpy.ops.object.light_add(type="AREA", location=pos)
    lamp = bpy.context.object
    lamp.rotation_euler = (-pos).to_track_quat("-Z", "Y").to_euler()
    lamp.data.energy = energy
    lamp.data.shape = "RECTANGLE"
    lamp.data.size = diameter
    lamp.data.size_y = height if height is not None else diameter
    lamp.data.color = color


light(-1.7, 2.5, 0.7, 1.65, 198, (1, 0.785, 0.54))
light(-1.4, 1.6, -1.6, 0.56, 585, (1, 0.53, 0.20), 1.9)
light(1.6, 0.65, -1.05, 0.86, 218, (0.19, 0.61, 0.92), 2.1)
light(0.8, -0.25, 1.9, 2.2, 13, (0.24, 0.58, 0.86))
light(-0.5, -1.5, -0.8, 1.45, 28, (1, 0.43, 0.22))
scene.render.filepath = output
bpy.ops.render.render(write_still=True)
