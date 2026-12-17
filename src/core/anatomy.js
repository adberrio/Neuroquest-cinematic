import * as T from '../../vendor/three.module.js';
import { readMeshes } from './assets.js';
import { indexSurface } from './picking.js';
import { surfacePair, applyOpacity } from './lighting.js';
import {
  names,
  halves,
  supported,
  lateral,
  territory,
  contextGain,
  contains,
  surfaceRegion,
  deep,
  cortical,
  medial,
} from './regions.js';
import { Sections, clipPlane, clipped, planes } from './sectioning.js';
import { Reasoning, cycle } from './reasoning.js';
import { Networks, suggested } from './networks.js';
import { StudyGuides } from './study.js';

export const modes = ['anatomy', 'interior', 'section', 'networks'];
export const views = {
  home: 'Three-quarter',
  left: 'Left lateral',
  right: 'Right lateral',
  anterior: 'Anterior',
  posterior: 'Posterior',
  superior: 'Superior',
  inferior: 'Inferior',
  medial: 'Medial',
};
export const center = new T.Vector3(0, 4, 17);
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const rad = Math.PI / 180;
export function pose(view, side = 'R') {
  const xy = {
    home: [10, 102],
    left: [0, 90],
    right: [0, -90],
    anterior: [0, 180],
    posterior: [0, 0],
    superior: [90, 0],
    inferior: [-90, 0],
    medial: [0, side === 'L' ? -90 : 90],
  }[view];
  return new T.Quaternion().setFromEuler(new T.Euler(xy[0] * rad, xy[1] * rad, 0, 'XYZ'));
}
export function cutView(plane, flip) {
  return planes[plane].views[flip ? 1 : 0];
}
export function initialState(reduced = false) {
  return {
    mode: 'anatomy',
    focusMode: 'study',
    view: 'home',
    medialSide: '',
    selection: '',
    side: '',
    isolated: false,
    opacity: 0.19,
    plane: 'sagittal',
    position: 0,
    flip: false,
    sliceOnly: false,
    mri: false,
    tract: 'all',
    bundleOnly: false,
    signals: true,
    bold: true,
    playing: true,
    time: 0,
  };
}

