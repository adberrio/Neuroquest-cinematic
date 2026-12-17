import * as T from '../../vendor/three.module.js';
import { indexSurface } from './picking.js';
import { contains, guideColors, studyRegions } from './regions.js';

// Template landmarks in mesh coordinates (right, superior, posterior).
// These locate anatomical tissue for orientation. They are independent of
// the group's MNI peaks, cluster extents, and all six simulation channels.
const posteriorWhite = new T.Vector3(38, 22, 52); // fsaverage aseg 41
const upperMedial = new T.Vector3(7, 52, 55); // search seed for a DK vertex
const tint = (id) => new T.Color(guideColors[id]).convertLinearToSRGB();

// Use only the triangles adjoining the actual right DK parcel, at whichever
// detail level is loaded. A separate depth range reveals its folds through
// overlying tissue without blending every hidden face into a solid mass.
function corticalGuide({ geometry, ids }, anchor) {
  const { position, normal, shading } = geometry.attributes;
  const mask = new Uint8Array(position.count);
  const p = new T.Vector3();
  let nearest = Infinity;
  for (let i = 0; i < mask.length; i++) {
    if (!contains('precuneus', ids[i * 2])) continue;
    mask[i] = 1;
    const d = p.fromBufferAttribute(position, i).distanceToSquared(upperMedial);
    if (d < nearest) {
      anchor.copy(p);
      nearest = d;
    }
  }
  const triangles = [];
  const index = geometry.index.array;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2];
    if (mask[a] || mask[b] || mask[c]) triangles.push(a, b, c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', position);
  g.setAttribute('normal', normal);
  g.setAttribute('shading', shading);
  g.setAttribute('parcel', new T.BufferAttribute(mask, 1));
  g.setIndex(triangles);
  g.boundingSphere = geometry.boundingSphere;
  g.boundingBox = geometry.boundingBox;
  const params = {
    transparent: true,
    side: T.DoubleSide,
    uniforms: { tone: { value: tint('precuneus') }, strength: { value: 1 } },
    vertexShader: `
      attribute float parcel;
      attribute vec2 shading;
      varying vec3 n;
      varying float inside, cavity;
      void main(){
        n=normalMatrix*normal;
        cavity=shading.x;
        inside=parcel;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z*=.5;
      }`,
    fragmentShader: `
      uniform vec3 tone;
      uniform float strength;
      varying vec3 n;
      varying float inside, cavity;
      void main(){
        if (inside<.38) discard;
        #ifdef DEPTH_ONLY
          gl_FragColor=vec4(0.);
        #else
          vec3 normal=normalize(n)*(gl_FrontFacing?1.:-1.);
          float light=clamp(dot(normal,normalize(vec3(-.42,.78,.64))),0.,1.);
          float rim=1.-smoothstep(.5,.5+max(.08,fwidth(inside)*1.3),inside);
          float coverage=smoothstep(.38,.62,inside);
          float relief=(.58+.45*light)*(.36+.68*cavity);
          vec3 pigment=mix(vec3(.016,.16,.15),tone,relief);
          gl_FragColor=vec4(mix(pigment,tone,rim),(.77+.19*rim)*strength*coverage);
        #endif
      }`,
  };
  const depth = new T.Mesh(
    g,
    new T.ShaderMaterial({
      ...params,
      colorWrite: false,
      defines: { DEPTH_ONLY: 1 },
    }),
  );
  const surface = new T.Mesh(
    g,
    new T.ShaderMaterial({
      ...params,
      depthWrite: false,
      depthFunc: T.EqualDepth,
    }),
  );
  depth.material.forceSinglePass = surface.material.forceSinglePass = true;
  depth.renderOrder = 26;
  surface.renderOrder = 27;
  indexSurface(surface);
  return { surface, depth };
}

// These screen-facing glyphs retain their shape and a readable, bounded
// size in either eye. Only their centres follow the model in three dimensions.
// Neither material has a clock, an activity texture, or a BOLD input.
function marker(id) {
  const white = id === 'white';
  const m = new T.Mesh(
    new T.PlaneGeometry(),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        tone: { value: tint(id) },
        size: { value: new T.Vector2() },
        strength: { value: 1 },
      },
      defines: white ? { STRUCTURAL: 1 } : {},
      vertexShader: `
      uniform vec2 size;
      varying vec2 coord;
      void main(){
        coord=position.xy*2.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(0.,0.,0.,1.);
        gl_Position.xy+=coord*size*gl_Position.w;
      }`,
      fragmentShader: `
      uniform vec3 tone;
      uniform float strength;
      varying vec2 coord;
      void main(){
        #ifdef STRUCTURAL
          float d=abs(coord.x)+abs(coord.y);
          float line=abs(d-.72);
          float aa=max(.015,fwidth(d)*.55);
          float ink=1.-smoothstep(.10-aa,.10+aa,line);
          float outer=1.-smoothstep(.22-aa,.22+aa,line);
          // A quiet backing separates the hollow glyph from any cortical
          // signal projected behind it, including in Full Network.
          outer=max(outer,.72*(1.-smoothstep(.42,.54,d)));
        #else
          float d=length(coord);
          float aa=max(.015,fwidth(d)*.55);
          float ink=1.-smoothstep(.52-aa,.52+aa,d);
          float outer=1.-smoothstep(.79-aa,.79+aa,d);
        #endif
        vec3 color=mix(vec3(.08,.06,.07),tone,ink);
        gl_FragColor=vec4(color,outer*strength);
      }`,
    }),
  );
  m.renderOrder = white ? 28.1 : 28;
  m.name = id;
  m.frustumCulled = false;
  const viewport = new T.Vector4();
  m.onBeforeRender = (renderer) => {
    const { z: w, w: h } = renderer.getViewport(viewport);
    const pixels = T.MathUtils.clamp(Math.min(w, h) * 0.045, 16, 29) * (white ? 1.42 : 0.72);
    m.material.uniforms.size.value.set(pixels / w, pixels / h);
  };
  return m;
}

