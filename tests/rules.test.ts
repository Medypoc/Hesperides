import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import * as E from '../src/sim/economy';
import { damage, hitPart } from '../src/sim/combat';
import { Rng } from '../src/sim/rng';
import { active, addXp, cargoFree, loadGame, newGame, newVehicle, repTier, specOf, xpFor } from '../src/sim/state';
import { buyGood, collectDebt, dueSum, buyPrice, buyVehicle, defeat, makeOffers, mountGun, newDay, payDebt, repair, repairCost, sellGood, sellPrice, settle, takeContract } from '../src/sim/economy';
import { CFG, GOODS, QUESTS, keys } from '../src/sim/data';

describe('бой', () => {
  it('урон = max(0,15·A, A − B)', () => { expect(damage(36, 12)).toBe(24); expect(damage(5, 12)).toBeCloseTo(0.75); expect(damage(5, 0)).toBe(5); });
  it('корма уязвимее лба', () => { expect(damage(5, 0)).toBeGreaterThan(damage(5, 5) * 4); });
  it('борт бьёт по колёсам', () => { const r = new Rng(3); const c = Array.from({ length: 60 }, () => hitPart('side', 1, -0.4, 1.5, [1, 1, 2], r)); expect(c.filter((x) => x === 'wheelL').length).toBeGreaterThan(25); });
});
describe('прокачка', () => {
  it('XP(N) = 100·N^1,5', () => { expect(xpFor(1)).toBe(100); expect(xpFor(4)).toBe(800); });
  it('уровень даёт очко навыка', () => { const s = newGame(1); expect(addXp(s, 100 + 283 + 5)).toBe(2); expect(s.level).toBe(3); expect(s.points).toBe(2); expect(s.xp).toBe(5); });
  it('пороги репутации', () => { expect([-60, -20, 0, 30, 70].map((r) => repTier(r).name)).toEqual(['Враг', 'Подозрение', 'Нейтралитет', 'Союзник', 'Свой']); });
});
describe('экономика', () => {
  it('торговля приносит прибыль, но рынок насыщается', () => {
    const s = newGame(1); s.money = 500;
    const buy = buyPrice(s, 'port', 'tins'), sell = sellPrice(s, 'wells', 'tins');
    expect(sell).toBeGreaterThan(buy + 1);
    for (let i = 0; i < 6; i++) expect(buyGood(s, 'port', 'tins')).toBe(true);
    expect(buyGood(s, 'port', 'tins')).toBe(false); // кузов полон
    for (let i = 0; i < 6; i++) sellGood(s, 'wells', 'tins');
    const low = sellPrice(s, 'wells', 'tins'); expect(low).toBeLessThan(sell);
    for (let i = 0; i < 6; i++) newDay(s);
    expect(sellPrice(s, 'wells', 'tins')).toBeGreaterThan(low);
  });
  it('в одном городе нельзя заработать на перепродаже', () => { const s = newGame(1); for (const t of ['port', 'wells'] as const) for (const g of ['tins', 'tools', 'oil', 'copper', 'whiskey'] as const) expect(sellPrice(s, t, g)).toBeLessThan(buyPrice(s, t, g) + 0.5); });
  it('контракт: взять, довезти, получить деньги', () => {
    const s = newGame(1); s.offers.port = makeOffers(s, 'port', new Rng(1));
    const c = s.offers.port.find((x) => x.type === 'delivery')!, m = s.money;
    expect(takeContract(s, 'port', c.id)).toBeNull(); expect(cargoFree(s)).toBe(4);
    expect(settle(s, 'port').done).toHaveLength(0); expect(settle(s, 'wells').done).toHaveLength(1);
    expect(s.money).toBe(m + c.pay);
  });
  it('просрочка долга закрывает кредит, дежурный рейс остаётся', () => {
    const s = newGame(1); s.money = 0; active(s).hp = 10;
    newDay(s); expect(s.debt).toBe(CFG.startDebt); expect(collectDebt(s).result).toBe('late'); expect(repair(s)).toBe('no');
    s.rep.company = -80; s.offers.port = makeOffers(s, 'port', new Rng(1));
    expect(s.offers.port.map((c) => c.type)).toEqual(['duty']);
    takeContract(s, 'port', s.offers.port[0]!.id); expect(active(s).hp).toBeGreaterThanOrEqual(45);
    s.money = 20; expect(payDebt(s, CFG.debtPayment)).toBe(true); expect(s.overdue).toBe(false);
  });
  it('долг списывают только в городе, за все прошедшие дни сразу', () => {
    const s = newGame(1); s.money = 100; for (let i = 0; i < 3; i++) newDay(s);
    expect(s.money).toBe(100); expect(s.debt).toBe(CFG.startDebt); expect(dueSum(s)).toBe(3 * CFG.debtPayment);
    expect(collectDebt(s)).toEqual({ result: 'paid', sum: 45 }); expect(s.money).toBe(55); expect(s.debt).toBe(CFG.startDebt - 45); expect(collectDebt(s).sum).toBe(0);
  });
  it('ремонт в кредит увеличивает долг', () => { const s = newGame(1); s.money = 0; active(s).hp = 40; const c = repairCost(s), d = s.debt; expect(repair(s)).toBe('credit'); expect(s.debt).toBe(d + c); });
  it('поражение оставляет машину и детали, но не груз', () => {
    const s = newGame(1); s.money = 100; s.cargo = { oil: 3 }; active(s).upgrades.front = 1; active(s).hp = 0;
    const r = defeat(s, 0, 0); expect(s.cargo).toEqual({}); expect(s.pile?.goods).toEqual({ oil: 3 }); expect(active(s).upgrades.front).toBe(1); expect(s.money).toBe(100 - r.cost); expect(active(s).hp).toBeGreaterThan(0);
  });
  it('грузовик покупается за 210, второе орудие ставится во второй слот', () => {
    const s = newGame(1); s.money = 210 + 85; expect(mountGun(s, 1, 'cannon')).toBe(false);
    expect(buyVehicle(s, 'medium')).toBe(true); expect(s.garage).toHaveLength(2); expect(mountGun(s, 1, 'cannon')).toBe(true); expect(s.money).toBe(0);
  });
});
describe('сохранение', () => {
  it('переживает JSON и отвергает мусор', () => { const s = newGame(5); s.money = 77; expect(loadGame(JSON.parse(JSON.stringify(s)))?.money).toBe(77); for (const bad of [null, 3, {}, { version: 99 }]) expect(loadGame(bad)).toBeNull(); });
});

