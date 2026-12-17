import { channels } from './reasoning.js';

// DK parcels are spatial landmarks, never activation measurements. Only
// these regions can be selected. The rest of the specimen provides context.
export const studyRegions = ['precuneus', 'white'];
export const groups = {
  'Study ROIs · replication': studyRegions,
  'Analogy literature': channels,
};
export const focusModes = { study: 'Study ROIs', network: 'Full Network' };
export const guideColors = { precuneus: '#86e4cb', white: '#cfbaff' };
// Display contrast only. The model, trace, and evidence never depend on focus.
export const contextGain = (s) => (s.focusMode === 'study' ? 0.24 : 1);
export const parcels = {
  visual: [11],
  temporal: [9, 15],
  ifg: [18, 19, 20],
  ipl: [8, 31],
  rlpfc: [32],
  dlpfc: [3, 27],
  precuneus: [25],
};
export const lateral = { ifg: 'L', rlpfc: 'L', dlpfc: 'R', precuneus: 'R', white: 'R' };
export const supported = (id, side) =>
  (Object.hasOwn(parcels, id) || id === 'white') && (!lateral[id] || lateral[id] === side);
export const deep = new Set(['white']);
export const medial = new Set(['precuneus']);
export const cortical = (id) => Object.hasOwn(parcels, id);
export const names = {
  Cortex: 'hemisphere',
  Thalamus: 'thalamus',
  Caudate: 'caudate',
  Putamen: 'putamen',
  Pallidum: 'pallidum',
  Hippocampus: 'hippocampus',
  Amygdala: 'amygdala',
  Accumbens: 'accumbens',
  VentralDC: 'ventral',
  LateralVentricle: 'lateral-ventricle',
  ThirdVentricle: 'third-ventricle',
  FourthVentricle: 'fourth-ventricle',
  Callosum: 'callosum',
  White: 'white',
  Cerebellum: 'cerebellum',
  BrainStem: 'brainstem',
};
export const single = new Set(['third-ventricle', 'fourth-ventricle', 'callosum', 'brainstem']);
export const sideName = (side) => (side === 'L' ? 'Left' : side === 'R' ? 'Right' : '');
export const displayName = (regions, id, side) => (sideName(side) + ' ' + regions[id].name).trim();
export const halves = (name) => (name.endsWith('_L') ? 'L' : name.endsWith('_R') ? 'R' : '');
export const color = {
  hemisphere: '#d1b8a3',
  cerebellum: '#b99176',
  brainstem: '#d8bb91',
  white: '#e4d5b8',
  // Muted anatomical context, never a coloured functional highlight.
  thalamus: '#b49c87',
  hippocampus: '#ac917d',
  amygdala: '#af937a',
  caudate: '#c3ac95',
  putamen: '#a9907e',
  pallidum: '#bba28c',
  accumbens: '#a18572',
  ventral: '#aa907b',
  callosum: '#d2bca4',
  'lateral-ventricle': '#68605b',
  'third-ventricle': '#6f6460',
  'fourth-ventricle': '#726664',
};

const dk = Object.fromEntries(
  Object.entries(parcels).flatMap(([id, codes]) => codes.map((code) => [code, id])),
);
export function surfaceRegion(d) {
  return dk[d] || 'hemisphere';
}
export function contains(id, d) {
  return parcels[id]?.includes(d) || false;
}
const territories = Object.fromEntries(
  ['L', 'R'].map((side) => [
    side,
    Uint8Array.from({ length: 36 }, (_, d) => {
      const id = surfaceRegion(d);
      return supported(id, side) ? channels.indexOf(id) + 1 : 0;
    }),
  ]),
);
// A zero channel is never animated. In particular, the two replication
// labels have no inferred onset, amplitude, or direction of communication.
export const territory = (d, side) => territories[side]?.[d] || 0;

const codes = {
  2: 'white',
  4: 'lateral-ventricle',
  5: 'lateral-ventricle',
  7: 'cerebellum',
  8: 'cerebellum',
  10: 'thalamus',
  11: 'caudate',
  12: 'putamen',
  13: 'pallidum',
  14: 'third-ventricle',
  15: 'fourth-ventricle',
  16: 'brainstem',
  17: 'hippocampus',
  18: 'amygdala',
  26: 'accumbens',
  28: 'ventral',
  41: 'white',
  43: 'lateral-ventricle',
  44: 'lateral-ventricle',
  46: 'cerebellum',
  47: 'cerebellum',
  49: 'thalamus',
  50: 'caudate',
  51: 'putamen',
  52: 'pallidum',
  53: 'hippocampus',
  54: 'amygdala',
  58: 'accumbens',
  60: 'ventral',
  251: 'callosum',
  252: 'callosum',
  253: 'callosum',
  254: 'callosum',
  255: 'callosum',
};
export function voxel(code) {
  if (code >= 100 && code < 190) {
    const d = code % 50;
    return { id: surfaceRegion(d), d, side: code >= 150 ? 'R' : 'L' };
  }
  const id = codes[code];
  return id ? { id, side: single.has(id) ? '' : code >= 41 ? 'R' : 'L' } : null;
}
