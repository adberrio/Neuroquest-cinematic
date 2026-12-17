# The Power of Analogy

This two-minute documentary accompanies Alexander Berrio’s fMRI poster. It runs from [cinematic.html](../cinematic.html) on the `neuroquest-v3-cinematic` branch. The original [desktop application](../index.html) and [exploratory Cardboard viewer](../cardboard.html) keep their existing routes and behavior.

[View all six scenes](cinematic-gallery.md) · [Timed narration](../tools/cinema/script.json) · [Production credits](../LICENSES/cinematic.md)

## At the exhibition

Use an HTTPS address, a current WebGL 2 browser and a seated, stationary visitor. Allow time to adjust the phone’s volume, screen orientation and headset alignment before the session. Check headphones at a comfortable volume. The narrator and music can be switched independently. Subtitles are optional. If narration was requested but an audio output or decoder is unavailable, the player enables subtitles automatically. Muting the narrator by choice leaves the subtitle switch under the visitor’s control.

1. Choose **Begin VR experience** and grant motion access. Turn the phone to landscape if needed. Where supported, the player requests fullscreen, orientation lock and screen wake lock.
2. Wait for **Preparing the film…** to clear. Once the images, 3D scenes and selected audio are prepared, both eyes show a **45-second countdown**. Fit the headset and face the intended forward direction. The film starts automatically at zero.
3. To start early, tap **Start Film Now** in either eye. For hands-free selection with motion tracking, look straight ahead until the dot appears. Tilt your head down slightly to move it onto the button. Hold for **1.55 seconds** while the bar fills. Look away to cancel. Starting with the phone already tilted down won't select the button.
4. Either way, the player recenters the forward heading and starts the film and enabled audio together at **00:00**. The two-minute film returns to the menu automatically for the next visitor. The visitor never answers a question.
5. The experiment is on the left, the brain is ahead and the two illustrative signals are on the right. In the microscopic scenes, look up, down and behind. There is no forced turn or camera flight.
6. During playback, look about 40° down and hold the reticle on an icon for 1.55 seconds. Move away before choosing again. **Recenter** changes the forward heading while preserving physical up. Looking straight down clears the controls.
7. Without sensor readings, drag on the phone to look around and tap to reveal controls. A viewer with no touch access needs working sensors for hands-free navigation.

If the page becomes hidden or the phone turns upright **during the countdown**, the player cancels any pending selection. Returning to a visible landscape view starts a fresh 45 seconds. During playback these interruptions hold the timeline. Returning resumes only if the visitor was playing.

**Desktop preview** starts as soon as preparation finishes and skips the countdown. Drag or hold the arrow keys to look around. Space or K pauses and resumes, C recenters, R restarts, and Escape exits. Shift and the left or right arrow move five seconds.

## Six scenes

| Time | What the visitor sees |
| --- | --- |
| 00:00–00:15 | A helmet protects a head. After a pause, the foot completes the second pair. |
| 00:15–00:40 | A fictional participant considers two new analogies and selects paper and then a bottle. The brain and two curves respond on the same clock. |
| 00:40–01:00 | A posterior view becomes translucent around two representative points. A mint circle identifies the right precuneus and a hollow violet diamond identifies the white-matter location. |
| 01:00–01:25 | A simulation notice introduces an enlarged cortical population. Activity travels through axons to terminal boutons and opposing spines. |
| 01:25–01:45 | Myelinated fibers surround the observer. Successive exposed nodes briefly brighten. |
| 01:45–02:00 | The complete brain reappears. The final question and title fade into the start screen. |

## Scientific interpretation

