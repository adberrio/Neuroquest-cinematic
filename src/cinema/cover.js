// Fine pen-like dendritic arbors frame the static Blender plate on the menu only.
// They carry no signals. The film itself uses real geometry for surrounding tissue.
export function cover(canvas) {
  let last = '';
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h || last === w + 'x' + h) return;
    last = w + 'x' + h;
    const k = Math.min(devicePixelRatio, 1.65, 2200 / Math.max(w, h));
    canvas.width = Math.floor(w * k);
    canvas.height = Math.floor(h * k);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.scale(k, k);
    ctx.lineCap = 'round';
    let seed = 81;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    function tree(x, y, angle, len, r, level, ink) {
      const turn = (random() - 0.5) * 1.5;
      const path = new Path2D();
      path.moveTo(x, y);
      const coords = [];
      for (let i = 0; i < 8; i++) {
        angle += turn / 8 + (random() - 0.5) * 0.48;
        x += len * 0.125 * Math.cos(angle);
        y += len * 0.125 * Math.sin(angle);
        path.lineTo(x, y);
        coords.push([x, y]);
      }
      ctx.lineWidth = r;
      ctx.strokeStyle = ink;
      ctx.stroke(path);
      if (level === 0) return;
      if (level < 4) {
        const [cx, cy] = coords[2 + Math.floor(random() * 4)];
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(cx, cy, r * (random() * 1.55 + 0.85), 0, Math.PI * 2);
        ctx.fill();
      }
      tree(x, y, angle + random() * 0.19, len * (0.66 + random() * 0.19), r * 0.81, level - 1, ink);
      const spread = (random() < 0.5 ? -1 : 1) * (0.35 + random() * 0.82);
      tree(x, y, angle + spread, len * (0.46 + random() * 0.32), r * 0.66, level - 1, ink);
    }
    const mobile = h > w;
    const u = Math.min(w, h) * 0.25;
    for (const [x, y, heading, tint, scale] of [
      [1.03, 0.77, 3.9, '99,165,184', 1.1],
      [0.4, 1.14, -0.98, '197,137,85', 1.15],
      [0.96, -0.21, 2.1, '141,183,199', 1],
      [0.28, -0.24, 0.84, '215,151,96', 1],
      [1.05, 0.13, 2.64, '121,161,183', 0.97],
    ]) {
      for (let i = 0; i < 6; i++) {
        const a = heading + (random() - 0.5) * 1.7;
        tree(
          w * (mobile ? (x - 0.35) * 1.4 : x),
          h * y * (mobile ? 0.51 : 1),
          a,
          u * scale * (0.65 + random() * 0.56),
          (0.65 + random() * 1.5) * Math.max(0.7, u / 242),
          6,
          'rgba(' + tint + ',' + (0.085 + 0.17 * random()) + ')',
        );
      }
    }
    // Leave the typography and controls in negative space.
    ctx.globalCompositeOperation = 'destination-in';
    const gradient = mobile
      ? ctx.createLinearGradient(0, h * 0.51, 0, h * 0.34)
      : ctx.createLinearGradient(w * 0.32, 0, w * 0.58, 0);
    gradient.addColorStop(0, 'transparent');
    gradient.addColorStop(1, '#000');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  }
  new ResizeObserver(draw).observe(canvas);
  draw();
}
