import { $ } from '../core/ui.js';
import { clamp } from '../core/anatomy.js';
import { displayName } from '../core/regions.js';

function distance(pointers) {
  const [a, b] = pointers.values();
  return Math.hypot(a.x - b.x, a.y - b.y);
}
export function gestures({ camera, atlas, ui, relabel, book }) {
  const canvas = $('brain'),
    hover = $('hover'),
    pointers = new Map();
  let drag = false,
    start = 0,
    initial = 1,
    timer,
    hoverTime = 0,
    point;
  const hoverTest = () => {
    if (!point || pointers.size || !atlas.ready) return;
    hoverTime = performance.now();
    const { x, y } = point;
    const hit = camera.hit(x, y);
    hover.hidden = !hit;
    canvas.style.cursor = hit ? 'pointer' : 'grab';
    if (!hit) return;
    hover.textContent = hit.tract
      ? book.paths[hit.tract].name
      : displayName(book.regions, hit.id, hit.side);
    hover.style.left = clamp(x + 18, 6, innerWidth - hover.offsetWidth - 8) + 'px';
    hover.style.top = clamp(y + 18, 6, innerHeight - hover.offsetHeight - 8) + 'px';
  };
  const leave = () => {
    point = null;
    clearTimeout(timer);
    hover.hidden = true;
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    leave();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
    if (pointers.size === 2) {
      start = distance(pointers);
      initial = camera.zoom;
      drag = true;
    }
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse' && !pointers.size) {
        point = { x: e.clientX, y: e.clientY };
        clearTimeout(timer);
        timer = setTimeout(hoverTest, Math.max(48, 110 - (performance.now() - hoverTime)));
      }
      return;
    }
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    if (!drag && Math.hypot(dx, dy) < 5) return;
    drag = true;
    canvas.classList.add('drag');
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size === 2)
      camera.magnify((initial * distance(pointers)) / Math.max(1, start), true);
    else if (pointers.size === 1) {
      const scale = 3.4 / Math.max(340, Math.min(innerWidth, innerHeight));
      if (atlas.state.view !== 'custom') $('view-title').textContent = 'Custom view';
      atlas.rotate(dx * scale, dy * scale);
    }
    $('labels').style.opacity = 0;
  });
  function end(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (!pointers.size) {
      canvas.classList.remove('drag');
      canvas.style.cursor = 'grab';
      if (!drag && e.type === 'pointerup' && atlas.ready)
        ui.click(camera.hit(e.clientX, e.clientY));
      else {
        ui.refresh();
        relabel();
      }
      drag = false;
    }
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(name, end);
  canvas.addEventListener('pointerleave', leave);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      leave();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      camera.magnify(camera.zoom * Math.exp(-clamp(dy, -240, 240) * 0.0016));
      relabel();
    },
    { passive: false },
  );
  window.addEventListener('blur', leave);
}