Whitaker, Vendetti, Wendelken and Bunge (2018), [Neuroscientific insights into the development of analogical reasoning](https://doi.org/10.1111/desc.12531), studied analogies and semantic matching in development. The film’s examples are teaching illustrations from NeuroQuest. The fictional participant is separate from the people in the original research.

The [partial replication](https://github.com/adberrio/analogical-reasoning-fmri-replication/tree/cde9d09b630c4669da8ef900c72f999b375a07e8) used 30 of the original 95 participants, precomputed COPE 4 maps for **Analogy > Semantic**, MATLAB and SPM25. The second-level one-sample t-test used voxel-level whole-brain FWE correction at p < .05 with extent k = 0. The project documents the thresholding step in the SPM Results interface. The two anatomical names were assigned **after whole-brain inference**.

| Location | MNI x, y, z (mm) | t(29) | FWE p | Cluster voxels |
| --- | --- | ---: | ---: | ---: |
| Right precuneus | 2, −66, 50 | 7.47 | .003 | 5 |
| Right cerebral white matter | 38, −66, 36 | 6.86 | .017 | 1 |

The [selection](https://github.com/adberrio/analogical-reasoning-fmri-replication/blob/cde9d09b630c4669da8ef900c72f999b375a07e8/selected30.csv), [analysis](https://github.com/adberrio/analogical-reasoning-fmri-replication/blob/cde9d09b630c4669da8ef900c72f999b375a07e8/run_analogy_secondlevel.m), [SPM table](https://github.com/adberrio/analogical-reasoning-fmri-replication/blob/cde9d09b630c4669da8ef900c72f999b375a07e8/SPM_results_table.csv) and [NeuroQuest evidence record](../data/evidence.json) document the results. The V2 [interpretation notes](reasoning.md) and [template provenance](data.md) give additional context. The list of plausible precuneus functions follows broader literature including [Cavanna and Trimble, 2006](https://doi.org/10.1093/brain/awl004). This contrast alone cannot identify a particular cognitive operation, infer a developmental trend or establish a causal role.

- **Anatomy.** MNI coordinates guide an approximate placement in the existing fsaverage display axes (right, superior, posterior). The cortical landmark is the nearest right Desikan–Killiany precuneus vertex to (2, 50, 66). The second landmark at (38, 36, 66) lies inside the template’s right cerebral white-matter segmentation, code 41. The display has no registered statistical overlay. Symbol size is for readability and conveys neither extent nor effect size.
- **The experiment.** A diffuse cortical wash and the gold curve share brief illustrative inputs. Convolving them with the V2 double-gamma-like response gives the broader rose curve. The causal kernel peaks around five seconds after an isolated impulse, recovers and briefly undershoots. Overlapping inputs can shift the peak of the combined signal. The traces show twenty seconds of simulated history in relative units. The two empirical points have no assigned time series.
- **Microscopic scenes.** Sizes, spacing and conduction times are enlarged or slowed for visibility. Pyramidal cells, microvessels and nodal conduction illustrate general physiology. No BOLD trace, measured firing sequence, white-matter pathway, connectivity estimate or direction of information flow was recovered from the replication. A single white-matter finding cannot identify a tract, establish its function or imply that the whole tissue activated.

## How it runs

`src/cinema/main.js` owns a single session. Web Audio starts from the launch gesture, decodes two local MP3s and schedules the enabled tracks together. A gain envelope lowers the score by about 5.8 dB during speech. The audio clock drives the entire film. A silent showing uses the monotonic performance clock. A pause saves one offset and stops the scheduled sources. Each resume creates fresh sources with that offset. Exit cancels the frame, removes listeners, stops tracking, releases the wake lock and frees WebGL resources. No network requests leave the static site during playback.

The V2 renderer, surface decoder, specimen geometry, orientation conversion, dwell recognizer, trial animation, illustrations, fonts and response kernel are reused. The observation anchors sit at −55° and +55° at 3.72 m, with the brain at 0° and 2.77 m. The camera remains stationary. Two off-axis projections share the same world with 62 mm eye separation, 2.75 m focus and a 72° vertical field in split view. Physical Cardboard lenses and phone screens vary. This is a fixed stereo layout without a device-specific optical profile.

The worker grows tapered branching cells, capillary loops, synaptic contact pairs and continuous axons with separately modeled sheaths. It bakes contact shading and divides triangles into angular sectors. GPU instances share the shape of dendritic spines. Vertex shaders use path distance, nodal delays and phase offsets to animate the populations. Soft lighting maps beyond the live geometry represent out-of-focus tissue. Only the relevant population is drawn. Per-sector visibility, a lighter mobile mesh, optional detail, adaptive resolution and a 1.6 stereo pixel ratio ceiling bound the rendering cost. The image is reused when paused at a fixed heading. Reduced-motion preferences limit decorative movement and freeze microscopic propagation.

## Serving and verification

Serve the repository root, or use the static export. Node 22+ runs the deterministic checks. Browser tests require Python 3.11+, Playwright and a browser with WebGL 2 enabled.

```sh
node --test tests/*.test.mjs
sha256sum -c docs/atlas.sha256
python tools/export_site.py dist
python -m http.server 4123 --directory dist
```

Open `http://127.0.0.1:4123/cinematic.html` locally. To check a subpath, serve the parent directory and include the export directory in the base URL. Use HTTPS for a phone. Opening the HTML from a file manager blocks JavaScript modules and sensor access in most browsers.

```sh
python tests/cinematic.py
python tests/cinematic.py --check countdown --check fallback --check sensor
python tests/cinematic.py --check audio-fallback
python tests/cinematic.py --check preview-loop --check vr-loop
python tests/cinematic.py --engine webkit --check controls --check fallback
python tests/cinematic.py --engine firefox --headed --check controls --check fallback
python tests/cinematic.py --gallery docs/cinematic
```

The countdown check waits the full 45 seconds. It checks both eyes, delayed audio preparation, portrait and hidden-page interruptions, and automatic recentering. The fallback and sensor checks exercise early starts by touch and gaze, including simultaneous taps, an interrupted dwell and a new visitor taking over the headset. All three check that each audio track starts once at offset zero on the same clock.

The loop tests observe uninterrupted playback, the six transitions, matching subtitles, two answers, the simulation notice, title and automatic return. The control tests include synthetic orientation readings and a denied permission path. The screenshot mode freezes the clock at representative times and turns the camera. The checks used Chromium 156, WebKit 26.5 and Firefox 153 on Linux. Full-length playback and injected sensor data were checked in Chromium. The other two engines also exercised both views, repeat entry, sound options and touch controls. Firefox used a virtual audio output and exited native desktop fullscreen before the simulated portrait resize. The exported build also ran from the nested `/Neuroquest/` path. These are software-rendered browser tests. Physical sensor latency, headset alignment, field comfort, thermal behavior, sustained 60 fps and real headphone balance still need a device check.

The export includes `.nojekyll`, the original site and `cinematic.html`. Paths are relative and support GitHub Pages under `/Neuroquest/`. The proposed address is `https://adberrio.github.io/Neuroquest/cinematic.html` once a deployment containing this entry is intentionally chosen. Pushing this branch alone leaves the current Pages source unchanged.

## Reproducing the assets

All finished assets are included. Production commands run from the repository root and require separate working storage. Never place the voice model or instrument library in the public directory. The menu still and distant illumination use Blender 4.3 with Cycles.

```sh
mkdir -p work
node tools/cinema/mesh.mjs work/brain.raw
blender -b --factory-startup --python-exit-code 1 --python tools/cinema/cover.py -- "$PWD/work/brain.raw" "$PWD/work/cover.webp" 1640 192
node tools/cinema/distance.mjs work
blender -b --factory-startup --python-exit-code 1 --python tools/cinema/distance.py -- "$PWD/work" 1024 44
```

For audio production, download `kokoro-v1.0.onnx` and `voices-v1.0.bin` from [the pinned release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) into `work` as `kokoro.onnx` and `voices.bin`. The generator checks both SHA-256 digests, renders the investigator’s script in twenty timed passages, and applies pronunciation and level adjustments. The sample downloader verifies the CC0 instrument files against their Git object IDs. Use a clean Python environment and FFmpeg with libmp3lame.

```sh
cd work
python -m pip install kokoro-onnx==0.4.9 onnxruntime==1.32.0 numpy==2.3.5 scipy==1.17.0 soundfile==0.14.0 pyloudnorm==0.2.0
python ../tools/cinema/narrate.py
python ../tools/cinema/samples.py
python ../tools/cinema/score.py
ffmpeg -i narration.wav -ar 24000 -ac 1 -codec:a libmp3lame -b:a 80k voice.mp3
ffmpeg -i music.wav -codec:a libmp3lame -b:a 112k score.mp3
```

Listen through both stems and inspect the generated images before replacing their counterparts in `assets/cinema`. The site plays the finished files without a production environment or an API key.
