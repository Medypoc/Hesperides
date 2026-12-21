/** Чистые правила торговли, ремонта, долга и контрактов. Проверяются тестами без графики. */
import { AMMO, CFG, GOODS, TOWNS, UPGRADES, VEHICLES, WEAPONS, keys, otherTown, type AmmoId, type GoodId, type GunId, type TownId, type UpgradeId, type VehicleKind, CHARS, FACTIONS, POIS, type CharId, type FactionId } from './data';
import { active, addXp, ammoMax, buildSpec, cargoFree, cargoUsed, changeRep, newVehicle, repTier, specOf, type Contract, type GameState } from './state';
import { clamp } from './math';
import type { Rng } from './rng';

const discount = (s: GameState) => repTier(s.rep.company).price;
/** Дружба с фракцией (25 и выше) даёт скидку на то, в чём она сильна. */
export const perk = (s: GameState, f: FactionId) => (s.rep[f] >= 25 ? 0.85 : 1);

/** Средняя цена: зависит от города и от того, сколько товара игрок недавно купил или продал. */
export function midPrice(s: GameState, t: TownId, g: GoodId): number {
  const good = GOODS[g];
  return good.base * (t === 'port' ? good.port : good.wells) * (1 + (s.market[t][g] ?? 0));
}
export function buyPrice(s: GameState, t: TownId, g: GoodId): number {
  return Math.max(1, Math.round(midPrice(s, t, g) * (1 + CFG.spread) * (s.skills.trade >= 1 ? 0.96 : 1) * Math.max(1, discount(s))));
}
export function sellPrice(s: GameState, t: TownId, g: GoodId): number {
  return Math.max(1, Math.round(midPrice(s, t, g) * (1 - CFG.spread) * (s.skills.trade >= 1 ? 1.04 : 1)));
}
export function buyGood(s: GameState, t: TownId, g: GoodId): boolean {
  const p = buyPrice(s, t, g);
  if (s.money < p || cargoFree(s) < 1) return false;
  s.money -= p; s.cargo[g] = (s.cargo[g] ?? 0) + 1;
  s.market[t][g] = clamp((s.market[t][g] ?? 0) + CFG.saturationPerUnit, -0.6, 0.6);
  return true;
}
export function sellGood(s: GameState, t: TownId, g: GoodId): boolean {
  if (!s.cargo[g]) return false;
  const p = sellPrice(s, t, g);
  s.money += p; s.stats.earned += p; s.cargo[g]!--;
  if (!s.cargo[g]) delete s.cargo[g];
  s.market[t][g] = clamp((s.market[t][g] ?? 0) - CFG.saturationPerUnit, -0.6, 0.6);
  return true;
}

