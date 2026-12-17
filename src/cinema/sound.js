import { resource } from '../core/assets.js';
import { clamp, length, script } from './story.js';

// Download only the compressed stems. Decoding and Web Audio activation
// start with the user's gesture, including when permission prompts follow.
const pending = new Map();
function get(name) {
  if (!pending.has(name)) {
    const file = resource('assets/cinema/' + name + '.mp3')
      .then((r) => r.arrayBuffer())
      .catch((error) => {
        pending.delete(name);
        throw error;
      });
    pending.set(name, file);
  }
  return pending.get(name);
}
export function prefetch() {
  return Promise.allSettled(['voice', 'score'].map(get));
}

// Side-chain automation follows the whole sentences, never a subtitle break.
export function duck(t) {
  let volume = 1;
  for (const [a, b] of script) {
    volume = Math.min(
      volume,
      1 - 0.49 * clamp((t - a + 0.35) / 0.29) * clamp((b + 0.78 - t) / 0.78),
    );
  }
  return volume;
}

async function bounded(operation, ms) {
  // Some browsers leave resume() pending indefinitely with no output device.
  let timeout;
  const deadline = new Promise((_, reject) => {
    timeout = setTimeout(() => reject(Error('Audio timed out')), ms);
  });
  try {
    return await Promise.race([operation, deadline]);
  } finally {
    clearTimeout(timeout);
  }
}

export class Soundtrack {
  constructor() {
    this.offset = 0;
    this.running = false;
    this.stems = new Map();
    this.nodes = [];
  }
  async prepare({ voice, score }, consent = Promise.resolve()) {
    if (!voice && !score) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) throw Error('Audio unavailable');
      // Use the output device rate. The browser resamples each MP3 once
      // instead of converting the full mix on the realtime audio thread.
      try {
        this.audio = new Ctx({ latencyHint: 'balanced' });
      } catch {
        this.audio = new Ctx();
      }
      const c = this.audio;
      // Unlock synchronously for iOS. The one-sample buffer is silent.
      const opening = c.resume();
      opening.catch(() => {});
      const silent = c.createBufferSource();
      silent.buffer = c.createBuffer(1, 1, c.sampleRate);
      silent.connect(c.destination);
      silent.start();
      // Time spent in a permission prompt should not count against audio.
      await consent;
      if (this.closed) return;
      await bounded(opening, 4000);
      const stem = async (name) => {
        const bytes = await get(name);
        if (this.closed) return;
        const decoded = await c.decodeAudioData(bytes.slice(0));
        if (decoded.duration < length - 0.1) throw Error('Incomplete ' + name + ' track');
        return decoded;
      };
      for (const [name, enabled] of [
        ['voice', voice],
        ['score', score],
      ]) {
        if (!enabled || this.closed) continue;
        try {
          const decoded = await bounded(stem(name), 25000);
          if (!this.closed) this.stems.set(name, decoded);
        } catch {
          pending.delete(name);
        }
      }
    } catch {
      // Play the captioned film using the monotonic clock below.
    }
    if (!this.closed && !this.stems.size) this.disconnect();
  }
  disconnect() {
    this.audio?.close().catch(() => {});
    this.audio = null;
  }
  now() {
    return this.audio ? this.audio.currentTime : performance.now() * 0.001;
  }
  time() {
    return clamp(
      this.offset + (this.running ? Math.max(0, this.now() - this.anchor) : 0),
      0,
      length,
    );
  }
  play() {
    if (this.running || this.closed) return;
    this.anchor = this.now() + (this.audio?.state === 'running' ? 0.035 : 0);
    this.running = true;
    if (!this.audio) return;
    if (this.audio.state !== 'running') this.audio.resume().catch(() => {});
    for (const [name, buffer] of this.stems) {
      const source = this.audio.createBufferSource(),
        gain = this.audio.createGain();
      const quiet = name === 'score' && this.stems.has('voice');
      source.buffer = buffer;
      source.connect(gain);
      gain.connect(this.audio.destination);
      gain.gain.setValueAtTime(0, this.anchor);
      gain.gain.linearRampToValueAtTime(quiet ? duck(this.offset) : 1, this.anchor + 0.015);
      if (quiet) {
        let previous = duck(this.offset);
        const steps = Math.ceil((length - this.offset) * 20);
        for (let i = 1; i <= steps; i++) {
          const value = duck(this.offset + i / 20);
          if (value !== previous) {
            // Compress flat sections of the envelope into single ramps.
            if (i > 1) gain.gain.linearRampToValueAtTime(previous, this.anchor + (i - 1) / 20);
            gain.gain.linearRampToValueAtTime(value, this.anchor + i / 20);
          }
          previous = value;
        }
      }
      source.start(this.anchor, this.offset);
      this.nodes.push({ source, gain });
    }
  }
  pause() {
    if (!this.running) return;
    this.offset = this.time();
    this.running = false;
    for (const { source, gain } of this.nodes) {
      const t = this.audio.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(0, t, 0.004);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.stop(t + 0.024);
    }
    this.nodes = [];
  }
  seek(t) {
    const running = this.running;
    this.pause();
    this.offset = clamp(t, 0, length);
    if (running && this.offset < length) this.play();
  }
  dispose() {
    this.pause();
    this.closed = true;
    this.stems.clear();
    this.disconnect();
  }
}
