/** Жизнь лагерей: дозорные кружат по двору и просёлку, замечают чужих и выезжают на дорогу. */
import type { Game, Npc } from './game';
import { CFG, TOWNS, keys } from './data';
import { type Controls, type Vehicle } from './vehicle';
import { clamp, dist2, wrap } from './math';
import { steerTo, type Brain } from './ai';
import { CAMP, planOf, yard, type Base } from './terrain';

/** Круг по двору. */
function ring(g: Game, v: Vehicle, b: Brain, speed: number, dt: number): Controls { const h = b.camp!, a = Math.atan2(v.pos.x - h.x, v.pos.z - h.z) + b.orbit * 0.75; return steerTo(g, v, b, h.x + Math.sin(a) * 13, h.z + Math.cos(a) * 13, speed, dt); }
/** Дозор: круг по двору или разъезд по просёлку. Машина лагеря никогда не стоит столбом. */
export function patrol(g: Game, v: Vehicle, b: Brain, dt: number): Controls {
  const home = b.camp!, l = home.lane!.pts, R = yard(home), d = dist2(v.pos, home);
  const plan = planOf(home); if (plan && b.beat === 'yard') {
    // Во дворе с сараями дозор ходит кругом по задней половине, а если выехал, возвращается через проходы.
    const q = g.forts.local(home, v.pos), { a, f, r } = plan.ring, on = g.forts.way(home, v.pos, g.forts.at(home, 0, f)); if (on) return steerTo(g, v, b, on.x, on.z, 9, dt);
    const u = Math.atan2(q.a / a, (q.f - f) / r) + b.orbit * 0.8, to = g.forts.at(home, Math.sin(u) * a, f + Math.cos(u) * r); return steerTo(g, v, b, to.x, to.z, 4.5, dt);
  }
  if (b.beat === 'yard' && d < R + 6) return ring(g, v, b, 5, dt);
  // Просёлок: от ворот и обратно, по своей стороне. К большой дороге дозор сам не выходит, туда его посылает `Director`.
  const lo = b.beat === 'yard' ? 0 : Math.round((R * 0.7 + 15) / 4), hi = Math.max(lo + 8, l.length - 19); b.laneDir ??= 1;
  if (b.laneI === undefined || dist2(l[b.laneI]!, v.pos) > 60) { let e = 1e9; l.forEach((p, i) => { const k = dist2(p, v.pos); if (k < e) { e = k; b.laneI = i; } }); }
  if (b.beat === 'yard') b.laneDir = -1;
  for (let n = 0; n < 6 && dist2(l[b.laneI!]!, v.pos) < 9; n++) { b.laneI! += b.laneDir; if (b.laneI! >= hi) b.laneDir = -1; else if (b.laneI! <= lo) b.laneDir = 1; if (b.laneI! < 0 || b.laneI! >= l.length) { b.laneI = clamp(b.laneI!, 0, l.length - 1); break; } }
  const p = l[b.laneI!]!, q = l[clamp(b.laneI! + b.laneDir, 0, l.length - 1)]!, k = dist2(p, q) || 1, side = 1.3;
  return steerTo(g, v, b, p.x - ((q.z - p.z) / k) * side, p.z + ((q.x - p.x) / k) * side, 7, dt);
}
/** Выезд: по просёлку за ворота, а дальше к тому, кто проехал мимо. null значит, что машина уже на воле и дерётся сама. */
export function sortie(g: Game, v: Vehicle, b: Brain, seen: boolean, dt: number): Controls | null {
  const home = b.camp!, R = yard(home), d = dist2(v.pos, home), p = g.player.pos;
  if (planOf(home)) {
    // Двор с сараями: к врагу едут через проходы и открытые входы, по одному.
    const far = dist2(p, v.pos) > CFG.camp.chase || keys(TOWNS).some((t) => dist2(TOWNS[t], p) < 170), w = far ? null : g.forts.way(home, v.pos, p); if (w) return steerTo(g, v, b, w.x, w.z, d < R + 8 ? 12 : 20, dt); if (seen) return null;
    if (!far) return steerTo(g, v, b, p.x + g.player.vel.x, p.z + g.player.vel.z, 24, dt); b.mood = 'parked'; b.laneI = undefined; return patrol(g, v, b, dt);
  }
  if (d > R + 12 || (dist2(p, home) < R + 14 && (seen || dist2(p, v.pos) < 40))) b.out = true;
  if (!b.out) {
    // Тяжёлой машине тесно: она идёт кругом по двору, пока не окажется носом к воротам, и только тогда едет на выезд.
    const c = Math.cos(home.yaw), s = Math.sin(home.yaw), dx = v.pos.x - home.x, dz = v.pos.z - home.z, side = Math.abs(dx * c - dz * s), f = dx * s + dz * c;
    if (f < R - 3) { const x = home.x + s * (R + 3), z = home.z + c * (R + 3), nose = Math.abs(wrap(Math.atan2(x - v.pos.x, z - v.pos.z) - v.yaw)); return (nose < 0.4 && side < 13) || (side < 3 && f > R * 0.5) ? steerTo(g, v, b, x, z, 11, dt) : ring(g, v, b, 9, dt); }
    const l = home.lane!.pts, n = l.findIndex((q) => dist2(q, home) > d + 7 && dist2(q, home) > R * 0.45), q = l[Math.max(0, n)]!; return steerTo(g, v, b, q.x, q.z, 13, dt);
  }
  if (seen) return null;
  // Шум и пыль слышно дальше, чем видно. Кто ушёл слишком далеко, того отпускают.
  if (dist2(p, v.pos) < CFG.camp.chase && !keys(TOWNS).some((t) => dist2(TOWNS[t], p) < 170)) return steerTo(g, v, b, p.x + g.player.vel.x * 1.5, p.z + g.player.vel.z * 1.5, 30, dt);
  b.mood = 'parked'; b.out = false; b.laneI = undefined; return patrol(g, v, b, dt);
}

