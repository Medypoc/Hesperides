/** Мирное движение на дорогах и реплики встречных. */
import type { Game, Npc } from './game';
import { CHATTER, TOWNS, keys, type VehicleKind } from './data';
import type { Faction } from './vehicle';
import { dist2 } from './math';

type Peaceful = 'company' | 'british' | 'prospectors' | 'civil';
const MIX: [Peaceful, VehicleKind, number][] = [['civil', 'farmer', 0.34], ['company', 'hauler', 0.26], ['prospectors', 'digger', 0.22], ['british', 'patrol', 0.18]];

export class Traffic {
  private wait = 0.2; private quiet = 0; private recent: string[] = [];
  constructor(private g: Game) {}
  step(dt: number) {
    const g = this.g; this.quiet -= dt;
    if ((this.wait -= dt) <= 0) { this.wait = 0.8; const cars = g.npcs.filter((n) => n.brain.tag === 'traffic').length; if (cars < (g.isNight() ? 4 : 7)) this.spawn(); }
    if (this.quiet > 0) return;
    for (const n of g.npcs) {
      const d = dist2(n.v.pos, g.player.pos);
      if (n.v.faction === 'bandits' ? n.brain.mood === 'fight' && d < 60 && !n.brain.talked : n.brain.mood === 'travel' && d < 27 && n.brain.age - (n.brain.talked ?? -99) > 45) { n.brain.talked = n.brain.age; this.say(n, this.line(n)); this.quiet = 3.2; return; }
    }
  }
  spawn() {
    const g = this.g, rng = g.rng, road = g.terrain.roads[rng.chance(0.75) ? 0 : 1]!, i = rng.int(14, road.pts.length - 15), p = road.pts[i]!, d = dist2(p, g.player.pos);
    if (d < 190 || d > 340 || keys(TOWNS).some((t) => dist2(TOWNS[t], p) < 40) || g.npcs.some((n) => dist2(n.v.pos, p) < 26)) return;
    let r = rng.next(); const pick = MIX.find((m) => (r -= m[2]) < 0) ?? MIX[0]!, dir = rng.chance(0.5) ? 1 : -1, q = road.pts[i + dir]!, yaw = Math.atan2(q.x - p.x, q.z - p.z), lane = road.width * 0.22;
    const n = g.spawnNpc(pick[1], pick[0] as Faction, p.x - Math.cos(yaw) * lane, p.z + Math.sin(yaw) * lane, yaw, 'travel', 1);
    if (n.v.faction === 'british') n.v.spec = { ...n.v.spec, name: 'Британский дозор' };
    Object.assign(n.brain, { tag: 'traffic', road, roadI: i + dir * 2, roadDir: dir, cruise: rng.range(8, 11.5), name: rng.pick(CHATTER.names[pick[0]]) });
  }
  private line(n: Npc): string {
    const g = this.g, s = g.state, f = n.v.faction as keyof typeof CHATTER.names, extra: string[] = [];
    if (f !== 'bandits') {
      if (g.isNight()) extra.push(...CHATTER.night); if (g.player.state.hp < g.player.spec.hp * 0.45) extra.push(...CHATTER.hurt); if (s.cargo.whiskey) extra.push(...CHATTER.whiskey); if (s.stats.kills >= 5) extra.push(...CHATTER.fame);
      if (f !== 'civil' && s.rep[f as 'company'] <= -10) extra.push(...CHATTER.disliked);
    }
    const fresh = (l: string[]) => { const k = l.filter((x) => !this.recent.includes(x)); return k.length ? k : l; };
    return g.rng.pick(fresh(extra.length && g.rng.chance(0.4) ? extra : CHATTER[f]));
  }
  say(n: Npc, text: string) {
    this.recent.push(text); if (this.recent.length > 12) this.recent.shift();
    this.g.emit({ type: 'say', id: n.v.id, name: n.brain.name ?? n.v.spec.name, faction: n.v.faction, text });
  }
  shout(n: Npc, kind: 'shot' | 'bump') { if (n.brain.age - (n.brain.talked ?? -99) < 3) return; n.brain.talked = n.brain.age; this.say(n, this.g.rng.pick(CHATTER[kind])); }
}
