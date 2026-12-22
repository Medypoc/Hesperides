/** Рисование мимо экрана. Нужно сборке для Switch: Brewser показывает холст пиксель в пиксель и плохо переносит второй контекст WebGL. */
import * as THREE from 'three';

/** Цель с теми же цветами, что на экране. Признак isXRRenderTarget просит Three.js сразу применить тонмаппинг и sRGB. */
function target(w: number, h: number): THREE.WebGLRenderTarget {
  const t = new THREE.WebGLRenderTarget(w, h, { stencilBuffer: true, depthBuffer: true, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', generateMipmaps: false }); (t as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true; return t;
}
/** Рисует сцену в уменьшенный кадр и растягивает его на холст. */
export class Upscale {
  private rt: THREE.WebGLRenderTarget | null = null; private mat = new THREE.ShaderMaterial({ uniforms: { map: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D map;varying vec2 v;void main(){gl_FragColor=vec4(texture2D(map,v).rgb,1.);}' });
  private scene = new THREE.Scene(); private cam = new THREE.Camera();
  constructor() { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); q.frustumCulled = false; this.scene.add(q); }
  size(w: number, h: number, k: number) { this.rt?.dispose(); this.rt = k < 1 ? target(Math.round(w * k), Math.round(h * k)) : null; }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera) {
    if (!this.rt) { r.render(scene, cam); return; } r.setRenderTarget(this.rt); r.render(scene, cam); r.setRenderTarget(null); this.mat.uniforms.map!.value = this.rt.texture; r.render(this.scene, this.cam);
  }
}
/** Снимает сцену чужим рендером на обычный двумерный холст. */
export class Snapshot {
  private rt: THREE.WebGLRenderTarget | null = null;
  take(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera, cv: HTMLCanvasElement, w: number, h: number) {
    if (!this.rt || this.rt.width !== w || this.rt.height !== h) { this.rt?.dispose(); this.rt = target(w, h); }
    const buf = new Uint8Array(w * h * 4); r.setRenderTarget(this.rt); r.render(scene, cam); r.readRenderTargetPixels(this.rt, 0, 0, w, h, buf); r.setRenderTarget(null);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const x = cv.getContext('2d')!, im = x.createImageData(w, h);
    for (let y = 0; y < h; y++) im.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; x.putImageData(im, 0, 0);
  }
}
