// One deterministic, seekable time base for the participant, cortical model,
// illustrative travelling signals and graph. All times are editorial choices.
// Nothing in this module reads, predicts or fits a participant's fMRI data.
export const trials = [
  {
    pictures: ['helmet', 'head', 'shoe'],
    options: ['sock', 'road', 'foot', 'bicycle'],
    answer: 2,
    foil: 0,
    observe: 'She sees a helmet, a head and a shoe.',
    relation: 'She recalls how a helmet protects the head.',
    mapping: 'A sock goes with a shoe. She looks for the part the shoe protects.',
    choice: 'She selects the foot. Each item protects a body part.',
    verb: 'protects',
  },
  {
    pictures: ['chalk', 'blackboard', 'pencil'],
    options: ['canvas', 'paper', 'book', 'sock'],
    answer: 1,
    foil: 2,
    observe: 'She sees chalk, a blackboard and a pencil.',
    relation: 'She recalls how chalk leaves marks on a blackboard.',
    mapping: 'A book suggests school. She looks for a surface to write on.',
    choice: 'She selects paper. Each tool goes with its writing surface.',
    verb: 'writes on',
  },
  {
    pictures: ['lid', 'jar', 'cap'],
    options: ['bottle', 'paper', 'clock', 'gloves'],
    answer: 0,
    foil: 2,
    observe: 'The next pictures show a lid, a jar and a bottle cap.',
    relation: 'She recalls how a jar lid seals a container.',
    mapping: 'The clock is round too. She looks for a container the cap seals.',
    choice: 'She selects the bottle. Each cover seals its matching container.',
    verb: 'seals',
  },
  {
    pictures: ['key', 'lock', 'laptop'],
    options: ['keyboard', 'paper', 'door', 'phone_account'],
    answer: 3,
    foil: 0,
    observe: 'A key and a padlock appear beside a password on a screen.',
    relation: 'The key opens a lock. She thinks about gaining access.',
    mapping: 'She can type a password on a keyboard. She thinks about what it unlocks.',
    choice: 'She selects the account. A password gives access, like a key.',
    verb: 'unlocks',
  },
];

export const pictureName = (id) =>
  ({ phone_account: 'account', laptop: 'password', cap: 'cap', lock: 'padlock' })[id] || id;

