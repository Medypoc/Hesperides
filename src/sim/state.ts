/** Всё, что попадает в сохранение. Обычный JSON без ссылок на движок. */
import { newRules, readRules, rule, type Rules } from './rules';
import { FIRST, BEDS, CABS, CFG, MAKES, OWN, CHARS, POIS, TOWNS, isPlace, ENGINES, EPILOGUE, GUNNERS, PERKS, QUESTS, RAMS, SKILLS, STOCK, TRAITS, TROPHIES, UPGRADES, VEHICLES, WHEELS, keys, stretch, type BedId, type CabId, type Check, type EmblemId, type GunnerId, type RivalId, type RiderId, type TaleId, type EngineId, type GadgetId, type TraitId, type TrophyId, type TuneId, type PaintId, type RamId, type WheelId, type GoodId, type GunId, type NamedId, type OwnKind, type PoiId, type SkillId, type Spec, type TownId, type UpgradeId, type VehicleKind, type CharId, type FactionId, type QuestId } from './data';
import { renew, trimFx, type Fx, type Trim } from './gear';
import { LANDS, landAt, type LandId } from './lands';
import { useCoast, type Coast } from './coast';
import { CELL } from './terrain';
import { clamp } from './math';
import type { NewsState, Order, Rarity } from './ledger';
import { ITEMS, canStow, gather, mend, qty, stow, type Item, type ItemId, type Size } from './trunk';

