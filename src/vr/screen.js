import * as T from '../../vendor/three.module.js';
import { studyRegions } from '../core/regions.js';
import { Film, describe, plot, traceColors } from '../core/film.js';
import { pictureName, trials, channels } from '../core/reasoning.js';

// A single shared texture at the stereo convergence plane. The two eyes
// see the same illustrated choices. The screen is never a response target.
export class Screening {
  constructor(rig, book) {
    this.rig = rig;
    this.book = book;
    this.film = new Film();
    const canvas = document.createElement('canvas');
    const tex = new T.CanvasTexture(canvas);
    tex.minFilter = T.LinearFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = T.SRGBColorSpace;
    this.screen = new T.Mesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    );
    this.screen.renderOrder = 29;
    this.ctx = canvas.getContext('2d');
    this.screen.visible = false;
    rig.display.scene.add(this.screen);
  }
  layout(active) {
    const { height: h, width: w, distance } = this.rig;
    const screen = this.screen;
    screen.visible = active;
    if (!active) return;
    this.portrait = w / h < 0.72;
    const width = Math.min(w * 0.91, h * 1.05);
    const height = Math.min(
      h * (this.portrait ? 0.23 : 0.199),
      width * (this.portrait ? 0.55 : 0.267),
    );
    screen.scale.set(width, height, 1);
    screen.position.set(0, h * 0.296, -distance);
    screen.material.map.dispose();
    this.ctx.canvas.width = 1000;
    this.ctx.canvas.height = Math.round((height * 1000) / width);
    this.key = '';
  }
  // Never trigger a brain pick through the film, even while zoomed.
  covers(ray) {
    return this.screen.visible && ray.intersectObject(this.screen, false).length > 0;
  }
  update(f, s) {
    const stamp = [
      Math.round(f.modelTime * 15),
      f.pose,
      f.stageIndex,
      this.film.revision,
      s.signals,
      s.bold,
      s.selection,
    ].join('/');
    if (stamp === this.key) return false;
    this.key = stamp;
    const ctx = this.ctx;
    const h = ctx.canvas.height;
    ctx.clearRect(0, 0, 1000, h);
    ctx.fillStyle = '#11100ff5';
    ctx.beginPath();
    ctx.roundRect(0, 0, 1000, h, 24);
    ctx.fill();
    const mid = this.portrait ? h * 0.32 : h * 0.5;
    const left = this.portrait ? 0 : 491;
    const textW = 1000 - left;
    const x = left + textW * 0.5;
    const height = this.portrait ? h * 0.38 : h;
    const y = h - height;
    this.film.paint(ctx, f, 0, 0, this.portrait ? 1000 : 485, mid * 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const font = (size, serif = false) => {
      ctx.font = '500 ' + size + (serif ? 'px Source, Georgia, serif' : 'px Inter, sans-serif');
    };
    const words = (text, v, color) => {
      ctx.fillStyle = color;
      ctx.fillText(text, x, y + v * height, textW * 0.955);
    };
    const { trial, trialIndex, stageIndex, stage, answer } = f;
    const [a, b, c] = trial.pictures.map(pictureName);
    const relation =
      trialIndex === 1 ? 'Chalk marks the board' : 'A ' + a + ' ' + trial.verb + ' a ' + b;
    const line = [
      [a, b, c].join(' · '),
      relation,
      'Comparing ' + pictureName(trial.options[trial.foil]) + ' and ' + answer,
      'She chooses ' + (answer === 'paper' ? '' : 'the ') + answer,
      'BOLD can outlast the choice',
    ][stageIndex];
    font(this.portrait ? 41 : 34, true);
    words(trialIndex + 1 + ' / ' + trials.length + '    ' + stage.title, 0.115, '#f2dec0');
    font(this.portrait ? 33 : 28);
    words(line[0].toUpperCase() + line.slice(1), 0.306, '#e6dacc');
    const chartWidth = textW * 0.84;
    plot(ctx, f, s, x - chartWidth / 2, y + height * 0.418, chartWidth, height * 0.32, true);
    const simulation =
      s.signals && s.bold
        ? 'Neural   /   BOLD'
        : s.signals
          ? 'Neural'
          : s.bold
            ? 'BOLD'
            : 'Layers off';
    const channel = channels.includes(s.selection)
      ? this.book.regions[s.selection].short
      : 'Network mean';
    font(this.portrait ? 30 : 26);
    const source = studyRegions.includes(s.selection) ? 'Simulated mean' : 'Simulation';
    if (s.signals && s.bold) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#cfc2af';
      ctx.fillText(source, x - 32, y + height * 0.871, textW * 0.42);
      ctx.textAlign = 'left';
      ctx.fillStyle = traceColors[0];
      ctx.fillText('Neural', x - 7, y + height * 0.871);
      ctx.fillStyle = traceColors[1];
      ctx.fillText('BOLD', x + ctx.measureText('Neural').width + 15, y + height * 0.871);
    } else
      words(
        source + '   ·   ' + simulation,
        0.872,
        s.signals ? traceColors[0] : s.bold ? traceColors[1] : '#cfc2af',
      );
    this.screen.material.map.needsUpdate = true;
    const label = document.getElementById('description');
    if (
      this.lastCaption !== f.caption ||
      this.channel !== channel ||
      this.simulation !== simulation
    ) {
      label.textContent =
        describe(f) + ' ' + stage.process + ' Simulation. ' + channel + '. ' + simulation + '.';
      this.lastCaption = f.caption;
      this.channel = channel;
      this.simulation = simulation;
    }
    return true;
  }
}