function release(m) {
  m.removeFromParent();
  m.material.dispose();
  m.geometry.dispose();
}
export class StudyGuides {
  constructor(content) {
    this.content = content;
    this.anchor = new T.Vector3();
    this.precuneus = marker('precuneus');
    this.white = marker('white');
    content.add(this.precuneus, this.white);
  }
  setCortex(part) {
    this.clearParcel();
    this.parcel = corticalGuide(part, this.anchor);
    this.content.add(this.parcel.surface, this.parcel.depth);
  }
  update(s) {
    const section = s.mode === 'section';
    const study = s.focusMode === 'study';
    for (const id of studyRegions) {
      const m = this[id];
      const target = id === 'white' ? posteriorWhite : this.anchor;
      m.visible =
        !section &&
        s.medialSide !== 'L' &&
        !(s.mode === 'networks' && s.bundleOnly) &&
        (!s.isolated || s.selection === id) &&
        !(id === 'precuneus' && s.mode === 'interior' && !s.isolated && s.opacity === 0);
      m.position.copy(target);
      m.material.uniforms.strength.value = study || s.selection === id ? 1 : 0.8;
    }
    if (!this.parcel) return;
    const { depth, surface } = this.parcel;
    depth.visible = surface.visible = !section && this.precuneus.visible;
    const strength = s.selection === 'precuneus' ? 1 : study ? 0.79 : 0.32;
    const shell =
      s.mode === 'networks'
        ? 0.6
        : s.mode === 'interior' && !s.isolated
          ? Math.min(1, s.opacity * 4)
          : 1;
    surface.material.uniforms.strength.value = strength * shell;
    // Expose the underlying parcels and pathways in Full Network and
    // Networks. The two marker glyphs are always independent targets.
    this.pickPatch =
      study && surface.visible && !s.isolated && s.mode !== 'networks' && shell > 0.2;
  }
  // A tap on a projected guide opens its own notes. The remaining surface
  // keeps its original triangle picking, including through transparent tissue.
  hit(ray) {
    if (!ray.camera) return null;
    const cursor = ray.ray.at(1, new T.Vector3()).project(ray.camera);
    for (const id of studyRegions) {
      const m = this[id];
      if (!m.visible) continue;
      const pos = m.getWorldPosition(new T.Vector3()).project(ray.camera);
      const size = m.material.uniforms.size.value;
      if (pos.z > 1 || pos.z < -1 || !size.x) continue;
      const dx = (cursor.x - pos.x) / size.x,
        dy = (cursor.y - pos.y) / size.y;
      if (id === 'white' ? Math.abs(dx) + Math.abs(dy) < 1 : dx * dx + dy * dy < 1)
        return { id, side: 'R', guide: true };
    }
    if (this.pickPatch && this.containsCortex(ray))
      return { id: 'precuneus', side: 'R', guide: true };
    return null;
  }
  // Interpolate the same mask as the fragment shader at mixed edges.
  containsCortex(ray) {
    const { surface } = this.parcel;
    const { position, parcel } = surface.geometry.attributes;
    for (const { face, point } of ray.intersectObject(surface, false)) {
      const { a, b, c } = face;
      const w = T.Triangle.getBarycoord(
        surface.worldToLocal(point),
        new T.Vector3().fromBufferAttribute(position, a),
        new T.Vector3().fromBufferAttribute(position, b),
        new T.Vector3().fromBufferAttribute(position, c),
        new T.Vector3(),
      );
      if (w && w.x * parcel.getX(a) + w.y * parcel.getX(b) + w.z * parcel.getX(c) >= 0.5)
        return true;
    }
    return false;
  }
  clearParcel() {
    if (!this.parcel) return;
    this.parcel.depth.removeFromParent();
    this.parcel.depth.material.dispose();
    release(this.parcel.surface);
  }
  dispose() {
    this.clearParcel();
    release(this.precuneus);
    release(this.white);
  }
}