export function repairCost(s: GameState): number {
  const v = active(s), spec = specOf(s), p = v.parts;
  const parts = [p.engine, p.wheelL, p.wheelR, p.gun].reduce((n, x) => n + (1 - x) * CFG.partRepair, 0);
  const raw = (Math.max(0, spec.hp - v.hp) * CFG.repairPerHp + parts) * (s.skills.mech >= 1 ? 0.6 : 1);
  return raw < 0.05 ? 0 : Math.max(1, Math.round(raw * discount(s)));
}
export type PayResult = 'paid' | 'credit' | 'part' | 'no';
export function repair(s: GameState): PayResult {
  const cost = repairCost(s), v = active(s);
  if (cost === 0) return 'no';
  let how: PayResult = 'paid';
  if (s.money >= cost) s.money -= cost;
  else if (!s.overdue) { s.debt += cost - s.money; s.money = 0; how = 'credit'; }
  else if (s.money > 0) {
    // Кредит закрыт: мастер чинит ровно на те деньги, что есть.
    const k = s.money / cost, p = v.parts; s.money = 0;
    v.hp += (specOf(s).hp - v.hp) * k;
    p.engine += (1 - p.engine) * k; p.wheelL += (1 - p.wheelL) * k; p.wheelR += (1 - p.wheelR) * k; p.gun += (1 - p.gun) * k;
    return 'part';
  } else return 'no';
  v.hp = specOf(s).hp; v.parts = { engine: 1, wheelL: 1, wheelR: 1, gun: 1 }; s.leak = false;
  return how;
}
export const fuelPrice = (s: GameState, t: TownId) => CFG.fuelPrice * (t === 'wells' ? 0.8 : 1) * discount(s);
export function refuel(s: GameState, t: TownId): number {
  const v = active(s), p = fuelPrice(s, t);
  const litres = Math.min(specOf(s).tank - v.fuel, s.money / p);
  if (litres < 0.3) return 0;
  const cost = Math.min(s.money, Math.ceil(litres * p));
  s.money -= cost; v.fuel += litres;
  return cost;
}
export const ammoPrice = (s: GameState, id: AmmoId) => Math.max(1, Math.round(AMMO[id].price * discount(s)));
export function buyAmmo(s: GameState, id: AmmoId): boolean {
  const v = active(s), p = ammoPrice(s, id);
  if (s.money < p || v.ammo[id] >= ammoMax(id)) return false;
  s.money -= p; v.ammo[id] = Math.min(ammoMax(id), v.ammo[id] + AMMO[id].pack);
  return true;
}
export function upgradeCost(s: GameState, id: UpgradeId): { money: number; parts: number } | null {
  const lvl = active(s).upgrades[id], u = UPGRADES[id];
  if (lvl >= u.max) return null;
  return { money: Math.round(u.money[lvl]! * discount(s) * perk(s, id === 'engine' ? 'prospectors' : 'british') * (active(s).kind === 'medium' ? 1.3 : 1)), parts: u.parts[lvl]! };
}
export function buyUpgrade(s: GameState, id: UpgradeId): boolean {
  const c = upgradeCost(s, id);
  if (!c || s.money < c.money || s.parts < c.parts) return false;
  s.money -= c.money; s.parts -= c.parts; active(s).upgrades[id]++;
  return true;
}
export const kitCost = (s: GameState) => Math.round(35 * perk(s, 'prospectors'));
export function setKit(s: GameState, kit: 'tank' | 'rack'): boolean {
  const v = active(s);
  if (v.kit === kit || s.money < kitCost(s)) return false;
  if (cargoUsed(s) > buildSpec({ ...v, kit }, s.skills).cargo) return false;
  s.money -= kitCost(s); v.kit = kit; v.fuel = Math.min(v.fuel, specOf(s).tank);
  return true;
}
export const gunPrice = (s: GameState, g: GunId) => Math.round(WEAPONS[g].price * discount(s) * (g === 'cannon' ? perk(s, 'british') : 1));
/** Ставит орудие в слот. Снятое орудие засчитывается за половину цены. */
export function mountGun(s: GameState, slot: number, g: GunId): boolean {
  const v = active(s);
  if (slot >= specOf(s).guns || v.guns[slot] === g || slot > v.guns.length) return false;
  const old = v.guns[slot], cost = gunPrice(s, g) - (old ? Math.round(WEAPONS[old].price / 2) : 0);
  if (s.money < cost) return false;
  s.money -= cost; v.guns[slot] = g;
  return true;
}
/** Полное обслуживание на свои деньги: ремонт, бак и патроны для стоящих орудий. */
export function serviceCost(s: GameState, t: TownId): number { const c = JSON.parse(JSON.stringify({ ...s, money: 1e6 })) as GameState; service(c, t); return 1e6 - c.money; }
export function service(s: GameState, t: TownId): boolean {
  const was = s.money, v = active(s), cost = repairCost(s);
  if (cost && s.money >= cost) repair(s);
  refuel(s, t);
  for (const k of keys(AMMO)) if (k === 'mine' || v.guns.includes(k)) while (buyAmmo(s, k));
  return s.money < was;
}
export const vehiclePrice = (s: GameState, k: VehicleKind) => Math.round(VEHICLES[k].price * discount(s));
export function buyVehicle(s: GameState, k: VehicleKind): boolean {
  const p = vehiclePrice(s, k);
  if (s.money < p || s.garage.some((v) => v.kind === k)) return false;
  s.money -= p;
  const v = newVehicle(k);
  v.ammo.mg = 90; v.ammo.mine = 2; v.fuel = 30;
  s.garage.push(v);
  switchVehicle(s, s.garage.length - 1);
  if (k === 'medium' && !s.stats.secondsToMule) s.stats.secondsToMule = s.stats.seconds;
  return true;
}
export function switchVehicle(s: GameState, i: number): boolean {
  const v = s.garage[i];
  if (!v || i === s.active || cargoUsed(s) > buildSpec(v, s.skills).cargo) return false;
  s.active = i;
  return true;
}

