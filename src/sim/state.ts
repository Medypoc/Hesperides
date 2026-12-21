/** Всё, что попадает в сохранение. Обычный JSON без ссылок на движок. */
import { AMMO, CFG, SKILLS, UPGRADES, VEHICLES, keys, type AmmoId, type GoodId, type GunId, type PoiId, type SkillId, type Spec, type TownId, type UpgradeId, type VehicleKind, type CharId, type FactionId, type QuestId, QUESTS } from './data';
import { clamp } from './math';

export const SAVE_VERSION = 1;
export interface Parts { engine: number; wheelL: number; wheelR: number; gun: number }
export interface VehicleState {
  kind: VehicleKind; hp: number; parts: Parts; fuel: number; guns: GunId[];
  ammo: Record<AmmoId, number>; upgrades: Record<UpgradeId, number>; kit: 'none' | 'tank' | 'rack';
}
export type ContractType = 'delivery' | 'express' | 'hunt' | 'salvage' | 'duty' | 'scout' | 'smuggle' | 'raid';
export interface QuestState { stage: number; n: number; ask?: boolean; done?: boolean; timer?: number }
export interface Contract {
  id: number; type: ContractType; from: TownId; to: TownId; title: string; text: string;
  slots: number; pay: number; xp: number; timeLeft?: number; need?: number; progress?: number; lost?: boolean; giver?: CharId; faction?: FactionId;
}
export interface CargoPile { x: number; z: number; goods: Partial<Record<GoodId, number>>; contracts: number[]; hours: number }
export interface GameState {
  version: number; seed: number; money: number; debt: number; overdue: boolean; missed: number;
  day: number; time: number; xp: number; level: number; points: number; skills: Record<SkillId, number>;
  rep: Record<FactionId, number>;
  garage: VehicleState[]; active: number; cargo: Partial<Record<GoodId, number>>; scrap: number; parts: number; apples: number;
  contracts: Contract[]; offers: Record<TownId, Contract[]>; offersDay: number; nextId: number;
  market: Record<TownId, Partial<Record<GoodId, number>>>;
  pois: PoiId[]; revealed: PoiId[]; quests: Partial<Record<QuestId, QuestState>>; track: string | null; jobs: Partial<Record<CharId, Contract>>; drinks: Partial<Record<CharId, number>>; dueDays: number; pile: CargoPile | null; leak: boolean; lastTown: TownId;
  pos: { x: number; z: number; yaw: number }; hint: number;
  stats: { trips: number; kills: number; defeats: number; earned: number; seconds: number; secondsToMule: number };
}

export function newVehicle(kind: VehicleKind, guns: GunId[] = ['mg']): VehicleState {
  const s = VEHICLES[kind];
  return {
    kind, hp: s.hp, parts: { engine: 1, wheelL: 1, wheelR: 1, gun: 1 }, fuel: s.tank, guns: guns.slice(0, s.guns),
    ammo: { mg: 0, cannon: 0, mine: 0 }, upgrades: { engine: 0, front: 0, side: 0, rear: 0 }, kit: 'none',
  };
}
export function newGame(seed: number): GameState {
  const car = newVehicle('light');
  car.ammo.mg = 120; car.ammo.mine = 1; car.fuel = 14; car.hp = 88;
  return {
    version: SAVE_VERSION, seed, money: CFG.startMoney, debt: CFG.startDebt, overdue: false, missed: 0,
    day: 1, time: 0.3, xp: 0, level: 1, points: 0, skills: { drive: 0, shoot: 0, mech: 0, trade: 0 },
    rep: { company: 5, british: 0, prospectors: 0, bandits: -20 }, garage: [car], active: 0, cargo: {}, scrap: 1, parts: 0, apples: 0,
    contracts: [], offers: { port: [], wells: [] }, offersDay: 0, nextId: 1, market: { port: {}, wells: {} },
    pois: [], revealed: [], quests: {}, track: null, jobs: {}, drinks: {}, dueDays: 0, pile: null, leak: false, lastTown: 'port', pos: { x: -387, z: 384, yaw: -2.4 }, hint: 0,
    stats: { trips: 0, kills: 0, defeats: 0, earned: 0, seconds: 0, secondsToMule: 0 },
  };
}
/** Проверка сохранения: чужая или битая версия не должна ронять игру. */
export function loadGame(raw: unknown): GameState | null {
  const s = raw as GameState | null;
  if (!s || typeof s !== 'object' || s.version !== SAVE_VERSION || !Array.isArray(s.garage) || !s.garage[s.active]) return null;
  if (!s.garage.every((v) => v && v.kind in VEHICLES && Number.isFinite(v.hp))) return null;
  const base = newGame(s.seed);
  return { ...base, ...s, skills: { ...base.skills, ...s.skills }, rep: { ...base.rep, ...s.rep }, stats: { ...base.stats, ...s.stats } };
}

