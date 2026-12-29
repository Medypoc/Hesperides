/** Захват цели и доводка прицела для геймпада. Мышью целятся сами, для неё здесь ничего нет. */
import { clamp, dist2, wrap, type V3 } from './math';
import { CFG, FIRST, WEAPONS, type Weapon } from './data';
import type { Game } from './game';
import type { Seg } from './giants';
import type { Vehicle } from './vehicle';

/** Цель: машина целиком или одна часть громадины. */
export interface Mark { v: Vehicle; seg?: Seg }
const at = (m: Mark): V3 => (m.seg ? m.v.toWorld(m.seg.at) : m.v.pos);

export class Sight {
  /** Кого держим в захвате. */ lock: Mark | null = null;
  private hid = 0; private seen = new Set<number>(); private when = -99;
  constructor(private g: Game) {}
  /** Куда смотрит середина захваченной цели. */
  get point(): V3 | null { return this.lock && at(this.lock); }
  private foe(v: Vehicle) { const n = this.g.npcs.find((k) => k.v === v); return !!n && !v.dead && !v.cover && !v.ally && !v.surrendered && (v.faction === 'bandits' || n.brain.provoked); }
  /** Все, кого можно взять на прицел прямо сейчас: враги рядом, которых видно. */
  private list(): Mark[] {
    const g = this.g, P = g.player.pos, all = g.npcs.map((n) => n.v).filter((v) => dist2(v.pos, P) < CFG.lock.far && this.foe(v));
    if (Math.abs(g.tick - this.when) > 8) { this.when = g.tick; this.seen.clear(); for (const v of all) if (g.sees(v.pos)) this.seen.add(v.id); }
    return all.filter((v) => this.seen.has(v.id)).flatMap((v): Mark[] => (v.segs ? v.segs.filter((s) => s.hp > 0).map((seg) => ({ v, seg })) : [{ v }]));
  }
  /** Насколько цель в стороне от взгляда, радианы: плюс слева. */
  private side(m: Mark, yaw: number) { const p = at(m), o = this.g.player.pos; return wrap(Math.atan2(p.x - o.x, p.z - o.z) - yaw); }
  /** Ближайший к прицелу враг в пределах `cone` радиан. */
  near(yaw: number, cone: number): Mark | null {
    let best: Mark | null = null, low = 1e9; const o = this.g.player.pos;
    for (const m of this.list()) { const e = Math.abs(this.side(m, yaw)), w = e + dist2(at(m), o) * 0.0015; if (e < cone && w < low) { low = w; best = m; } }
    return best;
  }
  /** Взять врага на прицел или отпустить. Правда, если цель нашлась. */
  toggle(yaw: number): boolean { this.lock = this.lock ? null : this.near(yaw, CFG.lock.cone) ?? this.near(yaw, 4); this.hid = 0; return !!this.lock; }
  /** Перейти к соседней цели: `way` 1 влево, −1 вправо. */
  next(way: number) {
    const L = this.lock; if (!L) return; const o = this.g.player.pos, p = at(L), yaw = Math.atan2(p.x - o.x, p.z - o.z); let best: Mark | null = null, low = 1e9;
    for (const m of this.list()) { if (m.v === L.v && m.seg === L.seg) continue; const e = this.side(m, yaw) * way; if (e > 0 && e < low) { low = e; best = m; } } if (best) { this.lock = best; this.hid = 0; }
  }
  /** Захват держится, пока враг жив, рядом и не скрылся надолго. */
  step(dt: number) {
    const L = this.lock; if (!L) return;
    if (!this.foe(L.v) || dist2(L.v.pos, this.g.player.pos) > CFG.lock.far * 1.15) { this.lock = null; return; }
    if (L.seg && L.seg.hp <= 0) { const o = at(L), rest = L.v.segs!.filter((s) => s.hp > 0).sort((a, b) => dist2(L.v.toWorld(a.at), o) - dist2(L.v.toWorld(b.at), o)); this.lock = rest[0] ? { v: L.v, seg: rest[0] } : null; return; }
    const on = this.list().some((m) => m.v === L.v); this.hid = on ? 0 : this.hid + dt; if (this.hid > CFG.lock.hide) this.lock = null;
  }
  /** Точка, где цель встретится со снарядом. */
  lead(m: Mark, from: V3, speed: number, part = 1): V3 {
    const p = at(m), v = m.v.vel; let t = 0; for (let i = 0; i < 3; i++) t = Math.min(1.6, Math.hypot(p.x + v.x * t - from.x, p.z + v.z * t - from.z) / Math.max(20, speed));
    return { x: p.x + v.x * t * part, y: p.y, z: p.z + v.z * t * part };
  }
  /** Куда уйдёт этот выстрел по захваченной цели. Часть выстрелов нарочно идёт мимо: захват помогает, но не стреляет за игрока. */
  shot(from: V3, w: Weapon): V3 | null {
    const L = this.lock; if (!L) return null; const g = this.g, p = this.lead(L, from, w.speed); if (g.rng.chance(CFG.lock.hit)) return p;
    const d = Math.max(4, dist2(p, from)), a = Math.atan2(p.x - from.x, p.z - from.z), turn = a - L.v.yaw, [hx, , hz] = L.v.half, wide = L.seg ? Math.max(L.seg.r.x, L.seg.r.z) : Math.abs(Math.cos(turn)) * hx + Math.abs(Math.sin(turn)) * hz;
    const off = Math.atan((wide + g.rng.range(0.9, 2.2)) / d) * (g.rng.chance(0.5) ? 1 : -1), up = clamp(d * 0.02, 0, 1); return { x: from.x + Math.sin(a + off) * d, y: p.y + up, z: from.z + Math.cos(a + off) * d };
  }
  /** Мягкое упреждение без захвата: прицел стоит на враге, а стреляем чуть впереди него. */
  ease(aim: V3): V3 {
    let best: Mark | null = null, low = 2.2; for (const v of this.g.npcs.map((n) => n.v)) if (!v.segs && this.foe(v)) { const d = Math.hypot(v.pos.x - aim.x, v.pos.y - aim.y, v.pos.z - aim.z); if (d < low) { low = d; best = { v }; } }
    return best ? this.lead(best, this.g.player.pos, WEAPONS[this.g.player.state.guns.find(Boolean) ?? FIRST].speed, CFG.lock.ease) : aim;
  }
}
