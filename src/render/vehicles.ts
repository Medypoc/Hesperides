/** Облик машин. Каждое улучшение и каждый ящик груза видно на модели. */
import * as THREE from 'three';
import { Builder } from './build';
import { C } from './palette';
import { VEHICLES, type GunId, type VehicleKind } from '../sim/data';
import type { VehicleState } from '../sim/state';
import type { Faction, Vehicle } from '../sim/vehicle';

export interface Look { kind: VehicleKind; upgrades: VehicleState['upgrades']; kit: VehicleState['kit']; guns: GunId[]; cargo: string[]; faction: Faction }
const LIGHT = new Set<VehicleKind>(['light', 'jackal', 'miner', 'farmer', 'digger']);
const PAINT: Record<Faction, [number, number]> = { player: [C.mustard, C.mustardDark], bandits: [C.rust, C.rustDark], company: [C.company, C.companyDark], british: [0x8f8a5a, 0x5f5c3c], prospectors: [0x8c6a48, 0x5f8a7c], civil: [0xc9c2ae, 0x6f8a6a] };

function wheelGeo(r: number, w: number) {
  const b = new Builder().cyl(r, r, w, 0, 0, 0, C.tyre, 10, 0, 0, Math.PI / 2).cyl(r * 0.58, r * 0.58, w + 0.05, 0, 0, 0, C.brass, 6, 0, 0, Math.PI / 2);
  return b.box(w + 0.09, r * 1.0, 0.09, 0, 0, 0, C.dark).box(w + 0.09, 0.09, r * 1.0, 0, 0, 0, C.dark).geo();
}
function gunMesh(g: GunId) {
  const b = new Builder().cyl(0.4, 0.5, 0.26, 0, -0.18, 0, C.iron, 8);
  if (g === 'mg') b.box(0.34, 0.3, 0.7, 0, 0.05, 0.05, C.dark).cyl(0.08, 0.08, 1.2, -0.09, 0.08, 0.85, C.iron, 6, Math.PI / 2).cyl(0.08, 0.08, 1.2, 0.09, 0.08, 0.85, C.iron, 6, Math.PI / 2).box(0.8, 0.5, 0.06, 0, 0.1, 0.42, C.brass);
  else b.box(0.7, 0.55, 0.95, 0, 0.12, 0, C.iron).cyl(0.13, 0.17, 1.9, 0, 0.16, 1.2, C.dark, 8, Math.PI / 2).cyl(0.2, 0.2, 0.25, 0, 0.16, 2.1, C.brass, 8, Math.PI / 2).box(1.05, 0.75, 0.08, 0, 0.12, 0.5, C.copper);
  return b.mesh();
}

