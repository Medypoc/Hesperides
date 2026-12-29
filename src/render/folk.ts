/** Люди: в городах ходят по своим делам, у дороги стоят и переминаются. Это только картинка, на езду они не влияют. */
import * as THREE from 'three';
import type { Game } from '../sim/game';
import { POIS, TOWNS, type PoiId, type TownId } from '../sim/data';
import { dist2, lerp, wrap } from '../sim/math';
import type { Prop } from '../sim/terrain';
import { Builder } from './build';
import { cloth } from './skins';
import { plain } from './surface';

const RANGE = 190, HIP = 0.8, ARM = 1.42, BOOT = 0x3a322c, SKIN = 0xd3a07c;
/** Рад на метр пути: ступня не скользит по земле. */
const STEP = 4.4;
const PARTS = {
  coat: () => new Builder().box(0.5, 0.66, 0.3, 0, 1.12, 0, 0xffffff).box(0.44, 0.1, 0.28, 0, 0.78, 0, 0x4a3a2c),
  skirt: () => new Builder().cyl(0.17, 0.36, 0.62, 0, 0.55, 0, 0xffffff, 7),
  hat: () => new Builder().box(0.24, 0.29, 0.25, 0, 1.63, 0.01, SKIN).cyl(0.29, 0.29, 0.05, 0, 1.79, 0, 0x4a3a30, 8).cyl(0.16, 0.18, 0.18, 0, 1.88, 0, 0x4a3a30, 8),
  scarf: () => new Builder().box(0.23, 0.27, 0.24, 0, 1.62, 0.02, SKIN).ball(0.2, 0, 1.68, -0.04, 0x8a3b2e, 1, 1, 1),
  leg: () => new Builder().box(0.18, 0.7, 0.2, 0, -0.36, 0, 0x55504a).box(0.19, 0.12, 0.3, 0, -0.74, 0.05, BOOT),
  arm: () => new Builder().box(0.13, 0.5, 0.16, 0, -0.26, 0, 0xffffff).box(0.11, 0.13, 0.13, 0, -0.56, 0, SKIN),
};
type Part = keyof typeof PARTS;
/** Одежда: земляные, выцветшие краски начала века. */
const CLOTH = [0x7c5a40, 0x5f6b52, 0x4f6478, 0x8d7a4e, 0x7a4038, 0x6a6660];

interface Walker {
  x: number; z: number; yaw: number; home: { x: number; z: number }; size: number; cloth: THREE.Color; lady: boolean;
  /** Горожанин ходит, остальные стоят на месте. */ walks: boolean; to: { x: number; z: number } | null; wait: number; speed: number;
  /** Размах шага от 0 до 1, фаза и сдвиг в сторону от машины. */ gait: number; phase: number; dx: number; dz: number;
  /** Место, откуда человек может уйти насовсем. */ poi: PoiId | null; gone: boolean;
}

