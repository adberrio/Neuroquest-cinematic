import * as T from '../../vendor/three.module.js';
import { release } from './graphics.js';

// The axonal coordinate is a travel delay. Adjacent internodes share an
// arrival time only at their common gap. Myelin never fires. Dendritic
// integration, a bouton and its opposing spine use distinct envelopes.
const vertex = `
uniform float time;
attribute vec4 traits;
varying vec3 point, norm;
varying vec4 data;
varying float current, slow, occlusion;
#ifdef SPINE
 attribute vec2 instanceTraits;
#else
 attribute float shade;
#endif
void main(){
  vec3 p=position,n=normal;
  #ifdef SPINE
    p=(instanceMatrix*vec4(position,1.)).xyz;
    mat3 spin=mat3(instanceMatrix);
    n=normalize(spin*(normal/vec3(dot(spin[0],spin[0]),dot(spin[1],spin[1]),dot(spin[2],spin[2]))));
    occlusion=1.;
    data=vec4(5.+instanceTraits.x,0.,instanceTraits.y,0.);
  #else
    data=traits;occlusion=shade;
  #endif
  float kind=floor(data.x);
  float delay=data.y;
  float phase=data.z;
  float t=time-phase;
  float beat=mod(t+2.45,4.9)-2.45;
  current=0.;
  slow=0.;
  if(kind==0.||kind==1.||kind==5.){
    current=exp(-3.7*(beat+.29)*(beat+.29));
    if(kind>0.)current*=.47;
  }
  if(kind>=2.&&kind<=4.){
    float d=mod(t-delay+2.45,4.9)-2.45;
    current=exp(-d*d*(kind==2.?39.:28.));
  }
  if(kind==6.){
    float sec=mod(time-phase+12.,12.);
    slow=pow(sec/5.,5.)*exp(5.-sec);
    p+=n*.0024*slow;
  }
  if(kind>=7.){
    float d=mod(t-delay+1.85,3.7)-1.85;
    float node=kind==7.?data.w:1.-smoothstep(.021,.121,min(data.w,1.-data.w));
    current=exp(-d*d*16.)*node*(kind==7.?1.2:.56);
  }
  norm=n;point=p;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;

const fragment = `
precision highp sampler3D;
uniform sampler3D grain;
varying vec3 point, norm;
varying vec4 data;
varying float current, slow, occlusion;
void main(){
  vec3 sight=point-cameraPosition;
  float dist=length(sight);
  vec3 view=-sight/max(dist,.001);
  vec3 N=normalize(norm);
  float k=floor(data.x),seed=fract(data.x);
  float tex=texture(grain,point*.46).r-.5;
  float micro=texture(grain,point*2.7).r-.5;
  float fleck=texture(grain,point*5.67).r-.5;
  N=normalize(N+vec3(.76*tex+.33*fleck,-micro,.5*micro+.42*fleck)*(k==8.?.14:.23));
  float edge=pow(1.-max(0.,dot(view,N)),2.2);
  vec3 keyDir=normalize(vec3(-.7,.82,.25));
  float light=clamp((dot(keyDir,N)+.39)*.72,0.,1.);
  float sky=clamp(N.y*.48+.56,0.,1.);
  float rim=max(0.,dot(N,normalize(vec3(.65,.27,-.71))));
  float spec=pow(max(0.,dot(N,normalize(view+keyDir))),24.);
  vec3 base=mix(vec3(.78,.42,.27),vec3(.91,.64,.49),seed);
  float relief=1.;
  if(k==0.){ // stippled soma, shaded through a thin membrane
    float nucleus=1.-smoothstep(.38,.78,2.6*abs(data.y-.342)+.76*(1.-dot(view,N))+.09*tex);
    base=mix(base,vec3(.675,.32,.252),.83*nucleus);
    base+=vec3(.074,.051,.02)*sin(nucleus*3.14);
    relief=1.+.23*tex+.17*micro+.13*fleck;
    base*=1.+.06*pow(1.-abs(micro),3.);
  }
  if(k==1.||k==5.)base=mix(base,vec3(.7,.46,.32),.17);
  if(k>=2.&&k<=4.)base=mix(vec3(.68,.41,.25),vec3(.69,.75,.61),seed);
  if(k==6.)base=mix(vec3(.38,.125,.116),vec3(.73,.213,.157),seed*.32+slow*.61);
  if(k==7.)base=mix(vec3(.83,.46,.20),vec3(.98,.78,.49),seed);
  if(k==8.){
    // Pale lipid-rich lamellae fold back near each paranode. Texture
    // spacing is exaggerated so that the layers are visible in a phone.
    float u=min(data.w,1.-data.w);
    float wrap=sin(515.*u+1.54*tex)*exp(-u*12.);
    float ribbon=cos(140.*u+4.*tex)*.014;
    float fiber=sin(seed*74.+.48*tex+2.*data.w)*.029;
    base=mix(vec3(.59,.745,.801),vec3(.97,.904,.764),seed);
    base*=1.+.128*wrap+ribbon+fiber;
    base=mix(base,vec3(.74,.46,.25),.44*(1.-smoothstep(.03,.083,u)));
    relief=1.+.14*tex+.06*micro;
  }
  vec3 rgb=base*(vec3(.102,.093,.115)+vec3(1.02,.84,.66)*light*light+
             vec3(.05,.077,.088)*sky);
  rgb+=vec3(.086,.202,.248)*rim+vec3(.095,.118,.137)*edge;
  rgb+=vec3(.36,.31,.27)*spec+.23*rim*rim*vec3(.57,.87,.96);
  rgb+=base*vec3(.155,.061,.032)*(1.-light)*(.42+edge);
  float scatter=pow(max(0.,dot(N,normalize(vec3(-.32,.56,-.84)))),3.);
  rgb+=scatter*vec3(.53,.25,.134);
  rgb+=.19*edge*light*vec3(.8,.49,.25);
  rgb*=relief*(1.+.12*tex+.055*micro+.045*fleck)*(.18+.82*occlusion);
  if(k<=1.){
    // Soft fill from light scattered back through surrounding tissue.
    float backscatter=.32+.68*max(0.,dot(N,normalize(vec3(.15,.42,.82))));
    rgb+=vec3(.198,.079,.048)*backscatter*(k==0.?1.:.58);
  }
  if(k==8.){
    rgb+=vec3(.052,.083,.092)*(.43+sky)+vec3(.027,.062,.088)*rim;
  }
  float excited=k==0.?.28:k==1.||k==5.?.18:k==3.||k==4.?1.16:1.;
  rgb=mix(rgb,vec3(1.,.76,.39),.59*current*excited);
  rgb+=current*excited*vec3(.62,.32,.107);
  // Aerial depth is based on the actual eye, not on the screen position.
  float strength=exp(-max(0.,dist-2.25)*.34);
  strength*=1.-smoothstep(7.5,10.,dist);
  vec3 d=-view;
  float level=clamp(d.y*.42+.45+.16*sin(d.x*4.+d.z),0.,1.);
  vec3 haze=k>=7.?vec3(.155,.255,.315):vec3(.112,.284,.314);
  float key=pow(max(0.,dot(d,normalize(vec3(-.35,.55,-1.)))),6.);
  vec3 fog=vec3(.021,.025,.035)+haze*level+vec3(.094,.046,.03)*key;
  gl_FragColor=vec4(mix(fog,rgb,strength),1.);
}`;

function texture() {
  const bytes = new Uint8Array(32 ** 3);
  let v = 34871;
  for (let i = 0; i < bytes.length; i++) {
    v = (Math.imul(1664525, v) + 1013904223) >>> 0;
    bytes[i] = v >>> 24;
  }
  const map = new T.Data3DTexture(bytes, 32, 32, 32);
  map.format = T.RedFormat;
  map.minFilter = map.magFilter = T.LinearFilter;
  map.wrapS = map.wrapT = map.wrapR = T.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

function cone(object) {
  const sphere = object.boundingSphere || object.geometry.boundingSphere;
  const center = sphere.center.clone();
  const direction = center.clone().normalize();
  const data = object.isInstancedMesh ? object.instanceMatrix : object.geometry.attributes.position;
  const v = new T.Vector3();
  let limit = 1;
  for (let i = 0; i < data.count; i++) {
    if (object.isInstancedMesh) v.fromArray(data.array, i * 16 + 12);
    else v.fromBufferAttribute(data, i);
    limit = Math.min(limit, direction.dot(v.normalize()));
  }
  // Extra tolerance for eye separation and the tips of dendritic spines.
  return { direction, radius: Math.acos(limit) + 0.09 };
}

class Population {
  constructor(blocks, scene, uniforms) {
    this.root = new T.Group();
    scene.add(this.root);
    this.root.visible = false;
    const material = new T.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
    });
    const spineMat = new T.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      defines: { SPINE: 1 },
    });
    const shape = new T.LatheGeometry(
      [
        [0.58, 0],
        [0.29, 0.45],
        [0.66, 0.62],
        [1, 0.79],
        [0.68, 0.945],
        [0.04, 1],
      ].map(([x, y]) => new T.Vector2(x, y)),
      5,
    );
    for (const b of blocks) {
      if (b.position.length) {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(b.position, 3));
        g.setAttribute('normal', new T.BufferAttribute(b.normal, 3, true));
        g.setAttribute('traits', new T.BufferAttribute(b.traits, 4));
        g.setAttribute('shade', new T.BufferAttribute(b.shade, 1, true));
        g.setIndex(new T.BufferAttribute(b.index, 1));
        g.computeBoundingSphere();
        const mesh = new T.Mesh(g, material);
        mesh.userData = { extra: b.extra, ...cone(mesh) };
        this.root.add(mesh);
      }
      if (b.spines.length) {
        const g = shape.clone();
        g.setAttribute('instanceTraits', new T.InstancedBufferAttribute(b.spineTraits, 2));
        const mesh = new T.InstancedMesh(g, spineMat, b.spines.length / 16);
        mesh.instanceMatrix.array.set(b.spines);
        mesh.computeBoundingSphere();
        mesh.userData = { extra: b.extra, ...cone(mesh) };
        this.root.add(mesh);
      }
    }
    shape.dispose();
    if (!blocks.some((b) => b.spines.length)) spineMat.dispose();
  }
  show(cam, low) {
    this.root.visible = true;
    const gaze = cam.getWorldDirection(new T.Vector3());
    const view = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.hypot(cam.aspect, 1));
    for (const ob of this.root.children) {
      const { extra, direction, radius } = ob.userData;
      ob.visible =
        !(extra && low) && gaze.dot(direction) > Math.cos(Math.min(Math.PI, view + radius));
    }
  }
}

export class Microcosm {
  constructor(rig) {
    this.rig = rig;
    this.uniforms = { time: { value: 0 }, grain: { value: texture() } };
  }
  async load() {
    try {
      await new Promise((resolve, reject) => {
        const worker = (this.worker = new Worker(new URL('./grow.worker.js', import.meta.url), {
          type: 'module',
        }));
        this.cancel = resolve;
        worker.onerror = (e) => {
          e.preventDefault();
          reject(Error('Worker unavailable'));
        };
        worker.onmessage = ({ data: { name, blocks } }) => {
          if (this.closed) return;
          this[name] = new Population(blocks, this.rig.scene, this.uniforms);
          if (name === 'myelin') resolve();
        };
        worker.postMessage({ lean: this.rig.lean });
      });
    } catch {
      // Local static hosts that restrict module workers still play the film.
      this.worker?.terminate();
      const [{ grayMatter, whiteMatter }, { batch }] = await Promise.all([
        import('./morphology.js'),
        import('./batches.js'),
      ]);
      for (const [key, make] of [
        ['cortex', grayMatter],
        ['myelin', whiteMatter],
      ]) {
        if (this.closed) return;
        if (!this[key])
          this[key] = new Population(batch(make(true)), this.rig.scene, this.uniforms);
      }
    }
  }
  update(t, reduced) {
    const mode = t >= 60 && t < 85 ? 'cortex' : t >= 85 && t < 105 ? 'myelin' : '';
    this.uniforms.time.value = reduced ? 1.27 : t - (mode === 'cortex' ? 60 : 85);
    for (const key of ['cortex', 'myelin']) {
      if (!this[key]) continue;
      if (mode === key) this[key].show(this.rig.camera, this.rig.low);
      else this[key].root.visible = false;
    }
  }
  dispose() {
    this.closed = true;
    this.worker?.terminate();
    this.cancel?.();
    this.uniforms.grain.value.dispose();
    for (const key of ['cortex', 'myelin']) if (this[key]) release(this[key].root);
  }
}
