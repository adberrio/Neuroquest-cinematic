import * as T from '../../vendor/three.module.js';
import { $ } from '../core/ui.js';
import { clamp } from '../core/anatomy.js';
import { contains, sideName, supported, studyRegions } from '../core/regions.js';
import { screenSides } from '../core/sectioning.js';

// Project actual atlas vertices. Estimate occlusion on a small depth grid,
// then choose a visible vertex near each parcel's projected centre. Rebuild
// only at rest. Pointer and gaze picks use the triangles themselves.
function points(camera, w, h, ids, selected) {
  const { atlas, eye } = camera;
  const result = new Map(),
    size = 88;
  const z = new Float32Array(size * size);
  z.fill(2);
  const projected = new T.Vector3();
  const m = new T.Matrix4();
  const interior = atlas.state.mode === 'interior' && atlas.state.opacity < 0.56;
  for (const part of atlas.parts) {
    if (!part.mesh.visible || (part.id === 'hemisphere' && interior && !part.selected)) continue;
    const pos = part.geometry.attributes.position;
    m.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse).multiply(
      part.mesh.matrixWorld,
    );
    const cortex = part.id === 'hemisphere',
      full = !interior || !part.outer;
    const stride = Math.max(1, Math.floor(pos.count / 22000));
    for (let i = 0; i < pos.count; i += stride) {
      const marked = part.geometry.attributes.region.array[i];
      if (atlas.state.isolated && !marked) continue;
      projected.fromBufferAttribute(pos, i).applyMatrix4(m);
      const x = (projected.x + 1) / 2,
        y = (1 - projected.y) / 2;
      if (x < 0 || x >= 1 || y < 0 || y >= 1) continue;
      const idx = Math.floor(x * size) + Math.floor(y * size) * size;
      if (full) z[idx] = Math.min(projected.z, z[idx]);
      let id;
      if (selected && marked) id = selected;
      else if (cortex) {
        const d = part.ids[2 * i],
          s = part.ids[2 * i + 1];
        id = ids.find((key) => contains(key, d, s));
      } else id = part.id;
      if (!ids.includes(id) || !supported(id, part.side)) continue;
      if (!result.has(id)) result.set(id, []);
      result.get(id).push({ x: x * w, y: y * h, idx, depth: projected.z, side: part.side });
    }
  }
  const hits = [];
  for (const [id, cloud] of result) {
    const visible = cloud.filter((p) => p.depth - z[p.idx] < 0.000045);
    const candidates = visible.length ? visible : id === selected ? cloud : [];
    if (!candidates.length || (candidates.length < 6 && id !== selected)) continue;
    const mx = candidates.reduce((a, p) => a + p.x, 0) / candidates.length;
    const my = candidates.reduce((a, p) => a + p.y, 0) / candidates.length;
    // A sulcus or small nucleus can be hidden even if a neighbouring grid
    // cell is clear. Confirm each leader with the same ray as a visitor's tap.
    for (const p of candidates) p.distance = (p.x - mx) ** 2 + (p.y - my) ** 2;
    candidates.sort((a, b) => a.distance - b.distance);
    const attempts = Math.min(12, candidates.length);
    for (let k = 0; k < attempts; k++) {
      const p = candidates[Math.floor(k === 0 ? 0 : (k / attempts) ** 2 * (candidates.length - 1))];
      const hit = camera.hit(p.x, p.y);
      if (hit?.side !== p.side) continue;
      if (hit.id !== id && (hit.parcel == null || !contains(id, hit.parcel, hit.landmark)))
        continue;
      hits.push({ id, ...p });
      break;
    }
  }
  return hits;
}

