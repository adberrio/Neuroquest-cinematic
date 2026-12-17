import * as T from '../../vendor/three.module.js';
import { readMeshes } from '../core/assets.js';
import { specimenPair } from './specimenLight.js';
import { applyOpacity } from '../core/lighting.js';
import { guideColors, contains, names } from '../core/regions.js';
import { anchor, panel, lettering, fade, release } from './graphics.js';
import { ease, windowed, physiology } from './story.js';

// Presentation landmarks, NOT an overlay of the two clusters. The atlas uses
// (right, superior, posterior) in mm. There is no subject-to-surface registration.
export const posteriorWhite = [38, 36, 66]; // fsaverage aseg 41, verified in tests
export function medialPoint({ ids, geometry }) {
  const v = new T.Vector3(),
    best = new T.Vector3(),
    seed = new T.Vector3(2, 50, 66);
  let min = Infinity;
  for (let i = 0; i < ids.length; i += 2) {
    if (!contains('precuneus', ids[i])) continue;
    v.fromBufferAttribute(geometry.attributes.position, i / 2);
    const d = v.distanceToSquared(seed);
    if (d < min) {
      min = d;
      best.copy(v);
    }
  }
  if (!isFinite(min)) throw Error('Missing right precuneus');
  return best;
}

function marker(group, id, location) {
  const cortex = id === 'precuneus';
  const ink = guideColors[id];
  const sign = cortex ? -1 : 1;
  const label = lettering(
    group,
    cortex ? 'Right precuneus' : 'Right cerebral\nwhite matter',
    cortex ? 1.06 : 1.03,
    cortex ? 0.215 : 0.4,
    { ink, over: true, size: 0.74, weight: 510 },
  );
  label.position.set(sign * 1.155, cortex ? 0.83 : -0.695, 0);
  const dot = panel(group, 0.225, 0.225, 144, { over: true });
  dot.renderOrder = 83;
  dot.paint((c, w) => {
    c.translate(w / 2, w / 2);
    const halo = c.createRadialGradient(0, 0, 1, 0, 0, 72);
    halo.addColorStop(0, ink + 'aa');
    halo.addColorStop(1, ink + '00');
    c.fillStyle = halo;
    c.fillRect(-72, -72, 144, 144);
    c.fillStyle = '#09191c';
    c.strokeStyle = ink;
    c.lineWidth = 6;
    if (!cortex) c.rotate(Math.PI / 4);
    c.beginPath();
    if (cortex) c.arc(0, 0, 23, 0, Math.PI * 2);
    else c.rect(-18, -18, 36, 36);
    c.fill();
    c.stroke();
    if (cortex) {
      c.fillStyle = ink;
      c.beginPath();
      c.arc(0, 0, 12, 0, Math.PI * 2);
      c.fill();
    }
  });
  const lineGeo = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(9), 3);
  lineGeo.setAttribute('position', pos);
  const line = new T.Line(
    lineGeo,
    new T.LineBasicMaterial({ color: ink, transparent: true, depthTest: false, depthWrite: false }),
  );
  line.renderOrder = 79;
  line.frustumCulled = false;
  group.add(line);
  return {
    id,
    label,
    dot,
    line,
    location,
    update(transform, t) {
      const alpha = windowed(t, cortex ? 47.5 : 50.2, cortex ? 49.9 : 52.75, 56.94, 58.71);
      fade(dot, alpha);
      fade(label, alpha);
      fade(line, alpha * 0.83);
      if (!dot.visible) return;
      dot.position.copy(location).applyMatrix4(transform);
      const y = label.position.y - (cortex ? 0.12 : -0.22);
      pos.setXYZ(0, dot.position.x, dot.position.y, dot.position.z);
      pos.setXYZ(1, sign * 0.78, y, 0.015);
      pos.setXYZ(2, sign * 1.51, y, 0);
      pos.needsUpdate = true;
    },
  };
}