function body(l: Look): THREE.Mesh {
  const [w, h, d] = VEHICLES[l.kind].size as [number, number, number], b = new Builder(), hw = w / 2, hh = h / 2, hd = d / 2;
  const [main, dark] = PAINT[l.faction];
  const u = l.upgrades;
  b.box(w * 0.72, 0.2, d * 0.98, 0, -hh + 0.12, 0, C.dark);
  if (LIGHT.has(l.kind)) {
    const er = 0.33 + u.engine * 0.07;
    b.cyl(er, er, d * 0.36, 0, -hh + 0.62, hd * 0.6, C.copper, 8, Math.PI / 2).cyl(er + 0.05, er + 0.05, 0.12, 0, -hh + 0.62, hd * 0.95, C.brass, 8, Math.PI / 2);
    b.box(w * 0.8, 0.45, d * 0.34, 0, -hh + 0.42, hd * 0.56, main);
    b.box(w * 0.92, 0.6, d * 0.24, 0, -hh + 0.5, 0.05, main).box(w * 0.84, 0.42, 0.07, 0, -hh + 1.0, d * 0.14, C.glass, -0.28);
    b.box(w * 0.88, 0.1, d * 0.24, 0, -hh + 1.42, -0.12, dark).box(0.07, 0.6, 0.07, hw * 0.78, -hh + 1.1, -0.5, dark).box(0.07, 0.6, 0.07, -hw * 0.78, -hh + 1.1, -0.5, dark);
    b.box(w * 0.92, 0.12, d * 0.36, 0, -hh + 0.35, -hd * 0.62, C.wood).box(0.08, 0.36, d * 0.36, hw * 0.88, -hh + 0.55, -hd * 0.62, dark).box(0.08, 0.36, d * 0.36, -hw * 0.88, -hh + 0.55, -hd * 0.62, dark);
    for (let i = 0; i <= u.engine; i++) b.cyl(0.08, 0.1, 0.9 + u.engine * 0.15, hw * 0.55 - i * 0.28, -hh + 1.15, hd * 0.36, C.iron, 6);
    for (const s of [-1, 1]) b.box(0.3, 0.1, 0.95, s * hw * 0.98, -hh + 0.55, hd * 0.62, dark).box(0.3, 0.1, 0.95, s * hw * 0.98, -hh + 0.55, -hd * 0.62, dark).cyl(0.15, 0.13, 0.16, s * hw * 0.6, -hh + 0.75, hd * 1.0, C.bone, 8, Math.PI / 2);
  } else {
    const er = 0.5 + u.engine * 0.09;
    b.cyl(er, er, d * 0.3, 0, -hh + 1.0, hd * 0.7, C.copper, 10, Math.PI / 2).cyl(er + 0.06, er + 0.06, 0.14, 0, -hh + 1.0, hd * 0.98, C.brass, 10, Math.PI / 2).cyl(er + 0.05, er + 0.05, 0.1, 0, -hh + 1.0, hd * 0.6, C.brass, 10, Math.PI / 2);
    b.box(w * 0.9, 0.5, d * 0.34, 0, -hh + 0.42, hd * 0.66, main);
    b.box(w * 0.94, 1.25, d * 0.22, 0, -hh + 1.0, hd * 0.16, main).box(w * 0.8, 0.42, 0.08, 0, -hh + 1.42, hd * 0.16 + d * 0.115, C.glass).box(w, 0.12, d * 0.25, 0, -hh + 1.68, hd * 0.16, dark);
    b.box(w * 0.98, 0.14, d * 0.5, 0, -hh + 0.55, -hd * 0.5, C.wood).box(0.1, 0.55, d * 0.5, hw * 0.96, -hh + 0.85, -hd * 0.5, main).box(0.1, 0.55, d * 0.5, -hw * 0.96, -hh + 0.85, -hd * 0.5, main).box(w * 0.98, 0.55, 0.1, 0, -hh + 0.85, -hd * 0.99, dark);
    for (let i = 0; i <= u.engine; i++) for (const s of [-1, 1]) b.cyl(0.11, 0.13, 1.5 + u.engine * 0.2, s * (hw * 0.86), -hh + 1.45, hd * 0.42 + i * 0.32, C.iron, 6).cyl(0.16, 0.12, 0.16, s * (hw * 0.86), -hh + 2.2 + u.engine * 0.1, hd * 0.42 + i * 0.32, C.brass, 6);
    for (const s of [-1, 1]) b.box(0.4, 0.12, 1.4, s * hw, -hh + 0.75, hd * 0.66, dark).box(0.4, 0.12, 1.4, s * hw, -hh + 0.75, -hd * 0.66, dark).cyl(0.2, 0.16, 0.2, s * hw * 0.66, -hh + 0.62, hd * 1.02, C.bone, 8, Math.PI / 2);
    b.box(w * 0.98, 0.24, 0.2, 0, -hh + 0.22, hd * 1.01, C.iron);
  }
  const plate = (n: number) => 0.09 + n * 0.07;
  if (u.front) { b.box(w * 1.04, 0.62, plate(u.front), 0, -hh + 0.45, hd + 0.14, C.iron, 0.28); if (u.front > 1) for (const x of [-0.6, 0, 0.6]) b.cone(0.14, 0.5, x * hw, -hh + 0.4, hd + 0.45, C.brass, 5, Math.PI / 2); }
  if (u.side) for (const s of [-1, 1]) b.box(plate(u.side), 0.55 + u.side * 0.14, d * 0.36, s * (hw + 0.12), -hh + 0.75, -0.05, C.iron, 0, 0, s * 0.1);
  if (u.rear) b.box(w * 0.98, 0.5 + u.rear * 0.14, plate(u.rear), 0, -hh + 0.65, -hd - 0.12, C.iron, -0.14);
  if (l.kit === 'tank') b.cyl(0.24, 0.24, w * 0.9, 0, -hh + 1.05, -hd * 0.28, C.copper, 8, 0, 0, Math.PI / 2);
  if (l.kit === 'rack') b.box(w * 0.8, 0.07, d * 0.24, 0, hh + 0.25, LIGHT.has(l.kind) ? -0.1 : hd * 0.16, C.brass);
  // Приметы соперников: силуэт читается раньше, чем подпись.
  if (l.kind === 'jackal') for (const s of [-1, 1]) b.cone(0.12, 0.9, s * hw * 0.7, -hh + 0.5, hd + 0.35, C.bone, 5, Math.PI / 2).cone(0.1, 0.6, s * (hw + 0.2), -hh + 0.6, 0, C.bone, 5, 0, 0, -s * Math.PI / 2);
  if (l.kind === 'bull') { b.box(w * 1.25, 1.1, 0.35, 0, -hh + 0.75, hd + 0.3, C.iron, 0.15); for (const s of [-1, 1]) b.cone(0.22, 1.3, s * hw * 1.05, -hh + 1.45, hd + 0.75, C.bone, 6, Math.PI / 2 - 0.3); b.ball(0.45, 0, -hh + 1.0, -hd - 0.1, C.apple, 1, 1, 0.6); }
  if (l.kind === 'miner') for (let i = 0; i < 3; i++) b.cyl(0.3, 0.3, 0.2, (i - 1) * 0.6, -hh + 1.0, -hd * 0.75, C.dark, 8).cyl(0.1, 0.1, 0.12, (i - 1) * 0.6, -hh + 1.15, -hd * 0.75, C.rust, 6);
  if (l.faction === 'british') b.box(0.06, 0.6, 1, hw * 0.7, hh + 1.2, -hd * 0.8, 0xb3402a).cyl(0.04, 0.04, 1.8, hw * 0.7, hh + 0.6, -hd * 0.6, C.wood, 4).box(w * 0.3, 0.05, 0.9, 0, -hh + 1.76, hd * 0.16, 0xb3402a);
  if (l.kind === 'digger') b.cyl(0.12, 0.28, 1.5, 0, -hh + 1.5, -hd * 0.3, C.copper, 6, 0.9).box(0.1, 0.1, 1.6, 0.5, -hh + 1.3, -hd * 0.4, C.wood, 0.3);
  if (l.kind === 'farmer') b.cyl(0.35, 0.35, w * 0.7, 0, -hh + 0.8, -hd * 0.65, 0xcaa84c, 8, 0, 0, Math.PI / 2);
  const wide = LIGHT.has(l.kind) ? 3 : 3, size = LIGHT.has(l.kind) ? 0.42 : 0.62;
  l.cargo.slice(0, LIGHT.has(l.kind) ? 9 : 18).forEach((c, i) => {
    const row = Math.floor(i / wide) % (LIGHT.has(l.kind) ? 3 : 3), layer = Math.floor(i / (wide * 3));
    b.box(size, size * 0.8, size, ((i % wide) - 1) * size * 1.12, -hh + (LIGHT.has(l.kind) ? 0.6 : 0.88) + layer * size * 0.84, -hd * (LIGHT.has(l.kind) ? 0.4 : 0.22) - row * size * 1.1, new THREE.Color(c).getHex());
  });
  return b.mesh();
}

