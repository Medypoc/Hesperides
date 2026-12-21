/** Типизированный доступ к JSON. Весь баланс лежит в src/data. */
import vehicles from '../data/vehicles.json';
import weapons from '../data/weapons.json';
import ammo from '../data/ammo.json';
import goods from '../data/goods.json';
import upgrades from '../data/upgrades.json';
import skills from '../data/skills.json';
import towns from '../data/towns.json';
import pois from '../data/pois.json';
import factions from '../data/factions.json';
import characters from '../data/characters.json';
import quests from '../data/quests.json';
import chatter from '../data/chatter.json';
import config from '../data/config.json';

export type VehicleKind = keyof typeof vehicles;
export type WeaponId = keyof typeof weapons;
export type GunId = 'mg' | 'cannon';
export type AmmoId = keyof typeof ammo;
export type GoodId = keyof typeof goods;
export type UpgradeId = keyof typeof upgrades;
export type SkillId = keyof typeof skills;
export type TownId = keyof typeof towns;
export type PoiId = keyof typeof pois;

export interface Spec {
  name: string; class: string; price: number; about: string;
  size: number[]; wheelRadius: number; track: number; wheelbase: number;
  mass: number; accel: number; vmax: number; steer: number;
  hp: number; armor: number[]; guns: number; cargo: number; tank: number; burn: number; cargoMass: number; turretSpeed: number;
}
export interface Weapon {
  name: string; about: string; price: number; power: number; interval: number; speed: number; range: number;
  spread: number; heat: number; partMul: number; ammo: string; blast: number;
}
export interface Good { name: string; base: number; port: number; wells: number; color: string; illegal?: boolean }
export interface Poi { name: string; x: number; z: number; scrap: number; parts: number; text: string; apple?: boolean; known?: boolean; trap?: boolean; heal?: boolean; money?: number }

export const VEHICLES = vehicles as Record<VehicleKind, Spec>;
export const WEAPONS = weapons as Record<WeaponId, Weapon>;
export const AMMO = ammo;
export const GOODS = goods as Record<GoodId, Good>;
export const UPGRADES = upgrades;
export const SKILLS = skills;
export const TOWNS = towns;
export const POIS = pois as Record<PoiId, Poi>;
export const CFG = config;
export type FactionId = keyof typeof factions;
export type CharId = keyof typeof characters;
export type QuestId = keyof typeof quests;
export type JobType = 'delivery' | 'hunt' | 'salvage' | 'scout' | 'smuggle' | 'raid';
export interface Character { name: string; town: TownId; faction: FactionId; role: string; look: string[]; hello: string; again: string; job: JobType; rumor: string; reveals: PoiId }
export interface Reward { money?: number; debt?: number; parts?: number; apples?: number; engine?: number; rep?: Partial<Record<FactionId, number>> }
export interface Choice extends Reward { label: string; hint: string; text: string }
export interface Stage {
  type: 'talk' | 'goto' | 'kill' | 'bring' | 'race'; goal: string; who?: CharId; cargo?: number; illegal?: boolean; x?: number; z?: number; title?: string; text?: string;
  enemies?: VehicleKind[]; names?: string[]; what?: 'parts' | 'scrap'; n?: number; time?: number; points?: number[][];
}
export interface Quest { title: string; kind: 'story' | 'side'; giver: CharId; after: QuestId | null; /** Сколько дел нужно закончить, чтобы это появилось. */ need?: number; intro: string; stages: Stage[]; outro: string; choices?: Choice[]; reward?: Reward; xp: number; ending?: boolean }
export const FACTIONS = factions as Record<FactionId, { name: string; short: string; color: string; perk: string }>;
export const CHARS = characters as unknown as Record<CharId, Character>;
export const QUESTS = quests as unknown as Record<QuestId, Quest>;
export const CHATTER = chatter;
export const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];
export const otherTown = (t: TownId): TownId => (t === 'port' ? 'wells' : 'port');
