import { duration, trials, pictureName, sample, channels } from './reasoning.js';

// The same pixels are used in the web film and both stereo eyes. There is
// deliberately no hit surface, input callback or response state on the film.
export class Film {
  constructor() {
    const files = new Set(['participant', ...trials.flatMap((t) => [...t.pictures, ...t.options])]);
    this.images = {};
    this.revision = 0;
    for (const file of files) {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => {
        this.images[file] = image;
        this.revision++;
      };
      image.onerror = () => {
        this.revision++;
      };
      image.src = new URL('../../assets/analogies/' + file + '.webp', import.meta.url);
    }
  }

  paint(ctx, f, x, y, width, height) {
    ctx.save();
    const scale = Math.min(width / 800, height / 372);
    ctx.translate(x + (width - 800 * scale) / 2, y + (height - 372 * scale) / 2);
    ctx.scale(scale, scale);
    ctx.imageSmoothingQuality = 'high';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const actor = this.images.participant;
    if (actor) {
      ctx.save();
      ctx.drawImage(
        actor,
        (f.pose % 5) * 304,
        Math.floor(f.pose / 5) * 416,
        304,
        416,
        -5,
        -2,
        274,
        375,
      );
      const top = ctx.createLinearGradient(0, 0, 0, 46);
      top.addColorStop(0, '#11100f');
      top.addColorStop(1, '#11100f00');
      ctx.fillStyle = top;
      ctx.fillRect(-5, -2, 275, 48);
      const left = ctx.createLinearGradient(-4, 0, 25, 0);
      left.addColorStop(0, '#11100f');
      left.addColorStop(1, '#11100f00');
      ctx.fillStyle = left;
      ctx.fillRect(-5, -2, 32, 380);
      const fade = ctx.createLinearGradient(0, 295, 0, 374);
      fade.addColorStop(0, '#11100f00');
      fade.addColorStop(1, '#11100f');
      ctx.fillStyle = fade;
      ctx.fillRect(-5, 295, 275, 80);
      const edge = ctx.createLinearGradient(180, 0, 274, 0);
      edge.addColorStop(0, '#11100f00');
      edge.addColorStop(1, '#11100f');
      ctx.fillStyle = edge;
      ctx.fillRect(180, -2, 95, 380);
      ctx.restore();
    } else {
      ctx.fillStyle = '#d1b8a3';
      ctx.font = 'italic 35px Source, Georgia, serif';
      ctx.fillText(f.chosen ? 'Selected' : 'Observing', 122, 171);
    }
    const picture = (id, cx, cy, size, alpha, accent) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      const l = cx - size / 2,
        t = cy - size / 2;
      ctx.beginPath();
      ctx.roundRect(l, t, size, size, 13);
      ctx.clip();
      const img = this.images[id];
      if (img) {
        ctx.drawImage(img, l, t, size, size);
        // A restrained, warm wash unifies the original illustrations.
        ctx.globalCompositeOperation = 'color';
        ctx.fillStyle = 'rgba(161,123,89,.52)';
        ctx.fillRect(l, t, size, size);
      } else {
        ctx.fillStyle = '#2c2721';
        ctx.fillRect(l, t, size, size);
        ctx.fillStyle = '#ede3d4';
        ctx.font = '24px Inter, sans-serif';
        ctx.fillText(pictureName(id), cx, cy, size - 5);
      }
      ctx.restore();
      if (accent) {
        ctx.save();
        ctx.lineWidth = accent === 2 ? 5 : 3;
        ctx.strokeStyle = accent === 2 ? '#edc184' : '#fff4db8c';
        ctx.beginPath();
        ctx.roundRect(l - 5, t - 5, size + 10, size + 10, 17);
        ctx.stroke();
        ctx.restore();
      }
    };
    const { trial, chosen, stageIndex: s } = f;
    const centers = [301, 438, 602, 739];
    for (let i = 0; i < 3; i++) {
      const attention = (s === 1 && i < 2) || (s === 2 && i === 2);
      picture(
        trial.pictures[i],
        centers[i],
        109,
        108,
        attention || s === 0 || chosen ? 1 : 0.76,
        attention ? 1 : 0,
      );
    }
    if (chosen) picture(trial.options[trial.answer], centers[3], 109, 108, 1, 2);
    else {
      ctx.strokeStyle = '#b4a28c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(centers[3] - 31, 109);
      ctx.lineTo(centers[3] + 31, 109);
      ctx.stroke();
    }
    ctx.fillStyle = '#d7b885';
    for (const cx of [370, 510, 530, 670]) {
      for (const cy of [100, 118]) {
        ctx.beginPath();
        ctx.arc(cx, cy, 3.6, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#e6dcd038';
    ctx.fillRect(259, 199, 523, 1.8);
    for (let i = 0; i < 4; i++) {
      const target = chosen && i === trial.answer;
      const considering = s === 2 && i === trial.foil;
      picture(
        trial.options[i],
        319 + i * 135,
        280,
        96,
        target || considering ? 1 : chosen ? 0.35 : s === 1 ? 0.55 : 0.84,
        target ? 2 : considering ? 1 : 0,
      );
    }
    ctx.restore();
  }
}

export function describe(f) {
  const { trial } = f;
  return (
    'A virtual participant sees ' +
    trial.pictures.map(pictureName).join(', ') +
    '. The alternatives are ' +
    trial.options.map(pictureName).join(', ') +
    '. ' +
    f.caption
  );
}

export const traceColors = ['#ecbf75', '#f58d89'];
export function plot(ctx, f, state, x, y, width, height, compact = false) {
  const channel = channels.indexOf(state.selection) + 1;
  const stepCount = compact ? 80 : 172;
  const radius = Math.min(3.2, height * 0.064);
  const area = height - 2 * radius;
  const zero = y + radius + area * 0.83;
  const end = x + width - 5;
  const span = width - 6;
  const seconds = duration;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#e2c5a739';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, zero);
  ctx.lineTo(end, zero);
  ctx.stroke();
  ctx.strokeStyle = '#e2c5a71f';
  for (let i = 0; i <= 3; i++) {
    const dx = end - (i * span) / 3;
    ctx.beginPath();
    ctx.moveTo(dx, y + 1);
    ctx.lineTo(dx, y + height);
    ctx.stroke();
  }
  const heightScale = area * (channel ? 0.74 : 1.06);
  for (let layer = 0; layer < 2; layer++) {
    if (!(layer ? state.bold : state.signals)) continue;
    ctx.beginPath();
    let lastY;
    for (let i = 0; i <= stepCount; i++) {
      const u = i / stepCount;
      const value = sample(f.modelTime - (1 - u) * seconds, channel, layer);
      lastY = zero - heightScale * value;
      if (i) ctx.lineTo(end - (1 - u) * span, lastY);
      else ctx.moveTo(x + 1, lastY);
    }
    ctx.strokeStyle = traceColors[layer];
    ctx.lineWidth = layer ? 2.25 : 1.55;
    ctx.stroke();
    ctx.fillStyle = traceColors[layer];
    ctx.beginPath();
    ctx.arc(end, lastY, layer ? radius : radius * 0.79, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}
