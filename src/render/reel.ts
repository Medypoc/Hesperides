/**
 * Заставка в меню: машина игрока едет по дороге, а камера снимает её с разных ракурсов.
 * Сама игра при этом стоит: едет двойник, который берёт у настоящей машины вид, орудия и поломки, но не трогает ни физику, ни сохранение.
 * Каждый кадр проверяют заранее: весь путь камеры и линия от неё до машины должны быть свободны от деревьев, домов и холмов.
 */
import * as THREE from 'three';
import type { Game } from '../sim/game';
import type { Vehicle } from '../sim/vehicle';
import { TOWNS } from '../sim/data';
import { clamp, dist2, lerp, smooth, wrap, type V3 } from '../sim/math';

/** Место, которое занимает предмет вместе с кроной: круг радиусом `r`, верх на высоте `top` над землёй. */
export interface Bulk { x: number; z: number; r: number; top: number }
interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; steer: number }
interface Frame { eye: V3; at: V3; fov: number }
/** `t` идёт от 0 до 1 за время плана, `s` это сторона дороги, `L` длина машины против средней, `mid` где машина будет в середине плана. */
type Shot = (car: Pose, t: number, s: number, L: number, mid: Pose) => Frame;

const SPEED = 11, /** Планов на одной дороге и секунд в каждом. */ TAKES = 3, SEC = 6, /** Затемнение между дорогами. */ FADE = 0.5;
/** Точка рядом с машиной: `f` вперёд, `r` вправо, `u` вверх. */
const by = (c: Pose, f: number, r: number, u: number): V3 => { const a = Math.sin(c.yaw), b = Math.cos(c.yaw); return { x: c.x + a * f - b * r, y: c.y + u, z: c.z + b * f + a * r }; };

export const SHOTS: Record<string, Shot> = {
  // Низко сзади сбоку: дорога уходит вперёд.
  tail: (c, t, s, L) => ({ eye: by(c, (-7.4 + t * 1.6) * L, s * (3.4 - t * 0.8), 1.5), at: by(c, 4, 0, 0.7), fov: 44 }),
  // Спереди: машина догоняет камеру.
  nose: (c, t, s, L) => ({ eye: by(c, (9.5 - t * 3) * L, s * (3 + t * 0.6), 0.7), at: by(c, 0, 0, 0.5), fov: 38 }),
  // Рядом, вдоль борта от кормы к носу.
  side: (c, t, s, L) => ({ eye: by(c, (-3 + t * 6.5) * L, s * (3.6 + 2.6 * L), 0.9 + t * 0.4), at: by(c, 0.3, 0, 0.45), fov: 40 }),
  // Крупно орудия и кузов через борт.
  guns: (c, t, s, L) => ({ eye: by(c, (-4.3 + t * 0.9) * L, s * (3 - t * 0.5), 2.2 + (L - 1) * 1.8), at: by(c, 0.6, 0, 0.85), fov: 50 }),
  // Стоит у обочины, машина проезжает мимо.
  post: (c, _t, s, _L, mid) => ({ eye: by(mid, 5, s * 6.2, 0.5), at: by(c, 0, 0, 0.5), fov: 40 }),
  // Поднимается над дорогой.
  crane: (c, t, s, L) => ({ eye: by(c, (-9 - t * 3) * L, s * 3.5, 1.8 + smooth(0, 1, t) * 4.4), at: by(c, 6, 0, 0.3), fov: 46 }),
  // Обходит машину спереди.
  orbit: (c, t, s, L) => { const a = s * lerp(0.35, 1.9, smooth(0, 1, t)); return { eye: by(c, Math.cos(a) * 7.5 * L, Math.sin(a) * 7.5 * L, 1.5), at: by(c, 0, 0, 0.5), fov: 40 }; },
};

/** Свободна ли точка камеры и видно ли из неё машину. */
export function clear(eye: V3, car: V3, bulk: Bulk[], height: (x: number, z: number) => number): boolean {
  if (eye.y < height(eye.x, eye.z) + 0.7) return false;
  for (let i = 1; i < 8; i++) { const k = i / 8, x = lerp(eye.x, car.x, k), z = lerp(eye.z, car.z, k); if (lerp(eye.y, car.y, k) < height(x, z) + 0.25) return false; }
  const dx = car.x - eye.x, dz = car.z - eye.z, l = dx * dx + dz * dz || 1;
  for (const b of bulk) {
    const base = height(b.x, b.z); if (Math.hypot(b.x - eye.x, b.z - eye.z) < b.r + 2 && eye.y < base + b.top + 0.8) return false;
    const k = clamp(((b.x - eye.x) * dx + (b.z - eye.z) * dz) / l, 0, 1); if (Math.hypot(eye.x + dx * k - b.x, eye.z + dz * k - b.z) < b.r + 0.3 && lerp(eye.y, car.y, k) < base + b.top + 0.3) return false;
  }
  return true;
}

