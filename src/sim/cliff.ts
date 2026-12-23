/** Обрывы: сорвавшаяся с уступа машина не гибнет. Лебёдка возвращает её на дорогу, но падение стоит прочности. */
import type { Game } from './game';
import { DT } from './game';
import { CFG } from './data';
import { clamp } from './math';

export class Cliff {
  /** Последнее надёжное место на полотне. */ private hold: { x: number; y: number; z: number; yaw: number } | null = null;
  private age = 0; private down = 0; private still = 0;
  constructor(private g: Game) {}
  /** Машина падает: удары о камни в это время не считаются. */
  get falling() { return this.down > 0 || (this.age > 0 && !!this.hold && this.g.player.pos.y < this.hold.y - 1.5); }
  step() {
    const g = this.g, p = g.player, L = g.terrain.ledge; if (!L) return; const C = CFG.fall;
    if (this.down > 0) { this.down += DT; this.still = Math.abs(p.vel.y) < 1.2 ? this.still + DT : 0; if ((this.still > 0.35 && this.down > 0.6) || this.down > C.wait) this.hoist(); return; }
    // Держим точку чуть позади: вплотную к краю возвращать нельзя.
    if (L.on(p.pos.x, p.pos.z, p.half[0] + 0.2)) { this.age = 0; const y = L.height(p.pos.x, p.pos.z)!; if (Math.abs(p.pos.y - y) < 3) { const f = L.find(p.pos.x, p.pos.z)!.row, along = Math.sin(p.yaw) * f.nz - Math.cos(p.yaw) * f.nx, yaw = Math.atan2(f.nz, -f.nx) + (along < 0 ? Math.PI : 0); this.hold = { x: f.x, y, z: f.z, yaw }; } return; }
    if (!this.hold) return; this.age += DT; if (this.age > 4) { this.hold = null; return; }
    if (p.pos.y < this.hold.y - C.depth) { this.down = DT; this.still = 0; }
  }
  private hoist() {
    const g = this.g, p = g.player, h = this.hold!, C = CFG.fall; this.down = 0; this.hold = null; p.place(h.x, h.z, h.yaw, g.terrain);
    const hp = p.state.hp, left = Math.min(hp, Math.max(p.spec.hp * C.least, hp - p.spec.hp * C.harm)); p.state.hp = left; const f = p.state.parts; for (const k of ['wheelL', 'wheelR'] as const) f[k] = Math.min(f[k], clamp(f[k] - C.wheel, 0.35, 1));
    g.emit({ type: 'fall' }); g.note(`Машина сорвалась с обрыва. Лебёдка вытащила её на дорогу: прочность −${Math.round(hp - left)}, колёса помяты.`, 'bad');
  }
}
