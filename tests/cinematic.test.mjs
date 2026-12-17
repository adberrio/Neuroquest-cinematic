// Node 22+, no package install.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import * as T from '../vendor/three.module.js';
import { response } from '../src/core/reasoning.js';
import { readMeshes, readJSON } from '../src/core/assets.js';
import { anchor, rad } from '../src/cinema/graphics.js';
import { Rig, Panorama, heading } from '../src/cinema/rig.js';
import { duck, Soundtrack } from '../src/cinema/sound.js';
import { medialPoint, posteriorWhite } from '../src/cinema/anatomy.js';
import { grayMatter, whiteMatter, kinds } from '../src/cinema/morphology.js';
import { batch } from '../src/cinema/batches.js';
import {
  exposure,
  scenes,
  sceneAt,
  length,
  script,
  captionAt,
  captions,
  onsets,
  poseSeconds,
  participant,
  physiology,
  wayfinding,
} from '../src/cinema/story.js';

const read = (path) => readFile(new URL('../' + path, import.meta.url));
globalThis.fetch = async (url) => {
  assert.equal(url.protocol, 'file:');
  return new Response(await readFile(url));
};
const near = (x, y, epsilon = 1e-6) => assert.ok(Math.abs(x - y) < epsilon, [x, y].join(' vs '));

test('Six scenes and a single two-minute timeline match the voice production sheet', async () => {
  assert.deepEqual([...scenes, length], [0, 15, 40, 60, 85, 105, 120]);
  assert.deepEqual(scenes.map(sceneAt), [0, 1, 2, 3, 4, 5]);
  for (const t of [0, 15, 60, 85, 105, 120]) near(exposure(t), 0);
  for (const t of [5, 21, 40, 50, 69, 92, 111]) near(exposure(t), 1);
  const sheet = await readJSON('tools/cinema/script.json');
  assert.equal(sheet.length, script.length);
  for (const [i, [a, b, words]] of script.entries()) {
    near(a, sheet[i][0]);
    near(b, sheet[i][1], 0.25);
    assert.equal(words.replaceAll('|', ' '), sheet[i][2].replaceAll('|', ' '));
    assert.equal(sceneAt(a), sceneAt(b));
    near(duck((a + b) / 2), 0.51);
  }
  near(duck(0), 1);
  for (const [i, [a, b, words]] of captions.entries()) {
    assert.ok(a < b && a >= (i ? captions[i - 1][1] : 0));
    assert.equal(captionAt(a), words);
    assert.equal(captionAt((a + b) / 2), words);
    assert.notEqual(captionAt(b), words);
  }
  assert.equal(captionAt(120), '');
  assert.equal(captionAt(4.45), '');
});

test('The choice and neural input coincide on both trials. The BOLD kernel is slower and causal', () => {
  for (const [i, start] of onsets.entries()) {
    const when = start + 12 * poseSeconds;
    const chosen = participant(when);
    assert.equal(chosen.chosen, true);
    assert.equal(chosen.trialIndex, i + 1);
    assert.equal(chosen.pose, 24);
    assert.equal(chosen.answer, ['paper', 'bottle'][i]);
    assert.ok(physiology(when) > 0.69);
    assert.ok(physiology(when - 0.9) < 0.1);
    assert.equal(participant(when - 0.1).chosen, false);
    assert.deepEqual(
      [0, 4, 8, 12].map((n) => participant(start + n * poseSeconds).stageIndex),
      [0, 1, 2, 3],
    );
  }
  const h = Array.from({ length: 641 }, (_, i) => response(i / 20));
  const peak = h.indexOf(Math.max(...h)) / 20;
  assert.ok(peak >= 4.9 && peak <= 6);
  assert.equal(response(-0.01), 0);
  assert.ok(h[20] < 0.05 && h[40] > h[20] && h[40] < h[80]);
  assert.ok(response(16) < -0.05 && Math.abs(response(32)) < 0.001);
  // Rebuild the 32-second causal convolution with an independent summation order.
  for (const t of [0, 3.5, 10, 15, 19, 24.5, 38, 41]) {
    let sum = 0;
    for (let i = Math.max(0, (t - 32) * 40 + 1); i <= t * 40; i++)
      sum += physiology(i / 40) * response(t - i / 40);
    near(sum / (40 * 1.9), physiology(t, true));
  }
});

