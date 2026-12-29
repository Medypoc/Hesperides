import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game';
import { GOODS, NAMED, NEWS, TOWNS, keys, type TownId } from '../src/sim/data';
import { give, loadGame, newGame, type GameState } from '../src/sim/state';
import { ITEMS } from '../src/sim/trunk';
import { buyArm, buyGear, gears, lock, makeOffers, rack, midPrice, newDay, refuse, settle, worn } from '../src/sim/economy';
import { coming, fillOrder, hearNews, running, turnPage } from '../src/sim/ledger';
import { Rng } from '../src/sim/rng';

beforeAll(() => RAPIER.init());
const trader = (n: number, picks: string[] = []): GameState => { const s = newGame(1); s.skills.trade = n; s.picks = picks; s.level = 8; return s; };

describe('третий город', () => {
  it('города открываются с уровнем, а возят во все открытые', () => {
    const s = newGame(1); s.high = true; const to = (t: TownId) => ((s.trail = [t]), new Set(Array.from({ length: 90 }, (_, i) => makeOffers(s, t, new Rng(i))).flat().map((c) => c.to))); expect([...to('port')].sort()).toEqual(['crown', 'wells']); s.level = 2; expect(to('wells').has('copper')).toBe(true); expect(to('wells').has('evergreen')).toBe(false); s.level = 3; for (const [i, t] of keys(TOWNS).entries()) expect([...((s.day = i + 1), to(t))].filter((k) => k !== t), t).toHaveLength(4);
  });
  it('дорогу, по которой только что ездили, предлагают реже и дешевле', () => {
    const s = newGame(1); s.high = true; s.level = 5; s.trail = ['port', 'wells', 'port']; let same = 0, n = 0; for (let i = 0; i < 200; i++) for (const c of makeOffers(s, 'port', new Rng(i))) if (c.item && c.type !== 'duty') { n++; if (c.to === 'wells') same++; } expect(same / n).toBeLessThan(0.12); expect(worn(s, 'port', 'wells')).toBe(true); expect(worn(s, 'port', 'crown')).toBe(false);
  });
  it('груз с заездом не примут без отметки', () => {
    const s = newGame(1); s.level = 4; const c = Array.from({ length: 300 }, (_, i) => makeOffers(s, 'port', new Rng(i))).flat().find((k) => k.via)!; expect(c).toBeTruthy(); s.contracts = [c]; expect(settle(s, c.to).done).toHaveLength(0); c.seen = true; expect(settle(s, c.to).done).toHaveLength(1);
  });
  it('у каждого товара есть город подешевле и город подороже', () => { for (const g of keys(GOODS)) { const p = keys(TOWNS).map((t) => GOODS[g][t]); expect(Math.max(...p) / Math.min(...p), g).toBeGreaterThan(1.3); } });
});
describe('новости', () => {
  it('слух опережает новость, цена меняется и возвращается', () => {
    const s = newGame(1), rng = new Rng(4); while (!s.news.length) turnPage(s, rng); const n = s.news[0]!, N = NEWS[n.id]!, g = keys(N.shift)[0]!, was = midPrice(s, N.town, g); expect(running(s)).toHaveLength(0); expect(coming(s)).toHaveLength(1); expect(hearNews(s)).toBe(N.rumor); expect(hearNews(s)).toBeNull();
    s.day = n.from; expect(midPrice(s, N.town, g) / was).toBeCloseTo(1 + N.shift[g]!, 5); s.day = n.until; expect(midPrice(s, N.town, g)).toBeCloseTo(was, 5); turnPage(s, new Rng(1)); expect(s.news.includes(n)).toBe(false);
  });
  it('новости есть про каждый город и часто сменяются', () => { for (const t of keys(TOWNS)) expect(NEWS.filter((n) => n.town === t).length).toBeGreaterThan(2); const s = newGame(1), rng = new Rng(2); let live = 0; for (let d = 0; d < 60; d++) { newDay(s); turnPage(s, rng); live += running(s).length; } expect(live / 60).toBeGreaterThan(0.6); });
});
describe('ветка торговли', () => {
  it('особый заказ платит в полтора раза больше', () => {
    const s = trader(3); let t = 0; while (!s.orders.port) turnPage(s, new Rng(t++)); const o = s.orders.port!, m = s.money; expect(o.pay).toBeGreaterThan(midPrice(s, 'port', o.good) * o.n * 1.4); expect(fillOrder(s, 'port')).toBe(false); s.garage[0]!.kit = 'rack'; for (let i = 0; i < o.n; i++) give(s, o.good); if (fillOrder(s, 'port')) expect(s.money).toBe(m + o.pay); expect(trader(1).orders.port).toBeUndefined();
  });
  it('редкость дня имеет свойство, именная вещь попадает в найденные', () => {
    const s = trader(4, ['rare']); s.money = 9999; let named = 0; for (let i = 0; i < 60 && !named; i++) { turnPage(s, new Rng(i)); const r = s.rare.port!; expect(r.trim).toBeTruthy(); const gun = ITEMS[r.id].kind === 'gun', on = (gun ? rack : gears)(s, 'port').find((k) => k.uid === r.uid)!; expect(on.trim).toEqual(r.trim); expect(lock(s, 'port', on)).toBeNull(); if (r.trim.named) { expect(gun ? buyArm(s, 'port', on.uid, 'trunk') : !!buyGear(s, 'port', on.uid)).toBe(true); expect(s.found).toContain(r.trim.named); expect(NAMED[r.trim.named].from).toBe('loot'); named++; } } expect(named).toBe(1);
  });
  it('подкуп уводит обычных бандитов', () => {
    const g = new Game(RAPIER, newGame(1921), 3); g.bandits = false; g.state.skills.trade = 6; g.state.picks = ['bribe']; g.state.money = 100; const p = g.player.pos, q = g.clearSpot(p.x + 25, p.z, 0, 1), n = g.spawnNpc('jackal', 'bandits', q.x, q.z, 0, 'fight', 1); g.collectors.bribe(); expect(n.brain.mood).toBe('flee'); expect(g.state.money).toBeLessThan(100);
  });
});
describe('старые сохранения', () => {
  it('машину в кредит больше не дают, а взятая раньше остаётся без платежей', () => {
    const s = JSON.parse(JSON.stringify(newGame(1))); s.garage.push({ ...s.garage[0], kind: 'medium' }); s.active = 1; s.lease = { left: 300, due: 4, missed: 2 }; s.lapsed = true; const m = s.money, t = loadGame(s)!;
    expect('lease' in t || 'lapsed' in t).toBe(false); newDay(t); expect(t.garage.map((v) => v.kind)).toEqual(['light', 'medium']); expect(t.money).toBe(m);
  });
  it('долг и заём из прошлых версий исчезают, а главная история начинается сначала', () => {
    const s = JSON.parse(JSON.stringify(newGame(1))), m = s.money; Object.assign(s, { debt: 900, overdue: true, dueDays: 6, missed: 3, loan: { left: 200, due: 1 }, ending: 'end:law', apples: 1 }); s.marks.push('doe:sold', 'marta:broken', 'light:on'); s.quests = { signature: { stage: 0, n: 0, done: true }, tree: { stage: 1, n: 0 }, flour: { stage: 0, n: 0, done: true } }; s.trunk.push({ uid: 990, id: 'packet', x: 4, y: 2, rot: 0, quest: 'tree' });
    const t = loadGame(s)!; for (const k of ['debt', 'overdue', 'loan']) expect(k in t, k).toBe(false); expect(t.money).toBe(m); expect(t.ending).toBeNull(); expect(t.marks).toEqual(['light:on']); expect(t.apples).toBe(0); expect(Object.keys(t.quests)).toEqual(['flour']); expect(t.trunk.some((i) => i.uid === 990)).toBe(false);
    const g = new Game(RAPIER, t, 3); g.quests.chain(); expect(g.quests.status('grave')).toBe('active');
  });
  it('старое сохранение получает новые поля', () => { const s = JSON.parse(JSON.stringify(newGame(1))) as Record<string, unknown>; for (const k of ['news', 'orders', 'rare', 'lease', 'tales', 'sky']) delete s[k]; const t = loadGame(s)!; expect(t.news).toEqual([]); expect(t.sky).toBe('clear'); expect(refuse(t, makeOffers(t, 'port', new Rng(1))[0]!)).toBeNull(); });
});
