/** Чистые правила торговли, ремонта и контрактов. Проверяются тестами без графики. */
import { BEDS, CABS, CFG, ENGINES, GADGETS, GUNNERS, GOODS, NEWS, PAINTS, RAMS, STOCK, TUNES, TOWNS, WHEELS, UPGRADES, VEHICLES, WEAPONS, GUNS, FIRST, MAKES, NAMED, baseOf, heavy, stepOf, famOf, isPlace, keys, otherTown, type BedId, type CabId, type EngineId, type GadgetId, type PaintId, type RamId, type TuneId, type WheelId, type GoodId, type GunId, type MakeId, type TownId, type UpgradeId, type VehicleKind, CHARS, FACTIONS, type CharId, type FactionId, POIS, QUESTS, type PoiId, type QuestId } from './data';
import { landAt, span, stepAt } from './lands';
import { rule } from './rules';
import { STASH, active, addXp, buildSpec, deed, give, has, holds, keep, mark, nearTown, OTHER, newVehicle, perks, repTier, room, specOf, stock, take, tied, trait, visited, within, type Contract, type GameState, type Kit, type VehicleState } from './state';
import { ITEMS, area, canStow, fits, gather, pour, qty, repack, spot, stow, under, type Item, type ItemId, type Size } from './trunk';
import { quality, rollArm, rollGizmo, trimWorth, type Trim } from './gear';
import { clamp, dist2 } from './math';
import { running } from './ledger';
import { bonus, holder, echo, makerOf, techAt, favor, fuelShift, goodShift, office, owner } from './echo';
import { Rng } from './rng';

/** Скидку даёт хозяин города, в котором вы стоите. */
const discount = (s: GameState) => repTier(s.rep[holder(s) ?? owner(s, s.lastTown)]).price * (1 + trait(s, 'price'));
/** Множитель оплаты любой работы. */
/** Насколько с уровнем дорожает работа. */
export const growth = (s: GameState) => 1 + Math.min(s.level - 1, CFG.pay.cap) * CFG.pay.grow;
const payRate = (s: GameState) => (has(s, 'contracts') ? 1.25 : 1) * (has(s, 'bigman') ? 1.15 : 1) * (1 + trait(s, 'pay')) * (1 + echo(s, 'pay'));
/** Насколько двигает цену одна проданная единица. */
const sway = (s: GameState) => CFG.saturationPerUnit * (has(s, 'bulk') ? 0.35 : 1);
/** Дружба с фракцией (25 и выше) даёт скидку на то, в чём она сильна. */
export const perk = (s: GameState, f: FactionId) => (s.rep[f] >= 25 ? 0.85 : 1);

/** Средняя цена: зависит от города и от того, сколько товара игрок недавно купил или продал. */
export function midPrice(s: GameState, t: TownId, g: GoodId): number {
  const good = GOODS[g];
  return good.base * good[t] * (1 + (s.market[t][g] ?? 0)) * (1 + goodShift(s, t, g)) * running(s).reduce((n, k) => n * (NEWS[k.id]!.town === t ? 1 + (NEWS[k.id]!.shift[g] ?? 0) : 1), 1);
}
/** На посту фракции товар дешевле, и берут его там тоже дешевле: заработать на перепродаже на месте нельзя. */
const cheap = (s: GameState) => bonus(s, 'goods');
/** Инструменты всюду стоят одинаково (`shelf`): ни город, ни скидки, ни события цену покупки не меняют. */
export function buyPrice(s: GameState, t: TownId, g: GoodId): number {
  const flat = GOODS[g].shelf; if (flat) return flat;
  return Math.max(1, Math.round(midPrice(s, t, g) * cheap(s) * (1 + CFG.spread) * (has(s, 'haggle') ? 1 - CFG.haggle : 1) * Math.max(1, discount(s))));
}
export function sellPrice(s: GameState, t: TownId, g: GoodId): number {
  return Math.max(1, Math.round(midPrice(s, t, g) * cheap(s) * (1 - CFG.spread) * (has(s, 'haggle') ? 1 + CFG.haggle : 1)));
}
/** Цена любого предмета в магазине: товары зависят от города, детали и орудия нет. */
export function askPrice(s: GameState, t: TownId, id: ItemId, trim?: Trim): number {
  const d = ITEMS[id]; if (d.kind === 'good') return buyPrice(s, t, id as GoodId);
  // Техника фракций стоит столько, сколько записано у неё самой, а прибор со свойством продают дороже, чем скупают.
  const N = trim?.named && NAMED[trim.named]; if (N && N.price) return N.price; if (d.kind === 'gear' && trim) return Math.round(CFG.gears.price * (N ? 1.5 : 1) * discount(s));
  return Math.round((d.kind === 'gun' ? gunPrice(s, id as GunId) : (d.price ?? 0) * discount(s) * (id === 'part' ? bonus(s, 'part') : 1)) * trimWorth(trim));
}
export function bidPrice(s: GameState, t: TownId, id: ItemId, trim?: Trim): number {
  const d = ITEMS[id]; if (d.kind === 'good') return sellPrice(s, t, id as GoodId);
  return Math.max(1, Math.round((d.kind === 'gun' ? WEAPONS[id as GunId].price * CFG.arms.resale : (d.price ?? 0) * 0.4) * (has(s, 'haggle') ? 1 + CFG.haggle : 1) * trimWorth(trim)));
}
/** Что лежит на прилавке. */
export const SHELF = keys(ITEMS).filter((id) => ITEMS[id].kind === 'good' || ITEMS[id].kind === 'part');
export interface Place { x: number; y: number; rot: number }
/** Покупает предмет. С местом кладёт ровно туда, без места ищет свободное. */
export function buyItem(s: GameState, t: TownId, id: ItemId, at?: Place): boolean {
  const p = askPrice(s, t, id), size = specOf(s).grid;
  if (s.money < p || (at ? !fits(s.trunk, size, id, at.x, at.y, at.rot) && !under(s.trunk, { uid: -2, id, ...at }, at.x, at.y, at.rot) : !canStow(s.trunk, size, id))) return false;
  if (!at) give(s, id); else if (fits(s.trunk, size, id, at.x, at.y, at.rot)) s.trunk.push({ uid: s.nextId++, id, ...at }); else { const to = under(s.trunk, { uid: -2, id, ...at }, at.x, at.y, at.rot)!; to.n = qty(to) + 1; }
  s.money -= p;
  // Купили такой же товар: проданный раньше уже не вернуть, иначе на разнице цен можно было бы заработать.
  if (ITEMS[id].kind === 'good') { const g = id as GoodId; s.market[t][g] = clamp((s.market[t][g] ?? 0) + sway(s), -0.6, 0.6); s.sold = s.sold.filter((k) => k.item.id !== id); }
  return true;
}
/** Продаёт стопку целиком или n штук из неё. Каждая штука сбивает цену следующей. */
export function sellItem(s: GameState, t: TownId, uid: number, n = Infinity): boolean {
  const i = s.trunk.findIndex((x) => x.uid === uid), it = s.trunk[i]; if (!it || tied(it) || n < 1) return false;
  const k = Math.min(n, qty(it)), good = ITEMS[it.id].kind === 'good', was = s.money, level = good ? s.market[t][it.id as GoodId] ?? 0 : 0; for (let j = 0; j < k; j++) {
    const p = bidPrice(s, t, it.id, it.trim); s.money += p; s.stats.earned += p;
    if (ITEMS[it.id].kind === 'good') { const g = it.id as GoodId; s.market[t][g] = clamp((s.market[t][g] ?? 0) - sway(s), -0.6, 0.6); }
  }
  if (k === qty(it)) s.trunk.splice(i, 1); else it.n = qty(it) - k;
  const price = s.money - was, drop = good ? level - s.market[t][it.id as GoodId]! : 0, last = s.sold[0];
  if (last && last.item.id === it.id && !it.trim && !last.item.trim && qty(last.item) + k <= (ITEMS[it.id].stack ?? 1)) { last.item.n = qty(last.item) + k; last.price += price; last.drop += drop; }
  else s.sold = [{ item: { ...it, uid: s.nextId++, x: 0, y: 0, rot: 0, n: k }, price, drop }, ...s.sold].slice(0, 20);
  return true;
}
/** Возвращает проданное за те же деньги, пока игрок не уехал. Цена товара встаёт на прежнее место. */
export function buyBack(s: GameState, t: TownId, uid: number): boolean {
  const k = s.sold.find((x) => x.item.uid === uid); if (!k || s.money < k.price) return false;
  if (!stow(s.trunk, specOf(s).grid, { ...k.item, uid: s.nextId++ })) return false;
  s.money -= k.price; s.stats.earned -= k.price; s.sold = s.sold.filter((x) => x !== k); if (k.drop) { const g = k.item.id as GoodId; s.market[t][g] = (s.market[t][g] ?? 0) + k.drop; }
  return true;
}
/** Сколько дадут за всю стопку: тем же счётом, что и при продаже. */
export function bidStack(s: GameState, t: TownId, it: Item): number { const c = { ...s, trunk: [{ ...it }], sold: [], stats: { ...s.stats }, market: { ...s.market, [t]: { ...s.market[t] } } }, was = s.money; return sellItem(c, t, it.uid) ? c.money - was : 0; }
/** Перекладывает предмет внутри сетки или между багажником и полкой. */
export function moveItem(from: Item[], to: Item[], size: Size, uid: number, at?: Place): boolean {
  const i = from.findIndex((x) => x.uid === uid), it = from[i]; if (!it) return false;
  const pile = (list: Item[]) => { const left = pour(list, it); if (left === qty(it)) return false; if (left) it.n = left; else from.splice(from.indexOf(it), 1); return true; };
  if (at && !fits(to, size, it.id, at.x, at.y, at.rot, from === to ? uid : -1)) {
    // Поворот на месте не повод сложить вещь к соседке.
    const u = from === to && at.x === it.x && at.y === it.y ? undefined : under(to, it, at.x, at.y, at.rot); return !!u && pile([u]); }
  if (from === to) { if (!at) return false; Object.assign(it, at); return true; }
  // Вся стопка не вошла: берём, сколько войдёт в начатые.
  if (at) to.push({ ...it, ...at }); else if (!stow(to, size, it)) return pile(to);
  from.splice(i, 1); return true;
}
/** Отделяет половину стопки на свободное место рядом. */
export function split(s: GameState, list: Item[], size: Size, uid: number): boolean {
  const it = list.find((x) => x.uid === uid), p = it && qty(it) > 1 ? spot(list, size, it.id) : null; if (!it || !p) return false;
  const k = Math.floor(qty(it) / 2); it.n = qty(it) - k; list.push({ uid: s.nextId++, id: it.id, n: k, ...p }); return true;
}
/** Раскладывает багажник плотно. */
export function tidy(s: GameState): boolean { const l = repack(gather(s.trunk), specOf(s).grid); if (l) s.trunk = l; return !!l; }

