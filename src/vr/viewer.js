import { Anatomy, views, modes, rad, clamp } from '../core/anatomy.js';
import { Display } from '../core/renderer.js';
import { planes } from '../core/sectioning.js';
import { lateral, displayName, focusModes, studyRegions } from '../core/regions.js';
import { channels } from '../core/reasoning.js';
import { Screening } from './screen.js';
import { readJSON } from '../core/assets.js';
import { readLink, pageLink } from '../core/share.js';
import {
  $,
  icons,
  rangeStyle,
  fullScreen,
  readPreference,
  remember,
  failStatic,
  prefersReduced,
} from '../core/ui.js';
import { Tracking } from './motion.js';
import { ViewerRig } from './stereo.js';
import { Dwell } from './gaze.js';
import { Targets } from './targets.js';

function cycle(list, item) {
  return list[(list.indexOf(item) + 1) % list.length];
}
const prompts = {
  deep: 'deep anatomy',
  white: 'white matter',
  networks: 'pathways',
  sections: 'sections',
};
async function main() {
  icons();
  const setup = $('setup'),
    session = $('session'),
    canvas = $('space');
  const eye = session.querySelector('.eye');
  const other = eye.cloneNode(true);
  other.setAttribute('aria-hidden', 'true');
  other.querySelectorAll('button').forEach((b) => (b.tabIndex = -1));
  eye.after(other);
  let active = false,
    split = false,
    busy = false,
    draw = true,
    noticeTimeout,
    lastTime = 0,
    visit = 0;
  let touchAim = false,
    pointer = null,
    ready = false,
    halted = false,
    targets,
    lastProbe = 0,
    hit,
    quietUntil = 0;
  const dwell = new Dwell();
  function setDwell() {
    dwell.duration = $('dwell').valueAsNumber * 1000;
    $('duration').textContent = $('dwell').valueAsNumber.toFixed(1) + ' s';
    rangeStyle($('dwell'));
    remember('dwell', $('dwell').value);
  }
  $('dwell').value = readPreference('dwell', '1.8');
  $('dwell').oninput = setDwell;
  setDwell();
  const dirty = () => {
    draw = true;
  };
  const display = new Display(canvas, {
    vr: true,
    onLoss: () => {
      halted = true;
      tracking.stop();
      failStatic('Graphics interrupted. Retry when your browser is ready.');
    },
  });
  const atlas = new Anatomy({ lite: true, reduced: prefersReduced.matches, event });
  const s = atlas.state,
    rig = new ViewerRig(display, atlas);
  const tracking = new Tracking(note, dirty);
  const [regions, paths] = await Promise.all([
    readJSON('data/regions.json'),
    readJSON('data/pathways.json'),
    atlas.init(),
  ]);
  const book = { regions, paths };
  targets = new Targets(rig, book);
  const screening = new Screening(rig, book);
  let lastStage = -1;
  atlas.change(readLink(book, s), { snap: true });
  ready = true;
  $('enter').disabled = $('touch').disabled = false;
  document.fonts.ready.then(() => {
    screening.key = '';
    targets.update(s);
    dirty();
  });
  function note(message) {
    clearTimeout(noticeTimeout);
    $('spoken').textContent = message;
    if (!active) {
      $('status').textContent = message;
      return;
    }
    const items = document.querySelectorAll('.toast');
    items.forEach((n) => {
      n.hidden = false;
      n.textContent = message;
    });
    noticeTimeout = setTimeout(() => items.forEach((n) => (n.hidden = true)), 3000);
  }
  function event(type, key) {
    if (!ready) return;
    if (type === 'state' || type === 'assets') {
      targets.update(s);
      session.setAttribute(
        'aria-label',
        'Phone VR, ' + s.mode + ' mode, ' + focusModes[s.focusMode],
      );
      rig.fit();
      dirty();
      $('back').href = pageLink('index.html', s);
    }
    if (type === 'loading' && atlas.required().includes(key)) note('Loading ' + prompts[key] + '…');
    if (
      type === 'assets' &&
      !atlas.errors.has(key) &&
      $('spoken').textContent === 'Loading ' + prompts[key] + '…'
    ) {
      session.querySelectorAll('.toast').forEach((n) => (n.hidden = true));
    }
    if (type === 'assets' && atlas.errors.has(key) && atlas.required().includes(key)) {
      note('Could not load ' + prompts[key] + '. Select this mode to retry.');
    }
  }
  function progress(f) {
    session.style.setProperty('--ring', f > 0 ? '1' : '0');
    session.style.setProperty('--dwell', String(100 - f * 100));
  }
  function pauseGaze(ms = 450) {
    dwell.reset();
    hit = null;
    lastProbe = 0;
    progress(0);
    quietUntil = performance.now() + ms;
  }
  function recenter(message) {
    touchAim = false;
    tracking.reset();
    rig.camera.quaternion.identity();
    pauseGaze(700);
    targets.focus('');
    targets.brighten();
    dirty();
    if (message) note(message);
  }
  function layout() {
    if (active && split && innerHeight > innerWidth) {
      split = false;
      tracking.stop();
      note('Portrait touch view. Turn sideways for split screen.');
    }
    $('vr').classList.toggle('split', split);
    session.hidden = !active;
    setup.hidden = active;
    if (!active) session.querySelectorAll('.toast').forEach((n) => (n.hidden = true));
    if (!active) {
      if (innerWidth < innerHeight) note('For split screen, first rotate to landscape.');
      else note('Use touch for a single view without motion access.');
    }
    if (!split) other.style.display = 'none';
    else other.style.display = '';
    rig.size(active, split);
    screening.layout(active);
    targets.group.visible = active;
    targets.brighten();
    targets.update(s);
    dirty();
    pauseGaze(400);
  }
  function toggleFull() {
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      return Promise.resolve(fullScreen()).catch(() =>
        note('Full screen unavailable in this browser.'),
      );
    }
    return Promise.resolve(fullScreen()).catch(() => {});
  }
  async function enter(motion) {
    if (active || busy) return;
    if (motion && innerWidth < innerHeight) {
      note('Rotate sideways to start VR, or choose Use touch.');
      return;
    }
    busy = true;
    const token = ++visit;
    // Request permission as part of the originating click, before any await.
    const permission = motion ? tracking.permission() : Promise.resolve(false);
    if (motion && !document.fullscreenElement && !document.webkitFullscreenElement) {
      Promise.resolve(fullScreen()).catch(() => {}); // The viewer can run windowed.
    }
    const permitted = await permission;
    busy = false;
    if (token !== visit) return;
    active = true;
    lastTime = 0;
    split = motion;
    layout();
    recenter();
    if (permitted && split) {
      tracking.start();
      note('Hold still for the initial center.');
    } else
      note(
        motion
          ? 'Motion unavailable. Drag to look, tap to select.'
          : 'Drag the brain to rotate. Tap to select.',
      );
    canvas.focus({ preventScroll: true });
  }
  function exit() {
    ++visit;
    active = false;
    $('back').href = pageLink('index.html', s);
    split = false;
    pointer = null;
    busy = false;
    tracking.stop();
    recenter();
    layout();
    if (document.fullscreenElement || document.webkitFullscreenElement) toggleFull();
    $('enter').focus({ preventScroll: true });
  }
  function resetSize() {
    atlas.resetFocus();
    rig.magnification = 1;
  }
  function describeRegion(id, side) {
    const region = regions[id];
    const name = displayName(regions, id, side);
    if (region.role && (s.mode === 'section' || s.mode === 'networks'))
      note(name + ' · ' + region.role);
    $('spoken').textContent = name + '. ' + region.function;
  }
  function activate(obj) {
    if (!obj) return;
    const id = obj.command;
    if (id === 'exit') return exit();
    if (id === 'center') return recenter('Centered');
    if (Object.hasOwn(focusModes, id)) {
      atlas.change({ focusMode: id });
      $('spoken').textContent = focusModes[id];
      return;
    }
    if (studyRegions.includes(id) || obj.guide) {
      const region = id || obj.id;
      resetSize();
      atlas.select(region, 'R', { locate: true });
      $('spoken').textContent =
        displayName(regions, region, 'R') +
        (region === 'white' ? '. Structural guide.' : '. Cortical guide.');
      return;
    }
    if (obj.tract) {
      atlas.change({ tract: obj.tract });
      note(paths[obj.tract].name);
      return;
    }
    if (obj.id) {
      if (s.isolated) return;
      atlas.select(obj.id, obj.side);
      describeRegion(obj.id, obj.side);
    } else if (modes.includes(id)) {
      resetSize();
      if (id === s.mode) {
        if (atlas.required().some((key) => atlas.errors.has(key))) atlas.retry();
        else if (s.selection) {
          atlas.select('');
          note('Selection cleared');
        }
      }
      atlas.mode(id);
    } else if (id === 'view') {
      atlas.change({ view: cycle(Object.keys(views), s.view) });
    } else if (id === 'right' || id === 'left') {
      atlas.rotate(((id === 'right' ? 1 : -1) * Math.PI) / 6, 0);
      targets.update(s);
    } else if (id === 'isolate') {
      if (s.mode === 'networks') atlas.change({ bundleOnly: !s.bundleOnly });
      else if (!s.selection) {
        resetSize();
        atlas.change({ view: 'home' });
      } else {
        if (!s.isolated) {
          const b = atlas.bounds(true);
          if (b.isEmpty()) {
            note('Choose a visible structure.');
            return;
          }
          b.getCenter(atlas.focusGoal);
        } else resetSize();
        atlas.change({ isolated: !s.isolated });
      }
    } else if (id === 'opacity') {
      const values = [1, 0.55, 0.2, 0];
      const nearest = values.reduce((x, y) =>
        Math.abs(x - s.opacity) < Math.abs(y - s.opacity) ? x : y,
      );
      resetSize();
      atlas.change({ opacity: cycle(values, nearest), isolated: false });
    } else if (id === 'region') {
      const next = cycle(channels, s.selection);
      resetSize();
      const side = lateral[next] || s.side || 'L';
      atlas.select(next, side);
      atlas.change({
        isolated: false,
        view: side === 'R' ? 'right' : 'left',
        ...(s.mode === 'interior' ? { opacity: Math.max(0.3, s.opacity) } : {}),
      });
      describeRegion(next, side);
    } else if (id === 'zoom') {
      rig.magnification = cycle([1, 1.32, 1.72, 0.8], rig.magnification);
      rig.fit();
      note('Zoom ' + Math.round(rig.magnification * 100) + '%');
    } else if (id === 'layers') {
      const layer = cycle([3, 1, 2, 0], Number(s.signals) + 2 * Number(s.bold));
      atlas.change({ signals: !!(layer & 1), bold: !!(layer & 2) });
      note(
        ['Simulations off', 'Neural signals only', 'Simulated BOLD only', 'Both simulations'][
          layer
        ],
      );
    } else if (['previous', 'next', 'replay'].includes(id)) {
      atlas.navigate(id);
    } else if (id === 'plane') {
      atlas.setPlane(cycle(Object.keys(planes), s.plane));
    } else if (id === 'more' || id === 'less') {
      atlas.change({ position: s.position + (id === 'more' ? 5 : -5) });
    } else if (id === 'flip') {
      atlas.setPlane(s.plane, !s.flip);
    } else if (id === 'path') {
      atlas.change({ tract: cycle(Object.keys(paths), s.tract) });
    } else if (id === 'play') {
      atlas.change({ playing: !s.playing });
    }
    dirty();
  }
  function pick(x, y) {
    const ray = rig.rayAt(x, y);
    return targets.hit(ray) || (screening.covers(ray) ? null : atlas.pick(ray));
  }
  function gaze(t) {
    // Harder mesh intersections run at a lower cadence than head tracking.
    // Controls and the rendered eyes always use the current camera matrix.
    if (!active || t < quietUntil || pointer || document.hidden) return;
    if (t - lastProbe >= 85) {
      const ray = rig.rayAt();
      hit = targets.hit(ray) || (screening.covers(ray) ? null : atlas.pick(ray));
      lastProbe = t;
      if (targets.focus(hit?.command || '')) dirty();
    }
    const id = hit?.command || hit?.tract || (hit?.id ? hit.id + hit.side : '');
    const selected = (hit?.id === s.selection && hit?.side === s.side) || hit?.tract === s.tract;
    const response = dwell.sample(selected ? '' : id, t);
    progress(response.progress);
    if (response.fire) {
      const fired = hit;
      progress(0);
      activate(fired);
      quietUntil = t + 350;
    }
  }

  $('enter').onclick = () => enter(true);
  $('touch').onclick = () => enter(false);
  $('full').onclick = toggleFull;
  $('split').onclick = () => {
    if (!split && innerHeight > innerWidth) {
      note('Turn sideways for split screen.');
      return;
    }
    split = !split;
    tracking.stop();
    layout();
    recenter('Touch view');
  };
  session.querySelectorAll('[data-action]').forEach(
    (b) =>
      (b.onclick = () => {
        if (b.dataset.action === 'exit') exit();
        else recenter('Centered');
      }),
  );
  canvas.addEventListener('pointerdown', (e) => {
    if (!active || pointer) return;
    pauseGaze(1000);
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false, down: performance.now() };
    targets.brighten();
    if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointer || pointer.id !== e.pointerId) return;
    const dx = e.clientX - pointer.x,
      dy = e.clientY - pointer.y;
    if (!pointer.drag && Math.hypot(dx, dy) < 5) return;
    pointer.drag = true;
    if (!tracking.active && split) {
      touchAim = true;
      tracking.look((dx * 1.4) / innerHeight, (dy * 1.4) / innerHeight);
    } else {
      atlas.rotate(dx * 0.009, dy * 0.009);
      targets.update(s);
    }
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    dirty();
  });
  for (const key of ['pointercancel', 'lostpointercapture', 'pointerup'])
    canvas.addEventListener(key, (e) => {
      if (!pointer || pointer.id !== e.pointerId) return;
      const dragged = pointer.drag,
        held = performance.now() - pointer.down;
      pointer = null;
      if (!dragged && key === 'pointerup') {
        if (split && held >= 750) recenter('Centered');
        else activate(pick(e.clientX, e.clientY));
      }
      if (dragged) $('back').href = pageLink('index.html', s);
      pauseGaze(800);
    });
  window.addEventListener('keydown', (e) => {
    if (!active || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') exit();
    else if (k === 'r') recenter('Centered');
    else if (k === 'f') toggleFull();
    else if (k === 'n') activate({ command: s.focusMode === 'study' ? 'network' : 'study' });
    else if (['1', '2', '3', '4'].includes(k)) activate({ command: modes[+k - 1] });
    else if (k === 'enter' && !e.target.closest('button')) activate(pick());
    else if (k.startsWith('arrow')) {
      const step = 4 * rad;
      touchAim = true;
      tracking.look(
        k === 'arrowleft' ? step : k === 'arrowright' ? -step : 0,
        k === 'arrowup' ? step : k === 'arrowdown' ? -step : 0,
      );
    } else if (k === ',' || k === '.') atlas.navigate(k === ',' ? 'previous' : 'next');
    else if (k === '+' || k === '=' || k === '-') {
      rig.magnification = clamp(rig.magnification * (k === '-' ? 0.83 : 1.2), 0.6, 2);
      rig.fit();
      dirty();
    } else if (k === ' ' && !e.target.closest('button')) activate({ command: 'play' });
    else if (k === '[' || k === ']') {
      if (s.mode === 'section') activate({ command: k === ']' ? 'more' : 'less' });
      else atlas.rotate(k === ']' ? 0.25 : -0.25, 0);
    } else return;
    e.preventDefault();
  });
  window.addEventListener('resize', layout);
  screen.orientation?.addEventListener?.('change', () => {
    tracking.reading = null;
    recenter();
  });
  document.addEventListener('visibilitychange', () => {
    lastTime = 0;
    pauseGaze(700);
    dirty();
  });
  prefersReduced.addEventListener?.('change', (e) => {
    atlas.reduced = e.matches;
    atlas.change({}, { snap: true });
  });
  function frame(t) {
    if (halted) return;
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const elapsed = lastTime ? Math.max(0, (t - lastTime) * 0.001) : 0;
    const dt = clamp(elapsed, 0.001, 0.067);
    lastTime = t;
    if (active) {
      if (rig.camera.quaternion.angleTo(tracking.goal) > 0.00005) {
        rig.camera.quaternion.copy(tracking.goal);
        dirty();
      }
      // Keep the setup and single-touch preview from making implicit choices.
      if ((tracking.active || (split && touchAim)) && !busy) gaze(t);
      if (targets.fade(t, dt, tracking.active && !atlas.reduced)) dirty();
      session.classList.toggle('tracking', !!tracking.active);
    }
    const changed = atlas.tick(dt, active ? elapsed : 0);
    if (active) {
      const f = atlas.moment;
      if (lastStage !== f.stageIndex) {
        lastStage = f.stageIndex;
        targets.update(s);
        dirty();
      }
      if (screening.update(f, s)) dirty();
    }
    if (changed || draw) {
      rig.render(t);
      draw = false;
    }
  }
  $('back').href = pageLink('index.html', s);
  $('back').addEventListener('click', () => {
    $('back').href = pageLink('index.html', s);
  });
  layout();
  requestAnimationFrame(frame);
}
main().catch((e) => {
  console.error('Phone atlas unavailable', e);
  failStatic('The phone viewer requires WebGL 2 and a compatible browser.');
});