test('Pause, restart and seek also work in a completely silent showing', async () => {
  const clock = new Soundtrack();
  let now = 2.2;
  clock.now = () => now;
  await clock.prepare({ voice: false, score: false });
  clock.play();
  now += 9;
  near(clock.time(), 9);
  clock.pause();
  now += 11;
  near(clock.time(), 9);
  clock.seek(67);
  clock.play();
  now += 5.6;
  near(clock.time(), 72.6);
  clock.seek(0);
  now += 0.3;
  near(clock.time(), 0.3);
  now += 210;
  near(clock.time(), 120);
  clock.dispose();
  assert.ok(!clock.running && clock.closed);
});

test('The template callouts land in right DK precuneus and right cerebral white matter', async () => {
  const { peaks } = (await readJSON('data/evidence.json')).replication;
  assert.deepEqual(
    peaks.map((p) => p.name),
    ['Right precuneus', 'Right cerebral white matter'],
  );
  const display = ([x, y, z]) => [x, z, -y];
  for (const file of ['surface', 'detail']) {
    const right = (await readMeshes(file)).find((p) => p.name === 'Cortex_R');
    const landmark = medialPoint(right);
    assert.ok(
      landmark.distanceTo(new T.Vector3(...display(peaks[0].mni))) < 8,
      landmark.toArray().join(),
    );
    const sample = new T.Vector3();
    assert.ok(
      right.ids.some(
        (id, i) =>
          i % 2 === 0 &&
          id === 25 &&
          sample.fromBufferAttribute(right.geometry.attributes.position, i / 2).equals(landmark),
      ),
    );
  }
  assert.deepEqual(posteriorWhite, display(peaks[1].mni));
  const { origin, size } = await readJSON('assets/sections/grid.json');
  const [x, y, z] = posteriorWhite.map((v, i) => v - origin[i]);
  const grid = gunzipSync(await read('assets/sections/tissue.bin.gz'));
  assert.equal(grid[2 * ((z * size[1] + y) * size[0] + x) + 1], 41);
});

test('Head turns reveal fixed objects at ±55°. Recenter preserves a level horizon', () => {
  const scene = new T.Scene();
  const groups = [anchor(-55, 3.72, scene), anchor(0, 2.77, scene), anchor(55, 3.72, scene)];
  const camera = new T.PerspectiveCamera(72, 1, 0.095, 32);
  const record = groups.map((x) => x.position.clone());
  const control = new Panorama();
  for (const [i, yaw] of [-55, 0, 55].entries()) {
    control.reset();
    control.look(-yaw * rad, 0);
    camera.quaternion.copy(control.goal);
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    groups.forEach((g, index) => {
      assert.ok(g.getWorldPosition(new T.Vector3()).equals(record[index]));
      near(g.position.length(), index === 1 ? 2.77 : 3.72);
      const p = g.position.clone().project(camera);
      if (index === i) near(p.x, 0);
      else assert.ok(Math.abs(p.x) > 1 || p.z > 1);
    });
  }
  control.reset();
  control.look(3 * Math.PI, 0);
  near(Math.abs(heading(control.goal)), Math.PI);
  control.look(0, 2);
  near(control.pitch, Math.PI / 2);
  control.reading = new T.Quaternion().setFromEuler(new T.Euler(-0.61, 1.2, 0, 'YXZ'));
  control.recenter();
  near(heading(control.goal), 0);
  near(new T.Vector3(0, 0, -1).applyQuaternion(control.goal).y, Math.sin(-0.61));
  const direction = groups[2].position.clone().normalize();
  assert.equal(wayfinding(30, direction), '');
  assert.match(wayfinding(48, direction), /^‹/);
  assert.equal(wayfinding(66, direction), '');
});

