import * as T from '../../vendor/three.module.js';
import { color } from './regions.js';

// A broad key and soft bounce in camera space. Surface visibility and
// curvature travel with the specimen. No shadow maps or bloom in either eye.
const vertex = `
attribute vec2 shading;
attribute float region;
attribute float territory;
uniform vec2 activity[7];
uniform float contextGain;
varying vec2 vResponse;
varying vec2 vShade;
varying float vMask;
varying vec3 vNormal;
varying vec3 vEye;
varying vec3 vPosition;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  vNormal=normalMatrix*normal;
  vShade=shading;
  vMask=region;
  vResponse=activity[int(territory+.5)]*mix(contextGain,1.,region);
  vPosition=position;
  vEye=-p.xyz;
  gl_Position=projectionMatrix*p;
}`;

const fragment = `
varying vec2 vShade;
varying float vMask;
varying vec3 vNormal;
varying vec3 vEye;
varying vec3 vPosition;
varying vec2 vResponse;
uniform float travel;
uniform vec3 pigment;
uniform float opacity;
uniform float isolate;
uniform float ghost;
uniform vec4 cut;
uniform float dim;
float hash(vec3 p) {
  p=fract(p*.1031);
  p+=dot(p,p.zyx+33.33);
  return fract((p.x+p.y)*p.z);
}
float noise(vec3 p) {
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  vec3 a=vec3(1.,0.,0.);
  return mix(mix(mix(hash(i),hash(i+a),f.x),
                 mix(hash(i+a.yxz),hash(i+a.yxz+a),f.x),f.y),
             mix(mix(hash(i+a.zyx),hash(i+a.zyx+a),f.x),
                 mix(hash(i+a.zyx+a.yxz),hash(i+1.),f.x),f.y),f.z);
}
void main(){
  if(dot(vec4(vPosition,1.),cut)>0.) discard;
  if (isolate>0.5 && vMask<.49) discard;
  #ifdef DEPTH_ONLY
    gl_FragColor=vec4(0.);
  #else
    vec3 n=normalize(vNormal);
    if(!gl_FrontFacing) n=-n;
    vec3 v=normalize(vEye);
    float facing=clamp(dot(n,v),0.,1.);
    float key=dot(n,normalize(vec3(-.52,.85,.56)));
    float fill=dot(n,normalize(vec3(.9,.04,.5)));
    float rim=max(0.,dot(n,normalize(vec3(.7,.55,-.6))));
    float edge=pow(1.-facing,2.8);
    float cavity=clamp(vShade.x+.2*(vShade.y-.5),0.,1.);
    float ao=.14+.86*pow(cavity,.76);
    float light=(.29 + .60*max(0.,(key+.22)/1.22)+.19*max(0.,fill)+.13*facing)*ao;
    vec3 base=pigment;
    float textureVariation=0.;
    #ifndef LITE
      textureVariation=(noise(vPosition*.45)-.5)*.054+(noise(vPosition*2.4)-.5)*.049
                   +(hash(floor(vPosition*9.))-.5)*.024;
    #endif
    float selected=smoothstep(.32,.68,vMask);
    float outline=1.-smoothstep(.018,.09,abs(vMask-.5));
    // The steady ivory selection is independent of the two simulations.
    #ifdef WHITE_SURFACE
      // The white surface is a structural boundary, never a response map.
      base=mix(base,vec3(.76,.70,.91),selected*.82);
    #else
      base=mix(base,vec3(1.,.91,.72),selected*.81);
    #endif
    float blood=clamp(vResponse.y,0.,1.);
    float drive=clamp(vResponse.x,0.,1.);
    base=mix(base,vec3(.95,.28,.30),blood*.93);
    base*=1.+.34*min(vResponse.y,0.);
    float phase=dot(vPosition,vec3(.103,.19,.122)) - travel*3.9;
    float front=pow(.5+.5*cos(phase),6.);
    base=mix(base,vec3(1.,.70,.24),drive*(.57+.37*front));
    vec3 shadow=vec3(.065,.028,.014);
    vec3 rgb=base*light;
    rgb+=shadow*(1.-light);
    rgb*=mix(vec3(.93,.70,.63),vec3(1.08,1.045,1.01),smoothstep(.1,.8,light));
    rgb+=vec3(.11,.089,.067)*ao*pow(max(0.,key),6.);
    rgb+=vec3(.18,.16,.13)*rim*rim*ao;
    rgb+=vec3(.145,.108,.078)*edge*ao;
    rgb+=textureVariation*ao;
    rgb+=.045*selected+vec3(.3,.27,.18)*outline;
    rgb+=vec3(.21,.043,.058)*blood*(.45+.55*ao);
    rgb+=vec3(.39,.21,.032)*drive*(.42+.58*front)*(.35+.65*ao);
    rgb*=1.-dim*.35*(1.-selected);
    // A single depth-peeled shell. Preserve sulcal contrast and the
    // illuminated silhouette as cortical opacity approaches zero.
    float alpha=opacity;
    if(ghost>.5) {
      float w=(.36+.59*ao+.98*edge+.3*rim);
      alpha=clamp(opacity*mix(w,1.,opacity),0.,1.);
      alpha=mix(alpha,max(alpha,.8),selected);
      alpha=clamp(alpha+min(opacity*3.,1.)*(.32*blood+.37*drive)*(1.-alpha),0.,1.);
    }
    gl_FragColor=vec4(rgb,alpha);
  #endif
}`;

function rgb(hex) {
  const c = parseInt(hex.slice(1), 16);
  return new T.Vector3((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255);
}
export function surfacePair(geometry, id, lite) {
  const uniforms = {
    pigment: { value: rgb(color[id]) },
    opacity: { value: 1 },
    isolate: { value: 0 },
    ghost: { value: 0 },
    cut: { value: new T.Vector4(0, 0, 0, -1) },
    dim: { value: 0 },
    activity: { value: new Float32Array(14) },
    travel: { value: 0 },
    contextGain: { value: 1 },
  };
  const params = { uniforms, vertexShader: vertex, fragmentShader: fragment, side: T.DoubleSide };
  const defines = lite ? { LITE: 1 } : {};
  if (id === 'white') defines.WHITE_SURFACE = 1;
  const material = new T.ShaderMaterial({ ...params, defines });
  material.forceSinglePass = true;
  const prepass = new T.ShaderMaterial({
    ...params,
    defines: { DEPTH_ONLY: 1 },
    transparent: true,
    colorWrite: false,
    depthWrite: true,
  });
  prepass.forceSinglePass = true;
  const mesh = new T.Mesh(geometry, material);
  const depth = new T.Mesh(geometry, prepass);
  mesh.renderOrder = 21;
  depth.renderOrder = 20;
  depth.visible = false;
  return { mesh, depth, uniforms };
}

export function applyOpacity(item, alpha, keep) {
  const { mesh, depth, uniforms } = item;
  const ghost = alpha < 0.998;
  mesh.visible = alpha > 0.002 || keep;
  depth.visible = mesh.visible && ghost;
  const m = mesh.material;
  m.transparent = ghost;
  m.depthWrite = !ghost;
  m.depthFunc = ghost ? T.EqualDepth : T.LessEqualDepth;
  uniforms.opacity.value = alpha;
  uniforms.ghost.value = ghost ? 1 : 0;
}