/** Поля и задания, которых больше нет: старое сохранение теряет их при загрузке. */
/** Убранные истории в дороге: медведь и почта. */
const HUSHED = ['bear1', 'bear2', 'bear3', 'post1', 'post2', 'post3', 'crate', 'case1', 'case2', 'case3'];
const GONE = ['lease', 'lapsed', 'drinks', 'debt', 'overdue', 'missed', 'dueDays', 'loan'];
export const SAVE_VERSION = 2;
export interface Parts { engine: number; wheelL: number; wheelR: number; gun: number }
export type Kit = 'none' | 'tank' | 'rack';
export interface VehicleState {
  kind: VehicleKind; hp: number; parts: Parts; fuel: number; /** Пустой слот хранит null. */ guns: (GunId | null)[]; cab: CabId; bed: BedId; wheels: WheelId; engine: EngineId; ram: RamId; gadget: GadgetId; paint?: PaintId; emblem?: EmblemId; trophy?: TrophyId; /** Свойства стоящих орудий, по одному на слот. */ trims?: (Trim | null)[]; /** Доработки деталей: «cab:swift». */ tunes?: Record<string, TuneId[]>; /** Приборная доска: приборы и обереги. */ dash?: { id: ItemId; trim: Trim }[]; /** На какой раме собрана чужая машина. */ frame?: OwnKind;
  upgrades: Record<UpgradeId, number>; kit: Kit;
}
export type ContractType = 'delivery' | 'express' | 'hunt' | 'salvage' | 'duty' | 'smuggle' | 'raid';
export interface QuestState { stage: number; n: number; ask?: boolean; done?: boolean; timer?: number; /** Какие точки этапа `shots` уже сняты. */ shot?: number[]; /** С кем уже поговорили на этапе `people`. */ met?: string[] }
export interface Contract {
  id: number; type: ContractType; from: TownId; to: TownId; title: string; text: string;
  /** Ящик, который едет в багажнике. Без него работа груза не требует. */ item?: ItemId; pay: number; xp: number; timeLeft?: number; need?: number; progress?: number; lost?: boolean; giver?: CharId; faction?: FactionId; /** На какой машине берут. */ cls?: 'light' | 'heavy'; /** Куда заехать по дороге. Без отметки груз не примут. */ via?: PoiId; seen?: boolean;
}
export interface CargoPile { x: number; z: number; items: Item[]; hours: number }
/** Что соперник помнит: встречи, победы над ним и его победы, день следующей встречи. */
export interface RivalState { met: number; beat: number; lost: number; day: number }
/** Обломки с добычей, которые ещё лежат на дороге. */
export interface Wreck { x: number; z: number; yaw: number; label: string; name: string; life: number; build: VehicleState; items: Item[]; money: number }
/** Проданное, которое можно вернуть до отъезда. `drop` это насколько продажа сбила цену товара. */
export interface Sold { item: Item; price: number; drop: number }
export interface GameState {
  version: number; seed: number; money: number; /** Какое побережье в этой игре: новое или прежнее, скрытое. */ coast: Coast;
  day: number; time: number; xp: number; level: number; points: number; skills: Record<SkillId, number>; /** Что выбрано на развилках навыков. */ picks: string[]; /** Счёт поступков и полученные черты. */ deeds: Record<string, number>; traits: TraitId[]; /** Черты, которые игрок выключил. */ muted: TraitId[]; /** Уже найденные именные вещи. */ found: NamedId[]; /** Именные орудия, заслуженные до уровня, с которого падают легендарные: их отдаст следующий сильный враг. */ late: NamedId[]; paints: PaintId[];
  rep: Record<FactionId, number>;
  garage: VehicleState[]; active: number; trunk: Item[]; /** Полка в гараже, одна на все города. Товаров на ней нет. */ stash: Item[]; /** Товары, оставленные в каждом городе и на каждом посту. */ depots: Record<string, Item[]>; /** Проданное за эту стоянку. */ sold: Sold[]; wrecks: Wreck[]; /** Купленные кабины и кузова: light:cab:swift. */ owned: string[]; apples: number;
  contracts: Contract[]; offers: Record<TownId, Contract[]>; offersDay: number; nextId: number;
  market: Record<TownId, Partial<Record<GoodId, number>>>;
  /** Места, где вы уже говорили с хозяином. */ pois: PoiId[]; /** Поступки, которые помнят. */ marks: string[]; /** Пускали ли в форт ещё до того, как его закрыли: так у сохранений старше 0.39. */ pass: boolean; ending: string | null; quests: Partial<Record<QuestId, QuestState>>; /** Брошенные задания: с какого этапа их продолжат. */ shelved: Partial<Record<QuestId, QuestState>>; track: string | null; jobs: Partial<Record<CharId, Contract>>; /** Последние города, через которые вы проехали: по ним контора решает, где вас давно не было. */ trail: TownId[]; pile: CargoPile | null; leak: boolean; lastTown: TownId;
  rivals: Partial<Record<RivalId, RivalState>>; /** Стрелок, который едет с вами. */ gunner: GunnerId | null; /** Когда друг приезжал на помощь. */ friendDay: number;
  sky: 'clear' | 'rain' | 'fog'; /** Секунды до перемены погоды. */ skyLeft: number; lights: boolean; /** В какой день рассказана история. */ tales: Partial<Record<TaleId, number>>; rider: RiderId | null; /** День последней новости в баре и выбранные жилы. */ heardDay: Partial<Record<TownId, number>>; dug: Record<number, number>; /** В какой день открыт ящик у дороги. */ boxes: Record<string, number>; /** Размер локаций: 3 с версии 1.14.1, 1 значит, что машину надо поставить на дорогу. */ lands: number; /** Старое сохранение, где на нагорье уже ездили: тоннели остаются открытыми. */ high: boolean; /** Ускорение уже перенесено из навыков в оснастку. */ rush: boolean; /** Что открыто на карте, по биту на клетку, см. fog.ts. */ seen: Partial<Record<LandId, number[]>>; /** Локации, где ездили до появления тумана: большие дороги там уже знакомы. */ drove: LandId[];
  news: NewsState[]; orders: Partial<Record<TownId, Order>>; rare: Partial<Record<TownId, Rarity>>; /** Орудия на прилавках, меняются каждый день. */ arms: Partial<Record<TownId, Item[]>>; /** Приборы на прилавках, тоже на день. */ gears: Partial<Record<TownId, Item[]>>; /** Урок пролога, −1 означает, что он пройден. */ intro: number; /** Когда друзья приезжали на выручку. */ aidDay: number;
  /** Кому отданы взятые базы, на какой из них вы стоите и работа у комендантов на день. */ holds: Record<number, FactionId>; post: number | null; tasks: Record<number, { day: number; c: Contract | null }>;
  pos: { x: number; z: number; yaw: number }; hint: number;
  /** Настройки сложности из паузы. */ rules: Rules;
  stats: { trips: number; kills: number; defeats: number; earned: number; seconds: number; secondsToMule: number };
}

