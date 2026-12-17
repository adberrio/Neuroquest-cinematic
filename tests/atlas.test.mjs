// node --test tests/atlas.test.mjs • Node 22+, no installed modules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import * as T from '../vendor/three.module.js';
import { Anatomy, pose, views, cutView } from '../src/core/anatomy.js';
import { readJSON, readMeshes } from '../src/core/assets.js';
import { groups, parcels, lateral, supported, territory, voxel } from '../src/core/regions.js';
import { planes, clipPlane, clipped, screenSides } from '../src/core/sectioning.js';
import {
  channels,
  frameAt,
  Reasoning,
  cycle,
  duration,
  stages,
  trials,
  response,
  sample,
} from '../src/core/reasoning.js';
import { suggested } from '../src/core/networks.js';
import { Dwell } from '../src/vr/gaze.js';
import { orientation } from '../src/vr/motion.js';
import { ViewerRig } from '../src/vr/stereo.js';

globalThis.fetch = async (url) => {
  assert.equal(url.protocol, 'file:');
  return new Response(await readFile(url), { status: 200 });
};
const a = new Anatomy({ lite: true, reduced: true });
const regions = await readJSON('data/regions.json');
const pathways = await readJSON('data/pathways.json');
const refs = await readJSON('data/references.json');
const s = a.state;
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const near = (x, y, tolerance = 1e-6) =>
  assert.ok(Math.abs(x - y) < tolerance, [x, y].join(' vs '));