export class Reel {
  /** Игра для показа: та же земля, но вместо игрока его двойник, а чужих машин и предметов на дороге нет. */ readonly g: Game;
  private car: Vehicle; private path: Pose[] = []; private near: Bulk[] = []; private shots: { name: string; s: number }[] = []; private t = 0; private last = ''; private high: number; private size: number;
  /** Насколько картинка видна: 0 во время смены дороги. */ shade = 0; /** Не нашлось ни одной свободной дороги. */ empty = false;
  private clocks: number[]; private state: { time: number }; private v = new THREE.Vector3(); private m = new THREE.Matrix4();

  constructor(real: Game, private bulk: Bulk[], private ground: (x: number, z: number) => number, private rnd: () => number = Math.random) {
    const p = real.player, R = p.spec.wheelRadius, hub = (p as unknown as { wheelY: number }).wheelY; this.high = R + 0.24 - hub; this.size = clamp(p.spec.size[2]! / 4.4, 0.85, 1.9);
    this.state = Object.assign(Object.create(real.state), { time: real.state.time, lights: true });
    this.car = Object.assign(Object.create(p) as Vehicle, { speed: SPEED, steer: 0, boost: 0, slip: 0, fire: 0, rail: false, dead: false, surrendered: false, swing: [0, 0, 0, 0], swung: [0, 0, 0, 0], pos: { ...p.pos }, prevPos: { ...p.pos }, rot: p.rot, prevRot: p.rot, vel: { x: 0, y: 0, z: 0 },
      wheel: (i: number) => ({ x: (i % 2 ? -1 : 1) * p.spec.track, y: hub - 0.24, z: (i < 2 ? 1 : -1) * p.spec.wheelbase, contact: true }) });
    this.g = Object.assign(Object.create(real) as Game, { player: this.car, state: this.state, npcs: [], things: [], mines: [], shots: [] });
    // Красивый свет: утро, день и вечер. Ночь только той машине, у которой есть фары, это решает `light()` по кабине.
    this.clocks = [0.32, 0.45, 0.7, 0.3, 0.6, 0.73]; this.next();
  }

  /** Новая дорога: ищем прямой участок в стороне от городов и собираем для него планы. */
  private next() {
    const T = this.g.terrain, need = SPEED * SEC * TAKES + 12, roads = T.roads.filter((r) => r.id === 'main' || r.id === 'track'); this.shots = []; this.t = 0;
    for (let tries = 0; tries < 60 && !this.shots.length; tries++) {
      const r = roads[Math.floor(this.rnd() * roads.length)]!, back = this.rnd() < 0.5, pts = back ? [...r.pts].reverse() : r.pts, from = Math.floor(this.rnd() * pts.length); const cut: { x: number; z: number }[] = []; let far = 0;
      for (let i = from; i < pts.length && far < need; i++) { if (cut.length) far += dist2(pts[i]!, cut.at(-1)!); cut.push(pts[i]!); }
      if (far < need || cut.some((p) => T.outside(p.x, p.z, 60) || T.towns.some((id) => dist2(TOWNS[id], p) < 95) || T.bridges.some((b) => dist2(b, p) < 22) || T.gates.some((b) => dist2(b, p) < 70))) continue;
      this.path = this.trace(cut); this.near = this.bulk.filter((b) => cut.some((p) => dist2(p, b) < 26 + b.r)); const list: typeof this.shots = [];
      for (let k = 0; k < TAKES; k++) { const s = this.pick(k, list); if (!s) break; list.push(s); }
      if (list.length === TAKES) this.shots = list;
    }
    this.empty = !this.shots.length; const c = this.clocks.shift()!; this.clocks.push(c); this.state.time = c; if (this.shots.length) this.last = this.shots.at(-1)!.name;
  }
  /** Путь машины через каждые полметра: сглаженный, с наклоном по земле под колёсами. */
  private trace(cut: { x: number; z: number }[]): Pose[] {
    const step = 0.5, flat: { x: number; z: number }[] = []; let i = 0, on = 0;
    while (i < cut.length - 1) { const a = cut[i]!, b = cut[i + 1]!, l = dist2(a, b); if (on >= l) { on -= l; i++; continue; } flat.push({ x: lerp(a.x, b.x, on / l), z: lerp(a.z, b.z, on / l) }); on += step; }
    const soft = <K extends string>(l: Record<K, number>[], key: K, w: number) => { let sum = 0; const n = l.length, o = new Array<number>(n), S = [0]; for (const p of l) S.push((sum += p[key])); for (let j = 0; j < n; j++) { const e = Math.min(w, j, n - 1 - j); o[j] = (S[j + e + 1]! - S[j - e]!) / (2 * e + 1); } for (let j = 0; j < n; j++) l[j]![key] = o[j]!; };
    for (const w of [9, 7]) { soft(flat, 'x', w); soft(flat, 'z', w); }
    const { wheelbase: B, track: K } = this.car.spec, out = flat.map((p, j) => {
      const q = flat[Math.min(flat.length - 1, j + 3)]!, o = flat[Math.max(0, j - 3)]!, yaw = Math.atan2(q.x - o.x, q.z - o.z), s = Math.sin(yaw), c = Math.cos(yaw), h = (f: number, r: number) => this.ground(p.x + s * f - c * r, p.z + c * f + s * r), a = h(B, K), b = h(B, -K), d = h(-B, K), e = h(-B, -K);
      return { x: p.x, z: p.z, y: (a + b + d + e) / 4 + this.high, yaw, pitch: Math.atan2((d + e - a - b) / 2, 2 * B), roll: Math.atan2((b + e - a - d) / 2, 2 * K), steer: 0 };
    });
    for (const k of ['y', 'pitch', 'roll'] as const) soft(out, k, 3);
    for (let j = 6; j < out.length - 6; j++) out[j]!.steer = clamp(wrap(out[j + 6]!.yaw - out[j - 6]!.yaw) * 0.55 * B, -0.5, 0.5);
    return out;
  }
  private pose(meters: number): Pose {
    const f = clamp(meters / 0.5, 0, this.path.length - 1.001), i = Math.floor(f), k = f - i, a = this.path[i]!, b = this.path[i + 1]!, o = { yaw: a.yaw + wrap(b.yaw - a.yaw) * k } as Pose; for (const n of ['x', 'y', 'z', 'pitch', 'roll', 'steer'] as const) o[n] = lerp(a[n], b[n], k); return o;
  }
  private frame(k: number, sec: number, s: { name: string; s: number }): Frame { const at = k * SEC * SPEED + 4; return SHOTS[s.name]!(this.pose(at + sec * SPEED), sec / SEC, s.s, this.size, this.pose(at + (SEC / 2) * SPEED)); }
  /** Первый ракурс, у которого свободен весь путь. */
  private pick(k: number, taken: { name: string }[]) {
    const T = this.g.terrain, h = (x: number, z: number) => T.height(x, z), names = Object.keys(SHOTS).filter((n) => n !== this.last && !taken.some((t) => t.name === n)).sort(() => this.rnd() - 0.5), first = this.rnd() < 0.5 ? 1 : -1;
    for (const name of names) for (const s of [first, -first]) {
      let ok = true; for (let sec = 0; ok && sec <= SEC; sec += 0.125) { const c = this.pose((k * SEC + sec) * SPEED + 4), e = this.frame(k, sec, { name, s }).eye; ok = [-0.42, 0, 0.42].every((f) => clear(e, by(c, f * this.car.spec.size[2]!, 0, 0.3), this.near, h)); }
      if (ok) return { name, s };
    }
    return null;
  }

