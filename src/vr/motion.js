import * as T from '../../vendor/three.module.js';
import { clamp, rad } from '../core/anatomy.js';

// Device coordinates are relative to a flat phone in portrait. First align
// the back camera and compensate for display rotation, then take differences
// from the orientation accepted when entering or recentering the viewer.
export function orientation({ alpha, beta, gamma }, angle) {
  if (![alpha, beta, gamma].every(Number.isFinite)) return null;
  return new T.Quaternion()
    .setFromEuler(new T.Euler(beta * rad, alpha * rad, -gamma * rad, 'YXZ'))
    .multiply(new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2))
    .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -angle * rad))
    .normalize();
}

export class Tracking {
  constructor(note, dirty) {
    this.note = note;
    this.dirty = dirty;
    this.goal = new T.Quaternion();
    this.listen = (e) => {
      const q = orientation(e, screen.orientation?.angle ?? window.orientation ?? 0);
      if (!q) return;
      this.reading = q;
      if (!this.origin) {
        this.origin = q.clone().invert();
        this.active = true;
        clearTimeout(this.timeout);
        this.note('Motion tracking on');
      }
      this.goal.multiplyQuaternions(this.origin, q).normalize();
      this.dirty();
    };
    this.reset();
  }
  // Call synchronously from the Start button so WebKit retains user activation.
  permission() {
    const sensor = window.DeviceOrientationEvent;
    if (!sensor || !window.isSecureContext) return Promise.resolve(false);
    try {
      return typeof sensor.requestPermission === 'function'
        ? sensor.requestPermission().then(
            (result) => result === 'granted',
            () => false,
          )
        : Promise.resolve(true);
    } catch {
      return Promise.resolve(false);
    }
  }
  start() {
    window.addEventListener('deviceorientation', this.listen, true);
    this.timeout = setTimeout(() => {
      if (!this.active) {
        this.stop();
        this.note('No motion data. Drag to look, tap to select.');
      }
    }, 2800);
  }
  look(yaw, pitch) {
    if (this.active) return;
    this.yaw = clamp(this.yaw + yaw, -1.7, 1.7);
    this.pitch = clamp(this.pitch + pitch, -1.1, 1.1);
    this.goal.setFromEuler(new T.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    this.dirty();
  }
  reset() {
    this.origin = this.reading?.clone().invert() || null;
    this.goal.identity();
    this.pitch = this.yaw = 0;
  }
  stop() {
    window.removeEventListener('deviceorientation', this.listen, true);
    clearTimeout(this.timeout);
    this.active = false;
    this.reading = null;
    this.reset();
  }
}