test('The complete bibliography resolves and every surface, tract and region has a note', () => {
  assert.deepEqual(new Set(Object.keys(regions)), new Set([...channels, 'precuneus', 'white']));
  assert.deepEqual(groups['Analogy literature'], channels);
  assert.deepEqual(Object.keys(suggested).sort(), [...channels].sort());
  assert.equal(suggested.white, undefined);
  assert.equal(suggested.precuneus, undefined);
  assert.deepEqual(new Set(Object.values(groups).flat()), new Set(Object.keys(regions)));
  assert.deepEqual(Object.keys(pathways).sort(), ['IFOF', 'ILF', 'SLF', 'all']);
  for (const [id, x] of Object.entries({ ...regions, ...pathways })) {
    const empirical = ['precuneus', 'white'].includes(id);
    if (empirical) {
      assert.equal(x.function, '', 'No specific function inferred from a peak');
      assert.equal(x.connections, '', 'No pathway inferred from a peak');
    }
    for (const key of [
      'reasoning',
      'limits',
      ...(empirical ? [] : ['function']),
      ...(regions[id] ? ['landmarks', 'atlas', 'location'] : ['route']),
      ...(channels.includes(id) ? ['connections'] : []),
    ]) {
      assert.ok(x[key].length > 10, id + ' ' + key);
    }
    assert.ok(x.refs.length);
    for (const PMID of x.refs) {
      assert.equal(refs[PMID].pmid, PMID);
      assert.ok(refs[PMID].title && refs[PMID].journal && refs[PMID].authors);
    }
  }
});
test('Empirical numbers and original figure remain independent of the atlas', async () => {
  const data = (await readJSON('data/evidence.json')).replication;
  assert.deepEqual([data.participants, data.df, data.contrast], [30, 29, 'Analogy > Semantic']);
  assert.deepEqual(
    data.peaks.map((p) => [p.name, p.mni, p.t, p.pFWE, p.extent]),
    [
      ['Right precuneus', [2, -66, 50], 7.47, '.003', 5],
      ['Right cerebral white matter', [38, -66, 36], 6.86, '.017', 1],
    ],
  );
  assert.equal(refs[data.original].doi, '10.1111/desc.12531');
  const original = await readFile(new URL('../' + data.image, import.meta.url));
  assert.equal(
    createHash('sha256').update(original).digest('hex'),
    'd5f1944b841a2b332e833cb6351aaea1e6a4dc08883dc98fdc7aa694b4cbf083',
  );
});
test('Four compressed GLBs decode. Normals, extents and all triangle indices are valid', async () => {
  for (const [name, n] of [
    ['surface', 5],
    ['detail', 5],
    ['deep', 21],
    ['white', 2],
  ]) {
    const meshes = await readMeshes(name);
    assert.equal(meshes.length, n);
    for (const { name, geometry: g } of meshes) {
      const { position: p, normal } = g.attributes;
      for (const index of g.index.array) if (index >= p.count) assert.fail('bad index ' + name);
      for (let i = 0; i < p.count; i += 33) {
        assert.ok(
          Math.abs(v().fromBufferAttribute(normal, i).length() - 1) < 0.02,
          name + ' normal ' + i,
        );
        assert.ok(v().fromBufferAttribute(p, i).length() < 160);
      }
      const mid = g.boundingBox.getCenter(v());
      if (name.endsWith('_L')) assert.ok(mid.x < 0, name);
      if (name.endsWith('_R')) assert.ok(mid.x > 0, name);
      if (name.startsWith('Cerebellum')) assert.ok(mid.z > 30 && mid.y < 0);
    }
  }
});
test('View matrices show the correct anatomical side, including both medial views', () => {
  const poles = {
    left: v(-1),
    right: v(1),
    anterior: v(0, 0, -1),
    posterior: v(0, 0, 1),
    superior: v(0, 1),
    inferior: v(0, -1),
  };
  assert.equal(Object.keys(views).length, 8);
  for (const [name, vec] of Object.entries(poles)) near(vec.applyQuaternion(pose(name)).z, 1);
  near(v(-1).applyQuaternion(pose('medial', 'R')).z, 1);
  near(v(1).applyQuaternion(pose('medial', 'L')).z, 1);
});
test('Section edge labels agree with the actual projected RAS axes after any flip', () => {
  const axes = { Left: v(-1), Right: v(1), Anterior: v(0, 0, -1), Posterior: v(0, 0, 1) };
  for (const [plane, p] of Object.entries(planes)) {
    for (const view of p.views) {
      const [left, right] = screenSides({ plane, view });
      near(axes[left].clone().applyQuaternion(pose(view)).x, -1);
      near(axes[right].clone().applyQuaternion(pose(view)).x, 1);
    }
    assert.equal(screenSides({ plane, view: 'custom' }), null);
  }
});
test('The first delayed section request finds the right label and respects manual positions', async () => {
  const atlas = new Anatomy({ lite: true, reduced: true });
  await atlas.init();
  atlas.select('precuneus', 'R', { locate: true });
  atlas.mode('section');
  assert.equal(atlas.renderState.mode, 'anatomy');
  assert.equal(atlas.parts.filter((p) => p.mesh.visible).length, 5);
  await atlas.load('sections');
  assert.equal(atlas.renderState.mode, 'section');
  assert.ok(atlas.state.position > 0);
  for (const plane of ['coronal', 'axial', 'sagittal']) {
    atlas.setPlane(plane);
    assert.equal(atlas.state.position, atlas.sections.middle('precuneus', 'R', plane));
    atlas.change({ position: 4 });
    atlas.setPlane(plane, true);
    assert.equal(atlas.state.position, 4);
  }
  atlas.dispose();
  const manual = new Anatomy({ lite: true, reduced: true });
  await manual.init();
  manual.select('precuneus', 'R', { locate: true });
  manual.mode('section');
  manual.change({ position: -12 });
  await manual.load('sections');
  assert.equal(manual.state.position, -12, 'Do not overwrite edits made during download');
  manual.dispose();
});
test('Each indexed region selects actual geometry on both detail levels', async () => {
  await Promise.all(['surface', 'deep', 'white'].map((k) => a.load(k)));
  for (const level of ['surface', 'detail']) {
    await a.load(level);
    for (const id of Object.keys(regions)) {
      for (const side of lateral[id] ? [lateral[id]] : ['L', 'R']) {
        a.select(id, side, { locate: true });
        const hits = a.parts.filter((p) => p.selected);
        assert.ok(hits.length > 0, id + ' missing ' + side);
        assert.equal(hits.length, 1);
        assert.equal(hits[0].side, side);
        assert.ok(!a.bounds(true).isEmpty());
        if (parcels[id]) {
          assert.ok(hits[0].geometry.attributes.region.array.some(Boolean));
          assert.equal(hits[0].id, 'hemisphere');
        }
      }
    }
  }
  a.restore();
});
test('Spatial index agrees with native Three.js intersections across both levels and poses', async () => {
  const atlas = new Anatomy({ lite: true, reduced: true });
  await Promise.all(['surface', 'deep'].map((k) => atlas.load(k)));
  for (const level of ['surface', 'detail']) {
    await atlas.load(level);
    for (const [mode, view] of [
      ['anatomy', 'home'],
      ['interior', 'right'],
    ]) {
      atlas.change({ mode, view, opacity: 0.25 });
      atlas.root.scale.setScalar(0.03);
      atlas.root.position.set(0.05, 0, -3);
      for (let n = 0; n < 12; n++) {
        const az = n * 0.61;
        const ray = new T.Raycaster(v(Math.sin(az), Math.cos(az), 3), v(0, 0, -1));
        const indexed = atlas.pick(ray);
        const callbacks = atlas.parts.map((p) => p.mesh.raycast);
        atlas.parts.forEach((p) => (p.mesh.raycast = T.Mesh.prototype.raycast));
        const native = atlas.pick(ray);
        atlas.parts.forEach((p, i) => (p.mesh.raycast = callbacks[i]));
        assert.equal(indexed?.id, native?.id);
        assert.equal(indexed?.side, native?.side);
        if (native) near(indexed.point.distanceTo(native.point), 0);
      }
    }
  }
  atlas.dispose();
});
test('Selection and exact hemisphere persist on mode changes and isolation restores', async () => {
  await Promise.all(['sections', 'networks'].map((k) => a.load(k)));
  a.select('precuneus', 'R', { locate: true });
  assert.equal(s.medialSide, 'R');
  for (const mode of ['interior', 'section', 'networks', 'anatomy']) {
    a.mode(mode);
    assert.equal(s.selection, 'precuneus');
    assert.equal(s.side, 'R');
  }
  a.select('white', 'L', { locate: true });
  const white = a.parts.find((p) => p.name === 'White_R');
  const putamen = a.parts.find((p) => p.name === 'Putamen_R');
  const shell = a.parts.find((p) => p.name === 'Cortex_R');
  assert.equal(s.view, 'right');
  assert.equal(s.side, 'R');
  assert.equal(white.alpha, 1);
  assert.equal(putamen.mesh.visible, false);
  assert.ok(white.mesh.renderOrder < shell.depth.renderOrder);
  a.change({ isolated: true });
  assert.deepEqual(
    a.parts.filter((p) => p.mesh.visible).map((p) => p.name),
    ['White_R'],
  );
  a.restore();
  assert.equal(a.parts.filter((p) => p.mesh.visible).length, 5);
  a.mode('interior');
  for (const alpha of [1, 0.5, 0]) {
    a.change({ opacity: alpha });
    const cortex = a.parts.find((p) => p.id === 'hemisphere');
    assert.equal(cortex.mesh.visible, alpha > 0);
    assert.equal(cortex.depth.visible, alpha > 0 && alpha < 1);
    assert.equal(cortex.uniforms.opacity.value, alpha);
  }
});
test('Three planes, every 1 mm step, two retained sides and same-label deep landmarks', () => {
  a.mode('section');
  const layer = a.sections;
  for (const [name, p] of Object.entries(planes)) {
    for (const flip of [false, true]) {
      a.setPlane(name, flip);
      assert.equal(s.view, cutView(name, flip));
      const c = clipPlane(s, new T.Vector4());
      const normal = v().setComponent(p.axis, p.sign * (flip ? -1 : 1));
      near(normal.clone().applyQuaternion(pose(s.view)).z, 1);
      assert.ok(clipped(normal.multiplyScalar(140), c));
    }
    a.setPlane(name);
    for (let mm = p.range[0]; mm <= p.range[1]; mm++) {
      s.position = mm;
      layer.update(s);
      const pos = layer.mesh.geometry.attributes.position;
      for (let i = 0; i < 4; i++) near(v().fromBufferAttribute(pos, i).getComponent(p.axis), mm);
      assert.ok(layer.texture.image.data.some(Boolean), name + ' empty ' + mm);
    }
  }
  for (const p of a.parts.filter((p) => !p.outer && p.id !== 'white')) {
    let hits = 0;
    const vertices = p.geometry.attributes.position;
    for (let i = 0; i < vertices.count; i += 17) {
      const coord = v().fromBufferAttribute(vertices, i);
      if (layer.pick(coord)?.id === p.id) hits++;
    }
    assert.ok(hits > 0, p.name);
  }
  assert.equal(voxel(53).id, 'hippocampus');
  assert.equal(voxel(53).side, 'R');
  assert.ok(layer.middle('hippocampus', 'L', 'sagittal') < 0);
  assert.ok(layer.middle('hippocampus', 'R', 'sagittal') > 0);
  assert.equal(layer.middle('central', '', 'sagittal'), null);
});
test('The three tract geometries are sampled, finite, selectable and pause without advancing', () => {
  a.restore();
  a.mode('networks');
  assert.equal(a.networks.bundles.length, 3);
  for (const b of a.networks.bundles) {
    const p = b.mesh.geometry.attributes.position;
    assert.ok(p.count > 1000);
    assert.ok(p.array.every((x) => Number.isFinite(x) && Math.abs(x) < 120));
    a.change({ tract: b.id, bundleOnly: true });
    assert.deepEqual(
      a.networks.bundles.filter((x) => x.mesh.visible).map((x) => x.id),
      [b.id],
    );
    const point = v().fromBufferAttribute(p, 24 * 2);
    const ray = new T.Raycaster(a.content.localToWorld(point).add(v(0, 0, 150)), v(0, 0, -1));
    assert.equal(a.pick(ray)?.tract, b.id);
  }
  a.reduced = false;
  a.change({ signals: true, playing: true });
  a.tick(0.05);
  const t = s.time;
  assert.ok(t > 0);
  for (const b of a.networks.bundles) near(b.uniforms.elapsed.value, t / cycle);
  a.change({ playing: false });
  a.tick(0.2);
  assert.equal(s.time, t);
  a.change({ playing: true, signals: false });
  a.tick(0.2);
  near(s.time, t + 0.2);
  for (const b of a.networks.bundles) assert.equal(b.uniforms.drive.value, 0);
  a.reduced = true;
});
test('Dwell cancels on departure, latches once and rejects stale frames', () => {
  const d = new Dwell(1);
  assert.equal(d.sample('one', 10).progress, 0);
  near(d.sample('one', 510).progress, 0.5);
  assert.equal(d.sample('two', 760).progress, 0);
  assert.equal(d.sample('two', 1260).fire, false);
  assert.equal(d.sample('two', 1760).fire, true);
  assert.equal(d.sample('two', 1900).fire, false);
  d.sample('', 1980);
  d.sample('', 2210);
  assert.equal(d.sample('two', 2300).progress, 0);
  assert.equal(d.sample('two', 4500).fire, false);
});
test('Sensor conventions, invalid samples and stereo parallax around a 2.45 m focal plane', () => {
  const q = (a, g) => orientation({ alpha: a, beta: 0, gamma: g }, 90);
  const start = q(0, -90).invert();
  const dir = (alpha, gamma) =>
    v(0, 0, -1).applyQuaternion(start.clone().multiply(q(alpha, gamma)));
  assert.equal(orientation({ alpha: null, beta: 0, gamma: -90 }, 90), null);
  near(dir(0, -90).z, -1);
  near(dir(18, -90).x, -Math.sin(Math.PI / 10));
  assert.ok(dir(0, -82).y < 0);
  a.restore();
  const rig = new ViewerRig({ scene: new T.Scene(), size() {}, w: 844, h: 390 }, a);
  rig.size(true, true);
  rig.matrices();
  near(rig.camera.aspect, 422 / 390);
  near(rig.pair.aspect, 1);
  const left = rig.pair.cameraL,
    right = rig.pair.cameraR;
  near(right.matrixWorld.elements[12] - left.matrixWorld.elements[12], 0.063);
  const eyeAt = (x, z) => rig.rayAt(x, 195).ray.intersectPlane(new T.Plane(v(0, 0, 1), z), v()).x;
  near(eyeAt(211, 2.45), 0);
  near(eyeAt(633, 2.45), 0);
  assert.ok(eyeAt(211, 2.1) < eyeAt(633, 2.1));
  a.dispose();
});

