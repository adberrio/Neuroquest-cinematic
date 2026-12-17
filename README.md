# NeuroQuest 3.0 · The Power of Analogy

[Six scenes and phone screenshots](docs/cinematic-gallery.md) · [Playback and science](docs/cinematic.md) · [Cinematic credits](LICENSES/cinematic.md)

This branch adds a guided two-minute VR documentary for the fMRI poster. Serve the repository over HTTPS and open [cinematic.html](cinematic.html) for phone VR or the single-view desktop preview. All playback assets are local. The visitor watches a fictional participant solve analogies, examines two whole-brain findings and enters illustrative cortical and white-matter environments.

![The Power of Analogy start screen](docs/cinematic/start.jpg)

The original desktop and phone applications remain available below. The cinematic branch is separate from the GitHub Pages deployment.

## NeuroQuest 2.0 · The Architecture of Thought

Watch a virtual participant reason through a picture analogy while you explore a three-dimensional brain. She considers alternatives and presses a response key. The right precuneus and right cerebral white matter stay labeled as the participant works through the task.

Alexander Berrio · Graduate Institute of Mind, Brain, and Consciousness, Taipei Medical University

[Web and phone screenshots](docs/gallery.md) · [Science and simulation](docs/reasoning.md) · [Technical design](docs/architecture.md) · [Validation](docs/testing.md) · [Data preparation](docs/data.md) · [Sources and licenses](BRAIN_MODEL_LICENSE.md)

