import * as T from '../../vendor/three.module.js';
import { Tracking } from '../vr/motion.js';
import { Dwell } from '../vr/gaze.js';
import { Display, isSmall } from '../core/renderer.js';
import { rad, panel, release } from './graphics.js';
import { clamp } from './story.js';

const up = new T.Vector3(0, 1, 0);
const front = new T.Vector3(0, 0, -1);

export function heading(q) {
  const p = front.clone().applyQuaternion(q);
  return Math.atan2(-p.x, -p.z);
}

// Use the original portrait-to-landscape device quaternion and permission
// handling. Only yaw is removed when centering, to keep physical up stable
// even when a person is looking down at the recenter command.
export class Panorama extends Tracking {
  constructor() {
    super(
      () => {},
      () => {},
    );
    const receive = this.listen;
    this.listen = (event) => {
      const active = this.active;
      receive(event);
      if (this.active && !active) this.recenter();
    };
    this.yaw = 0;
    this.pitch = 0;
  }
  recenter() {
    if (!this.reading) {
      this.reset();
      return;
    }
    this.origin = new T.Quaternion().setFromAxisAngle(up, -heading(this.reading));
    this.goal.multiplyQuaternions(this.origin, this.reading);
  }
  look(yaw, pitch) {
    if (this.active || (!yaw && !pitch)) return;
    this.yaw = (this.yaw + yaw) % (2 * Math.PI);
    this.pitch = clamp(this.pitch + pitch, -Math.PI / 2, Math.PI / 2);
    this.goal.setFromEuler(new T.Euler(this.pitch, this.yaw, 0, 'YXZ'));
  }
}

// World-space command row. Lock the row's azimuth as it comes into sight.
// Afterward the gaze ray must actually travel across the four targets.
export class LookDown {
  constructor(scene) {
    this.root = new T.Group();
    this.root.visible = false;
    scene.add(this.root);
    this.commands = ['pause', 'center', 'restart', 'exit'];
    this.tiles = this.commands.map((command, i) => {
      const tile = panel(this.root, 0.39, 0.39, 192, { over: true });
      const y = (i - 1.5) * 11 * rad;
      tile.position.set(Math.sin(y), 0, -Math.cos(y)).multiplyScalar(2.45);
      tile.rotation.y = -y;
      tile.name = command;
      tile.renderOrder = 99;
      return tile;
    });
    this.dwell = new Dwell(1.55);
    this.direction = new T.Vector3();
    this.ray = new T.Raycaster();
    this.zero = new T.Vector2();
    this.axis = new T.Group();
    scene.add(this.axis);
    this.axis.add(this.root);
    this.root.rotation.x = -42 * rad;
  }
  draw(paused, hover) {
    const key = paused + ':' + hover;
    if (this.key === key) return;
    this.key = key;
    for (const tile of this.tiles)
      tile.paint((ctx, w, h) => {
        const cmd = tile.name;
        const title = {
          pause: paused ? 'Resume' : 'Pause',
          center: 'Recenter',
          restart: 'Restart',
          exit: 'Exit',
        }[cmd];
        const active = cmd === hover;
        ctx.fillStyle = active ? '#e4bd84' : '#10161bea';
        ctx.beginPath();
        ctx.roundRect(3, 5, w - 6, h - 10, 34);
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle = active ? '#120e0b' : '#fff2db';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.save();
        ctx.translate(w * 0.5, h * 0.375);
        ctx.beginPath();
        if (cmd === 'pause') {
          if (paused) {
            ctx.moveTo(-15, -23);
            ctx.lineTo(21, 0);
            ctx.lineTo(-15, 23);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.rect(-18, -21, 7, 42);
            ctx.rect(11, -21, 7, 42);
            ctx.fill();
          }
        }
        if (cmd === 'center') {
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          for (let i = 0; i < 4; i++) {
            ctx.rotate(Math.PI / 2);
            ctx.moveTo(15, 0);
            ctx.lineTo(30, 0);
          }
        }
        if (cmd === 'restart') {
          ctx.arc(0, 0, 23, 0.88 * Math.PI, -0.85 * Math.PI, true);
          ctx.lineTo(-5, -11);
          ctx.moveTo(-21, -11);
          ctx.lineTo(-21, -28);
        }
        if (cmd === 'exit') {
          ctx.moveTo(-19, -19);
          ctx.lineTo(19, 19);
          ctx.moveTo(19, -19);
          ctx.lineTo(-19, 19);
        }
        ctx.stroke();
        ctx.restore();
        ctx.textAlign = 'center';
        ctx.font = '530 30px Inter,sans-serif';
        ctx.fillText(title, w / 2, h * 0.82, w * 0.93);
      });
  }
  update(cam, now, enabled, paused) {
    // Leave the nadir clear so a viewer can explore the cells underfoot.
    const down = -this.direction.copy(front).applyQuaternion(cam.quaternion).y;
    const visible =
      enabled && (this.root.visible ? down > 0.31 && down < 0.92 : down > 0.4 && down < 0.87);
    if (!visible) {
      this.dwell.reset();
      this.root.visible = false;
      return null;
    }
    if (!this.root.visible) {
      this.root.visible = true;
      this.axis.rotation.y = heading(cam.quaternion);
    }
    this.axis.updateMatrixWorld(true);
    this.ray.setFromCamera(this.zero, cam);
    const hit = this.ray.intersectObjects(this.tiles, false)[0]?.object.name || '';
    const { progress, fire } = this.dwell.sample(hit, now);
    this.draw(paused, hit);
    return { progress, action: fire ? hit : null };
  }
  dispose() {
    release(this.axis);
  }
}

