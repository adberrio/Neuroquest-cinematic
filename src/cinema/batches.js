import { occlusion } from './occlusion.js';
// Tile tubes into angular sectors. A fiber crossing many fields of view
// need not be submitted end-to-end twice. Split only at shared vertices.
function sector(x, y, z) {
  const i =
    Math.abs(x) > Math.abs(y)
      ? Math.abs(x) > Math.abs(z)
        ? 0
        : 2
      : Math.abs(y) > Math.abs(z)
        ? 1
        : 2;
  return i * 8 + (x >= 0 ? 1 : 0) + (y >= 0 ? 2 : 0) + (z >= 0 ? 4 : 0);
}

export function batch(blocks) {
  const bins = new Map();
  function bucket(key) {
    if (!bins.has(key))
      bins.set(key, { p: [], n: [], f: [], i: [], s: [], t: [], extra: key >= 24 });
    return bins.get(key);
  }
  for (const b of blocks) {
    const { position: p, normal: n, index: f, traits: t } = b;
    const tier = b.extra ? 24 : 0;
    // Each source mesh has its own index space.
    const tables = new Map();
    for (let j = 0; j < f.length; j += 3) {
      const a = 3 * f[j],
        d = 3 * f[j + 1],
        e = 3 * f[j + 2];
      const key =
        tier +
        sector(p[a] + p[d] + p[e], p[a + 1] + p[d + 1] + p[e + 1], p[a + 2] + p[d + 2] + p[e + 2]);
      let pair = tables.get(key);
      if (!pair) {
        pair = { part: bucket(key), indices: new Map() };
        tables.set(key, pair);
      }
      const { part, indices } = pair;
      for (let k = j; k < j + 3; k++) {
        const old = f[k];
        let ix = indices.get(old);
        if (ix === undefined) {
          ix = part.p.length / 3;
          indices.set(old, ix);
          const q = 3 * old,
            h = 4 * old;
          part.p.push(p[q], p[q + 1], p[q + 2]);
          part.n.push(n[q], n[q + 1], n[q + 2]);
          part.f.push(t[h], t[h + 1], t[h + 2], t[h + 3]);
        }
        part.i.push(ix);
      }
    }
    for (let i = 0; i < b.spines.length; i += 16) {
      const m = b.spines;
      const key = sector(m[i + 12], m[i + 13], m[i + 14]);
      const dst = bucket(key + (i % 48 === 0 ? 0 : 24));
      dst.s.push(...m.subarray(i, i + 16));
      dst.t.push(b.spineTraits[i / 8], b.spineTraits[i / 8 + 1]);
    }
  }
  return occlusion(
    Array.from(bins.values(), ({ p, n, f, i, s, t, extra }) => ({
      extra,
      position: new Float32Array(p),
      normal: new Int8Array(n),
      traits: new Float32Array(f),
      index: p.length < 3 * 65536 ? new Uint16Array(i) : new Uint32Array(i),
      spines: new Float32Array(s),
      spineTraits: new Float32Array(t),
    })),
  );
}
