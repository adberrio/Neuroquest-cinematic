import { Anatomy } from '../core/anatomy.js';
import { Display, isSmall } from '../core/renderer.js';
import { readLink } from '../core/share.js';
import { $, prefersReduced, failStatic } from '../core/ui.js';
import { story } from './story.js';
import { Camera } from './camera.js';
import { controls } from './controls.js';
import { library } from './notes.js';
import { annotations } from './labels.js';
import { gestures } from './input.js';
import { opening, shouldOpen } from './opening.js';

const assetNames = {
  deep: 'deep anatomy',
  white: 'white matter',
  networks: 'tractography',
  sections: 'MRI volume',
};
async function main() {
  let ui,
    updateStory,
    book,
    previous = 0,
    drawLabels = true,
    stopped = false,
    wasMoving = false;
  const atlas = new Anatomy({ lite: isSmall(), reduced: prefersReduced.matches, event });
  const display = new Display($('brain'), {
    onLoss: () => {
      stopped = true;
      failStatic('The graphics context was lost. Reload NeuroQuest to try again.');
    },
  });
  display.scene.add(atlas.root);
  const camera = new Camera(display, atlas);
  const relabel = () => {
    drawLabels = true;
  };
  function layout(snap = false) {
    camera.fit(snap);
    relabel();
  }
  function event(type, field) {
    if (!ui) return;
    if (type === 'state') {
      ui.refresh();
      updateStory?.();
      relabel();
      if (['mode', 'view', 'plane', 'isolated', 'sliceOnly'].some((k) => k in field)) layout();
    }
    if (type === 'assets') {
      layout();
      if (field === 'sections' && atlas.sections && atlas.state.mode === 'section')
        atlas.dirty = true;
    }
    const keys = atlas.required();
    const missing = keys.find((k) => atlas.errors.has(k));
    const waiting = keys.find((k) => atlas.pending.has(k));
    $('loading').hidden = !waiting;
    $('problem').hidden = !missing;
    if (missing)
      $('problem').querySelector('span').textContent =
        'Could not load ' + assetNames[missing] + '. ';
    else if (waiting) $('loading').textContent = 'Loading ' + assetNames[waiting] + '…';
  }
  const replay = () =>
    opening(() => {
      layout(true);
    });
  if (shouldOpen()) replay();
  [book] = await Promise.all([library(), atlas.init()]);
  ui = controls({ atlas, camera, book, replay, layout, relabel });
  updateStory = story(atlas, book, relabel);
  gestures({ camera, atlas, ui, relabel, book });
  atlas.change(readLink(book, atlas.state), { snap: true });
  layout(true);
  if (location.hash === '#study') ui.study();
  // Same-document links (including browser history) do not reload modules.
  window.addEventListener('hashchange', () => {
    if (!$('opening').hidden) $('skip').click();
    const name = location.hash.slice(1);
    if (name === 'study') ui.study();
    else ui.mode(name || 'anatomy');
  });
  function resize() {
    display.size();
    layout(true);
  }
  window.addEventListener('resize', resize);
  document.fonts.ready.then(() => layout(true));
  prefersReduced.addEventListener?.('change', (e) => {
    atlas.reduced = e.matches;
    atlas.change({}, { snap: true });
  });
  document.addEventListener('visibilitychange', () => {
    previous = 0;
  });
  function frame(t) {
    if (stopped) return;
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const elapsed = previous ? Math.max(0, (t - previous) * 0.001) : 0;
    const dt = Math.min(1 / 15, elapsed);
    const blocked = !$('opening').hidden || document.querySelector('dialog[open]');
    previous = t;
    const zooming = camera.tick(dt),
      changed = atlas.tick(dt, blocked ? 0 : elapsed);
    updateStory();
    if (zooming || changed) {
      display.frame(t);
      display.renderer.render(display.scene, camera.eye);
    }
    const moving =
      zooming ||
      atlas.spin.quaternion.angleTo(atlas.rotationGoal) > 0.0002 ||
      $('brain').classList.contains('drag');
    if (moving) {
      $('labels').inert = true;
      $('labels').style.opacity = 0;
      wasMoving = true;
    } else if (wasMoving || drawLabels) {
      wasMoving = false;
      drawLabels = false;
      annotations(
        camera,
        book.regions,
        $('label-toggle').getAttribute('aria-pressed') === 'true',
        (id, side) => ui.choose(id, side),
      );
      $('labels').inert = false;
      $('labels').style.opacity = 1;
    }
  }
  requestAnimationFrame(frame);
}
main().catch((err) => {
  console.error('Interactive brain unavailable', err);
  failStatic(
    'The interactive brain could not load. Check WebGL 2 support or retry on a stable connection.',
  );
});
