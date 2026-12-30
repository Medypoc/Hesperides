/** Бот-водитель: едет по дороге, стреляет с упреждением, отвечает на события. Нужен, чтобы мерить баланс без человека. */
import { DT, type Game } from '../src/sim/game';
import { followRoad, newBrain, steerTo, type Brain } from '../src/sim/ai';
import { active, learn, specOf } from '../src/sim/state';
import { buyItem, buyPrice, buyUpgrade, buyVehicle, donor, fuelPrice, mountGun, moveArms, openOffers, refuel, repair, sellItem, sellPrice, takeContract } from '../src/sim/economy';
import { dist2 } from '../src/sim/math';
import type { Road, Terrain } from '../src/sim/terrain';
import { suits, GOODS, TOWNS, keys, otherTown, type GoodId, type TownId } from '../src/sim/data';

const nets = new WeakMap<Terrain, ReturnType<typeof graph>>();
function graph(roads: Road[]) {
  const pts = roads.flatMap((r) => r.pts), near: number[][] = pts.map(() => []), cell = new Map<string, number[]>(), key = (x: number, z: number) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`; let at = 0;
  for (const r of roads) { r.pts.forEach((_, i) => { if (i) { near[at + i]!.push(at + i - 1); near[at + i - 1]!.push(at + i); } }); at += r.pts.length; }
  pts.forEach((p, i) => { const k = key(p.x, p.z); if (!cell.has(k)) cell.set(k, []); cell.get(k)!.push(i); });
  pts.forEach((p, i) => { for (const a of [-8, 0, 8]) for (const b of [-8, 0, 8]) for (const k of cell.get(key(p.x + a, p.z + b)) ?? []) if (k !== i && !near[i]!.includes(k) && dist2(p, pts[k]!) < 6) near[i]!.push(k); });
  return { pts, near };
}

export class Bot {
  b: Brain = newBrain('travel'); to: TownId = 'wells'; by = { shot: 0, mine: 0, crash: 0 }; hits = { got: 0, dealt: 0 }; log: string[] = []; fights: number[] = []; private fight = 0; private lost = false;
  private was = { x: 0, z: 0 }; private mark = -9;
  constructor(public g: Game) { this.head('wells'); }
head(t: TownId) {
    const g = this.g, goal = g.away(TOWNS[t]) ? g.wayOut(TOWNS[t]) : TOWNS[t]; this.to = t; this.b = newBrain('travel'); this.b.lane = true; this.b.road = { id: 'main', width: 8, step: 4, pts: this.path(g.player.pos, goal) } as Road; this.b.roadI = Math.min(3, this.b.road.pts.length - 1); this.b.roadDir = 1;
  }
  /** Кратчайший путь по всем дорогам: точки соседних дорог ближе шести метров считаются перекрёстком. */
  private path(from: { x: number; z: number }, to: { x: number; z: number }) {
    const T = this.g.terrain, net = (nets.get(T) ?? nets.set(T, graph(T.roads.filter((r) => r.id !== 'dirt'))).get(T))!, { pts, near } = net, pick = (p: { x: number; z: number }) => { let k = 0, d = 1e9; pts.forEach((q, i) => { const e = dist2(q, p); if (e < d) { d = e; k = i; } }); return k; };
    const a = pick(from), b = pick(to), cost = new Float64Array(pts.length).fill(1e9), prev = new Int32Array(pts.length).fill(-1), q = [b]; cost[b] = 0; // Очередь без сортировки: рёбра почти одинаковые, лишние проходы дёшевы.
    for (let h = 0; h < q.length; h++) { const u = q[h]!; for (const v of near[u]!) { const c = cost[u]! + dist2(pts[u]!, pts[v]!) + 0.01; if (c < cost[v]! - 1e-6) { cost[v] = c; prev[v] = u; q.push(v); } } }
    const out = []; for (let k = a; k >= 0; k = prev[k]!) out.push(pts[k]!); return out.length > 4 ? out : [...out, ...Array(4).fill(pts[b]!)];
  }
  tick() {
    const g = this.g; if (g.leaving) { this.log.push(`${g.state.stats.seconds.toFixed(0)}с ${g.leaving.name}`); g.cross(g.leaving); this.head(this.to); } const p = g.player;
    for (const e of g.drain()) { if (e.type === 'hit') { if (e.mine) this.hits.dealt += e.dmg; if (e.own) { this.hits.got += e.dmg; this.by[e.cause] += e.dmg; } } if (e.type === 'toast') this.log.push(`${g.state.stats.seconds.toFixed(0)}с ${e.text}`); if (e.type === 'defeat') this.log.push('ПОРАЖЕНИЕ ' + e.text); }
    if (g.mode === 'dialog') { const o = g.dialog!.options, i = o.findIndex((x) => !x.disabled); this.log.push('диалог: ' + g.dialog!.title + ' → ' + o[i]!.label); g.answer(i); return; }
    if (g.mode === 'loot') { g.lootAll(); g.closeLoot(); const t = g.near; if (t?.kind === 'wreck') g.removeThing(t); return; }
    if (g.mode === 'town') return this.town();
    const foes = g.hostiles().sort((a, b) => dist2(a.v.pos, p.pos) - dist2(b.v.pos, p.pos)), foe = foes[0];
    if (!foe && this.lost) { this.lost = false; const r = this.b.road!.pts; let m = 1e9; r.forEach((q, i) => { const d = dist2(q, p.pos); if (d < m) { m = d; this.b.roadI = i; } }); }
    let c = followRoad(g, p, this.b, p.spec.vmax / 3.6 * 0.85, DT);
    if (foe) {
      this.fight += DT; const d = dist2(foe.v.pos, p.pos), t = d / 150;
      const a = Math.atan2(p.pos.x - foe.v.pos.x, p.pos.z - foe.v.pos.z) + 0.8;
      if (d < 90) c = steerTo(g, p, this.b, foe.v.pos.x + Math.sin(a) * 24, foe.v.pos.z + Math.cos(a) * 24, 14, DT);
      // Человек целится хуже машины: добавляем медленно гуляющую ошибку.
      const e = Math.sin(g.tick / 23) * 1.3 + Math.sin(g.tick / 71) * 1.4;
      c.aim = { x: foe.v.pos.x + foe.v.vel.x * t + e, y: foe.v.pos.y, z: foe.v.pos.z + foe.v.vel.z * t - e }; const G = p.state.guns, k = G[1] && (!G[0] || (suits(G[1], foe.v.state.kind) && !suits(G[0], foe.v.state.kind))) ? 1 : 0; c.fire = d < 60 && !k; c.fire2 = d < 60 && !!k;
      this.lost = true;
    } else {
      if (this.fight > 2) this.fights.push(this.fight); this.fight = 0;
      if (g.stuck > 3 || g.captive || (g.near?.use && g.near.kind === 'wreck')) g.interact();
    }
    // Человек выехал бы из тупика задним ходом, бот четверть минуты топчется и зовёт лебёдку. В бою тоже: врага может заслонять дерево.
    // Если за пятнадцать секунд не продвинулись по пути ни на шаг, прокладываем путь заново: бот кружит вокруг пропущенной точки.
    if (g.tick % 900 === 450) { if (!foe && Math.abs(this.b.roadI! - this.mark) < 3) { g.stuck = 4; g.interact(); this.head(this.to); } this.mark = this.b.roadI!; }
    if (g.tick % 900 === 0) { if (dist2(this.was, p.pos) < 10) { g.stuck = 4; if (foe) g.interact(); } this.was = { x: p.pos.x, z: p.pos.z }; }
    g.step(c);
    // На дорожной заправке топливо втрое дешевле, чем в городе.
    if (g.near?.kind === 'pump' && !foe && g.player.state.fuel < g.player.spec.tank * 0.7 && g.state.money > 20) { const v = g.player.body.linvel(); if (Math.hypot(v.x, v.z) > 8) g.player.body.setLinvel({ x: v.x * 0.5, y: v.y, z: v.z * 0.5 }, true); g.interact(); }
    if (g.atTown === this.to && !foe) g.interact();
  }
  town() {
    const g = this.g, s = g.state, t = g.town; this.log.push(`${s.stats.seconds.toFixed(0)}с ГОРОД ${TOWNS[t].name}: ${s.money}$ hp ${s.garage[s.active]!.hp.toFixed(0)} топливо ${active(s).fuel.toFixed(1)} ур ${s.level}`);
    for (const i of [...s.trunk]) if (i.id !== 'part') sellItem(s, t, i.uid);
    repair(s); for (const c of g.quests.present(t)) for (const k of g.quests.due(t, c)) g.quests.hand(k.id);
    if (!s.garage.some((v) => v.kind === 'medium')) { if (buyVehicle(s, 'medium')) moveArms(s, donor(s)); }
    if (active(s).kind === 'medium') { if (s.money > 110) mountGun(s, 1, 'cannon'); for (const u of ['armor', 'engine'] as const) if (s.money > 110) buyUpgrade(s, u); }
    // BRANCH=trade и так далее: бот учит только одну ветку, так ветки сравнивают между собой.
    const only = process.env.BRANCH; for (const k of ['drive', 'shoot', 'mech', 'trade'] as const) if (!only || only === k) while (learn(s, k) && only);
    // В городе топливо дорогое: доливают столько, чтобы хватило на рейс, остальное на дорожной заправке.
    { const v = active(s), full = specOf(s).tank, want = full * 0.55; if (v.fuel < want) { const m = s.money, keep = Math.max(0, m - Math.ceil((want - v.fuel) * fuelPrice(s, t))); s.money = m - keep; refuel(s, t); s.money += keep; } }
    // Главные задания бот не проходит, а пропуск в форт игрок получает примерно на втором уровне.
    if (s.level >= 2) s.pass = true;
    // Груз берут самый выгодный, без заездов, и едут, куда он велит. Поручения без груза берут по дороге.
    const list = openOffers(s, t).sort((a, b) => b.pay - a.pay), only2 = process.env.HOME_ONLY, box = list.find((c) => c.item && !c.via && !(only2 && this.g.away(TOWNS[c.to])) && takeContract(s, t, c.id) === null), to = box?.to ?? s.contracts.find((c) => c.item && !c.lost)?.to ?? otherTown(t);
    for (const c of list) if (!c.item && c.type !== 'salvage' && s.contracts.length < 3) takeContract(s, t, c.id);
    // Товар берут по выгоде с учётом просевших цен, иначе бот торгует себе в убыток.
    const gain = (k: GoodId) => sellPrice(s, to, k) - buyPrice(s, t, k);
    for (;;) { const k = (keys(GOODS).filter((k) => k !== 'whiskey') as GoodId[]).filter((k) => gain(k) > 1).sort((a, b) => gain(b) - gain(a)).find((k) => buyItem(s, t, k)); if (!k) break; }
    g.leaveTown(); this.head(to);
  }
}
