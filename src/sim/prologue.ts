/** Пролог: первый рейс с попутчиком, который показывает всё, что нужно в дороге. Слова лежат в src/data/prologue.json. */
import type { Game } from './game';
import { PROLOGUE, TOWNS } from './data';
import type { Controls } from './vehicle';
import { count, give } from './state';
import { dist2, wrap } from './math';

export class Prologue {
  private sum = 0; private yaw: number | null = null; private from = { x: 0, z: 0 }; private hush = 0; private told = -1; private lone = 0; private chatter = 0; private done = new Set<string>();
  constructor(private g: Game) {}
  /** Идёт ли обучение. Пока оно идёт, случайных встреч нет. */
  get on() { return this.g.state.intro >= 0; }
  get step_() { return this.on ? PROLOGUE.steps[this.g.state.intro] ?? null : null; }
  /** Ставит машину на большую дорогу к порту и сажает попутчика. */
  begin() {
    const g = this.g, road = g.gateRoad('port'), at = g.gate('port', road), d = at < road.pts.length / 2 ? 1 : -1, i = at + d * Math.round(PROLOGUE.start / road.step), a = road.pts[i]!, b = road.pts[i - d]!;
    g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), g.terrain); g.state.pos = { x: a.x, z: a.z, yaw: g.player.yaw }; this.from = { x: a.x, z: a.z };
    const [learn, skip] = [PROLOGUE.learn, PROLOGUE.skip]; g.ask({ title: 'Попутчик', speaker: PROLOGUE.name, face: 'none', look: PROLOGUE.look, text: PROLOGUE.hello, options: [{ label: learn[0]!, hint: learn[1]!, run: () => {} }, { label: skip[0]!, hint: skip[1]!, run: () => this.skip() }] });
  }
  skip() { const g = this.g; if (!this.on) return; g.state.intro = -1; for (const n of g.npcs.filter((k) => k.brain.tag === 'lesson')) g.drop(n); g.atGate('port'); g.note('Порт-Мёрси рядом. Кладбище сразу над ним: там ждёт мистер Пайк'); g.emit({ type: 'save' }); }
  /** Экран или действие, которое ждал урок. */
  seen(what: string) { if (this.on) this.done.add(what); }
  private say(text: string) { this.hush = 5 + text.length * 0.04; this.g.emit({ type: 'say', id: this.g.player.id, name: PROLOGUE.name, faction: 'player', text }); }
  private next() { const g = this.g; g.state.intro++; this.sum = 0; this.yaw = null; this.lone = 0; g.emit({ type: 'sound', name: 'loot' }); g.emit({ type: 'save' }); }
  step(c: Controls, dt: number) {
    if (!this.on) return; const g = this.g, s = g.state, S = this.step_; if (!S) { s.intro = -1; return; } this.hush -= dt; this.lone += dt;
    if (this.told !== s.intro) { if (this.hush > 0) return; this.told = s.intro; this.say(S.say); this.enter(S.id); return; }
    if (this.hush < -16 && S.id !== 'fight' && this.chatter < PROLOGUE.chat.length) this.say(PROLOGUE.chat[this.chatter++]!);
    if (this.check(S.id, c, dt)) this.next();
  }
  private enter(id: string) { const g = this.g; if (id === 'shoot') this.target(); if (id === 'repair') { if (!count(g.state, 'part')) give(g.state, 'part'); g.player.state.hp = Math.min(g.player.state.hp, g.player.spec.hp - 20); } if (id === 'repair' || id === 'trunk' || id === 'loot') this.done.delete(id); }
  private check(id: string, c: Controls, dt: number): boolean {
    const g = this.g, p = g.player, fast = Math.abs(p.speed) > 5;
    switch (id) {
      case 'go': return dist2(this.from, p.pos) > 25;
      case 'look': { if (this.lone > 20) return true; const y = Math.atan2(c.aim.x - p.pos.x, c.aim.z - p.pos.z); if (this.yaw !== null) this.sum += Math.abs(wrap(y - this.yaw)); this.yaw = y; return this.sum > 1.2; }
      case 'steer': return (this.sum += fast ? Math.abs(c.steer) * dt : 0) > 1.1 || this.lone > 22;
      case 'brake': return (this.sum += c.handbrake && Math.abs(p.speed) > 4 ? dt : 0) > 0.35 || this.lone > 40;
      case 'shoot': { const t = g.npcs.find((n) => n.brain.tag === 'lesson'); if (t && dist2(t.v.pos, p.pos) < 400) return false; if (g.things.some((q) => q.kind === 'wreck')) return true; this.target(); return false; }
      case 'loot': return this.done.has('loot') || !g.things.some((t) => t.kind === 'wreck' && dist2(t, p.pos) < 400);
      case 'repair': return this.done.has('repair') || !count(g.state, 'part') || p.state.hp >= p.spec.hp;
      case 'trunk': return this.done.has('trunk') || this.lone > 40;
      case 'fight': if (g.npcs.some((n) => n.brain.tag === 'lesson')) return this.lone > 150; if (this.sum) return true; if (this.lone > 1) this.sum = this.foe() ? 1 : 0; return this.lone > 30 && !this.sum;
      default: return false;
    }
  }
  /** Пустая машина у обочины: в ней никого нет, и она не отвечает. */
  private target() {
    const g = this.g, s = g.spotAhead(130, 7), n = g.spawnNpc('jackal', 'bandits', s.x, s.z, s.yaw + 1.3, 'parked', 1, { gun: 'mg', tier: 0, tough: 0.45 }); Object.assign(n.brain, { tag: 'lesson', provoked: true, decided: true, name: 'Брошенный «Шакал»' }); n.v.spec = { ...n.v.spec, name: 'Брошенный «Шакал»' };
  }
  private foe(): boolean {
    const g = this.g, p = g.player.pos, at = g.hide(p.x, p.z, 70, 170); if (!at) return false;
    const n = g.spawnNpc('jackal', 'bandits', at.x, at.z, at.yaw, 'fight', 1, { gun: 'mg', tier: 0, tough: 0.7 }); n.brain.tag = 'lesson'; n.v.power = 0.55; g.note('Бандит!', 'bad'); g.emit({ type: 'sound', name: 'alarm' }); return true;
  }
  /** Приехали: попутчик выходит, а в городе ждут первые советы. */
  arrive() {
    const g = this.g, B = PROLOGUE.bye; if (!this.on) return; g.state.intro = -1; g.quests.reward({ money: B.money, parts: B.parts, xp: B.xp, mark: 'amos' }); this.farewell = B.text;
  }
  /** Прощальные слова показывает экран города, один раз. */ farewell: string | null = null;
  get way() { const p = this.g.player.pos; return this.on ? dist2(p, TOWNS.port) : 0; }
}
