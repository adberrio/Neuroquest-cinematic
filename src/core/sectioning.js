import { cutMaterial } from './tissue.js';
import * as T from '../../vendor/three.module.js';
import { readJSON, unpack } from './assets.js';
import { voxel, contains, color, territory, contextGain } from './regions.js';

export const planes = {
  sagittal: {
    name: 'Sagittal',
    axis: 0,
    u: 2,
    v: 1,
    sign: -1,
    range: [-65, 67],
    ends: ['L', 'R'],
    views: ['left', 'right'],
  },
  coronal: {
    name: 'Coronal',
    axis: 2,
    u: 0,
    v: 1,
    sign: -1,
    range: [-64, 99],
    ends: ['A', 'P'],
    views: ['anterior', 'posterior'],
  },
  axial: {
    name: 'Axial',
    axis: 1,
    u: 0,
    v: 2,
    sign: 1,
    range: [-66, 76],
    ends: ['I', 'S'],
    views: ['superior', 'inferior'],
  },
};
export function sliceLabel(state) {
  const pos = state.position;
  const suffix = pos === 0 ? '' : ' ' + planes[state.plane].ends[pos < 0 ? 0 : 1];
  return Math.abs(pos) + ' mm' + suffix;
}
// Labels follow anatomical axes. For an oblique user rotation a simple
// left/right pair would no longer describe the screen, so omit it.
export function screenSides({ plane, view }) {
  const { views } = planes[plane];
  if (!views.includes(view)) return null;
  const sides = plane === 'sagittal' ? ['Anterior', 'Posterior'] : ['Left', 'Right'];
  const reversed = view === 'anterior' || view === 'right';
  return reversed ? sides.reverse() : sides;
}
export function clipPlane(state, target) {
  target.set(0, 0, 0, -1);
  if (state.mode === 'section') {
    const p = planes[state.plane],
      sign = p.sign * (state.flip ? -1 : 1);
    target.setComponent(p.axis, sign);
    target.w = -sign * state.position;
  }
  return target;
}
export const clipped = (p, c) => p.x * c.x + p.y * c.y + p.z * c.z + c.w > 0;
const cortex = '#bc8264';
const white = '#ebcc9f';
const fluid = '#42332e';
const tissue = (id) => color[id] || cortex;
function stain(code) {
  const id = voxel(code)?.id;
  if ([2, 41, 7, 46, 77].includes(code)) return white;
  if ([4, 5, 14, 15, 24, 43, 44].includes(code)) return fluid;
  if ([8, 47].includes(code)) return '#b47352';
  if (code >= 100 && code < 190) return cortex;
  if (code === 16) return '#d5a87f';
  return code ? tissue(id) : '#000000';
}
const channels = Uint8Array.from({ length: 256 }, (_, code) => {
  const hit = voxel(code);
  return hit?.d != null ? territory(hit.d, hit.side) : 0;
});
const palette = Array.from({ length: 256 }, (_, code) => {
  const hex = stain(code);
  return [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
});

// Reslice one small texture on demand. No 3D texture or full-screen volume
// ray march. Texture centres coincide with the original 1 mm voxel centres.
export class Sections {
  static async load() {
    const [meta, buf] = await Promise.all([
      readJSON('assets/sections/grid.json'),
      unpack('assets/sections/tissue.bin.gz'),
    ]);
    return new Sections(meta, new Uint8Array(buf));
  }
  constructor({ size, origin }, data) {
    if (size.reduce((a, b) => a * b, 2) !== data.length) throw Error('Incomplete MRI volume');
    Object.assign(this, { size, origin, data });
    this.stride = [2, 2 * size[0], 2 * size[0] * size[1]];
    const g = new T.BufferGeometry();
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    this.mesh = new T.Mesh(g, cutMaterial());
    this.mesh.visible = false;
  }
  update(s) {
    this.mesh.visible = s.mode === 'section';
    if (!this.mesh.visible) return;
    this.mesh.material.uniforms.contextGain.value = contextGain(s);
    const id = [s.plane, s.position, s.selection, s.side, s.mri, s.focusMode].join('/');
    if (id === this.id) return;
    this.id = id;
    const { axis, u, v } = planes[s.plane],
      width = this.size[u],
      height = this.size[v];
    const origin = this.origin;
    const p = this.mesh.geometry.attributes.position;
    const xyz = [0, 0, 0];
    xyz[axis] = s.position;
    for (let i = 0; i < 4; i++) {
      xyz[u] = origin[u] - 0.5 + (i === 1 || i === 2 ? width : 0);
      xyz[v] = origin[v] - 0.5 + (i > 1 ? height : 0);
      p.setXYZ(i, ...xyz);
    }
    p.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
    if (this.texture?.image.width !== width || this.texture?.image.height !== height) {
      this.texture?.dispose();
      this.regions?.dispose();
      this.regions = new T.DataTexture(
        new Uint8Array(width * height * 2),
        width,
        height,
        T.RGFormat,
      );
      this.mesh.material.uniforms.territoryMap.value = this.regions;
      const tex = new T.DataTexture(new Uint8Array(width * height * 4), width, height);
      tex.colorSpace = T.NoColorSpace;
      tex.magFilter = tex.minFilter = T.LinearFilter;
      this.texture = this.mesh.material.uniforms.image.value = tex;
      this.mesh.material.uniforms.size.value.set(width, height);
    }
    this.mesh.material.uniforms.gray.value = s.mri;
    const dst = this.texture.image.data;
    const selected = new Uint8Array(256);
    const study = s.focusMode === 'study';
    const lut = palette.map((rgb, code) => {
      const hit = voxel(code);
      const chosen =
        hit &&
        s.selection &&
        (!s.side || s.side === hit.side) &&
        (hit.id === s.selection || (hit.d != null && contains(s.selection, hit.d)));
      if (chosen) selected[code] = 255;
      if (code === 175) return study || chosen ? [93, 201, 174] : [122, 180, 162];
      if (code === 41 && chosen) return [203, 186, 231];
      return chosen ? [255, 237, 180] : rgb;
    });
    const whiteEdge = study || selected[41] ? [170, 145, 224] : [192, 168, 215];
    const first = (s.position - origin[axis]) * this.stride[axis];
    for (let j = 0, k = 0; j < height; j++) {
      for (
        let i = 0, offset = first + j * this.stride[v];
        i < width;
        i++, offset += this.stride[u], k += 4
      ) {
        const intensity = this.data[offset],
          code = this.data[offset + 1];
        const du = this.stride[u],
          dv = this.stride[v];
        // Trace the right white-matter boundary. Do not fill the tissue
        // with a response, or project an out-of-plane guide onto the slice.
        const boundary =
          code === 41 &&
          (this.data[offset + 1 - du] !== 41 ||
            this.data[offset + 1 + du] !== 41 ||
            this.data[offset + 1 - dv] !== 41 ||
            this.data[offset + 1 + dv] !== 41);
        const rgb = boundary ? whiteEdge : lut[code];
        this.regions.image.data[k / 2] = channels[code];
        this.regions.image.data[k / 2 + 1] = selected[code];
        // The chromatic key designates tissue classes. Luminance is
        // modulated by the matching T1, never an invented histology image.
        const avg =
          (this.data[offset - 2 * du] +
            this.data[offset + 2 * du] +
            this.data[offset - 2 * dv] +
            this.data[offset + 2 * dv]) *
          0.25;
        const local = Math.max(-0.12, Math.min(0.065, (intensity - avg) * 0.006));
        const value = 0.25 + Math.min(1.09, intensity / 106) * 0.79 + local;
        const gray = Math.min(255, intensity * 2.04);
        for (let d = 0; d < 3; d++) dst[k + d] = s.mri ? gray : Math.min(255, rgb[d] * value);
        dst[k + 3] = code ? 255 : 0;
      }
    }
    this.texture.needsUpdate = true;
    this.regions.needsUpdate = true;
  }
  // The plane of greatest labeled area is an anatomical convenience only.
  middle(id, side, plane) {
    const { axis, range } = planes[plane];
    const accepted = Uint8Array.from({ length: 256 }, (_, k) => {
      const info = voxel(k);
      return !!(
        info &&
        (!side || info.side === side) &&
        (info.id === id || (info.d != null && contains(id, info.d)))
      );
    });
    const bins = new Uint32Array(this.size[axis]);
    const stride = this.stride[axis],
      data = this.data;
    let max = 0,
      best = null;
    for (let i = 1; i < data.length; i += 2) {
      if (!accepted[data[i]]) continue;
      const index = Math.floor(i / stride) % bins.length;
      ++bins[index];
    }
    for (let p = range[0]; p <= range[1]; p++) {
      const count = bins[p - this.origin[axis]];
      if (count > max) {
        best = p;
        max = count;
      }
    }
    return best;
  }
  pick(point) {
    let i = 1;
    for (let a = 0; a < 3; a++) {
      const c = Math.round(point.getComponent(a) - this.origin[a]);
      if (c < 0 || c >= this.size[a]) return null;
      i += c * this.stride[a];
    }
    return voxel(this.data[i]);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.regions?.dispose();
    this.texture?.dispose();
  }
}
