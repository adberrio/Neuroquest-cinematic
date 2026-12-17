import * as T from '../../vendor/three.module.js';
import { rad } from '../core/anatomy.js';

const DISTANCE = 2.45; // metres, zero parallax at the controls and brain centre
const FOV = 72;

export class ViewerRig {
  constructor(display, atlas) {
    this.display = display;
    this.atlas = atlas;
    this.camera = new T.PerspectiveCamera(FOV, 1, 0.075, 34);
    this.camera.focus = DISTANCE;
    this.pair = new T.StereoCamera();
    this.pair.eyeSep = 0.063;
    // The perspective camera already uses half the screen in stereo.
    this.pair.aspect = 1;
    this.ray = new T.Raycaster();
    this.height = 2 * DISTANCE * Math.tan(FOV * rad * 0.5);
    this.distance = DISTANCE;
    this.magnification = 1;
    const sphere = new T.SphereGeometry(22, 32, 20);
    const bg = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec3 dir;
        void main(){
          dir=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `varying vec3 dir;
        void main(){
          vec3 v=normalize(dir);
          float pool=pow(max(0.,dot(v,normalize(vec3(-.12,.16,-1.)))),8.);
          float horizon=exp(-abs(v.y+.25)*7.);
          gl_FragColor=vec4(vec3(.036,.032,.029)+pool*vec3(.089,.072,.053)+
              vec3(.016,.013,.01)*horizon,1.);
        }`,
    });
    const ambient = new T.Mesh(sphere, bg);
    ambient.renderOrder = -10;
    display.scene.add(ambient, atlas.root);
  }
  size(session, split) {
    this.display.size();
    const { w, h } = this.display;
    this.split = split;
    this.session = session;
    const eyeWidth = split ? w / 2 : w;
    this.width = (this.height * eyeWidth) / h;
    const camera = this.camera;
    camera.aspect = eyeWidth / h;
    camera.updateProjectionMatrix();
    if (!session) camera.quaternion.identity();
    this.fit();
  }
  fit() {
    const { width: w, height: h, atlas: a } = this;
    const root = a.root;
    if (!this.session) {
      const portrait = w < h;
      const scale = Math.min(
        (w * (portrait ? 0.81 : 0.355)) / 180,
        (h * (portrait ? 0.35 : 0.62)) / 162,
      );
      root.scale.setScalar(scale);
      root.position.set(portrait ? 0 : w * 0.228, portrait ? h * 0.234 : 0, -DISTANCE);
      return;
    }
    let scale = Math.min((w * 0.68) / 185, (h * 0.442) / 162);
    if (a.state.isolated) {
      const b = a.bounds(true);
      if (!b.isEmpty())
        scale = Math.min(
          scale * 3.1,
          Math.min(w * 0.605, h * 0.365) / Math.max(22, b.getSize(new T.Vector3()).length()),
        );
    }
    root.scale.setScalar(scale * this.magnification);
    root.position.set(0, -h * 0.022, -DISTANCE);
  }
  matrices() {
    this.camera.updateMatrixWorld(true);
    if (this.split) {
      this.pair.update(this.camera);
      // StereoCamera updates the forward transforms. Guide projection also
      // needs the inverse for each eye before the first draw after a turn.
      for (const eye of [this.pair.cameraL, this.pair.cameraR])
        eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    }
    this.display.scene.updateMatrixWorld(true);
  }
  rayAt(x, y) {
    this.matrices();
    const { w, h } = this.display;
    if (x === undefined) {
      this.ray.setFromCamera(new T.Vector2(0, 0), this.camera);
    } else {
      const eye = this.split ? (x < w / 2 ? this.pair.cameraL : this.pair.cameraR) : this.camera;
      if (this.split) {
        // StereoCamera updates projectionMatrix, but does not update its inverse.
        eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
      }
      const width = this.split ? w / 2 : w;
      this.ray.setFromCamera(new T.Vector2((2 * (x % width)) / width - 1, 1 - (2 * y) / h), eye);
    }
    return this.ray;
  }
  render(t) {
    const { renderer: r, w, h, scene } = this.display;
    this.display.frame(t);
    this.matrices();
    if (!this.split) {
      r.setScissorTest(false);
      r.setViewport(0, 0, w, h);
      r.render(scene, this.camera);
      return;
    }
    r.setScissorTest(true);
    for (const [i, eye] of [this.pair.cameraL, this.pair.cameraR].entries()) {
      r.setScissor((i * w) / 2, 0, w / 2, h);
      r.setViewport((i * w) / 2, 0, w / 2, h);
      r.render(scene, eye);
    }
    r.setScissorTest(false);
  }
}