export class Rig {
  constructor(canvas, split, onLoss) {
    this.split = split;
    this.display = new Display(canvas, { vr: split, onLoss });
    this.scene = this.display.scene;
    this.camera = new T.PerspectiveCamera(72, 1, 0.095, 32);
    this.camera.focus = 2.75;
    this.pair = new T.StereoCamera();
    this.pair.eyeSep = 0.062;
    this.pair.aspect = 1;
    this.lean = isSmall() || (navigator.hardwareConcurrency || 6) <= 4;
    this.low = this.lean && (navigator.deviceMemory || 6) <= 3;
    this.slowFrames = 0;
    this.resize();
  }
  resize() {
    this.display.size();
    const { w, h } = this.display,
      cam = this.camera;
    cam.aspect = (this.split ? w / 2 : w) / h;
    cam.fov = this.split
      ? 72
      : clamp((2 * Math.atan(1.25 / cam.aspect)) / rad, 48, cam.aspect < 1 ? 80 : 62);
    cam.updateProjectionMatrix();
    const fovWidth = 2 * Math.tan((cam.fov * rad) / 2) * cam.aspect;
    this.fit = Math.min(1, fovWidth / 1.31, Math.tan((cam.fov * rad) / 2) / 0.51);
  }
  matrices(rotation) {
    this.camera.quaternion.copy(rotation);
    this.camera.updateMatrixWorld(true);
    if (!this.split) return;
    this.pair.update(this.camera);
    for (const eye of [this.pair.cameraL, this.pair.cameraR]) {
      eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    }
  }
  render(now) {
    const { renderer: r, scene, w, h } = this.display;
    // Bound the cost even below the V2 resolution controller's sampling range.
    const dt = now - this.display.last;
    const pressure = dt > 1200 ? 0 : dt > 55 ? 5 : dt > 26 ? 1 : 0;
    this.slowFrames = pressure ? this.slowFrames + pressure : Math.max(0, this.slowFrames - 1);
    if (this.slowFrames > 36) {
      this.low = true;
      const d = this.display;
      if (d.ratio > 0.651) {
        d.ratio = Math.max(0.65, d.ratio * (pressure === 5 ? 0.71 : 0.86));
        r.setPixelRatio(d.ratio);
        d.count = d.sum = 0;
      }
      this.slowFrames = 0;
    }
    this.display.frame(now);
    if (!this.split) {
      r.setViewport(0, 0, w, h);
      r.render(scene, this.camera);
    } else {
      r.setScissorTest(true);
      const half = w * 0.5;
      for (let i = 0; i < 2; i++) {
        r.setScissor(i * half, 0, half, h);
        r.setViewport(i * half, 0, half, h);
        r.render(scene, i ? this.pair.cameraR : this.pair.cameraL);
      }
      r.setScissorTest(false);
    }
  }
  dispose() {
    release(this.scene);
    this.display.dispose();
    this.display.renderer.forceContextLoss();
  }
}
