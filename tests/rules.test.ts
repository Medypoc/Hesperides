import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import * as E from '../src/sim/economy';
import { damage, dps, hitPart } from '../src/sim/combat';
import { Rng } from '../src/sim/rng';
import { active, addXp, buildSpec, count, give, loadGame, newGame, newVehicle, repTier, specOf, stock, take, xpFor } from '../src/sim/state';
import { buyItem, buyPrice, buyVehicle, defeat, makeOffers, mountGun, newDay, repair, sellItem, sellPrice, settle, takeContract } from '../src/sim/economy';
import { BEDS, CABS, GOODS, GUNS, POIS, QUESTS, TOWNS, VEHICLES, WEAPONS, isPlace, keys, models, stepOf } from '../src/sim/data';
import { assemble } from '../src/sim/gang';
import { ITEMS, area, cells, fits, mend, qty, repack, spin, stow, used, type Item, type ItemId } from '../src/sim/trunk';

describe('бой', () => {
  it('урон = max(0,15·A, A − B)', () => { expect(damage(36, 12)).toBe(24); expect(damage(5, 12)).toBeCloseTo(0.75); expect(damage(5, 0)).toBe(5); });
  it('броню грузовика вражеский пулемёт почти не берёт, а пушка берёт', () => { const a = specOf({ ...newGame(1), garage: [newVehicle('medium')] }).armor; expect(damage(WEAPONS.mg.foe!, a) / WEAPONS.mg.foe!).toBeLessThan(0.5); expect(damage(WEAPONS.cannon.power, a) / WEAPONS.cannon.power).toBeGreaterThan(0.9); });
  it('урон орудий в секунду растёт с ценой и по жести, и по броне', () => {
    const list = (['lewis', 'mg', 'shotgun', 'hmg', 'cannon', 'rocket'] as const).map((k) => WEAPONS[k]); for (const armor of [2, 3, 5]) for (let i = 1; i < list.length; i++) { expect(list[i]!.price).toBeGreaterThan(list[i - 1]!.price); if (armor < 5 || i > 2) expect(dps(list[i]!, armor), `${list[i]!.name}, броня ${armor}`).toBeGreaterThan(dps(list[i - 1]!, armor)); }
    const dear = GUNS.filter((k) => WEAPONS[k].dear).sort((a, b) => WEAPONS[a].price - WEAPONS[b].price); for (let i = 0; i < dear.length; i++) { const k = dear[i]!; expect(models(WEAPONS[k].fam)).not.toContain(k); for (const m of models(WEAPONS[k].fam).filter((q) => stepOf(q) < 3)) expect(dps(WEAPONS[k], 4), k).toBeGreaterThan(dps(WEAPONS[m], 4) * 1.15); if (i) expect(dps(WEAPONS[k], 4), k).toBeGreaterThan(dps(WEAPONS[dear[i - 1]!], 4)); }
    expect(dps(WEAPONS.flamer, 2)).toBeGreaterThan(dps(WEAPONS.mg, 2)); expect(dps(WEAPONS.harpoon, 3)).toBeLessThan(dps(WEAPONS.mg, 3)); expect(dps(WEAPONS.hmg)).toBeLessThan((WEAPONS.hmg.power * WEAPONS.hmg.pellets) / WEAPONS.hmg.interval);
  });
  it('начинают с медленного «Льюиса», «Крикет» вдвое чаще и слабее в попадании, но сильнее в секунду', () => {
    const a = WEAPONS.lewis, b = WEAPONS.mg; expect(newGame(1).garage[0]!.guns).toEqual(['lewis']); expect(models('mg')).toEqual(['lewis', 'mg', 'madsen']); expect(a.interval / b.interval).toBeCloseTo(2); expect(b.power).toBeLessThan(a.power); for (const armor of [0, 1, 2, 3, 5]) expect(dps(b, armor)).toBeGreaterThan(dps(a, armor));
  });
  it('борт бьёт по колёсам', () => { const r = new Rng(3); const c = Array.from({ length: 60 }, () => hitPart('side', 1, -0.4, 1.5, [1, 1, 2], r)); expect(c.filter((x) => x === 'wheelL').length).toBeGreaterThan(25); });
});
describe('прокачка', () => {
  it('XP(N) = 256·N^1,3, вдвое дольше прежнего', () => { expect(xpFor(1)).toBe(256); expect(xpFor(4)).toBe(1552); });
  it('машины, кабины и кузова стоят как многие рейсы', () => { expect(VEHICLES.medium.price).toBeGreaterThan(650); expect(VEHICLES.buggy.price).toBeGreaterThan(500); for (const k of ['light', 'medium', 'buggy'] as const) for (const p of [...Object.values(CABS[k]), ...Object.values(BEDS[k])]) if (p.price) expect(p.price).toBeGreaterThan(200); });
  it('уровень даёт очко навыка', () => { const s = newGame(1); expect(addXp(s, xpFor(1) + xpFor(2) + 5)).toBe(2); expect(s.level).toBe(3); expect(s.points).toBe(2); expect(s.xp).toBe(5); });
  it('пороги репутации', () => { expect([-60, -20, 0, 30, 70].map((r) => repTier(r).name)).toEqual(['Враг', 'Подозрение', 'Нейтралитет', 'Союзник', 'Свой']); });
});
describe('улучшения', () => {
  it('ступени 4 и 5 ставят только на нагорье', () => {
    const s = newGame(1); s.money = 9999; s.trunk = []; active(s).upgrades = { engine: 3, armor: 3 }; for (let i = 0; i < 12; i++) give(s, 'part');
    for (const k of ['engine', 'armor'] as const) { expect(E.buyUpgrade(s, k, 'port')).toBe(false); expect(E.farStep(s, k, 'port')).toBe(true); expect(E.buyUpgrade(s, k, 'copper')).toBe(true); expect(active(s).upgrades[k]).toBe(4); }
    active(s).upgrades.engine = 5; expect(E.upgradeCost(s, 'engine', 'copper')).toBeNull(); expect(E.farStep(s, 'engine', 'copper')).toBe(false);
  });
});
describe('экономика', () => {
  it('торговля приносит прибыль, но рынок насыщается', () => {
    const s = newGame(1); s.money = 500;
    const buy = buyPrice(s, 'port', 'tins'), sell = sellPrice(s, 'wells', 'tins');
    expect(sell).toBeGreaterThan(buy + 1);
    s.money = 5000; for (let i = 0; i < 33; i++) expect(buyItem(s, 'port', 'tins')).toBe(true);
    expect(buyItem(s, 'port', 'tins')).toBe(false); // одиннадцать стопок по три, свободна одна клетка из двадцати четырёх
    for (const i of [...s.trunk]) expect(sellItem(s, 'wells', i.uid)).toBe(true);
    const low = sellPrice(s, 'wells', 'tins'); expect(low).toBeLessThan(sell);
    for (let i = 0; i < 6; i++) newDay(s);
    expect(sellPrice(s, 'wells', 'tins')).toBeGreaterThan(low);
  });
  it('в одном городе нельзя заработать на перепродаже', () => { const s = newGame(1); for (const t of ['port', 'wells'] as const) for (const g of ['tins', 'tools', 'oil', 'copper', 'whiskey'] as const) expect(sellPrice(s, t, g)).toBeLessThan(buyPrice(s, t, g) + 0.5); });
  it('контракт: взять, довезти, получить деньги', () => {
    const s = newGame(1); s.trunk = []; for (let i = 1; !s.offers.port.some((x) => x.type === 'delivery'); i++) s.offers.port = makeOffers(s, 'port', new Rng(i));
    const c = s.offers.port.find((x) => x.type === 'delivery')!, m = s.money;
    expect(takeContract(s, 'port', c.id)).toBeNull(); expect(used(s.trunk)).toBe(4); expect(sellItem(s, 'port', s.trunk[0]!.uid)).toBe(false);
    expect(settle(s, 'port').done).toHaveLength(0); expect(settle(s, 'wells').done).toHaveLength(1);
    expect(s.money).toBe(m + c.pay);
  });
  it('без денег на ремонт остаётся дежурный рейс, и в долг не чинят', () => {
    const s = newGame(1); s.money = 0; active(s).hp = 10; expect(repair(s)).toBe('no');
    s.rep.company = -80; s.offers.port = makeOffers(s, 'port', new Rng(1)); expect(s.offers.port.map((c) => c.type)).toEqual(['duty']);
    takeContract(s, 'port', s.offers.port[0]!.id); expect(active(s).hp).toBeGreaterThanOrEqual(45);
  });
  it('дни идут, а денег никто не требует', () => { const s = newGame(1); s.money = 100; for (let i = 0; i < 9; i++) newDay(s); expect(s.money).toBe(100); });
  it('поражение оставляет машину и детали, но не груз', () => {
    const s = newGame(1); s.trunk = []; s.money = 100; for (let i = 0; i < 3; i++) give(s, 'oil'); give(s, 'part'); active(s).upgrades.armor = 1; active(s).hp = 0;
    const r = defeat(s, 0, 0); expect(s.trunk.map((i) => i.id)).toEqual(['part']); expect(s.pile?.items.map((i) => [i.id, i.n])).toEqual([['oil', 3]]); expect(r.lostGoods).toBe(3); expect(active(s).upgrades.armor).toBe(1); expect(s.money).toBe(100 - r.cost); expect(active(s).hp).toBeGreaterThan(0);
  });
  it('грузовик продаётся без второго орудия, оно ставится отдельно', () => {
    const s = newGame(1); s.money = E.vehiclePrice(s, 'medium') + E.gunPrice(s, 'cannon'); expect(mountGun(s, 1, 'cannon')).toBe(false);
    expect(buyVehicle(s, 'medium')).toBe(true); expect(s.garage).toHaveLength(2); expect(active(s).guns).toEqual([null, null]); expect(E.moveArms(s, E.donor(s))).toBe(true); expect(active(s).guns).toEqual(['lewis', null]); expect(mountGun(s, 1, 'cannon')).toBe(true); expect(s.money).toBe(0);
  });
});
describe('сохранение', () => {
  it('переживает JSON и отвергает мусор', () => { const s = newGame(5); s.money = 77; expect(loadGame(JSON.parse(JSON.stringify(s)))?.money).toBe(77); for (const bad of [null, 3, {}, { version: 99 }]) expect(loadGame(bad)).toBeNull(); });
});

