import { frameAt, response, duration } from '../core/reasoning.js';

export const length = 120;
export const scenes = [0, 15, 40, 60, 85, 105];
export const simulationNote =
  'Illustrative neural simulation. Activity is not recorded from individual participants.';
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export function ease(a, b, t) {
  const u = clamp((t - a) / (b - a));
  return u * u * (3 - 2 * u);
}
export const windowed = (t, a, b, c, d) => ease(a, b, t) * (1 - ease(c, d, t));
export const sceneAt = (t) => scenes.findLastIndex((start) => t >= start);

// Each slot gives the spoken time interval and optional caption change points.
// Phrases follow the rendered voice. Cloud speech APIs are never used.
export const script = [
  [0.42, 4.05, 'A helmet is to a head as a shoe is to what?'],
  [4.8, 5.79, 'A foot.'],
  [
    6.03,
    12.71,
    'In just a few seconds, the human brain|has identified a relationship and transferred it|from one situation to another.',
    8.12,
    10.98,
  ],
  [12.96, 14.97, 'This is analogical reasoning.'],
  [
    15.67,
    22.43,
    'In 2018, Whitaker and colleagues investigated|how analogical reasoning develops|throughout childhood and adolescence.',
    18.36,
    20.28,
  ],
  [
    23.2,
    31.17,
    'Using functional magnetic resonance imaging,|they examined how the brain responds|when individuals identify relationships between objects.',
    25.7,
    27.45,
  ],
  [
    32.04,
    39.55,
    'Participants completed visual analogies|and semantic matching tasks while researchers|measured changes associated with blood oxygenation.',
    34.09,
    36.42,
  ],
  [
    40.7,
    46.88,
    'In a partial replication involving thirty participants,|I compared analogical reasoning with semantic matching.',
    43.71,
  ],
  [47.65, 50.97, 'Two locations survived whole-brain statistical correction.'],
  [
    51.52,
    56.97,
    'The right precuneus and a second location|identified as right cerebral white matter.',
    54.12,
  ],
  [57.52, 59.43, 'Let us take a closer look.'],
  [
    61.88,
    68.2,
    'The precuneus is associated with mental imagery,|spatial representations, memory and attention.',
    64.99,
  ],
  [
    69.12,
    75.7,
    'During analogical reasoning, it may contribute|to the representation and comparison of relationships.',
    71.72,
  ],
  [
    76.72,
    84.13,
    'However, observing activity in this region|does not establish which of these processes|is responsible for the finding.',
    79.25,
    82.04,
  ],
  [
    85.72,
    90.99,
    'Beneath the cerebral cortex lies an extensive|system of communication pathways.',
    88.46,
  ],
  [91.87, 96, 'White matter enables distant brain regions|to exchange information.', 94.09],
  [
    97.02,
    104.32,
    'Although my analysis identified a significant location here,|its specific pathway and functional contribution|remain uncertain.',
    100.36,
    102.67,
  ],
  [105.21, 108.39, 'We can observe biological processes associated with reasoning.'],
  [
    108.84,
    113.51,
    'But does knowing where a thought occurs|mean that we understand how it emerges?',
    110.72,
  ],
  [
    113.97,
    119.3,
    'And how does the brain discover relationships|between things that appear entirely different?',
    116.19,
  ],
];
export const captions = script.flatMap(([from, to, sentence, ...times]) =>
  sentence.split('|').map((words, i) => [i ? times[i - 1] : from, times[i] ?? to, words]),
);
export const captionAt = (t) => captions.find(([a, b]) => t >= a && t < b)?.[2] ?? '';

// Drive two of the existing V2 picture stories and their 25 participant poses.
// Editing the duration of a shot must never accelerate the hemodynamic kernel.
export const onsets = [15.35, 27.25];
const shot = 11.9;
export const poseSeconds = shot / 16;
export function participant(t) {
  const i = t < onsets[1] ? 0 : 1;
  return frameAt((1 + i) * duration + clamp((t - onsets[i]) / poseSeconds, 0, 15.99));
}

// Illustrative timing in *film seconds*, without any statistical-map input.
// Broad processes overlap. A brief event at the scripted key press coincides
// with pose 24. The same fast drive feeds the slow causal convolution.
function drive(t) {
  // Include the opening analogy in the visible history. Its recovery and
  // undershoot can be inspected as the observation space comes into view.
  let total = 0;
  for (const [at, level] of [
    [0.9, 0.76],
    [2.5, 0.54],
    [4.85, 0.86],
  ])
    total += level * Math.exp(-0.5 * ((t - at) / 0.32) ** 2);
  for (const start of onsets) {
    const local = t - start;
    if (local < 0 || local > shot) continue;
    for (const [event, amplitude, sigma] of [
      [1.12, 0.67, 0.31],
      [3.5, 0.64, 0.48],
      [6.35, 0.89, 0.54],
      [8, 0.52, 0.34],
      [12, 0.97, 0.29],
    ]) {
      const d = (local - event * poseSeconds) / sigma;
      total +=
        amplitude *
        Math.exp(-0.5 * d * d) *
        (0.81 + 0.12 * Math.cos(16 * local) + 0.07 * Math.sin(31 * local));
    }
  }
  return total;
}
const hz = 40;
const fast = Float32Array.from({ length: hz * 46 + 1 }, (_, i) => drive(i / hz));
const kernel = Float32Array.from({ length: hz * 32 }, (_, i) => response(i / hz));
const slow = fast.map((_, i) => {
  let y = 0;
  for (let k = 1; k <= i && k < kernel.length; k++) y += fast[i - k] * kernel[k];
  return y / (hz * 1.9);
});
export function physiology(time, bold = false) {
  const values = bold ? slow : fast,
    x = clamp(time * hz, 0, values.length - 1);
  const n = Math.floor(x);
  return values[n] + (values[Math.min(n + 1, values.length - 1)] - values[n]) * (x - n);
}

// Give a directional hint only when the subject is out of view. Avoid
// moving the world (or a visitor's horizon) to follow their gaze.
export function wayfinding(t, dir) {
  if (t < 0.5 || (t >= 58.8 && t < 105.5) || t >= 115.4) return '';
  const yaw = Math.atan2(dir.x, -dir.z);
  const room = t > 14.7 && t < 39.5;
  if (Math.abs(yaw) < (room ? 1.5 : 0.59)) {
    if (Math.abs(dir.y) > 0.66) return dir.y > 0 ? '↓  Look down' : '↑  Look up';
    return '';
  }
  const what = t < 14.7 ? 'Analogy' : room ? 'Experiment' : 'Brain';
  return yaw > 0 ? '‹  ' + what : what + '  ›';
}

export function exposure(t) {
  const cut = sceneAt(t);
  if (cut < 0) return 0;
  // The research shot grows directly out of the observation. The other
  // scale changes use soft dips to black around a stationary viewer.
  if (cut === 0) return windowed(t, 0, 0.9, 13.84, 15);
  if (cut < 3) return windowed(t, 15, 16.45, 58, 60);
  if (cut === 3) return windowed(t, 60, 62.6, 83.65, 85);
  if (cut === 4) return windowed(t, 85, 86.95, 103.35, 105);
  return windowed(t, 105, 106.94, 113.27, 116.64);
}
