/** Сценки у дороги, тайники, насосы и дождь. */
import * as THREE from 'three';
import { Builder } from './build';
import { C } from './palette';

/** Человечек: рост около двух метров, руку можно поднять. */
function man(b: Builder, x: number, z: number, coat: number, hat: number, wave = false) {
  b.box(0.24, 0.8, 0.26, x - 0.15, 0.4, z, 0x33302e).box(0.24, 0.8, 0.26, x + 0.15, 0.4, z, 0x33302e).box(0.68, 0.85, 0.4, x, 1.2, z, coat).ball(0.24, x, 1.85, z, 0xd3a07c).cyl(0.36, 0.36, 0.06, x, 2.02, z, hat, 9).cyl(0.2, 0.24, 0.24, x, 2.15, z, hat, 8);
  return b.box(0.18, 0.75, 0.2, x - 0.42, 1.2, z, coat, 0, 0, -0.12).box(0.18, 0.75, 0.2, x + (wave ? 0.5 : 0.42), wave ? 1.85 : 1.2, z, coat, 0, 0, wave ? -0.4 : 0.12);
}
export function sceneModel(look: string): Builder {
  const b = new Builder();
  if (look === 'people') return man(b, 0, 0, 0x5a6a5c, C.wood, true).box(0.9, 0.6, 0.35, 1.1, 0.3, 0.1, 0x7c4632).box(0.94, 0.08, 0.39, 1.1, 0.42, 0.1, C.brass).cyl(0.04, 0.04, 1.6, -1.1, 0.8, 0.1, C.wood, 4, 0.2).cyl(0.04, 0.04, 1.6, -1.1, 0.8, 0.1, C.wood, 4, -0.2);
  if (look === 'cart') { man(b, 1.9, 0, 0x8a2f3a, 0x1f1a18); b.box(2.2, 0.7, 1.3, 0, 0.95, 0, C.wood).box(2.3, 0.1, 1.4, 0, 1.33, 0, C.brass); for (const s of [-1, 1]) b.cyl(0.55, 0.55, 0.12, s * 0.5, 0.55, 0.78, 0x4a3a2c, 10, X).cyl(0.55, 0.55, 0.12, s * 0.5, 0.55, -0.78, 0x4a3a2c, 10, X); b.cyl(0.05, 0.05, 2.4, 0, 2.2, 0, C.wood, 5).cone(1.7, 0.7, 0, 3.5, 0, 0xb3402a, 8).cone(1.2, 0.5, 0, 3.7, 0, C.bone, 8); for (const [x, c] of [[-0.7, 0x5b8a94], [-0.1, 0xc9a15c], [0.6, 0xb0603c]] as const) b.box(0.45, 0.4, 0.5, x, 1.58, 0, c, 0, x); return b; }
  if (look === 'barrier') { for (const x of [-3, -1.8, 1.8, 3]) b.cyl(0.42, 0.42, 1.1, x, 0.55, 0, x > 0 ? 0xb3402a : 0x5b8a94, 9).cyl(0.45, 0.45, 0.1, x, 0.75, 0, C.iron, 9); b.box(7, 0.2, 0.25, 0, 1.25, 0, C.bone).box(1, 0.21, 0.26, -1.2, 1.25, 0, 0xb3402a).box(1, 0.21, 0.26, 1.2, 1.25, 0, 0xb3402a); return man(b, 4.6, 0.4, 0x6b5a2a, C.brass, true); }
  if (look === 'crate') return b.box(1.5, 1.1, 1.1, 0, 0.55, 0, 0xc9a15c, 0, 0.3).box(1.54, 0.14, 1.14, 0, 0.3, 0, C.wood, 0, 0.3).box(1.54, 0.14, 1.14, 0, 0.85, 0, C.wood, 0, 0.3).box(0.5, 0.4, 1.16, 0, 0.58, 0, C.company, 0, 0.3);
  if (look === 'bear') { b.ball(1, 0, 1, 0, 0x5a3c28, 1, 1.1, 0.9, 1).ball(0.6, 0, 2.3, 0.25, 0x5a3c28, 1, 1, 1, 1).box(0.4, 0.32, 0.4, 0, 2.15, 0.8, 0x8a6a4a).ball(0.09, 0, 2.28, 1.02, 0x1a1614); for (const s of [-1, 1]) b.ball(0.2, s * 0.42, 2.8, 0.1, 0x4a3020).ball(0.36, s * 0.6, 0.35, 0.7, 0x4a3020, 1, 1, 1.4).ball(0.28, s * 0.95, 1.25, 0.4, 0x4a3020, 1, 1.8, 1).ball(0.05, s * 0.2, 2.45, 0.78, 0x1a1614).box(0.55, 1.1, 0.1, s * 0.42, 1.15, 0.82, 0xb3402a, -0.15, s * -0.3); return b.ball(0.07, 0, 1.3, 0.98, C.brass).ball(0.07, 0, 0.95, 0.98, C.brass); }
  if (look === 'camp') { for (let i = 0; i < 6; i++) b.cyl(0.1, 0.1, 1.3, Math.cos(i) * 0.25, 0.35, Math.sin(i) * 0.25, 0x4a3324, 5, 0.9 * Math.cos(i * 1.05), 0, 0.9 * Math.sin(i * 1.05)); b.cone(0.4, 1.1, 0, 0.8, 0, 0xff9a3a, 6).cone(0.22, 0.8, 0.1, 0.8, 0.1, 0xffe08a, 5); man(b, -2, 0.6, 0x5a4a2a, 0x3a2a1a); man(b, 1.8, 1.2, 0x4a5a4c, 0x5a4a30); for (let i = 0; i < 7; i++) b.cyl(0.06, 0.06, 2, 3 + i * 0.32, 1, -2, C.iron, 5).cyl(0.06, 0.06, 2, 3 + i * 0.32, 1, -4, C.iron, 5); return b.box(2.2, 0.12, 2.2, 4, 2.05, -3, C.iron).box(2.2, 0.12, 2.2, 4, 0.06, -3, C.wood); }
  if (look === 'cache') { for (const [x, y, z, r] of [[0, 0.2, 0, 0.6], [0.6, 0.15, 0.3, 0.42], [-0.5, 0.15, 0.4, 0.4], [0.1, 0.15, -0.6, 0.45], [0.05, 0.65, 0.05, 0.38], [0, 1, 0, 0.24]] as const) b.ball(r, x, y, z, y > 0.5 ? 0x9a9a8c : 0x7a807b, 1, 0.75, 1); return b.cyl(0.04, 0.05, 1.5, 0.3, 0.9, 0.2, C.wood, 4, 0.1, 0, -0.15).box(0.5, 0.22, 0.03, 0.55, 1.5, 0.22, 0xa24a34, 0, 0.3); }
  // Насос: рама, маховик и труба. Под ним жила или лужа.
  const oil = look === 'oil'; if (oil) b.cyl(2.6, 2.8, 0.08, 0, 0.05, 0, 0x1a1715, 11).cyl(1.4, 1.5, 0.08, 2.2, 0.05, 1.4, 0x1a1715, 9); else for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 1.6 + (i % 3) * 0.6; b.ball(0.5 + (i % 3) * 0.2, Math.cos(a) * r, 0.2, Math.sin(a) * r, i % 2 ? 0xc0714a : 0x6a7a62, 1, 0.8, 1); }
  for (const [x, z] of [[-0.9, -0.7], [0.9, -0.7], [-0.9, 0.7], [0.9, 0.7]] as const) b.box(0.16, 3, 0.16, x * 0.75, 1.5, z * 0.75, C.wood, z * -0.16, 0, x * 0.16);
  return b.box(1.6, 0.16, 1.4, 0, 2.6, 0, C.wood).cyl(0.7, 0.7, 0.14, 0, 1.6, 0.75, 0xb3402a, 12, X).cyl(0.14, 0.14, 0.4, 0, 1.6, 0.8, C.brass, 7, X).cyl(0.18, 0.18, 1.5, 0.75, 2.9, 0, 0x2c2a28, 8).cyl(0.12, 0.12, 2.6, 0, 1.3, 0, C.iron, 7);
}
const X = Math.PI / 2;

