# How the demonstration works

[Return to NeuroQuest](../README.md) · [Reasoning and evidence](reasoning.md) · [Anatomy and preparation](data.md) · [Tests](testing.md)

## One demonstration, two viewers

The existing Three.js renderer, MRI sectioning, picking, opacity controls, phone sensor rig and research reader remain in place. A shared script now drives a fictional participant, the original project’s picture stimuli, the cortical display, traveling signals and BOLD plot. The web and stereo clients render the same sequence. The visitor controls the camera, anatomy and playback. Only the script selects answers.

The selectable set contains six landmarks for the reasoning literature and two reference structures for the replication results. Other tissue supplies shape, depth and orientation. It cannot acquire simulated activity through the selection controls. The original Mango image and group statistics occupy their own evidence panel.

## Runtime

| Component | Responsibility |
| --- | --- |
| [Bootstrap](../src/core/boot.js) and [UI helpers](../src/core/ui.js) | Load the appropriate client, share controls and provide a labeled still with retry if the renderer cannot start. |
| [Reasoning](../src/core/reasoning.js) | Define four trials, five stages, participant poses, conceptual events and the hemodynamic model. Compute a complete frame at any point in the loop. |
| [Film](../src/core/film.js) | Draw the rendered participant, original stimuli, scripted alternative, completed pair and scrolling traces. The images have no response targets. |
| [Anatomy](../src/core/anatomy.js) and [region mapping](../src/core/regions.js) | Keep camera pose, inspection and lesson time independent. Map cortical atlas labels and hemispheres to the six model channels. |
| [Study guides](../src/core/study.js) | Derive the right precuneus from the active mesh and anchor the two anatomical markers. Share drawing and picking between web and stereo. |
| [Asset loader](../src/core/assets.js) and [picking](../src/core/picking.js) | Decode the packaged GLBs. Reject groups of triangles that cannot intersect an input ray. Apply the region filter to mouse, touch and gaze hits. |
| [Lighting](../src/core/lighting.js) and [display](../src/core/renderer.js) | Combine directional illumination, baked visibility, independent depth passes and the two simulation layers. Adjust drawing resolution to the available frame budget. |
| [Sectioning](../src/core/sectioning.js) and [tissue display](../src/core/tissue.js) | Align mesh clipping, the sampled T1 slice and the segmentation. Use the same regional activity on labeled tissue. Leave the grayscale MRI uncolored. |
| [Networks](../src/core/networks.js) | Draw reference streamlines, isolate pathways and advance illustrative pulses with the shared clock. |
| [Web client](../src/web/explorer.js) and [story](../src/web/story.js) | Fit the brain to available space, handle inspection, project anatomical labels and update captions, progress and traces. Keep a compact film visible when a phone reader opens. |
| [Phone viewer](../src/vr/viewer.js) and [stereo film](../src/vr/screen.js) | Manage the stereo rig, head orientation, gesture fallback, dwell, playback, recentering and exit. Repeat the film and plot at the same position in each eye. |
| [State links](../src/core/share.js) | Validate navigation parameters for visualization focus, mode, selection, side, named view, cut, opacity, tract, time, pause and both simulation layers. |

### Clock and interaction

