/** Именные соперники: ездят по тем же дорогам, растут вместе с игроком и помнят каждую встречу. */
import { ITEMS } from './trunk';
import type { Game, Npc } from './game';
import { CFG, RIVALS, famOf, keys, type RivalId } from './data';
import { assembleAs } from './gang';
import { changeRep, keep, type RivalState } from './state';
import { dist2 } from './math';

export class Rivals {
  /** Метры до следующей встречи. */ left = 900;
  /** Именная вещь соперника, а у кого она не орудие, ещё и редкое орудие. */
  trophy(id: RivalId) { const g = this.g, l = g.spoils(`rival:${id}`); return l.some((i) => ITEMS[i.id].kind === 'gun') ? l : [...l, g.prize(g.model(famOf(RIVALS[id].gun), 2))]; }
  constructor(private g: Game) {}
  of(id: RivalId): RivalState { return (this.g.state.rivals[id] ??= { met: 0, beat: 0, lost: 0, day: 0 }); }
  done(id: RivalId) { return this.g.state.marks.includes(`rival:${id}`); }
  /** На нагорье соперники и друзья крепче и злее, иначе они слабее обычного бандита. */
  private build(id: RivalId) { const X = CFG.foe.elite, b = assembleAs(RIVALS[id], this.level(id)); b.spec.armor += X.armor; b.spec.hp = this.g.vigor(RIVALS[id].kind, this.level(id), b.spec.armor, true); return b; }
  /** Уровень соперника: выше игрока на один, а после первого поражения на два. */
  private level(id: RivalId) { return this.g.eliteLevel(CFG.foe.elite.over[this.of(id).beat ? 1 : 0]!); }
  /** Деньги соперника растут с его уровнем. */
  private cash(id: RivalId, k: number, lv = this.level(id)) { return Math.round((RIVALS[id].stake + lv * k) * this.g.harsh.ransom); }
  car(): Npc | undefined { return this.g.npcs.find((n) => n.brain.rival); }
  /** Кто сегодня может встретиться. */
  ready(): RivalId[] { const s = this.g.state; return keys(RIVALS).filter((id) => s.level >= RIVALS[id].level && !this.done(id) && this.of(id).day <= s.day); }
  step(dt: number) {
    const g = this.g, me = this.car();
    if (!me) { if ((this.left -= Math.abs(g.player.speed) * dt) > 0 || g.tick % 30 || g.director.busy() || g.quests.racing() || g.giants.awake) return; const list = this.ready(); if (!list.length || !this.ride(g.rng.pick(list))) { this.left = 150; return; } this.left = g.rng.range(CFG.rival.gap[0]!, CFG.rival.gap[1]!); return; }
    if (me.brain.mood === 'travel' && !me.brain.met && dist2(me.v.pos, g.player.pos) < 46) { me.brain.met = true; this.meet(me); }
  }
  /** Выезжает навстречу из-за поворота. */
  ride(id: RivalId, at: { x: number; z: number; yaw: number; dir: number; i: number; road: import('./terrain').Road } | null = this.g.roadAhead(230, 620)): Npc | null {
    if (!at) return null; const g = this.g, R = RIVALS[id], lvl = this.level(id), build = this.build(id), n = g.addNpc(R.kind, 'bandits', at.x, at.z, at.yaw + Math.PI, 'travel', build);
    n.v.power = (0.68 + lvl * 0.028) * g.harsh.post * CFG.foe.buff.dmg; Object.assign(n.brain, { rival: id, level: lvl, tag: 'rival', name: R.name, decided: true, role: R.role, tier: Math.min(3, Math.floor(lvl / 4)), road: at.road, roadI: at.i - at.dir * 2, roadDir: -at.dir, cruise: 11, mines: 5 }); return n;
  }
  private look(id: RivalId) { return { title: RIVALS[id].name, speaker: this.of(id).met ? 'Старый знакомый' : 'Незнакомец на дороге', face: 'none' as const, look: RIVALS[id].look, who: id }; }
  private meet(n: Npc) {
    const g = this.g, id = n.brain.rival!, R = RIVALS[id], r = this.of(id), s = g.state, fee = 10 + s.level * 5, stake = this.cash(id, 5, n.brain.level), text = r.lost > r.beat ? R.won : r.beat ? R.lost : r.met ? R.again : R.hello, mad = r.beat > 0 || r.met >= 2; r.met++;
    const pass = () => { n.brain.tag = 'rival'; r.day = s.day + 1; };
    g.ask({ ...this.look(id), text, options: [
      { label: 'Принять вызов', hint: `Ставка ${stake} $`, run: () => this.fight(n) },
      { label: 'Откупиться', hint: `−${fee} $`, disabled: s.money < fee, run: () => { s.money -= fee; pass(); g.note(`${R.name} пересчитывает деньги и уступает дорогу. На этот раз.`); } },
      { label: mad ? 'Проехать мимо' : 'Не сегодня', hint: mad ? 'Он вряд ли согласится' : 'Он запомнит', run: () => { if (mad) { g.note(`${R.name} не привык к отказам`, 'bad'); this.fight(n); } else { pass(); g.note(`${R.name}: «Дорога одна. Ещё увидимся».`); } } },
    ] });
  }
  fight(n: Npc) {
    const g = this.g, id = n.brain.rival!, R = RIVALS[id]; n.brain.mood = 'fight'; n.brain.provoked = true; n.brain.age = 0; g.emit({ type: 'sound', name: 'alarm' });
    if (R.twin) { const q = n.v.toWorld({ x: 6, y: 0, z: -9 }), c = g.clearSpot(q.x, q.z, n.v.yaw, 1), b = g.addNpc('jackal', 'bandits', c.x, c.z, c.yaw, 'fight', assembleAs({ ...R, kind: 'jackal', frame: 'light', gun: 'hmg', ram: 'spikes', gadget: 'none', hp: 1.1 }, n.brain.level ?? g.state.level)); Object.assign(b.brain, { level: n.brain.level, provoked: true, decided: true, name: R.twin, orbit: -1 }); b.v.spec = { ...b.v.spec, name: R.twin }; }
  }
  /** Вызывается после каждого попадания: в первый раз соперник уходит, во второй сдаётся. */
  hurt(n: Npc) {
    const g = this.g, id = n.brain.rival!, R = RIVALS[id], r = this.of(id), v = n.v; if (n.brain.mood === 'travel') { n.brain.met = true; this.fight(n); } if (n.brain.mood !== 'fight' || v.state.hp > v.spec.hp * 0.28) return; r.beat++;
    if (r.beat === 1) { const cash = this.cash(id, 5, n.brain.level); n.brain.mood = 'flee'; r.day = g.state.day + 2; g.state.money += cash; g.state.stats.earned += cash; g.traffic.say(n, R.run); g.note(`${R.name} отступает и бросает ставку: ${cash} $. Он ещё вернётся, и машина у него будет лучше.`, 'good'); g.gainXp(60); v.state.hp = Math.max(v.state.hp, v.spec.hp * 0.2); return; }
    n.brain.mood = 'surrender'; v.surrendered = true; v.state.hp = Math.max(v.state.hp, v.spec.hp * 0.12); g.surrendered(v);
  }
  parley(n: Npc) {
    const g = this.g, id = n.brain.rival!, R = RIVALS[id], s = g.state, cash = this.cash(id, 8, n.brain.level); n.brain.ransomed = true; const end = (friend: boolean) => { this.close(n); if (friend) { s.marks.push(`friend:${id}`); g.deed('mercy'); } n.brain.mood = 'flee'; n.v.surrendered = false; const t = g.addThing({ kind: 'pile', x: n.v.pos.x + 4, z: n.v.pos.z + 3, yaw: 0, r: 12, label: `Трофеи: ${R.name}`, life: CFG.loot.life, items: g.bundle(this.trophy(id)) }); t.use = () => g.openLoot(t, `Трофеи: ${R.name}`, 'Лежит на обочине, завёрнуто в чистую тряпку.'); };
    g.ask({ ...this.look(id), text: R.fall, options: [
      { label: 'Взять трофей и отпустить', hint: 'Он придёт на помощь, когда станет жарко', run: () => { end(true); changeRep(s, 'bandits', 6); g.note(`${R.name} теперь на вашей стороне. По-своему.`, 'good'); } },
      { label: 'Взять трофей, деньги и детали', hint: `+${cash} $, запчасти +2`, run: () => { end(false); s.money += cash; s.stats.earned += cash; for (let i = 0; i < 2; i++) keep(s, 'part'); n.v.state.parts.gun = 0; g.note(`${R.name} уезжает без груза и без обид. Почти без обид.`, 'good'); } },
    ] });
  }
  /** Соперник больше не вернётся. */
  close(n: Npc) { const id = n.brain.rival!, g = this.g; if (this.done(id)) return; g.state.marks.push(`rival:${id}`); g.deed('rivals'); g.gainXp(140); g.emit({ type: 'sound', name: 'quest' }); }
  /** Игрока подбили при нём. */
  won() { const n = this.car(); if (!n || n.brain.mood !== 'fight') return; const r = this.of(n.brain.rival!); r.lost++; r.day = this.g.state.day + 1; }
  /** Прощённые соперники приезжают на штурм крепости или громадины. */
  help() {
    const g = this.g, list = keys(RIVALS).filter((id) => g.state.marks.includes(`friend:${id}`)); if (!list.length || g.npcs.some((n) => n.brain.tag === 'friend') || g.state.friendDay >= g.state.day) return;
    const p = g.player.pos, at = g.hide(p.x, p.z, 55, 130); if (!at) return; g.state.friendDay = g.state.day; const id = g.rng.pick(list), R = RIVALS[id], n = g.addNpc(R.kind, 'prospectors', at.x, at.z, at.yaw, 'fight', this.build(id)); n.v.power = g.harsh.post; n.v.ally = true; Object.assign(n.brain, { tag: 'friend', name: R.name, decided: true, role: R.role === 'ram' ? 'flank' : R.role, tier: 1 }); g.traffic.say(n, '«Я случайно проезжал мимо. Третий круг подряд».'); g.note(`${R.name} приходит на помощь`, 'good');
  }
}