test('Each stage has an explanation and a literature source independent of the peak labels', () => {
  for (const stage of stages) {
    assert.ok(stage.explanation.length > 80);
    const paper = refs[stage.reference];
    assert.equal(paper.pmid, stage.reference);
    assert.match(paper.doi, /^10\./);
    assert.ok(stage.focus.every((key) => channels.includes(key)));
  }
});

test('The script owns all four solutions, picture assets, responses and trial transitions', async () => {
  assert.equal(trials.length, 4);
  assert.deepEqual(
    stages.map((s) => s.label),
    ['Observe', 'Retrieve', 'Map', 'Select', 'BOLD'],
  );
  const answers = ['foot', 'paper', 'bottle', 'account'];
  const assets = new Set(['participant']);
  for (const [i, t] of trials.entries()) {
    assert.equal(t.pictures.length, 3);
    assert.equal(t.options.length, 4);
    assert.notEqual(t.answer, t.foil);
    for (const id of [...t.pictures, ...t.options]) assets.add(id);
    const start = i * duration;
    for (const [j, stage] of stages.entries()) {
      const f = frameAt(start + stage.start);
      assert.equal(f.stageIndex, j);
      assert.equal(f.trialIndex, i);
      assert.equal(f.answer, answers[i]);
      assert.equal(f.chosen, j >= 3);
      assert.ok(f.caption.length > 20);
      assert.ok(stage.focus.every((k) => channels.includes(k)));
      if (j === 3) assert.equal(f.pose, 24, 'key down at the scripted response');
    }
    const before = frameAt(start + stages[3].start - 0.2);
    assert.ok(!before.chosen && before.pose < 24);
    assert.ok(frameAt(start + duration - 0.01).chosen);
    const next = frameAt(start + duration);
    assert.ok(!next.chosen && next.pose === 0);
    assert.equal(next.trialIndex, (i + 1) % trials.length);
  }
  for (const id of assets) {
    const data = await readFile(new URL('../assets/analogies/' + id + '.webp', import.meta.url));
    assert.equal(data.toString('ascii', 8, 12), 'WEBP');
  }
});
test('The delayed curve is causal, slower, has a tail and stays within plot bounds', () => {
  assert.equal(response(-1), 0);
  assert.equal(response(0), 0);
  assert.ok(response(5) > 0.99 && response(5) > response(1) && response(15) < 0);
  for (let n = 0; n <= channels.length; n++) {
    const max = [-Infinity, -Infinity],
      peak = [];
    for (let i = 0; i < duration * 20; i++) {
      const t = i / 20;
      for (const k of [0, 1]) {
        const value = sample(t, n, k);
        const plotY = 0.83 - value * (n ? 0.74 : 1.06);
        assert.ok(plotY > 0 && plotY < 1);
        near(value, sample(cycle + t, n, k));
        if (value > max[k]) {
          max[k] = value;
          peak[k] = t;
        }
      }
    }
    assert.ok(peak[1] > peak[0], 'regional BOLD peaks after the input in ' + n);
    assert.ok(max[0] > 0.45 && max[1] > 0.6);
  }
  assert.ok(sample(16, 0, 1) > sample(16, 0, 0) + 0.25);
  for (const t of [0, 7, 12, 20, 62, 83.98]) {
    for (const layer of [0, 1])
      near(
        sample(t, 0, layer),
        channels.reduce((sum, _, i) => sum + sample(t, i + 1, layer), 0) / channels.length,
      );
  }
});
test('Only the six literature landmarks can receive a simulated time course', () => {
  for (const side of ['L', 'R']) {
    for (let code = 0; code < 50; code++) {
      const id = channels.find(
        (k) => parcels[k].includes(code) && (!lateral[k] || lateral[k] === side),
      );
      assert.equal(territory(code, side), id ? channels.indexOf(id) + 1 : 0);
    }
    assert.equal(territory(25, side), 0);
    for (const key of ['hippocampus', 'thalamus', 'amygdala', 'hemisphere', 'cerebellum', 'motor'])
      assert.ok(!supported(key, side));
  }
  for (const key of ['precuneus', 'white']) assert.ok(!supported(key, 'L') && supported(key, 'R'));
  const lesson = new Reasoning(7);
  for (const signals of [false, true])
    for (const bold of [false, true]) {
      const f = lesson.frame({ signals, bold });
      near(f.values[0], 0);
      near(f.values[1], 0);
      for (let i = 1; i <= channels.length; i++) {
        near(f.values[i * 2], signals ? sample(f.time, i) : 0);
        near(f.values[i * 2 + 1], bold ? sample(f.time, i, 1) : 0);
      }
    }
});
test('Seeking, replay and layer switches preserve camera, cut, region and paused state', async () => {
  const atlas = new Anatomy({ lite: true, reduced: true });
  const s = atlas.state;
  await Promise.all(['surface', 'networks', 'sections'].map((k) => atlas.load(k)));
  atlas.select('ifg', 'L');
  atlas.mode('section');
  atlas.change({ position: -38, opacity: 0.33, time: 4, playing: false });
  atlas.rotate(0.5, 0.25);
  const angle = atlas.rotationGoal.clone();
  const verify = () => {
    assert.equal(s.position, -38);
    assert.equal(s.selection, 'ifg');
    assert.equal(s.side, 'L');
    assert.equal(s.opacity, 0.33);
    assert.equal(s.mode, 'section');
    near(atlas.rotationGoal.angleTo(angle), 0);
    assert.equal(atlas.sections.mesh.material.uniforms.activity.value, atlas.moment.values);
    for (const p of atlas.parts.filter((p) => p.id === 'hemisphere'))
      assert.equal(p.uniforms.activity.value, atlas.moment.values);
  };
  for (const op of ['previous', 'previous', 'next', 'next-trial', 'back-trial', 3, 0, 4]) {
    atlas.navigate(op);
    const start = s.time;
    assert.equal(s.playing, false);
    atlas.tick(1 / 60, 8.5);
    near(s.time, start);
    verify();
  }
  atlas.navigate('replay');
  assert.ok(s.playing);
  near(s.time % duration, 0);
  atlas.tick(0.01, 12);
  verify();
  assert.equal(atlas.moment.pose, 24);
  assert.equal(atlas.moment.answer, 'foot');
  atlas.change({ bold: false, signals: false });
  assert.ok(atlas.moment.values.every((v) => v === 0));
  verify();
  atlas.dispose();
});
test('Reduced motion uses static stage snapshots while the story advances and loops', () => {
  const r = new Reasoning();
  const get = () => r.frame({ signals: true, bold: true }, true);
  const a = get();
  r.advance(2.25);
  const b = get();
  assert.equal(a.modelTime, b.modelTime);
  assert.equal(a.pose, b.pose);
  r.seek(3, 3);
  assert.equal(get().pose, 24);
  r.move('next');
  r.move('next');
  assert.equal(r.time, 0);
  r.move('previous');
  assert.equal(r.time, 3 * duration + stages.at(-1).start);
});