export function repairCost(s: GameState): number {
  const v = active(s), spec = specOf(s), p = v.parts;
  const parts = [p.engine, p.wheelL, p.wheelR, p.gun].reduce((n, x) => n + (1 - x) * CFG.partRepair, 0);
  const raw = (Math.max(0, spec.hp - v.hp) * CFG.repairPerHp + parts) * (has(s, 'field') ? 0.6 : 1) * (1 + trait(s, 'repair') + echo(s, 'repair'));
  return raw < 0.05 ? 0 : Math.max(1, Math.round(raw * discount(s) * bonus(s, 'repair') * rule(s, 'mend')));
}
export type PayResult = 'paid' | 'part' | 'no';
export function repair(s: GameState): PayResult {
  const cost = repairCost(s), v = active(s);
  if (cost === 0) return 'no';
  if (s.money >= cost) s.money -= cost;
  else if (s.money > 0) {
    // В кредит не чинят: мастер работает ровно на те деньги, что есть.
    const k = s.money / cost, p = v.parts; s.money = 0;
    v.hp += (specOf(s).hp - v.hp) * k;
    p.engine += (1 - p.engine) * k; p.wheelL += (1 - p.wheelL) * k; p.wheelR += (1 - p.wheelR) * k; p.gun += (1 - p.gun) * k;
    return 'part';
  } else return 'no';
  v.hp = specOf(s).hp; v.parts = { engine: 1, wheelL: 1, wheelR: 1, gun: 1 }; s.leak = false;
  return 'paid';
}
/** Буксир до заправки: вызов и топливо, которое он зальёт. */
export const towPrice = (s: GameState) => Math.round(CFG.towToTownFee + specOf(s).tank * CFG.fuel.tow * CFG.fuelPrice * 1.5 * rule(s, 'fuel'));
/** Литр на дорожной заправке. */
export const pumpPrice = (s: GameState) => CFG.fuelPrice * discount(s) * (1 + trait(s, 'fuel')) * rule(s, 'fuel');
/** В городе топливо втрое дороже, чем на дорожной заправке. */
export const fuelPrice = (s: GameState, t: TownId) => CFG.fuelPrice * CFG.fuel.town * TOWNS[t].fuel * discount(s) * bonus(s, 'fuel') * (1 + trait(s, 'fuel')) * (1 + fuelShift(s, t)) * rule(s, 'fuel');
/** Заливает бак до полного или на все деньги. Без города цена дорожной заправки. */
export function refuel(s: GameState, t?: TownId): number {
  const v = active(s), p = t ? fuelPrice(s, t) : pumpPrice(s);
  const litres = Math.min(specOf(s).tank - v.fuel, s.money / p);
  if (litres < 0.3) return 0;
  const cost = Math.min(s.money, Math.ceil(litres * p));
  s.money -= cost; v.fuel += litres;
  return cost;
}
/** Ступени выше `far` ставят только мастера нагорья. */
export const farStep = (s: GameState, id: UpgradeId, t?: TownId) => { const n = active(s).upgrades[id], u = UPGRADES[id]; return n >= u.far && n < u.max && !(t && stepAt(TOWNS[t]) > 1); };
export function upgradeCost(s: GameState, id: UpgradeId, t?: TownId): { money: number; parts: number } | null {
  const lvl = active(s).upgrades[id], u = UPGRADES[id];
  if (lvl >= u.max || farStep(s, id, t)) return null;
  return { money: Math.round(u.money[lvl]! * discount(s) * perk(s, id === 'engine' ? 'prospectors' : 'british') * bonus(s, id) * (heavy(active(s).kind) ? 1.3 : 1)), parts: u.parts[lvl]! };
}
export function buyUpgrade(s: GameState, id: UpgradeId, t?: TownId): boolean {
  const c = upgradeCost(s, id, t);
  if (!c || s.money < c.money || stock(s, 'part') < c.parts) return false;
  s.money -= c.money; take(s, 'part', c.parts); const v = active(s), k = v.hp / specOf(s).hp; v.upgrades[id]++; v.hp = Math.round(specOf(s).hp * k);
  return true;
}
export const kitCost = (s: GameState, kit: Kit) => (kit === 'none' ? 0 : Math.round(80 * perk(s, 'prospectors') * discount(s)));
/** Снятое орудие: в багажник, на полку, а если и там тесно, за полцены мастеру. */
const shelve = (s: GameState, g: GunId, trim?: Trim | null) => { if (!keep(s, g, trim ?? undefined)) s.money += Math.round(WEAPONS[g].price * CFG.arms.resale * trimWorth(trim)); };
/** Снимает орудие со слота вместе с его свойствами. */
const strip = (v: VehicleState, i: number) => { const g = v.guns[i], t = v.trims?.[i]; v.guns[i] = null; if (v.trims) v.trims[i] = null; return [g, t] as const; };
const arm = (v: VehicleState, i: number, g: GunId, t?: Trim) => { v.guns[i] = g; (v.trims ??= [])[i] = t ?? null; };
/** Меняет машину, если груз помещается в новую сетку. Лишние орудия уходят в багажник или на полку. */
function rebuild(s: GameState, change: Partial<VehicleState>): boolean {
  const v = active(s), next = { ...v, ...change }, was = specOf(s), spec = buildSpec(next, perks(s)), trunk = repackIf(s.trunk, spec.grid);
  if (!trunk) return false;
  const k = v.hp / was.hp; s.trunk = trunk; Object.assign(v, change); v.hp = Math.round(spec.hp * k); v.fuel = Math.min(v.fuel, spec.tank);
  while (v.guns.length > spec.guns) { const [g, t] = strip(v, v.guns.length - 1); v.guns.pop(); if (g) shelve(s, g, t); }
  while (v.guns.length < spec.guns) v.guns.push(null);
  return true;
}
const repackIf = (list: Item[], size: Size) => (list.every((i) => fits(list, size, i.id, i.x, i.y, i.rot, i.uid)) ? list : repack(gather(list), size));
export function setKit(s: GameState, kit: Kit): boolean {
  const v = active(s), cost = kitCost(s, kit);
  if (v.kit === kit || s.money < cost || !rebuild(s, { kit })) return false;
  s.money -= cost;
  return true;
}
/** Кабины и кузова: купленное остаётся вашим, менять его можно бесплатно. */
export type Slot = 'cab' | 'bed' | 'wheels' | 'engine' | 'ram' | 'gadget';
export type PartId = CabId | BedId | WheelId | EngineId | RamId | GadgetId;
export const SLOTS: Slot[] = ['cab', 'bed', 'wheels', 'engine', 'ram', 'gadget'];
/** У машин фракций кабина и кузов цельные. */
export const whole = (k: VehicleKind, what: Slot) => !!VEHICLES[k].maker && (what === 'cab' || what === 'bed');
/** Каталог деталей для своей машины. */
export const partList = (k: VehicleKind, what: Slot): PartId[] => (whole(k, what) ? ['stock'] : what === 'cab' ? keys(CABS[baseOf(k)]) : what === 'bed' ? keys(BEDS[baseOf(k)]) : what === 'wheels' ? keys(WHEELS) : what === 'engine' ? keys(ENGINES) : what === 'ram' ? keys(RAMS) : keys(GADGETS));
export const partDef = (k: VehicleKind, what: Slot, id: PartId): { name: string; about: string; price: number } => { const b = baseOf(k), d = whole(k, what) ? { name: what === 'cab' ? 'Своя кабина' : 'Свой кузов', about: 'Машину собрали целиком, поэтому кабину и кузов на ней не меняют. Колёса, двигатель, таран, оснастку и орудия менять можно.', price: 0 } : what === 'cab' ? CABS[b][id as CabId] : what === 'bed' ? BEDS[b][id as BedId] : what === 'wheels' ? WHEELS[id as WheelId] : what === 'engine' ? ENGINES[id as EngineId] : what === 'ram' ? RAMS[id as RamId] : GADGETS[id as GadgetId]; return { name: d.name, about: d.about, price: typeof d.price === 'number' ? d.price : d.price[b] }; };
/** С чем машину продали: это всегда можно вернуть бесплатно. */
/** Почему двигатель не поставить на эту машину здесь: дизель ставят на нагорье и не на лёгкую машину, бензиновый идёт гоночным машинам и машинам фракций. */
export function engineLock(s: GameState, id: PartId, t: TownId): string | null {
  const k = active(s).kind; if (ownsBody(s, 'engine', id) || id === 'steam') return null;
  if (id === 'petrol') return VEHICLES[k].maker || k === 'buggy' ? null : 'Подходит только гоночным машинам и машинам фракций';
  return k === 'light' ? `Не помещается в машину «${VEHICLES.light.name}»` : stepAt(TOWNS[t]) > 1 ? null : 'Дизель ставят только на нагорье';
}
export const stockPart = (k: VehicleKind, what: Slot): PartId => (what === 'wheels' || what === 'engine' ? VEHICLES[k][what] ?? STOCK[baseOf(k)][what] : what === 'ram' ? VEHICLES[k].ram ?? 'none' : what === 'gadget' ? 'none' : 'stock');
const bodyKey = (s: GameState, what: Slot, id: string) => `${active(s).kind}:${what}:${id}`;
export const ownsBody = (s: GameState, what: Slot, id: PartId) => id === stockPart(active(s).kind, what) || s.owned.includes(bodyKey(s, what, id));
export const bodyPrice = (s: GameState, what: Slot, id: PartId) => (ownsBody(s, what, id) ? 0 : Math.round(partDef(active(s).kind, what, id).price * discount(s) * (what === 'engine' ? perk(s, 'prospectors') * bonus(s, 'engine') : what === 'ram' || what === 'gadget' ? perk(s, 'british') : 1)));
export function setBody(s: GameState, what: Slot, id: PartId, t?: TownId): boolean {
  if (what === 'engine' && t && engineLock(s, id, t)) return false;
  const cost = bodyPrice(s, what, id); if (active(s)[what] === id || s.money < cost || !partList(active(s).kind, what).includes(id)) return false;
  if (!rebuild(s, { [what]: id })) return false;
  s.money -= cost; if (!ownsBody(s, what, id)) s.owned.push(bodyKey(s, what, id));
  return true;
}
export const gunPrice = (s: GameState, g: GunId) => Math.round(WEAPONS[g].price * discount(s) * bonus(s, 'gun') * (g === FIRST ? 1 : perk(s, 'british')));
/** Покупает орудие сразу в слот. Снятое ложится в багажник или на полку. */
export function mountGun(s: GameState, slot: number, g: GunId, trim?: Trim, cost = Math.round(gunPrice(s, g) * trimWorth(trim))): boolean {
  const v = active(s); if (slot >= specOf(s).guns || s.money < cost) return false;
  s.money -= cost; const [old, t] = strip(v, slot); arm(v, slot, g, trim); if (old) shelve(s, old, t);
  return true;
}
/** Особые вещи города: техника фракций и редкость дня. Орудия лежат среди орудий, приборы среди приборов, отдельного окна для них нет, решение по отзыву. */
function marvels(s: GameState, t: TownId, kind: 'gun' | 'gear'): Item[] {
  const put = (id: ItemId, trim: Trim): Item => ({ uid: s.nextId++, id, trim, x: 0, y: 0, rot: 0 }), l = techAt(s, t).filter((k) => ITEMS[NAMED[k].item].kind === kind).map((k) => put(NAMED[k].item, { named: k })), r = s.rare[t];
  if (r && ITEMS[r.id].kind === kind && !(r.trim.named && s.found.includes(r.trim.named))) { const i = put(r.id, r.trim); r.uid = i.uid; l.unshift(i); } return l;
}
/** Прилавок приборов на день: особые и несколько обычных, у каждого своё свойство. */
export function gears(s: GameState, t: TownId): Item[] {
  const old = s.gears[t]; if (old) return old; const rng = new Rng(s.seed * 11 + s.day * 137 + keys(TOWNS).indexOf(t) * 19), list = marvels(s, t, 'gear');
  for (let i = 0; i < 40 && list.filter((k) => !k.trim?.named).length < CFG.gears.shelf + (s.rare[t]?.trim.affix ? 1 : 0); i++) { const trim = rollGizmo(rng); if (!list.some((k) => k.trim?.affix === trim.affix)) list.push({ uid: s.nextId++, id: 'gizmo', trim, x: 0, y: 0, rot: 0 }); }
  return (s.gears[t] = list);
}
/** Именная вещь куплена: больше её нигде не продают. */
function own(s: GameState, i: { trim?: Trim }) { const id = i.trim?.named; if (!id) return; s.found.push(id); for (const m of [s.arms, s.gears]) for (const t of keys(TOWNS)) if (m[t]) m[t] = m[t]!.filter((k) => k.trim?.named !== id); }
/** Покупает прибор: он сразу встаёт в свободную розетку, а если занято, ложится в багажник или на склад. */
export function buyGear(s: GameState, t: TownId, uid: number): 'dash' | 'trunk' | 'stash' | null {
  const list = gears(s, t), i = list.findIndex((k) => k.uid === uid), it = list[i], v = active(s); if (!it || lock(s, t, it)) return null; const p = askPrice(s, t, it.id, it.trim); if (s.money < p) return null;
  let to: 'dash' | 'trunk' | 'stash' | null = 'dash'; if ((v.dash?.length ?? 0) < DASH) setDash(s, it.uid, [[it]]); else to = keep(s, it.id, it.trim); if (!to) return null;
  s.money -= p; list.splice(i, 1); own(s, it); return to;
}
/** Прилавок орудий. Раскладывается, когда на него впервые смотрят, и до утра не меняется. */
export const RACK: Size = [10, 7];
export function rack(s: GameState, t: TownId): Item[] {
  const old = s.arms[t]; if (old) return old; const rng = new Rng(s.seed * 7 + s.day * 131 + keys(TOWNS).indexOf(t) * 17), A = CFG.arms, cap = stepAt(TOWNS[t]), all = GUNS.filter((g) => stepOf(g) === cap && g !== FIRST && !WEAPONS[g].dear), ripe = all.filter((g) => WEAPONS[g].lvl <= s.level + 2), pool = ripe.length ? ripe : all.slice(0, 2), list: Item[] = [...marvels(s, t, 'gun'), { uid: s.nextId++, id: FIRST, x: 0, y: 0, rot: 0 }];
  // Дорогие орудия нагорья лежат всегда, в каждом городе свои два: на них копят.
  if (cap === 2) GUNS.filter((g) => WEAPONS[g].dear).filter((_, i) => i % 2 === keys(TOWNS).filter((k) => stepAt(TOWNS[k]) === 2).indexOf(t) % 2).forEach((g) => list.push({ uid: s.nextId++, id: g, x: 0, y: 0, rot: 0 }));
  // Одно редкое орудие лежит всегда: его видно, даже если вам его пока не продадут.
  // Модели не повторяются, пока есть из чего выбирать: на прилавок ходят смотреть, а не считать.
  for (let left = [...pool], i = 1; i < A.shelf; i++) { if (!left.length) left = [...pool]; const g = rng.pick(left); left = left.filter((k) => k !== g); list.push({ uid: s.nextId++, ...rollArm(g, rng, i === 1 ? [0, 0, 1, 0] : A.shop, s.found, 0, cap), x: 0, y: 0, rot: 0 }); }
  while (list.length > 1) { const l = repack(list, RACK); if (l) return (s.arms[t] = l); list.pop(); } return (s.arms[t] = list);
}
/** Сколько очков репутации у хозяина города не хватает для покупки. null, если продадут. Редкие орудия продают только своим, технику фракции тем, кому верит сама фракция, а редкость дня всем: это награда навыка. */
export function lock(s: GameState, t: TownId, i: { uid?: number; trim?: Trim }): { who: FactionId; need: number; left: number } | null {
  if (i.uid !== undefined && s.rare[t]?.uid === i.uid) return null; const made = i.trim?.named && NAMED[i.trim.named].from.startsWith('tech:') ? makerOf(i.trim.named) : null;
  const who = made ?? holder(s) ?? owner(s, t), need = made ? CFG.feud.tech : quality(i.trim) >= 2 && !i.trim?.affix ? CFG.arms.trust : -Infinity, left = Math.ceil(need - s.rep[who]); return left > 0 ? { who, need, left } : null;
}
/** Покупает орудие с прилавка: в слот машины или в багажник. */
export function buyArm(s: GameState, t: TownId, uid: number, slot: number | 'trunk', at?: Place): boolean {
  const list = rack(s, t), i = list.findIndex((k) => k.uid === uid), it = list[i]; if (!it || lock(s, t, it)) return false; const p = askPrice(s, t, it.id, it.trim);
  if (slot === 'trunk') { if (s.money < p || !lay(s, it, 'trunk', at)) return false; s.money -= p; } else if (!mountGun(s, slot, it.id as GunId, it.trim, p)) return false;
  list.splice(i, 1); own(s, it); return true;
}
/** Куда ложится снятое. В дороге склад далеко, поэтому только в багажник. Место можно указать точно. */
export type Where = 'trunk' | 'stash' | 'any';
/** Куда ещё можно положить снятое, когда багажник полон: добыча, у которой стоит машина. */
export interface Spare { list: Item[]; size: Size }
function lay(s: GameState, it: { id: ItemId; trim?: Trim }, where: Where, at?: Place, spare?: Spare): boolean {
  const [list, size] = where === 'stash' ? [s.stash, STASH] as const : [s.trunk, specOf(s).grid] as const, item = { id: it.id, ...(it.trim ? { trim: it.trim } : {}) };
  if (at && fits(list, size, it.id, at.x, at.y, at.rot)) { list.push({ uid: s.nextId++, ...item, ...at }); return true; }
  const put = { uid: s.nextId++, x: 0, y: 0, rot: 0, ...item }; return where === 'any' ? !!keep(s, it.id, it.trim) : stow(list, size, put) || (!!spare && stow(spare.list, spare.size, put));
}
/** Ставит орудие из багажника, со склада или из добычи. Прежнее ложится на его место, а не нашлось места, всё остаётся как было. */
export function mountItem(s: GameState, slot: number, uid: number, lists: Item[][] = [s.trunk, s.stash], where: Where = 'any', spare?: Spare): boolean {
  const v = active(s); if (slot >= specOf(s).guns) return false;
  for (const list of lists) {
    const i = list.findIndex((x) => x.uid === uid), it = list[i]; if (!it || ITEMS[it.id].kind !== 'gun') continue;
    list.splice(i, 1); const [old, t] = strip(v, slot); if (old && !lay(s, { id: old, trim: t ?? undefined }, where, undefined, spare)) { arm(v, slot, old, t ?? undefined); list.splice(i, 0, it); return false; }
    arm(v, slot, it.id as GunId, it.trim); return true;
  }
  return false;
}
export function unmount(s: GameState, slot: number, where: Where = 'any', at?: Place): boolean { const v = active(s), g = v.guns[slot]; if (!g || !lay(s, { id: g, trim: v.trims?.[slot] ?? undefined }, where, at)) return false; strip(v, slot); return true; }
/** Что можно доработать: орудия по слотам и четыре детали. */
export type TuneSpot = `gun:${number}` | 'cab' | 'bed' | 'wheels' | 'engine';
const tunesOf = (v: VehicleState, spot: TuneSpot): TuneId[] => (spot.startsWith('gun') ? v.trims?.[+spot.slice(4)]?.tunes : v.tunes?.[`${spot}:${v[spot as 'cab']}`]) ?? [];
export const tuneRoom = (s: GameState) => (has(s, 'tuner') ? 3 : 2);
export function tuneList(s: GameState, spot: TuneSpot): { id: TuneId; on: boolean; money: number; parts: number }[] {
  const v = active(s), gun = spot.startsWith('gun') ? v.guns[+spot.slice(4)] : null, on = tunesOf(v, spot); if (spot.startsWith('gun') && !gun) return [];
  return keys(TUNES).filter((k) => TUNES[k].for === (gun ? 'gun' : spot) && !(gun && TUNES[k].skip?.includes(famOf(gun))) && !(k === 'cooling' && gun && !WEAPONS[gun].mag)).map((id) => ({ id, on: on.includes(id), money: Math.round(TUNES[id].money * discount(s)), parts: Math.ceil(TUNES[id].parts * (has(s, 'tuner') ? 0.5 : 1)) }));
}
/** Доработка за запчасти и деньги. Остаётся на детали навсегда. */
export function tune(s: GameState, spot: TuneSpot, id: TuneId): boolean {
  const v = active(s), t = tuneList(s, spot).find((x) => x.id === id), on = tunesOf(v, spot); if (!t || t.on || on.length >= tuneRoom(s) || s.money < t.money || stock(s, 'part') < t.parts) return false;
  s.money -= t.money; take(s, 'part', t.parts); const k = v.hp / specOf(s).hp;
  if (spot.startsWith('gun')) { const i = +spot.slice(4); (v.trims ??= [])[i] = { ...v.trims[i], tunes: [...on, id] }; } else (v.tunes ??= {})[`${spot}:${v[spot as 'cab']}`] = [...on, id];
  v.hp = Math.round(specOf(s).hp * k); return true;
}
/** Мест на приборной доске. */
export const DASH = 2;
export function setDash(s: GameState, uid: number, lists: Item[][] = [s.trunk, s.stash]): boolean {
  const v = active(s); if ((v.dash ??= []).length >= DASH) return false;
  for (const list of lists) { const i = list.findIndex((x) => x.uid === uid), it = list[i]; if (!it?.trim || ITEMS[it.id].kind !== 'gear') continue; list.splice(i, 1); const k = v.hp / specOf(s).hp; v.dash.push({ id: it.id, trim: it.trim }); v.hp = Math.round(specOf(s).hp * k); return true; }
  return false;
}
export function dropDash(s: GameState, i: number, where: Where = 'any', at?: Place, spare?: Spare): boolean { const v = active(s), d = v.dash?.[i]; if (!d || !lay(s, d, where, at, spare)) return false; const k = v.hp / specOf(s).hp; v.dash!.splice(i, 1); v.hp = Math.round(specOf(s).hp * k); v.fuel = Math.min(v.fuel, specOf(s).tank); return true; }
/** Поместится ли груз, если поставить эту деталь. */
export const partFits = (s: GameState, change: Partial<VehicleState>) => !!repackIf(s.trunk, buildSpec({ ...active(s), ...change }, perks(s)).grid);
export const paintPrice = (s: GameState, p: PaintId) => (s.paints.includes(p) ? 0 : PAINTS[p].price);
export function setPaint(s: GameState, p: PaintId): boolean { const c = paintPrice(s, p); if (s.money < c || (active(s).paint ?? 'ochre') === p) return false; s.money -= c; if (!s.paints.includes(p)) s.paints.push(p); active(s).paint = p; return true; }
/** Полное обслуживание на свои деньги: ремонт и бак. */
export function serviceCost(s: GameState, t: TownId): number { const c = JSON.parse(JSON.stringify({ ...s, money: 1e6 })) as GameState; service(c, t); return 1e6 - c.money; }
export function service(s: GameState, t: TownId): boolean {
  const was = s.money, cost = repairCost(s);
  if (cost && s.money >= cost) repair(s);
  refuel(s, t);
  return s.money < was;
}
export const vehiclePrice = (s: GameState, k: VehicleKind) => Math.round(VEHICLES[k].price * discount(s));
/** Машины фракций, которые стоят в этом городе. Машины Братства стоят только на взятых базах, кому бы базу ни отдали. */
export const makesAt = (s: GameState, t: TownId): MakeId[] => MAKES.filter((k) => { const f = VEHICLES[k].maker!; return holder(s) ? f === 'bandits' : f !== 'bandits' && owner(s, t) === f; });
/** Вторая, тяжёлая машина каждой фракции: доверие к ней нужно больше. */
const HEAVY = new Set<VehicleKind>(MAKES.filter((k) => VEHICLES[k].class === 'Тяжёлый'));
/** Чего не хватает, чтобы купить машину фракции: поездки на нагорье и репутации. null, если продадут. */
export function carLock(s: GameState, k: VehicleKind): { who: FactionId; need: number; left: number; far: boolean } | null {
  const who = VEHICLES[k].maker === 'bandits' ? holder(s) ?? 'bandits' : VEHICLES[k].maker; if (!who) return null; const need = CFG.feud.cars[HEAVY.has(k) ? 1 : 0]!, left = Math.max(0, Math.ceil(need - s.rep[who])), far = !visited(s); return left || far ? { who, need, left, far } : null;
}
const sold = (s: GameState, t: TownId, k: VehicleKind) => !VEHICLES[k].maker || (makesAt(s, t).includes(k as MakeId) && !carLock(s, k));
export function buyVehicle(s: GameState, k: VehicleKind, t: TownId = s.lastTown): boolean {
  const p = vehiclePrice(s, k);
  if (s.money < p || s.garage.some((v) => v.kind === k) || !sold(s, t, k)) return false;
  s.money -= p; addVehicle(s, k); return true;
}
/** Ставит новую машину в гараж и сажает вас за руль. Орудий на ней нет. */
export function addVehicle(s: GameState, k: VehicleKind) {
  parkNew(s, k); switchVehicle(s, s.garage.length - 1);
  if (k === 'medium' && !s.stats.secondsToMule) s.stats.secondsToMule = s.stats.seconds;
}
/** Ставит новую машину в гараж, за рулём остаётся прежняя. */
export function parkNew(s: GameState, k: VehicleKind): VehicleState {
  const v = newVehicle(k, []);
  v.fuel = Math.min(v.fuel, 30); while (v.guns.length < buildSpec(v).guns) v.guns.push(null);
  if (v.paint && !s.paints.includes(v.paint)) s.paints.push(v.paint);
  s.garage.push(v); mark(s, OTHER); return v;
}
export function switchVehicle(s: GameState, i: number): boolean {
  const v = s.garage[i];
  if (!v || i === s.active || s.contracts.some((c) => c.cls && !c.lost && (c.cls === 'heavy') !== heavy(v.kind))) return false;
  const trunk = repackIf(s.trunk, buildSpec(v, perks(s)).grid); if (!trunk) return false;
  s.trunk = trunk; s.active = i;
  return true;
}

