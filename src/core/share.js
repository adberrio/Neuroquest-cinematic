import { modes, views, clamp, cutView } from './anatomy.js';
import { planes } from './sectioning.js';
import { focusModes, lateral } from './regions.js';

export function readLink({ regions, paths }, s) {
  const query = new URLSearchParams(location.search);
  const mode = query.get('mode') || location.hash.slice(1);
  const options = {};
  if (modes.includes(mode)) options.mode = mode;
  const focus = query.get('focus');
  if (Object.hasOwn(focusModes, focus)) options.focusMode = focus;
  const selection = query.get('selection');
  if (Object.hasOwn(regions, selection)) {
    options.selection = selection;
    const side = query.get('side');
    if (lateral[selection]) options.side = lateral[selection];
    else if (['L', 'R'].includes(side)) options.side = side;
  }
  const tract = query.get('tract');
  if (Object.hasOwn(paths, tract)) options.tract = tract;
  const plane = query.get('plane');
  if (Object.hasOwn(planes, plane)) options.plane = plane;
  for (const key of ['position', 'opacity']) {
    if (!query.has(key)) continue;
    const n = Number(query.get(key));
    if (Number.isFinite(n)) options[key] = key === 'position' ? Math.round(n) : clamp(n, 0, 1);
  }
  const time = Number(query.get('time'));
  if (query.has('time') && Number.isFinite(time) && time >= 0) options.time = time;
  for (const key of ['flip', 'playing', 'signals', 'bold']) {
    if (query.has(key)) options[key] = query.get(key) === 'true';
  }
  const view = query.get('view');
  if (Object.hasOwn(views, view)) options.view = view;
  else if (mode === 'section') options.view = cutView(options.plane || s.plane, options.flip);
  return options;
}
export function pageLink(file, s) {
  const target = new URL(file, location.href);
  target.searchParams.set('focus', s.focusMode);
  for (const k of [
    'mode',
    'selection',
    'side',
    'tract',
    'view',
    'plane',
    'position',
    'opacity',
    'flip',
    'signals',
    'bold',
    'time',
    'playing',
  ]) {
    if (s[k] !== '' && s[k] !== 'custom')
      target.searchParams.set(k, k === 'time' ? s.time.toFixed(3) : s[k]);
  }
  return target.href;
}
