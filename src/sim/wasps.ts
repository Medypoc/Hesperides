/** Заводные осы «Хорнета»: маленькие машины на пружине, которые бегут к игроку и взрываются. Добычи и опыта с них нет. */
import type { Game, Npc } from './game';
import { DT } from './game';
import { BOSSES, VEHICLES, type BossId } from './data';
import { newVehicle } from './state';
import { clamp, dist2, wrap } from './math';
import { around } from './arenas';
import type { Prop } from './terrain';

export class Wasps {
  constructor(private g: Game) {}
  list(): Npc[] { return this.g.npcs.filter((n) => n.brain.tag === 'wasp'); }
  /** Выпускает осу из соты. Физики у неё нет: ноги несут её по земле, пули в неё попадают как в машину. */
  launch(id: BossId, x: number, z: number, yaw: number) {
    const g = this.g, st = newVehicle('wasp', []), n = g.addNpc('wasp', 'bandits', x, z, yaw, 'fight', { st, spec: { ...VEHICLES.wasp } });
    n.v.anchor(g.rapier); n.v.ghost(); n.v.power = g.giants.cars(id)[0]?.v.power ?? 1; n.v.pierce = BOSSES[id].pierce ?? 0; Object.assign(n.brain, { tag: 'wasp', provoked: true, decided: true, name: VEHICLES.wasp.name }); this.lay(n, x, z, yaw, true); g.emit({ type: 'sound', name: 'wasp' });
  }
  private lay({ v }: Npc, x: number, z: number, yaw: number, now = false) {
    const p = { x, y: Math.max(this.g.terrain.height(x, z), 0) + v.half[1] + 0.35, z }, q = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
    if (now) { v.body.setTranslation(p, true); v.body.setRotation(q, true); v.pos = v.prevPos = p; v.rot = v.prevRot = q; } else { v.body.setNextKinematicTranslation(p); v.body.setNextKinematicRotation(q); }
  }
  /** Осы бегут к игроку, обходят укрытия и взрываются рядом с ним или когда кончится завод. */
  step(id: BossId, walls: Prop[]) {
    const g = this.g, W = BOSSES[id].wasps!, p = g.player;
    for (const n of this.list()) {
      if (n.v.dead) continue; const v = n.v, d = dist2(v.pos, p.pos), b = n.brain; b.age += DT;
      if (d < W.reach + p.half[2] * 0.6 || b.age > W.life) { this.burst(n); continue; }
      const t = Math.min(1.2, d / W.speed) * 0.6, to = { x: p.pos.x + p.vel.x * t, z: p.pos.z + p.vel.z * t }, go = around(v.pos, to, walls, 1.2), yaw = v.yaw + clamp(wrap(Math.atan2(go.x, go.z) - v.yaw), -W.turn * DT, W.turn * DT), k = W.speed * clamp(b.age / 0.6, 0.3, 1) * DT;
      v.speed = W.speed; this.lay(n, v.pos.x + Math.sin(yaw) * k, v.pos.z + Math.cos(yaw) * k, yaw);
    }
  }
  /** Динамит срабатывает и от пули: подбитая вдали оса безвредна, рядом с машиной всё равно ранит. */
  burst(n: Npc) {
    const g = this.g, v = n.v; if (!g.npcs.includes(n)) return; g.npcs = g.npcs.filter((k) => k !== n); v.dead = true; const id = g.giants.awake, W = BOSSES[id ?? 'hive'].wasps!;
    g.blast(v.pos, W.power * (v.power / (BOSSES[id ?? 'hive'].might ?? 1)), W.blast, v, 0.6, 'mine'); v.free();
  }
  /** «Хорнета» больше нет или бой прерван: завод у ос кончается, они просто исчезают. */
  halt() { for (const n of this.list()) { this.g.emit({ type: 'boom', pos: n.v.pos, size: 0.6 }); this.g.drop(n); } }
}