/** Машина в гараже, с которой можно переставить орудия на пустые места этой. */
export function donor(s: GameState): number { return active(s).guns.includes(null) ? s.garage.findIndex((v, i) => i !== s.active && v.guns.some((g) => g)) : -1; }
/** Переставляет орудия с другой машины. Что не вошло, остаётся на ней. */
export function moveArms(s: GameState, from: number): boolean {
  const v = active(s), old = s.garage[from]; if (!old || old === v) return false; let done = false;
  v.guns.forEach((g, i) => {
    const j = g ? -1 : old.guns.findIndex((x) => x); if (j < 0) return; const [gun, trim] = strip(old, j); arm(v, i, gun!, trim ?? undefined); done = true;
  });
  return done;
}
/** Сколько дадут за машину из гаража: доля цены её самой, купленных к ней деталей и улучшений, минус ремонт. */
export function carWorth(s: GameState, i: number): number {
  const v = s.garage[i]!, k = v.kind, own = s.owned.filter((o) => o.startsWith(`${k}:`)).reduce((n, o) => { const [, what, id] = o.split(':') as [string, Slot, PartId]; return n + (partList(k, what).includes(id) ? partDef(k, what, id).price : 0); }, 0);
  const ups = keys(UPGRADES).reduce((n, u) => n + UPGRADES[u].money.slice(0, v.upgrades[u]).reduce((a, b) => a + b, 0), 0), P = v.parts;
  const hurt = Math.max(0, buildSpec(v, perks(s)).hp - v.hp) * CFG.repairPerHp + [P.engine, P.wheelL, P.wheelR, P.gun].reduce((n, x) => n + (1 - x) * CFG.partRepair, 0);
  return Math.max(10, Math.round((VEHICLES[k].price + own + ups) * CFG.carResale - hurt));
}
/** Почему машину не продать: за рулём, нужна по заданию или снятое некуда положить. null, если можно. */
export function carStuck(s: GameState, i: number): 'wheel' | 'room' | null {
  const v = s.garage[i]; if (!v || i === s.active) return 'wheel';
  return unload({ ...s, trunk: [...s.trunk], stash: [...s.stash] }, v) ? null : 'room';
}
/** Снимает с машины орудия и приборы: на склад, а если там тесно, в багажник. */
function unload(s: GameState, v: VehicleState): boolean {
  const put = (id: ItemId, trim?: Trim | null) => { const it = { uid: s.nextId++, id, x: 0, y: 0, rot: 0, ...(trim ? { trim } : {}) }; return stow(s.stash, STASH, it) || stow(s.trunk, specOf(s).grid, it); };
  return v.guns.every((g, i) => !g || put(g, v.trims?.[i])) && (v.dash ?? []).every((d) => put(d.id, d.trim));
}
/** Продаёт машину из гаража вместе с купленными к ней деталями. Орудия и приборы остаются у игрока. */
export function sellVehicle(s: GameState, i: number): boolean {
  if (carStuck(s, i)) return false; const v = s.garage[i]!, p = carWorth(s, i); unload(s, v); s.money += p; s.stats.earned += p;
  s.owned = s.owned.filter((o) => !o.startsWith(`${v.kind}:`)); s.garage.splice(i, 1); if (s.active > i) s.active--; return true;
}