export function payDebt(s: GameState, sum: number): boolean {
  sum = Math.min(sum, s.debt);
  if (sum <= 0 || s.money < sum) return false;
  s.money -= sum; s.debt -= sum;
  if (s.dueDays > 0 && sum >= Math.min(dueSum(s), s.debt + sum)) { s.dueDays = 0; if (s.overdue) { s.overdue = false; changeRep(s, 'company', 4); } }
  return true;
}
/** Сколько спишут при въезде в город: по платежу за каждый прошедший день. */
export const dueSum = (s: GameState) => Math.min(CFG.debtPayment * s.dueDays, s.debt);
/** Смена дня: платёж копится, рынок остывает. Деньги в дороге не трогаем. */
export function newDay(s: GameState) {
  s.day++;
  for (const t of keys(TOWNS)) for (const g of keys(GOODS)) if (s.market[t][g]) s.market[t][g]! *= 1 - CFG.saturationRecovery;
  if (s.debt > 0) s.dueDays++;
}
/** Списание долга в конторе при въезде. Не хватило денег: просрочка, а платёж ждёт следующего раза. */
export function collectDebt(s: GameState): { result: 'none' | 'paid' | 'late'; sum: number } {
  const sum = dueSum(s);
  if (sum <= 0) { s.dueDays = 0; return { result: 'none', sum: 0 }; }
  if (s.money >= sum) { s.money -= sum; s.debt -= sum; s.dueDays = 0; s.overdue = false; return { result: 'paid', sum }; }
  if (s.overdue) return { result: 'none', sum };
  s.overdue = true; s.missed++; s.debt += CFG.lateFee; changeRep(s, 'company', -8);
  return { result: 'late', sum };
}