export class Folk {
  readonly root = new THREE.Group(); list: Walker[] = []; private sets = {} as Record<Part, THREE.InstancedMesh>; private solid: { x: number; z: number; r: number }[] = [];
  constructor(private g: Game) {
    const T = g.terrain, towns = T.towns.map((id) => TOWNS[id]), leave = T.places.filter((id) => POIS[id].empty);
    for (const p of T.props) if (p.kind === 'person') this.list.push(this.hire(p, towns.some((t) => dist2(t, p) < 100), leave.find((id) => dist2(POIS[id], p) < 30) ?? null));
    for (const p of T.props) if (p.r > 0 && (towns.some((t) => dist2(t, p) < 125) || leave.some((id) => dist2(POIS[id], p) < 90))) this.solid.push({ x: p.x, z: p.z, r: p.r * p.s + 0.5 });
    for (const id of T.towns) this.settle(id);
    for (const w of this.list) w.gone = !!w.poi && g.quests.empty(w.poi);
    for (const k of Object.keys(PARTS) as Part[]) {
      const n = this.list.length * (k === 'leg' || k === 'arm' ? 2 : 1), im = (this.sets[k] = new THREE.InstancedMesh(PARTS[k]().clad(cloth).geo(), plain, Math.max(1, n)));
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3).fill(1), 3); im.frustumCulled = false; im.castShadow = k !== 'arm'; im.receiveShadow = true; im.count = 0; this.root.add(im);
    }
  }
  private hire(p: Pick<Prop, 'x' | 'z' | 'rot' | 'tint'>, walks: boolean, poi: PoiId | null): Walker {
    const t = Math.floor(p.tint * 997);
    return { x: p.x, z: p.z, yaw: p.rot, home: { x: p.x, z: p.z }, size: 0.95 + (t % 7) * 0.018, cloth: new THREE.Color(CLOTH[t % CLOTH.length]!), lady: t % 5 < 2, walks, to: null, wait: walks ? (t % 9) * 0.6 : 1e9, speed: 1.1 + (t % 5) * 0.12, gait: 0, phase: t, dx: 0, dz: 0, poi, gone: false };
  }
  /** Добавляет горожан ближе к площади, чтобы город не пустовал. */
  private settle(id: TownId) {
    const t = TOWNS[id], T = this.g.terrain; let left = (id === 'evergreen' ? 20 : 42) - this.list.filter((w) => w.walks && dist2(w, t) < 100).length;
    for (let k = 0; k < 400 && left > 0; k++) {
      const a = Math.random() * 6.283, R = 13 + Math.random() * 42, x = t.x + Math.cos(a) * R, z = t.z + Math.sin(a) * R, r = T.nearestRoad(x, z); if (!this.free(x, z) || (r && r.d < r.road.width / 2 + 1.8)) continue;
      this.list.push(this.hire({ x, z, rot: Math.random() * 6, tint: Math.random() }, true, null)); left--;
    }
  }
  dispose() { for (const m of Object.values(this.sets)) m.dispose(); }
  private free(x: number, z: number) { return this.g.terrain.height(x, z) > 0.5 && !this.solid.some((s) => Math.abs(s.x - x) < s.r && Math.abs(s.z - z) < s.r && Math.hypot(s.x - x, s.z - z) < s.r); }
  /** Куда пойти: свободная прямая не дальше сорока метров от своего угла. Дорогу переходят, но на ней не стоят. */
  private aim(w: Walker) {
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * 6.283, d = 7 + Math.random() * 24, x = w.x + Math.sin(a) * d, z = w.z + Math.cos(a) * d; if (Math.hypot(x - w.home.x, z - w.home.z) > 40) continue;
      let ok = true; for (let s = 1; s <= d && ok; s += 0.8) ok = this.free(w.x + Math.sin(a) * s, w.z + Math.cos(a) * s); if (!ok) continue;
      const r = this.g.terrain.nearestRoad(x, z); if (r && r.d < r.road.width / 2 + 1.8) continue; w.to = { x, z }; return;
    }
    w.wait = 2 + Math.random() * 3;
  }
  /** Хутор остался без насоса: люди расходятся от него кто куда. */
  private flee(w: Walker) { const p = POIS[w.poi!], out = Math.atan2(w.x - p.x, w.z - p.z); let a = out; for (let k = 0; k < 14; k++) { a = out + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.35; let ok = true; for (let s = 1; s < 60 && ok; s++) ok = this.free(w.x + Math.sin(a) * s, w.z + Math.cos(a) * s); if (ok) break; }
    w.walks = true; w.wait = 0; w.speed = 1.7; w.to = { x: w.x + Math.sin(a) * 60, z: w.z + Math.cos(a) * 60 }; }
  step(dt: number, eye: { x: number; z: number }) {
    const g = this.g, cars = [g.player, ...g.npcs.map((n) => n.v)], n: Record<Part, number> = { coat: 0, skirt: 0, hat: 0, scarf: 0, leg: 0, arm: 0 }; dt = Math.min(dt, 0.1);
    for (const w of this.list) {
      if (w.gone) continue; const off = Math.hypot(w.x - eye.x, w.z - eye.z);
      if (w.poi && g.quests.empty(w.poi)) { if (!w.to && !w.walks) this.flee(w); else if (!w.to) { w.gone = true; continue; } if (off > 140) { w.gone = true; continue; } }
      if (off > RANGE) continue;
      let go = 0; if (w.walks) { if (w.to) { const dx = w.to.x - w.x, dz = w.to.z - w.z, d = Math.hypot(dx, dz), turn = wrap(Math.atan2(dx, dz) - w.yaw); w.yaw += turn * Math.min(1, dt * 5); if (d < 0.4) { w.to = null; w.wait = 1.5 + Math.random() * 6; } else if (Math.abs(turn) < 0.7) go = 1; } else if ((w.wait -= dt) <= 0) this.aim(w); }
      // Перед машиной останавливаются, а от самых колёс отскакивают в сторону.
      let px = 0, pz = 0; for (const c of cars) { const dx = w.x + w.dx - c.pos.x, dz = w.z + w.dz - c.pos.z, d = Math.hypot(dx, dz) || 0.01; if (d < 9 && Math.abs(c.speed) > 2 && !w.poi) go = 0; if (d < 3.4) { px += (dx / d) * (3.4 - d); pz += (dz / d) * (3.4 - d); } }
      const pushed = px || pz; if (pushed) { w.dx += px * Math.min(1, dt * 9); w.dz += pz * Math.min(1, dt * 9); } else { const k = Math.exp(-dt * 0.8); w.dx *= k; w.dz *= k; }
      if (go) { w.x += Math.sin(w.yaw) * w.speed * dt; w.z += Math.cos(w.yaw) * w.speed * dt; w.phase += w.speed * dt * STEP / w.size; } w.gait = lerp(w.gait, go || pushed ? 1 : 0, Math.min(1, dt * 8)); if (pushed) w.phase += dt * 11; else if (!go) w.phase += dt * 0.9 * (1 - w.gait);
      this.pose(w, n);
    }
    for (const k of Object.keys(PARTS) as Part[]) { const im = this.sets[k]; im.count = n[k]; im.visible = n[k] > 0; if (!n[k]) continue; im.instanceMatrix.needsUpdate = true; im.instanceColor!.needsUpdate = true; }
  }
  private pose(w: Walker, n: Record<Part, number>) {
    const x = w.x + w.dx, z = w.z + w.dz, s = Math.sin(w.phase), idle = 1 - w.gait, bob = Math.abs(Math.cos(w.phase)) * 0.045 * w.gait, y = this.g.terrain.height(x, z) - 0.04 + bob * w.size;
    const put = (k: Part, ox: number, oy: number, rx: number, ry: number, c: THREE.Color | null, rz = 0) => { local.compose(at.set(ox, oy, 0), turn.setFromEuler(angle.set(rx, ry, rz)), one); this.sets[k].setMatrixAt(n[k], body.clone().multiply(local)); this.sets[k].setColorAt(n[k]++, c ?? white); };
    body.compose(at.set(x, y, z), turn.setFromEuler(angle.set(0.05 * w.gait, w.yaw, s * 0.02 * idle, 'YXZ')), size.setScalar(w.size)); angle.order = 'XYZ';
    put('coat', 0, 0, 0, s * 0.07 * w.gait, w.cloth); put(w.lady ? 'scarf' : 'hat', 0, 0, 0, Math.sin(w.phase * 0.37) * 0.45 * idle, null); if (w.lady) put('skirt', 0, 0, 0, 0, w.cloth);
    const leg = (w.lady ? 0.32 : 0.48) * w.gait, arm = 0.42 * w.gait; put('leg', -0.11, HIP, s * leg, 0, null); put('leg', 0.11, HIP, -s * leg, 0, null);
    put('arm', -0.33, ARM, -s * arm - 0.05, 0, w.cloth, -0.08); put('arm', 0.33, ARM, s * arm - 0.05 - idle * Math.max(0, Math.sin(w.phase * 0.21 + w.size * 90)) * 0.9, 0, w.cloth, 0.08);
  }
}
const body = new THREE.Matrix4(), local = new THREE.Matrix4(), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), size = new THREE.Vector3(), turn = new THREE.Quaternion(), angle = new THREE.Euler(), white = new THREE.Color(1, 1, 1);
