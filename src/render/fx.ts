/** Дым, пыль, искры и трассеры одним набором инстансов. */
import { famOf, type Fam } from '../sim/data';
import * as THREE from 'three';
import { aired, airify } from './air';
import type { Game, Shot } from '../sim/game';
import type { Spill } from '../sim/field';
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; g: number; c: THREE.Color; spin: number; soft: number; hot: boolean }
const MAX = 620, SHOTS = 240, R = Math.random;
/** Толщина и длина следа у каждого орудия. */
const SHAPE: Record<Fam, [number, number]> = { mg: [0.11, 2.6], hmg: [0.19, 3.4], shotgun: [0.09, 1.1], cannon: [0.34, 1.6], rocket: [0.26, 1.5], harpoon: [0.12, 2.2], flamer: [0.02, 0.1], mine: [0, 0] };
export class Fx {
  root = new THREE.Group(); private list: P[] = []; private mesh: THREE.InstancedMesh; private glow: THREE.InstancedMesh; private puffs: THREE.InstancedMesh; private fade = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); private tracer: THREE.InstancedMesh; private rings: { m: THREE.Mesh; t: number; s: number }[] = [];
  constructor() {
    const plain = aired(new THREE.MeshLambertMaterial({ flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.12 }));
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), plain, MAX); this.mesh.frustumCulled = false; this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.tracer = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), SHOTS); this.tracer.frustumCulled = false; this.tracer.setColorAt(0, new THREE.Color(1, 1, 1));
    // Дым и пыль просвечивают: прозрачность у каждого клуба своя и тает со временем.
    const haze = new THREE.MeshLambertMaterial({ flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.1, transparent: true, depthWrite: false });
    haze.onBeforeCompile = (s) => { airify(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float fade; varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;'); };
    const pg = new THREE.IcosahedronGeometry(0.5, 0); pg.setAttribute('fade', this.fade); this.puffs = new THREE.InstancedMesh(pg, haze, MAX); this.puffs.frustumCulled = false; this.puffs.renderOrder = 3; this.puffs.setColorAt(0, new THREE.Color(1, 1, 1));
    // Огонь светится сам и не выцветает на солнце.
    this.glow = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial({ toneMapped: false }), MAX); this.glow.frustumCulled = false; this.glow.setColorAt(0, new THREE.Color(1, 1, 1));
    this.root.add(this.mesh, this.glow, this.puffs, this.tracer);
  }
  add(x: number, y: number, z: number, o: Partial<P> & { color: number }) {
    if (this.list.length >= MAX) this.list.shift();
    const life = o.life ?? 0.8;
    this.list.push({ x, y, z, vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0, life, max: life, size: o.size ?? 0.5, grow: o.grow ?? 0, g: o.g ?? 0, c: new THREE.Color(o.color), spin: R() * 6, soft: o.soft ?? 0, hot: o.hot ?? false });
  }
  burst(p: { x: number; y: number; z: number }, n: number, color: number, speed: number, size: number, life: number, g = 9, up = 1, hot = false) {
    for (let i = 0; i < n; i++) { const a = R() * 6.28, s = speed * (0.4 + R() * 0.8); this.add(p.x, p.y, p.z, { color, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: R() * speed * up, size: size * (0.6 + R() * 0.8), life: life * (0.6 + R() * 0.7), g, hot }); }
  }
  /** Щепки и листья от сломанного предмета летят по ходу машины. */
  chips(p: { x: number; y: number; z: number }, v: { x: number; z: number }, kind: string) {
    const c = ['saguaro', 'pear', 'barrelcactus', 'agave'].includes(kind) ? [0x66794a, 0x7d8c5a, 0x9aa86a] : ['straw', 'drybush', 'acacia', 'palm'].includes(kind) ? [0xc9a552, 0x9a8a3e, 0x7a5a42] : kind === 'termite' ? [0x9c5a3c, 0xa9663f] : kind === 'skull' || kind === 'bones' ? [0xe6dcc2, 0xcabb98] : ['bush', 'reeds', 'hedge', 'topiary'].includes(kind) ? [0x6f7a3c, 0x55643a] : ['tree', 'pine', 'fir', 'oak'].includes(kind) ? [0x99924a, 0x65503c, 0x3c6e5e] : kind === 'hay' ? [0xd0b050, 0xb8963c] : ['rock', 'stone', 'boulder', 'menhir'].includes(kind) ? [0x7a807b, 0x5d625f] : [0x8a6644, 0xa5835a, 0x5d4636], n = ['bush', 'reeds', 'straw', 'drybush', 'agave'].includes(kind) ? 7 : 16, up = kind === 'pole' || ['tree', 'pine', 'fir', 'oak', 'deadtree', 'saguaro', 'acacia', 'palm'].includes(kind) ? 3 : 0;
    for (let i = 0; i < n; i++) this.add(p.x + (R() - 0.5) * 1.2, p.y + R() * up, p.z + (R() - 0.5) * 1.2, { color: c[i % c.length]!, vx: v.x * (0.4 + R() * 0.6) + (R() - 0.5) * 5, vy: 2 + R() * 5, vz: v.z * (0.4 + R() * 0.6) + (R() - 0.5) * 5, size: 0.14 + R() * 0.26, life: 0.7 + R() * 0.6, g: 14 });
  }
  smoke(x: number, y: number, z: number, dark: boolean, size = 0.7) { this.add(x + (R() - 0.5) * 0.3, y, z + (R() - 0.5) * 0.3, { color: dark ? 0x3a3a3a : 0xd9d5ca, vx: 0.8 + R() * 0.7, vy: 1.8 + R() * 1.4, vz: (R() - 0.5) * 0.7, size: size * 0.8, grow: size * 1.1, life: 1 + R() * 0.7, soft: dark ? 0.5 : 0.34 }); }
  boom(p: { x: number; y: number; z: number }, s: number) {
    const q = { x: p.x, y: p.y + 0.5, z: p.z };
    this.burst(q, 16 * s, 0xffd36b, 9 * s, 1.1 * s, 0.35, 2, 1, true); this.burst(q, 14 * s, 0xe0692c, 7 * s, 1.3 * s, 0.55, 1, 1, true); this.burst(q, 16 * s, 0x33302e, 4.5 * s, 1.5 * s, 1.3, -1.6); this.burst(q, 14, 0x6b5a48, 11 * s, 0.4, 0.9, 16, 1.4);
    const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 20), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, p.y + 0.35, p.z); this.root.add(m); this.rings.push({ m, t: 0, s: 8 * s });
  }
  step(dt: number, shots: Shot[], alpha: number) {
    let i = 0, h = 0, w = 0; const next: P[] = [];
    for (const p of this.list) {
      if ((p.life -= dt) <= 0) continue;
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt;
      const k = p.life / p.max, s = p.size * Math.min(1, k * 2.2);
      q.setFromAxisAngle(ax, p.spin + p.life * 2); m4.compose(v.set(p.x, p.y, p.z), q, sc.set(s, s, s)); if (p.soft) { this.puffs.setMatrixAt(h, m4); this.puffs.setColorAt(h, p.c); this.fade.setX(h, p.soft * Math.min(1, k * 1.6)); h++; } else if (p.hot) { this.glow.setMatrixAt(w, m4); this.glow.setColorAt(w, p.c); w++; } else { this.mesh.setMatrixAt(i, m4); this.mesh.setColorAt(i, p.c); i++; } next.push(p);
    }
    this.list = next; this.mesh.count = i; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.glow.count = w; this.glow.instanceMatrix.needsUpdate = true; if (this.glow.instanceColor) this.glow.instanceColor.needsUpdate = true;
    this.puffs.count = h; this.puffs.instanceMatrix.needsUpdate = this.fade.needsUpdate = true; if (this.puffs.instanceColor) this.puffs.instanceColor.needsUpdate = true;
    const n = Math.min(SHOTS, shots.length);
    for (let j = 0; j < n; j++) {
      const b = shots[j]!, [thick, len] = SHAPE[famOf(b.gun)];
      if (famOf(b.gun) === 'rocket') { if (R() < dt * 70) this.add(b.pos.x, b.pos.y, b.pos.z, { color: 0xcfc9bc, vy: 0.4, size: 0.35, grow: 1.1, life: 0.9, soft: 0.5 }); this.add(b.prev.x, b.prev.y, b.prev.z, { color: 0xffb04a, size: 0.42, life: 0.07 }); }
      if (famOf(b.gun) === 'flamer' && R() < dt * 38) { const k = 1 - b.left / 0.6; this.add(b.pos.x, b.pos.y + 0.1, b.pos.z, { color: R() < 0.55 ? 0xffc04a : 0xe8641e, hot: true, vx: b.vel.x * 0.35, vy: 0.9 + R(), vz: b.vel.z * 0.35, size: 0.35 + k * 0.7, grow: 1.6, life: 0.24 + R() * 0.12 }); if (R() < 0.2) this.smoke(b.pos.x, b.pos.y + 0.7, b.pos.z, true, 0.8); }
      v.set(b.prev.x + (b.pos.x - b.prev.x) * alpha, b.prev.y + (b.pos.y - b.prev.y) * alpha, b.prev.z + (b.pos.z - b.prev.z) * alpha);
      q.setFromUnitVectors(fw, dir.set(b.vel.x, b.vel.y, b.vel.z).normalize()); m4.compose(v, q, sc.set(thick, thick, len)); this.tracer.setMatrixAt(j, m4); this.tracer.setColorAt(j, col.setHex(famOf(b.gun) === 'rocket' ? 0xb3402a : b.owner.faction === 'player' || b.owner.ally ? 0xfff0b0 : 0xff8f6a));
    }
    this.tracer.count = n; this.tracer.instanceMatrix.needsUpdate = true; if (this.tracer.instanceColor) this.tracer.instanceColor.needsUpdate = true;
    this.rings = this.rings.filter((r) => { r.t += dt * 2.6; const s = r.s * Math.sqrt(r.t); r.m.scale.set(s, s, s); (r.m.material as THREE.MeshBasicMaterial).opacity = 1 - r.t; if (r.t < 1) return true; this.root.remove(r.m); r.m.geometry.dispose(); (r.m.material as THREE.Material).dispose(); return false; });
  }
  /** Дым и пламя луж. Само масло рисует View. */
  spills(list: Spill[], dt: number) {
    for (const s of list) {
      const a = R() * 6.28, r = Math.sqrt(R()) * s.r;
      if (s.kind === 'smoke' && R() < dt * 9 * Math.min(1, s.life)) this.add(s.pos.x + Math.cos(a) * r * 0.8, s.pos.y + 0.8 + R() * 1.8, s.pos.z + Math.sin(a) * r * 0.8, { color: R() < 0.5 ? 0xcfcac0 : 0xb5b0a6, vx: (R() - 0.5) * 0.8, vy: 0.35, vz: (R() - 0.5) * 0.8, size: 2.6 + R() * 1.6, grow: 1.1, life: 1.7, soft: 0.8 });
      if (s.kind === 'fire' && R() < dt * 34) this.add(s.pos.x + Math.cos(a) * r, s.pos.y + 0.2, s.pos.z + Math.sin(a) * r, { color: R() < 0.5 ? 0xffb03a : 0xe0561c, hot: true, vy: 2 + R() * 2.4, size: 0.7 + R() * 0.6, life: 0.5, grow: -0.6 });
    }
  }
  /** Пыль из-под колёс и пар из труб. */
  trail(g: Game, dt: number) {
    for (const v of [g.player, ...g.npcs.map((n) => n.v)]) {
      const sp = Math.abs(v.speed), dust = v.surface === 'road' ? 0.35 : 1, color = { road: 0xb3a488, track: 0xb09468, grass: 0xb5a26a, sand: 0xe0d3b0, mud: 0x5d4730, water: 0xd5eceb }[v.surface];
      if (R() < dt * (sp * dust * 1.5 + v.slip * 6)) { const s = R() < 0.5 ? -1 : 1, p = v.toWorld({ x: s * v.spec.track, y: -v.half[1] - 0.4, z: -v.half[2] * 0.8 }); this.add(p.x, p.y + 0.2, p.z, { color, vy: 0.8 + R(), vx: (R() - 0.5) * 1.5, vz: (R() - 0.5) * 1.5, size: 0.45 + v.slip * 0.05, grow: 1.1, life: 0.6, soft: 0.38, g: v.surface === 'mud' ? 6 : 0 }); }
      // Из-под колёс в воде и по лужам летят брызги.
      const soak = v.surface === 'water' ? 1 : g.terrain.damp > 0.5 && v.surface !== 'grass' ? 0.35 : 0; if (soak && sp > 3) for (const s of [-1, 1]) for (const z of [0.8, -0.8]) if (R() < dt * sp * 2.4 * soak) { const p = v.toWorld({ x: s * v.spec.track, y: -v.half[1] - 0.4, z: v.half[2] * z }), f = v.forward, w = 1.5 + R() * 2.5 * soak; this.add(p.x, p.y + 0.1, p.z, { color: soak === 1 ? 0xe4f1ee : 0xb9bdb6, vx: f.z * s * w + v.vel.x * 0.35, vy: (1.8 + R() * 3) * (0.5 + soak * 0.5), vz: -f.x * s * w + v.vel.z * 0.35, size: 0.12 + R() * 0.2 * soak, life: 0.55, g: 11 }); }
      if (v.fire > 0 && R() < dt * 45) { const p = v.toWorld({ x: (R() - 0.5) * v.half[0] * 1.6, y: v.half[1] * 0.6, z: (R() - 0.2) * v.half[2] }); this.add(p.x, p.y, p.z, { color: R() < 0.5 ? 0xffb03a : 0xe0561c, hot: true, vy: 2.4 + R() * 2, vx: v.vel.x * 0.5, vz: v.vel.z * 0.5, size: 0.5 + R() * 0.4, life: 0.4, grow: -0.5 }); if (R() < 0.4) this.smoke(p.x, p.y + 0.8, p.z, true, 0.9); }
      const hurt = v.state.hp / v.spec.hp, big = v.half[2] > 2.3;
// Рывок: струи пара с искрами из-под кормы.
      if (v.boost > 0) for (const x of [-0.46, 0.46]) if (R() < dt * 70) { const p = v.toWorld({ x: v.half[0] * x, y: -v.half[1] + 0.04, z: -v.half[2] - 0.35 }), f = v.forward, hot = R() < 0.45; this.add(p.x, p.y, p.z, { color: hot ? 0xffb347 : 0xe9e4d6, hot, vx: v.vel.x * 0.5 - f.x * 7 + (R() - 0.5), vy: 0.4 + R() * 0.8, vz: v.vel.z * 0.5 - f.z * 7 + (R() - 0.5), size: hot ? 0.24 : 0.42, grow: hot ? -0.3 : 1.3, life: hot ? 0.28 : 0.55, soft: hot ? undefined : 0.4 }); }
      // Выхлоп идёт из трубы у заднего моста, стелется над дорогой и частично тянется за машиной, поэтому не долетает до камеры.
      const sick = hurt < 0.4 || v.state.parts.engine < 0.4;
      if (R() < dt * (5 + sp * 0.3 + (sick ? 7 : 0) + (v.boost > 0 ? 20 : 0))) { const p = v.toWorld({ x: v.half[0] * 0.62, y: -v.half[1] + 0.28, z: -v.half[2] - 0.25 }), f = v.forward; this.add(p.x, p.y, p.z, { color: sick ? 0x2f2c2a : 0x8d877b, vx: v.vel.x * 0.45 - f.x * 1.2 + (R() - 0.5) * 0.5, vy: 0.12 + R() * 0.25, vz: v.vel.z * 0.45 - f.z * 1.2 + (R() - 0.5) * 0.5, size: big ? 0.26 : 0.17, grow: big ? 0.6 : 0.45, life: 0.45 + R() * 0.35, soft: sick ? 0.42 : 0.24 }); }
    }
  }
}
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), ax = new THREE.Vector3(0.5, 0.7, 0.5).normalize(), fw = new THREE.Vector3(0, 0, 1), dir = new THREE.Vector3(), col = new THREE.Color();
