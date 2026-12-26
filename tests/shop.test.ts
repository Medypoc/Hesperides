/** Склад, скупка, продажа машин и обломки в сохранении: 0.34. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import * as E from '../src/sim/economy';
import { DEPOT, STASH, active, depot, give, keep, loadGame, newGame, stock, store, type GameState } from '../src/sim/state';
import { CFG, VEHICLES, WEAPONS } from '../src/sim/data';
import { qty, stow } from '../src/sim/trunk';
beforeAll(() => RAPIER.init());
const again = (s: GameState) => loadGame(JSON.parse(JSON.stringify(s)))!;
const start = () => { const s = newGame(1); s.trunk = []; return s; };

describe('склад', () => {
  it('товар остаётся в своём городе, а орудия и запчасти доступны везде', () => {
    const s = start(); for (const id of ['copper', 'mg', 'part'] as const) expect(store(s, { uid: s.nextId++, id, x: 0, y: 0, rot: 0 })).toBe(true);
    expect(s.stash.map((i) => i.id)).toEqual(['mg', 'part']); expect(depot(s).map((i) => i.id)).toEqual(['copper']); expect(stock(s, 'copper')).toBe(1);
    s.lastTown = 'wells'; expect(depot(s)).toEqual([]); expect(stock(s, 'copper')).toBe(0); expect(stock(s, 'part')).toBe(1);
    s.lastTown = 'port'; s.post = 0; expect(depot(s)).toEqual([]); s.post = null; expect(stock(again(s), 'copper')).toBe(1);
  });
  it('старое сохранение: товары с общего склада никуда не пропадают', () => {
    const s = start(), old = JSON.parse(JSON.stringify(s)); old.lastTown = 'wells'; delete old.depots; delete old.sold; delete old.wrecks; for (let i = 0; i < 90; i++) stow(old.stash, STASH, { uid: 500 + i, id: 'tins', x: 0, y: 0, rot: 0 });
    const l = again(old), all = Object.values(l.depots).flat(); expect(l.stash).toEqual([]); expect(all.reduce((n, i) => n + qty(i), 0)).toBe(90); expect(l.depots.wells!.length).toBe((DEPOT[0] * DEPOT[1]) / 2); expect(l.sold).toEqual([]);
  });
});
describe('скупка', () => {
  it('цена меди падает примерно на доллар за штуку, а «Льюис» стоит 14 $', () => {
    const s = start(); for (let i = 0; i < 4; i++) give(s, 'copper'); const p = E.sellPrice(s, 'port', 'copper'); E.sellItem(s, 'port', s.trunk[0]!.uid, 1); expect(p - E.sellPrice(s, 'port', 'copper')).toBeLessThanOrEqual(1);
    expect(E.bidPrice(s, 'port', 'lewis')).toBe(Math.round(WEAPONS.lewis.price * 0.3));
  });
  it('проданное возвращают за те же деньги, и цена товара встаёт на место', () => {
    const s = start(); for (let i = 0; i < 3; i++) give(s, 'copper'); give(s, 'mg'); const cash = s.money, uid = s.trunk[0]!.uid; expect(E.bidStack(s, 'port', s.trunk[0]!)).toBeGreaterThan(0); expect(s.sold).toEqual([]);
    E.sellItem(s, 'port', uid, 1); E.sellItem(s, 'port', uid); E.sellItem(s, 'port', s.trunk[0]!.uid); expect(s.sold.map((k) => [k.item.id, qty(k.item)])).toEqual([['mg', 1], ['copper', 3]]);
    for (const k of [...s.sold]) expect(E.buyBack(s, 'port', k.item.uid)).toBe(true); expect(s.money).toBe(cash); expect(s.market.port.copper).toBeCloseTo(0); expect(s.stats.earned).toBe(0); expect(s.sold).toEqual([]); expect(stock(s, 'copper')).toBe(3);
    E.sellItem(s, 'port', s.trunk[0]!.uid); s.money = 0; expect(E.buyBack(s, 'port', s.sold[0]!.item.uid)).toBe(false);
  });
  it('на разнице цен заработать нельзя: купил такой же товар, вернуть прежний нельзя', () => {
    const s = start(); s.money = 500; give(s, 'copper'); E.sellItem(s, 'port', s.trunk[0]!.uid); expect(E.buyItem(s, 'port', 'oil')).toBe(true); expect(s.sold).toHaveLength(1); expect(E.buyItem(s, 'port', 'copper')).toBe(true); expect(s.sold).toEqual([]);
  });
  it('после отъезда вернуть уже нечего', () => {
    const s = start(), g = new Game(RAPIER, s, 5); g.enterTown('port'); give(s, 'mg'); E.sellItem(s, 'port', s.trunk[0]!.uid); expect(s.sold).toHaveLength(1); g.leaveTown(); expect(s.sold).toEqual([]); g.world.free();
  });
});
describe('машины', () => {
  const two = () => { const s = start(); s.money = 5000; s.quests.floor = { stage: 0, n: 0, done: true }; expect(E.buyVehicle(s, 'medium')).toBe(true); return s; };
  it('новая машина без орудий и патронов, свои переставляют одной кнопкой', () => {
    const s = two(), old = s.garage[0]!, mg = old.ammo.mg; expect(active(s).guns).toEqual([null, null]); expect(active(s).ammo.mg).toBe(0); old.trims = [{ tunes: ['charge'] }];
    expect(E.donor(s)).toBe(0); expect(E.moveArms(s, 0)).toBe(true); expect(active(s).guns).toEqual(['lewis', null]); expect(active(s).trims![0]).toEqual({ tunes: ['charge'] }); expect(active(s).ammo.mg).toBe(mg); expect(old.guns).toEqual([null]); expect(E.donor(s)).toBe(-1);
  });
  it('за машину дают половину, орудия и приборы остаются, купленные детали уходят вместе с ней', () => {
    const s = two(); active(s); s.garage[0]!.hp = 1e4; const bare = E.carWorth(s, 0); expect(bare).toBe(Math.round(VEHICLES.light.price * CFG.carResale)); s.owned.push('light:wheels:field'); expect(E.carWorth(s, 0)).toBeGreaterThan(bare); s.garage[0]!.dash = [{ id: 'gizmo', trim: { affix: 'swift' } }] as never;
    const cash = s.money, p = E.carWorth(s, 0); expect(E.sellVehicle(s, 1)).toBe(false); expect(E.sellVehicle(s, 0)).toBe(true); expect(s.money).toBe(cash + p); expect(s.garage).toHaveLength(1); expect(active(s).kind).toBe('medium'); expect(s.owned).toEqual([]); expect(s.stash.map((i) => i.id)).toEqual(['lewis', 'gizmo']); expect(E.sellVehicle(s, 0)).toBe(false);
  });
  it('если снятое некуда положить, машину не продать и ничего не теряется', () => {
    const s = two(); while (keep(s, 'part')); const n = s.stash.length + s.trunk.length; expect(E.carStuck(s, 0)).toBe('room'); expect(E.sellVehicle(s, 0)).toBe(false); expect(s.garage).toHaveLength(2); expect(s.garage[0]!.guns).toEqual(['lewis']); expect(s.stash.length + s.trunk.length).toBe(n);
  });
  it('машину отца можно продать и с дырой: чинить её после покупки другой машины не просят', () => { const s = two(); expect(s.marks).toContain('car:other'); expect(E.carStuck(s, 0)).toBeNull(); });
  it('инструменты стоят 100 $ в любом городе, скупают их дешевле, а особых заказов на них нет', () => {
    const s = start(); s.rep.company = 60; for (const t of ['port', 'wells', 'crown', 'copper', 'evergreen'] as const) { expect(E.buyPrice(s, t, 'tools'), t).toBe(100); expect(E.sellPrice(s, t, 'tools'), t).toBeLessThan(50); }
  });
});
describe('обломки', () => {
  it('добыча и деньги лежат на месте и после загрузки', () => {
    const s = start(), g = new Game(RAPIER, s, 5); g.bandits = false; const p = g.player.pos;
    for (let i = 0; i < 12; i++) { const e = g.spawnNpc('jackal', 'bandits', p.x + 30, p.z, 0, 'fight', 1); g.wound(e.v, 9999, 'rear', { x: 0, y: 0, z: -1 }, 1, g.player, e.v.pos); }
    const t = g.things.filter((k) => k.kind === 'wreck' && k.items!.length)[0]!, n = g.things.filter((k) => k.kind === 'wreck').length, l = again(g.snapshot()), h = new Game(RAPIER, l, 5), w = h.things.filter((k) => k.kind === 'wreck'); expect(w).toHaveLength(n);
    const u = w.find((k) => k.items![0]?.uid === t.items![0]!.uid)!; expect([u.x, u.z, u.items, u.life]).toEqual([t.x, t.z, t.items, t.life]); const cash = l.money; expect(t.money).toBeGreaterThan(0); u.use!(); expect(l.money).toBe(cash + t.money!); expect(h.loot!.items).toEqual(t.items);
    g.world.free(); h.world.free();
  });
});