export function newVehicle(kind: VehicleKind, guns: (GunId | null)[] = [FIRST]): VehicleState {
  const s = VEHICLES[kind];
  return { kind, hp: s.hp, parts: { engine: 1, wheelL: 1, wheelR: 1, gun: 1 }, fuel: s.tank, guns: guns.slice(0, s.guns), cab: 'stock', bed: 'stock', ...(STOCK[kind as OwnKind] ?? { wheels: s.wheels ?? 'road', engine: s.engine ?? 'steam' }), ...(s.paint ? { paint: s.paint } : {}), ram: s.ram ?? 'none', gadget: 'none', upgrades: { engine: 0, armor: 0 }, kit: 'none' };
}
export function newGame(seed: number): GameState {
  const car = newVehicle('light');
  car.fuel = 16; car.hp = 176;
  return {
    version: SAVE_VERSION, seed, money: CFG.startMoney, coast: 'old',
    day: 1, time: 0.3, xp: 0, level: 1, points: 0, skills: { drive: 0, shoot: 0, mech: 0, trade: 0 }, picks: [], deeds: {}, traits: [], muted: [], found: [], late: [], paints: ['ochre'],
    rep: { company: 5, british: 0, prospectors: 0, bandits: -20 }, garage: [car], active: 0, trunk: [{ uid: 1, id: 'tools', x: 0, y: 0, rot: 0 }], stash: [], depots: {}, sold: [], wrecks: [], owned: [], apples: 0,
    contracts: [], offers: { port: [], wells: [], crown: [], copper: [], evergreen: [], dora: [] }, offersDay: 0, nextId: 2, market: { port: {}, wells: {}, crown: {}, copper: {}, evergreen: {}, dora: {} }, trail: ['port'],
    pois: [], marks: [], pass: false, ending: null, quests: {}, shelved: {}, track: null, jobs: {}, pile: null, leak: false, holds: {}, post: null, tasks: {}, lastTown: 'port', pos: { x: -816, z: 716, yaw: -2.5 }, hint: 0, rivals: {}, gunner: null, friendDay: 0, aidDay: 0, intro: -1, sky: 'clear', skyLeft: 200, lights: true, tales: {}, rider: null, heardDay: {}, dug: {}, boxes: {}, lands: 3, high: false, rush: true, seen: {}, drove: [], news: [], orders: {}, rare: {}, arms: {}, gears: {},
    rules: newRules(),
    stats: { trips: 0, kills: 0, defeats: 0, earned: 0, seconds: 0, secondsToMule: 0 },
  };
}
/** Новая игра: она всегда начинается на новом побережье, у могилы мистера Хейла. */
export function newStory(seed: number): GameState {
  useCoast('new'); return { ...newGame(seed), coast: 'new', intro: 0, time: 0.645, pos: { x: POIS.cemetery.x + 14, z: POIS.cemetery.z, yaw: 0 }, quests: { hopes: { stage: 0, n: 0 } }, track: 'q:hopes' };
}
/** Для проверок: новое побережье без сюжета и обучения, форт открыт, денег хватает на топливо и мелочи. */
export function newTrial(seed: number): GameState {
  useCoast('new'); const s: GameState = { ...newGame(seed), coast: 'new', pass: true, money: 1000, quests: Object.fromEntries(keys(QUESTS).map((k) => [k, { stage: 0, n: 0, done: true }])) as GameState['quests'], pos: { x: TOWNS.port.x + 30, z: TOWNS.port.z - 26, yaw: 1.9 } }; s.garage[0]!.fuel = VEHICLES.light.tank; s.garage[0]!.hp = VEHICLES.light.hp; return s;
}
/** Проверка сохранения: чужая или битая версия не должна ронять игру. */
export function loadGame(raw: unknown): GameState | null {
  const s = raw as GameState | null;
  if (!s || typeof s !== 'object' || s.version !== SAVE_VERSION || !Array.isArray(s.garage) || !s.garage[s.active] || !Array.isArray(s.trunk)) return null;
  if (!s.garage.every((v) => v && v.kind in VEHICLES && Number.isFinite(v.hp))) return null;
  s.coast = s.coast === 'new' ? 'new' : 'old'; useCoast(s.coast); const base = newGame(s.seed); s.rules = readRules(s.rules);
  // Новые детали появляются в старых сохранениях со значениями по умолчанию.
  s.garage = s.garage.map((v) => ({ ...newVehicle(v.kind), ...v, ...((v.kit as string) === 'mines' ? { kit: 'none' as Kit, gadget: 'mines' as GadgetId } : {}) })); for (const v of s.garage) delete (v as { ammo?: unknown }).ammo; /* До 0.36 патроны кончались. */ s.stash ??= [];
  for (const i of mend(s.trunk, buildSpec(s.garage[s.active]!).grid)) if (tied(i) || (!stow(s.stash, STASH, i) && !stow((s.depots ??= {})[s.lastTown] ??= [], DEPOT, i))) s.trunk.push(i);
  mend(s.stash, STASH);
  for (const v of s.garage) v.trims?.forEach(renew); for (const i of [...s.trunk, ...s.stash, ...(s.pile?.items ?? []), ...Object.values(s.rare ?? {})]) renew(i?.trim);
  // До 1.5.6 каждая вещь лежала отдельно: собираем одинаковые в стопки.
  s.trunk = gather(s.trunk); s.stash = gather(s.stash);
  // До 0.34 товары лежали на общем складе. Теперь они остаются в городе, где игрок был последним, а что не вошло, в следующих.
  s.late ??= []; if (!s.gears) { s.gears = {}; s.arms = {}; } // Редкости переехали на прилавки орудий и приборов: их раскладывают заново.
  s.depots ??= {}; for (const i of s.stash.filter((k) => ITEMS[k.id].kind === 'good')) if ([s.lastTown, ...keys(TOWNS)].some((t) => TOWNS[t] && stow((s.depots[t] ??= []), DEPOT, i))) s.stash.splice(s.stash.indexOf(i), 1);
  // В 0.35 «Двойное дно» стало «Старателем».
  s.picks = (s.picks ?? []).map((p) => (p === 'bottom' ? 'miner' : p));
  // Раньше ветка состояла из трёх ступеней без развилок: берём первый вариант.
  for (const k of keys(SKILLS)) SKILLS[k].steps.forEach((o, i) => { if (o.length > 1 && i < (s.skills[k] ?? 0) && !o.some((p) => s.picks.includes(p.id))) s.picks.push(o[0]!.id); });
  // Нагорье меняло размер: до 1.14 сторона была 5376 м, в 1.14 2688 м, с 1.14.1 3840 м. Точки из старого сохранения сдвигаем вокруг середины карты.
  if (s.lands !== 3) { const L = LANDS.high, k = (L.cells * CELL) / (s.lands === 2 ? 2688 : 5376), fit = <T extends { x: number; z: number }>(p: T): T => (p.x > L.x / 2 ? { ...p, x: L.x + (p.x - L.x) * k, z: L.z + (p.z - L.z) * k } : p), [m, x, z] = s.track?.split(':') ?? []; s.lands = 1; s.pos = fit(s.pos); if (s.pile) s.pile = fit(s.pile); if (m === 'm') { const p = fit({ x: Number(x), z: Number(z) }); s.track = `m:${Math.round(p.x)}:${Math.round(p.z)}`; } }
  // Ускорение раньше давал навык. Кто его изучил, получает ускоритель на все свои машины.
  if (!s.rush && (s.skills?.drive ?? 0) > 2) { s.owned = [...(s.owned ?? []), ...[...OWN, ...MAKES].map((k) => `${k}:gadget:boost`)]; for (const v of s.garage) if (v.gadget === 'none') v.gadget = 'boost'; } s.rush = true;
  // До 0.39 форт был открыт всем, а на «Хоппере» с завода стоял бензиновый двигатель: он остаётся у владельца.
  if (s.pass === undefined) { s.pass = true; if (s.garage.some((v) => v.kind === 'light' && v.engine === 'petrol') && !s.owned?.includes('light:engine:petrol')) s.owned = [...(s.owned ?? []), 'light:engine:petrol']; }
  s.high ??= been(s); s.level = Math.min(s.level, CFG.maxLevel);
  melt(s);
  // Грузовик в кредит убрали в 1.5.3: взятая машина остаётся у вас, остаток платежей списан.
  // Долг и заём убрали в 1.8, а главную историю переписали: прежние главы закрыты, новая начинается с первой.
  for (const k of HUSHED) delete (s.tales as Record<string, unknown> | undefined)?.[k];
  for (const k of GONE) delete (s as unknown as Record<string, unknown>)[k]; s.traits = (s.traits ?? []).filter((t) => t in TRAITS);
  // До 0.25 ночлег с Амосом был вторым этапом «Предложения Пайка», а свидетелей расспрашивали по очереди.
  const O = s.quests?.offer, V = s.quests?.shards, night = ['amos:bread', 'amos:song', 'amos:sleep'].some((m) => s.marks?.includes(m));
  if (s.coast === 'new') s.high = false; if (O && !O.done && O.stage > 0) { O.stage = 0; O.done = true; addXp(s, QUESTS.offer.xp); } if (night && O?.done && !s.quests.vigil) s.quests.vigil = { stage: 0, n: 0, done: true };
  if (V && !V.done && !V.met) { V.met = ['hargreave', 'moritz', 'doe'].slice(0, V.stage); V.stage = 0; }
  // До 0.36.3 «Катерину» обкатывали кругом на время. Последний круг фрау Кляйн убрали совсем.
  const K = s.quests?.katya; if (K && !K.done && K.stage > 1) K.stage = 1;
  s.shelved = Object.fromEntries(Object.entries(s.shelved ?? {}).filter(([k, q]) => k in QUESTS && q && q.stage < QUESTS[k as QuestId].stages.length));
  s.quests = Object.fromEntries(Object.entries(s.quests ?? {}).filter(([k, q]) => k in QUESTS && q && (q.done || k === 'photos' || q.stage < QUESTS[k as QuestId].stages.length))); s.trunk = s.trunk.filter((i) => !i.quest || s.quests[i.quest as QuestId]); if (s.ending && !(s.ending in EPILOGUE.endings)) s.ending = null;
  // Сохранение старше нового сюжета: история начинается сначала, и её прежние отметки убирают, иначе нужных людей не будет в городе.
  if (s.coast === 'old' && !s.quests.grave) { const old = new Set(['doe:gone', 'grist:shut', ...Object.values(QUESTS).filter((q) => q.lvl).flatMap((q) => q.stages.flatMap((k) => k.choices ?? [])).flatMap((c) => [c.mark, c.also])]); s.marks = (s.marks ?? []).filter((m) => !old.has(m)); s.apples = 0; }
  // До 0.20.2 снимки для журнала делали по порядку, каждый своим этапом.
  const P = s.quests.photos; if (P && !P.done && !P.shot) { P.shot = [0, 1, 2].slice(0, P.stage); P.stage = P.stage > 2 ? 1 : 0; }
  if (s.garage.length > 1) { s.marks ??= []; mark(s, OTHER); }
  if (!s.seen) { s.seen = {}; s.drove = visited({ ...base, ...s }) ? ['home', 'high'] : ['home']; }
  return { ...base, ...s, skills: { ...base.skills, ...s.skills }, rep: { ...base.rep, ...s.rep }, stats: { ...base.stats, ...s.stats }, offers: { ...base.offers, ...s.offers }, market: { ...base.market, ...s.market } };
}