/** Дождь: штрихи вокруг камеры. Рисуются одним вызовом. */
export class Rain {
  mesh: THREE.LineSegments; private n = 700; private y = new Float32Array(this.n); private at = 0;
  constructor() {
    const p = new Float32Array(this.n * 6); for (let i = 0; i < this.n; i++) { const a = Math.random() * 6.283, r = 3 + Math.sqrt(Math.random()) * 36, x = Math.cos(a) * r, z = Math.sin(a) * r; p.set([x, 0, z, x + 0.12, 0, z], i * 6); this.y[i] = Math.random() * 26; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xc6d4d8, transparent: true, opacity: 0, depthWrite: false, fog: false })); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  step(dt: number, cam: THREE.Camera, k: number) {
    this.mesh.visible = k > 0.03; if (!this.mesh.visible) return; this.at += dt; this.mesh.position.set(cam.position.x, cam.position.y - 13, cam.position.z); (this.mesh.material as THREE.LineBasicMaterial).opacity = 0.42 * k;
    const p = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < this.n; i++) { const y = (((this.y[i]! - this.at * (30 + (i % 5) * 3)) % 26) + 26) % 26; p.setY(i * 2, y); p.setY(i * 2 + 1, y + 0.9); } p.needsUpdate = true;
  }
}
