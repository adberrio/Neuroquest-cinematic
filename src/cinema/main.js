import { Vector3 } from '../../vendor/three.module.js';
import { cover } from './cover.js';
import { Rig, Panorama, LookDown } from './rig.js';
import { Gallery } from './gallery.js';
import { Microcosm } from './tissue.js';
import { atmosphere, rad, distanceMap, transition } from './graphics.js';
import { Soundtrack, prefetch } from './sound.js';
import { length, simulationNote, exposure, windowed, captionAt, wayfinding } from './story.js';

const $ = (id) => document.getElementById(id);
const home = $('home'),
  theater = $('theater');
let view = $('view');
const eyes = $('eyes');
const second = eyes.firstElementChild.cloneNode(true);
second.setAttribute('aria-hidden', 'true');
for (const item of second.querySelectorAll('button')) item.tabIndex = -1;
eyes.append(second);
const query = (name) => [...eyes.querySelectorAll(name)];
const startButtons = query('[data-action=start]'),
  aimHints = query('.aim-hint'),
  counts = query('.count'),
  subtitles = query('.subtitle'),
  hints = query('.hint');
const endings = query('.finale'),
  notes = query('.disclaimer'),
  reticles = query('.reticle');
for (const n of notes) n.textContent = simulationNote;
const pauseButtons = query('[data-action=pause]');
const controls = ['voice', 'score', 'subtitles'];
const pressed = (id) => $(id).getAttribute('aria-pressed') === 'true';
const setText = (items, value) => {
  for (const el of items) if (el.textContent !== value) el.textContent = value;
};
const ignore = () => {};
const gesture = { passive: false };
let active;
export function currentFilm() {
  return active;
}
cover($('arbor'));
for (const id of controls)
  $(id).addEventListener('click', () => $(id).setAttribute('aria-pressed', String(!pressed(id))));
$('begin').addEventListener('click', () => begin(true));
$('preview').addEventListener('click', () => begin(false));
theater.addEventListener('click', (e) => {
  const action = e.target.closest('button')?.dataset.action;
  if (action) active?.command(action);
});
if (!navigator.connection?.saveData) {
  (window.requestIdleCallback || window.setTimeout)(() => prefetch());
}

function landscape() {
  if (!document.fullscreenEnabled || document.fullscreenElement) return;
  try {
    const request = theater.requestFullscreen({ navigationUI: 'hide' });
    request
      .then(() => {
        if (active?.split && document.fullscreenElement === theater)
          screen.orientation?.lock?.('landscape')?.catch(ignore);
      })
      .catch(ignore);
  } catch {
    /* iOS can require a physical turn instead. */
  }
}
async function begin(split) {
  if (active) return;
  $('problem').hidden = true;
  const stemOptions = Object.fromEntries(controls.map((id) => [id, pressed(id)]));
  const session = (active = new Session(split, stemOptions));
  try {
    await session.open();
  } catch (error) {
    if (active === session) session.fail(error);
  }
}

