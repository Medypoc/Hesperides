/** Хрупкие предметы: заборы, столбы, ящики и кусты ломаются под колёсами. Громадины сносят и лес. */
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Game } from './game';
import { WEAPONS } from './data';
import { give } from './state';
import type { Prop, PropKind } from './terrain';
import type { Vehicle } from './vehicle';
import type { V3 } from './math';

/** Скорость в метрах в секунду, с которой предмет ломают чужие машины (игроку хватает касания), доля потерянного хода и радиус. */
const FRAGILE: Partial<Record<PropKind, [need: number, lose: number, r: number]>> = {
  pear: [2, 0.02, 0.8], barrelcactus: [2, 0.02, 0.7], agave: [2, 0.01, 0.6], straw: [2, 0, 0.5], drybush: [2, 0.01, 0.7], skull: [2, 0.02, 0.4], saguaro: [9, 0.2, 0.5],
  pen: [2, 0.04, 1.8], bench: [3, 0.05, 0.9], laundry: [2, 0.03, 1.6], trough: [5, 0.12, 1.1], sentry: [6, 0.15, 0.8], picket: [2, 0.04, 1.4], planter: [4, 0.08, 0.7],
  hedge: [2, 0.05, 1.4], topiary: [2, 0.03, 0.6], campfire: [2, 0.02, 0.8],
  fence: [2, 0.05, 1.4], bush: [2, 0.01, 0.7], scarecrow: [1, 0.02, 0.4], cross: [3, 0.03, 0.3], sign: [3, 0.05, 0.3], crates: [4, 0.12, 1.2], barrels: [4, 0.1, 1], lamp: [5, 0.1, 0.3], hay: [4, 0.16, 1.2], tent: [5, 0.12, 1.5], stall: [6, 0.2, 1.5], cart: [7, 0.22, 1.2], pole: [8, 0.22, 0.3], reeds: [2, 0.01, 0.5],
};
const WOODS: Partial<Record<PropKind, number>> = { acacia: 0.7, palm: 0.6, termite: 1, fir: 0.8, oak: 1, deadtree: 0.5, stump: 0.8, log: 1.5, cairn: 0.8, totem: 0.6, tree: 0.6, pine: 0.6, rock: 1, boulder: 2.2, menhir: 1, roller: 2, portable: 1.6, thresher: 2, plough: 1.8, hulk: 1.6, ruin: 2, billboard: 1.5, stone: 0.5, bones: 1 };
const G = 12, key = (x: number, z: number) => Math.floor(x / G) * 4096 + Math.floor(z / G);

