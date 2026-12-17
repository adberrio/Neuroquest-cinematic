import { pageLink } from '../core/share.js';
import { $, icon, icons, pressed, expanded, rangeStyle, fullScreen } from '../core/ui.js';
import { views, modes, clamp, rad, cutView } from '../core/anatomy.js';
import { displayName, deep, studyRegions, guideColors, focusModes } from '../core/regions.js';
import { planes, sliceLabel } from '../core/sectioning.js';
import { list, regionNotes, pathwayNotes } from './notes.js';

let timer;
export function notify(text) {
  clearTimeout(timer);
  $('notice').textContent = text;
  $('notice').hidden = false;
  timer = setTimeout(() => ($('notice').hidden = true), 3400);
}
const each = (selector, fn) => document.querySelectorAll(selector).forEach(fn);
function hint(button, label) {
  button.setAttribute('aria-label', label);
  button.dataset.tip = label;
}
function tips() {
  const el = $('tooltip');
  let timeout;
  function clear() {
    clearTimeout(timeout);
    el.hidden = true;
  }
  function show(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const target = e.target.closest('[data-tip]');
    if (!target || target.contains(e.relatedTarget)) return;
    clear();
    timeout = setTimeout(() => {
      const rect = target.getBoundingClientRect();
      if (!rect.width) return;
      el.textContent = target.dataset.tip;
      el.hidden = false;
      el.style.left =
        clamp(rect.left + rect.width / 2 - el.offsetWidth / 2, 8, innerWidth - el.offsetWidth - 8) +
        'px';
      el.style.top = (rect.top < 70 ? rect.bottom + 9 : rect.top - el.offsetHeight - 9) + 'px';
    }, 540);
  }
  document.addEventListener('pointerover', show);
  document.addEventListener('focusin', show);
  for (const ev of ['focusout', 'pointerout', 'pointerdown', 'click', 'keydown'])
    document.addEventListener(ev, clear);
}
export function controls({ atlas, camera, book, replay, layout, relabel }) {
  const s = atlas.state,
    app = $('app');
  let reading = '',
    studyOpen = false,
    lastFocus = null;
  let previousOpacity = 0.25;
  const status = (msg) => ($('announcement').textContent = msg);
  const menu = (value) => {
    $('views').hidden = !value;
    expanded($('view'), value);
  };
  // Watching the demonstration softens the surrounding chrome only.
  // The first touch always works, including after a long hands-free interval.
  let restTimer;
  function wake() {
    clearTimeout(restTimer);
    app.classList.remove('resting');
    if (!s.playing || atlas.reduced) return;
    restTimer = setTimeout(() => {
      if (
        !s.playing ||
        atlas.reduced ||
        app.hasAttribute('data-drawer') ||
        !$('views').hidden ||
        document.querySelector('dialog[open]') ||
        !$('opening').hidden ||
        !$('problem').hidden ||
        $('brain').classList.contains('drag') ||
        document.activeElement?.matches('input,select,:focus-visible')
      )
        return;
      app.classList.add('resting');
      $('hover').hidden = true;
    }, 8500);
  }
  function labels() {
    const btn = $('label-toggle');
    pressed(btn, btn.getAttribute('aria-pressed') !== 'true');
    layout();
  }
  function drawer(name, focus = false) {
    if (name && !app.hasAttribute('data-drawer')) lastFocus = document.activeElement;
    if (name) app.dataset.drawer = name;
    else delete app.dataset.drawer;
    $('reading').hidden = name !== 'reading';
    $('index').hidden = name !== 'index';
    expanded($('browse'), name === 'index');
    if (name !== 'reading') reading = '';
    menu(false);
    refresh();
    layout();
    if (!name && focus) {
      const el =
        lastFocus?.isConnected && lastFocus.offsetWidth && lastFocus !== document.body
          ? lastFocus
          : $('brain');
      el.focus({ preventScroll: true });
    }
  }
  function browse() {
    if (!$('index').hidden) {
      drawer('', true);
      return;
    }
    $('find').value = '';
    list(book.regions, '');
    drawer('index');
    $('find').focus({ preventScroll: true });
  }
  function article(kind = 'region', top = true, keyboard = false) {
    reading = kind;
    const text = $('article');
    const old = top ? 0 : text.scrollTop;
    if (!top) studyOpen = Boolean(text.querySelector('.study[open]'));
    if (kind === 'region' && s.selection)
      regionNotes(book, s, { studyOpen, focused: camera.focused });
    else if (kind === 'tract') pathwayNotes(book, s);
    else return drawer('');
    drawer('reading');
    text.scrollTop = old;
    if (keyboard) text.focus({ preventScroll: true });
  }
  function choose(id, hemi = '', locate = false, study = false, keyboard = false) {
    studyOpen = study || studyRegions.includes(id);
    camera.reset(false);
    if (locate && (s.mode === 'section' || s.mode === 'networks')) {
      if (study) atlas.mode('anatomy');
    }
    atlas.select(id, hemi, { locate });
    article('region', true, keyboard);
    status(displayName(book.regions, id, s.side));
    if (s.isolated) camera.focus();
  }
  function choosePath(id, open = false, keyboard = false) {
    atlas.change({ tract: id });
    if (open || reading === 'tract') article('tract', true, keyboard);
    status(book.paths[id].name);
  }
  function clear() {
    camera.reset(false);
    atlas.select('');
    drawer('');
  }
  function mode(id) {
    if (!modes.includes(id)) return;
    camera.reset(false);
    atlas.mode(id);
    drawer('');
    status(id[0].toUpperCase() + id.slice(1) + ' mode');
  }
  function view(id) {
    camera.reset(false);
    atlas.change({ view: id });
    menu(false);
    if (reading === 'region') article(reading, false);
    layout();
    status(views[id] + ' view');
  }
  function reset() {
    if (s.mode === 'section') view(cutView(s.plane, s.flip));
    else view('home');
  }
  function restore() {
    camera.reset(false);
    atlas.restore();
    drawer('');
    status('Whole brain');
  }
  function changeOpacity(n) {
    atlas.change({ opacity: clamp(n, 0, 1), isolated: false }, { snap: true });
  }
  function togglePlayback() {
    atlas.change({ playing: !s.playing });
    wake();
  }
  function updateStudy(e) {
    if ($('guide').open) $('guide').close();
    if ($('model').open) $('model').close();
    choose('precuneus', 'R', true, true, e?.detail === 0);
    $('article').querySelector('.study')?.scrollIntoView({ block: 'start' });
  }
  function refresh() {
    app.dataset.mode = s.mode;
    each('[data-focus]', (b) => pressed(b, b.dataset.focus === s.focusMode));
    each('[data-roi]', (b) => pressed(b, b.dataset.roi === s.selection));
    each('button[data-mode]', (b) => pressed(b, b.dataset.mode === s.mode));
    each('[data-view]', (b) => pressed(b, b.dataset.view === s.view));
    $('view-title').textContent = views[s.view] || 'Custom view';
    $('view').setAttribute('aria-label', 'Viewpoint · ' + $('view-title').textContent);
    $('context').hidden = s.mode === 'anatomy';
    for (const id of modes.slice(1)) $(id).hidden = s.mode !== id;
    $('restore').hidden = s.mode === 'anatomy' && !s.medialSide && !s.selection && !s.isolated;
    $('selection').hidden =
      !s.selection || studyRegions.includes(s.selection) || app.hasAttribute('data-drawer');
    if (s.selection)
      $('selection').innerHTML =
        icon('info', 16) + '<span>' + displayName(book.regions, s.selection, s.side) + '</span>';
    if (s.mode === 'interior') {
      const opacity = Math.round(s.opacity * 100);
      $('opacity').value = opacity;
      rangeStyle($('opacity'));
      $('opacity').setAttribute('aria-valuetext', opacity + ' percent');
      $('percent').textContent = opacity + '%';
      $('shell').innerHTML =
        icon(opacity ? 'hide' : 'view', 18) +
        '<span>' +
        (opacity ? 'Hide' : 'Show') +
        ' cortex</span>';
      hint($('shell'), opacity ? 'Hide cortex' : 'Show cortex');
    } else if (s.mode === 'section') {
      const p = planes[s.plane];
      each('[data-plane]', (b) => pressed(b, b.dataset.plane === s.plane));
      $('from-side').textContent = p.ends[0];
      $('to-side').textContent = p.ends[1];
      const pos = $('position');
      pos.min = p.range[0];
      pos.max = p.range[1];
      pos.value = s.position;
      rangeStyle(pos);
      $('offset').textContent = sliceLabel(s);
      pos.setAttribute('aria-valuetext', sliceLabel(s));
      pressed($('reverse'), s.flip);
      pressed($('slice'), s.sliceOnly);
      pressed($('mri'), s.mri);
      hint($('slice'), s.sliceOnly ? 'Show surrounding brain' : 'Isolate cross-section');
      hint($('mri'), s.mri ? 'Show tissue colors' : 'Show grayscale T1 MRI');
    } else if (s.mode === 'networks') {
      $('tract').value = s.tract;
      pressed($('one-tract'), s.bundleOnly);
      hint(
        $('one-tract'),
        s.bundleOnly
          ? 'Show surrounding anatomy'
          : s.tract === 'all'
            ? 'Hide surrounding anatomy'
            : 'Isolate pathway',
      );
    }
    pressed($('signals'), s.signals);
    pressed($('bold'), s.bold);
    $('layers-off').hidden = s.signals || s.bold;
    $('play').innerHTML = icon(s.playing ? 'pause' : 'play', 20);
    hint($('play'), (s.playing ? 'Pause' : 'Resume') + ' demonstration · Space');
    const caption = $('source-line');
    caption.hidden = s.mode === 'anatomy';
    const key = (name, color) => '<span style="--swatch:' + color + '">' + name + '</span>';
    if (s.mode === 'section')
      caption.innerHTML =
        '<b>fsaverage · 1 mm ' +
        (s.mri ? 'T1 MRI' : 'MRI section') +
        '</b>' +
        (s.mri
          ? 'Masked T1 intensity'
          : '<div class="key">' +
            key('Gray', '#bc8264') +
            key('White', '#ebcc9f') +
            key('CSF', '#73564b') +
            '</div>');
    if (s.mode === 'interior')
      caption.innerHTML = '<b>Cortical transparency</b>FreeSurfer · fsaverage';
    if (s.mode === 'networks')
      caption.innerHTML =
        '<b>HCP842 · Tractography</b>Approximate alignment' +
        (s.signals ? '<br>Simulated signals' + (s.playing ? '' : ' · paused') : '');
    $('vr-link').href = pageLink('cardboard.html', s);
  }

  icons();
  tips();
  $('views').innerHTML = Object.entries(views)
    .map(
      ([id, title]) => '<button data-view="' + id + '">' + title + icon('check', 15) + '</button>',
    )
    .join('');
  $('tract').replaceChildren(
    ...Object.entries(book.paths).map(([id, p]) => new Option(p.name, id)),
  );
  each('button[data-mode]', (b) => (b.onclick = () => mode(b.dataset.mode)));
  each('[data-focus]', (b) => {
    b.onclick = () => {
      atlas.change({ focusMode: b.dataset.focus });
      status(focusModes[s.focusMode]);
    };
  });
  each('[data-roi]', (b) => {
    const id = b.dataset.roi;
    b.style.setProperty('--guide', guideColors[id]);
    b.onclick = (e) => choose(id, 'R', true, false, e.detail === 0);
  });
  each(
    '[data-view]',
    (b) =>
      (b.onclick = () => {
        view(b.dataset.view);
        $('view').focus({ preventScroll: true });
      }),
  );
  each(
    '[data-plane]',
    (b) =>
      (b.onclick = () => {
        camera.reset(false);
        atlas.setPlane(b.dataset.plane);
        layout();
      }),
  );
  $('view').onclick = () => menu($('views').hidden);
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.view-anchor')) menu(false);
  });
  $('browse').onclick = browse;
  $('find').oninput = (e) => list(book.regions, e.target.value);
  $('find').onkeydown = (e) => {
    if (e.key === 'Enter') $('list').querySelector('button')?.click();
  };
  $('list').onclick = (e) => {
    const item = e.target.closest('[data-region]');
    if (item)
      choose(
        item.dataset.region,
        '',
        true,
        studyRegions.includes(item.dataset.region),
        e.detail === 0,
      );
  };
  $('selection').onclick = (e) => article('region', true, e.detail === 0);
  $('index-close').onclick = $('read-close').onclick = () => drawer('', true);
  $('article').onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const k = btn.dataset.action;
    if (btn.hasAttribute('data-hemi')) {
      const chosen = btn.dataset.hemi;
      const wasFocused = camera.focused;
      atlas.select(s.selection, chosen);
      if (s.mode === 'section') atlas.locateSection();
      else if (!s.isolated && !s.medialSide && ['left', 'right'].includes(s.view) && chosen) {
        atlas.change({ view: chosen === 'R' ? 'right' : 'left' });
      }
      if (wasFocused) camera.focus();
      article('region', false);
    } else if (k === 'figure') {
      $('figure').querySelector('img').src = book.study.image;
      $('figure').showModal();
      return;
    } else if (k === 'locate') {
      const id = s.selection,
        hemi = s.side;
      atlas.mode(deep.has(id) ? 'interior' : 'anatomy');
      choose(id, hemi, true, studyOpen);
      return;
    } else if (k === 'medial') view('medial');
    else if (k === 'connect') mode('networks');
    else if (k === 'isolate') {
      atlas.change({ isolated: !s.isolated });
      camera.focus(s.isolated);
      article('region', false);
    } else if (k === 'focus') {
      camera.focus(!camera.focused);
      article('region', false);
    } else if (k === 'bundle') {
      atlas.change({ bundleOnly: !s.bundleOnly });
      article('tract', false);
    }
    if (e.detail === 0) {
      const next = k ? '[data-action="' + k + '"]' : '[data-hemi="' + s.side + '"]';
      $('article').querySelector(next)?.focus({ preventScroll: true });
    }
  };
  $('reset').onclick = reset;
  $('restore').onclick = restore;
  $('plus').onclick = () => camera.magnify(camera.zoom * 1.2);
  $('minus').onclick = () => camera.magnify(camera.zoom / 1.2);
  $('label-toggle').onclick = labels;
  $('fullscreen').onclick = () =>
    Promise.resolve(fullScreen()).catch(() =>
      notify('This browser does not offer full screen. Use its display menu if available.'),
    );
  document.addEventListener('fullscreenchange', () => {
    $('fullscreen').innerHTML = icon(document.fullscreenElement ? 'shrink' : 'fullscreen');
    hint($('fullscreen'), document.fullscreenElement ? 'Exit full screen' : 'Full screen');
  });
  $('brand').onclick = $('help').onclick = () => $('guide').showModal();
  $('study-link').onclick = $('findings').onclick = $('model-study').onclick = updateStudy;
  $('model-info').onclick = $('guide-model').onclick = () => {
    if ($('guide').open) $('guide').close();
    const { stage, caption } = atlas.moment;
    const paper = book.refs[stage.reference];
    $('model-stage').textContent = stage.title;
    $('model-example').textContent = caption + ' ' + stage.explanation;
    $('model-source').textContent =
      paper.authors.split(',')[0].split(' ').slice(0, -1).join(' ') +
      ' et al. (' +
      paper.year +
      ')';
    $('model-source').href = 'https://doi.org/' + paper.doi;
    $('model').showModal();
    $('model').querySelector('.scroll').scrollTop = 0;
  };
  $('vr-link').addEventListener('click', () => {
    $('vr-link').href = pageLink('cardboard.html', s);
  });
  $('replay').onclick = () => {
    $('guide').close();
    drawer('');
    restore();
    replay();
  };
  $('opacity').oninput = (e) => changeOpacity(e.target.valueAsNumber / 100);
  $('shell').onclick = () => {
    if (s.opacity) {
      previousOpacity = s.opacity;
      changeOpacity(0);
    } else changeOpacity(previousOpacity);
  };
  $('position').oninput = (e) => atlas.change({ position: e.target.valueAsNumber }, { snap: true });
  $('reverse').onclick = () => {
    atlas.setPlane(s.plane, !s.flip);
    layout();
  };
  $('slice').onclick = () => {
    camera.reset(false);
    atlas.change({ sliceOnly: !s.sliceOnly, view: cutView(s.plane, s.flip) });
    layout();
  };
  $('mri').onclick = () => atlas.change({ mri: !s.mri });
  $('tract').onchange = (e) => choosePath(e.target.value);
  $('tract-info').onclick = (e) => article('tract', true, e.detail === 0);
  $('one-tract').onclick = () => {
    atlas.change({ bundleOnly: !s.bundleOnly });
    if (reading === 'tract') article('tract', false);
  };
  $('signals').onclick = () => atlas.change({ signals: !s.signals });
  $('bold').onclick = () => atlas.change({ bold: !s.bold });
  $('play').onclick = togglePlayback;
  each('[data-step]', (button) => (button.onclick = () => atlas.navigate(button.dataset.step)));
  $('problem').querySelector('button').onclick = () => atlas.retry();
  window.addEventListener('keydown', (e) => {
    if (
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      document.querySelector('dialog[open]') ||
      !$('opening').hidden
    )
      return;
    if (e.key === 'Escape') {
      if (!$('views').hidden) menu(false);
      else if (app.hasAttribute('data-drawer')) drawer('', true);
      else if (s.selection) clear();
      else if (s.mode !== 'anatomy') restore();
      return;
    }
    if (
      e.target.matches('input,select,textarea,summary') ||
      (e.target.closest('.scroll') && e.key.startsWith('Arrow'))
    )
      return;
    const k = e.key.toLowerCase();
    if (['1', '2', '3', '4'].includes(k)) mode(modes[Number(k) - 1]);
    else if (k === 's') browse();
    else if (k === 'l') labels();
    else if (k === 'f') $('fullscreen').click();
    else if (k === 'r') reset();
    else if (k === '?') $('guide').showModal();
    else if (k === '=' || k === '+') $('plus').click();
    else if (k === '-') $('minus').click();
    else if (k === ' ' && !e.target.closest('button,a')) togglePlayback();
    else if (k === ',' || k === '.') atlas.navigate(k === ',' ? 'previous' : 'next');
    else if (k === '[' || k === ']') {
      const sign = k === '[' ? -1 : 1;
      if (s.mode === 'section') atlas.change({ position: s.position + sign }, { snap: true });
      else if (s.mode === 'interior') changeOpacity(s.opacity + sign * 0.05);
    } else if (k.startsWith('arrow')) {
      const a = rad * (e.shiftKey ? 25 : 8);
      atlas.rotate(
        k === 'arrowleft' ? -a : k === 'arrowright' ? a : 0,
        k === 'arrowup' ? -a : k === 'arrowdown' ? a : 0,
      );
      refresh();
      relabel();
    } else return;
    e.preventDefault();
  });
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'focusin', 'click'])
    window.addEventListener(type, wake, { passive: true });
  for (const el of document.querySelectorAll('dialog')) el.addEventListener('close', wake);
  wake();
  refresh();
  return {
    refresh,
    choose,
    choosePath,
    mode,
    restore,
    reset,
    study: updateStudy,
    clear,
    click(hit) {
      if (hit?.tract) choosePath(hit.tract, true);
      else if (hit?.id) choose(hit.id, hit.side, !!hit.guide);
      else if (app.hasAttribute('data-drawer')) drawer('');
      else clear();
    },
  };
}
