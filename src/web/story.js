import { $, pressed } from '../core/ui.js';
import { pageLink } from '../core/share.js';
import { stages, trials, channels } from '../core/reasoning.js';
import { Film, describe, plot } from '../core/film.js';

const number = (v) => String(v).padStart(2, '0');
export function story(atlas, book, relabel) {
  const film = new Film();
  const display = $('film');
  const ctx = display.getContext('2d');
  const trace = $('trace');
  const graph = trace.getContext('2d');
  let width = 0,
    height = 0,
    lastStage = '',
    lastPicture = '',
    lastChart = '',
    lastLocation,
    lastLink;
  const buttons = stages.map(({ label, title }, i) => {
    const button = document.createElement('button');
    button.textContent = label;
    button.setAttribute('aria-label', label + ' · ' + title);
    button.dataset.tip = title;
    button.onclick = () => atlas.navigate(i);
    $('chapters').append(button);
    return button;
  });
  function resize() {
    width = trace.clientWidth;
    height = trace.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2);
    trace.width = Math.round(width * dpr);
    trace.height = Math.round(height * dpr);
    graph.setTransform(dpr, 0, 0, dpr, 0, 0);
    lastChart = '';
  }
  new ResizeObserver(resize).observe(trace);
  resize();
  function update() {
    const f = atlas.moment;
    const s = atlas.state;
    const chapter = f.trialIndex + '/' + f.stageIndex;
    // Keep "open in new tab" in step as well as ordinary clicks.
    const linkTime = Math.floor(f.time * 3);
    if (lastLink !== linkTime) {
      $('vr-link').href = pageLink('cardboard.html', s);
      lastLink = linkTime;
    }
    if (lastStage !== chapter) {
      $('phase').textContent = f.stage.title;
      $('narration').textContent = f.caption;
      $('process').textContent = f.stage.process;
      $('brief').textContent = f.stage.brief;
      $('mini').textContent =
        'Simulation · ' + number(f.trialIndex + 1) + ' / ' + number(trials.length);
      $('trial-count').textContent = number(f.trialIndex + 1) + ' / ' + number(trials.length);
      display.setAttribute('aria-label', describe(f));
      for (let i = 0; i < buttons.length; i++) {
        const el = buttons[i];
        pressed(el, i === f.stageIndex);
        el.style.setProperty('--played', i < f.stageIndex ? '100%' : '0%');
      }
      lastStage = chapter;
      relabel();
    }
    const exposure = [chapter, f.pose, film.revision].join('/');
    if (lastPicture !== exposure) {
      ctx.clearRect(0, 0, display.width, display.height);
      film.paint(ctx, f, 0, 0, display.width, display.height);
      lastPicture = exposure;
    }
    if (lastLocation !== s.selection) {
      const selected = channels.includes(s.selection);
      $('trace-location').textContent = selected ? book.regions[s.selection].short : 'Network mean';
      lastLocation = s.selection;
    }
    const key = [Math.round(f.modelTime * 30), s.signals, s.bold, s.selection, chapter].join('/');
    if (lastChart !== key) {
      lastChart = key;
      graph.clearRect(0, 0, width, height);
      plot(graph, f, s, 0, 0, width, height);
      const progress = atlas.reduced ? 1 : (f.t - f.stage.start) / (f.end - f.stage.start);
      buttons[f.stageIndex].style.setProperty('--played', Math.round(progress * 1000) / 10 + '%');
    }
  }
  update();
  return update;
}
