import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { DT, Game } from '../src/sim/game';
import { CFG, GOODS, NAMED, NEWS, TOWNS, keys } from '../src/sim/data';
import { give, loadGame, newGame, type GameState } from '../src/sim/state';
import { makeOffers, midPrice, newDay, refuse } from '../src/sim/economy';
import { buyRare, collectLease, coming, fillOrder, hearNews, leaseRefuse, leaseSum, loanLate, payLoan, running, takeLease, takeLoan, turnPage } from '../src/sim/ledger';
import { Rng } from '../src/sim/rng';
import { idle } from '../src/sim/vehicle';

beforeAll(() => RAPIER.init());
const trader = (n: number, picks: string[] = []): GameState => { const s = newGame(1); s.skills.trade = n; s.picks = picks; s.level = 8; return s; };

describe('третий город', () => {
  it('с третьего уровня зовут в форт, а из форта возят в оба города', () => {
    const s = newGame(1), to = (t: 'port' | 'wells' | 'crown') => new Set(Array.from({ length: 30 }, (_, i) => makeOffers(s, t, new Rng(i))).flat().map((c) => c.to)); expect(to('port').has('crown')).toBe(false); s.level = 3; expect(to('port').has('crown')).toBe(true); expect(to('wells').has('crown')).toBe(true); expect([...to('crown')].sort()).toEqual(['port', 'wells']);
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
    const s = trader(4, ['rare']); s.money = 9999; let named = 0; for (let i = 0; i < 60 && !named; i++) { turnPage(s, new Rng(i)); const r = s.rare.port!; expect(r.trim).toBeTruthy(); expect(r.price).toBeGreaterThan(20); if (r.trim.named) { expect(buyRare(s, 'port')).toBe(true); expect(s.found).toContain(r.trim.named); expect(NAMED[r.trim.named].from).toBe('loot'); named++; } } expect(named).toBe(1);
  });
  it('подкуп уводит обычных бандитов', () => {
    const g = new Game(RAPIER, newGame(1921), 3); g.bandits = false; g.state.skills.trade = 6; g.state.picks = ['bribe']; g.state.money = 100; const p = g.player.pos, q = g.clearSpot(p.x + 25, p.z, 0, 1), n = g.spawnNpc('jackal', 'bandits', q.x, q.z, 0, 'fight', 1); g.collectors.bribe(); expect(n.brain.mood).toBe('flee'); expect(g.state.money).toBeLessThan(100);
  });
});
describe('кредиторы', () => {
  it('грузовик в кредит: после шести контрактов, дороже и с платежом выше отцовского', () => {
    const s = newGame(1); expect(leaseRefuse(s)).toContain('0 из 6'); s.stats.trips = 6; expect(takeLease(s)).toBe(true); expect(s.garage[s.active]!.kind).toBe('medium'); expect(leaseSum(s)).toBeGreaterThan(300); expect(CFG.credit.daily).toBeGreaterThan(CFG.debtPayment * 1.5); newDay(s); newDay(s); s.money = 200; expect(collectLease(s)).toEqual({ result: 'paid', sum: 2 * CFG.credit.daily });
    s.money = 0; for (let i = 0; i < 3; i++) { newDay(s); expect(collectLease(s).result).toBe(i < 2 ? 'late' : 'taken'); } expect(s.garage).toHaveLength(1); expect(s.active).toBe(0); expect(s.garage[0]!.kind).toBe('light'); expect(leaseRefuse(s)).toContain('Второй раз');
  });
  it('заём: переплата, рост после срока и сборщики на дороге', () => {
    const g = new Game(RAPIER, newGame(1921), 7), s = g.state; s.level = 4; const m = s.money; expect(takeLoan(s, 120)).toBe(true); expect(s.money).toBe(m + 120); expect(s.loan!.left).toBe(168); for (let i = 0; i < 7; i++) newDay(s); expect(loanLate(s)).toBe(true); expect(s.loan!.left).toBeGreaterThan(168);
    const r = g.terrain.roads[0]!.pts, a = r[260]!, b = r[262]!; g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), g.terrain); g.director.step = () => {}; g.traffic.step = () => {}; g.rivals.step = () => {}; for (let i = 0; i < 25 / DT && !g.npcs.some((n) => n.brain.tag === 'collector'); i++) { if (g.mode !== 'drive') break; g.step({ ...idle(), aim: g.aim, throttle: 0.6 }); } const crew = g.npcs.filter((n) => n.brain.tag === 'collector'); expect(crew).toHaveLength(2);
    s.money = 999; const q = g.player.pos; crew[0]!.v.place(q.x + 12, q.z, 0, g.terrain); for (let i = 0; i < 60 && g.mode === 'drive'; i++) g.step({ ...idle(), aim: g.aim }); expect(g.dialog?.title).toBe('Сборщики Братства'); g.answer(0); expect(s.loan).toBeNull(); expect(crew.every((n) => n.brain.mood === 'flee')).toBe(true); expect(payLoan(s, 5)).toBe(false);
  });
  it('старое сохранение получает новые поля', () => { const s = JSON.parse(JSON.stringify(newGame(1))) as Record<string, unknown>; for (const k of ['news', 'orders', 'rare', 'lease', 'loan', 'rumors', 'tales', 'sky']) delete s[k]; const t = loadGame(s)!; expect(t.news).toEqual([]); expect(t.loan).toBeNull(); expect(t.sky).toBe('clear'); expect(refuse(t, makeOffers(t, 'port', new Rng(1))[0]!)).toBeNull(); });
});
