import * as T from '../../vendor/three.module.js';

// Cubic B-spline reconstruction from four hardware-bilinear samples.
// This smooths the appearance of boundaries while preserving the source
// voxels for picking. The grayscale option uses the original linear sample.
export function cutMaterial() {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      territoryMap: { value: null },
      activity: { value: new Float32Array(14) },
      image: { value: null },
      size: { value: new T.Vector2() },
      gray: { value: false },
      contextGain: { value: 1 },
    },
    vertexShader: `varying vec2 xy;
      void main(){xy=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform sampler2D image;
      uniform sampler2D territoryMap;
      uniform vec2 activity[7];
      uniform vec2 size;
      uniform bool gray;
      uniform float contextGain;
      varying vec2 xy;
      vec4 cubic(vec2 uv){
        vec2 p=uv*size-.5;
        vec2 i=floor(p);
        vec2 f=p-i,g=1.-f;
        vec2 a=g*g*g/6., b=(4.-6.*f*f+3.*f*f*f)/6.;
        vec2 c=(4.-6.*g*g+3.*g*g*g)/6.,d=f*f*f/6.;
        vec2 w=a+b;
        vec2 lo=(i-.5+b/w)/size,hi=(i+1.5+d/(c+d))/size;
        vec4 top=mix(texture2D(image,vec2(hi.x,lo.y)),texture2D(image,lo),w.x);
        vec4 bottom=mix(texture2D(image,hi),texture2D(image,vec2(lo.x,hi.y)),w.x);
        return mix(bottom,top,w.y);
      }
      void main(){
        vec4 t=texture2D(image,xy);
        if(gray){
          if(t.a<.5)discard;
          gl_FragColor=vec4(t.rgb,1.);
          return;
        }
        vec4 smoothColor=cubic(xy);
        if(smoothColor.a<.44)discard;
        vec3 color=mix(smoothColor.rgb,t.rgb,.13);
        // Narrow contact shading on the sampled tissue interfaces, plus
        // small display dither. Neither changes label IDs or outlines.
        vec2 h=vec2(.72,0.)/size;
        vec2 v=vec2(0.,.72)/size;
        vec3 grad=texture2D(image,xy-h-v).rgb-texture2D(image,xy+h+v).rgb;
        float edge=clamp(dot(grad,vec3(.35,.48,.17)),-.56,.56);
        float delta=length(grad);
        float noise=fract(52.982*fract(dot(floor(xy*size*7.),vec2(.06711,.00583))))-.5;
        color*=1.-.105*delta+.12*edge+.048*noise;
        vec2 territory=texture2D(territoryMap,xy).rg;
        int region=int(territory.r*255.+.5);
        // A selected literature parcel keeps its original contrast.
        vec2 model=activity[region]*mix(contextGain,1.,territory.g);
        color=mix(color,vec3(.98,.27,.32),clamp(model.y*.75,0.,.8));
        color=mix(color,vec3(1.,.72,.22),model.x*.78);
        gl_FragColor=vec4(color,1.);
      }`,
  });
}
