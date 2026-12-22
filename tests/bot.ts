/** Бот-водитель: едет по дороге, стреляет с упреждением, отвечает на события. Нужен, чтобы мерить баланс без человека. */
import { DT, type Game } from '../src/sim/game';
import { followRoad, newBrain, steerTo, type Brain } from '../src/sim/ai';
import { active, learn } from '../src/sim/state';
import { buyAmmo, buyItem, buyPrice, buyUpgrade, buyVehicle, mountGun, openOffers, refuel, repair, sellItem, sellPrice, takeContract } from '../src/sim/economy';
import { dist2 } from '../src/sim/math';
import { GOODS, TOWNS, keys, otherTown, type GoodId, type TownId } from '../src/sim/data';

export class Bot {
  b: Brain = newBrain('travel'); to: TownId = 'wells'; by = { shot: 0, mine: 0, crash: 0 }; hits = { got: 0, dealt: 0 }; log: string[] = []; fights: number[] = []; private fight = 0; private lost = false;
  private was = { x: 0, z: 0 };
  constructor(public g: Game) { this.head('wells'); }
  head(t: TownId) { this.to = t; this.b = newBrain('travel'); this.b.lane = true; this.b.road = this.g.terrain.roads[0]!; const n = this.g.terrain.nearestRoad(this.g.player.pos.x, this.g.player.pos.z); this.b.roadI = n?.road.id === 'main' ? n.i : this.g.gate(otherTown(t)); this.b.roadDir = t === 'wells' ? 1 : -1; }
  tick() {
    const g = this.g, p = g.player;
    for (const e of g.drain()) { if (e.type === 'hit') { if (e.mine) this.hits.dealt += e.dmg; if (e.own) { this.hits.got += e.dmg; this.by[e.cause] += e.dmg; } } if (e.type === 'toast') this.log.push(`${g.state.stats.seconds.toFixed(0)}с ${e.text}`); if (e.type === 'defeat') this.log.push('ПОРАЖЕНИЕ ' + e.text); }
    if (g.mode === 'dialog') { const o = g.dialog!.options, i = o.findIndex((x) => !x.disabled); this.log.push('диалог: ' + g.dialog!.title + ' → ' + o[i]!.label); g.answer(i); return; }
    if (g.mode === 'loot') { g.lootAll(); g.closeLoot(); const t = g.near; if (t?.kind === 'wreck') g.removeThing(t); return; }
    if (g.mode === 'town') return this.town();
    const foes = g.hostiles().sort((a, b) => dist2(a.v.pos, p.pos) - dist2(b.v.pos, p.pos)), foe = foes[0];
    if (!foe && this.lost) { this.lost = false; const r = this.b.road!.pts; let m = 1e9; r.forEach((q, i) => { const d = dist2(q, p.pos); if (d < m) { m = d; this.b.roadI = i; } }); }
    let c = followRoad(g, p, this.b, p.spec.vmax / 3.6 * 0.85, DT);
    if (foe && p.state.ammo.mg > 0) {
      this.fight += DT; const d = dist2(foe.v.pos, p.pos), t = d / 150;
      const a = Math.atan2(p.pos.x - foe.v.pos.x, p.pos.z - foe.v.pos.z) + 0.8;
      if (d < 90) c = steerTo(g, p, this.b, foe.v.pos.x + Math.sin(a) * 24, foe.v.pos.z + Math.cos(a) * 24, 14, DT);
      // Человек целится хуже машины: добавляем медленно гуляющую ошибку.
      const e = Math.sin(g.tick / 23) * 1.3 + Math.sin(g.tick / 71) * 1.4;
      c.aim = { x: foe.v.pos.x + foe.v.vel.x * t + e, y: foe.v.pos.y, z: foe.v.pos.z + foe.v.vel.z * t - e }; c.fire = c.fire2 = d < 60 && (p.heat[0] ?? 0) < 0.8;
      this.lost = true;
    } else {
      if (this.fight > 2) this.fights.push(this.fight); this.fight = 0;
      if (g.stuck > 3 || (g.near?.use && g.near.kind === 'wreck')) g.interact();
    }
    // Человек выехал бы из тупика задним ходом, бот четверть минуты топчется и зовёт лебёдку. В бою тоже: врага может заслонять дерево.
    if (g.tick % 900 === 0) { if (dist2(this.was, p.pos) < 10) { g.stuck = 4; if (foe) g.interact(); } this.was = { x: p.pos.x, z: p.pos.z }; }
    g.step(c);
    if (g.atTown === this.to && !foe) g.interact();
  }
  town() {
    const g = this.g, s = g.state, t = g.town; this.log.push(`${s.stats.seconds.toFixed(0)}с ГОРОД ${TOWNS[t].name}: ${s.money}$ долг ${s.debt} hp ${s.garage[s.active]!.hp.toFixed(0)} топливо ${active(s).fuel.toFixed(1)} ур ${s.level}`);
    for (const i of [...s.trunk]) if (i.id !== 'part') sellItem(s, t, i.uid);
    repair(s);
    if (!s.garage.some((v) => v.kind === 'medium')) buyVehicle(s, 'medium');
    if (active(s).kind === 'medium') { if (s.money > 110) mountGun(s, 1, 'cannon'); while (active(s).guns.includes('cannon') && active(s).ammo.cannon < 12 && buyAmmo(s, 'cannon')); for (const u of ['armor', 'engine'] as const) if (s.money > 110) buyUpgrade(s, u); }
    // BRANCH=trade и так далее: бот учит только одну ветку, так ветки сравнивают между собой.
    const only = process.env.BRANCH; for (const k of ['drive', 'shoot', 'mech', 'trade'] as const) if (!only || only === k) while (learn(s, k) && only);
    while (active(s).ammo.mg < 240 && buyAmmo(s, 'mg'));
    refuel(s, t);
    for (const c of [...openOffers(s, t)].sort((a, b) => b.pay - a.pay)) if (c.type !== 'salvage' && c.to !== 'crown' && s.contracts.length < 3 && (c.type !== 'duty' || !s.contracts.length)) takeContract(s, t, c.id);
    // Товар берут по выгоде с учётом просевших цен, иначе бот торгует себе в убыток.
    const to = otherTown(t), gain = (k: GoodId) => sellPrice(s, to, k) - buyPrice(s, t, k);
    for (;;) { const k = (keys(GOODS).filter((k) => k !== 'whiskey') as GoodId[]).filter((k) => gain(k) > 1).sort((a, b) => gain(b) - gain(a)).find((k) => buyItem(s, t, k)); if (!k) break; }
    g.leaveTown(); this.head(otherTown(t));
  }
}