// Overlapping processes are separated here to make their roles inspectable.
// "focus" controls annotations only. It never moves the camera or selects an
// empirical finding. Laterality is explicit in regions.js.
export const stages = [
  {
    start: 0,
    label: 'Observe',
    title: 'Seeing the objects',
    line: 'observe',
    reference: '28295877',
    explanation:
      'The gold highlights emphasize object recognition. Whitaker and colleagues observed occipital and temporal responses in both the analogy and semantic tasks.',
    focus: ['visual', 'temporal'],
    brief: 'Visual and temporal areas help identify objects.',
    process: 'Visual and temporal areas help identify familiar objects.',
  },
  {
    start: 3.4,
    label: 'Retrieve',
    title: 'Finding the relation',
    line: 'relation',
    reference: '28295877',
    explanation:
      'Several associations may come to mind. The illustration emphasizes left inferior frontal cortex as she retrieves the relevant one. Whitaker and colleagues linked this area to the development of controlled semantic retrieval.',
    focus: ['ifg', 'temporal'],
    brief: 'Left inferior frontal cortex helps retrieve meaning.',
    process: 'The left inferior frontal gyrus helps retrieve a relevant meaning.',
  },
  {
    start: 7.4,
    label: 'Map',
    title: 'Comparing relations',
    line: 'mapping',
    reference: '27012301',
    explanation:
      'The illustration brings frontal and parietal areas into view as she compares relationships. A meta-analysis found consistent involvement of left rostrolateral prefrontal cortex across analogy studies. Completing a pair can make different demands from comparing two complete pairs.',
    focus: ['rlpfc', 'ipl'],
    brief: 'Frontal and parietal areas help compare relations.',
    process: 'Frontal and parietal regions can help compare relationships.',
  },
  {
    start: 12,
    label: 'Select',
    title: 'Making a choice',
    line: 'choice',
    reference: '15238433',
    explanation:
      'The key press marks her choice. The emphasis on right dorsolateral prefrontal cortex draws on evidence about competing responses in a verbal analogy task. Its role in this picture example is illustrative.',
    focus: ['ifg', 'dlpfc'],
    brief: 'Prefrontal systems can help select a response.',
    process: 'Prefrontal systems can help select between competing responses.',
  },
  {
    start: 16,
    label: 'BOLD',
    title: 'The delayed response',
    reference: '15050587',
    explanation:
      'The broader rose response reflects earlier inputs to the model. Real hemodynamic responses vary across people and brain regions. This observation interval was added for the demonstration.',
    focus: ['rlpfc', 'ipl'],
    brief: 'Blood oxygenation changes over seconds.',
    process: 'Blood oxygenation changes over seconds. The curve is a teaching model.',
  },
];
export const duration = 21;
export const cycle = duration * trials.length;
export const channels = ['visual', 'temporal', 'ifg', 'ipl', 'rlpfc', 'dlpfc'];
const count = channels.length;
const wrap = (t, total) => ((t % total) + total) % total;
const step = 1 / 20;
const samples = Math.round(cycle / step);
const stride = 2 * (count + 1);
const table = new Float32Array(stride * samples);
const index = (i, c) => wrap(i, samples) * stride + c * 2;
const bell = (x, width) => Math.exp(-0.5 * (x / width) ** 2);

// A simple double-gamma-like kernel. Its positive lobe peaks near five
// model seconds. The negative lobe creates a small post-stimulus undershoot.
// This is deliberately generic. Actual HRFs vary across people and regions.
export function response(t) {
  if (t <= 0) return 0;
  return (t / 5) ** 5 * Math.exp(5 - t) - 0.135 * (t / 15) ** 15 * Math.exp(15 - t);
}

// Synthetic inputs. Rows follow channels. Events overlap within and between
// regions, so no time window is assigned exclusively to a single area.
const events = [
  [
    [1.4, 1.1, 1],
    [4.2, 1.2, 0.33],
    [9.5, 1.6, 0.5],
    [12.2, 0.9, 0.3],
  ],
  [
    [2.3, 1.25, 0.78],
    [5.1, 1.45, 0.72],
    [8.7, 1.6, 0.48],
  ],
  [
    [4.8, 1.5, 0.91],
    [8.6, 1.1, 0.43],
    [11.75, 1.2, 0.83],
  ],
  [
    [2.1, 1.35, 0.34],
    [6.25, 1.5, 0.42],
    [9.6, 1.6, 0.85],
  ],
  [
    [5.8, 1.7, 0.38],
    [9.45, 1.5, 0.98],
    [12.2, 1.15, 0.28],
  ],
  [
    [7.7, 1.8, 0.28],
    [11.7, 1.28, 1],
    [13.6, 0.84, 0.26],
  ],
];
const kernel = Float32Array.from({ length: 32 / step }, (_, i) => response(i * step));
for (let c = 1; c <= count; c++) {
  for (let i = 0; i < samples; i++) {
    const t = i * step;
    let drive = 0;
    for (const [at, width, weight] of events[c - 1])
      drive += weight * bell((t % duration) - at, width);
    // Fast fluctuations are only a visual cue, not an oscillation estimate.
    const ripple = 0.77 + 0.16 * Math.sin(t * 5.3 + c) + 0.07 * Math.cos(t * 9.8 - c);
    table[index(i, c)] = Math.min(1, drive * ripple);
  }
  for (let i = 0; i < samples; i++) {
    let value = 0;
    // Causal convolution over the loop, including the preceding trial's tail.
    for (let lag = 1; lag < kernel.length; lag++) value += table[index(i - lag, c)] * kernel[lag];
    const k = index(i, c);
    table[k + 1] = (value * step) / 2.9;
    // Channel zero in this table is the mean for the plot. Shader slot
    // zero stays empty so unrelated tissue can never receive this mean.
    const mean = index(i, 0);
    table[mean] += table[k] / count;
    table[mean + 1] += table[k + 1] / count;
  }
}