export const active = (s: GameState) => s.garage[s.active]!;

/** Итоговые характеристики машины с учётом улучшений и навыков. */
export function buildSpec(v: VehicleState, skills?: Record<SkillId, number>): Spec {
  const b = VEHICLES[v.kind], u = v.upgrades;
  const plates = u.front + u.side * 1.4 + u.rear;
  return {
    ...b,
    accel: b.accel * (1 + 0.16 * u.engine) * (skills && skills.mech >= 3 ? 1.18 : 1),
    vmax: b.vmax * (1 + 0.07 * u.engine) * (skills && skills.drive >= 1 ? 1.08 : 1),
    hp: Math.round(b.hp * (skills && skills.mech >= 3 ? 1.15 : 1)),
    armor: [b.armor[0]! + 2 * u.front, b.armor[1]! + 2 * u.side, b.armor[2]! + 2 * u.rear],
    mass: b.mass * (1 + 0.05 * plates),
    burn: b.burn * (1 + 0.04 * plates) * (skills && skills.drive >= 1 ? 0.75 : 1),
    tank: Math.round(b.tank * (v.kit === 'tank' ? 1.5 : 1)),
    cargo: b.cargo + (v.kit === 'rack' ? Math.round(b.cargo / 3) : 0) + (skills && skills.trade >= 1 ? 2 : 0),
    turretSpeed: b.turretSpeed * (skills && skills.shoot >= 1 ? 1.3 : 1),
  };
}
export const specOf = (s: GameState) => buildSpec(active(s), s.skills);

export const contractSlots = (s: GameState) => s.contracts.reduce((n, c) => n + (c.lost ? 0 : c.slots), 0);
/** Груз заданий едет вместе с героем и занимает место в кузове. */
export const questSlots = (s: GameState) => keys(s.quests).reduce((n, id) => { const q = s.quests[id]!; return n + (q.done ? 0 : QUESTS[id].stages[q.stage]?.cargo ?? 0); }, 0);
export const goodsCount = (c: Partial<Record<GoodId, number>>) => Object.values(c).reduce((a, b) => a + (b ?? 0), 0);
export const cargoUsed = (s: GameState) => goodsCount(s.cargo) + contractSlots(s) + questSlots(s);
export const cargoFree = (s: GameState) => specOf(s).cargo - cargoUsed(s);

export const xpFor = (level: number) => Math.round(100 * Math.pow(level, 1.5));
export function addXp(s: GameState, n: number): number {
  s.xp += Math.round(n);
  let ups = 0;
  while (s.level < CFG.maxLevel && s.xp >= xpFor(s.level)) { s.xp -= xpFor(s.level); s.level++; s.points++; ups++; }
  return ups;
}
export function learn(s: GameState, id: SkillId): boolean {
  if (s.points < 1 || s.skills[id] >= SKILLS[id].levels.length) return false;
  s.points--; s.skills[id]++;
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
export const ammoMax = (id: AmmoId) => AMMO[id].max;
export const upgradeIds = keys(UPGRADES);
