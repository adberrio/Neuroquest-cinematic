// Original small, single-stroke controls shared by the two documents.
const paths = {
  anatomy:
    'M10 19c-1 0-2-1-2.5-2C4 17 2 15 2 12c0-2 1-3 2-4 1-3 4-4 6-4 2-2 5-1 7 1 2 0 4 3 4 5 2 3 1 6-2 7-1 3-4 4-7 2ZM7 17q1-5 7-5 3 0 3-3M10 4q-2 2 0 5M4 8q3-1 3 2M14 5q-3 2-1 7m1 4 6-1',
  interior: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10M12 2v20',
  section: 'm2 8 10-5 10 5-10 5L2 8Zm0 4 10 5 10-5M2 16l10 5 10-5',
  networks:
    'M4.5 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5Zm15 11a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5ZM18 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4ZM6 16a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5ZM6.5 8 17 16M8 17l9-10M5 9l1 7',
  vr: 'M4 5.7h16c1 0 2 .9 2 2v8.7c0 1-.8 1.9-2 1.9h-4.9c-1.4 0-1.5-3-3.1-3s-1.8 3-3.2 3H4a2 2 0 0 1-2-2V7.7a2 2 0 0 1 2-2Zm3 4a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 1 0 0-4.6Zm10 0a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 1 0 0-4.6Z',
  fullscreen: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
  shrink: 'M8 3v5H3m13-5v5h5M8 21v-5H3m13 5v-5h5',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20ZM11 11h1v6m0-10v.2',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20ZM9 9a3 3 0 1 1 4 2.9c-1 .4-1 1.2-1 2.1m0 3v.2',
  catalog: 'M12 6c-3-2-6-2-10-1v14c3-1 7-.8 10 1 3-1.8 7-2 10-1V5c-4-1-7-1-10 1Zm0 0v14',
  search: 'M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 1 0 0-15Zm5.3 12.8 5 5',
  tag: 'M3 4h8l10 10-7 7L3 10V4Zm4 3v.3',
  labels: 'M3 6h18v10H11l-5 4v-4H3V6Zm4 4h10m-10 3h5',
  cube: 'm12 2 9 5v10l-9 5-9-5V7l9-5Zm0 10L3 7m9 5 9-5m-9 5v10',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  reset: 'M3.5 5v6h6M4 11a8 8 0 1 1 .8 5',
  left: 'm14.5 6-6 6 6 6',
  next: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  outside: 'M9 5H4v15h15v-5M13 4h7v7m0-7-9 9',
  x: 'M6 6l12 12M18 6 6 18',
  check: 'm4 12 5 5L20 6',
  view: 'M2 12s3.4-7 10-7 10 7 10 7-3.4 7-10 7-10-7-10-7Zm10-3a3 3 0 1 0 0 6 3 3 0 1 0 0-6Z',
  hide: 'm3 3 18 18m-3-4c-1.7 1.3-3.7 2-6 2-6.6 0-10-7-10-7s1.1-2.5 4-4.6M10 5.2 12 5c6.6 0 10 7 10 7l-1.7 2.4M10 10a3 3 0 0 0 4 4',
  play: 'M6 4v16l13-8L6 4Z',
  pause: 'M8 5v14m8-14v14',
  nextStage: 'M6 5v14l10-7-10-7ZM19 5v14',
  previousStage: 'M18 5v14L8 12l10-7ZM5 5v14',
  flip: 'M3 8h17l-4-4M21 16H4l4 4',
  isolate: 'M5 8V5h3m8 0h3v3m0 8v3h-3M8 19H5v-3M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8Z',
  focus:
    'M12 2v4m0 12v4M2 12h4m12 0h4m-10-8a8 8 0 1 0 0 16 8 8 0 1 0 0-16Zm0 6a2 2 0 1 0 0 4 2 2 0 1 0 0-4Z',
  axis: 'M6 5h12M4 10h16M7 15h10m-6 4h2',
  sliders:
    'M3 7h5m4 0h9M3 17h9m4 0h5M10 5a2 2 0 1 0 0 4 2 2 0 1 0 0-4Zm4 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4Z',
  signal: 'M2 12h5l3-8 4 16 3-8h5',
  enter: 'M4 12h16m-5-5 5 5-5 5M4 5v14',
  close: 'M6 6l12 12M18 6 6 18',
};
export const $ = (id) => document.getElementById(id);
export function icon(id, size = 20) {
  return (
    '<svg width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    paths[id] +
    '"/></svg>'
  );
}
export function icons(scope = document) {
  for (const tag of scope.querySelectorAll('[data-icon]'))
    tag.innerHTML = icon(tag.dataset.icon, tag.dataset.size || 20);
}
export function pressed(el, yes) {
  el.setAttribute('aria-pressed', String(!!yes));
}
export function expanded(el, yes) {
  el.setAttribute('aria-expanded', String(!!yes));
}
export const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)');
export function rangeStyle(input) {
  const pct =
    100 * ((input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min)));
  input.style.setProperty('--fill', pct + '%');
}
export function fullScreen() {
  const doc = document.documentElement;
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    return (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
  }
  const enter = doc.requestFullscreen || doc.webkitRequestFullscreen;
  if (!enter) return Promise.reject(new Error('No full screen support'));
  return enter.call(doc);
}
export function readPreference(key, fallback) {
  try {
    return sessionStorage.getItem('nq.' + key) ?? fallback;
  } catch {
    return fallback;
  }
}
export function remember(key, value) {
  try {
    sessionStorage.setItem('nq.' + key, value);
  } catch {
    /* Private browsing may disable storage. */
  }
}
export function failStatic(message = 'Interactive 3D is unavailable on this device.') {
  const fallback = $('fallback');
  document.body.classList.add('failed');
  document.getElementById('opening')?.setAttribute('hidden', '');
  fallback.hidden = false;
  const detail = fallback.querySelector('p');
  if (detail) detail.textContent = message;
  fallback.querySelector('button').onclick = () => location.reload();
}
