# Anatomy, task and evidence

NeuroQuest follows a scripted participant solving picture analogies. Its geometry, parcel boundaries and MRI sections describe a population template. A separate diffusion atlas provides the streamlines. The empirical fMRI figure remains in its original display space. See [credits and terms](../BRAIN_MODEL_LICENSE.md) for redistribution requirements.

## Inputs and integrity

The old viewer fetched a [pinned 25-mesh GLB](https://github.com/takuhironishimura/Brain_Model/tree/1e30bf3beba09a4672913991dab612b3090d0bf2) at runtime and displayed five outer meshes. Inspection found 20 usable internal meshes. The new viewer packages those 20 and the brainstem, and uses the corresponding FreeSurfer subject for additional data. The scientific files are prepared offline.

| Input filename | Upstream | SHA-256 of downloaded file |
| --- | --- | --- |
| `brain.glb` | [takuhironishimura/Brain_Model](https://cdn.jsdelivr.net/gh/takuhironishimura/Brain_Model@1e30bf3beba09a4672913991dab612b3090d0bf2/brain.glb) | `e68797921f2aee77d0de39f8df752ec8266168cd03cad17f429f6deda393ac9d` |
| `fsaverage-root.zip` | [MNE fsaverage 1.1](https://github.com/mne-tools/mne-data/releases/download/fsaverage-1.1/fsaverage-root.zip) | `17b579e5102c75ce1b8b6a1194abdee9ee75aea5bcac33ad77acf3d77b232c16` |
| `Atlas_80_Bundles.zip` | [HCP842 tractogram, DIPY distribution on Figshare](https://ndownloader.figshare.com/files/13638644) | `aec27af36bd7d25a18ea4c9aea02f8a3a6d92ddae19b0ca9792fc07727eea428` |

The preparation script verifies these digests before reading the archives. Use a clean input directory containing just those three files. Keep full upstream distributions out of the web root.

## Shared anatomical coordinates

The FreeSurfer subject is `fsaverage` in MNI305 space. In these files, both the image affine and the surface RAS transform of the conformed 256³ MRI equal the following matrix. The preparation script checks both. This equivalence should be verified afresh for any replacement subject.

```text
      -1   0   0    128
       0   0   1   -128
       0  -1   0    128
       0   0   0      1
```

The right-handed display coordinates are `(x, y, z) = (R, S, −A)` in millimetres. Positive x is the subject's right, positive y superior, positive z posterior. The model's visual pivot is (0, 4, 17) in this space. The pivot and the visual scale are applied to the entire scene, including the section surface. Neither changes the stored coordinates. Standard viewpoints name the side facing the visitor. In a coronal anterior view, the subject's right appears on screen left. The axial superior view places anterior at the top. Medial view hides the opposite hemisphere. The pial medial wall closes the mesh and differs from a true midline cut.

## Geometry and region labels

| Local derivative | Contents | Triangles | Bytes |
| --- | --- | ---: | ---: |
| `assets/anatomy/surface.glb` | Two cortical and two cerebellar surfaces, brainstem | 67,800 | 401,668 |
| `assets/anatomy/detail.glb` | Higher resolution of the five outer surfaces | 331,264 | 1,823,600 |
| `assets/anatomy/deep.glb` | 20 original deep structures plus a callosal segment | 105,012 | 602,684 |
| `assets/anatomy/white.glb` | Left and right gray–white interfaces | 92,000 | 518,020 |

- Both cortex meshes in the original GLB contained non-manifold edges. Both levels now use the full `lh.pial` and `rh.pial` surfaces. The right cerebellum also had a non-manifold edge. Both cerebellar sides were reconstructed from matching `aseg` labels 7/8 and 46/47. The white surfaces come from `lh.white` and `rh.white`.
- `aseg` labels 251–255 supply the midline corpus callosum. Cerebellar and callosal surfaces use a 0.6-voxel Gaussian filter, an isosurface at 0.5 and a windowed sinc smoother. VTK quadric decimation reduces closed input meshes. The build checks that every edge in the outer and white surfaces has two incident faces.
- The 20 deep meshes comprise paired thalami, caudates, putamina, pallida, hippocampi, amygdalae, accumbens areas, ventral diencephalon and lateral ventricles, plus third and fourth ventricles. `VentralDC` includes the hypothalamus and neighbouring tissue. These meshes provide muted anatomical context during transparency. They have no functional channels and cannot be selected.
- The nearest dense pial vertex supplies two annotations from `aparc.annot` (Desikan–Killiany) and `aparc.a2009s.annot` (Destrieux). [Region rules](../src/core/regions.js) define groups, hemisphere handling, surface landmarks and voxel codes. The reasoning viewer uses the Desikan–Killiany codes on both the surface and the sectional volume. The second set of annotations stays in the source meshes for reproducibility. Selection outlines interpolate between vertices.
- Rostrolateral and dorsolateral prefrontal cortex use frontal pole and middle frontal parcels as landmarks. Parcel boundaries cannot establish a reasoning-specific or cytoarchitectonic border.
- Baked directional visibility, normals, curvature, color and small changes in surface brightness affect shading only. Positions use 0.01 mm integer increments with node scale 10⁻⁵ metres in the GLBs. Normals use normalized signed bytes. The custom `_ATLAS` attribute holds the two label identifiers, visibility and curvature. `EXT_meshopt_compression` and `KHR_mesh_quantization` reduce transfer size. `assets/anatomy/reference.webp` is a frame of this same renderer.

### Correspondence checks

The build measures absolute distance from **every original pial vertex** to the final quantized mesh. This is a one-way geometric approximation error. It says nothing about biological variability, functional precision or clinical accuracy.

| Mesh | Median (mm) | 99th percentile (mm) | Maximum (mm) |
| --- | ---: | ---: | ---: |
| Phone left | 0.0348 | 0.1500 | 0.3585 |
| Phone right | 0.0351 | 0.1543 | 0.3134 |
| Detail left | 0.0077 | 0.0352 | 0.0820 |
| Detail right | 0.0079 | 0.0360 | 0.1336 |

The nearest dense annotation vertex was at most 0.95 mm away. Across the 20 reused deep meshes and the brainstem, each mesh's 95th percentile distance to a voxel centre of the corresponding `aseg` label was at most 0.83 mm. The maximum was 0.99 mm. A voxel centre is distinct from a tissue boundary. These checks help detect axis, sign and gross registration errors.

## Section volume

`assets/sections/tissue.bin.gz` interleaves masked `T1.mgz` intensity and `aparc+aseg.mgz` labels from the same voxel. The crop includes a two-voxel margin. [Grid metadata](../assets/sections/grid.json) records the first voxel centre at (−70, −72, −71) and dimensions 143 × 153 × 178 in x, y, z. Storage order is z, y, x, channel, with channel varying fastest. Each channel uses one unsigned byte. Left cortical labels become 100 + DK index, right cortical labels 150 + DK index. Other available `aseg` codes retain their identifiers.

The renderer clips external meshes in atlas coordinates and places a texture at the corresponding voxel centres. Sagittal sections move along x, coronal along z and axial along y. Each slider step is 1 mm. Section colors combine the class key with measured T1 intensity, smooth interpolation and display shading. T1 mode shows masked grayscale intensity. This is MRI-based color coding, without histological or photographic claims. The aggregate template is smooth. Partial-volume effects, mesh reduction and segmentation boundaries can cause small edge discrepancies.

When a region is selected, switching to Section or changing planes seeks the slice with the most matching labeled voxels. Manual positions survive reversal and pending downloads. Picking reads the nearest original label even when the rendered edges are smoothed. A separate nearest-neighbor map carries the simulation channel for each labeled cortical voxel. The T1 slice bypasses that map. If the volume fails, the viewer keeps the external anatomy while offering a retry.

## Structural pathways

The [HCP842 atlas](https://brain.labsolver.org/hcp_trk_atlas.html) estimates population pathways from diffusion MRI. NiBabel reads TrackVis header transforms and the voxel-centre convention to obtain RAS+ millimetres. The code checks the header and the mean side for lateralized inputs. It applies the **inverse** of the MNI305-to-MNI152 affine listed by [FreeSurfer, CoordinateSystems section 8a](https://surfer.nmr.mgh.harvard.edu/fswiki/CoordinateSystems), then uses the same display rotation as the surfaces.

```text
    0.9975  -0.0073   0.0176  -0.0429
    0.0146   1.0009  -0.0024   1.5496
   -0.0130  -0.0093   0.9971   1.1840
    0        0        0        1
```

This is an approximate affine comparison of two population references. It lacks subject-specific and nonlinear registration. An [independent discussion of template mapping](https://pubmed.ncbi.nlm.nih.gov/29770530/) describes why this distinction matters.

A seeded sample (842) retains 330 streamlines per hemisphere for each of three association pathways. These are the superior longitudinal (SLF), inferior fronto-occipital (IFOF) and inferior longitudinal (ILF) fasciculi. To reproduce the earlier preparation, the script samples in the original order and then discards all other families. Each of the 1,980 retained streamlines has 48 equal arc-length positions. The gzip payload encodes signed little-endian 16-bit coordinates in 0.01 mm units. [Bundle metadata](../assets/pathways/bundles.json) gives offsets and counts. The display draws a deterministic subset, smaller for phone VR. Between 98.38% and 99.50% of sampled points per family land inside the nonzero `aseg` mask. This is a gross plausibility check. It cannot validate streamline endpoints, synapses or connectivity for a participant.

The amber traveling signals have arbitrary timing, direction and speed. No action potentials, live fMRI or functional connectivity are measured in the viewer. A suggested bundle is a comparison aid. The white-matter finding is never assigned to a tract.

## Empirical research

[Alexander Berrio’s replication repository](https://github.com/adberrio/analogical-reasoning-fmri-replication) provides the group results and analysis code. The published reference is [Whitaker et al. (2018)](https://doi.org/10.1111/desc.12531). Bibliographic identifiers, titles, journals and years in [the bibliography](../data/references.json) were checked against Europe PMC records. References appear with the relevant structure or tract.

In 30 participants the second-level one-sample t-test compared Analogy > Semantic. Inference used whole-brain voxel-level FWE correction. The labels come from Neuromorphometrics.

| Atlas label | MNI (mm) | T(29) | pFWE | Extent |
| --- | --- | ---: | ---: | ---: |
| Right precuneus | (2, −66, 50) | 7.47 | .003 | 5 voxels |
| Right cerebral white matter | (38, −66, 36) | 6.86 | .017 | 1 voxel |

The [source of the displayed numbers](../data/evidence.json) preserves the limited scope of the partial replication. The inspected repository includes `SPM_results_table.csv` and code that generates statistical images, but no usable group statistical NIfTI with the necessary transformations into this atlas. Painting a whole parcel as activation would overstate both peaks. The mint patch is the right Desikan–Killiany precuneus (surface code 25, right section code 175). The circle follows a vertex on that parcel. The hollow diamond is anchored at (38, 22, 52) in the template's right, superior, posterior mesh axes, in millimetres. The packaged segmentation identifies this point as right cerebral white matter (aseg code 41). The guide positions were chosen for orientation and visibility. They do not transform or estimate the reported MNI peaks. The violet boundary in Interior is the FreeSurfer white surface. A section traces code 41 only where present. There is no simulation channel for either replication label. The original [Mango figure](../assets/research/mango_fwe.webp) is the empirical image. Its SHA-256 remains `d5f1944b841a2b332e833cb6351aaea1e6a4dc08883dc98fdc7aa694b4cbf083`.

## Reproduce the scientific assets

Use the project root, a separate Python environment and the three verified files in a clean directory. Check the [source terms](../BRAIN_MODEL_LICENSE.md) first. Tested with Python 3.12, Node 24, meshoptimizer 0.23.0 and the versions below. The web experience itself requires none of these build tools.

```sh
python -m pip install nibabel==5.3.2 numpy==2.3.5 scipy==1.17.0 vtk==9.3.1
npm install --no-save --package-lock=false meshoptimizer@0.23.0
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python tools/build_atlas.py --raw /path/to/inputs
sha256sum -c docs/atlas.sha256
node tests/atlas.test.mjs
```

To regenerate one group, append `surfaces`, `sections` or `pathways`. The raw archives are never served. VTK, compression or math library changes may affect byte-level reproducibility. Recheck anatomical correspondence after any regeneration. The opening tree was rendered with Blender 4.3.2. For the brain and three-pathway stills start the server described in the README and use the same Playwright/Chromium setup as the browser tests.

```sh
blender -b -t 2 -P tools/branches.py -- "$PWD/assets/opening/branches.webp"
python tools/render_stills.py http://127.0.0.1:4111
```

## The participant and stimuli

The [script](../src/core/reasoning.js) uses 25 existing NeuroQuest illustrations from [the original project](https://github.com/adberrio/Neuroquest/tree/bc5c59ddf8103a89796aaf6da9768cc9affc1829). The illustrations are preserved byte for byte. The relations and answers are scripted teaching examples. They are independent of experimental stimulus files, recorded behavior and the participants in the replication. The virtual participant moves her eyes and head, leans toward the pictures and presses a response key. Her movements are scripted.

[The Blender scene](../tools/participant.py) uses a CC0 MakeHuman base mesh to construct the portrait and hand. It renders 25 distinct poses into a single local WebP sheet. The runtime samples the sheet according to the trial clock. To reproduce it with Blender 4.3.2 and FFmpeg with libwebp, use a scratch directory for the source mesh and rendered frames.

```sh
mkdir -p /tmp/nq-poses
curl -fL https://raw.githubusercontent.com/makehumancommunity/makehuman/3c701a8e52f09e69922e8b598d23be2d7dfc49e3/makehuman/data/3dobjs/base.obj -o /tmp/nq-poses/base.obj
blender -b -t 2 -P tools/participant.py -- /tmp/nq-poses/base.obj /tmp/nq-poses $(seq 0 24)
ffmpeg -i /tmp/nq-poses/pose-%02d.png -vf tile=5x5 -frames:v 1 -c:v libwebp -quality 88 -compression_level 6 /tmp/nq-poses/participant.webp
```

The scene checks the base mesh SHA-256 against `8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c`. No personal identifiers, participant traces, images or sensor recordings from any study are used for the actor.