export class Camps {
  /** День, когда лагерь опустел. */ private empty = new Map<Base, number>();
  constructor(private g: Game) {}
  list() { return this.g.terrain.bases.filter((b) => b.kind !== 'fort'); }
  /** Где сегодня кто-то живёт: доля лагерей своя у каждой локации (`live`), остальные пустуют. Лагерь за тропой обитаем всегда. */
  live() { const day = this.g.state.day, seed = this.g.state.seed; return this.list().filter((b, i) => dist2(b, CAMP) < 1 || (Math.abs(Math.sin((i + 1) * 12.9898 + (day + seed) * 78.233) * 43758.5453) % 1) < this.g.harsh.live * (this.g.early ? CFG.early.live : 1)); }
  crew(b: Base): Npc[] { return this.g.npcs.filter((n) => n.brain.camp === b && n.brain.fort === undefined && ['parked', 'fight'].includes(n.brain.mood)); }
  step() {
    const g = this.g, p = g.player.pos; if (g.tick % 20 || g.state.rep.bandits >= 25) return; const C = CFG.camp;
    const live = this.live(); for (const b of this.list()) {
      if (g.forts.truce(b)) continue;
      const d = dist2(b, p); if (d > C.wake) continue; const crew = this.crew(b), idle = crew.filter((n) => n.brain.mood === 'parked'); if (!crew.length && !live.includes(b)) continue;
      if (!crew.length && d > 70 && this.empty.get(b) !== g.state.day && !g.quests.targets().some((t) => dist2(t, b) < 70)) this.fill(b);
      // Чужого заметили у ворот, у дозорной машины или по выстрелам.
      if (idle.length && (d < yard(b) + C.gate || idle.some((n) => dist2(n.v.pos, p) < C.spot || n.v.state.hp < n.v.spec.hp))) this.send(b);
    }
  }
  private fill(b: Base) {
    const g = this.g, n = g.state.level - g.harsh.band < CFG.camp.crew ? 1 : 2, tier = g.grade(b);
    for (let i = 0; i < n; i++) { const s = g.hide(b.x, b.z, 9, 17); if (!s) return; const c = g.spawnNpc(i ? 'miner' : 'jackal', 'bandits', s.x, s.z, b.yaw, 'parked', i ? -1 : 1, { tier }); Object.assign(c.brain, { camp: b, beat: i ? 'yard' : 'lane' }); }
  }
  /** Все, кто в лагере, выезжают. */
  send(b: Base): boolean {
    const l = this.crew(b).filter((n) => n.brain.mood === 'parked'); if (!l.length) return false;
    for (const n of l) { n.brain.mood = 'fight'; n.brain.age = 0; n.brain.out = false; } this.g.emit({ type: 'sound', name: 'alarm' }); return true;
  }
  /** Последний дозорный выбыл: до завтра здесь пусто. */
  gone(n: Npc) { const b = n.brain.camp; if (b && n.brain.fort === undefined && !this.crew(b).some((k) => k !== n)) this.empty.set(b, this.g.state.day); }
}