class Session {
  constructor(split, settings) {
    this.split = split;
    this.settings = settings;
    this.clock = new Soundtrack();
    this.head = new Panorama();
    this.events = new AbortController();
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.manualUntil = 0;
    this.drag = null;
    this.started = false;
    this.paused = false;
    this.wait = split ? 45 : 0;
    this.counting = false;
    this.startRequested = false;
    this.forward = new Vector3();
    this.keys = new Set();
    this.last = 0;
    this.frame = this.frame.bind(this);
  }
  get held() {
    return document.hidden || this.portrait;
  }
  async wake() {
    if (this.lock || this.requestingWake || !navigator.wakeLock || this.held) return;
    this.requestingWake = true;
    try {
      const lease = await navigator.wakeLock.request('screen');
      if (active !== this) {
        lease.release().catch(ignore);
        return;
      }
      this.lock = lease;
      lease.addEventListener(
        'release',
        () => {
          if (this.lock === lease) this.lock = null;
        },
        { once: true },
      );
    } catch {
      /* Optional on a low battery or in an embedded browser. */
    } finally {
      this.requestingWake = false;
    }
  }
  async open() {
    home.hidden = true;
    document.body.classList.add('touring');
    theater.hidden = false;
    theater.className = 'waiting' + (this.split ? ' split' : '');
    view.focus({ preventScroll: true });
    setText(hints, '');
    setText(subtitles, '');
    setText(counts, '');
    this.pauseIcon();
    // These APIs require activation from the original click. Do not await
    // downloads, fullscreen, or one another before initiating all three.
    const consent = this.split ? this.head.permission() : Promise.resolve(false);
    const audio = this.clock.prepare(this.settings, consent);
    audio.catch(ignore);
    if (this.split) landscape();
    this.rig = new Rig(view, this.split, () => this.fail(Error('Graphics interrupted')));
    this.sky = atmosphere();
    this.distance = distanceMap();
    this.veil = transition();
    this.rig.scene.add(this.sky, this.veil);
    this.row = new LookDown(this.rig.scene);
    this.micro = new Microcosm(this.rig);
    this.gallery = new Gallery(
      this.rig.scene,
      this.rig.lean || this.split,
      this.micro.uniforms.grain,
    );
    this.input();
    this.resize();
    const build = Promise.all([
      this.gallery.load(),
      this.micro.load(),
      audio,
      document.fonts.ready,
    ]);
    build.catch(ignore);
    this.handle = requestAnimationFrame(this.frame);
    const granted = await consent;
    if (active !== this) return;
    if (granted) this.head.start();
    this.wake();
    await build;
    if (active !== this) return;
    if (this.settings.voice && !this.clock.stems.has('voice')) {
      this.settings.subtitles = true;
      this.audioHint = 'Narration unavailable · Subtitles on';
    } else if (this.settings.score && !this.clock.stems.has('score')) {
      this.audioHint = 'Music unavailable';
    }
    // Warm up shader programs and the opening image textures before the
    // audio clock starts. Compiling geometry never advances the story.
    this.rig.matrices(this.head.goal);
    this.gallery.update(
      11,
      this.rig.fit,
      true,
      this.rig.low,
      this.rig.camera.getWorldDirection(this.forward),
    );
    const renderer = this.rig.display.renderer;
    await renderer.compileAsync(this.rig.scene, this.rig.camera);
    if (active !== this) return;
    this.rig.render(performance.now());
    // A cold GPU can still be uploading textures after render() returns.
    // Poll without blocking the main thread before exposing either VR start path.
    if (this.split) {
      const gl = renderer.getContext();
      const ready = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (ready) {
        gl.flush();
        while (gl.clientWaitSync(ready, 0, 0) === gl.TIMEOUT_EXPIRED) {
          await new Promise(requestAnimationFrame);
          if (active !== this) return;
        }
        gl.deleteSync(ready);
      }
    }
    this.beginWait = performance.now();
  }
  resize() {
    this.rig.resize();
    this.still = false;
    const vertical = this.split && innerHeight > innerWidth;
    const changed = vertical !== this.portrait;
    this.portrait = vertical;
    $('turn').hidden = !vertical;
    if ('inert' in eyes) eyes.inert = vertical;
    if (changed) this.hold();
  }
  hold() {
    this.last = 0;
    if (this.held) {
      if (this.counting) this.countdown(false);
      this.clock.pause();
      this.keys.clear();
      this.drag = null;
      return;
    }
    if (!this.started && this.beginWait != null) this.beginWait = performance.now();
    if (this.started && !this.paused) this.clock.play();
    this.wake();
  }
  input() {
    const on = (target, type, fn, opts) =>
      target.addEventListener(type, fn, { ...opts, signal: this.events.signal });
    on(window, 'resize', () => this.resize());
    on(document, 'fullscreenchange', () => this.resize());
    on(document, 'visibilitychange', () => this.hold());
    on(window, 'pagehide', () => this.close());
    on(window, 'blur', () => this.keys.clear());
    on(window, 'keydown', (e) => {
      if (e.key === 'Escape') {
        this.close();
        return;
      }
      if (!this.started || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target.closest('button') && ['Enter', ' '].includes(e.key)) return;
      const code = e.key.toLowerCase();
      const action = { ' ': 'pause', k: 'pause', r: 'restart', c: 'center' }[code];
      if (action) {
        e.preventDefault();
        if (!e.repeat) this.command(action);
      } else if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        if (!this.split && e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          this.clock.seek(this.clock.time() + (e.key === 'ArrowLeft' ? -5 : 5));
        } else this.keys.add(e.key);
      }
    });
    on(window, 'keyup', (e) => this.keys.delete(e.key));
    on(view, 'pointerdown', (e) => {
      if (!e.isPrimary || !this.started) return;
      view.setPointerCapture(e.pointerId);
      this.drag = { x: e.clientX, y: e.clientY, distance: 0 };
      view.focus({ preventScroll: true });
    });
    on(view, 'pointermove', (e) => {
      if (!e.isPrimary) return;
      const p = this.drag;
      if (!p) {
        if (e.pointerType === 'mouse') this.showControls();
        return;
      }
      const x = e.clientX - p.x,
        y = e.clientY - p.y;
      const scale = (this.rig.camera.fov * rad) / Math.max(1, this.rig.display.h);
      this.head.look(x * scale, y * scale);
      p.distance += Math.hypot(x, y);
      p.x = e.clientX;
      p.y = e.clientY;
    });
    on(view, 'pointerup', (e) => {
      if (!e.isPrimary) return;
      if (this.drag && this.drag.distance < 8) this.showControls();
      this.drag = null;
    });
    on(view, 'pointercancel', () => {
      this.drag = null;
    });
    on(view, 'contextmenu', (e) => e.preventDefault(), gesture);
    on(eyes, 'pointermove', () => this.showControls());
    on(eyes, 'focusin', () => this.showControls());
  }
  showControls() {
    if (!this.started) return;
    // Showing a touch control must not wait on the next GPU frame.
    this.manualUntil = performance.now() + (this.split ? 5500 : 3000);
    theater.classList.add('manual');
    theater.classList.remove('quiet');
  }
  pauseIcon() {
    for (const button of pauseButtons) {
      button.title = this.paused ? 'Resume' : 'Pause';
      button.setAttribute('aria-label', button.title);
      const path = button.querySelector('path');
      path.setAttribute('d', this.paused ? 'M6 4 19 12 6 20Z' : 'M8 5v14m8-14v14');
      path.setAttribute('fill', this.paused ? 'currentColor' : 'none');
      path.setAttribute('stroke-width', this.paused ? '1.2' : '3');
    }
  }
  command(action, gaze = false) {
    if (action === 'exit') {
      this.close();
      return;
    }
    if (action === 'start') {
      // Collapse simultaneous taps into the next film frame, just like gaze.
      if (this.counting && !this.held) this.startRequested = true;
      return;
    }
    if (!this.started) return;
    if (action === 'pause') this.paused = !this.paused;
    if (action === 'center') this.head.recenter();
    if (action === 'restart') {
      this.clock.pause();
      this.clock.seek(0);
      this.paused = false;
    }
    if (this.paused || this.held) this.clock.pause();
    else this.clock.play();
    this.pauseIcon();
    if (!gaze) this.showControls();
    if (!gaze && document.activeElement?.matches('button')) view.focus({ preventScroll: true });
  }
  countdown(visible) {
    this.counting = visible;
    this.startRequested = false;
    this.armed = false;
    this.row.dwell.reset();
    theater.classList.toggle('counting', visible);
    theater.classList.remove('aiming', 'on-target');
    eyes.style.removeProperty('--aim');
    eyes.style.removeProperty('--dwell');
    for (const button of startButtons) button.disabled = !visible;
  }
  aimStart(now) {
    if (!this.head.active) {
      setText(aimHints, 'Place your phone in the headset.');
      return false;
    }
    // A headset can be handed over facing down. Require a level view first.
    // Follow pitch at any heading so the touch targets stay still in both eyes.
    const dir = this.forward.set(0, 0, -1).applyQuaternion(this.head.goal);
    const pitch = Math.atan2(-dir.y, Math.hypot(dir.x, dir.z));
    if (!this.armed) {
      if (Math.abs(pitch) >= 7 * rad) {
        setText(aimHints, 'Look straight ahead to aim.');
        return false;
      }
      this.armed = true;
      theater.classList.add('aiming');
    }
    const y = 0.5 + Math.tan(pitch) / (2 * Math.tan(this.rig.camera.fov * rad * 0.5));
    const pixel = y * eyes.clientHeight;
    const target = startButtons[0].getBoundingClientRect();
    const hit = pixel >= target.top && pixel <= target.bottom;
    const { progress, fire } = this.row.dwell.sample(hit ? 'start' : '', now);
    theater.classList.toggle('on-target', hit);
    if (hit) {
      setText(aimHints, 'Hold still to start.');
      eyes.style.setProperty('--dwell', progress);
    } else {
      setText(
        aimHints,
        pixel > target.bottom ? 'Look up slightly.' : 'Look down slightly and hold.',
      );
      eyes.style.setProperty('--aim', 100 * y + '%');
    }
    return fire;
  }
  waitFrame(now) {
    if (this.beginWait == null || this.held) return;
    const left = Math.ceil(this.wait - Math.max(0, now - this.beginWait) / 1000);
    if (left > 0 && !this.startRequested) {
      if (!this.counting) this.countdown(true);
      setText(counts, String(left));
      if (!this.aimStart(now)) return;
    }
    if (this.counting) this.countdown(false);
    if (this.split) this.head.recenter();
    this.started = true;
    this.clock.play();
    theater.classList.remove('waiting');
    view.focus({ preventScroll: true });
    this.last = now;
  }
  frame(now) {
    if (active !== this) return;
    try {
      if (!this.started) this.waitFrame(now);
      if (this.started && !this.held) {
        const dt = Math.min(0.07, (now - this.last) * 0.001);
        this.last = now;
        const rate = dt * 1.18;
        this.head.look(
          rate * (this.keys.has('ArrowLeft') - this.keys.has('ArrowRight')),
          rate * (this.keys.has('ArrowUp') - this.keys.has('ArrowDown')),
        );
        this.rig.matrices(this.head.goal);
        const hit = this.row.update(
          this.rig.camera,
          now,
          this.split && this.head.active,
          this.paused,
        );
        theater.classList.toggle('gazing', !!hit);
        if (hit) {
          for (const item of reticles)
            item.style.setProperty('--angle', 360 * hit.progress + 'deg');
          if (hit.action) this.command(hit.action, true);
        }
        if (active !== this) return;
        const t = this.clock.time();
        if (t >= length) {
          this.close();
          return;
        }
        this.render(t, now);
      }
      this.handle = requestAnimationFrame(this.frame);
    } catch (error) {
      this.fail(error);
    }
  }
  render(t, now) {
    const manual = this.paused || now < this.manualUntil;
    theater.classList.toggle('manual', manual);
    theater.classList.toggle('quiet', !manual);
    this.rig.camera.getWorldDirection(this.forward);
    const hint =
      (t < 3.65 && this.audioHint) ||
      wayfinding(t, this.forward) ||
      (!manual && !this.head.active && t > 0.45 && t < 3.35 ? 'Drag to look around' : '');
    setText(hints, hint);
    const line = this.settings.subtitles ? captionAt(t) : '';
    setText(subtitles, line);
    const note = windowed(t, 58.96, 59.87, 62.27, 63.65);
    const title = windowed(t, 115.48, 116.94, 119.19, 119.98);
    for (const el of notes) {
      el.style.opacity = note;
      if (el.textContent !== (note ? simulationNote : ''))
        el.textContent = note ? simulationNote : '';
    }
    for (const el of endings) el.style.opacity = title;
    const spoken = note > 0.4 ? simulationNote : line;
    if ($('line').textContent !== spoken) $('line').textContent = spoken;
    const fade = 1 - exposure(t);
    this.veil.visible = fade > 0.001;
    this.veil.material.uniforms.opacity.value = fade;
    // Keep keyboard, gaze and heading live when the story is paused.
    // A stationary visitor does not need to redraw the same two images.
    const gaze = this.row.root.visible;
    if (
      !this.clock.running &&
      !gaze &&
      this.still &&
      t === this.time &&
      this.lastLook?.equals(this.head.goal)
    )
      return;
    this.still = !this.clock.running && !gaze;
    if (this.still) this.lastLook = this.head.goal.clone();
    const u = this.sky.material.uniforms;
    u.mixTissue.value = t >= 60 && t < 105 ? 1 : 0;
    u.myelin.value = t >= 85 ? 1 : 0;
    u.distant.value = this.distance[u.myelin.value];
    this.gallery.update(t, this.rig.fit, this.reduced, this.rig.low, this.forward);
    this.micro.update(t, this.reduced);
    this.rig.render(now);
    this.time = t;
  }
  fail(error) {
    if (active !== this) return;
    console.warn('Film unavailable', error);
    this.close();
    $('problem').textContent =
      'Playback was interrupted. Check the connection and WebGL support, then try again.';
    $('problem').hidden = false;
  }
  close() {
    if (active !== this) return;
    active = null;
    if (this.counting) this.countdown(false);
    this.events.abort();
    cancelAnimationFrame(this.handle);
    this.clock.dispose();
    this.head.stop();
    // A fresh canvas also releases Display's context-loss listener and
    // allows the next session to choose its own stereo context options.
    const next = view.cloneNode(false);
    view.replaceWith(next);
    view = next;
    this.lock?.release().catch(ignore);
    this.distance?.forEach((map) => map.dispose());
    this.row?.dispose();
    this.micro?.dispose();
    this.gallery?.dispose();
    this.rig?.dispose();
    $('line').textContent = '';
    theater.hidden = true;
    document.body.classList.remove('touring');
    home.hidden = false;
    if (this.split && document.fullscreenElement === theater) {
      try {
        screen.orientation?.unlock?.();
      } catch {}
      document.exitFullscreen().catch(ignore);
    }
    $(this.split ? 'begin' : 'preview').focus({ preventScroll: true });
  }
}