/** Бывал ли игрок на нагорье до того, как тоннели закрыли: стоит там, ездил туда, везёт туда груз или ведёт там дело. */
function been(s: GameState): boolean {
  const far = (p?: { x: number; z: number }) => !!p && landAt(p.x, p.z) === 'high', town = (t?: TownId) => far(t && TOWNS[t]), giver = (id: string) => { const w = QUESTS[id as QuestId]?.giver; return !!w && (isPlace(w) ? far(POIS[w]) : town(CHARS[w].town)); };
  return far(s.pos) || far(s.pile ?? undefined) || town(s.lastTown) || (s.trail ?? []).some(town) || (s.contracts ?? []).some((c) => town(c.from) || town(c.to) || (!!c.via && far(POIS[c.via]))) || (s.pois ?? []).some((p) => far(POIS[p])) || Object.keys(s.quests ?? {}).some(giver);
}
/** Побывал ли игрок на нагорье. После этого в городах продают машины фракций. */
export const visited = (s: GameState) => s.high || s.marks.includes('high:in') || landAt(s.pos.x, s.pos.z) === 'high' || landAt(TOWNS[s.lastTown].x, TOWNS[s.lastTown].z) === 'high';
/** Открыты ли тоннели на нагорье. Их открывает разговор с Амосом в главе «Признание Амоса». */
export const opened = (s: GameState) => { if (s.coast === 'new') return false; /* Нагорье в новой игре закрыто. */ const q = s.quests.passage; return s.high || !!q && (!!q.done || q.stage > 1); };
/** Пускают ли в Форт-Викторию. Пропуск даёт капитан Харгрейв, когда начинается глава «Три свидетеля». */
export const admitted = (s: GameState) => s.pass || !!s.quests.shards || opened(s);
const atFort = (p: { x: number; z: number }) => Math.hypot(p.x - TOWNS.crown.x, p.z - TOWNS.crown.z) < 60;
/** Можно ли сейчас доехать до точки: пока тоннели закрыты, нагорье недоступно, а без пропуска закрыт и форт. */
export const within = (s: GameState, p: { x: number; z: number }) => (landAt(p.x, p.z) === 'home' ? admitted(s) || !atFort(p) : opened(s));
/** Ближайший город, в который вас пустят. */
export const nearTown = (s: GameState, p: { x: number; z: number }): TownId => { const l = keys(TOWNS).filter((t) => within(s, TOWNS[t])), d = (t: TownId) => Math.hypot(TOWNS[t].x - p.x, TOWNS[t].z - p.z); return l.reduce((a, b) => (d(b) < d(a) ? b : a)); };

