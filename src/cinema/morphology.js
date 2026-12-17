// Off-main-thread specimen construction. All dimensions are enlarged,
// stylized teaching scales. No atlas, tractogram or statistical input.
import { Vector3, Matrix4, Quaternion, CatmullRomCurve3 } from '../../vendor/three.module.js';
const vec = (...xyz) => new Vector3(...xyz),
  tau = 2 * Math.PI;
const up = vec(0, 1, 0);
export const kinds = {
  soma: 0,
  branch: 1,
  axon: 2,
  bouton: 3,
  synapse: 4,
  spine: 5,
  vessel: 6,
  core: 7,
  sheath: 8,
};
const { soma, branch, axon, bouton, synapse, vessel, core, sheath } = kinds;

function generator(seed) {
  return (lo = 0, hi = 1) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return lo + ((hi - lo) * seed) / 4294967296;
  };
}
function around(axis) {
  return vec()
    .crossVectors(axis, Math.abs(axis.y) < 0.94 ? up : vec(0, 0, 1))
    .normalize();
}
function outside(p) {
  // Maintain an empty viewing sphere, including overhead and behind.
  return p.lengthSq() < 2.19 ? p.setLength(1.48) : p;
}

class Tissue {
  constructor(random) {
    this.rand = random;
    this.points = [];
    this.normals = [];
    this.traits = [];
    this.indices = [];
    this.spines = [];
    this.spineTraits = [];
  }
  // Parallel transport keeps the ring orientation continuous through bends.
  // Taper the normal along the changing radius for a rounded, organic surface.
  tube(points, radii, sides, kind, variant, phase, lags, features, somaBase = null) {
    let right;
    const last = points.length - 1;
    for (let j = 0; j <= last; j++) {
      const prev = Math.max(j - 1, 0),
        next = Math.min(j + 1, last);
      const p = points[j],
        tangent = points[next].clone().sub(points[prev]);
      const slope = (radii[prev] - radii[next]) / Math.max(0.0001, tangent.length());
      tangent.normalize();
      if (!right) right = around(tangent);
      else right.addScaledVector(tangent, -right.dot(tangent)).normalize();
      const side = vec().crossVectors(tangent, right);
      const base = this.points.length / 3;
      const radius = radii[j];
      for (let k = 0; k < sides; k++) {
        const a = (tau * k) / sides;
        const normal = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
        const r =
          radius * (1 + (kind === soma ? 0.049 : 0.013) * Math.sin(3 * a + phase + j * 0.26));
        this.points.push(p.x + r * normal.x, p.y + r * normal.y, p.z + r * normal.z);
        normal.addScaledVector(tangent, slope).normalize();
        // Blend the root of a basal dendrite into the enclosing soma. The
        // small shared annulus has a continuously varying surface normal.
        if (somaBase && j < 6) {
          const [center, scale] = somaBase;
          const outward = vec(...this.points.slice(-3)).sub(center);
          const u = Math.max(0, Math.min(1, (outward.length() / scale - 0.245) / 0.178));
          normal.lerp(outward.normalize(), 1 - u * u * (3 - 2 * u)).normalize();
        }
        this.normals.push(
          Math.round(normal.x * 127),
          Math.round(normal.y * 127),
          Math.round(normal.z * 127),
        );
        // The angular coordinate of each lamella is transported with
        // the sheath so surface markings cannot slide while looking around.
        const local =
          kind === sheath ? variant + 0.066 * Math.sin(3 * a + phase + (0.7 * j) / last) : variant;
        this.traits.push(
          kind + local,
          lags ? lags[j] : j / last,
          phase,
          features ? features[j] : 0,
        );
        if (j) {
          const a = base + k,
            b = base + ((k + 1) % sides);
          this.indices.push(a - sides, b - sides, a, a, b - sides, b);
        }
      }
    }
  }
  spine(a, b, radius, phase, tint, scale) {
    const tangent = b.clone().sub(a).normalize();
    const direction = around(tangent).applyAxisAngle(tangent, this.rand(0, tau));
    const p = a
      .clone()
      .lerp(b, this.rand(0.15, 0.85))
      .addScaledVector(direction, radius * 0.69);
    direction.addScaledVector(tangent, this.rand(-0.35, 0.45)).normalize();
    const rot = new Quaternion().setFromUnitVectors(up, direction);
    const size = this.rand(0.007, 0.012) * scale;
    const m = new Matrix4().compose(p, rot, vec(size, this.rand(3.4, 6.3) * size, size));
    this.spines.push(...m.elements);
    this.spineTraits.push(tint, phase);
  }
  pack(extra = false) {
    const Index = this.points.length / 3 < 65536 ? Uint16Array : Uint32Array;
    return {
      extra,
      position: new Float32Array(this.points),
      normal: new Int8Array(this.normals),
      traits: new Float32Array(this.traits),
      index: new Index(this.indices),
      spines: new Float32Array(this.spines),
      spineTraits: new Float32Array(this.spineTraits),
    };
  }
}