test('The two static guides stay on right-sided template anatomy at both mesh resolutions', async () => {
  const atlas = new Anatomy({ lite: true });
  await atlas.load('sections');
  const { guides, sections } = atlas;
  assert.equal(atlas.state.focusMode, 'study');
  assert.deepEqual(sections.pick(guides.white.position), { id: 'white', side: 'R' });
  for (const level of ['surface', 'detail']) {
    await atlas.load(level);
    const { surface, depth } = guides.parcel;
    const right = atlas.parts.find((part) => part.name === 'Cortex_R');
    const { position, parcel } = surface.geometry.attributes;
    assert.equal(position, right.geometry.attributes.position);
    assert.equal(surface.geometry, depth.geometry);
    assert.ok(surface.geometry.index.count > 100);
    let foundAnchor = false;
    for (let i = 0; i < parcel.count; i++) {
      assert.equal(!!parcel.array[i], right.ids[i * 2] === 25);
      if (parcel.array[i] && v().fromBufferAttribute(position, i).equals(guides.precuneus.position))
        foundAnchor = true;
    }
    assert.ok(foundAnchor);
    for (const m of [surface, guides.white, guides.precuneus]) {
      assert.ok(m.visible);
      for (const name of ['activity', 'travel', 'drive', 'elapsed'])
        assert.ok(!(name in m.material.uniforms));
    }
  }
  const centers = [guides.precuneus.position.clone(), guides.white.position.clone()];
  for (let i = 0; i < stages.length; i++) {
    atlas.navigate(i);
    atlas.rotate(0.6, 0.3);
    atlas.tick(0.016, 0.25);
    for (const [idx, m] of [guides.precuneus, guides.white].entries()) {
      assert.ok(m.visible && m.position.equals(centers[idx]));
      assert.equal(m.material.uniforms.strength.value, 1);
    }
  }
  atlas.dispose();
  assert.equal(guides.white.parent, null);
  assert.equal(guides.parcel.surface.parent, null);
});