export class Brittle {
  broken = new Set<number>(); private cells = new Map<number, number[]>(); private body = new Map<number, RAPIER.Collider>(); private owner = new Map<number, number>();
  /** Половины сторон там, где предмет стоит настоящим ящиком: он бывает шире своего радиуса. */ private size = new Map<number, [number, number]>();
  constructor(private g: Game) {}
  add(i: number, p: Prop, c?: RAPIER.Collider, half?: [number, number]) { if (!(p.kind in FRAGILE) && !(p.kind in WOODS)) { if (c) this.hard.set(i, c); return; } const k = key(p.x, p.z), l = this.cells.get(k); if (l) l.push(i); else this.cells.set(k, [i]); if (c) { this.body.set(i, c); this.owner.set(c.handle, i); if (half) this.size.set(i, half); } }
  /** Ломаем за миг до касания: машина теряет ход, но не встаёт как в стену. */
  step() { for (const v of this.g.vehicles()) if (!v.dead && (Math.abs(v.speed) > 2 || v.segs || v === this.g.player)) this.plow(v); }
  /** Задевает ли машина предмет сейчас или через миг: оба лежат на земле как повёрнутые прямоугольники. */
  private touches(v: Vehicle, p: Prop, [a, b]: [number, number], l: V3, run: number): boolean {
    const f = v.forward, yaw = Math.atan2(f.x, f.z), c = Math.cos(p.rot - yaw), s = Math.sin(p.rot - yaw), sp = Math.hypot(v.vel.x, v.vel.z) || 1, fwd = Math.abs(v.vel.x * f.x + v.vel.z * f.z) / sp, W = v.half[0] + 0.15 + run * Math.sqrt(Math.max(0, 1 - fwd * fwd)), L = v.half[2] + 0.15 + run * fwd, C = Math.abs(c), S = Math.abs(s);
    return Math.abs(l.x) < W + a * C + b * S && Math.abs(l.z) < L + a * S + b * C && Math.abs(l.x * c - l.z * s) < a + W * C + L * S && Math.abs(l.x * s + l.z * c) < b + W * S + L * C;
  }
  private plow(v: Vehicle) {
    const T = this.g.terrain, big = !!v.segs, R = Math.ceil((v.half[2] + 4) / G), sp = Math.hypot(v.vel.x, v.vel.z), mine = v === this.g.player, cx = Math.floor(v.pos.x / G), cz = Math.floor(v.pos.z / G);
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (const i of this.cells.get((cx + a) * 4096 + cz + b) ?? []) {
      if (this.broken.has(i)) continue; const p = T.props[i]!, F = FRAGILE[p.kind], r = (F ? F[2] : WOODS[p.kind]!) * p.s; if (!F && !big) continue;
      if (Math.abs(p.x - v.pos.x) > 12 || Math.abs(p.z - v.pos.z) > 12) continue; const l = v.toLocal({ x: p.x, y: v.pos.y, z: p.z }), run = sp * 0.05;
      const box = big ? undefined : this.size.get(i); if (box ? !this.touches(v, p, box, l, run) : Math.abs(l.x) > v.half[0] + r * 0.8 + 0.1 || Math.abs(l.z) > v.half[2] + r * 0.8 + run + 0.15) continue;
      // Всё, что ломается выстрелом, игрок сбивает на любом ходу и без урона. Чужим машинам нужен разгон, иначе лагеря разъедут свои же палатки.
      if (!big && sp < (mine ? 0.3 : F![0])) continue;
      this.smash(i, v.vel); if (!big) { const k = F![1] * Math.min(1.2, 1500 / v.mass) * v.mass; v.body.applyImpulse({ x: -v.vel.x * k, y: 0, z: -v.vel.z * k }, true); v.grace = Math.max(v.grace, 0.05); }
      if (mine && (p.kind === 'crates' || p.kind === 'cart') && this.g.rng.chance(0.12) && give(this.g.state, 'part')) { this.g.refit(); this.g.note('Среди щепок нашлась запчасть', 'good'); }
    }
  }
  /** Тихо убирает предметы этих видов: бандиты съехали, их вещи вынесли. */
  clear(at: { x: number; z: number }, r: number, kinds: PropKind[]) { this.g.terrain.props.forEach((p, i) => { if (this.broken.has(i) || !kinds.includes(p.kind) || Math.hypot(p.x - at.x, p.z - at.z) > r) return; this.broken.add(i); const c = this.body.get(i) ?? this.hard.get(i); if (c) { this.owner.delete(c.handle); this.g.world.removeCollider(c, false); this.body.delete(i); this.hard.delete(i); } this.g.emit({ type: 'clear', i }); }); }
  private hard = new Map<number, RAPIER.Collider>();
  /** Поступь стража валит всё, что не вкопано в скалу. */
  trample(at: V3, r: number) { const cx = Math.floor(at.x / G), cz = Math.floor(at.z / G); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of this.cells.get((cx + a) * 4096 + cz + b) ?? []) { const p = this.g.terrain.props[i]!; if (Math.hypot(p.x - at.x, p.z - at.z) < r) this.smash(i, { x: (p.x - at.x) * 1.5, y: 0, z: (p.z - at.z) * 1.5 }); } }
  smash(i: number, vel: V3) {
    if (this.broken.has(i)) return; this.broken.add(i); const p = this.g.terrain.props[i]!, c = this.body.get(i); if (c) { this.owner.delete(c.handle); this.g.world.removeCollider(c, false); this.body.delete(i); }
    this.g.emit({ type: 'break', i, kind: p.kind, pos: { x: p.x, y: p.y + 0.6, z: p.z }, vel });
  }
  /** Пуля попала в предмет: ящики разлетаются, бочки взрываются. */
  shot(handle: number, by: Vehicle, vel: V3) {
    const i = this.owner.get(handle); if (i === undefined) return; const p = this.g.terrain.props[i]!; if (!(p.kind in FRAGILE) || p.kind === 'pole' || p.kind === 'cart') return; const n = Math.hypot(vel.x, vel.z) || 1;
    this.smash(i, { x: (vel.x / n) * 6, y: 0, z: (vel.z / n) * 6 }); if (p.kind === 'barrels') this.g.blast({ x: p.x, y: p.y + 0.6, z: p.z }, 38, 6.5, by, WEAPONS.mine.partMul, 'mine');
  }
}
