import * as T from '../../vendor/three.module.js';
import { clamp, center, pose, cutView } from '../core/anatomy.js';
import { $ } from '../core/ui.js';

export class Camera {
  constructor(display, atlas) {
    this.display = display;
    this.atlas = atlas;
    this.eye = new T.PerspectiveCamera(27, 1, 1, 1450);
    this.eye.position.z = 455;
    this.eye.updateMatrixWorld(true);
    this.ray = new T.Raycaster();
    this.zoom = 1;
    this.snapNext = true;
    this.offset = new T.Vector2();
    this.target = new T.Vector2();
    this.focused = false;
  }
  // Measure the silhouette in the requested pose, before zooming. A sample
  // of vertices fits oblique and longitudinal views better than a cube.
  measure(rotation) {
    const bounds = new T.Box2(),
      p = new T.Vector3(),
      v = new T.Vector2();
    for (const part of this.atlas.parts) {
      if (
        !part.outer ||
        (this.atlas.state.medialSide && part.side && part.side !== this.atlas.state.medialSide)
      )
        continue;
      const attr = part.geometry.attributes.position;
      const stride = Math.max(1, Math.floor(attr.count / 4200));
      for (let i = 0; i < attr.count; i += stride) {
        p.fromBufferAttribute(attr, i).sub(center).applyQuaternion(rotation);
        const scale = 455 / (455 - p.z);
        bounds.expandByPoint(v.set(p.x * scale, p.y * scale));
      }
    }
    return bounds;
  }
  fit(snap = false) {
    const { w, h } = this.display;
    const s = this.atlas.state;
    const rect = (id) => $(id).getBoundingClientRect();
    const header = document.querySelector('.topbar');
    const top = header.offsetHeight + header.offsetTop;
    const drawer = !$('reading').hidden ? 'reading' : !$('index').hidden ? 'index' : null;
    const portrait = (w <= 760 && h > 500) || (w <= 1100 && h > w);
    const film = rect('story');
    let l = portrait ? 0 : film.right + Math.min(24, w * 0.015),
      r = w,
      b = $('lower').offsetHeight ? $('lower').offsetTop : rect('transport').top - 7;
    if (drawer) {
      const box = rect(drawer);
      if (portrait) b = Math.min(box.top, film.top);
      else r = box.left - 8;
    }
    const landscape = h <= 500;
    const labels = $('label-toggle').getAttribute('aria-pressed') === 'true';
    if (portrait && !drawer) b = Math.min(b, film.top);
    if (drawer && !portrait && (w <= 1120 || landscape)) l = 0;
    const extra = !drawer && s.mode !== 'anatomy' && portrait ? 22 : 0;
    // Keep the study names in screen space, outside the fitted specimen.
    // The two in-scene symbols turn with the anatomy, including while dragging.
    const band = $('study-band');
    band.style.left = l + 'px';
    band.style.width = r - l + 'px';
    const t = top + band.offsetHeight + extra;
    this.frame = { l, r, t, b };
    const fw = r - l,
      fh = b - t;
    const rot = s.view === 'custom' ? this.atlas.rotationGoal : pose(s.view, s.side || 'R');
    const box = this.measure(rot);
    const size = box.getSize(new T.Vector2()),
      c = box.getCenter(new T.Vector2());
    if (size.x < 1 || size.y < 1) return;
    // Keep the outer anatomy filling most of the usable canvas. On tall
    // phones width is the constraint. The left and right gutters carry labels.
    const xFactor =
      labels && !drawer && s.mode === 'anatomy'
        ? portrait
          ? 0.92
          : fw < 620
            ? 0.89
            : 0.83
        : s.mode === 'section' && !drawer
          ? 0.81
          : 0.91;
    const yFactor =
      s.mode === 'anatomy' && !drawer && !s.selection
        ? 0.94
        : landscape
          ? 0.9
          : fh < 315
            ? 0.84
            : 0.9;
    this.base = Math.max(0.03, Math.min((fw * xFactor) / size.x, (fh * yFactor) / size.y));
    this.centerX = l + fw / 2;
    this.centerY = t + fh / 2;
    this.bias = c;
    this.demand(snap || this.snapNext);
    this.snapNext = false;
  }
  demand(snap = false) {
    if (!this.base) return;
    const { w, h } = this.display;
    const pixels = this.base * this.zoom;
    this.targetZoom = (pixels * (2 * 455 * Math.tan((this.eye.fov * Math.PI) / 360))) / h;
    const shift = this.focused ? 0 : this.base;
    this.target.set(
      w / 2 - this.centerX + shift * this.bias.x,
      h / 2 - this.centerY - shift * this.bias.y,
    );
    if (snap || this.atlas.reduced) {
      this.eye.zoom = this.targetZoom;
      this.offset.copy(this.target);
    }
    this.projection();
  }
  projection() {
    const { w, h } = this.display;
    this.eye.setViewOffset(w, h, this.offset.x, this.offset.y, w, h);
    this.eye.updateProjectionMatrix();
    this.atlas.dirty = true;
  }
  tick(dt) {
    if (
      !this.base ||
      (Math.abs(this.eye.zoom - this.targetZoom) < 0.00005 &&
        this.offset.distanceToSquared(this.target) < 0.001)
    )
      return false;
    const k = 1 - Math.exp(-dt * 16);
    this.offset.lerp(this.target, k);
    this.eye.zoom += (this.targetZoom - this.eye.zoom) * k;
    this.projection();
    return true;
  }
  magnify(value, now = false) {
    this.zoom = clamp(value, 0.52, 5.5);
    this.demand(now);
  }
  reset(refit = true) {
    this.zoom = 1;
    this.focused = false;
    this.atlas.resetFocus();
    if (this.atlas.reduced) this.atlas.snap();
    if (refit) this.fit();
  }
  focus(value = true) {
    if (!value) return this.reset();
    const b = this.atlas.bounds(true);
    if (b.isEmpty()) return;
    this.focused = true;
    b.getCenter(this.atlas.focusGoal);
    if (this.atlas.reduced) this.atlas.snap();
    const radius = b.getSize(new T.Vector3()).length();
    this.magnify(clamp(152 / Math.max(radius, 12), 1.25, 4.5));
  }
  hit(x, y) {
    this.eye.updateMatrixWorld(true);
    this.ray.setFromCamera(
      new T.Vector2((x / this.display.w) * 2 - 1, 1 - (y / this.display.h) * 2),
      this.eye,
    );
    return this.atlas.pick(this.ray);
  }
}