test('Only rendering contrast changes when switching study focus', async () => {
  const atlas = new Anatomy({ lite: true });
  await Promise.all(['surface', 'networks', 'sections'].map((k) => atlas.load(k)));
  atlas.select('ifg', 'L');
  atlas.change({ time: 5.4, playing: false });
  atlas.rotate(0.45, 0.1);
  const snapshot = { ...atlas.state },
    rotation = atlas.spin.quaternion.clone();
  const cortex = atlas.parts.find((p) => p.name === 'Cortex_L');
  const activity = atlas.moment.values.slice();
  const gain = cortex.uniforms.contextGain.value;
  assert.ok(gain > 0 && gain < 0.5);
  const drive = atlas.networks.bundles.map((b) => b.uniforms.drive.value);
  assert.ok(drive.some((value) => value > 0));
  atlas.change({ focusMode: 'network' });
  assert.equal(cortex.uniforms.contextGain.value, 1);
  for (const [i, b] of atlas.networks.bundles.entries())
    near(b.uniforms.drive.value * gain, drive[i]);
  assert.deepEqual(atlas.state, { ...snapshot, focusMode: 'network' });
  assert.deepEqual(atlas.moment.values, activity);
  assert.ok(atlas.spin.quaternion.equals(rotation));
  assert.ok(atlas.guides.precuneus.visible && atlas.guides.white.visible);
  atlas.change({ focusMode: 'study', isolated: true });
  assert.ok(!atlas.guides.precuneus.visible && !atlas.guides.white.visible);
  atlas.mode('networks');
  atlas.change({ bundleOnly: true });
  assert.ok(!atlas.guides.parcel.surface.visible && !atlas.guides.white.visible);
  atlas.mode('section');
  assert.equal(atlas.sections.mesh.material.uniforms.contextGain.value, gain);
  assert.ok(!atlas.guides.precuneus.visible && !atlas.guides.white.visible);
  atlas.change({ position: 8, selection: '', side: '', mri: true });
  const gray = atlas.sections.texture.image.data.slice();
  atlas.change({ focusMode: 'network', selection: 'white' });
  assert.deepEqual(atlas.sections.texture.image.data, gray);
  assert.equal(atlas.sections.mesh.material.uniforms.contextGain.value, 1);
  atlas.change({ mri: false });
  const image = atlas.sections.regions.image.data;
  let whiteCount = 0;
  for (let i = 0; i < image.length; i += 2) {
    if (!image[i + 1]) continue;
    assert.equal(image[i], 0, 'Selected white voxels have no simulation input');
    whiteCount++;
  }
  assert.ok(whiteCount > 100);
  atlas.dispose();
});