/** До 1.5.2 в игре был металлолом: два куска становятся запчастью, а что не поместилось, деньгами по цене лавки. */
function melt(s: GameState & { scrap?: number }) {
  for (const c of [...(s.contracts ?? []), ...Object.values(s.offers ?? {}).flat(), ...Object.values(s.jobs ?? {})]) if (c?.type === 'salvage' && /металл/i.test(c.title + c.text)) { c.need = Math.min(3, c.need ?? 3); c.title = c.title.replace('Металл', 'Запчасти'); c.text = `Привезти ${c.need} запчасти в любой город.`; }
  const grid = buildSpec(active(s), perks(s)).grid, put = (list: Item[], size: Size) => stow(list, size, { uid: s.nextId++, id: 'part', x: 0, y: 0, rot: 0 });
  for (let n = Math.ceil((s.scrap ?? 0) / 2), i = 0; i < n; i++) if (!(i < 3 && put(s.trunk, grid)) && !put(s.stash, STASH)) s.money += ITEMS.part.price! / 2;
  delete s.scrap;
}

/** Есть ли у машины фары: у простой заводской кабины «Хоппера» их нет, решение по отзыву. */
export const lamps = (v: { kind: string; cab: string }) => !(v.kind === 'light' && v.cab === 'stock');
export const active = (s: GameState) => s.garage[s.active]!;

