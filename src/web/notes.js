import { readJSON } from '../core/assets.js';
import { groups, deep, lateral, sideName, medial } from '../core/regions.js';
import { suggested } from '../core/networks.js';
import { $, icon } from '../core/ui.js';

export async function library() {
  const [regions, paths, refs, evidence] = await Promise.all(
    ['regions', 'pathways', 'references', 'evidence'].map((id) => readJSON('data/' + id + '.json')),
  );
  return { regions, paths, refs, study: evidence.replication };
}
const link = (url, label) =>
  '<a href="' + url + '" target="_blank" rel="noopener">' + label + '</a>';
function references(refs, ids) {
  const items = [...new Set(ids)].map((id) => {
    const r = refs[id];
    const url = r.doi
      ? 'https://doi.org/' + r.doi
      : 'https://pubmed.ncbi.nlm.nih.gov/' + r.pmid + '/';
    return '<li>'.concat(
      r.authors,
      ' (',
      r.year,
      '). ',
      link(url, r.title),
      ' <em>',
      r.journal,
      '</em>. PMID ',
      r.pmid,
      '</li>',
    );
  });
  return (
    '<details class="bibliography"><summary>Scientific references (' +
    items.length +
    ')</summary><ol>' +
    items.join('') +
    '</ol></details>'
  );
}
export function list(regions, term) {
  const normalize = (t) =>
    t
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[-‐–]/g, ' ');
  const q = normalize(term.trim());
  const seen = new Set();
  const results = [];
  for (const [group, entries] of Object.entries(groups)) {
    let html = '';
    for (const id of entries) {
      const item = regions[id];
      const study = id === 'white' || id === 'precuneus';
      const terms = [
        item.name,
        item.atlas || '',
        id,
        study ? 'study replication fmri analogy mango' : '',
        item.short,
        sideName(lateral[id]),
        id === 'temporal' ? 'temporal cortex' : '',

        id === 'rlpfc' ? 'frontopolar' : '',
        id === 'dlpfc' ? 'middle frontal gyrus' : '',
      ].join(' ');
      if (q && (!normalize(terms).includes(q) || seen.has(id))) continue;
      seen.add(id);
      html +=
        '<button data-region="' +
        id +
        '"><span>' +
        (lateral[id] ? sideName(lateral[id]) + ' ' : '') +
        item.name +
        '</span>' +
        (study ? '<span class="hint">fMRI</span>' : icon('next', 14)) +
        '</button>';
    }
    if (html) results.push('<h3 class="eyebrow">' + group + '</h3>' + html);
  }
  $('list').innerHTML = results.join('') || '<p>No matching region. Try a broader term.</p>';
  $('list').scrollTop = 0;
}
function studyPanel(study, region, open) {
  const peaks = study.peaks.map((p) => {
    const label = p.extent === 1 ? 'voxel' : 'voxels';
    const coordinates = p.mni.join(', ').replaceAll('-', '−');
    return (
      '<dl><dt>' +
      p.name +
      '</dt><dd>MNI (' +
      coordinates +
      ') mm</dd>' +
      '<dd>T(' +
      study.df +
      ') = ' +
      p.t.toFixed(2) +
      ' · p<sub>FWE</sub> = ' +
      p.pFWE +
      ' · ' +
      p.extent +
      ' ' +
      label +
      '</dd></dl>'
    );
  });
  if (region === 'white') peaks.reverse();
  return (
    '<details class="study" ' +
    (open ? 'open' : '') +
    '><summary>Analogy &gt; Semantic · fMRI</summary>' +
    '<p><b>' +
    study.author +
    ' · ' +
    study.kind +
    '</b><br>' +
    study.participants +
    ' participants · Whole-brain voxel FWE p &lt; .05</p>' +
    '<button data-action="figure"><img loading="lazy" src="' +
    study.image +
    '" alt="Original Mango statistical figure with three MRI planes">Enlarge Mango figure ' +
    icon('outside', 14) +
    '</button>' +
    '<p>The Mango figure and peak values show the group findings. The mint cortical patch and hollow violet diamond are anatomical guides on a template. The diamond marks white matter beneath the cortex. Neither guide represents a measured time course. The moving colors are simulations.</p>' +
    peaks.join('') +
    '<h3>What was compared?</h3><p>Participants completed a relationship between pairs of pictures in the analogy condition. In the semantic condition they chose an associate of one picture.</p>' +
    '<p>' +
    study.method +
    ' Atlas labels from ' +
    study.atlas +
    '.</p>' +
    study.limits.map((s) => '<p>' + s + '</p>').join('') +
    link(study.repo, 'Analysis and peak table') +
    ' · ' +
    link('https://doi.org/10.1111/desc.12531', 'Whitaker et al. (2018)') +
    '</details>'
  );
}
const block = (title, text) => (text ? '<h3>' + title + '</h3><p>' + text + '</p>' : '');
const action = (id, mark, title) =>
  '<button data-action="' + id + '">' + icon(mark, 16) + title + '</button>';
