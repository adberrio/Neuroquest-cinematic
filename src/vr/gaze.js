// Keep a completed target latched until gaze leaves it. A short miss hides
// progress but does not re-trigger a control at a noisy polygon boundary.
export class Dwell {
  constructor(seconds = 1.8) {
    this.duration = seconds * 1000;
    this.reset();
  }
  reset() {
    this.id = '';
    this.since = 0;
    this.latched = '';
    this.missed = null;
    this.last = 0;
  }
  sample(id, now) {
    if (this.last && now - this.last > 650) this.reset();
    this.last = now;
    if (!id) {
      if (this.missed == null) this.missed = now;
      if (now - this.missed > 115) {
        this.id = '';
        this.latched = '';
      }
      return { progress: 0, fire: false };
    }
    this.missed = null;
    if (this.id !== id) {
      this.id = id;
      this.since = now;
    }
    if (this.latched === id) return { progress: 0, fire: false };
    const progress = Math.min(1, (now - this.since) / this.duration);
    const fire = progress >= 1;
    if (fire) this.latched = id;
    return { progress, fire };
  }
}
