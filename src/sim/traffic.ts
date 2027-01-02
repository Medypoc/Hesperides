/** Мирное движение на дорогах и реплики встречных. */
import type { Game, Npc } from './game';
import { CFG, CHATTER, TOWNS, keys, type VehicleKind } from './data';
import type { Faction } from './vehicle';
import { dist2 } from './math';
import { count, holds } from './state';
import { crowd } from './echo';

type Peaceful = 'company' | 'british' | 'prospectors' | 'civil';
const MIX: [Peaceful, VehicleKind, number][] = [['civil', 'farmer', 0.34], ['company', 'hauler', 0.26], ['prospectors', 'digger', 0.22], ['british', 'patrol', 0.18]];

/** Кто с кем воюет на дорогах. */
const CLASH: [[Peaceful, VehicleKind, string], [Peaceful, VehicleKind, string]][] = [[['company', 'patrol', 'Патруль Компании'], ['prospectors', 'jackal', 'Старатели']], [['british', 'patrol', 'Британский дозор'], ['company', 'patrol', 'Патруль Компании']]];

export class Traffic {
  private wait = 0; private quiet = 0; private recent: string[] = []; /** Встреч за этот рейс и метры до следующей. */ met = 0; private left = 500; /** С какого дня возможен следующий чужой бой. */ private rested = 0;
  constructor(private g: Game) { this.leg(); }
  /** Новый рейс: счёт встреч начинается заново. */
  leg() { this.met = 0; this.left = this.g.rng.range(CFG.meet.first[0]!, CFG.meet.first[1]!); }
  /** Встреча состоялась или обещана событием дороги. После третьей дорога пустеет до конца рейса. */
  count() { this.met++; this.left = this.met >= CFG.meet.most ? CFG.meet.rest : this.g.rng.range(CFG.meet.gap[0]!, CFG.meet.gap[1]!); }
  get full() { return this.met >= CFG.meet.most; }
  step(dt: number) {
    const g = this.g; this.quiet -= dt; this.left -= Math.abs(g.player.speed) * dt;
    if (this.left <= 0 && (this.wait -= dt) <= 0) { this.wait = 0.7; if (this.full) this.met = 0; if (g.npcs.filter((n) => n.brain.tag === 'traffic').length < 2 && !g.quests.racing() && (this.clash() || this.spawn())) this.count(); }
    if (this.quiet > 0) return;
    for (const n of g.npcs) {
      const d = dist2(n.v.pos, g.player.pos);
      if (n.v.faction === 'bandits' ? n.brain.mood === 'fight' && d < 60 && !n.brain.talked : n.brain.mood === 'travel' && d < 27 && n.brain.age - (n.brain.talked ?? -99) > 45) { n.brain.talked = n.brain.age; this.say(n, this.line(n)); this.quiet = 3.2; return; }
    }
  }
  /** Изредка впереди дерутся два чужих патруля. Можно проехать мимо, вмешаться или дождаться конца. */
  private clash(): boolean {
    const g = this.g, C = CFG.clash; if (g.state.level < C.level || g.prologue.on || g.state.day < this.rested || !g.rng.chance(C.chance)) return false;
    const at = g.roadAhead(150, 300); if (!at || at.road.id === 'dirt' || g.terrain.towns.some((t) => dist2(TOWNS[t], at) < 260) || g.hostiles().length) return false;
    const [a, b] = g.rng.pick(CLASH), side = (f: typeof a, k: number) => { const x = at.x + Math.cos(at.yaw) * k * 9 + Math.sin(at.yaw) * k * 14, z = at.z - Math.sin(at.yaw) * k * 9 + Math.cos(at.yaw) * k * 14, n = g.spawnNpc(f[1], f[0], x, z, at.yaw + (k > 0 ? Math.PI : 0), 'fight', k, { gun: 'mg' }); n.v.spec = { ...n.v.spec, name: f[2] }; Object.assign(n.brain, { tag: 'traffic', name: f[2], decided: true }); return n; };
    const p = side(a, 1), q = side(b, -1); p.brain.duel = q.v.id; q.brain.duel = p.v.id; this.rested = g.state.day + 1; return true;
  }
  /** Встречная машина выезжает навстречу издалека, из-за поворота или холма. */
  spawn(): boolean {
    const g = this.g, rng = g.rng, at = g.roadAhead(230, 620); if (!at || keys(TOWNS).some((t) => dist2(TOWNS[t], at) < 60) || g.npcs.some((n) => dist2(n.v.pos, at) < 26)) return false;
    const mix = MIX.map((m) => m[2] * crowd(g.state, m[0])); let r = rng.next() * mix.reduce((a, b) => a + b, 0); const pick = g.forts.near(at) === 'british' && rng.chance(0.6) ? MIX[3]! : MIX.find((_, i) => (r -= mix[i]!) < 0) ?? MIX[0]!, dir = -at.dir, yaw = at.yaw + Math.PI, lane = at.road.width * 0.22;
    const n = g.spawnNpc(pick[1], pick[0] as Faction, at.x - Math.cos(yaw) * lane, at.z + Math.sin(yaw) * lane, yaw, 'travel', 1);
    if (n.v.faction === 'british') n.v.spec = { ...n.v.spec, name: 'Британский дозор' };
    Object.assign(n.brain, { tag: 'traffic', road: at.road, roadI: at.i + dir * 2, roadDir: dir, cruise: rng.range(8, 11.5), name: rng.pick(CHATTER.names[pick[0]]) }); return true;
  }
  private line(n: Npc): string {
    const g = this.g, s = g.state, f = n.v.faction as keyof typeof CHATTER.names, extra: string[] = [], fresh = (l: string[]) => { const k = l.filter((x) => !this.recent.includes(x)); return k.length ? k : l; };
    if (f !== 'bandits') {
      if (g.isNight()) extra.push(...CHATTER.night); if (g.player.state.hp < g.player.spec.hp * 0.45) extra.push(...CHATTER.hurt); if (count(s, 'whiskey')) extra.push(...CHATTER.whiskey); if (s.stats.kills >= 5) extra.push(...CHATTER.fame, ...CHATTER.floor.slice(holds(s, 'q:floor') ? 1 : 0).slice(0, 1));
      // О ваших делах говорят чаще, чем о погоде.
      const deeds = CHATTER.deeds.filter((l) => (!('who' in l) || l.who === f) && holds(s, l.if)).map((l) => l.text); if (deeds.length && g.rng.chance(0.45)) return g.rng.pick(fresh(deeds));
      if (keys(TOWNS).every((t) => dist2(TOWNS[t], n.v.pos) > 550)) extra.push(...CHATTER.wild);
      if (f !== 'civil' && s.rep[f as 'company'] <= -10) extra.push(...CHATTER.disliked);
    }
    return g.rng.pick(fresh(extra.length && g.rng.chance(0.4) ? extra : CHATTER[f]));
  }
  say(n: Npc, text: string) {
    this.recent.push(text); if (this.recent.length > 40) this.recent.shift();
    this.g.emit({ type: 'say', id: n.v.id, name: n.brain.name ?? n.v.spec.name, faction: n.v.faction, text });
  }
  shout(n: Npc, kind: 'shot' | 'bump') { if (n.brain.age - (n.brain.talked ?? -99) < 3) return; n.brain.talked = n.brain.age; this.say(n, this.g.rng.pick(CHATTER[kind])); }
}