function sideChoice(s) {
  if (lateral[s.selection]) return '';
  const choices = [
    ['L', 'Left'],
    ['', 'Both'],
    ['R', 'Right'],
  ];
  return (
    '<div class="cluster" role="group" aria-label="Selected hemisphere">' +
    choices
      .map(
        ([v, title]) =>
          '<button data-hemi="' +
          v +
          '" aria-pressed="' +
          (s.side === v) +
          '">' +
          title +
          '</button>',
      )
      .join('') +
    '</div>'
  );
}
function locationText(s) {
  const id = s.selection;
  if (s.mode === 'section') {
    if (s.mri)
      return 'The T1 slice shows the original grayscale image. Use tissue colors to see the model and your selection.';
    return 'The cut shows the selected label only where the plane intersects it.';
  }
  if (s.mode === 'networks')
    return id === 'white'
      ? 'No tract is assigned to the white-matter finding.'
      : 'Compare the selected anatomy with the atlas streamlines. Their proximity cannot establish a direct connection.';
  if (s.mode === 'anatomy' && deep.has(id))
    return 'This structure lies beneath the surface. Open Interior to see it.';
  if (s.medialSide)
    return 'Medial view shows the ' + sideName(s.medialSide).toLowerCase() + ' hemisphere.';
  if (s.isolated) return 'The surrounding anatomy is hidden.';
  return '';
}
export function regionNotes(book, s, { studyOpen = false, focused = false } = {}) {
  const { regions, refs, study } = book;
  const id = s.selection,
    entry = regions[id];
  const isStudy = (id === 'white' || id === 'precuneus') && s.side !== 'L';
  const allowLayer = s.mode === 'anatomy' || s.mode === 'interior';
  const isDeep = deep.has(id);
  const controls = [];
  if (allowLayer && !(s.mode === 'anatomy' && isDeep)) {
    controls.push(action('isolate', 'isolate', s.isolated ? 'Show surrounds' : 'Isolate'));
    controls.push(action('focus', 'focus', focused ? 'Zoom out' : 'Focus'));
  } else
    controls.push(action('locate', 'anatomy', isDeep ? 'View in Interior' : 'View in Anatomy'));
  if (medial.has(id) && allowLayer && !s.medialSide)
    controls.push(action('medial', 'cube', 'Medial view'));
  $('kind').textContent =
    (sideName(s.side) ? sideName(s.side) + ' · ' : '') +
    (isStudy ? 'Study ROI · replication' : 'Analogy literature');
  const note = locationText(s);
  const rel = suggested[id];
  const refIDs = [
    ...(entry.refs || []),
    ...(isStudy ? [study.original] : []),
    isDeep ? '11832223' : '16530430',
  ];
  const side = sideName(s.side).toLowerCase();
  const content =
    '<h2>' +
    entry.name +
    '</h2>' +
    '<p class="sub">' +
    entry.location +
    '</p>' +
    sideChoice(s) +
    '<div class="actions">' +
    controls.join('') +
    '</div>' +
    (note ? '<p class="keynote">' + note + '</p>' : '') +
    (isStudy ? studyPanel(study, id, studyOpen) : '') +
    (isStudy
      ? ''
      : '<p class="keynote">The curves now follow this region. The colored responses are simulations, independent of the replication peaks.</p>') +
    block('Landmarks', entry.landmarks) +
    (entry.atlas ? '<p class="keynote"><b>Atlas</b> &nbsp; ' + entry.atlas + '</p>' : '') +
    (isStudy ? '' : '<span class="eyebrow">Published research</span>') +
    block('Function', entry.function) +
    block(
      isStudy ? 'What the contrast can tell us' : 'Role in analogical reasoning',
      entry.reasoning,
    ) +
    block('Connections', entry.connections) +
    (rel && s.mode !== 'networks'
      ? '<div class="actions">' + action('connect', 'networks', 'Compare pathways') + '</div>'
      : '') +
    block('Interpret with care', entry.limits) +
    references(refs, refIDs);
  $('article').innerHTML = content;
  $('article').setAttribute('aria-label', (side + ' ' + entry.name).trim());
}
export function pathwayNotes(book, s) {
  const entry = book.paths[s.tract];
  $('kind').textContent = 'Structural reference · HCP842';
  $('article').innerHTML =
    '<h2>' +
    entry.name +
    '</h2><p class="sub">' +
    entry.route +
    '</p>' +
    '<div class="actions">' +
    action(
      'bundle',
      'isolate',
      s.bundleOnly ? 'Show surrounds' : s.tract === 'all' ? 'Hide brain' : 'Isolate pathway',
    ) +
    '</div>' +
    block('Course and function', entry.function) +
    block('Reasoning and evidence', entry.reasoning) +
    block('Limitations', entry.limits) +
    '<details open><summary>Reading the animation</summary>' +
    '<p><b>Structural connectivity</b> describes anatomical pathways. These streamlines are a sample of the HCP842 diffusion atlas, approximately aligned to fsaverage. Line counts do not estimate axon counts.</p>' +
    '<p><b>Functional connectivity</b> describes statistical relationships between activity in different areas. No such measurements appear here.</p>' +
    '<p><b>Simulated communication</b> uses amber pulses to illustrate travel. Their speed, timing and direction are arbitrary. They are neither action-potential recordings nor live fMRI.</p></details>' +
    references(book.refs, [...(entry.refs || []), '29758339', '29116093', '22432952', '29770530']);
  $('article').setAttribute('aria-label', entry.name);
}