export class VehicleView {
  root = new THREE.Group(); wheels: THREE.Mesh[] = []; guns: THREE.Mesh[] = []; spin = 0; flag: THREE.Mesh | null = null; key = ''; age = 0;
  private bodyMesh: THREE.Mesh;
  constructor(public v: Vehicle | null, public look: Look) {
    this.bodyMesh = body(look); this.root.add(this.bodyMesh);
    const s = VEHICLES[look.kind], g = wheelGeo(s.wheelRadius, LIGHT.has(look.kind) ? 0.28 : 0.42);
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(g, this.bodyMesh.material); m.castShadow = true; m.position.set((i % 2 ? -1 : 1) * s.track, -s.size[1]! / 2 - 0.1, (i < 2 ? 1 : -1) * s.wheelbase); m.rotation.order = 'YXZ'; this.root.add(m); this.wheels.push(m); }
    look.guns.forEach((k, i) => { const m = gunMesh(k); const at = v?.gunMount(i) ?? { x: 0, y: s.size[1]! / 2 + 0.55, z: i ? -s.size[2]! * 0.31 : s.guns > 1 ? 0.35 : -0.25 }; m.position.set(at.x, at.y, at.z); this.root.add(m); this.guns.push(m); });
  }
  sync(a: number, dt: number) {
    const v = this.v!; this.age += dt;
    this.root.position.set(v.prevPos.x + (v.pos.x - v.prevPos.x) * a, v.prevPos.y + (v.pos.y - v.prevPos.y) * a, v.prevPos.z + (v.pos.z - v.prevPos.z) * a);
    qa.set(v.prevRot.x, v.prevRot.y, v.prevRot.z, v.prevRot.w); qb.set(v.rot.x, v.rot.y, v.rot.z, v.rot.w); this.root.quaternion.slerpQuaternions(qa, qb, a);
    this.spin += (v.speed / v.spec.wheelRadius) * dt;
    const broken = v.state.parts;
    for (let i = 0; i < 4; i++) {
      const w = v.wheel(i), m = this.wheels[i]!, worn = (i % 2 ? broken.wheelR : broken.wheelL) < 0.4;
      m.position.set(w.x, w.y, w.z); m.rotation.set(this.spin, i < 2 ? v.steer : 0, worn ? (i % 2 ? -0.22 : 0.22) : 0);
    }
    for (const g of this.guns) { g.rotation.y = v.turret; g.rotation.x = broken.gun <= 0.12 ? 0.35 : 0; }
    this.bodyMesh.position.y = Math.sin(this.age * 41) * 0.012;
    if (v.surrendered && !this.flag) { this.flag = new Builder().cyl(0.04, 0.04, 2.2, 0, 1.6, 0, C.wood, 5).box(0.05, 0.7, 1, 0, 2.3, 0.5, 0xffffff).mesh(); this.root.add(this.flag); }
    if (this.flag) this.flag.visible = v.surrendered;
  }
  dispose() { this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
