/** Сцена с тормозами на спуске «Доры»: грузовик Исаака катится назад, и его надо остановить своей машиной. Числа в `brakes` (config.json). */
import type { Game, Npc } from './game';
import { CFG, TOWNS, type Stage } from './data';
import { clamp, dist2, wrap } from './math';
import type { Road } from './terrain';

const B = CFG.brakes;
export class Brakes {
  /** Грузовик покатился. */ on = false;
  private speed = 0; private way = 0; private told = false; private truck: Npc | null = null;
  constructor(private g: Game) {}
  /** Дорога из посёлка наверх, где стоит грузовик и в какую сторону спуск. */
  private place(): { road: Road; i: number; down: number } {
    const T = TOWNS.dora, road = this.g.gateRoad('dora'), end = dist2(road.pts[0]!, T) < dist2(road.pts.at(-1)!, T) ? 0 : road.pts.length - 1, down = end ? 1 : -1; return { road, i: end - down * Math.round(B.from / road.step), down };
  }
  at(): { x: number; z: number } { const { road, i } = this.place(), t = this.truck; return t && !t.v.dead ? t.v.pos : road.pts[i]!; }
  private park() {
    const g = this.g, { road, i, down } = this.place(), a = road.pts[i]!, b = road.pts[i - down * 2]!, yaw = Math.atan2(b.x - a.x, b.z - a.z); this.on = false; this.speed = this.way = 0;
    if (this.truck && g.npcs.includes(this.truck)) { this.truck.v.place(a.x, a.z, yaw, g.terrain); return; }
    const n = this.truck = g.spawnNpc('hauler', 'civil', a.x, a.z, yaw, 'parked', 1, { tough: 4 }); n.v.ally = true; n.v.spec = { ...n.v.spec, name: 'Исаак' }; n.brain.name = 'Исаак'; n.brain.tag = 'brakes';
  }
  step(st: Stage, dt: number, done: () => void) {
    const g = this.g, p = g.player, { road, i, down } = this.place(), a = road.pts[i]!, P = road.pts;
    if (this.truck && !g.npcs.includes(this.truck)) { this.truck = null; this.on = this.told = false; }
    if (!this.truck) { if (dist2(a, p.pos) < 300) this.park(); return; }
    const v = this.truck.v; v.state.hp = v.spec.hp;
    if (!this.on) {
      if (dist2(v.pos, p.pos) > B.near) return; const roll = () => { this.on = true; this.told = true; this.speed = B.start; g.emit({ type: 'sound', name: 'alarm' }); };
      if (this.told) roll(); else g.talk.play(st.talk!, undefined, () => {}, roll); return;
    }
    // Катится задом вниз по дороге: направление берём у самой дороги, чтобы грузовик вписывался в поворот.
    let k = i; for (let j = 0, d = 1e9; Math.abs(j) < 60; j += down) { const q = P[i + j]; if (!q) break; const e = dist2(q, v.pos); if (e < d) { d = e; k = i + j; } }
    const q = P[clamp(k + down * 2, 0, P.length - 1)]!, l = dist2(q, v.pos) || 1, x = (q.x - v.pos.x) / l, z = (q.z - v.pos.z) / l, dx = p.pos.x - v.pos.x, dz = p.pos.z - v.pos.z, along = dx * x + dz * z, off = Math.abs(dx * z - dz * x), touch = along > 0 && along < v.half[2] + p.half[2] + B.gap && off < v.half[0] + p.half[0];
    this.speed = clamp(this.speed + (touch ? -B.hold : B.gain) * dt, 0, B.top); this.way += this.speed * dt;
    // Удар не отбрасывает машину игрока: она упирается и съезжает вместе с грузовиком, пока он не встанет.
    if (touch) { const u = p.body.linvel(), over = u.x * x + u.z * z - this.speed; if (over > 0) p.body.setLinvel({ x: u.x - x * over, y: u.y, z: u.z - z * over }, true); }
    v.body.setLinvel({ x: x * this.speed, y: Math.min(0, v.body.linvel().y), z: z * this.speed }, true); v.body.setAngvel({ x: 0, y: clamp(wrap(Math.atan2(-x, -z) - v.yaw) * 2.5, -1.5, 1.5), z: 0 }, true);
    if (touch && this.speed < 0.05) { this.on = this.told = false; this.truck.brain.tag = 'traffic'; this.truck = null; g.note('Грузовик остановился', 'good'); g.emit({ type: 'crash', power: 3, pos: v.pos } as never); done(); return; }
    if (this.way > B.lost) { this.park(); const s = P[i + down * Math.round(B.back / road.step)]!; p.place(s.x, s.z, Math.atan2(a.x - s.x, a.z - s.z), g.terrain); g.emit({ type: 'fall' }); g.note('Грузовик ушёл вниз. Попробуйте ещё раз: встаньте прямо под него', 'bad'); }
  }
}