/** Смена дня: рынок остывает. */
export function newDay(s: GameState) {
  s.day++;
  for (const t of keys(TOWNS)) for (const g of keys(GOODS)) if (s.market[t][g]) s.market[t][g]! *= 1 - CFG.saturationRecovery;
}
const LOADS: [string, string][] = [
  ['Насосные клапаны', 'Без них вышка плюётся, с ними качает. Не ронять.'],
  ['Почта и газеты', 'Новости месячной давности. Здесь это свежие новости.'],
  ['Кровати для барака', 'Рабочих прислали раньше, чем мебель.'],
  ['Ящик с надписью «Не спрашивать»', 'Вы и не спросили. Это записано в вашу пользу.'],
  ['Динамитные шашки', 'По документам это свечи.'],
  ['Пианино губернатора', 'Расстроено. Дорога его не исправит.'],
];
/** За что можно заехать по пути: [название, что там делают]. */
const STOPS: [string, string][] = [
  ['Посылка с подписью', 'Бумагу подпишут на месте. Без подписи её никто не примет.'],
  ['Лекарства по списку', 'Половину отдать по дороге, половину довезти. Не перепутать половины.'],
  ['Инструмент напрокат', 'Забрать по дороге то, что обещали вернуть весной. Весна была.'],
  ['Семена и письма', 'Там ждут писем, здесь ждут семян. Перепутать уже пробовали.'],
];
/** Во сколько раз путь длиннее, чем от порта до промысла: так растут плата, опыт и срок. */
export const haul = (a: { x: number; z: number }, b: { x: number; z: number }, via?: { x: number; z: number }) => clamp((via ? span(a, via) + span(via, b) : span(a, b)) / span(TOWNS.port, TOWNS.wells), 0.85, 2.4);
/** Во сколько раз больше платят за дальний путь. Рост медленнее длины и с потолком: за один рейс нельзя накопить на деталь. */
const fare = (k: number, extra = 1) => Math.min(CFG.fare[1]!, (1 + (k - 1) * CFG.fare[0]!) * extra);
/** Давно ли вы проезжали город: ноль значит, что вы в нём стоите. */
const since = (s: GameState, t: TownId) => { const i = s.trail.lastIndexOf(t); return i < 0 ? 8 : s.trail.length - 1 - i; };
/** Ездили ли вы недавно этой дорогой, в любую сторону. */
export const worn = (s: GameState, a: TownId, b: TownId) => s.trail.some((t, i) => i > 0 && i > s.trail.length - 5 && ((t === a && s.trail[i - 1] === b) || (t === b && s.trail[i - 1] === a)));
/** Куда сегодня возят из города. Впереди места, где вас давно не было, а откуда вы только что приехали, стоит в конце. */
export function routes(s: GameState, t: TownId, rng: Rng): TownId[] {
  const rank = (k: TownId) => Math.min(since(s, k), 5) + rng.range(0, 2.5) - haul(TOWNS[t], TOWNS[k]) * 0.8 - (worn(s, t, k) ? 3 : 0);
  return keys(TOWNS).filter((k) => k !== t && TOWNS[k].open <= s.level && within(s, TOWNS[k])).map((k) => [k, rank(k)] as const).sort((a, b) => b[1] - a[1]).map(([k]) => k);
}
/** Место для заезда: не по пути, но и не на другом краю земли. */
function stopFor(s: GameState, t: TownId, to: TownId, rng: Rng): PoiId | null {
  const straight = span(TOWNS[t], TOWNS[to]), l = keys(POIS).filter((k) => !POIS[k].hid && !(POIS[k].empty && holds(s, POIS[k].empty)) && holds(s, POIS[k].if) && within(s, POIS[k])).filter((k) => { const d = span(TOWNS[t], POIS[k]) + span(POIS[k], TOWNS[to]); return d < straight * 1.55 + 250 && d > straight * 1.04; }); return l.length ? rng.pick(l) : null;
}
/** Контракт на день один, поэтому с уровнем он дороже: столько же раньше приносили два или три. */
const lone = (s: GameState) => CFG.slots.fee[Math.min(s.level, CFG.slots.fee.length) - 1]!;
export function makeOffers(s: GameState, t: TownId, rng: Rng): Contract[] {
  const boss = office(s, t), room = specOf(s).grid, /* Партию везут только в большом кузове, как у «Хаулера». */ big = room[0] * room[1] >= 35, ways = routes(s, t, rng), at = (i: number) => ways[i % ways.length]!, pay = (n: number) => Math.round(n * payRate(s) * growth(s) * hard(TOWNS[t]) * lone(s));
  // Плата, опыт и срок считаются по длине пути. За дорогу, где вас давно не видели, доплачивают.
  const base = (c: Omit<Contract, 'id' | 'from'>): Contract => { const k = c.item ? haul(TOWNS[t], TOWNS[c.to], c.via && POIS[c.via]) : 1, n = c.item && c.type !== 'duty' && !worn(s, t, c.to) ? 1 + CFG.fresh : 1; return { id: s.nextId++, from: t, ...(boss === 'company' ? {} : { faction: boss }), ...c, pay: Math.round(c.pay * fare(k, n)), xp: Math.round(c.xp * k), ...(c.timeLeft ? { timeLeft: Math.round((c.timeLeft * k) / 5) * 5 } : {}) }; };
  const list: Contract[] = [], warm = repTier(s.rep[boss]).contracts;
  if (warm) {
    const load = rng.pick(LOADS);
    list.push(base({ type: 'delivery', to: at(0), title: load[0], text: load[1], item: 'crate', pay: pay(rng.int(66, 76)), xp: 55 }));
    if (big) {
      const part = rng.pick(LOADS.filter((l) => l !== load));
      list.push(base({ type: 'delivery', to: at(1), title: `${part[0]}, партия`, text: part[1], item: 'bulky', pay: pay(rng.int(130, 150)), xp: 85 }));
    }
    const halt = stopFor(s, t, at(0), rng), why = rng.pick(STOPS);
    if (halt) list.push(base({ type: 'delivery', to: at(0), via: halt, title: why[0], text: `${why[1]} Заехать: ${POIS[halt].name}.`, item: 'crate', pay: pay(rng.int(80, 92)), xp: 65 }));
    list.push(base({ type: 'express', to: at(1), title: 'Срочный пакет', text: `Довезти в ${TOWNS[at(1)].name} до истечения времени. Опоздание съедает половину оплаты.`, item: 'packet', pay: pay(rng.int(78, 90)), xp: 65, timeLeft: 300 }));
    list.push(rng.chance(0.55)
      ? base({ type: 'hunt', to: t, title: 'Охота на бандита', text: 'Подбить или заставить сдаться одну бандитскую машину. Награда ждёт в любом городе.', pay: pay(rng.int(CFG.pay.hunt[0]!, CFG.pay.hunt[1]!) * (landAt(TOWNS[t].x, TOWNS[t].z) === 'high' ? CFG.pay.bounty : 1)), xp: 55, need: 1, progress: 0 })
      : base({ type: 'salvage', to: t, title: 'Запчасти для верфи', text: 'Привезти 3 запчасти в любой город. Они лежат там, где кому-то не повезло.', pay: pay(rng.int(110, 120)), xp: 40, need: 3 }));
  }
  // Работа под машину: где-то пролезет только лёгкая, где-то вытянет только тяжёлая.
  if (s.level >= CFG.classLevel && warm) list.push(rng.chance(0.5)
    ? base({ type: 'express', cls: 'light', to: at(2), title: rng.pick(['Сыворотка для лазарета', 'Чертежи под сиденьем', 'Живые почтовые голуби']), text: 'Нужна лёгкая машина: ехать быстро и никого не дожидаться.', item: 'packet', pay: pay(rng.int(112, 128)), xp: 80, timeLeft: 235 })
    : base({ type: 'delivery', cls: 'heavy', to: at(2), title: rng.pick(['Турбина для насосной', 'Колокол для часовни', 'Сейф без ключа']), text: 'Нужна тяжёлая машина: лёгкую этот груз раздавит вместе с водителем.', item: 'bulky', pay: pay(rng.int(176, 200)), xp: 110 }));
  if (t !== 'crown' && within(s, TOWNS.crown) && s.level > 1 && warm && (haul(TOWNS[t], TOWNS.crown) < 1.2 || rng.chance(0.3))) list.push(rng.chance(0.5)
    ? base({ type: 'delivery', to: 'crown', title: rng.pick(['Мундиры для гарнизона', 'Чайный сервиз, хрупко', 'Флаги, двадцать штук']), text: 'Британцы платят хорошо, потому что дорога к ним плохая.', item: big ? 'bulky' : 'crate', pay: pay(big ? rng.int(158, 178) : rng.int(92, 106)), xp: big ? 105 : 80 })
    : base({ type: 'express', to: 'crown', title: 'Депеша в форт', text: 'Пакет с сургучом. Если опоздать, его прочтут без уважения.', item: 'packet', pay: pay(rng.int(98, 112)), xp: 85, timeLeft: 330 }));
  // Контрактов нарочно мало: выбор на день короткий, и пропущенный завтра достанется другому. На первом уровне это всегда груз, потом любой вид работы, но груз чаще.
  const lvl = CFG.offerLevel as Partial<Record<Contract['type'], number>>, open = list.filter((c) => s.level >= (c.via ? 2 : lvl[c.type] ?? 1)).map((c) => [c, rng.range(0, 1)] as const).sort((a, b) => a[1] - b[1]).map(([c]) => c), load = open.find((c) => c.item && !c.via && !c.cls), short = load && (s.level < 2 || rng.chance(0.4)) ? [load] : open;
  list.splice(0, list.length, ...short.slice(0, 1 - jobSlots(s, t)));
  list.push(base({ type: 'duty', to: otherTown(t), title: 'Дежурный рейс', text: 'Мешок казённых бумаг. Платят мало, зато Компания заправит 12 литров и залатает машину за свой счёт.', item: 'sack', pay: 26, xp: 30 }));
  return list;
}
/** Во сколько раз больше платят в этой локации: на нагорье враги сильнее. */
const hard = (p: { x: number; z: number }) => (landAt(p.x, p.z) === 'high' ? CFG.pay.high : 1);
/** Плата за дополнительное задание: не меньше двух обычных доставок того же уровня, а запчасти, которые просят привезти, оплачены отдельно. */
export function questFee(s: GameState, id: QuestId): number {
  const Q = QUESTS[id], P = CFG.pay, k = Q.kind === 'story' || Q.kind === 'lesson' ? 0 : Q.fee ?? P.quest; if (!k) return Q.reward?.money ?? 0;
  return Math.round(Math.max(k * P.usual, Q.reward?.money ?? 0) * growth(s) * hard(isPlace(Q.giver) ? POIS[Q.giver] : TOWNS[CHARS[Q.giver].town]) + Q.stages.reduce((n, st) => n + (st.type === 'bring' ? st.n! : 0), 0) * P.part);
}
/** Сколько стоит мир с фракцией: чем глубже ссора, тем дороже каждое очко. 0, если мириться не из-за чего. */
export const peacePrice = (s: GameState, f: FactionId) => { const n = -s.rep[f], P = CFG.peace; return n < -P.from ? 0 : Math.round(n * (P.point + n * P.deep) * growth(s)); };
/** Почему деньгами не помириться: ссора по сюжету. */
export const feud = (s: GameState, f: FactionId) => { const F = FACTIONS[f].feud; return F && holds(s, F.if) ? F.why : null; };
/** Плата за мир поднимает репутацию до нуля, не выше. */
export function makePeace(s: GameState, f: FactionId): boolean { const p = peacePrice(s, f); if (!p || feud(s, f) || s.money < p) return false; s.money -= p; s.rep[f] = 0; return true; }