test('The study markers are pickable in the correct eye after rotation and zoom', async () => {
  const atlas = new Anatomy({ lite: true, reduced: true });
  await atlas.load('surface');
  const rig = new ViewerRig({ scene: new T.Scene(), size() {}, w: 844, h: 390 }, atlas);
  rig.size(true, true);
  for (const angle of [0, 0.7, -1.6]) {
    atlas.rotate(angle, angle * 0.2);
    rig.magnification = 1.32;
    rig.fit();
    rig.matrices();
    for (const [i, eye] of [rig.pair.cameraL, rig.pair.cameraR].entries()) {
      for (const id of ['white', 'precuneus']) {
        const m = atlas.guides[id];
        m.onBeforeRender({ getViewport: (viewport) => viewport.set(422 * i, 0, 422, 390) });
        const p = m.getWorldPosition(v()).project(eye);
        const ray = rig.rayAt(422 * i + 211 * (1 + p.x), 195 * (1 - p.y));
        assert.deepEqual(atlas.pick(ray), { id, side: 'R', guide: true });
      }
    }
  }
  atlas.dispose();
});

test('The right cortical overlay is inspectable through the surface in study focus', async () => {
  const atlas = new Anatomy({ lite: true, reduced: true });
  await atlas.load('surface');
  const camera = new T.PerspectiveCamera(27, 1, 1, 1450);
  camera.position.z = 455;
  camera.updateMatrixWorld();
  atlas.root.updateMatrixWorld(true);
  const p = atlas.guides.precuneus.getWorldPosition(v()).project(camera);
  const ray = new T.Raycaster();
  // No marker screen extents are set here, so this exercises only the mask.
  ray.setFromCamera(new T.Vector2(p.x + 0.004, p.y + 0.004), camera);
  assert.ok(atlas.guides.containsCortex(ray));
  assert.deepEqual(atlas.guides.hit(ray), { id: 'precuneus', side: 'R', guide: true });
  atlas.change({ focusMode: 'network' });
  assert.equal(atlas.guides.hit(ray), null);
  for (const id of channels) assert.ok(regions[id].role.length > 6);
  atlas.dispose();
});