const LOADS: [string, string][] = [
  ['Насосные клапаны', 'Без них вышка плюётся, с ними качает. Не ронять.'],
  ['Почта и газеты', 'Новости месячной давности. Здесь это свежие новости.'],
  ['Кровати для барака', 'Рабочих прислали раньше, чем мебель.'],
  ['Ящик с надписью «Не спрашивать»', 'Вы и не спросили. Это записано в вашу пользу.'],
  ['Динамитные шашки', 'По документам это свечи.'],
  ['Пианино губернатора', 'Расстроено. Дорога его не исправит.'],
];
export function makeOffers(s: GameState, t: TownId, rng: Rng): Contract[] {
  const cap = specOf(s).cargo, to = otherTown(t), pay = (n: number) => Math.round(n * (s.skills.trade >= 2 ? 1.25 : 1) * (1 + Math.min(s.level - 1, 10) * 0.03));
  const base = (c: Omit<Contract, 'id' | 'from'>): Contract => ({ id: s.nextId++, from: t, ...c });
  const list: Contract[] = [];
  const dest = TOWNS[to].name;
  if (repTier(s.rep.company).contracts) {
    const load = rng.pick(LOADS);
    list.push(base({ type: 'delivery', to, title: load[0], text: load[1], slots: 2, pay: pay(rng.int(32, 38)), xp: 45 }));
    if (cap >= 12) {
      const big = rng.pick(LOADS.filter((l) => l !== load));
      list.push(base({ type: 'delivery', to, title: `${big[0]}, партия`, text: big[1], slots: 7, pay: pay(rng.int(68, 80)), xp: 70 }));
    }
    list.push(base({ type: 'express', to, title: 'Срочный пакет', text: `Довезти в ${dest} до истечения времени. Опоздание съедает половину оплаты.`, slots: 1, pay: pay(rng.int(40, 46)), xp: 55, timeLeft: 170 }));
    list.push(rng.chance(0.55)
      ? base({ type: 'hunt', to, title: 'Охота на бандита', text: 'Подбить или заставить сдаться одну бандитскую машину. Награда ждёт в любом городе.', slots: 0, pay: pay(rng.int(22, 28)), xp: 50, need: 1, progress: 0 })
      : base({ type: 'salvage', to, title: 'Металл для верфи', text: 'Привезти 5 металлолома в любой город. Он лежит там, где кому-то не повезло.', slots: 0, pay: pay(22), xp: 35, need: 5 }));
  }
  list.push(base({ type: 'duty', to, title: 'Дежурный рейс', text: 'Мешок казённых бумаг. Платят мало, зато Компания заправит 12 литров и залатает машину в долг.', slots: 1, pay: 18, xp: 25 }));
  return list;
}
const isCargo = (k: Contract) => k.type === 'delivery' || k.type === 'express' || k.type === 'duty' || k.type === 'smuggle';
/** Почему контракт нельзя взять, или null. */
export function refuse(s: GameState, c: Contract): string | null {
  if (isCargo(c) && s.contracts.some((k) => isCargo(k) && !k.lost)) return 'Вы уже везёте чужой груз. Один груз за рейс';
  if (!isCargo(c) && s.contracts.filter((k) => !isCargo(k)).length >= 3) return 'Не больше трёх поручений сразу';
  if (cargoFree(s) < c.slots) return 'Не хватает места в кузове';
  return null;
}
/** Работа от посетителя бара: зависит от его фракции и обновляется каждый день. */
/** Что из предложений конторы уже открыто. Виды работы добавляются с уровнем, дежурный рейс нужен только тем, кто на мели. */
export function openOffers(s: GameState, t: TownId): Contract[] {
  const lvl = CFG.offerLevel as Partial<Record<Contract['type'], number>>, list = s.offers[t].filter((c) => c.type !== 'duty' && s.level >= (lvl[c.type] ?? 1)), v = active(s);
  const broke = s.money < 15 || v.fuel < 5 || v.hp < specOf(s).hp * 0.35, idle = !list.length && !s.contracts.length;
  return broke || idle ? [...list, ...s.offers[t].filter((c) => c.type === 'duty')] : list;
}
/** Сколько человек в баре одновременно предлагают работу. */
export const jobSlots = (s: GameState) => Math.min(3, s.level - 1);
export function makeJob(s: GameState, who: CharId, rng: Rng): Contract {
  const c = CHARS[who], to = otherTown(c.town), pay = (n: number) => Math.round(n * (s.skills.trade >= 2 ? 1.25 : 1) * (1 + Math.min(s.level - 1, 10) * 0.03));
  const base = { id: s.nextId++, from: c.town, to, giver: who, faction: c.faction };
  switch (c.job) {
    case 'delivery': { const l = rng.pick(LOADS); return { ...base, type: 'delivery', title: l[0], text: l[1], slots: 3, pay: pay(rng.int(38, 44)), xp: 50 }; }
    case 'smuggle': return { ...base, type: 'smuggle', title: 'Груз без накладной', text: 'Виски под видом микстуры. Дорожный пост может его изъять.', slots: 2, pay: Math.round(pay(rng.int(50, 60)) * (s.skills.trade >= 3 ? 1.4 : 1)), xp: 60 };
    case 'hunt': { const need = s.level >= 3 ? 2 : 1; return { ...base, type: 'hunt', title: need > 1 ? 'Зачистка дороги' : 'Одним бандитом меньше', text: `Подбить или заставить сдаться: ${need}. Награда ждёт в любом городе.`, slots: 0, pay: pay(26 * need), xp: 45 * need, need, progress: 0 }; }
    case 'raid': return { ...base, type: 'raid', title: 'Привет Компании', text: 'Остановить один грузовик или патруль Компании. Компания этого не забудет.', slots: 0, pay: pay(rng.int(55, 65)), xp: 60, need: 1, progress: 0 };
    case 'scout': return { ...base, type: 'scout', title: 'Белое пятно на карте', text: 'Осмотреть одно место, отмеченное знаком вопроса.', slots: 0, pay: pay(rng.int(26, 32)), xp: 40, need: 1, progress: 0 };
    default: return { ...base, type: 'salvage', title: 'Железо для своих', text: 'Привезти 4 металлолома в любой город.', slots: 0, pay: pay(rng.int(22, 26)), xp: 35, need: 4 };
  }
}
export function takeJob(s: GameState, who: CharId): string | null {
  const c = s.jobs[who]; if (!c) return 'Работы сегодня нет';
  const no = refuse(s, c); if (no) return no;
  delete s.jobs[who]; s.contracts.push(c);
  return null;
}
export const jobHint = (c: Contract) => `${c.pay} $${c.slots ? `, ${c.slots} мест.` : ''}, ${FACTIONS[c.faction ?? 'company'].short}`;
/** Место, которое игрок ещё не видел на карте. */
export const isShown = (s: GameState, id: keyof typeof POIS) => !!POIS[id].known || s.revealed.includes(id) || s.pois.includes(id);