const isCargo = (k: Contract) => k.type === 'delivery' || k.type === 'express' || k.type === 'duty' || k.type === 'smuggle';
/** Почему контракт нельзя взять, или null. */
export function refuse(s: GameState, c: Contract): string | null {
  if (isCargo(c) && s.contracts.some((k) => isCargo(k) && !k.lost)) return 'Вы уже везёте чужой груз. Один груз за рейс';
  if (!isCargo(c) && s.contracts.filter((k) => !isCargo(k)).length >= 3) return 'Не больше трёх поручений сразу';
  if (c.cls && (c.cls === 'heavy') !== heavy(active(s).kind)) return c.cls === 'heavy' ? 'Нужна тяжёлая машина, например «Хаулер»' : 'Нужна лёгкая машина, например «Хоппер» или «Дрэгонфлай»';
  if (c.item && !room(s, c.item, true)) return 'Не хватает места в багажнике';
  return null;
}
/** Работа от посетителя бара: зависит от его фракции и обновляется каждый день. */
/** Что из предложений конторы уже открыто. Виды работы добавляются с уровнем, дежурный рейс нужен только тем, кто на мели. */
export function openOffers(s: GameState, t: TownId): Contract[] {
  const lvl = CFG.offerLevel as Partial<Record<Contract['type'], number>>, list = s.offers[t].filter((c) => c.type !== 'duty' && s.level >= (c.via ? 2 : lvl[c.type] ?? 1)), v = active(s);
  const broke = s.money < 15 || v.fuel < 5 || v.hp < specOf(s).hp * 0.35, idle = !list.length && !s.contracts.length && !jobSlots(s, t);
  return broke || idle ? [...list, ...s.offers[t].filter((c) => c.type === 'duty')] : list;
}
/** Предлагает ли сегодня работу человек из бара. Тогда контора молчит: контракт в городе на день один. */
export const jobSlots = (s: GameState, t: TownId) => (s.level >= CFG.slots.job && (s.day + keys(TOWNS).indexOf(t)) % 2 === 0 ? 1 : 0);
export function makeJob(s: GameState, who: CharId, rng: Rng): Contract {
  const c = CHARS[who], cargo = ['delivery', 'smuggle', 'courier'].includes(c.job), to = cargo ? routes(s, c.town, rng)[0]! : c.town, far = cargo ? haul(TOWNS[c.town], TOWNS[to]) : 1, pay = (n: number) => Math.round(n * fare(far) * payRate(s) * growth(s) * hard(TOWNS[c.town]) * lone(s));
  const base = { id: s.nextId++, from: c.town, to, giver: who, faction: c.faction };
  switch (c.job) {
    case 'delivery': { const l = rng.pick(LOADS); return { ...base, type: 'delivery', title: l[0], text: l[1], item: 'long', pay: pay(rng.int(78, 90)), xp: Math.round(60 * far) }; }
    case 'smuggle': return { ...base, type: 'smuggle', title: 'Груз без накладной', text: 'Виски под видом микстуры. Бандиты знают о таком грузе и нападают чаще.', item: 'crate', pay: Math.round(pay(rng.int(96, 112)) * (1 + echo(s, 'smuggle')) * (1 + trait(s, 'smuggle'))), xp: Math.round(70 * far) };
    case 'hunt': { const need = s.level >= 3 ? 2 : 1; return { ...base, type: 'hunt', title: need > 1 ? 'Зачистка дороги' : 'Одним бандитом меньше', text: `Подбить или заставить сдаться: ${need}. Награда ждёт в любом городе.`, pay: pay(CFG.pay.target * need), xp: 50 * need, need, progress: 0 }; }
    case 'raid': return { ...base, type: 'raid', title: 'Привет Компании', text: 'Остановить один грузовик или патруль Компании. Компания этого не забудет.', pay: pay(rng.int(92, 106)), xp: 70, need: 1, progress: 0 };
    case 'courier': return { ...base, type: 'express', title: 'Письмо, которое не читали', text: 'Довезти быстро и не заглядывать. Опоздание съедает половину оплаты.', item: 'packet', pay: pay(rng.int(80, 94)), xp: Math.round(65 * far), timeLeft: Math.round(58 * far) * 5 };
    default: return { ...base, type: 'salvage', title: 'Железо для своих', text: 'Привезти 3 запчасти в любой город.', pay: pay(rng.int(110, 122)), xp: 40, need: 3 };
  }
}
export function takeJob(s: GameState, who: CharId): string | null {
  const c = s.jobs[who]; if (!c) return 'Работы сегодня нет';
  const no = refuse(s, c); if (no) return no;
  delete s.jobs[who]; s.contracts.push(c); if (c.item) give(s, c.item, { contract: c.id });
  return null;
}
/** Город, откуда посту возят товар: лавка фракции, а если она в другой местности, то ближайший город. */
export function seat(f: FactionId, at: { x: number; z: number }): TownId { const t = FACTIONS[f].shop as TownId, d = (k: TownId) => dist2(TOWNS[k], at); return d(t) < 5000 ? t : keys(TOWNS).sort((a, b) => d(a) - d(b))[0]!; }
/** Работа коменданта на взятой базе: одна на день, какая, зависит от фракции. */
export function postTask(s: GameState, n: number, at: { x: number; z: number }, rng: Rng): Contract | null {
  const f = s.holds[n]; if (!f) return null; const old = s.tasks[n]; if (old?.day === s.day) return old.c;
  const t = seat(f, at), pay = (k: number) => Math.round(k * payRate(s) * growth(s) * hard(at)), base = { id: s.nextId++, from: t, to: t, faction: f }; let c: Contract;
  if (f === 'company') { const to = routes(s, t, rng)[0]!, far = haul(at, TOWNS[to]), l = rng.pick(LOADS); c = { ...base, to, type: 'delivery', title: l[0], text: l[1], item: 'crate', pay: Math.round(pay(rng.int(70, 82)) * fare(far)), xp: Math.round(58 * far) }; }
  else if (f === 'british') c = { ...base, type: 'hunt', title: 'Очистить дорогу у поста', text: 'Подбить или заставить сдаться две бандитские машины. Награда ждёт в любом городе.', pay: pay(CFG.pay.target * 2), xp: 100, need: 2, progress: 0 };
  else if (f === 'prospectors') c = { ...base, type: 'salvage', title: 'Запчасти для мастерской', text: 'Привезти 3 запчасти в любой город. Оттуда их заберут старатели.', pay: pay(rng.int(110, 122)), xp: 40, need: 3 };
  else c = { ...base, type: 'raid', title: 'Остановить машину Компании', text: 'Подбить один грузовик или патруль Компании. Награда ждёт в любом городе.', pay: pay(rng.int(92, 106)), xp: 70, need: 1, progress: 0 };
  s.tasks[n] = { day: s.day, c }; return c;
}
/** Берёт работу коменданта. Возвращает причину отказа. */
export function takeTask(s: GameState, n: number): string | null {
  const c = s.tasks[n]?.day === s.day ? s.tasks[n]!.c : null; if (!c) return 'Работы сегодня нет'; const no = refuse(s, c); if (no) return no;
  s.tasks[n] = { day: s.day, c: null }; s.contracts.push(c); if (c.item) give(s, c.item, { contract: c.id }); return null;
}
/** Сколько очков репутации принесёт контракт. */
export const credit = (c: Contract) => (c.type === 'duty' ? 1 : c.giver ? 5 : 3);
export const jobHint = (c: Contract) => `${c.pay} $${c.item ? `, груз: ${ITEMS[c.item].name.toLowerCase()}, клеток ${area(c.item)}` : ''}, ${FACTIONS[c.faction ?? 'company'].short} +${credit(c)}`;