test('Both focus modes trace only right white matter and label only the right precuneus on a cut', async () => {
  const atlas = new Anatomy({ lite: true, reduced: true });
  await atlas.load('sections');
  const section = atlas.sections;
  for (const focusMode of ['study', 'network']) {
    atlas.change({ mode: 'section', plane: 'axial', position: 20, focusMode });
    const { origin, stride, size } = section;
    const data = section.texture.image.data;
    const seen = new Set();
    for (let z = 0; z < size[2]; z++) {
      for (let x = 0; x < size[0]; x++) {
        const offset = 1 + z * stride[2] + (20 - origin[1]) * stride[1] + x * stride[0];
        const code = section.data[offset];
        if (![2, 41, 125, 175].includes(code)) continue;
        const at = 4 * (z * size[0] + x);
        const [r, g, b] = data.subarray(at, at + 3);
        const edge = [stride[0], -stride[0], stride[2], -stride[2]].some(
          (d) => section.data[offset + d] !== code,
        );
        if (code === 41 || code === 2) {
          assert.equal(
            b > r && b > g,
            code === 41 && edge,
            'violet restricted to right white boundary',
          );
        } else {
          assert.equal(g > r && g > b, code === 175, 'mint restricted to the right precuneus');
        }
        assert.equal(section.regions.image.data[at / 2], 0);
        seen.add(code);
      }
    }
    assert.deepEqual(seen, new Set([2, 41, 125, 175]));
  }
  atlas.dispose();
});