describe('правки 0.3', () => {
  beforeAll(async () => { await RAPIER.init(); });
  for (const kind of ['light', 'medium'] as const) it(`${kind}: полного бака хватает на 10 минут полного газа без груза`, () => {
    const g = new Game(RAPIER, newGame(5), 5); g.bandits = false; const s = g.state; s.garage[0] = newVehicle(kind); g.refit();
    const v = s.garage[0]!, sp = specOf(s); v.fuel = sp.tank; const step = (g as unknown as { burnFuel(c: object, on: boolean): void }).burnFuel.bind(g);
    // Держим предельную скорость, чтобы проверить именно расход, а не дорогу.
    Object.defineProperty(g.player, 'speed', { get: () => sp.vmax / 3.6, configurable: true });
    for (let i = 0; i < 600 * 60; i++) step({ throttle: 1 }, true);
    expect(v.fuel).toBeGreaterThan(0); expect(v.fuel).toBeLessThan(sp.tank * 0.15);
  });
  it('обслуживание одной кнопкой чинит, заправляет и берёт деньги один раз', () => {
    const s = newGame(5), v = active(s); v.hp = 40; v.fuel = 3; s.money = 500; const cost = E.serviceCost(s, 'port');
    expect(s.money).toBe(500); expect(E.service(s, 'port')).toBe(true); expect(s.money).toBe(500 - cost); expect(v.hp).toBe(specOf(s).hp); expect(v.fuel).toBeCloseTo(specOf(s).tank, 0); expect(E.serviceCost(s, 'port')).toBe(0);
  });
  it('торг не даёт зарабатывать, не выезжая из города', () => {
    const s = newGame(5); s.skills.trade = 3; for (const t of ['port', 'wells'] as const) for (const k of keys(GOODS)) expect(E.sellPrice(s, t, k)).toBeLessThanOrEqual(E.buyPrice(s, t, k));
  });
});