export class Specimen {
  constructor(parent, lite, grain) {
    this.grain = grain;
    this.inner = [];
    this.root = anchor(0, 2.77, parent);
    this.object = new T.Group();
    this.root.add(this.object);
    this.tissue = new T.Group();
    this.tissue.position.set(0, -4, -17);
    this.object.add(this.tissue);
    this.lite = lite;
    this.parts = [];
    this.goal = new T.Vector3();
    this.transform = new T.Matrix4();
    this.guides = [
      marker(this.root, 'precuneus', this.goal),
      marker(this.root, 'white', new T.Vector3(...posteriorWhite)),
    ];
    this.note = lettering(this.root, 'Approximate locations on a template', 2.24, 0.16, {
      font: 'Inter',
      size: 0.67,
      ink: '#e4d8c7',
      weight: 420,
      over: true,
    });
    this.note.position.y = 1.21;
    this.root.visible = false;
  }
  async load() {
    const [surface, white] = await Promise.all([readMeshes('surface'), readMeshes('white')]);
    if (this.disposed) return;
    this.setSurface(surface);
    this.inner = white.map((part) => {
      const p = specimenPair(part, 'white', this.lite, this.grain);
      this.tissue.add(p.mesh);
      return p;
    });
    // Upgrade once, while the opening analogy is still on screen.
    if (!this.lite)
      readMeshes('detail')
        .then((parts) => {
          if (!this.disposed && !this.revealed) this.setSurface(parts);
          else parts.forEach((p) => p.geometry.dispose());
        })
        .catch(() => {}); // the validated mobile mesh is already available
  }
  setSurface(parts) {
    for (const p of this.parts) {
      release(p.mesh);
      p.depth.removeFromParent();
      p.depth.material.dispose();
    }
    this.parts = parts.map((part) => {
      const { name, geometry } = part;
      const key = names[name.replace(/_[LR]$/, '')];
      const cortex = key === 'hemisphere';
      const map = new Uint8Array(geometry.attributes.position.count);
      // A diffuse, very low-gain wash only in the illustrative experiment.
      // This has no parcel, fMRI map, inferred connectivity or peak time course.
      if (cortex) map.fill(1);
      geometry.setAttribute('territory', new T.BufferAttribute(map, 1));
      if (name === 'Cortex_R') this.goal.copy(medialPoint(part));
      const p = specimenPair(part, key, this.lite, this.grain);
      p.isCortex = cortex;
      this.tissue.add(p.mesh, p.depth);
      p.uniforms.pigment.value.multiply(new T.Vector3(1.05, 0.96, 0.9));
      return p;
    });
  }
  update(t, fit, reduced) {
    const end = t >= 105;
    this.root.visible = (t >= 15 && t < 60) || (end && t < 116.7);
    if (!this.root.visible) return;
    this.revealed = true;
    this.root.scale.setScalar(fit);
    const study = ease(38.9, 50.6, t) * (1 - ease(60, 62, t));
    const closer = reduced ? 0 : ease(56.8, 61, t) * (1 - ease(60, 62, t));
    const angle = end
      ? 1.81 - (reduced ? 0 : (t - 105) * 0.032)
      : 1.43 + (reduced ? 0 : 0.37 * (1 - ease(15, 40, t)));
    this.object.rotation.set(
      0.18 + 0.05 * study,
      T.MathUtils.lerp(angle, -0.18, study),
      0.01 + 0.04 * study,
      'YXZ',
    );
    this.object.scale.setScalar((end ? 0.0122 : 0.0112) - 0.00042 * study + 0.0038 * closer);
    this.object.position.set(0, 0.025 - 0.16 * closer, 0);
    this.object.updateMatrix();
    this.tissue.updateMatrix();
    this.transform.multiplyMatrices(this.object.matrix, this.tissue.matrix);
    for (const guide of this.guides) guide.update(this.transform, t);
    fade(this.note, windowed(t, 44, 46.5, 56.7, 58.5));
    const context = windowed(t, 15, 17, 39, 41);
    const neural = physiology(t) * 0.27 * context,
      blood = physiology(t, true) * 0.31 * context;
    for (const p of this.inner) {
      p.mesh.visible = study > 0.005;
      p.uniforms.reveal.value = study;
    }
    for (const p of this.parts) {
      const u = p.uniforms;
      u.reveal.value = study;
      u.activity.value[2] = p.isCortex ? neural : 0;
      u.activity.value[3] = p.isCortex ? blood : 0;
      u.travel.value = reduced ? 0 : t;
      applyOpacity(p, 1 - 0.48 * study, false);
    }
  }
  dispose() {
    this.disposed = true;
    this.inner.forEach((p) => p.depth.material.dispose());
    release(this.root);
  }
}