function pyramid(data, center, scale, major, detail, phase) {
  const r = data.rand,
    tint = r(0.11, 0.89);
  const axis = vec(r(-0.32, 0.32), 1, r(-0.23, 0.23)).normalize();
  const u = around(axis),
    v = vec().crossVectors(axis, u);
  const ray = (angle, y) =>
    u
      .clone()
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(v, Math.sin(angle))
      .addScaledVector(axis, y)
      .normalize();
  const local = (h, x = 0, z = 0) =>
    outside(
      center
        .clone()
        .addScaledVector(axis, h * scale)
        .addScaledVector(u, x * scale)
        .addScaledVector(v, z * scale),
    );
  const sides = major ? (detail ? 11 : 9) : 6;
  const root = [
    [-0.42, 0.024],
    [-0.325, 0.052],
    [-0.253, 0.136],
    [-0.183, 0.233],
    [-0.11, 0.282],
    [-0.032, 0.269],
    [0.048, 0.232],
    [0.15, 0.177],
    [0.251, 0.13],
    [0.392, 0.094],
    [0.53, 0.073],
    [0.7, 0.063],
    [0.88, 0.053],
  ];
  const body = root.map(([h]) => local(h, 0.035 * Math.sin(h * 6), 0.024 * Math.cos(h * 4)));
  data.tube(
    body,
    root.map(([, w]) => w * scale),
    major ? 22 : 12,
    soma,
    tint,
    phase,
  );
  const targets = [];
  function twig(origin, initial, len, radius, depth, isApical = false, secondary = false) {
    const n = depth === 0 ? 4 : major ? 8 : 5;
    const direction = initial.clone(),
      path = [origin.clone().addScaledVector(initial, -0.72 * radius)],
      radii = [radius];
    const basal = depth === 2 && origin.distanceTo(center) < scale * 0.29;
    const bend = ray(r(0, tau), r(-0.65, 0.65));
    for (let j = 1; j <= n; j++) {
      direction.addScaledVector(bend, 0.055).add(randomDir(r).multiplyScalar(0.18));
      if (isApical) direction.addScaledVector(axis, 0.095);
      direction.normalize();
      const p = outside(
        path[j - 1].clone().addScaledVector(direction, ((len * scale) / n) * r(0.88, 1.14)),
      );
      path.push(p);
      const flare = basal ? 1.38 * Math.exp(-j * j * 0.19) : 0;
      radii.push(radius * (1 + flare - ((depth ? 0.48 : 0.878) * j) / n) * r(0.884, 1.112));
      if (major && depth < 3 && j > 1 && radius < 0.085 && r() < 0.5) {
        data.spine(path[j - 1], p, radii[j], phase, tint, scale);
        if (detail && r() < 0.48) data.spine(path[j - 1], p, radii[j], phase, tint, scale);
      }
    }
    if (basal) radii[0] *= 1.17;
    // Smooth the larger forks and let the taper cross the parent ring.
    // Fine, short distal twigs retain a more irregular outline.
    if (major && depth > 0) {
      const curve = new CatmullRomCurve3(path).getPoints(n * 2);
      const w = curve.map((_, i) => 0.5 * (radii[Math.floor(i / 2)] + radii[Math.ceil(i / 2)]));
      data.tube(
        curve,
        w,
        depth > 1 ? sides : 6,
        branch,
        tint,
        phase,
        null,
        null,
        basal ? [local(-0.09), scale] : null,
      );
    } else data.tube(path, radii, depth > 1 ? sides : major ? 5 : 4, branch, tint, phase);
    if (!secondary && depth === 1) targets.push({ p: path[n - 1], radius: radii[n - 1] });
    if (!depth) return;
    const radial = around(direction).applyAxisAngle(direction, r(0, tau));
    const extend = direction.clone().addScaledVector(radial, r(0.11, 0.42)).normalize();
    const fork = direction
      .clone()
      .addScaledVector(radial, -r(0.68, 1.55))
      .addScaledVector(axis, r(-0.45, 0.52))
      .normalize();
    const length = len * r(0.66, 0.95);
    twig(path[n], extend, length, radii[n] * 1.07, depth - 1, isApical, secondary);
    twig(path[n], fork, length * r(0.65, 1.22), radii[n] * 0.8, depth - 1, false, true);
  }
  // A single dominant apical shaft with oblique side branches and a distal tuft.
  twig(body.at(-1), axis, r(1.06, 1.56), scale * 0.055, major ? 3 : 2, true);
  for (let j = 0; j < (major ? 4 : 2); j++) {
    const angle = j * 2.4 + phase;
    twig(
      body[8 + j],
      ray(angle, r(0.21, 0.83)),
      r(0.54, 0.9),
      r(0.019, 0.039) * scale,
      major ? 2 : 1,
    );
  }
  // Basal dendrites leave the broad end of the soma in an irregular whorl.
  const n = major ? 7 : 5;
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n + phase + r(-0.21, 0.21);
    const direction = ray(a, r(-0.81, 0.31));
    const start = local(r(-0.145, -0.085)).addScaledVector(direction, 0.12 * scale);
    twig(start, direction, r(0.55, 0.99), r(0.037, 0.062) * scale, major ? 2 : 1);
  }
  return { center, start: body[0], axis, tint, targets, phase, scale };
}