function createPart(src, lite) {
  const { name, geometry } = src;
  const id = names[name.split('_')[0]];
  const side = halves(name);
  const slots = new Uint8Array(geometry.attributes.position.count);
  if (id === 'hemisphere') {
    for (let i = 0; i < slots.length; i++) slots[i] = territory(src.ids[2 * i], side);
  }
  geometry.setAttribute('territory', new T.BufferAttribute(slots, 1));
  const pair = surfacePair(geometry, id, lite);
  const item = {
    ...src,
    ...pair,
    side,
    id,
    outer: ['hemisphere', 'brainstem', 'cerebellum'].includes(id),
    alpha: 0,
    goal: 0,
    selected: false,
    signature: null,
  };
  // Composite deep context first. Otherwise the nearest layer of the
  // cortical depth prepass hides every translucent nucleus underneath it.
  if (!item.outer) {
    item.depth.renderOrder = 16;
    item.mesh.renderOrder = 17;
  }
  item.mesh.name = name;
  indexSurface(item.mesh);
  item.mesh.userData.part = item;
  return item;
}
function mark(part, s) {
  const key = s.selection + s.side;
  if (part.signature === key) return;
  part.signature = key;
  const { geometry, ids, side, id } = part;
  const mask = geometry.attributes.region;
  const ok = s.selection && (!s.side || s.side === side);
  const all = ok && id === s.selection;
  mask.array.fill(all ? 255 : 0);
  part.selected = Boolean(all);
  if (ok && !all && id === 'hemisphere' && cortical(s.selection)) {
    for (let i = 0; i < mask.count; i++) {
      if (contains(s.selection, ids[i * 2], ids[i * 2 + 1])) {
        mask.array[i] = 255;
        part.selected = true;
      }
    }
  }
  mask.needsUpdate = true;
}
function visibility(p, s) {
  if (s.medialSide && p.side && p.side !== s.medialSide) return 0;
  if (s.mode === 'section') return p.outer && !s.sliceOnly ? 1 : 0;
  if (s.isolated && s.selection) return p.selected ? 1 : 0;
  if (s.mode === 'networks') {
    if (s.bundleOnly) return 0;
    if (p.id === 'white') return 0;
    if (p.selected && p.id !== 'hemisphere') return 0.75;
    return p.outer ? 0.135 : 0;
  }
  if (s.mode === 'anatomy') return p.outer ? 1 : 0;
  if (p.id === 'hemisphere') return s.opacity;
  if (p.id === 'white') return p.selected ? 1 : 0;
  // The white surface is a broad reference. Keep unrelated deep anatomy
  // in the background so it never competes with the two simulated layers.
  if (s.selection === 'white' && !p.selected) return p.outer ? 0.32 : 0;
  if (!p.outer) return 0.47;
  if (p.id === 'cerebellum' && !p.selected) return 0.35 + 0.65 * s.opacity;
  return 1;
}
function release(p) {
  p.mesh.removeFromParent();
  p.depth.removeFromParent();
  p.mesh.material.dispose();
  p.depth.material.dispose();
  p.geometry.dispose();
}
export class Anatomy {
  constructor({ lite = false, reduced = false, event = () => {} } = {}) {
    this.lite = lite;
    this.reduced = reduced;
    this.event = event;
    this.root = new T.Group();
    this.spin = new T.Group();
    this.content = new T.Group();
    this.root.add(this.spin);
    this.spin.add(this.content);
    this.content.position.copy(center).negate();
    this.state = initialState(reduced);
    this.spin.quaternion.copy(pose('home'));
    this.rotationGoal = this.spin.quaternion.clone();
    this.focusGoal = center.clone();
    this.lesson = new Reasoning();
    this.moment = this.lesson.frame(this.state, reduced);
    this.guides = new StudyGuides(this.content);
    this.parts = [];
    this.loaded = new Set();
    this.pending = new Map();
    this.errors = new Map();
    this.dirty = true;
  }
  async init() {
    try {
      await this.load('surface');
    } catch {
      await this.load('detail');
    }
    if (this.disposed) return;
    this.ready = true;
    this.event('ready');
    // The anatomy can be used immediately while the illustrative tracts load.
    this.load('networks').catch(() => {});
    if (!this.lite && !this.loaded.has('detail') && !navigator.connection?.saveData) {
      this.idle = setTimeout(() => this.load('detail').catch(() => {}), 1100);
    }
  }
  load(key) {
    if (this.loaded.has(key)) return Promise.resolve();
    if (this.pending.has(key)) return this.pending.get(key);
    this.errors.delete(key);
    const promise = this.install(key)
      .then(() => {
        if (this.disposed) return;
        this.loaded.add(key);
        if (key === 'sections' && this.findSection) {
          this.findSection = false;
          this.locateSection();
        }
        this.sync(this.ready && key !== 'detail');
      })
      .catch((err) => {
        this.errors.set(key, err);
        console.warn('NeuroQuest asset unavailable', key, err.message);
        throw err;
      })
      .finally(() => {
        this.pending.delete(key);
        if (!this.disposed) this.event('assets', key);
      });
    this.pending.set(key, promise);
    this.event('loading', key);
    return promise;
  }
  async install(key) {
    if (key === 'sections' || key === 'networks') {
      const layer = key === 'sections' ? await Sections.load() : await Networks.load(this.lite);
      if (this.disposed) {
        layer.dispose();
        return;
      }
      this[key] = layer;
      this.content.add(layer.mesh || layer.group);
      return;
    }
    const batch = (await readMeshes(key)).map((p) => createPart(p, this.lite));
    if (this.disposed) {
      batch.forEach(release);
      return;
    }
    if (key === 'detail') {
      for (const p of this.parts.filter((p) => p.outer)) release(p);
      this.parts = this.parts.filter((p) => !p.outer);
    }
    for (const p of batch) {
      if (p.id === 'hemisphere' && p.side === 'R') this.guides.setCortex(p);
      this.parts.push(p);
      this.content.add(p.depth, p.mesh);
    }
  }
  required() {
    const s = this.state;
    if (s.mode === 'section') return ['sections'];
    if (s.mode === 'networks') return ['networks'];
    if (s.mode === 'interior') return s.selection === 'white' ? ['deep', 'white'] : ['deep'];
    return [];
  }
  retry() {
    for (const k of this.required()) this.load(k).catch(() => {});
  }
  change(patch, { snap = false } = {}) {
    const s = this.state;
    if ('position' in patch || 'selection' in patch || 'mode' in patch) this.findSection = false;
    if ('time' in patch) this.lesson = new Reasoning(patch.time);
    Object.assign(s, patch);
    if (s.selection && lateral[s.selection]) s.side = lateral[s.selection];
    if ('view' in patch && s.view !== 'custom') {
      s.medialSide = s.view === 'medial' ? s.side || 'R' : '';
      this.rotationGoal.copy(pose(s.view, s.side || 'R'));
    }
    if ('plane' in patch || 'position' in patch)
      s.position = clamp(Math.round(s.position), ...planes[s.plane].range);
    this.sync(!snap);
    for (const key of this.required()) if (!this.errors.has(key)) this.load(key).catch(() => {});
    this.event('state', patch);
  }
  mode(mode) {
    const s = this.state;
    const enteringSection = mode === 'section' && s.mode !== mode;
    const patch = { mode, isolated: false, bundleOnly: false, sliceOnly: false, medialSide: '' };
    if (mode === 'section') patch.view = cutView(s.plane, s.flip);
    else if (s.mode === 'section' || s.medialSide) patch.view = 'home';
    if (mode === 'networks' && s.selection) patch.tract = suggested[s.selection] || 'all';
    if (mode === 'anatomy' && medial.has(s.selection)) patch.view = 'medial';
    this.resetFocus();
    this.change(patch);
    if (enteringSection) this.locateSection();
  }
  locateSection() {
    const s = this.state;
    if (s.mode !== 'section' || !s.selection) return;
    if (!this.sections) {
      this.findSection = true;
      return;
    }
    const position = this.sections.middle(s.selection, s.side, s.plane);
    if (position != null && position !== s.position) this.change({ position });
  }
  select(id, side = '', { locate = false } = {}) {
    const s = this.state;
    if (id && lateral[id]) side = lateral[id];
    if (id && !supported(id, side)) return;
    const patch = { selection: id, side, isolated: s.isolated && !!id };
    if (!id) {
      this.resetFocus();
      patch.isolated = false;
    }
    if (s.mode === 'networks' && id) {
      patch.tract = suggested[id] || 'all';
      patch.bundleOnly = false;
    }
    if (locate && id && !['section', 'networks'].includes(s.mode)) {
      patch.isolated = false;
      if (deep.has(id)) {
        patch.mode = 'interior';
        patch.opacity = Math.min(0.21, s.opacity);
        patch.view = side === 'R' ? 'right' : side === 'L' ? 'left' : 'home';
      } else {
        patch.view = medial.has(id) ? 'medial' : side === 'R' ? 'right' : 'left';
        if (s.mode === 'interior' && cortical(id)) patch.opacity = 0.85;
      }
      this.resetFocus();
    }
    if (!id && s.medialSide) patch.view = 'home';
    if (!locate && id && s.medialSide && side && s.medialSide !== side) patch.view = 'medial';
    this.change(patch);
    if (locate) this.locateSection();
  }
  setPlane(plane, flip = false) {
    const different = this.state.plane !== plane;
    this.resetFocus();
    this.change({ plane, flip, ...(different ? { position: 0 } : {}), view: cutView(plane, flip) });
    if (different) this.locateSection();
  }
  restore() {
    this.resetFocus();
    this.change({
      mode: 'anatomy',
      view: 'home',
      selection: '',
      side: '',
      sliceOnly: false,
      bundleOnly: false,
      isolated: false,
      plane: 'sagittal',
      position: 0,
      flip: false,
      mri: false,
      opacity: 0.19,
      tract: 'all',
    });
  }
  sync(animate) {
    // A failed or pending volume must never leave a hollow cut. Keep the
    // surface visible until the complete requested representation is ready.
    const waiting = this.required().some((k) => !this.loaded.has(k));
    const s = (this.renderState = waiting
      ? { ...this.state, mode: 'anatomy', isolated: false, sliceOnly: false, medialSide: '' }
      : this.state);
    for (const p of this.parts) {
      mark(p, s);
      const u = p.uniforms;
      u.contextGain.value = contextGain(s);
      u.isolate.value = s.isolated ? 1 : 0;
      u.dim.value = s.selection && !p.selected && s.mode === 'interior' ? 0.82 : 0;
      clipPlane(s, u.cut.value);
      p.goal = visibility(p, s);
      // Only the outer shell changes material opacity during transitions.
      const fade = p.outer && !s.medialSide && !s.isolated && s.mode !== 'section';
      if (!animate || this.reduced || !fade) p.alpha = p.goal;
      this.updateVisibility(p);
    }
    this.sections?.update(s);
    this.networks?.update(s);
    this.guides.update(s);
    this.animateLesson();
    if (!animate || this.reduced) this.snap();
    this.dirty = true;
  }
  updateVisibility(p) {
    const s = this.renderState;
    const keep =
      p.selected &&
      p.id === 'hemisphere' &&
      ((s.mode === 'interior' && s.opacity > 0) || (s.mode === 'networks' && !s.bundleOnly)) &&
      (!s.medialSide || p.side === s.medialSide);
    applyOpacity(p, p.alpha, keep);
  }
  snap() {
    this.spin.quaternion.copy(this.rotationGoal);
    this.content.position.copy(this.focusGoal).negate();
    for (const p of this.parts) {
      p.alpha = p.goal;
      this.updateVisibility(p);
    }
    this.dirty = true;
  }
  rotate(dx, dy) {
    this.spin.quaternion
      .premultiply(new T.Quaternion().setFromEuler(new T.Euler(dy, dx, 0)))
      .normalize();
    this.rotationGoal.copy(this.spin.quaternion);
    this.state.view = 'custom';
    this.dirty = true;
  }
  resetFocus() {
    this.focusGoal.copy(center);
    this.dirty = true;
  }
  bounds(selectedOnly = false) {
    const b = new T.Box3(),
      v = new T.Vector3();
    for (const p of this.parts) {
      if (selectedOnly ? !p.selected : !p.outer) continue;
      const { position, region } = p.geometry.attributes;
      if (!selectedOnly || p.id !== 'hemisphere') b.union(p.geometry.boundingBox);
      else
        for (let i = 0; i < position.count; i++) {
          if (region.array[i]) b.expandByPoint(v.fromBufferAttribute(position, i));
        }
    }
    return b;
  }
  // Controls change the single timeline. The specimen's pose, cut, user
  // selection and focus are entirely independent of the scripted stages.
  navigate(command) {
    if (typeof command === 'number') this.lesson.seek(command);
    else this.lesson.move(command);
    if (command === 'replay') this.state.playing = true;
    this.animateLesson();
    this.event('state', { time: this.state.time });
  }
  animateLesson() {
    const s = this.state;
    const f = (this.moment = this.lesson.frame(s, this.reduced));
    s.time = f.time;
    for (const p of this.parts) {
      if (p.id !== 'hemisphere') continue;
      p.uniforms.activity.value = f.values;
      p.uniforms.travel.value = this.reduced ? 0 : f.time;
    }
    if (this.sections) this.sections.mesh.material.uniforms.activity.value = f.values;
    this.networks?.tick(f, this.reduced);
    this.dirty = true;
  }
  tick(dt, elapsed = dt) {
    if (this.state.playing && elapsed > 0) {
      this.lesson.advance(Math.min(cycle, elapsed));
      const oldFrame = this.moment;
      const wasDirty = this.dirty;
      this.animateLesson();
      // When motion is reduced only the discrete stage snapshot changes.
      // The film and the timeline can run without redrawing static geometry.
      if ((!this.state.bold && !this.state.signals) || oldFrame.modelTime === this.moment.modelTime)
        this.dirty = wasDirty;
    }
    let draw = this.dirty;
    this.dirty = false;
    const s = this.state,
      t = 1 - Math.exp(-dt * 9.5);
    const q = this.spin.quaternion;
    if (q.angleTo(this.rotationGoal) > 0.0002) {
      q.slerp(this.rotationGoal, t);
      if (q.angleTo(this.rotationGoal) <= 0.0002) q.copy(this.rotationGoal);
      draw = true;
    }
    const destination = this.focusGoal.clone().negate();
    if (this.content.position.distanceToSquared(destination) > 1e-6) {
      this.content.position.lerp(destination, t);
      draw = true;
    }
    for (const p of this.parts)
      if (p.alpha !== p.goal) {
        p.alpha += (p.goal - p.alpha) * t;
        if (Math.abs(p.goal - p.alpha) < 0.002) p.alpha = p.goal;
        this.updateVisibility(p);
        draw = true;
      }
    return draw;
  }
  pick(ray) {
    const marker = this.guides.hit(ray);
    if (marker) return marker;
    const hit = this.intersect(ray);
    return hit?.tract || (hit && supported(hit.id, hit.side)) ? hit : null;
  }
  intersect(ray) {
    this.root.updateMatrixWorld(true);
    const s = this.renderState || this.state;
    if (s.mode === 'networks') {
      const path = this.networks?.hit(ray);
      if (path) return path;
    }
    const targets = this.parts.filter((p) => p.mesh.visible).map((p) => p.mesh);
    if (this.sections?.mesh.visible) targets.push(this.sections.mesh);
    const intersections = ray.intersectObjects(targets, false);
    let shell = null;
    for (const { object, face, point } of intersections) {
      const local = this.content.worldToLocal(point.clone());
      if (object === this.sections?.mesh) {
        const info = this.sections.pick(local);
        if (info) return { ...info, point, local };
        continue;
      }
      const p = object.userData.part;
      if (clipped(local, p.uniforms.cut.value)) continue;
      const { position, region } = p.geometry.attributes;
      const v = new T.Vector3();
      let best = Infinity,
        ix = -1;
      for (const index of [face.a, face.b, face.c]) {
        const d = v.fromBufferAttribute(position, index).distanceToSquared(local);
        if (d < best) {
          best = d;
          ix = index;
        }
      }
      if (s.isolated && p.selected) {
        if (!region.array[ix]) continue;
        return { id: s.selection, side: p.side, point, local };
      }
      const id = p.id === 'hemisphere' ? surfaceRegion(p.ids[ix * 2], p.ids[ix * 2 + 1]) : p.id;
      const hit = { id, side: p.side, point, local };
      if (p.id === 'hemisphere') {
        hit.parcel = p.ids[ix * 2];
        hit.landmark = p.ids[ix * 2 + 1];
      }
      if (p.goal < 0.65) {
        if (!shell || (shell.outer && !p.outer)) shell = { ...hit, outer: p.outer };
      } else return hit;
    }
    return shell;
  }
  dispose() {
    this.disposed = true;
    clearTimeout(this.idle);
    this.parts.forEach(release);
    this.parts = [];
    this.sections?.dispose();
    this.networks?.dispose();
    this.guides.dispose();
    this.root.removeFromParent();
  }
}
