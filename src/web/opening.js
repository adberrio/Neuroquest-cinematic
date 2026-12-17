import { $, prefersReduced } from '../core/ui.js';

const scenes = [
  ['tree', 'We recognize patterns.'],
  ['fibers', 'We discover relationships.'],
  ['iris', 'We transform experience into thought.'],
  ['organ', 'What makes this possible?'],
];
export function shouldOpen() {
  if (prefersReduced.matches || location.hash) return false;
  const q = new URLSearchParams(location.search);
  return q.get('intro') === '1';
}
export function opening(done) {
  const el = $('opening');
  if (!el.hidden) return;
  el.hidden = false;
  const reduced = prefersReduced.matches;
  el.classList.toggle('static', reduced);
  $('app').inert = true;
  if (document.activeElement?.matches(':focus-visible')) $('skip').focus({ preventScroll: true });
  const visual = $('sequence'),
    captions = $('captions');
  const start = performance.now();
  const sources = {
    tree: 'assets/opening/branches.webp',
    fibers: 'assets/opening/pathways.webp',
    iris: 'assets/opening/iris.jpg',
    organ: 'assets/anatomy/reference.webp',
  };
  const title =
    '<div class="wordmark"><b>NEUROQUEST</b><em>The Architecture of Thought</em><span>Watch an analogy take shape.</span></div>';
  if (reduced) captions.innerHTML = title;
  else {
    let i = 0;
    for (const [name, line] of scenes) {
      const img = new Image();
      img.alt = '';
      img.className = name;
      img.style.setProperty('--delay', 3.55 * i + 's');
      img.src = sources[name];
      visual.append(img);
      const caption = document.createElement('p');
      caption.textContent = line;
      caption.style.setProperty('--delay', 3.55 * i + 's');
      captions.append(caption);
      i++;
    }
    captions.insertAdjacentHTML('beforeend', title);
  }
  function finish() {
    if (el.hidden) return;
    el.hidden = true;
    $('app').inert = false;
    clearTimeout(timeout);
    document.removeEventListener('keydown', key);
    prefersReduced.removeEventListener?.('change', finish);
    visual.replaceChildren();
    captions.replaceChildren();
    done();
  }
  function key(e) {
    if (['Escape', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      finish();
    }
  }
  const timeout = reduced ? 0 : setTimeout(finish, 18300 - (performance.now() - start));
  $('skip').onclick = finish;
  $('skip').firstChild.textContent = reduced ? 'Watch the analogies ' : 'Skip introduction ';
  document.addEventListener('keydown', key);
  prefersReduced.addEventListener?.('change', finish);
}