export function takeContract(s: GameState, t: TownId, id: number): string | null {
  const i = s.offers[t].findIndex((c) => c.id === id), c = s.offers[t][i];
  if (!c) return 'Контракта уже нет';
  const no = refuse(s, c); if (no) return no;
  s.offers[t].splice(i, 1); s.contracts.push(c);
  if (c.type === 'duty') {
    const v = active(s), spec = specOf(s);
    v.fuel = Math.min(spec.tank, v.fuel + 12); v.hp = Math.max(v.hp, spec.hp * 0.45);
    v.parts.engine = Math.max(v.parts.engine, 0.6); v.parts.wheelL = Math.max(v.parts.wheelL, 0.6); v.parts.wheelR = Math.max(v.parts.wheelR, 0.6); v.parts.gun = Math.max(v.parts.gun, 0.6);
    s.debt += 6;
  }
  return null;
}
export interface Settled { contract: Contract; pay: number; late: boolean }
/** Приём контрактов при въезде в город. */
export function settle(s: GameState, t: TownId): { done: Settled[]; ups: number } {
  const done: Settled[] = []; let ups = 0;
  s.contracts = s.contracts.filter((c) => {
    if (c.lost) return true;
    const ok = c.type === 'hunt' || c.type === 'scout' || c.type === 'raid' ? (c.progress ?? 0) >= (c.need ?? 1) : c.type === 'salvage' ? s.scrap >= (c.need ?? 0) : c.to === t;
    if (!ok) return true;
    if (c.type === 'salvage') s.scrap -= c.need!;
    const late = c.type === 'express' && (c.timeLeft ?? 0) <= 0, pay = late ? Math.round(c.pay / 2) : c.pay;
    s.money += pay; s.stats.earned += pay; s.stats.trips++;
    ups += addXp(s, late ? c.xp / 2 : c.xp);
    changeRep(s, c.faction ?? 'company', late ? 0 : c.type === 'duty' ? 1 : c.giver ? 5 : 3);
    done.push({ contract: c, pay, late });
    return false;
  });
  return { done, ups };
}
/** Поражение: груз остаётся на месте боя, ремонт оплачивается, машина и детали сохраняются. */
export function defeat(s: GameState, x: number, z: number): { town: TownId; cost: number; debt: number; lostGoods: number } {
  const dp = Math.hypot(TOWNS.port.x - x, TOWNS.port.z - z), dw = Math.hypot(TOWNS.wells.x - x, TOWNS.wells.z - z), town: TownId = dp < dw ? 'port' : 'wells';
  const lost = s.contracts.filter((c) => c.slots > 0 && !c.lost), goods = { ...s.cargo };
  const lostGoods = Object.values(goods).reduce((a, b) => a + (b ?? 0), 0) + lost.length;
  if (lostGoods) {
    // Старая потерянная поклажа пропадает: на карте лежит только последняя.
    if (s.pile) s.contracts = s.contracts.filter((c) => !s.pile!.contracts.includes(c.id));
    s.pile = { x, z, goods, contracts: lost.map((c) => c.id), hours: CFG.salvageHours };
    lost.forEach((c) => { c.lost = true; });
  }
  s.cargo = {};
  const v = active(s), spec = specOf(s), cost = CFG.defeatRepairFee + CFG.towToTownFee, paid = Math.min(s.money, cost);
  s.money -= paid; s.debt += cost - paid;
  v.hp = Math.round(spec.hp * 0.75); v.parts = { engine: 1, wheelL: 1, wheelR: 1, gun: 1 }; v.fuel = Math.max(v.fuel, 8);
  s.leak = false; s.stats.defeats++;
  return { town, cost, debt: cost - paid, lostGoods };
}