function targets(s, stage) {
  if (s.mode === 'networks' || s.mode === 'section') return [];
  if (s.selection) return studyRegions.includes(s.selection) ? [] : [s.selection];
  if (s.focusMode !== 'network') return [];
  if ((s.mode === 'interior' && s.opacity < 0.56) || s.medialSide) return [];
  return stage.focus;
}
export function annotations(camera, regions, show, choose) {
  const el = $('labels'),
    { w, h } = camera.display;
  const { atlas, frame } = camera,
    s = atlas.state;
  el.replaceChildren();
  if (!frame || !$('index').hidden || !$('reading').hidden || camera.zoom > 1.75) return;
  if (s.mode === 'section') {
    if (!atlas.sections?.mesh.visible) return;
    const labels = screenSides(s);
    if (!labels) return;
    const width = frame.r - frame.l;
    const radius = (s.plane === 'sagittal' ? 98 : 77) * camera.base * camera.zoom;
    const dx = Math.min(width / 2 - Math.max(14, width * 0.045), radius + 32);
    labels.forEach((name, i) => {
      const marker = document.createElement('span');
      marker.className = 'orientation';
      marker.style.left = camera.centerX + (i ? dx : -dx) + 'px';
      marker.style.top = camera.centerY + 'px';
      marker.innerHTML =
        '<span aria-hidden="true">' +
        name[0] +
        '</span><span class="sr">' +
        (i ? 'Screen right' : 'Screen left') +
        ' is anatomical ' +
        name.toLowerCase() +
        '.</span>';
      el.append(marker);
    });
    return;
  }
  if (!show) return;
  const ids = targets(s, atlas.moment.stage);
  if (!ids.length) return;
  const tall = frame.r - frame.l < 660,
    compact = w < 1050;
  const anchors = points(camera, w, h, ids, s.selection)
    .filter((p) => p.x > frame.l + 8 && p.x < frame.r - 8 && p.y > frame.t + 3 && p.y < frame.b - 3)
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  const hits = anchors.slice(0, 2);
  if (!hits.length) return;
  const guide = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  guide.setAttribute('aria-hidden', 'true');
  el.append(guide);
  const corners = [[], []];
  hits.sort((a, b) => a.x - b.x);
  if (hits.length === 2) {
    corners[0].push(hits[0]);
    corners[1].push(hits[1]);
  } else {
    for (const p of hits) corners[Number(p.x >= camera.centerX)].push(p);
  }
  const axis = camera.centerY;
  const head = Math.max(frame.t + 24, axis - camera.base * 76);
  const foot = Math.min(frame.b - 24, axis + camera.base * 76);
  for (const [side, list] of corners.entries()) {
    for (const [i, { id, x, y, side: hemi }] of list.entries()) {
      const button = document.createElement('button');
      const label = regions[id].short;
      button.textContent = label;
      button.setAttribute(
        'aria-label',
        ('Inspect ' + sideName(hemi) + ' ' + label).replace('  ', ' '),
      );
      el.append(button);
      const bw = button.offsetWidth;
      if (bw > (frame.r - frame.l) * 0.53) {
        button.remove();
        continue;
      }
      let midY = clamp(y + (y < axis ? -1 : 1) * h * 0.075, head, foot);
      if (list.length > 1) {
        const span = foot - head;
        midY = i === 0 ? head + span * 0.2 : foot - span * 0.24;
      }
      const left = side
        ? frame.r - clamp(w * 0.025, 10, 60) - bw
        : frame.l + clamp(w * 0.016, 10, 42);
      const end = side ? left - 10 : left + bw + 10;
      const vertical = tall || compact || Math.abs(x - end) < 95 || x > end === !!side;
      const above = y < axis || (Math.abs(y - axis) < 8 && !side);
      if (vertical) {
        midY = above ? head : foot;
      }
      if (s.mode === 'interior' && midY < frame.t + 56 && !side) midY = frame.t + 62;
      const dir = side ? 1 : -1;
      if (tall && Math.abs(midY - y) > h * 0.59) {
        button.remove();
        continue;
      }
      // Attach leaders outside the text, even when the parcel projects
      // directly underneath a label at the outer edge of the viewport.
      const ex = vertical ? clamp(x, left + bw * 0.17, left + bw * 0.83) : end;
      const ey = vertical ? midY + (above ? 18 : -18) : midY;
      const bend = vertical
        ? ex
        : x + dir * Math.min(Math.abs(x - ex) * 0.59, Math.abs(y - ey) * 1.35);
      const by = vertical ? ey + (above ? 1 : -1) * Math.min(17, Math.abs(y - ey) * 0.35) : ey;
      const line = document.createElementNS(guide.namespaceURI, 'polyline');
      const dot = document.createElementNS(guide.namespaceURI, 'circle');
      line.setAttribute('points', [x, y, bend, by, ex, ey].join(' '));
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', y);
      dot.setAttribute('r', tall ? 3.7 : 4.3);
      guide.append(line, dot);
      button.style.left = left + 'px';
      button.style.top = midY - button.offsetHeight / 2 + 'px';
      button.onclick = () => choose(id, hemi);
    }
  }
}
