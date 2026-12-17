import * as T from '../../vendor/three.module.js';
import { trials, pictureName } from '../core/reasoning.js';
import { anchor, fade, lettering, panel, release } from './graphics.js';
import { ease, participant, physiology, windowed } from './story.js';
import { Specimen } from './anatomy.js';

async function loadPictures() {
  const ids = new Set([
    'participant',
    'foot',
    ...trials[0].pictures,
    ...trials.slice(1, 3).flatMap((t) => [...t.pictures, ...t.options]),
  ]);
  const images = {};
  await Promise.all(
    [...ids].map(async (id) => {
      const img = new Image();
      img.src = new URL('../../assets/analogies/' + id + '.webp', import.meta.url);
      await img.decode();
      images[id] = img;
    }),
  );
  return images;
}

function soften(c, w, h) {
  // Let the pictorial stimuli blend into the unlit space around each object.
  c.globalCompositeOperation = 'destination-in';
  for (const [x, y] of [
    [w, 0],
    [0, h],
  ]) {
    const g = c.createLinearGradient(0, 0, x, y);
    for (const [stop, a] of [
      [0, 0],
      [0.05, 0.7],
      [0.14, 1],
      [0.86, 1],
      [0.95, 0.7],
      [1, 0],
    ])
      g.addColorStop(stop, 'rgba(0,0,0,' + a + ')');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
}

function opening(parent, images) {
  const stage = anchor(0, 2.88, parent, 0.035);
  const props = ['helmet', 'head', 'shoe', 'foot'].map((id, i) => {
    const art = panel(stage, 0.716, 0.716, 380);
    art.paint((c, w, h) => {
      c.drawImage(images[id], 0, 0, w, h);
      soften(c, w, h);
    });
    art.position.set([-1.29, -0.504, 0.504, 1.29][i], 0, i === 0 || i === 3 ? 0.225 : 0.045);
    art.rotation.y = -art.position.x * 0.295;
    art.name = pictureName(id);
    return art;
  });
  const question = lettering(stage, '?', 0.49, 0.68, { size: 0.94, italic: true });
  question.position.copy(props[3].position);
  question.rotation.y = props[3].rotation.y;
  const label = lettering(stage, 'Analogical reasoning', 2.6, 0.335, { size: 0.82, italic: true });
  label.position.y = -0.68;
  const marks = [-0.892, 0, 0.892].map((x, i) => {
    const mark = lettering(stage, i === 1 ? '∷' : ':', 0.16, 0.25, { size: 0.9, ink: '#dfb482' });
    mark.position.set(x, 0.02, Math.abs(x) * 0.133);
    return mark;
  });
  const links = [-0.89, 0.89].map((x) => {
    const group = new T.Group();
    stage.add(group);
    group.position.set(x, -0.49, 0.105);
    const word = lettering(group, 'protects', 0.7, 0.2, { size: 0.78, italic: true });
    word.position.y = -0.09;
    const line = panel(group, 1, 0.09, 384);
    line.paint((c, w, h) => {
      c.lineWidth = 2.7;
      c.strokeStyle = '#dbb782';
      c.beginPath();
      c.moveTo(7, 1);
      c.bezierCurveTo(10, h * 0.8, w * 0.37, h * 0.56, w * 0.5, h * 0.85);
      c.bezierCurveTo(w * 0.63, h * 0.56, w - 10, h * 0.8, w - 7, 1);
      c.stroke();
    });
    line.position.y = 0.078;
    return [word, line];
  });
  return {
    stage,
    update(t, fit, reduced) {
      stage.visible = t < 15;
      if (!stage.visible) return;
      stage.scale.setScalar(fit * (reduced ? 1 : 0.952 + 0.048 * ease(0, 13, t)));
      stage.position.y = fit * (0.02 + 0.125 * ease(4.8, 7, t));
      const arrive = [0, 0.86, 1.95, 4.64];
      props.forEach((p, i) => {
        const level = ease(arrive[i], arrive[i] + 0.72, t);
        const accent = i < 2 ? windowed(t, 6, 7.5, 9.4, 10.6) : windowed(t, 9.4, 10.6, 11.5, 12.8);
        fade(
          p,
          level *
            (1 -
              0.24 *
                (i >= 2 ? windowed(t, 6, 7.5, 9.4, 10.6) : windowed(t, 9.4, 10.6, 11.5, 12.8))),
        );
        p.scale.setScalar(reduced ? 1 : 1 + 0.055 * accent);
      });
      fade(question, windowed(t, 2.69, 3.45, 4.24, 4.8));
      fade(label, ease(12.36, 13.3, t));
      marks.forEach((m, i) => fade(m, ease(arrive[i] + 0.45, arrive[i] + 1.04, t)));
      links.forEach((pair, i) =>
        pair.forEach((p) => fade(p, windowed(t, 6.8 + i * 2.6, 8 + i * 2.6, 11.89, 12.68))),
      );
    },
  };
}

function observer(parent, images) {
  const stage = anchor(-55, 3.72, parent);
  stage.name = 'Experiment';
  const actor = panel(stage, 1.17, 1.6, 360, { live: true });
  actor.position.set(-0.86, -0.03, 0.22);
  actor.rotation.y = 0.125;
  const task = panel(stage, 2.02, 1.42, 896, { live: true });
  task.position.set(0.505, 0.03, -0.02);
  task.rotation.y = -0.098;
  const role = lettering(stage, 'The experiment', 2.04, 0.24, { italic: true, size: 0.86 });
  role.position.y = 1.01;
  let pose, key;
  function paintTask(c, w, h, f) {
    const { stageIndex: s, chosen, trial } = f;
    const frame = (file, x, y, size, bright, emphasis) => {
      const l = x - size * 0.5,
        top = y - size * 0.5;
      c.save();
      c.globalAlpha = bright;
      c.beginPath();
      c.roundRect(l, top, size, size, size * 0.075);
      c.clip();
      c.drawImage(images[file], l, top, size, size);
      c.restore();
      if (emphasis) {
        c.lineWidth = emphasis === 2 ? 6 : 3;
        c.strokeStyle = emphasis === 2 ? '#e8bf79' : '#ded2bd';
        c.beginPath();
        c.roundRect(l - 5, top - 5, size + 10, size + 10, size * 0.1);
        c.stroke();
      }
    };
    const pos = [99, 314, 582, 797];
    for (const [i, id] of trial.pictures.entries()) {
      const focused = (s === 1 && i < 2) || (s === 2 && i === 2);
      frame(id, pos[i], h * 0.255, 170, focused || chosen || s === 0 ? 1 : 0.66, focused ? 1 : 0);
    }
    if (chosen) frame(trial.options[trial.answer], pos[3], h * 0.255, 170, 1, 2);
    else {
      c.textAlign = 'center';
      c.fillStyle = '#e6c08e';
      c.font = 'italic 105px Source,serif';
      c.fillText('?', pos[3], h * 0.305);
    }
    c.fillStyle = '#dfbd87';
    for (const x of [207, 435, 461, 690])
      for (const y of [-15, 15]) {
        c.beginPath();
        c.arc(x, h * 0.255 + y, 5, 0, Math.PI * 2);
        c.fill();
      }
    c.fillStyle = '#c3ae8d60';
    c.fillRect(28, h * 0.51, w - 56, 2);
    trial.options.forEach((id, i) => {
      const selected = chosen && i === trial.answer;
      const considered = s === 2 && i === trial.foil;
      frame(
        id,
        114 + 222 * i,
        h * 0.747,
        150,
        selected || considered ? 1 : chosen || s === 1 ? 0.45 : 0.84,
        selected ? 2 : considered ? 1 : 0,
      );
    });
  }
  return {
    stage,
    actor,
    task,
    update(t, alpha, reduced) {
      stage.visible = alpha > 0.002;
      const f = participant(t);
      const nextPose = reduced ? (f.stageIndex === 3 ? 24 : 0) : f.pose;
      if (pose !== nextPose) {
        pose = nextPose;
        actor.paint((c, w, h) => {
          c.drawImage(
            images.participant,
            (pose % 5) * 304,
            Math.floor(pose / 5) * 416,
            304,
            416,
            0,
            0,
            w,
            h,
          );
          soften(c, w, h);
        });
      }
      const next = f.trialIndex + '-' + f.stageIndex;
      if (key !== next) {
        task.paint((c, w, h) => paintTask(c, w, h, f));
        key = next;
      }
      fade(task, alpha);
      fade(role, alpha);
      fade(actor, alpha);
      this.frame = f;
    },
  };
}

function traces(parent) {
  const stage = anchor(55, 3.72, parent);
  stage.name = 'Physiology';
  const plots = [false, true].map((bold, i) => {
    const ink = bold ? '#f2a299' : '#eac087';
    const title = lettering(
      stage,
      bold ? 'Simulated BOLD response' : 'Simulated neural activity',
      2.73,
      0.229,
      { size: 0.83, ink },
    );
    title.position.y = 0.829 - i;
    const trace = panel(stage, 2.91, 0.649, 960, { live: true });
    trace.position.y = 0.387 - i;
    return { title, trace, ink, bold };
  });
  let last = -1;
  return {
    stage,
    plots,
    update(t, alpha, low) {
      stage.visible = alpha > 0.002;
      const tick = Math.floor(t * (stage.visible ? (low ? 16 : 30) : 4));
      for (const { bold, trace, title, ink } of plots) {
        fade(title, alpha);
        fade(trace, alpha);
        if (last === tick) continue;
        trace.paint((c, w, h) => {
          const base = h * 0.802;
          c.strokeStyle = '#edd8bf59';
          c.lineWidth = 1.8;
          c.beginPath();
          c.moveTo(6, base);
          c.lineTo(w - 6, base);
          for (let i = 0; i <= 4; i++) {
            const x = 6 + ((w - 12) * i) / 4;
            c.moveTo(x, base - 6);
            c.lineTo(x, base + 6);
          }
          c.stroke();
          c.beginPath();
          let y;
          for (let i = 0; i <= 280; i++) {
            const u = i / 280;
            y = base - h * 0.695 * physiology(t - (1 - u) * 20, bold);
            if (i) c.lineTo(9 + (w - 18) * u, y);
            else c.moveTo(9, y);
          }
          c.strokeStyle = c.fillStyle = ink;
          c.lineWidth = bold ? 6 : 4.7;
          c.lineJoin = 'round';
          c.stroke();
          c.beginPath();
          c.arc(w - 9, y, 8.5, 0, 2 * Math.PI);
          c.fill();
        });
      }
      last = tick;
      this.sampleTime = t;
    },
  };
}

export class Gallery {
  constructor(scene, lite, grain) {
    this.root = new T.Group();
    scene.add(this.root);
    this.brain = new Specimen(this.root, lite, grain);
    this.cues = [-1, 1].map((sign) => {
      const group = anchor(sign * 24.5, 2.85, this.root, -0.71);
      const item = lettering(group, sign < 0 ? '‹  Experiment' : 'Signals  ›', 0.83, 0.18, {
        size: 0.68,
        weight: 440,
        font: 'Inter',
        ink: '#eac894',
      });
      return item;
    });
  }
  async load() {
    const [images] = await Promise.all([loadPictures(), this.brain.load()]);
    if (this.disposed) return;
    this.intro = opening(this.root, images);
    this.left = observer(this.root, images);
    this.right = traces(this.root);
  }
  update(t, fit, reduced, low, direction) {
    this.root.visible = t < 60 || t >= 105;
    if (!this.root.visible) return;
    this.intro.update(t, fit, reduced);
    const sides = windowed(t, 15, 16.4, 39, 43);
    this.left.stage.scale.setScalar(fit);
    this.right.stage.scale.setScalar(fit);
    // Gently fall off outside the visitor's field of interest. The three
    // objects keep their fixed transforms and run even between glances.
    const light = (x) =>
      1 - ease(26, 53, (Math.acos(Math.min(1, Math.max(-1, x))) * 180) / Math.PI);
    const amount = (stage) => light(direction.dot(stage.position) / stage.position.length());
    if (t >= 15 && t < 43) {
      this.left.update(t, sides * amount(this.left.stage), reduced);
      this.right.update(t, sides * amount(this.right.stage), low);
    } else {
      this.left.stage.visible = this.right.stage.visible = false;
    }
    this.brain.update(t, fit, reduced);
    this.cues.forEach((m, i) => {
      const extra = i === 0 ? windowed(t, 16, 17.7, 21, 23) : windowed(t, 26, 28, 34, 36);
      m.parent.rotation.y = -(i === 0 ? -1 : 1) * 0.4276 * fit;
      m.parent.position.set(
        -2.85 * Math.sin(m.parent.rotation.y),
        -0.71 * fit,
        -2.85 * Math.cos(m.parent.rotation.y),
      );
      m.scale.setScalar(fit);
      fade(
        m,
        (0.68 + 0.32 * extra) *
          windowed(t, 16, 17, 37, 39) *
          (1 - ease(9, 32, (Math.acos(Math.min(1, -direction.z)) * 180) / Math.PI)),
      );
    });
  }
  dispose() {
    this.disposed = true;
    this.brain.dispose();
    release(this.root);
  }
}