describe('правки 0.3', () => {
  beforeAll(async () => { await RAPIER.init(); });
  for (const kind of ['light', 'medium'] as const) it(`${kind}: полного бака хватает на два-три рейса между городами`, () => {
    const g = new Game(RAPIER, newGame(5), 5); g.bandits = false; const s = g.state; s.garage[0] = newVehicle(kind); g.refit();
    const v = s.garage[0]!, sp = specOf(s); v.fuel = sp.tank; const step = (g as unknown as { burnFuel(c: object, on: boolean): void }).burnFuel.bind(g);
    // Держим предельную скорость, чтобы проверить именно расход, а не дорогу.
    Object.defineProperty(g.player, 'speed', { get: () => sp.vmax / 3.6, configurable: true });
    let m = 0; while (v.fuel > 0) { step({ throttle: 1 }, true); m += sp.vmax / 3.6 / 60; } expect(m).toBeGreaterThan(2489 * 2); expect(m).toBeLessThan(2489 * 3.6);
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
  it('сдавшийся ждёт кнопки, а добивание не меняет репутацию ни у кого', () => {
    const g = new Game(RAPIER, newGame(5), 5); g.bandits = false; const s = g.state, p = g.player.pos, n = g.spawnNpc('jackal', 'bandits', p.x + 9, p.z, 0, 'surrender', 1); n.v.surrendered = true; g.surrendered(n.v);
    for (let i = 0; i < 60; i++) g.step({ throttle: 0, steer: 0, handbrake: true, fire: false, fire2: false, device: false, aim: g.aim });
    expect(g.dialog).toBeNull(); expect(g.captive).toBe(n); g.interact(); expect(g.dialog?.title).toBe('Белый платок'); g.answer(0);
    const rep = { ...s.rep }, xp = s.xp, kills = s.stats.kills, things = g.things.length; shoot(g, n);
    expect(n.v.dead).toBe(true); expect(s.rep).toEqual(rep);
    expect(s.xp).toBe(xp); expect(s.stats.kills).toBe(kills); expect(g.things.length).toBe(things);
  });
  it('добить сдавшегося до разговора: репутация та же, добыча обычная', () => {
    const g = new Game(RAPIER, newGame(5), 5); g.bandits = false; const p = g.player.pos, n = g.spawnNpc('jackal', 'bandits', p.x + 40, p.z, 0, 'surrender', 1); n.v.surrendered = true; g.surrendered(n.v); const rep = { ...g.state.rep }, k = g.state.stats.kills; shoot(g, n); expect(g.state.rep).toEqual(rep); expect(g.state.stats.kills).toBe(k + 1); expect(g.things.some((t) => t.kind === 'wreck')).toBe(true); expect(g.state.deeds.betray).toBeUndefined();
  });
  it('в начале открыт один контракт и ни одного дела, дальше больше', () => {
    const g = new Game(RAPIER, newGame(5), 5), s = g.state; g.refreshOffers(); const free = () => keys(QUESTS).filter((id) => g.quests.status(id) === 'available' && !QUESTS[id].lvl && !isPlace(QUESTS[id].giver));
    expect(E.openOffers(s, 'port')).toHaveLength(1); expect(E.openOffers(s, 'port')[0]!.item).toBeTruthy(); expect(free()).toEqual([]); expect(g.quests.working('port')).toHaveLength(0);
    s.money = 5; expect(E.openOffers(s, 'port').some((c) => c.type === 'duty')).toBe(true); s.money = 50;
    s.level = 4; s.day++; g.refreshOffers(); expect(E.openOffers(s, 'port')).toHaveLength(0); expect(g.quests.working('port')).toHaveLength(1); s.day++; g.refreshOffers(); expect(E.openOffers(s, 'port')).toHaveLength(1); expect(g.quests.working('port')).toHaveLength(0);
    g.quests.chain(); expect(g.quests.status('grave')).toBe('active'); s.quests.grave!.done = true; expect(free()).toContain('heart'); for (const t of keys(TOWNS)) expect(g.quests.present(t).flatMap((c) => g.quests.offers(c)).filter((id) => QUESTS[id].fee !== 0).length, t).toBeLessThanOrEqual(1); for (const p of keys(POIS)) expect(isPlace(p)).toBe(true);
  });
});

describe('багажник', () => {
  it('предмет не меняет площади при повороте и не вылезает за край', () => {
    for (const id of keys(ITEMS)) for (const r of [0, 1, 2, 3]) { expect(cells(id, r)).toHaveLength(area(id)); expect(Math.min(...cells(id, r).flat())).toBe(0); }
    expect(fits([], [3, 1], 'copper', 0, 0, 0)).toBe(true); expect(fits([], [3, 1], 'copper', 0, 0, 1)).toBe(false); expect(fits([], [3, 1], 'copper', 1, 0, 0)).toBe(false);
  });
  it('перекладка ничего не теряет и не накладывает', () => {
    const list: Item[] = [], rng = new Rng(4); let uid = 1; for (let i = 0; i < 40; i++) stow(list, [9, 6], { uid: uid++, id: rng.pick(keys(ITEMS)) as ItemId, x: 0, y: 0, rot: 0 });
    for (const i of list) expect(qty(i)).toBeLessThanOrEqual(ITEMS[i.id].stack ?? 1);
    const again = repack(list, [9, 6]) ?? list; for (const set of [list, again]) { const seen = new Set<string>(); for (const i of set) for (const [x, y] of cells(i.id, i.rot)) { const k = `${x + i.x}:${y + i.y}`; expect(seen.has(k)).toBe(false); seen.add(k); expect(x + i.x).toBeLessThan(9); expect(y + i.y).toBeLessThan(6); } }
    expect(again.map((i) => i.uid).sort()).toEqual(list.map((i) => i.uid).sort()); expect(used(list)).toBeGreaterThan(40);
  });
  it('купленная вещь ложится туда, куда её положили', () => { const s = newGame(1); s.trunk = []; s.money = 200; expect(buyItem(s, 'port', 'copper', { x: 3, y: 0, rot: 1 })).toBe(true); expect(s.trunk[0]).toMatchObject({ x: 3, y: 0, rot: 1 }); expect(buyItem(s, 'port', 'tins', { x: 2, y: 0, rot: 0 })).toBe(false); expect(E.moveItem(s.trunk, s.trunk, specOf(s).grid, s.trunk[0]!.uid, { x: 0, y: 0, rot: 0 })).toBe(true); });
  it('добыча: берёшь, что влезло, остальное ждёт на месте', () => {
    const g = new Game(RAPIER, newGame(5), 5); g.bandits = false; const t = g.addThing({ kind: 'wreck', x: g.player.pos.x + 5, z: g.player.pos.z, yaw: 0, r: 11, label: '', items: g.bundle([...Array(10).fill('whiskey'), 'part'] as ItemId[]) });
    for (let i = 0; i < 15; i++) give(g.state, 'tins'); g.openLoot(t, '', ''); g.lootAll(); expect(g.state.trunk.length).toBeGreaterThan(1); expect(g.loot!.items.length).toBeGreaterThan(0); const u = g.state.trunk[0]!.uid; expect(g.lootLeave(u)).toBe(true); expect(g.lootTake(u)).toBe(true); g.closeLoot(); expect(g.mode).toBe('drive'); expect(g.things).toContain(t);
    g.openLoot(t, '', ''); g.state.trunk = []; g.lootAll(); g.closeLoot(); expect(g.things).not.toContain(t);
  });
});
describe('1.5.6: стопки и редкие находки', () => {
  const bag = (...ids: ItemId[]) => { const s = newGame(1); s.trunk = []; for (const id of ids) give(s, id); return s; }, sizes = (s: ReturnType<typeof newGame>) => s.trunk.map((i) => qty(i)), many = (id: ItemId, n: number) => Array<ItemId>(n).fill(id);
  it('размер стопки: запчасти по пять, товары по три, орудия и приборы отдельно', () => {
    expect(sizes(bag(...many('part', 7)))).toEqual([5, 2]); for (const id of ['copper', 'oil', 'whiskey', 'tools', 'tins'] as const) expect(sizes(bag(...many(id, 4))), id).toEqual([3, 1]);
    expect(sizes(bag('mg', 'mg', 'gizmo', 'gizmo'))).toEqual([1, 1, 1, 1]); for (const id of keys(ITEMS)) if (!['good', 'part'].includes(ITEMS[id].kind)) expect(ITEMS[id].stack, id).toBeUndefined();
  });
  it('груз по контракту и заданию в стопку не ложится', () => { const s = bag('part'); give(s, 'part', { quest: 'grave' }); give(s, 'part', { contract: 7 }); give(s, 'part'); expect(sizes(s)).toEqual([2, 1, 1]); expect(count(s, 'part')).toBe(2); expect(take(s, 'part', 3)).toBe(false); expect(take(s, 'part', 2)).toBe(true); expect(s.trunk).toHaveLength(2); });
  it('взять из стопки можно по одной', () => { const s = bag(...many('part', 7)); expect(take(s, 'part', 3)).toBe(true); expect(count(s, 'part')).toBe(4); expect(sizes(s)).toEqual([4]); });
  it('стопку продают целиком или по одной, и цена обещана верно', () => {
    const s = bag('copper', 'copper', 'copper'), it = s.trunk[0]!, m = s.money, all = E.bidStack(s, 'port', it); expect(s.money).toBe(m); expect(qty(it)).toBe(3); expect(all).toBeLessThan(sellPrice(s, 'port', 'copper') * 3);
    expect(sellItem(s, 'port', it.uid, 1)).toBe(true); expect(sizes(s)).toEqual([2]); expect(sellItem(s, 'port', it.uid)).toBe(true); expect(s.trunk).toHaveLength(0); expect(s.money).toBe(m + all);
  });
  it('вещь, брошенная на такую же, доливает стопку, лишнее остаётся в руке', () => {
    const s = bag('oil', 'oil'), size = specOf(s).grid; expect(E.split(s, s.trunk, size, s.trunk[0]!.uid)).toBe(true); expect(sizes(s)).toEqual([1, 1]); const [a, b] = s.trunk as [Item, Item];
    expect(E.moveItem(s.trunk, s.trunk, size, a.uid, { x: b.x, y: b.y, rot: 0 })).toBe(true); expect(s.trunk).toEqual([b]); expect(qty(b)).toBe(2);
    s.stash = [{ uid: 900, id: 'oil', x: 0, y: 0, rot: 0, n: 3 }]; expect(E.moveItem(s.stash, s.trunk, size, 900, { x: b.x, y: b.y, rot: 0 })).toBe(true); expect(qty(b)).toBe(3); expect(qty(s.stash[0]!)).toBe(2); expect(E.moveItem(s.stash, s.trunk, size, 900, { x: b.x, y: b.y, rot: 0 })).toBe(false);
    s.money = 500; expect(buyItem(s, 'port', 'oil', { x: b.x, y: b.y, rot: 0 })).toBe(false); expect(take(s, 'oil')).toBe(true); expect(buyItem(s, 'port', 'oil', { x: b.x, y: b.y, rot: 0 })).toBe(true); expect(qty(b)).toBe(3);
  });
  it('багажник 5 на 3 из старого сохранения целиком входит в нынешний, а в тесном груз по заданию остаётся', () => {
    const s = newGame(1); expect(specOf(s).grid).toEqual([4, 6]); s.trunk = Array.from({ length: 15 }, (_, i) => ({ uid: 900 + i, id: 'tools' as const, x: i % 5, y: Math.floor(i / 5), rot: 0, n: 3 }));
    expect(loadGame(JSON.parse(JSON.stringify(s)))!.trunk.reduce((n, i) => n + qty(i), 0)).toBe(45);
    const list: Item[] = s.trunk.map((i) => ({ ...i })); list[14]!.quest = 'floor'; expect(mend(list, [7, 2])).toHaveLength(1); expect(list.some((i) => i.uid === 914)).toBe(true);
  });
  it('полный багажник берёт из добычи столько, сколько войдёт в начатую стопку', () => { const s = newGame(1); s.trunk = []; const size = specOf(s).grid; while (s.trunk.length < size[0] * size[1]) give(s, 'part', { quest: 'grave' }); s.trunk.pop(); give(s, 'part'); give(s, 'part'); const loot: Item[] = [{ uid: 901, id: 'part', x: 0, y: 0, rot: 0, n: 5 }]; expect(E.moveItem(loot, s.trunk, size, 901)).toBe(true); expect(count(s, 'part')).toBe(5); expect(qty(loot[0]!)).toBe(2); });
  it('старое сохранение собирает одинаковые вещи в стопки и ничего не теряет', () => {
    const s = newGame(1); s.trunk = Array.from({ length: 5 }, (_, i) => ({ uid: i + 1, id: 'part' as ItemId, x: i, y: 0, rot: 0 })); s.trunk.push({ uid: 9, id: 'part', x: 0, y: 1, rot: 0, quest: 'flour' }); s.quests.flour = { stage: 0, n: 0 }; s.stash = Array.from({ length: 8 }, (_, i) => ({ uid: i + 20, id: 'part' as ItemId, x: i, y: 0, rot: 0 }));
    const l = loadGame(JSON.parse(JSON.stringify(s)))!; expect(sizes(l)).toEqual([5, 1]); expect(l.stash.map(qty)).toEqual([5, 3]); expect(stock(l, 'part')).toBe(13); expect(loadGame(JSON.parse(JSON.stringify(l)))!.stash.map(qty)).toEqual([5, 3]);
  });
  it('инструменты с противника падают примерно в десятой части случаев, запчасти в четверти', () => {
    const g = new Game(RAPIER, newGame(5), 5); g.bandits = false; const p = g.player.pos, got: Record<string, number> = {}; let all = 0;
    for (let i = 0; i < 1500; i++) { const n = g.spawnNpc('jackal', 'bandits', p.x + 40, p.z, 0, 'fight', 1); g.wound(n.v, 9999, 'rear', { x: 0, y: 0, z: -1 }, 1, g.player, n.v.pos); const t = g.things.at(-1)!; for (const k of t.items!) { got[k.id] = (got[k.id] ?? 0) + qty(k); if (ITEMS[k.id].kind === 'good') all += qty(k); } g.removeThing(t); g.npcs = g.npcs.filter((x) => x !== n); }
    expect(got.tools! / 1500).toBeGreaterThan(0.07); expect(got.tools! / 1500).toBeLessThan(0.13); expect(got.part! / got.tools!).toBeGreaterThan(1.8); expect(got.part! / got.tools!).toBeLessThan(3.6); expect(all / 1500).toBeLessThan(0.55);
  });
});
describe('0.10: детали и багажник', () => {
  it('все вещи квадратные или прямоугольные, квадратные не вращаются', () => {
    for (const id of keys(ITEMS)) { const sh = ITEMS[id].shape; expect(new Set(sh.map((r) => r.length)).size).toBe(1); expect(sh.join('')).toMatch(/^X+$/); expect(spin(id, 1)).toBe(sh.length === sh[0]!.length ? 0 : 1); }
  });
  it('старое сохранение с фигурными вещами открывается', () => {
    const s = newGame(1); s.trunk = [{ uid: 1, id: 'tools', x: 0, y: 0, rot: 3 }, { uid: 2, id: 'copper', x: 1, y: 0, rot: 2 }, { uid: 3, id: 'part', x: 0, y: 1, rot: 1 }]; const old = JSON.parse(JSON.stringify(s)); for (const v of old.garage) { delete v.wheels; delete v.engine; }
    const l = loadGame(JSON.parse(JSON.stringify(old)))!; expect(active(l).wheels).toBe('road'); expect(l.trunk.length + l.stash.length).toBe(3); const seen = new Set<string>(); for (const i of l.trunk) for (const [x, y] of cells(i.id, i.rot)) { const k = `${x + i.x}:${y + i.y}`; expect(seen.has(k)).toBe(false); seen.add(k); }
  });
  it('колёса и двигатель покупают один раз', () => {
    const s = newGame(1); s.money = 300; const p = E.bodyPrice(s, 'wheels', 'field'); expect(p).toBeGreaterThan(30); expect(E.setBody(s, 'wheels', 'field')).toBe(true); expect(s.money).toBe(300 - p); expect(E.setBody(s, 'wheels', 'road')).toBe(true); expect(E.setBody(s, 'wheels', 'field')).toBe(true); expect(s.money).toBe(300 - p);
  });
  it('багги быстрый и хрупкий', () => { const b = buildSpec(newVehicle('buggy')), l = buildSpec(newVehicle('light')); expect(b.vmax).toBeGreaterThan(l.vmax * 1.25); expect(b.hp).toBeLessThan(l.hp * 0.7); });
  it('бандиты почти не повторяются', () => { const rng = new Rng(5), seen = new Set<string>(); for (let i = 0; i < 40; i++) { const { st, spec } = assemble(['jackal', 'miner', 'bull'][i % 3] as 'jackal', 'bandits', i % 3, 'mg', rng); expect(spec.vmax).toBeGreaterThan(30); seen.add([st.kind, st.frame, st.cab, st.bed, st.wheels, st.engine, st.paint].join()); } expect(seen.size).toBeGreaterThan(33); });
});

describe('кабины, кузова и орудия', () => {
  it('у каждой машины по две новых кабины и два кузова, каждый меняет характеристики', () => {
    for (const k of ['light', 'medium'] as const) { expect(keys(CABS[k])).toHaveLength(3); expect(keys(BEDS[k])).toHaveLength(3); const s = newGame(1); s.garage = [newVehicle(k)]; const seen = new Set<string>(); for (const cab of keys(CABS[k])) for (const bed of keys(BEDS[k])) { Object.assign(active(s), { cab, bed }); const p = specOf(s); seen.add([p.hp, p.vmax, p.armor, p.grid, p.guns].join()); expect(p.guns).toBeLessThanOrEqual(2); } expect(seen.size).toBe(9); }
  });
  it('кузов с меньшей сеткой не ставится, пока груз не помещается', () => {
    const s = newGame(1); s.money = 1500; for (let i = 0; i < 30; i++) give(s, 'tins'); expect(E.setBody(s, 'bed', 'war')).toBe(false); expect(E.setBody(s, 'bed', 'van')).toBe(true); expect(specOf(s).grid).toEqual([4, 8]); s.trunk = []; expect(E.setBody(s, 'bed', 'war')).toBe(true); expect(active(s).guns).toEqual(['lewis', null]);
    expect(mountGun(s, 1, 'shotgun')).toBe(true); const m = s.money; expect(E.setBody(s, 'bed', 'van')).toBe(true); expect(s.money).toBe(m); expect(active(s).guns).toEqual(['lewis']); expect(s.trunk.map((i) => i.id)).toEqual(['shotgun']);
  });
  it('миноукладчик покупается отдельно, без него мины не падают', () => {
    const g = new Game(RAPIER, newGame(5), 5); g.bandits = false; const s = g.state, c = { throttle: 0, steer: 0, handbrake: true, fire: false, fire2: false, device: true, aim: g.aim }; g.step(c); expect(g.mines).toHaveLength(0); s.money = 130; expect(E.setBody(s, 'gadget', 'mines')).toBe(true); g.refit(); g.step(c); expect(g.mines).toHaveLength(1);
  });
  for (const gun of GUNS) it(`${gun}: стреляет и ранит цель вблизи`, () => {
    const g = new Game(RAPIER, newGame(5), 5); g.bandits = false; g.state.garage[0]!.guns = [gun]; g.refit(); const f = g.player.forward, n = g.spawnNpc('jackal', 'bandits', g.player.pos.x + f.x * 17, g.player.pos.z + f.z * 17, 0, 'parked', 1), hp = n.v.state.hp; n.brain.decided = true;
    for (let i = 0; i < 300; i++) g.step({ throttle: 0, steer: 0, handbrake: true, fire: true, fire2: false, device: false, aim: { ...n.v.pos } }); expect(n.v.state.hp).toBeLessThan(hp - 30); if (gun === 'rocket') expect(g.player.state.hp).toBeGreaterThan(100);
  });
});
