# Validation report

[Guide](../README.md) · [Screenshots](gallery.md) · [Anatomical validation](data.md#correspondence-checks)

The review build was exercised on Linux with software WebGL. These results cover rendering, browser behavior and synthetic input. A phone viewport or a simulated orientation sample cannot establish headset comfort, physical sensor accuracy or sustained frame rate.

## Results

| Check | Result | Coverage |
| --- | --- | --- |
| Node 24.22.3 | 24 of 24 passed | Script, causal response, region masks, geometry, sections, picking, sensor math and stereo |
| Chromium 156 with Playwright 1.62.0 | 93 of 93 passed | Automatic answers, desktop, emulated touch, opening, recovery, phone viewer and simulated motion. Includes the 13 scans below. |
| Uninterrupted playback | 11 of 11 passed | Four automatic choices, four delayed responses and restart in both viewers. All 20 stage descriptions matched across web and stereo. |
| axe-core 4.14.1 | No violations reported in 13 scans | Simulation notes, Study ROIs, Full Network, region index, study, Interior, Section, Networks, phone, compact and landscape phones, VR setup and single-view touch |
| WebKit 26.5 on Linux | 8 of 8 passed | Study focus, scripted choice, stage navigation, layer controls, all four modes, study figure, stereo and exit |
| Firefox 153 on Linux | 8 of 8 passed | Same checks as WebKit |
| Scientific asset rebuild | 8 of 8 SHA-256 hashes matched | Four GLBs, section and pathway metadata and both compressed payloads |
| Static distribution | 94 files, 8,707,607 bytes | Exported runtime, models, research, actor, pictures, fonts, dependencies and notices |

### What the tests establish

- **Scripted participant.** The tests check the default entry, first automatic response, all four solutions, original picture files, response pose, stage boundaries, previous and next trial, wrap and replay. The two complete loops restarted after 84.30 seconds on the emulated phone and 83.96 seconds in stereo. These values reflect the script and browser sampling. Tapping the pictures does not change the outcome. A pause freezes the film and traces. The viewer preserves visualization focus, playback time, pause and layer settings when moving between web and phone.
- **Study focus.** Both model resolutions use the right Desikan–Killiany precuneus. The white-matter marker sits inside a right cerebral white matter voxel in the packaged segmentation. A bilateral axial cut verifies both colors against each side’s actual tissue labels. Tests check both focus settings, zero model input to the two references, preservation of grayscale T1, and guide selection from each eye after rotation and zoom.
- **Signals.** A brief input has a causal, delayed response with a smaller late undershoot. The tests check relative trace ranges, continuous response history, independent layer switches and reduced-motion snapshots. No empirical peak or unrelated tissue has a model channel. These are software properties. They cannot validate physiological timing or amplitude.
- **Anatomy.** Six literature landmarks and two replication labels resolve to geometry at both levels of detail. The tests check hemispheres, standard views, projected axes and ray intersections against native Three.js. All four GLBs decode using the packaged Meshopt decoder.
- **Sectioning.** The tests visit all 440 available 1 mm slice positions across the three axes and check that data are present. They exercise both retained sides, correspondence between structures and voxel labels, location of a selection when data finish loading and preservation of a manual slice change.
- **Pathways.** All three sampled families have finite geometry. The tests cover ray selection, isolation, playback and the two independent display layers. See the [template alignment limits](data.md#structural-pathways).
- **Evidence.** Tests check the two peak records, original image digest, references, right medial view, direct links and same-page navigation to `#study`. Each stage also has a contextual explanation with a reference to the literature. The bibliography is local. These checks do not independently replicate the fMRI analysis.
- **Web.** Tests cover keyboard navigation, mouse rotation, wheel zoom, surface taps, multi-touch pinch and all four modes at 320 × 568, 320 × 640, 393 × 852, 844 × 390 and 768 × 1024 CSS pixels. The [gallery](gallery.md) includes a 390 × 844 phone and 844 × 390 stereo viewport at 2× density alongside a 1440 × 900 desktop.
- **Introduction and recovery.** The optional four-scene opening hands off to automatic playback. The suite checks skipping, reduced motion, missing modules, failed surface downloads, retries for MRI and tractography and a static reference without WebGL.
- **Phone VR.** The tests cover the shared film, two eye views, a right-eye tap, an inert picture area, zoom, layers, long press, recenter, opacity, 5 mm steps, pathway changes, pause and single-view touch. The two study names and both focus buttons accept taps in either eye. Controlled sensor events cover switching focus while retaining a selected region, denied permission, permission without readings, simulated yaw and pitch, gaze selection and one activation per dwell. WebKit may consume Escape to leave full screen. The dedicated **Exit** control returns to setup across engines.
- **Runtime isolation.** The Chromium suite watches for uncaught page errors, shader and invalid WebGL operations and unexpected external requests during local playback.

## Reproduce

Start a local server in the project directory with `python -m http.server 4111 --bind 127.0.0.1`. In a second terminal in the same directory run these commands. Use a virtual environment for the optional Python tools.

```sh
node tests/atlas.test.mjs
sha256sum -c docs/atlas.sha256
python -m pip install playwright==1.62.0
npm install --no-save --package-lock=false axe-core@4.14.1
python tests/browser.py --axe node_modules/axe-core/axe.min.js http://127.0.0.1:4111/
```

Set `CHROMIUM` to the local Chromium executable if it differs from `/usr/bin/chromium`. These tests enable software rendering in a temporary browser profile. They should target a trusted local build. Omitting `--axe` omits the accessibility scans. Use `--only documentary`, `desktop`, `mobile`, `intro`, `failure`, `vr`, `motion` or `focus` for one group.

To observe the complete demonstration at its normal pace, run `python tests/playback.py http://127.0.0.1:4111/`. It takes about three minutes. The test observes the accessible picture descriptions, supplies no answers and compares the two viewers through the restart. Use `--viewer web` or `--viewer stereo` for a single loop.

Additional optional checks require Playwright's Firefox and WebKit builds and the appropriate OS graphics libraries. A display server may be necessary for WebGL. Use `--headed-firefox` in that case. `--engine webkit` or `--engine firefox` runs one engine. To test a nested deployment, export the site into a folder named `Neuroquest`, serve its parent and append `Neuroquest/` to the test URL.

```sh
python -m playwright install firefox webkit
python tests/engines.py http://127.0.0.1:4111/ --headed-firefox
python tools/screenshots.py http://127.0.0.1:4111/
```

The last command regenerates the [23 gallery captures](gallery.md) from the running app. Append `desktop`, `phone` or `stereo` to limit the capture set. The script uses playback links to pause at specific moments, selects real controls and uses stationary touch fallback in stereo.

## Physical phone checklist

These checks are open. Use the actual HTTPS deployment and representative iOS Safari and Android Chrome devices, including a midrange phone, before relying on the viewer for a class.

1. Start with a cold cache. Note the phone model, OS, browser, display refresh rate, headset, load time, and when the first rotation responds. Check portrait and landscape around the notch and browser bars. Confirm both study names stay legible during rotation and zoom. Switch focus by gaze and check that the film continues.
2. Watch a complete trial. Confirm the participant presses the key when her answer appears, both signals pause together and the stage changes preserve the chosen view. Try **Use touch**, then **Start VR**. Allow, deny and revoke motion permission in separate visits. Confirm the screen can be centered, the model stays stationary while looking around, and a tap works when the sensor is unavailable.
3. Check that the left and right images fuse comfortably with the intended lenses. Verify parallax, sharpness, horizon stability, text size, gaze alignment and exit without removing the phone. Stop immediately if uncomfortable.
4. Verify a short and a long dwell. Look away midway, look back and hold on `+ 5 mm`. One dwell should move one step. Recenter, select another plane, isolate a bundle and cycle the two simulation layers.
5. Measure frame intervals during rotation, a moving section and animated Networks in stereo. Record median and 95th percentile frame time, resolution, dropped frames, memory pressure and temperature after a sustained session. The target is about 60 fps where supported. No physical device performance claim is made here.
6. Check VoiceOver or TalkBack, larger text, contrast, keyboard focus and reduced motion. An automated accessibility scan cannot evaluate all interaction or visual comprehension needs.
