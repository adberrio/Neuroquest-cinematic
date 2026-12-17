import * as T from '../../vendor/three.module.js';
import { surfacePair } from '../core/lighting.js';

// Keep V2's mesh attributes and depth prepass. On the film stage the key
// and rim are fixed in the room. They don't swivel with the visitor.
const vertex = `
attribute vec2 shading;
varying vec2 baked;
varying vec3 p, world, n;
void main(){
  p=position;
  baked=shading;
  n=normalize(mat3(modelMatrix)*normal);
  world=(modelMatrix*vec4(position,1.)).xyz;
  vec4 eye=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*eye;
}`;
const fragment = `
precision highp sampler3D;
uniform sampler3D grain;
uniform float opacity,travel,reveal;
uniform vec2 activity[7];
uniform vec3 pigment;
varying vec2 baked;
varying vec3 p,world,n;
void main(){
  vec3 eye=normalize(cameraPosition-world);
  float fine=texture(grain,p*.093).r-.5;
  float medium=texture(grain,p*.0118).r-.5;
  vec3 normal=normalize(n+vec3(fine,-.71*medium,.44*fine)*.091);
  float facing=clamp(dot(normal,eye),0.,1.);
  float edge=pow(1.-facing,2.4);
  float cavity=clamp(baked.x+.16*(baked.y-.5),0.,1.);
  float ao=.092+.908*pow(cavity,.93);
  vec3 key=normalize(vec3(-.66,.82,.29));
  float mainLight=clamp((dot(normal,key)+.34)*.762,0.,1.);
  float rim=max(0.,dot(normal,normalize(vec3(.84,.15,-.38))));
  float top=max(0.,dot(normal,normalize(vec3(-.46,.73,-.72))));
  float chin=max(0.,dot(normal,normalize(vec3(-.33,-.91,-.2))));
  float glint=pow(max(dot(normal,normalize(eye+key)),0.),18.);
  vec3 base=pigment*(1.+.09*medium+.043*fine);
  float light=.12+.1*facing+.83*mainLight*mainLight;
  vec3 color=mix(vec3(.037,.023,.02),
     base*(vec3(1.015,.78,.62)+vec3(.018,.20,.29)*mainLight)*light,ao);
  color+=vec3(.59,.45,.31)*top*top*ao;
  color+=vec3(.25,.12,.078)*chin*chin*ao;
  color+=vec3(.27,.49,.64)*rim*rim*ao;
  color+=vec3(.14,.16,.164)*edge*ao;
  color+=vec3(.33,.3,.24)*glint*ao;
  color+=vec3(.026,.033,.043)*(.35+.65*ao);
  // Selective window in the posterior shell. Reveal the two real inner
  // interfaces in neutral gray, without turning a whole tissue into a peak.
  float window=1.-smoothstep(.45,1.16,length((p-vec3(24.,43.,74.))/vec3(65.,50.,58.)));
  #ifdef INNER
    color=mix(color,vec3(.52,.56,.57)*(.21+.75*ao)*(.49+.5*facing),.65);
    float alpha=window*reveal*.82;
  #else
    vec2 a=activity[1];
    float wave=.62+.38*cos(dot(p,vec3(.08,.061,.042))-travel*2.55);
    color+=vec3(.36,.077,.092)*a.y*(.42+ao);
    color+=vec3(.44,.287,.098)*a.x*ao*(.4+wave);
    float ghost=clamp(.35+.46*edge+.13*ao-.29*window,.08,.92);
    float alpha=mix(1.,ghost,reveal);
    color+=vec3(.098,.155,.184)*edge*reveal;
  #endif
  gl_FragColor=vec4(color,alpha);
}`;

export function specimenPair(part, key, lite, grain) {
  const inner = key === 'white';
  const pair = surfacePair(part.geometry, key, lite);
  pair.uniforms.grain = grain;
  pair.uniforms.reveal = { value: 0 };
  const material = pair.mesh.material;
  material.vertexShader = vertex;
  material.fragmentShader = fragment;
  material.side = T.FrontSide;
  pair.depth.material.side = T.FrontSide;
  if (inner) {
    material.defines.INNER = 1;
    material.transparent = true;
    pair.mesh.renderOrder = 10;
    pair.mesh.visible = false;
  }
  return pair;
}
