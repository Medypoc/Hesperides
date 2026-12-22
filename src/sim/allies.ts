/** Дружба с фракцией от 25 очков: их машины ввязываются в ваш бой. */
import type { Game } from './game';
import { CFG, FACTIONS, keys, type FactionId, type VehicleKind } from './data';
import { dist2 } from './math';

const RIDE: Record<FactionId, [VehicleKind, 'company' | 'british' | 'prospectors', string]> = { company: ['patrol', 'company', 'Патруль Компании'], british: ['patrol', 'british', 'Британский дозор'], prospectors: ['jackal', 'prospectors', 'Старатель с ружьём'], bandits: ['jackal', 'prospectors', 'Брат по дороге'] };
const CRY: Record<FactionId, string> = { company: 'Огонь по должникам! Не по этому. По тем.', british: 'Прошу прощения, вы не возражаете против помощи?', prospectors: 'Держись! Мы на звук ехали!', bandits: 'Эй, этот наш! Своих ищите!' };
export class Allies {
  private fight = 0; private bye = 0;
  constructor(private g: Game) {}
  /** Кто приедет: ближайший друг, у Короны и Компании свои дороги. */
  friend(): FactionId | null { const g = this.g, s = g.state, l = keys(FACTIONS).filter((f) => s.rep[f] >= CFG.feud.aid); return l.length ? g.rng.pick(l) : null; }
  step(dt: number) {
    const g = this.g, s = g.state, mine = g.npcs.filter((n) => n.brain.tag === 'aid'), foes = g.hostiles();
    // Бой кончился: друзья прощаются и едут по своим делам.
    if (mine.length && !foes.length) { if ((this.bye += dt) > 6) { this.bye = 0; for (const n of mine) { n.v.ally = false; n.brain.mood = 'travel'; n.brain.tag = 'traffic'; n.brain.met = true; } g.note(`${mine[0]!.brain.name} уезжает по своим делам`); } return; } this.bye = 0;
    this.fight = foes.some((n) => n.brain.sure) ? this.fight + dt : 0;
    if (mine.length || this.fight < CFG.feud.wait || s.aidDay >= s.day || g.tick % 30 || g.quests.racing()) return;
    const f = this.friend(); if (!f) return; const p = g.player.pos, at = g.hide(p.x, p.z, 60, 150); if (!at) return; s.aidDay = s.day; const [kind, side, name] = RIDE[f];
    const n = g.spawnNpc(kind, side, at.x, at.z, at.yaw, 'fight', 1, { gun: s.level >= 6 ? 'hmg' : 'mg', tough: 1.5, tier: Math.min(2, 1 + Math.floor(s.level / 8)) }); n.v.ally = true; n.v.spec = { ...n.v.spec, name }; Object.assign(n.brain, { tag: 'aid', name, decided: true });
    g.traffic.say(n, CRY[f]); g.note(`${name} приходит на помощь`, 'good'); if (dist2(n.v.pos, p) > 200) n.brain.age = 0;
  }
}