function randomDir(r) {
  const a = r(0, tau),
    y = r(-1, 1),
    m = Math.sqrt(1 - y * y);
  return vec(m * Math.sin(a), y, m * Math.cos(a));
}

function contact(data, cell, destination, extra) {
  const r = data.rand,
    p = cell.start,
    s = cell.scale;
  const { p: q, radius } = destination;
  // Keep a thin cleft between the rounded presynaptic bouton and the
  // receiving spine. Both responses reference the same arrival time.
  const lateral = p.clone().sub(q).normalize().addScaledVector(randomDir(r), 0.55).normalize();
  const end = outside(q.clone().addScaledVector(lateral, radius + 0.09 * s));
  const controls = [p, p.clone().addScaledVector(cell.axis, -0.48 * s)];
  const span = p.distanceTo(q);
  for (const t of [0.24, 0.43, 0.68]) {
    const b = p
      .clone()
      .lerp(end, t)
      .addScaledVector(randomDir(r), Math.min(0.49, span * 0.147));
    if (t < 0.5) b.addScaledVector(cell.axis, -0.62 * s);
    controls.push(b);
  }
  controls.push(end.clone().addScaledVector(lateral, 0.25 * s), end);
  const path = new CatmullRomCurve3(controls).getPoints(extra ? 22 : 42).map(outside);
  const lags = [0];
  for (let i = 1; i < path.length; i++)
    lags.push(lags[i - 1] + path[i].distanceTo(path[i - 1]) * 0.29);
  const lag = lags.at(-1);
  const widths = path.map(
    (_, j) => s * (0.012 + 0.013 * Math.exp(-0.62 * j) + 0.004 * Math.sin(0.98 * j) ** 8),
  );
  data.tube(path, widths, extra ? 5 : 8, axon, cell.tint, cell.phase, lags);
  const pad = (kind, positions, radii, delay) => {
    const pts = positions.map((t) => q.clone().addScaledVector(lateral, radius + t * s));
    data.tube(
      pts,
      radii.map((x) => x * s),
      10,
      kind,
      cell.tint,
      cell.phase,
      pts.map(() => delay),
    );
  };
  pad(
    bouton,
    [0.048, 0.055, 0.075, 0.104, 0.14, 0.17],
    [0.002, 0.039, 0.052, 0.048, 0.024, 0.009],
    lag,
  );
  pad(synapse, [-radius / s, 0.01, 0.027, 0.04], [0.017, 0.026, 0.039, 0.004], lag + 0.095);
}

// Closed, sinuous microvessel loops in three planes with smaller branches.
// A muted, delayed change in caliber and color uses a separate envelope.
function capillaries(data, axis, diameter) {
  const r = data.rand,
    n = around(axis),
    v = vec().crossVectors(axis, n);
  for (let i = 0; i < 3; i++) {
    const ring = [];
    for (let j = 0; j < 13; j++) {
      const a = (tau * j) / 13;
      const d = r(2.86, 6.02);
      ring.push(
        n
          .clone()
          .multiplyScalar(d * Math.cos(a))
          .addScaledVector(v, d * Math.sin(a))
          .addScaledVector(axis, r(-1, 1) + 2.31 * (i - 1)),
      );
    }
    const points = new CatmullRomCurve3(ring, true).getPoints(132).map(outside);
    data.tube(
      points,
      points.map((_, j) => diameter * (1 + 0.05 * Math.sin(0.62 * j))),
      9,
      vessel,
      r(0.1, 0.89),
      r(0, 4),
    );
    const prev = points[27],
      next = points[95];
    const bridge = [
      prev,
      prev.clone().addScaledVector(axis, 1.1),
      prev.clone().addScaledVector(v, 1.9),
      next.clone().addScaledVector(axis, -1.2),
      next,
    ];
    const path = new CatmullRomCurve3(bridge).getPoints(39).map(outside);
    data.tube(
      path,
      path.map(() => diameter * 0.59),
      7,
      vessel,
      r(0.1, 0.89),
      r(0, 4),
    );
  }
}

