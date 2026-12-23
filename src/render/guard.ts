/** Облик стража: каменные плиты на бронзовых костях, корни вместо жил и один горящий глаз. */
import * as THREE from 'three';
import { Builder } from './build';
import type { Guard } from '../sim/guard';
import { lerp } from '../sim/math';

const ROCK = 0x6f746c, DARK = 0x4c514c, MOSSY = 0x5d6a44, BRONZE = 0x8a6a34, ROOT = 0x4a3a28, EYE = 0xffd257;
const HIP = 13;
function torso(): THREE.Mesh {
  const b = new Builder().box(7.5, 6.5, 5, 0, 5.2, 0, ROCK, 0.08).box(8.6, 2.4, 5.8, 0, 8.6, 0.2, DARK, 0.1).box(5.2, 2.2, 4.2, 0, 1.2, 0, BRONZE).box(9.4, 0.7, 6.2, 0, 9.9, 0.2, MOSSY, 0.1);
  for (let i = 0; i < 5; i++) b.cyl(0.22, 0.34, 7.4, (i - 2) * 1.5, 5, 2.62, ROOT, 5, 0.06, 0, (i - 2) * 0.09); for (const s of [-1, 1]) b.ball(1.9, s * 5, 8.4, 0, ROCK, 1, 0.9, 1).box(1.3, 0.9, 6, s * 3, 3.4, 0.2, BRONZE);
  // Голова низко посажена, на темени растут сосны.
  b.box(3.6, 3.2, 3.6, 0, 11.6, 1.6, ROCK).box(4.1, 0.9, 4, 0, 13.3, 1.5, MOSSY).box(3, 0.5, 0.4, 0, 12.6, 3.5, DARK).cyl(1, 1, 0.4, 0, 11.7, 3.45, BRONZE, 9, Math.PI / 2);
  for (const [x, z, h] of [[-3, -1, 3.4], [2.8, -1.6, 2.6], [0.4, -2.2, 4]] as const) b.cyl(0.16, 0.24, h, x, 10 + h / 2, z, ROOT, 5).cone(1.1, h * 0.8, x, 10.6 + h * 0.8, z, 0x8f8038, 6); return b.mesh();
}
const leg = () => new Builder().box(2.3, 6.8, 2.6, 0, -3.2, 0.2, ROCK, -0.12).ball(1.5, 0, -6.6, 0.7, BRONZE).box(1.9, 6, 2.1, 0, -9.4, 0.3, DARK, 0.1).box(3.4, 1.4, 4.4, 0, -12.4, 0.8, ROCK).cyl(0.2, 0.3, 12, 1.1, -6, -0.6, ROOT, 5).mesh();
const arm = () => new Builder().box(1.9, 6.4, 2, 0, -3, 0, ROCK).ball(1.2, 0, -6.3, 0, BRONZE).box(1.7, 6.6, 1.9, 0, -9.4, 0.5, DARK, -0.12).box(2.6, 1.8, 2.6, 0, -13.2, 0.9, ROCK).mesh();

export class GuardView {
  root = new THREE.Group(); private body = new THREE.Group(); private legs = [leg(), leg()]; private arms = [arm(), arm()]; private eye = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 8), new THREE.MeshBasicMaterial({ color: EYE, fog: false })); private lamp = new THREE.PointLight(EYE, 260, 60, 1.6); private age = 0;
  constructor() {
    this.body.add(torso()); this.body.position.y = HIP; this.eye.position.set(0, 11.7, 3.7); this.lamp.position.set(0, 11, 6); this.body.add(this.eye, this.lamp);
    this.legs.forEach((m, i) => { m.position.set(i ? 2.4 : -2.4, 0.4, 0); this.body.add(m); }); this.arms.forEach((m, i) => { m.position.set(i ? 5.6 : -5.6, 8.4, 0.3); this.body.add(m); }); this.root.add(this.body);
  }
  sync(g: Guard, a: number, dt: number) {
    this.age += dt; this.root.visible = true; this.root.position.set(lerp(g.prev.x, g.pos.x, a), lerp(g.prev.y, g.pos.y, a), lerp(g.prev.z, g.pos.z, a)); this.root.rotation.y = g.yaw;
    const s = Math.sin(g.gait); this.legs[0]!.rotation.x = s * 0.42; this.legs[1]!.rotation.x = -s * 0.42; this.arms[0]!.rotation.x = -s * 0.3; this.arms[1]!.rotation.x = s * 0.3; this.body.position.y = HIP - Math.abs(s) * 0.7; this.body.rotation.z = Math.cos(g.gait) * 0.035; this.lamp.intensity = 220 + Math.sin(this.age * 5) * 50;
  }
}