export function takeContract(s: GameState, t: TownId, id: number): string | null {
  const i = s.offers[t].findIndex((c) => c.id === id), c = s.offers[t][i];
  if (!c) return 'Контракта уже нет';
  const no = refuse(s, c); if (no) return no;
  s.offers[t].splice(i, 1); s.contracts.push(c); if (c.item) give(s, c.item, { contract: c.id });
  if (c.type === 'duty') {
    const v = active(s), spec = specOf(s);
    v.fuel = Math.min(spec.tank, v.fuel + 12); v.hp = Math.max(v.hp, spec.hp * 0.45);
    v.parts.engine = Math.max(v.parts.engine, 0.6); v.parts.wheelL = Math.max(v.parts.wheelL, 0.6); v.parts.wheelR = Math.max(v.parts.wheelR, 0.6); v.parts.gun = Math.max(v.parts.gun, 0.6);
  }
  return null;
}
export interface Settled { contract: Contract; pay: number; late: boolean }
/** Выполнен ли контракт: можно ли сдать его в этом городе. */
export const ready = (s: GameState, t: TownId, c: Contract): boolean => !c.lost && (c.type === 'hunt' || c.type === 'raid' ? (c.progress ?? 0) >= (c.need ?? 1) : c.type === 'salvage' ? stock(s, 'part') >= (c.need ?? 0) : c.to === t && (!c.via || !!c.seen));
/** Приём выполненных контрактов: одного, если назван номер, иначе всех. В игре их сдают человеку в разговоре. */
export function settle(s: GameState, t: TownId, id?: number): { done: Settled[]; ups: number } {
  const done: Settled[] = []; let ups = 0;
  s.contracts = s.contracts.filter((c) => {
    if ((id !== undefined && c.id !== id) || !ready(s, t, c)) return true;
    if (c.type === 'salvage') take(s, 'part', c.need!);
    s.trunk = s.trunk.filter((i) => i.contract !== c.id);
    const late = c.type === 'express' && (c.timeLeft ?? 0) <= 0, pay = Math.round((late ? c.pay / 2 : c.pay) * (1 - (s.gunner ? GUNNERS[s.gunner].share : 0)));
    s.money += pay; s.stats.earned += pay; s.stats.trips++; deed(s, 'trip'); if (c.type === 'smuggle') deed(s, 'smuggle');
    ups += addXp(s, late ? c.xp / 2 : c.xp);
    favor(s, c.faction ?? 'company', late ? 0 : credit(c));
    done.push({ contract: c, pay, late });
    return false;
  });
  return { done, ups };
}
/** Поражение: груз остаётся на месте боя, ремонт оплачивается, машина и детали сохраняются. */
export function defeat(s: GameState, x: number, z: number): { town: TownId; cost: number; lostGoods: number } {
  const town = nearTown(s, { x, z });
  // Запчасти, инструменты и вещи по заданиям остаются у вас, остальное лежит на месте боя.
  const left = s.trunk.filter((i) => i.quest === undefined && ITEMS[i.id].kind !== 'part' && i.id !== 'tools'), lostGoods = left.reduce((n, i) => n + qty(i), 0);
  if (lostGoods) {
    // Старая потерянная поклажа пропадает: на карте лежит только последняя.
    if (s.pile) dropPile(s);
    s.pile = { x, z, items: left, hours: CFG.salvageHours };
    for (const c of s.contracts) if (left.some((i) => i.contract === c.id)) c.lost = true;
    s.trunk = s.trunk.filter((i) => !left.includes(i));
  }
  const v = active(s), spec = specOf(s), cost = Math.min(s.money, Math.round((CFG.defeatRepairFee * rule(s, 'mend') + CFG.towToTownFee) * (has(s, 'bigman') ? 0.5 : 1)));
  s.money -= cost;
  v.hp = Math.round(spec.hp * 0.75); v.parts = { engine: 1, wheelL: 1, wheelR: 1, gun: 1 }; v.fuel = Math.max(v.fuel, 10);
  s.leak = false; s.stats.defeats++;
  return { town, cost, lostGoods };
}
/** Потерянный груз пропал: вместе с ним пропадают и его контракты. */
export function dropPile(s: GameState) { const p = s.pile; s.pile = null; if (p) s.contracts = s.contracts.filter((c) => !p.items.some((i) => i.contract === c.id)); }
export { STASH };
