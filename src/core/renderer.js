import * as T from '../../vendor/three.module.js';
import { clamp } from './anatomy.js';

export function isSmall() {
  return matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) <= 3;
}

// Resolution is independent of the model scale. Do not count static rest,
// long asset waits or time spent backgrounded against the frame budget.
export class Display {
  constructor(canvas, { vr = false, onLoss = () => {} } = {}) {
    this.canvas = canvas;
    this.vr = vr;
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: !vr,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (vr) this.renderer.setClearColor(0x11100f, 1);
    this.scene = new T.Scene();
    this.sum = 0;
    this.count = 0;
    this.last = 0;
    this.ceiling = Math.min(devicePixelRatio || 1, vr ? 1.6 : 2);
    this.ratio = this.ceiling;
    canvas.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault();
      onLoss();
    });
    this.size();
  }
  size() {
    const w = (this.w = this.canvas.clientWidth || innerWidth);
    const h = (this.h = this.canvas.clientHeight || innerHeight);
    const max = this.vr ? 1800000 : isSmall() ? 1750000 : 4200000;
    this.ceiling = Math.min(devicePixelRatio || 1, this.vr ? 1.6 : 2, Math.sqrt(max / (w * h)));
    this.ratio = clamp(this.ratio, 0.65, this.ceiling);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
  }
  frame(t) {
    const time = t - this.last;
    this.last = t;
    if (time <= 0 || time > 120) {
      this.count = this.sum = 0;
      return;
    }
    this.sum += time;
    this.count++;
    if (this.count < 40) return;
    const ms = this.sum / this.count;
    const next = clamp(this.ratio * (ms > 24 ? 0.84 : ms < 18 ? 1.08 : 1), 0.65, this.ceiling);
    if (Math.abs(next - this.ratio) > 0.04) {
      this.ratio = next;
      this.renderer.setPixelRatio(next);
    }
    this.sum = this.count = 0;
  }
  dispose() {
    this.renderer.dispose();
  }
}