test('Stereo pair uses parallel off-axis frusta with opposite disparities in front and behind focus', () => {
  const camera = new T.PerspectiveCamera(72, 1.08, 0.095, 32);
  camera.focus = 2.75;
  camera.updateProjectionMatrix();
  const pair = new T.StereoCamera();
  pair.eyeSep = 0.062;
  const q = new T.Quaternion().setFromEuler(new T.Euler(0.12, -0.96, 0.05, 'YXZ'));
  Rig.prototype.matrices.call({ camera, pair, split: true }, q);
  const { cameraL: l, cameraR: r } = pair;
  const position = (eye) => new T.Vector3().setFromMatrixPosition(eye.matrixWorld);
  near(position(l).distanceTo(position(r)), 0.062);
  for (const z of [1.6, camera.focus, 3.72]) {
    const target = new T.Vector3(0, 0, -z).applyQuaternion(q);
    const a = target.clone().project(l),
      b = target.clone().project(r);
    near(a.y, b.y);
    if (z === camera.focus) near(a.x, b.x);
    else assert.equal(Math.sign(a.x - b.x), Math.sign(camera.focus - z));
  }
});

function tissueStats(source) {
  const binned = batch(source);
  assert.ok(binned.length <= 48);
  const byKind = new Map(),
    axes = [0, 0, 0, 0, 0, 0];
  let spines = 0;
  const nFace = (a) => a.reduce((n, b) => n + b.index.length, 0);
  assert.equal(nFace(binned), nFace(source));
  for (const b of binned) {
    assert.equal(b.position.length, b.normal.length);
    assert.equal((b.position.length / 3) * 4, b.traits.length);
    assert.equal(b.shade.length, b.position.length / 3);
    assert.equal(b.spines.length, b.spineTraits.length * 8);
    assert.ok(b.index.every((index) => index < b.shade.length));
    assert.ok([b.traits, b.spines, b.spineTraits].every((t) => t.every(Number.isFinite)));
    if (b.extra) continue;
    spines += b.spines.length / 16;
    for (let i = 0; i < b.position.length; i += 3) {
      const k = Math.floor(b.traits[(i / 3) * 4]);
      byKind.set(k, (byKind.get(k) || 0) + 1);
      const length = Math.hypot(b.position[i], b.position[i + 1], b.position[i + 2]);
      assert.ok(length > 1.05 && length < 24);
      for (let j = 0; j < 3; j++) {
        const u = b.position[i + j] / length;
        if (Math.abs(u) > 0.9) axes[2 * j + Number(u > 0)]++;
      }
    }
  }
  assert.ok(
    axes.every((n) => n > 500),
    axes.join(),
  );
  return { byKind, spines };
}

test('Even the mobile cortical tier surrounds the eye with real cells, synapses, spines and vessels', () => {
  const cells = grayMatter(true);
  const { byKind, spines } = tissueStats(cells);
  for (const k of ['soma', 'branch', 'axon', 'bouton', 'synapse', 'vessel'])
    assert.ok(byKind.has(kinds[k]), k);
  assert.ok(!byKind.has(kinds.sheath) && spines > 150);
  const axon = cells.find((b) => Math.floor(b.traits[0]) === kinds.axon);
  const delay = (kind) =>
    axon.traits[axon.traits.findIndex((v, i) => i % 4 === 0 && Math.floor(v) === kind) + 1];
  near(delay(kinds.axon), 0);
  assert.ok(delay(kinds.bouton) > 0);
  near(delay(kinds.synapse) - delay(kinds.bouton), 0.095);
});

test('Myelinated bundles surround the eye, with discrete nodal delays and no cortical inputs', () => {
  const fibers = whiteMatter(true);
  const { byKind, spines } = tissueStats(fibers);
  assert.deepEqual([...byKind.keys()].sort(), [kinds.core, kinds.sheath]);
  assert.equal(spines, 0);
  for (const { traits } of fibers) {
    const arrivals = new Set();
    for (let i = 0; i < traits.length; i += 4)
      if (Math.floor(traits[i]) === kinds.core && traits[i + 3] === 1) arrivals.add(traits[i + 1]);
    const times = [...arrivals];
    assert.ok(times.length >= 7);
    for (let i = 1; i < times.length; i++)
      assert.ok(times[i] - times[i - 1] > 0.38 && times[i] - times[i - 1] < 0.52);
  }
});
