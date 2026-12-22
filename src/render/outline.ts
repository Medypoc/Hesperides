/** Красный контур машины под прицелом: маска в трафарет, потом восемь копий со сдвигом на пару пикселей вокруг неё. */
import * as THREE from 'three';

const mask = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp });
const size = { value: new THREE.Vector2(0.004, 0.007) };
const rims = Array.from({ length: 8 }, (_, i) => {
  const m = new THREE.ShaderMaterial({
    uniforms: { size, way: { value: new THREE.Vector2(Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'uniform vec2 size,way;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.xy+=way*size*gl_Position.w;}', fragmentShader: 'void main(){gl_FragColor=vec4(.93,.12,.06,1.);}',
  });
  m.stencilWrite = true; m.stencilRef = 1; m.stencilFunc = THREE.NotEqualStencilFunc; return m;
});

export class Outline {
  private root: THREE.Object3D | null = null; private parts: THREE.Mesh[] = [];
  /** Обводит модель или снимает контур. px: толщина в пикселях окна. */
  set(root: THREE.Object3D | null, px = 2.6) {
    size.value.set((px * 2) / innerWidth, (px * 2) / innerHeight); if (root === this.root) return;
    for (const p of this.parts) p.removeFromParent(); this.parts = []; this.root = root; if (!root) return;
    const list: THREE.Mesh[] = []; root.traverse((o) => { if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshBasicMaterial)) list.push(o); });
    for (const o of list) for (const [i, m] of [mask, ...rims].entries()) { const c = new THREE.Mesh(o.geometry, m); c.renderOrder = i ? 901 : 900; c.castShadow = false; o.add(c); this.parts.push(c); }
  }
}