export const STASH: Size = [10, 6];
/** Место под товары, своё в каждом городе. */
export const DEPOT: Size = [10, 4];
/** Товары, которые лежат там, где игрок сейчас или был последним. */
export const depot = (s: GameState): Item[] => (s.depots[s.post !== null ? `post:${s.post}` : s.lastTown] ??= []);
/** Кладёт на склад: товар остаётся в этом городе, остальное доступно в любом. */
export const store = (s: GameState, it: Item): boolean => (ITEMS[it.id].kind === 'good' ? stow(depot(s), DEPOT, it) : stow(s.stash, STASH, it));

/** Изучен ли навык. На развилке действует только выбранный. */
export function has(s: { skills: Record<SkillId, number>; picks: string[] }, id: string): boolean { const p = PERKS[id]!; return s.skills[p.skill] > p.step && (!p.fork || s.picks.includes(id)); }
export type Perks = (id: string) => boolean;
export const perks = (s: GameState): Perks => (id) => has(s, id);
/** Сумма плюсов и минусов черт характера и помощи стрелка. */
export const trait = (s: GameState, key: string) => s.traits.reduce((n, t) => n + (s.muted.includes(t) ? 0 : TRAITS[t].fx[key] ?? 0), s.gunner ? GUNNERS[s.gunner].fx[key] ?? 0 : 0);
export const gearFx = (v: VehicleState): Fx => { const out: Fx = {}, add = (f: Fx) => { for (const [k, n] of Object.entries(f)) out[k] = (out[k] ?? 0) + n; }; for (const d of v.dash ?? []) add(trimFx(d.trim)); for (const k of ['cab', 'bed', 'wheels', 'engine'] as const) add(trimFx({ tunes: v.tunes?.[`${k}:${v[k]}`] })); return out; };
/** Итоговые характеристики: рама, кабина, кузов, улучшения, доработки, приборы и навыки. */
/** Во сколько раз больше топлива уходит на километр, когда машина едет в r раз быстрее. */
export const tempo = (r: number) => 0.6 + 0.4 * r * r;
export function buildSpec(v: VehicleState, P: Perks = () => false): Spec {
  const b = VEHICLES[v.kind], u = v.upgrades, cab = CABS[v.kind as OwnKind]?.[v.cab], bed = BEDS[v.kind as OwnKind]?.[v.bed], W = WHEELS[v.wheels], E = ENGINES[v.engine], M = RAMS[v.ram], S = stretch(b, bed), grid = bed?.grid ?? b.grid, f = gearFx(v), x = (k: string) => 1 + (f[k] ?? 0);
  const plates = b.armor + (cab?.armor ?? 0) + (bed?.armor ?? 0) + u.armor + (P('plated') ? 2 : 0) + (f.armor ?? 0);
  // Расход растёт вместе с полной массой и скоростью машины, решение по отзыву. Навык «Знаток дорог» прибавляет скорость даром.
  const mass = (b.mass + (cab?.mass ?? 0) + (bed?.mass ?? 0)) * (1 + 0.08 * u.armor + W.mass + M.mass), vmax = (b.vmax + (cab?.vmax ?? 0)) * (1 + W.vmax + E.vmax + M.vmax) * (1 + 0.05 * Math.min(3, u.engine) + 0.03 * Math.max(0, u.engine - 3)) * x('vmax');
  return {
    ...b, ...S,
    accel: (b.accel + (cab?.accel ?? 0)) * E.pull * (1 + 0.13 * u.engine) * (P('boiler') ? 1.18 : 1) * (P('nimble') ? 1.15 : 1) * x('accel'),
    vmax: vmax * (P('roads') ? 1.08 : 1),
    hp: Math.round((b.hp + (cab?.hp ?? 0) + (bed?.hp ?? 0)) * (1 + 0.08 * u.armor) * (P('boiler') ? 1.15 : 1) * x('hp')),
    // Сколько листов ни навесь, рама держит только свой предел брони.
    armor: Math.min(b.cap ?? plates, plates), plates,
    mass,
    steer: S.steer * W.steer * (P('nimble') ? 1.1 : 1) * x('steer'),
    burn: b.burn * E.burn * (mass / b.mass) * tempo(vmax / b.vmax) * (P('roads') ? 0.75 : 1) * x('burn'),
    tank: Math.round(b.tank * (v.kit === 'tank' ? 1.5 : 1) * x('tank')),
    guns: b.guns + (bed?.guns ?? 0),
    grid: [grid[0], grid[1] + (v.kit === 'rack' ? 1 : 0)],
    turretSpeed: b.turretSpeed * (P('turret') ? 1.3 : 1) * x('turretSpeed'),
  };
}
/** Какую долю прочности возвращают одни инструменты: лёгкой машине треть, средней четверть, тяжёлой пятую часть. */
export const fixShare = (k: VehicleKind) => CFG.fix.hp.find(([most]) => VEHICLES[k].hp < most!)![1]!;
export const specOf = (s: GameState) => buildSpec(active(s), perks(s));