  /** Двигает машину и ставит камеру. Возвращает направление взгляда. */
  step(dt: number, cam: THREE.PerspectiveCamera): number {
    this.t += dt; const all = SEC * TAKES; if (this.t >= all) this.next(); if (this.empty) return 0;
    const t = this.t, k = Math.min(TAKES - 1, Math.floor(t / SEC)), sec = t - k * SEC, c = this.pose(t * SPEED + 4), v = this.car, bob = Math.sin(t * 7.3) * 0.012 + Math.sin(t * 11.9) * 0.008;
    this.shade = smooth(0, FADE, t) * (1 - smooth(all - FADE, all - 0.05, t));
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(c.pitch + bob * 0.4, c.yaw, c.roll + Math.sin(t * 5.1) * 0.006 + c.steer * 0.05, 'YXZ')), rot = { x: q.x, y: q.y, z: q.z, w: q.w }, pos = { x: c.x, y: c.y + bob, z: c.z };
    v.pos = v.prevPos = pos; v.rot = v.prevRot = rot; v.vel = { x: Math.sin(c.yaw) * SPEED, y: 0, z: Math.cos(c.yaw) * SPEED }; v.steer = c.steer; v.surface = this.g.terrain.surface(c.x, c.z);
    v.swung = v.swing = v.swing.map((_, i) => Math.sin(t * 0.32 + i * 1.7) * 0.34);
    const f = this.frame(k, sec, this.shots[k]!); cam.position.set(f.eye.x + Math.sin(t * 1.3) * 0.02, f.eye.y + Math.sin(t * 1.7) * 0.02, f.eye.z); cam.up.set(0, 1, 0); cam.fov = f.fov; cam.lookAt(this.v.set(f.at.x, f.at.y, f.at.z)); cam.updateMatrix();
    this.m.extractRotation(cam.matrix); this.v.set(0, 0, -1).applyMatrix4(this.m); return Math.atan2(this.v.x, this.v.z);
  }
  /** Для проверки: все точки камеры нынешней дороги. */
  survey() { const out: { name: string; eye: V3; car: Pose }[] = []; this.shots.forEach((s, k) => { for (let sec = 0; sec < SEC; sec += 0.5) out.push({ name: s.name, eye: this.frame(k, sec, s).eye, car: this.pose((k * SEC + sec) * SPEED + 4) }); }); return out; }
  skip() { this.next(); }
}