export function grayMatter(lean = false) {
  const random = generator(47932),
    blocks = [],
    cells = [];
  const add = (center, scale, major, extra = false) => {
    const g = new Tissue(random);
    const c = pyramid(g, center, scale, major, !lean, random(0, 4.3));
    cells.push(c);
    blocks.push(g.pack(extra));
  };
  // Stagger the layers of neuropil above, around and below the equator.
  for (const [x, y, z, s] of [
    [-0.44, 0.032, -2.64, 1.055],
    [1.5, 0.65, -3.16, 0.87],
    [-1.91, 0.96, -2.98, 0.79],
    [2.68, -0.6, -0.91, 1],
    [2.61, 0.61, 1.6, 1.03],
    [0.48, -0.14, 2.63, 1.17],
    [-1.89, -0.49, 2.12, 0.85],
    [-2.84, 0.27, 0.22, 1.02],
    [-2.38, -0.7, -1.72, 0.82],
    [0.4, 2.73, -0.28, 0.95],
    [-0.37, -2.78, 0.54, 0.92],
  ])
    add(vec(x, y, z), s, true);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.39996,
      d = random(3.21, 4.55);
    add(
      vec(d * Math.sin(a), (i % 2 ? 1 : -1) * random(2.3, 3.9), d * Math.cos(a)),
      random(0.68, 1.13),
      false,
    );
  }
  if (!lean)
    for (let i = 0; i < 23; i++) {
      add(randomDir(random).multiplyScalar(random(5.48, 8.6)), random(0.62, 1.28), false, true);
    }
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i],
      g = new Tissue(random);
    const near = cells
      .filter((c) => c !== cell && c.targets.length)
      .sort(
        (a, b) => cell.start.distanceToSquared(a.center) - cell.start.distanceToSquared(b.center),
      );
    const receiver = near[Math.floor(random(0, 3))];
    const targets = receiver.targets.filter((d) => d.p.distanceTo(cell.start) > 1.2);
    const synapse = targets[Math.floor(random(0, targets.length))] || receiver.targets[0];
    contact(g, cell, synapse, i >= 11);
    if (i < 11) {
      // An incoming collateral terminates on one of the foreground branches.
      const target = cell.targets.at(-1);
      const start = target.p
        .clone()
        .addScaledVector(cell.axis, 2.33)
        .addScaledVector(randomDir(random), 1.17);
      contact(g, { ...cell, start: outside(start), phase: cell.phase + 1.57 }, target, false);
    }
    blocks.push(g.pack(i >= 27));
  }
  const vessels = new Tissue(random);
  capillaries(vessels, vec(0.75, 0.21, 0.4).normalize(), 0.051);
  capillaries(vessels, vec(-0.2, 0.8, 0.5).normalize(), 0.029);
  blocks.push(vessels.pack());
  return blocks;
}