// ---------- поступки и черты ----------
/** Засчитывает поступок. Возвращает черту, если счёт дошёл до неё. */
export function deed(s: GameState, id: string, n = 1): TraitId | null {
  s.deeds[id] = (s.deeds[id] ?? 0) + n;
  for (const t of keys(TRAITS)) if (TRAITS[t].deed === id && s.deeds[id]! >= TRAITS[t].need && !s.traits.includes(t)) { s.traits.push(t); return t; }
  return null;
}
/** Ночь ли сейчас. */
export const nightAt = (time: number) => time < 0.22 || time > 0.83;
/** Сколько очков засчитает проверка. С навыком «Серебряный язык» торговля заменяет любую ветку. */
export const skilled = (s: GameState, c: Check) => Math.max(s.skills[c.skill], has(s, 'tongue') ? s.skills.trade : 0);
/** Какие трофеи уже заслужены. */
export const trophies = (s: GameState): TrophyId[] => keys(TROPHIES).filter((t) => { const T = TROPHIES[t]; return T.stat === 'kills' ? s.stats.kills >= T.need : (s.deeds[T.stat] ?? 0) >= T.need; });

// ---------- багажник ----------
/** Свободные предметы: ящики по контрактам и заданиям не в счёт. */
export const count = (s: GameState, id: ItemId) => s.trunk.reduce((n, i) => n + (i.id === id && !tied(i) ? qty(i) : 0), 0);
export const tied = (i: Item) => i.contract !== undefined || i.quest !== undefined;
export const room = (s: GameState, id: ItemId, whole = false) => canStow(s.trunk, specOf(s).grid, id, whole);
export function give(s: GameState, id: ItemId, extra: Pick<Item, 'contract' | 'quest' | 'trim'> = {}): boolean {
  return stow(s.trunk, specOf(s).grid, { uid: s.nextId++, id, x: 0, y: 0, rot: 0, ...extra });
}
/** Кладёт в багажник, а если там тесно, отправляет на полку в гараж. */
export const keep = (s: GameState, id: ItemId, trim?: Trim) => (give(s, id, trim ? { trim } : {}) ? 'trunk' : store(s, { uid: s.nextId++, id, x: 0, y: 0, rot: 0, ...(trim ? { trim } : {}) }) ? 'stash' : null);
export function take(s: GameState, id: ItemId, n = 1): boolean {
  if (stock(s, id) < n) return false;
  for (const list of [s.trunk, s.stash, depot(s)]) for (let i = list.length - 1; i >= 0 && n > 0; i--) { const it = list[i]!; if (it.id !== id || tied(it)) continue; const k = Math.min(n, qty(it)); n -= k; if (k === qty(it)) list.splice(i, 1); else it.n = qty(it) - k; }
  return true;
}
/** Сколько всего: в багажнике и на полке. */
export const stock = (s: GameState, id: ItemId) => count(s, id) + [...s.stash, ...depot(s)].reduce((n, i) => n + (i.id === id ? qty(i) : 0), 0);