[Open NeuroQuest](https://adberrio.github.io/Neuroquest/) · [Full Network](https://adberrio.github.io/Neuroquest/?focus=network) · [Phone VR](https://adberrio.github.io/Neuroquest/cardboard.html)

![The right precuneus and right cerebral white matter highlighted as the participant relates a helmet to a head](docs/screenshots/anatomy.jpg)

## Explore the study regions

**Study ROIs** opens by default. The mint patch follows the right precuneus. The hollow violet diamond marks a representative point inside right cerebral white matter. Both are steady anatomical guides, visible through the cortex. Select a name to inspect the medial cortex or the white-matter boundary. Open **Study findings** for the measured group contrast and original Mango figure.

**Full Network** restores the usual contrast and stage labels for the six regions drawn from the analogy literature. In either view, open **Regions** or select a landmark to inspect its proposed function and simulated curves. Changing focus preserves the trial, time, pose, cut, layers and selection. The **Labels** control affects network labels only.

In **Section**, mint identifies the right precuneus and a violet outline follows right cerebral white matter where the cut intersects those tissues. The two names stay visible during rotation, zoom and isolation. Grayscale T1 remains uncolored.

## Watch the sequence

The silent demonstration opens immediately. Four trials play in an 84-second loop. The participant solves all of them automatically. The pictures have no input or scoring behavior.

| Stage | What happens |
| --- | --- |
| Observe | Three pictures and four possible completions appear together. |
| Retrieve | The participant identifies how the first two objects relate. |
| Map | She considers what would preserve that relation. A familiar associate or a visually similar object can be tempting. |
| Select | She presses a response key. The selected picture completes the pair. |
| BOLD | The simulated blood oxygenation response can persist after the choice. The next analogy follows automatically. |

**Gold** depicts illustrative neural communication. **Rose** depicts delayed simulated BOLD. **Pale ivory** marks a selected literature region. The simulation uses overlapping processes, scripted timing and relative units. The colors and moving curves contain no individual recordings. The two replication labels have no modeled time courses.

## Try it locally

This review branch includes the models, pictures, participant, fonts, and client-side dependencies. From the extracted source directory, run the following command with Python 3.

```sh
python -m http.server 4111 --bind 127.0.0.1
```

Open [NeuroQuest](http://127.0.0.1:4111/) in a current browser with WebGL 2, WebAssembly and gzip decompression support. The modules and asset requests require HTTP or HTTPS. There is no application build step, API key or backend.

| Local link | What to explore |
| --- | --- |
| [Demonstration](http://127.0.0.1:4111/) | Pause, replay, step through stages or switch trials. Rotate by dragging. Pinch, scroll or use the zoom keys. Choose any of eight viewpoints. |
| [Full Network](http://127.0.0.1:4111/index.html?focus=network) | Follow the six literature-based regions with both study names still in view. |
| [Making a choice](http://127.0.0.1:4111/index.html?time=12.15&playing=false) | Inspect the key press and completed pair. Press Play to follow the delayed response. |
| [Interior](http://127.0.0.1:4111/index.html?mode=interior&time=5) | Adjust opacity or hide the cortex. Select a reasoning region and use Focus or Isolate. |
| [Section](http://127.0.0.1:4111/index.html?mode=section&plane=coronal&position=-15&time=5) | Move sagittal, coronal and axial planes in 1 mm steps. Reverse the retained side, isolate a slice and view the grayscale T1 image. |
| [Networks](http://127.0.0.1:4111/index.html?mode=networks&time=9) | Compare the three sampled HCP842 pathways or isolate one. Toggle the signals independently of playback. |
| [Study findings](http://127.0.0.1:4111/index.html#study) | Examine the original Mango image and both corrected peaks. |
| [Phone VR](http://127.0.0.1:4111/cardboard.html) | Use single-view touch locally. Phone motion access needs a secure context. |
| [Optional opening](http://127.0.0.1:4111/index.html?intro=1) | Watch or skip the silent introductory sequence. The guide also offers replay. |

Select a projected label, a relevant parcel on the brain or an entry in **Regions**. The plot follows that region when it has a simulated signal. Otherwise it shows the mean of the six literature-based channels. The **Simulation** button explains the current stage and the two layers, with a link to the relevant study. The **?** guide contains keyboard controls. Space toggles playback when the brain has focus. Comma and period move between stages. A reduced-motion preference replaces continuous movement with discrete stage illustrations.

## Use a phone viewer

1. Open the HTTPS site in a standalone browser tab and tap **Enter VR**. The web and phone viewers share the trial time, playback state, layers, study or network focus, exploration mode and named view.
2. Sit down, turn sideways, set the gaze dwell time and tap **Start VR**. Allow motion access when prompted. Hold still to establish the center, then place the phone in a compatible viewer.
3. Look at a control until the ring fills. Look away before using the same control again. Use **Previous**, **Play/Pause**, **Next** and **Replay** to control the film. **Zoom** cycles magnifications. **Layers** cycles both signals, neural signals alone, BOLD alone and both off.
4. Select a study name on either side of the brain to inspect it. **Study ROIs** and **Full Network** are below **Zoom** and **Layers**. The N key also switches focus. Select a literature region to see a short description of its proposed function.
5. Use the mode row to inspect the brain. The lower row changes with the mode. In Section, change plane, move by 5 mm or flip sides. In Interior, change cortical opacity. A long press in split screen or **Center** recenters the view. **Exit** returns to setup.
6. **Use touch** requires no motion permission. Drag to rotate in single view. Without sensor access in split screen, drag to look around and tap controls. Stop if uncomfortable.

## Research and limits

[Whitaker et al. (2018)](https://doi.org/10.1111/desc.12531) compared picture analogy and semantic judgments. The [partial group-level replication](https://github.com/adberrio/analogical-reasoning-fmri-replication) used 30 first-level contrast maps. Whole-brain voxel-level correction yielded a right precuneus peak and a right cerebral white-matter peak. The [study notes](docs/reasoning.md) explain how those results differ from the broader literature and why the animation cannot establish their timing.

The original [Mango figure](assets/research/mango_fwe.webp) is unchanged. The available results did not include the group statistical volume and transform chain needed for a validated overlay on fsaverage. The two anatomical labels show broad reference structures. The white-matter peak supplies no tract identity. HCP842 streamlines provide approximate structural context.

The virtual participant is fictional. The study did not record her actions or the illustrated region-by-region sequence. The software renders stationary binocular views with a fixed inter-eye distance and no headset-specific optical correction or positional tracking. Physical handset performance, lens alignment and comfort remain to be checked on the intended devices. See the [device checklist](docs/testing.md#physical-phone-checklist).

## Export and deployment

```sh
python tools/export_site.py dist
```

Use a new or empty output directory. Serve its contents as static files over HTTPS, retaining the directory structure and license notices. Relative URLs support subdirectory hosting. Serve `.js` as JavaScript, `.json` as JSON, and `.glb` and `.bin.gz` as binary assets. The loader accepts a gzip payload or bytes already decompressed by the HTTP layer. Avoid rewriting missing asset requests to the home page.

Verify `index.html`, `index.html#study` and `cardboard.html` from the deployed path. The development branch is `neuroquest-v2`. The original project remains available in [the original revision](https://github.com/adberrio/Neuroquest/tree/bc5c59ddf8103a89796aaf6da9768cc9affc1829). GitHub Pages serves `neuroquest-v2` from the repository root. This update leaves `main` and the Pages settings unchanged.

Run `node tests/atlas.test.mjs` and `sha256sum -c docs/atlas.sha256` to verify the packaged assets and logic. The [browser test instructions](docs/testing.md) cover Chromium, WebKit, Firefox, emulated phone input, accessibility, motion permission, gaze and recovery.
