import * as T from '../../vendor/three.module.js';

export const rad = Math.PI / 180;
// Positive yaw in the storyboard is to the visitor's right.
export function anchor(degrees, meters, parent, y = 0) {
  const a = degrees * rad;
  const g = new T.Group();
  g.position.set(meters * Math.sin(a), y, -meters * Math.cos(a));
  g.rotation.y = -a;
  parent.add(g);
  return g;
}

// Paint only when content changes. This is a plane in the scene, with an
// independent perspective transform for each eye, never a screen-space HUD.
export function panel(parent, width, height, pixels = 768, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = pixels;
  canvas.height = Math.round((pixels * height) / width);
  const ctx = canvas.getContext('2d');
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = !options.live;
  map.minFilter = options.live ? T.LinearFilter : T.LinearMipmapLinearFilter;
  map.anisotropy = 2;
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    depthTest: !options.over,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height), material);
  mesh.renderOrder = options.over ? 80 : 8;
  parent.add(mesh);
  mesh.paint = (fn) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    fn(ctx, canvas.width, canvas.height);
    ctx.restore();
    map.needsUpdate = true;
  };
  return mesh;
}

export function lettering(
  parent,
  words,
  width,
  height,
  {
    size = 0.65,
    ink = '#f2debd',
    font = 'Source',
    over = false,
    italic = false,
    weight = 455,
  } = {},
) {
  const plane = panel(parent, width, height, 768, { over });
  plane.paint((c, w, h) => {
    const lines = words.split('\n');
    const em = (h * size) / lines.length;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = (italic ? 'italic ' : '') + weight + ' ' + em + 'px ' + font + ',serif';
    c.fillStyle = ink;
    c.shadowColor = '#010307';
    c.shadowBlur = em * 0.13;
    lines.forEach((s, i) =>
      c.fillText(s, w / 2, h * 0.51 + (i - (lines.length - 1) * 0.5) * em * 1.13, w * 0.97),
    );
  });
  return plane;
}

export function fade(item, value) {
  item.visible = value > 0.002;
  item.material.opacity = value;
}

export function release(root) {
  const materials = new Set(),
    geometries = new Set();
  root.traverse((item) => {
    if (item.isInstancedMesh) item.dispose();
    if (item.geometry) geometries.add(item.geometry);
    if (item.material) materials.add(item.material);
  });
  for (const m of materials) {
    m.map?.dispose();
    m.dispose();
  }
  for (const g of geometries) g.dispose();
  root.removeFromParent();
}

// Far tissue only contributes a soft diffuse field outside the live 3D
// cells. Its direction is fixed in the world and shared by both eyes.
export function distanceMap() {
  const maps = ['cortex', 'myelin'].map((id) => {
    const url = new URL('../../assets/cinema/' + id + '.webp', import.meta.url);
    const map = new T.TextureLoader().load(url.href);
    map.wrapS = T.RepeatWrapping;
    return map;
  });
  return maps;
}

// Composite a fade before the gaze row, after every specimen and guide.
// This also keeps controls visible if the visitor pauses during a blackout.
export function transition() {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: 'uniform float opacity;void main(){gl_FragColor=vec4(.012,.020,.027,opacity);}',
    uniforms: { opacity: { value: 0 } },
  });
  const veil = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  veil.frustumCulled = false;
  veil.renderOrder = 95;
  veil.visible = false;
  return veil;
}

export function atmosphere() {
  const shell = new T.SphereGeometry(29, 32, 18);
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthTest: false,
    depthWrite: false,
    uniforms: { mixTissue: { value: 0 }, myelin: { value: 0 }, distant: { value: null } },
    vertexShader: `varying vec3 ray;
   void main(){
     ray=position;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
    fragmentShader: `
   varying vec3 ray;
   uniform float mixTissue,myelin;
   uniform sampler2D distant;
   void main(){
    vec3 d=normalize(ray);
    float key=pow(max(0.,dot(d,normalize(vec3(-.35,.55,-1.)))),6.);
    float edge=pow(max(0.,dot(d,normalize(vec3(.68,.25,-1.)))),5.);
    float horizon=exp(-abs(d.y+.24)*5.);
    vec3 gallery=vec3(.018,.027,.037)+vec3(.09,.071,.05)*key+
      vec3(.029,.062,.081)*edge+vec3(.017,.02,.021)*horizon;
    float tissueLight=clamp(d.y*.42+.45+.16*sin(d.x*4.+d.z),0.,1.);
    vec3 haze=mix(vec3(.112,.284,.314),vec3(.155,.255,.315),myelin);
    vec3 tissue=vec3(.021,.025,.035)+haze*tissueLight+vec3(.094,.046,.03)*key;
    if(mixTissue>0.){
      vec2 uv=vec2(.5+atan(d.x,-d.z)*.15915494,.5+asin(clamp(d.y,-1.,1.))*.31830989);
      vec3 bled=textureLod(distant,uv,1.85).rgb;
      float poles=1.-smoothstep(.95,.9999,abs(d.y));
      vec3 scattering=vec3(.36,.33,.30)*(bled-vec3(.247,.327,.347));
      tissue+=scattering*poles*(.55+.58*tissueLight);
    }
    gl_FragColor=vec4(mix(gallery,tissue,mixTissue),1.);
   }`,
  });
  const sky = new T.Mesh(shell, material);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  return sky;
}
