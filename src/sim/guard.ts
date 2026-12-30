/** Страж: древняя шагающая машина. Её нельзя подбить, от неё можно только уйти. Числа в guard (src/data/config.json). */
import { rule } from './rules';
import type { Game } from './game';
import { CFG } from './data';
import { clamp, dist2, wrap, type V3 } from './math';

export class Guard {
  on = false; pos: V3 = { x: 0, y: 0, z: 0 }; prev: V3 = { x: 0, y: 0, z: 0 }; yaw = 0; /** Фаза шага. */ gait = 0; private cool = 0; private told = false;
  constructor(private g: Game) {}
  /** Встаёт за спиной у игрока, с противоположной от спасения стороны. */
  wake(away: { x: number; z: number }) {
    const g = this.g, p = g.player.pos, d = dist2(away, p) || 1, r = CFG.guard.start, x = p.x - ((away.x - p.x) / d) * r, z = p.z - ((away.z - p.z) / d) * r;
    this.on = true; this.told = false; this.cool = 2; this.pos = { x, y: g.terrain.height(x, z), z }; this.prev = { ...this.pos }; this.yaw = Math.atan2(p.x - x, p.z - z);
    g.note('Из дождя поднимается что-то выше колокольни. Уходите!', 'bad'); g.emit({ type: 'sound', name: 'alarm' });
  }
  sleep() { this.on = false; }
  step(dt: number) {
    if (!this.on) return; const g = this.g, G = CFG.guard, P = g.player, d = dist2(P.pos, this.pos), sp = clamp(d * G.chase, G.slow, G.fast), to = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z); this.prev = { ...this.pos }; this.cool -= dt;
    this.yaw += clamp(wrap(to - this.yaw), -0.9 * dt, 0.9 * dt); const k = d < 6 ? 0 : sp * dt; this.pos = { x: this.pos.x + Math.sin(this.yaw) * k, y: 0, z: this.pos.z + Math.cos(this.yaw) * k }; this.pos.y = g.terrain.height(this.pos.x, this.pos.z);
    const was = Math.floor(this.gait / Math.PI); this.gait += (k / G.stride) * Math.PI; if (Math.floor(this.gait / Math.PI) !== was) { g.brittle.trample(this.pos, G.foot); g.emit({ type: 'stomp', pos: { ...this.pos } }); }
    if (d < G.reach && this.cool <= 0) {
      this.cool = G.pause; const l = P.toLocal(this.pos); g.wound(P, G.power * rule(g.state, 'harm'), Math.abs(l.x) > Math.abs(l.z) ? 'side' : l.z > 0 ? 'front' : 'rear', l, 0.6, null, P.pos, 'crash');
      const f = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; P.body.applyImpulse({ x: f.x * P.mass * 7, y: P.mass * 2, z: f.z * P.mass * 7 }, true); P.grace = 0.4; g.emit({ type: 'stomp', pos: { ...P.pos } });
    }
  }
  /** Пуля попала в корпус: броню стража не берёт ничто. */
  blocks(p: V3): boolean {
    if (!this.on || dist2(p, this.pos) > 3.6 || p.y > this.pos.y + 26) return false;
    if (!this.told) { this.told = true; this.g.note('Пули от него отскакивают. Стрелять бесполезно.', 'bad'); } return true;
  }
}