describe('правки 0.4', () => {
  beforeAll(async () => { await RAPIER.init(); });
  const shoot = (g: Game, n: Game['npcs'][0], dmg = 9999) => g.wound(n.v, dmg, 'rear', { x: 0, y: 0, z: -1 }, 1, g.player, n.v.pos);
  it('убивать сдавшегося невыгодно: репутация падает, добычи и опыта нет', () => {
    const g = new Game(RAPIER, newGame(5), 5); g.bandits = false; const s = g.state, p = g.player.pos, n = g.spawnNpc('jackal', 'bandits', p.x + 9, p.z, 0, 'surrender', 1); n.v.surrendered = true; g.surrendered(n.v);
    for (let i = 0; i < 100 && !g.dialog; i++) g.step({ throttle: 0, steer: 0, handbrake: true, boost: false, fire: false, device: false, aim: g.aim });
    expect(g.dialog?.title).toBe('Белый платок'); g.answer(0); while (g.tick - n.brain.truce! <= 91) g.step({ throttle: 0, steer: 0, handbrake: true, boost: false, fire: false, device: false, aim: g.aim });
    const rep = { ...s.rep }, xp = s.xp, kills = s.stats.kills, things = g.things.length; shoot(g, n);
    expect(n.v.dead).toBe(true); expect(s.rep.bandits).toBe(rep.bandits - 25); for (const f of ['company', 'british', 'prospectors'] as const) expect(s.rep[f]).toBe(rep[f] - 10);
    expect(s.xp).toBe(xp); expect(s.stats.kills).toBe(kills); expect(g.things.length).toBe(things);
  });
  it('пули, выпущенные до белого флага, предательством не считаются', () => {
    const g = new Game(RAPIER, newGame(5), 5); g.bandits = false; const p = g.player.pos, n = g.spawnNpc('jackal', 'bandits', p.x + 40, p.z, 0, 'surrender', 1); n.v.surrendered = true; g.surrendered(n.v); const r = g.state.rep.company; shoot(g, n); expect(g.state.rep.company).toBe(r + 1);
  });
  it('пост Компании бывает только на мосту', () => {
    const g = new Game(RAPIER, newGame(5), 5), T = g.terrain; let posts = 0, none = 0;
    for (const road of T.roads) for (let i = 30; i < road.pts.length - 30; i += 9) for (const dir of [1, -1]) {
      const a = road.pts[i]!, b = road.pts[i + dir]!; g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), T); g.things = g.things.filter((t) => t.kind !== 'checkpoint'); g.director.fire('checkpoint');
      const t = g.things.find((x) => x.kind === 'checkpoint'); if (!t) { none++; continue; } posts++; expect(Math.min(...T.bridges.map((m) => Math.hypot(m.x - t.x, m.z - t.z)))).toBeLessThan(6);
    }
    expect(posts).toBeGreaterThan(5); expect(none).toBeGreaterThan(5);
  });
  it('в начале открыты два контракта и одно дело, дальше больше', () => {
    const g = new Game(RAPIER, newGame(5), 5), s = g.state; g.refreshOffers(); const free = () => keys(QUESTS).filter((id) => g.quests.status(id) === 'available');
    expect(E.openOffers(s, 'port').map((c) => c.type).sort()).toEqual(['delivery', 'express']); expect(free()).toEqual(['signature']); expect(g.quests.working('port')).toHaveLength(0);
    s.money = 5; expect(E.openOffers(s, 'port').some((c) => c.type === 'duty')).toBe(true); s.money = 50;
    s.level = 2; expect(E.openOffers(s, 'port')).toHaveLength(3); expect(g.quests.working('port').length).toBeLessThanOrEqual(1);
    s.quests.signature = { stage: 0, n: 0, done: true }; expect(free().sort()).toEqual(['caravan', 'photos']);
  });
});