// ---------- память о поступках ----------
/** Условие вида «a&!b»: a было, b не было. Имя с «q:» спрашивает о законченном деле. */
export function holds(s: GameState, rule?: string): boolean {
  return !rule || rule.split('|').some((alt) => alt.split('&').every((r) => { const no = r[0] === '!', k = no ? r.slice(1) : r; return (k === 'none' ? false : k.startsWith('$:') ? s.money >= Number(k.slice(2)) : k.startsWith('q:') ? !!s.quests[k.slice(2) as QuestId]?.done : k.startsWith('a:') ? !!s.quests[k.slice(2) as QuestId] : s.marks.includes(k)) !== no; }));
}
/** Отметка: игрок купил вторую машину. Задание про ремонт первой ему больше не дают. */
export const OTHER = 'car:other';
export const mark = (s: GameState, m?: string) => { if (m && !s.marks.includes(m)) s.marks.push(m); };

/** Первые пять уровней быстрые, дальше каждый следующий заметно длиннее. */
export const xpFor = (level: number) => Math.round(CFG.xpBase * Math.pow(level, 1.3) * (1 + Math.max(0, level - 5) * CFG.xpSlow));
export function addXp(s: GameState, n: number): number {
  s.xp += Math.round(n * rule(s, 'xp'));
  let ups = 0;
  while (s.level < CFG.maxLevel && s.xp >= xpFor(s.level)) { s.xp -= xpFor(s.level); s.level++; s.points++; ups++; }
  return ups;
}
/** Изучает следующую ступень. На развилке pick говорит, какой из двух навыков взять. */
export function learn(s: GameState, id: SkillId, pick?: string): boolean {
  const step = SKILLS[id].steps[s.skills[id]]; if (s.points < 1 || !step) return false;
  const p = step.find((x) => x.id === pick) ?? step[0]!;
  s.points--; s.skills[id]++; if (step.length > 1) s.picks.push(p.id);
  return true;
}
export const changeRep = (s: GameState, who: FactionId, n: number) => { s.rep[who] = clamp(Math.round(s.rep[who] + n), -100, 100); };
export function repTier(r: number): { name: string; price: number; contracts: boolean } {
  if (r <= -50) return { name: 'Враг', price: 1.35, contracts: false };
  if (r <= -10) return { name: 'Подозрение', price: 1.2, contracts: false };
  if (r < 25) return { name: 'Нейтралитет', price: 1, contracts: true };
  if (r < 60) return { name: 'Союзник', price: 0.9, contracts: true };
  return { name: 'Свой', price: 0.8, contracts: true };
}
export const upgradeIds = keys(UPGRADES);