Every viewer has one local clock. The 84-second script wraps after the fourth answer and its observation interval. The model precomputes 20 samples per second per channel, including the preceding trial’s hemodynamic tail. Interpolation gives the participant, highlighted picture, plot, surface, section and pathway pulses a common time. Jumping to a stage immediately restores its expected history. See the [equations and interpretation](reasoning.md#the-layers-and-the-clock).

Pausing freezes the script while the visitor can rotate, select, move a cut or adjust opacity. Camera interpolation uses a separate, bounded time step. A new stage can replace projected network labels without moving the brain or clearing a selection. The two study names remain independent of those labels. Reduced motion uses discrete poses and stage snapshots. In the web viewer, hidden tabs, the optional opening and modal dialogs suspend the demonstration. The region reader allows it to continue. During hands-free watching, the inspection tools dim slightly while playback, the study shortcut and both traces retain full contrast. The first tap still acts on its target.

The [Blender source](../tools/participant.py) renders a fictional adult in 25 poses. A single local image stores the poses. The script moves between them, reaching the key as the answer appears. The browser loads the pictures independently and displays object names if an image fails. The film remains separate from pointer, touch and dwell targets.

### Rendering and performance

The renderer uses local ES modules and Three.js r164.1. The initial surface is about 402 kB. The sampled pathways load in the background once the surface is available. A capable desktop can replace the surface with a more detailed model. Touch, low-memory and stereo clients use lighter geometry. Interior anatomy, the white-matter surfaces and the section volume load on demand. Mode changes reuse the loaded data.

Each cortical vertex has a stable activity channel. The shader reads current neural and BOLD values from a small uniform array. Channel zero has no activity. The graph computes its network mean separately. Inspection uses a different vertex attribute for the ivory highlight. This lets the two replication landmarks remain purely anatomical.

The `focus` URL parameter is `study` by default and accepts `network`. It is independent of Anatomy, Interior, Section and Networks. Study focus uses 24% of the usual display gain for unselected cortical simulations and illustrative pulses. Full Network uses the original gain. Selecting a literature parcel restores its display gain in either view. These choices affect only the rendered contrast. The plot and script use the original values.

The study layer reuses the right pial positions, normals and shading. Only triangles adjoining Desikan–Killiany label 25 participate. A separate depth pass resolves the visible folds of the parcel through overlying cortex. A screen-facing circle follows a vertex on that parcel. A hollow diamond follows a representative point inside template white matter. Neither guide material receives a time or simulation uniform. In sections, tissue labels replace projected markers so the viewer never sees an off-plane guide on a cut. T1 bypasses all staining.

The web client reserves space above the fitted anatomy for the two names. The VR client uses the side margins at the controls’ convergence distance. The labels stay bright as the other controls fade. Each eye projects the markers at their anatomical depth and uses its own camera transform for taps. Gaze uses the center camera.

The lighting passes resolve the nearest surface within each transparent group. Deep structures render before the translucent cortical shell. A section samples one 1 mm plane at a time. This keeps the tissue aligned with the cut without a full volume ray march for each eye. A selected landmark can supply the initial slice position. The visitor can change it.

A paused, stationary web scene avoids repeated GPU draws. The renderer adapts pixel density with caps of 1.75 million pixels on small clients, 1.8 million across both eyes in VR and 4.2 million on desktop. Sustained performance depends on the physical device.

Angular tracking rotates the viewer about a fixed point. The rig renders two off-axis views with separate scissor rectangles. A pick ray starts at the center eye for gaze or in the matching eye for touch. The target must remain stable for the selected dwell time. Leaving the target or interrupting tracking cancels progress. The film and chart sit at zero disparity, with the 3D brain rendered independently beneath them.

### Content and privacy

[Regions](../data/regions.json) describe each landmark, its interpretation and its limits. [Pathways](../data/pathways.json) explain the three structural examples. [References](../data/references.json) hold the bibliography. The [replication record](../data/evidence.json) has no input to the simulation. Adding a channel requires explicit evidence, a hemisphere and parcel rule, an updated model and coverage for surface and section selection.

By default the first analogy opens immediately. The optional introduction uses a Blender rendering of branches, sampled association fibers, a licensed eye photograph and a frame of the MRI model. Session storage remembers presentation preferences when available. Sensor readings stay in memory on the device. There is no account, application server or telemetry in the code. External citations and credits are ordinary links.

## Design and data choices

The references informed the interaction design. The meshes, content and implementation have independent sources.

- [UW Virtual Brain](https://schlosslab.discovery.wisc.edu/uw-virtual-brain-project-2/) and [Geometric Medical](https://geometricmedical.com/360-brain-virtual-reality) informed the stationary, large-scale presentation. [Atlas Neuro](https://www.atlas-neuro.com/) and [UBC Neuroanatomy](https://neuroanatomy.ca/3D/wholebrainPG.html) informed the organ-first browser view.
- [Neurotorium](https://neurotorium.org/tool/brain-atlas/) and [BioDigital](https://human.biodigital.com/view?id=production/maleAdult/sagittal_brain_cross_section&lang=en) informed the transition from whole brain to section. [BrainFacts](https://www.brainfacts.org/3d-brain), [The Human Brain](https://thehumanbrain.ca/models) and the [annotated Sketchfab reference](https://sketchfab.com/3d-models/3d-brain-anatomy-36870e0970f044a8957b0af3a180a7eb) informed the label and short-note approach.
- The [Visible Human Project](https://www.nlm.nih.gov/research/visible/index.html) and [BigBrain](https://bigbrainproject.org/) provide images of different specimens. The matching FreeSurfer MRI and segmentation allowed sectioning within one reference space. This choice avoids assigning the surface of one template to another person's tissue.
- [XTRACT](https://fsl.fmrib.ox.ac.uk/fsl/docs/diffusion/xtract.html) provides protocols for extracting pathways. The distributed [HCP842](https://brain.labsolver.org/hcp_trk_atlas.html) curves offered sampled trajectories with documented reuse terms. They are an approximate comparison against the anatomy. See [the transforms and their limits](data.md#structural-pathways).
- No registered group statistical volume was available to support a voxel overlay. The selected parcel is contextual and the replication panel retains the measured figure. A future overlay requires the actual statistical map, space and transform chain, and independent checks of laterality and extent.

The visual treatment follows the supplied obsidian, graphite, anatomical ivory, muted copper, bone white and antique gold palette. Source Serif 4 carries titles and labels. Inter carries controls, instructions and statistics. Playback and inspection controls remain accessible during the demonstration.