export function sample(t, channel = 0, layer = 0) {
  const n = t / step;
  const i = Math.floor(n);
  const a = table[index(i, channel) + layer];
  return a + (table[index(i + 1, channel) + layer] - a) * (n - i);
}

const movement = [
  [0, 0],
  [1.7, 0],
  [2.5, 6],
  [3.4, 1],
  [5, 0],
  [6, 4],
  [7.1, 1],
  [8.1, 12],
  [9.2, 14],
  [9.9, 4],
  [10.55, 1],
  [11.4, 17],
  [11.75, 18],
  [12, 24],
  [12.38, 24],
  [12.8, 17],
  [13.7, 3],
  [14.2, 0],
  [16, 1],
  [17.5, 8],
  [19, 4],
  [20.5, 0],
  [duration, 0],
];
function poseAt(t) {
  const next = movement.findIndex(([start]) => start > t);
  if (next <= 0) return 0;
  const [a, from] = movement[next - 1],
    [b, to] = movement[next];
  const u = (t - a) / (b - a);
  return Math.round(from + (to - from) * u * u * (3 - 2 * u));
}

export function frameAt(time, reduced = false) {
  time = wrap(time, cycle);
  const trialIndex = Math.floor(time / duration);
  const t = time - duration * trialIndex;
  const stageIndex = stages.findLastIndex((stage) => stage.start <= t + 1e-8);
  const stage = stages[stageIndex],
    trial = trials[trialIndex];
  const chosen = stageIndex >= 3;
  const answer = pictureName(trial.options[trial.answer]);
  const pose = reduced ? (stageIndex === 3 ? 24 : 0) : poseAt(t);
  return {
    time,
    t,
    trialIndex,
    trial,
    stageIndex,
    stage,
    chosen,
    pose,
    answer,
    end: stages[stageIndex + 1]?.start || duration,
    caption:
      trial[stage.line] ||
      'She chose ' +
        (answer === 'paper' ? '' : 'the ') +
        answer +
        '. Simulated BOLD lingers after her choice.',
  };
}

export class Reasoning {
  constructor(time = 0) {
    this.time = wrap(time, cycle);
    this.values = new Float32Array(stride);
  }
  advance(seconds) {
    if (Number.isFinite(seconds)) this.time = wrap(this.time + seconds, cycle);
  }
  seek(stage, trial = Math.floor(this.time / duration)) {
    const n = wrap(trial * stages.length + stage, trials.length * stages.length);
    this.time = Math.floor(n / stages.length) * duration + stages[n % stages.length].start;
  }
  move(action) {
    const { trialIndex, stageIndex } = frameAt(this.time);
    if (action === 'previous') this.seek(stageIndex - 1);
    if (action === 'next') this.seek(stageIndex + 1);
    if (action === 'replay') this.seek(0);
    if (action === 'back-trial') this.seek(0, trialIndex - 1);
    if (action === 'next-trial') this.seek(0, trialIndex + 1);
  }
  frame({ signals, bold }, reduced = false) {
    const f = frameAt(this.time, reduced);
    const t = reduced ? f.time - f.t + (f.stage.start + f.end) / 2 : f.time;
    for (let c = 1; c <= count; c++) {
      this.values[2 * c] = signals ? sample(t, c, 0) : 0;
      this.values[2 * c + 1] = bold ? sample(t, c, 1) : 0;
    }
    f.values = this.values;
    f.modelTime = t;
    return f;
  }
}