// An uninterrupted axonal core passes through several tapered internodes.
// The longitudinal and nodal dimensions are deliberately expanded for
// visibility. These are generic fibers with no assigned tract or endpoints.
function fiber(g, origin, axis, side, normal, caliber, step, phase, turn, detail) {
  const r = g.rand,
    tint = r(0.08, 0.89),
    sides = detail ? 11 : 6;
  const length = detail ? 10.15 : 9.46;
  const count = Math.ceil(length / step);
  const offset = r(0.08, 0.94);
  function along(k) {
    // Vary node spacing smoothly without changing the shared nodal clock.
    const d = (k - offset) * step + 0.134 * Math.sin(k * 1.22 + turn);
    const a =
      0.25 * Math.sin(d * 0.52 + turn) +
      0.036 * Math.cos(d * 1.23 + phase) +
      0.07 * Math.sin(0.79 * d + phase);
    const b = 0.35 * Math.sin(d * 0.35 + turn) + 0.038 * Math.sin(1.02 * d + phase);
    const p = origin
      .clone()
      .addScaledVector(axis, d)
      .addScaledVector(side, a)
      .addScaledVector(normal, b);
    // No geometry may pass through the eyes, even in the polar views.
    return p.length() < 1.64 ? p.setLength(1.64) : p;
  }
  // A node-to-node travel time is a narrative choice. Node, paranode and
  // internode have separate tags, with a constant arrival time at each gap.
  const stride = 0.39 + (phase % 1) * 0.127;
  const inner = [],
    radii = [],
    lag = [],
    strength = [];
  const jacket = caliber * r(1.49, 1.79);
  for (let i = -count; i <= count; i++) {
    for (const x of detail ? [-0.105, -0.03, 0, 0.03, 0.105, 0.45] : [-0.1, 0, 0.1, 0.5]) {
      inner.push(along(i + x));
      radii.push(caliber * (Math.abs(x) < 0.05 ? 0.89 : 1));
      lag.push(i * stride);
      strength.push(Math.abs(x) <= 0.03 ? 1 : 0);
    }
    if (i === count) break;
    const samples = detail
      ? [
          [0.023, 0.93],
          [0.026, 1.12],
          [0.035, 1.34],
          [0.055, 1.49],
          [0.085, 1.56],
          [0.155, 1.6],
          [0.245, 1.62],
          [0.365, 1.6],
          [0.5, 1.64],
          [0.65, 1.6],
          [0.78, 1.62],
          [0.87, 1.58],
          [0.934, 1.53],
          [0.96, 1.39],
          [0.973, 1.16],
          [0.977, 0.94],
        ]
      : [
          [0.02, 0.93],
          [0.035, 1.37],
          [0.084, 1.57],
          [0.25, 1.62],
          [0.5, 1.6],
          [0.75, 1.62],
          [0.916, 1.57],
          [0.965, 1.37],
          [0.98, 0.93],
        ];
    const path = [],
      widths = [],
      positions = [],
      factors = [];
    for (const [u, w] of samples) {
      path.push(along(i + u));
      widths.push(w <= 1 ? caliber * w : ((jacket * w) / 1.6) * r(0.986, 1.016));
      positions.push((i + (u > 0.5 ? 1 : 0)) * stride);
      factors.push(u);
    }
    g.tube(path, widths, sides, sheath, tint, phase, positions, factors);
  }
  g.tube(inner, radii, detail ? 7 : 5, core, tint, phase, lag, strength);
}

export function whiteMatter(lean = false) {
  const r = generator(60775),
    blocks = [];
  // Organized fascicles with different pitch and inclination. The visitor
  // sits within the bundle field, not at the mouth of a radial tunnel.
  const families = [
    [[1, 0.36, 0.27], [0, 0, -1], 1.41],
    [[0.86, -0.31, -0.54], [-0.08, 0, 1], 2.62],
    [[0.3, 0.68, 0.84], [1, 0.34, 0], 0.21],
    [[-0.4, 0.35, 0.94], [-1, -0.18, 0], 4.35],
    [[0.83, -0.11, 0.5], [0, 1, 0], 0.49],
    [[0.66, 0.24, -0.83], [0, -1, 0], 3.85],
  ];
  for (const [i, [heading, place, roll]] of families.entries()) {
    const axis = vec(...heading).normalize(),
      basis = vec(...place);
    const normal = basis.addScaledVector(axis, -basis.dot(axis)).normalize();
    const side = vec().crossVectors(normal, axis);
    for (let j = 0; j < (lean ? 15 : 24); j++) {
      const g = new Tissue(r);
      const near = j < 6,
        fine = near && (i < 2 || !lean);
      const layer = near ? 0 : j < 14 ? 1 : 2;
      const across = near ? (j - 2.5) * 0.453 : r(-4.6, 4.6);
      const depth = (near ? 2.78 : layer === 1 ? 4.42 : 6.69) + r(-0.27, 0.56) + 0.06 * across;
      const origin = normal.clone().multiplyScalar(depth).addScaledVector(side, across);
      const axis2 = axis
        .clone()
        .addScaledVector(side, r(-0.045, 0.045))
        .addScaledVector(normal, r(-0.04, 0.04))
        .normalize();
      const caliber = (j === 2 ? 0.088 : r(0.039, 0.077)) * (near ? 1 : 0.7);
      fiber(
        g,
        origin,
        axis2,
        side,
        normal,
        caliber,
        r(1.87, 3.11),
        r(0, 4.2),
        roll + layer * 0.73 + j * 0.12,
        fine,
      );
      blocks.push(g.pack(layer === 2 || (lean && j > 11)));
    }
  }
  return blocks;
}
