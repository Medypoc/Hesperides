/** Типизированный доступ к JSON. Весь баланс лежит в src/data. */
import vehicles from '../data/vehicles.json';
import weapons from '../data/weapons.json';
import goods from '../data/goods.json';
import upgrades from '../data/upgrades.json';
import skills from '../data/skills.json';
import echoesRaw from '../data/echoes.json';
import prologue from '../data/prologue.json';
import cast from '../data/cast.json';
import towns from '../data/towns.json';
import pois from '../data/pois.json';
import factions from '../data/factions.json';
import characters from '../data/characters.json';
import quests from '../data/quests.json';
import act1 from '../data/act1.json';
import cabs from '../data/cabs.json';
import beds from '../data/beds.json';
import wheels from '../data/wheels.json';
import engines from '../data/engines.json';
import rams from '../data/rams.json';
import gadgets from '../data/gadgets.json';
import traits from '../data/traits.json';
import affixes from '../data/affixes.json';
import tunes from '../data/tunes.json';
import named from '../data/named.json';
import style from '../data/style.json';
import paints from '../data/paints.json';
import bosses from '../data/bosses.json';
import forts from '../data/forts.json';
import posts from '../data/posts.json';
import rivals from '../data/rivals.json';
import gunners from '../data/gunners.json';
import tales from '../data/tales.json';
import news from '../data/news.json';
import wilds from '../data/wilds.json';
import chatter from '../data/chatter.json';
import epilogue from '../data/epilogue.json';
import config from '../data/config.json';
import houses from '../data/houses.json';
import portraits from '../data/portraits.json';

import type { ItemId, Size } from './trunk';
export type { ItemId };

export type VehicleKind = keyof typeof vehicles;
export type WeaponId = keyof typeof weapons;
export type GunId = Exclude<WeaponId, 'mine'>;
/** Семь семейств орудий, внутри каждого по две-три модели. */
export type Fam = 'mg' | 'hmg' | 'shotgun' | 'cannon' | 'rocket' | 'harpoon' | 'flamer' | 'mine';
export type CabId = keyof typeof cabs.light;
export type BedId = keyof typeof beds.light;
export type WheelId = keyof typeof wheels;
export type EngineId = keyof typeof engines;
export type PaintId = keyof typeof paints;
export type RamId = keyof typeof rams;
export type GadgetId = keyof typeof gadgets;
export type TraitId = keyof typeof traits;
export type AffixId = keyof typeof affixes;
export type TuneId = keyof typeof tunes;
export type NamedId = keyof typeof named;
export type EmblemId = keyof typeof style.emblems;
export type TrophyId = keyof typeof style.trophies;
export type BossId = keyof typeof bosses;
export type RivalId = keyof typeof rivals;
export type GunnerId = keyof typeof gunners;
export type TaleId = keyof typeof tales.tales;
export type RiderId = keyof typeof tales.riders;
export type GoodId = keyof typeof goods;
export type UpgradeId = keyof typeof upgrades;
export type SkillId = keyof typeof skills;
/** Посёлок «Дора» есть только на новой карте побережья: в `TOWNS` его добавляет и убирает `useCoast()`, поэтому прежняя игра о нём не знает. */
export type TownId = keyof typeof towns | 'dora';
export interface Town { name: string; fuel: number; open: number; x: number; z: number; about: string }
export type PoiId = keyof typeof pois;

export interface Spec {
  name: string; class: string; price: number; about: string; /** Изъян, который пропадает после ремонта по заданию. */ flaw?: string;
  /** Машина фракции: рама обычной машины, хозяин, краска и детали с завода. */ base?: OwnKind; maker?: FactionId; paint?: PaintId; wheels?: WheelId; engine?: EngineId; ram?: RamId;
  size: number[]; wheelRadius: number; track: number; wheelbase: number;
  mass: number; accel: number; vmax: number; steer: number;
  hp: number; /** Одна броня на всю машину. */ armor: number; /** Предел брони этой машины и сколько набралось бы без него. */ cap?: number; plates?: number; guns: number; /** Клетки багажника: ширина и высота. */ grid: Size; tank: number; burn: number; cargoMass: number; turretSpeed: number; /** Насколько выше обычного стоят орудия: у машин с высокой крышей. */ lift?: number; /** Насколько машину удлинил кузов. */ long?: number;
}
export interface Weapon { /** Дорогое орудие нагорья: его только покупают. */ dear?: boolean; /** В какой по счёту локации орудие продают: 1 побережье, 2 нагорье, 3 следующая. */ step?: number;
  name: string; /** Семейство: повадки и звук у моделей общие. */ fam: Fam; type: string; fem: boolean; /** С какого уровня попадается. */ lvl: number; about: string; price: number; power: number; interval: number; speed: number; range: number;
  spread: number; /** Выстрелов в магазине и сколько секунд его меняют. 0: орудие заряжают после каждого выстрела, и время зарядки это `interval`. */ mag: number; load: number; partMul: number; blast: number; /** Сила того же орудия в чужих руках, если она другая. */ foe?: number; /** Сила троса и огня. */ tear?: number; fire?: number;
  /** Снарядов за выстрел, отдача, и насколько башня должна довернуться до выстрела (0: не ждёт). */
  pellets: number; kick: number; wait: number;
}
export interface Cab { name: string; about: string; price: number; hp: number; armor: number; vmax: number; accel: number; mass: number }
export interface Bed { name: string; about: string; price: number; grid: Size; guns: number; hp: number; armor: number; mass: number; /** Насколько метров этот кузов длиннее рамы: вместе с ним растёт и колёсная база. */ long?: number }
export interface Good { name: string; base: number; port: number; wells: number; crown: number; copper: number; evergreen: number; dora: number; /** Цена покупки, одна на все города и дни. */ shelf?: number; color: string; illegal?: boolean }
/** Место с собственной историей: хозяин, его слова и дело. */
export interface Poi { /** За кого хозяин места, если он с кем-то. */ faction?: FactionId; name: string; x: number; z: number; who: string; role: string; look: string[]; hello: string; again: string; /** Картограф: сколько стоит его карта этой локации. Место спрятано, на карте его нет, пока вы его не нашли. */ map?: number; hid?: boolean; /** Вопросы хозяину и его ответы. */ asks?: [string, string, string?][]; /** Реплики, которые зависят от поступков. */ says?: Line[]; /** Пока условие не выполнено, места нет ни на карте, ни на земле. */ if?: string; /** Хозяев здесь несколько, и пока условие верно, слова без имени говорит один из них. Потом говорят все вместе, а подпись под именем меняется на `then`. */ solo?: { if: string; who: string; then: string }; /** После этой отметки люди отсюда уходят. Место без людей с самого начала: условие с «!». */ empty?: string }
export interface Line { if?: string; text: string; /** Лицо говорящего на портрете. */ mood?: Feel }

export const VEHICLES = Object.fromEntries(Object.entries(vehicles).map(([k, v]) => [k, { grid: [4, 3], ...v }])) as unknown as Record<VehicleKind, Spec>;
export type OwnKind = 'light' | 'medium' | 'buggy';
export const OWN: OwnKind[] = ['light', 'buggy', 'medium'];
/** Машины фракций: кузов цельный, рама и цены деталей от обычной машины (`base`). */
export type MakeId = 'viper' | 'uhlan' | 'adit' | 'inspector' | 'juggernaut' | 'mammoth' | 'dreadnought' | 'magistrate';
export const MAKES = (Object.keys(VEHICLES) as VehicleKind[]).filter((k) => VEHICLES[k].maker) as MakeId[];
/** На какой раме стоит машина. */
export const baseOf = (k: VehicleKind) => (VEHICLES[k].base ?? k) as OwnKind;
/** Тяжёлая ли машина: от этого зависят груз и цена улучшений. */
export const heavy = (k: VehicleKind) => baseOf(k) === 'medium';
/** Колёса. Тройки чисел: дорога, бездорожье, грязь с песком и водой. */
export interface Wheels { name: string; about: string; price: Record<OwnKind, number>; grip: number[]; top: number[]; drag: number; vmax: number; /** Во сколько раз труднее пробить. */ tough: number; steer: number; mass: number }
/** Двигатель: spool это секунды до полной тяги, load показывает, как сильно мешает груз. */
export interface Engine { name: string; about: string; price: Record<OwnKind, number>; pull: number; vmax: number; burn: number; spool: number; load: number; fire: boolean; pitch: number }
export const WHEELS = wheels as Record<WheelId, Wheels>;
export const ENGINES = engines as Record<EngineId, Engine>;
export const PAINTS = paints as Record<PaintId, { name: string; main: string; dark: string; price: number; gang?: boolean }>;
/** Таран: во сколько раз больнее чужому и своему борту. */
export interface Ram { name: string; about: string; price: Record<OwnKind, number>; deal: number; take: number; part: number; push: number; mass: number; vmax: number }
/** Оснастка на клавише Shift, на машине стоит только один прибор. */
export interface Gadget { name: string; about: string; price: Record<OwnKind, number>; /** Что сбрасывает: запаса нет, только перезарядка `cool`. */ drop?: 'mine' | 'smoke' | 'oil'; cool: number }
export const RAMS = rams as Record<RamId, Ram>;
export const GADGETS = gadgets as Record<GadgetId, Gadget>;
/** С чем машину продают. */
export const STOCK: Record<OwnKind, { wheels: WheelId; engine: EngineId }> = { light: { wheels: 'road', engine: 'steam' }, medium: { wheels: 'road', engine: 'steam' }, buggy: { wheels: 'field', engine: 'petrol' } };
export const CABS = cabs as Record<OwnKind, Record<CabId, Cab>>;
export const BEDS = beds as unknown as Record<OwnKind, Record<BedId, Bed>>;
/** Размеры рамы с этим кузовом. Длинному кузову нужна длинная база, а руль выворачивается сильнее, чтобы машина разворачивалась на том же месте. */
export const stretch = (f: Spec, bed?: Bed): Pick<Spec, 'size' | 'wheelbase' | 'steer' | 'long'> => { const L = bed?.long ?? 0; return { size: L ? [f.size[0]!, f.size[1]!, f.size[2]! + L] : f.size, wheelbase: f.wheelbase + L / 2, steer: f.steer * (1 + L * 0.3), long: L }; };
export const WEAPONS = weapons as unknown as Record<WeaponId, Weapon>;
/** Орудие, с которым начинают: стоит на новой машине и всегда лежит на прилавке. */
export const FIRST: GunId = 'lewis';
export const GUNS = Object.keys(weapons).filter((k) => k !== 'mine') as GunId[];
export const famOf = (g: WeaponId): Fam => WEAPONS[g].fam;
/** Орудия по броне. Остальные хороши по лёгким машинам: решение по отзыву, «Орудие под цель». */
const PIERCE: Fam[] = ['cannon', 'rocket', 'harpoon'];
export const heavyGun = (g: WeaponId): boolean => PIERCE.includes(famOf(g));
/** Бронированная ли машина. Громадинам и постройкам без орудия всё равно, чем в них стреляют. */
export const hardOf = (k: VehicleKind): boolean => VEHICLES[k].armor >= CFG.ttk.hard;
/** То ли это орудие, которым стоит бить такую машину. */
export const suits = (g: WeaponId, k: VehicleKind): boolean => heavyGun(g) === hardOf(k);
/** Во сколько раз орудие игрока бьёт по такой машине сильнее или слабее. Пулемёту по броне отдельного штрафа нет: его урон и так съедает броня. */
export const fitOf = (g: WeaponId, k: VehicleKind): number => (suits(g, k) ? CFG.ttk.right : CFG.ttk.wrong[hardOf(k) ? 1 : 0]!);
export const stepOf = (g: WeaponId) => WEAPONS[g].step ?? 1;
/** Модели одного семейства от простой к лучшей. Дорогие орудия нагорья (`dear`) сюда не входят: их только покупают, враги с ними не ездят. */
export const models = (f: Fam) => GUNS.filter((k) => WEAPONS[k].fam === f && !WEAPONS[k].dear).sort((a, b) => WEAPONS[a].lvl - WEAPONS[b].lvl);
export const GOODS = goods as Record<GoodId, Good>;
export const UPGRADES = upgrades;
/** Ветка навыков: шесть ступеней, на трёх из них выбор одного из двух. */
export interface Perk { id: string; name: string; text: string }
export const SKILLS = skills as Record<SkillId, { name: string; steps: Perk[][] }>;
export const PERKS: Record<string, { skill: SkillId; step: number; fork: boolean; name: string }> = {};
for (const [k, v] of Object.entries(SKILLS)) v.steps.forEach((s, step) => s.forEach((p) => { PERKS[p.id] = { skill: k as SkillId, step, fork: s.length > 1, name: p.name }; }));
export const TRAITS = traits as unknown as Record<TraitId, { name: string; deed: string; need: number; plus: string; minus: string; fx: Record<string, number> }>;
export const AFFIXES = affixes as unknown as Record<AffixId, { for: 'gun' | 'gizmo'; slot?: 'pre' | 'suf'; /** Приставка в мужском и женском роде. */ m?: string; f?: string; tail?: string; text?: string; fx: Record<string, number | number[]>; only?: Fam[]; bad?: boolean }>;
export const TUNES = tunes as unknown as Record<TuneId, { for: 'gun' | 'cab' | 'bed' | 'wheels' | 'engine'; name: string; text: string; parts: number; money: number; fx: Record<string, number>; skip?: Fam[] }>;
/** Именные вещи: каждая одна на весь континент. from говорит, у кого её искать. */
export const NAMED = named as unknown as Record<NamedId, { item: ItemId; name: string; text?: string; story: string; fx: Record<string, number>; from: string; price?: number }>;
/** Громадина: одна или несколько машин, у каждой свои башни и части, которые отрывают по одной. */
export interface Boss { name: string; level: number; money: number; xp: number; speed: number; range: number; home: number[] | null; track: boolean; /** Босс арены: в каком задании он появляется. */ quest?: QuestId; /** Сила его орудий. */ might?: number; /** Какую долю брони не замечают его снаряды. */ pierce?: number; /** Заводные осы: скорость, поворот, на сколько секунд завод, с какого расстояния взрываются, сила и радиус взрыва, перерыв, сколько за раз и всего. */ wasps?: { speed: number; turn: number; life: number; reach: number; power: number; blast: number; every: number; pack: number; most: number }; /** Сообщение, когда сорвана половина частей. */ rage?: string; rumor: string; wake: string; end: string; cars: { kind: VehicleKind; guns: string[]; mounts: number[][]; segs: { id: string; name: string; hp: number; at: number[]; r: number[]; role: string; gun?: number }[] }[] }
export const BOSSES = bosses as unknown as Record<BossId, Boss>;
/** Крепость. С полем `plan` у неё свой двор и свои правила штурма, см. yards.ts. */
export interface FortDef { name: string; boss: string; hp: number; guns: string[]; turrets: string[]; guards: number; kind: string; bossGun: string; money: number; xp: number; about: string; plan?: 'coop' }
export const FORTS = forts as FortDef[];
/** Коменданты взятых баз: кто встречает, что говорит и какая от него польза. */
export const POSTS = posts as unknown as Record<FactionId, { name: string; role: string; look: string[]; about: string; gain: string; greet: string; none: string }>;
/** Именной соперник: своя сборка машины, своё ремесло и слова на каждую встречу. */
export interface Rival { name: string; level: number; look: string[]; kind: VehicleKind; frame: OwnKind; cab: CabId; bed: BedId; wheels: WheelId; engine: EngineId; ram: RamId; gadget: GadgetId; gun: GunId; role: 'ram' | 'far' | 'mine' | 'flank'; paint: PaintId; hp: number; stake: number; twin?: string; hello: string; again: string; won: string; lost: string; fall: string; run: string; rumor: string }
export const RIVALS = rivals as unknown as Record<RivalId, Rival>;
export interface Gunner { name: string; town: TownId; look: string[]; level: number; fee: number; share: number; fx: Record<string, number>; perk: string; about: string; lines: Record<'start' | 'kill' | 'hurt' | 'night' | 'idle' | 'boss', string[]> }
export const GUNNERS = gunners as unknown as Record<GunnerId, Gunner>;
export const EMBLEMS = style.emblems, TROPHIES = style.trophies;
export const TOWNS = towns as unknown as Record<TownId, Town>;
export const POIS = pois as unknown as Record<PoiId, Poi>;
export const CFG = config;
/** Дом города: ширина, глубина и этажи в метрах, остальное внешность, её рисует src/render/facades.ts. */
export interface House { w: number; d: number; n: number; f: number; wall: string; /** Другой первый этаж. */ base?: string; trim: string; shut?: string; top: string; roof: 'gable' | 'front' | 'hip' | 'mansard' | 'gambrel' | 'shed' | 'round' | 'false' | 'step' | 'flat' | 'deck' | 'dome'; win: 'tall' | 'square' | 'arch' | 'wide' | 'small' | 'shutter'; door: [kind: 'plain' | 'canopy' | 'arch' | 'double' | 'shop' | 'gate' | 'portico', at: number, color: string]; x: string[] }
export type HouseKind = keyof typeof houses;
export const HOUSES = houses as unknown as Record<HouseKind, House[]>;
export const houseOf = (kind: string, v?: number): House | undefined => (v === undefined ? undefined : HOUSES[kind as HouseKind]?.[v]);
export type FactionId = keyof typeof factions;
export type CharId = keyof typeof characters | keyof typeof act1.chars;
export type QuestId = keyof typeof quests | keyof typeof act1.quests;
export type JobType = 'delivery' | 'hunt' | 'salvage' | 'courier' | 'smuggle' | 'raid';
export interface Character { name: string; town: TownId; faction: FactionId; role: string; look: string[]; hello: string; again: string; job: JobType; rumor: string; /** Знакомят в сюжетной сцене, карточка не нужна. */ met?: boolean; /** Характер и особенность для карточки знакомства. */ temper: string; quirk: string; says?: Line[]; /** Лицо на обычных словах. */ moods?: Partial<Record<'hello' | 'again' | 'rumor', Feel>>; /** С какой репутацией у своей фракции или с какого уровня приходит в бар. Без поля сидит там с начала. */ come?: { rep: number; level: number; /** Приходит по отметке, а не по репутации. */ if?: string }; /** Условие, после которого человека в баре больше нет. */ gone?: string }
export interface Reward { money?: number; parts?: number; apples?: number; engine?: number; gun?: GunId; rep?: Partial<Record<FactionId, number>>; /** Поступок, который запомнят. */ mark?: string; /** Вторая отметка о том же поступке: какие слова были сказаны. */ also?: string;
  xp?: number; /** Удар по машине. */ hurt?: number; /** Вещь со случайным свойством. */ odd?: ItemId; /** Попутчик садится в машину. */ rider?: RiderId; /** Столько бандитов выезжает следом. */ ambush?: number; deed?: string; /** Товар, который отдаёте. */ cost?: ItemId }
/** Проверка навыка: сколько очков нужно вложить в ветку, от 1 до 6. Случая в ней нет. */
export interface Check { skill: SkillId; need: number }
export interface Choice extends Reward { label: string; hint: string; text: string; /** Лицо героя, пока он это говорит, и лицо собеседника, когда звучит `text`. */ feel?: Feel; mood?: Feel; /** Условие, при котором выбор виден. */ if?: string; check?: Check; /** Нужная репутация у фракции. */ trust?: [FactionId, number]; /** Реплики после выбора. */ then?: Say[]; /** Отложить бой: босс подождёт. */ wait?: boolean }
/** Реплика разговора: кто говорит (`you` герой, пустая строка ремарка), слова, условие (пустая строка: без условия) и выражение лица. */
export type Say = [who: string, text: string, rule?: string, feel?: Feel];
/** Выражение лица на портрете: спокойное, злость, грусть, страх, улыбка по характеру (`sly`: у мисс Доу тёплая, у Пайка холодная). */
export type Feel = 'normal' | 'angry' | 'sad' | 'scared' | 'sly';
/** Какие живописные портреты уже нарисованы. Кого здесь нет, у того лицо из граней. */
export const PORTRAITS = portraits as Partial<Record<string, Feel[]>>;
/** Разговор по ролям: реплики, необязательные вопросы и продолжение после них. */
export interface Script { title: string; lines: Say[]; ask?: { q: string; feel?: Feel; if?: string; a: Say[] }[]; more?: Say[]; /** Ответы героя посреди разговора: строка `['?', имя]` в любом списке реплик останавливает его, пока игрок не выберет ответ. Дальше звучит `then` ответа, и разговор идёт своим ходом. */ forks?: Record<string, Choice[]> }
export type Who = CharId | PoiId;
/** Текст задания: строка или варианты по поступкам, первый подходящий побеждает. */
export type Told = string | Line[];
export interface Stage {
  /** Разговор начнётся, только когда рядом не осталось врагов. */ clear?: boolean;
  /** Разговор начинается сам там, где стоит машина, как только рядом нет врагов. */ here?: boolean; /** Этап ждёт, пока идёт обучение, и сам заканчивает его, если игрок доехал раньше. */ drill?: boolean;
  /** Груз едет, только если условие верно. */ load?: string; /** Что получает игрок в конце разговора: каждая строка со своим условием. */ gain?: (Reward & { if?: string })[];
  /** Час суток, к которому переходит сцена: через затемнение, 0–1. `wake` переводит часы в начале этапа, `dusk` после разговора. */ hour?: number; wake?: number; dusk?: number; /** После разговора игрок оказывается в этом городе. */ into?: TownId;
  /** Кто или что стоит у дороги, пока идёт этап. */ stand?: 'cart' | 'woman' | 'guard' | 'patrol' | 'jenks'; /** Насколько слабее обычных враги этапа. */ soft?: number; /** Что сказать, когда враги заметили игрока. */ note?: string; /** Цель, когда дело дошло до самой сцены. */ near?: string;
  type: 'talk' | 'goto' | 'kill' | 'bring' | 'race' | 'chase' | 'escort' | 'escape' | 'boss' | 'shots' | 'people' | 'hold'; goal: string; who?: Who; cargo?: ItemId; x?: number; z?: number; title?: string; text?: Told; mood?: Feel; speaker?: string;
  /** Этап пропускают, если условие не выполнено. */
  if?: string; choices?: Choice[]; /** Разговор по ролям вместо одного абзаца. */ talk?: Script; /** Погода, которая встречает у этого места. */ sky?: 'rain' | 'fog'; /** Куда уходить от стража. */ exit?: [number, number]; /** Кого нужно победить на арене. */ boss?: BossId;
  enemies?: VehicleKind[]; names?: string[]; guns?: GunId[]; side?: FactionId; tough?: number; allies?: { if: string; kind: VehicleKind; name: string; gun: GunId }[];
  /** Сразу после прошлого разговора игрока увозит через этот тоннель, а сцена начинается на той стороне. */ gate?: 'north' | 'south'; /** Надписи в темноте вместо названия тоннеля: переезд начинается со взрыва. */ dark?: string[];
  n?: number; time?: number; points?: number[][]; to?: TownId; /** Точки, которые объезжают в любом порядке. */ spots?: { name: string; /** Точка места: берётся из pois.json, поэтому переезжает вместе с ним. */ poi: PoiId; x: number; z: number; text: string }[];
  /** С кем поговорить в любом порядке: у каждого свой разговор, свой выбор и своё условие. */ people?: (Stage & { who: Who; name: string })[]; /** Разговор только в темноте: днём на этом месте никого нет. */ night?: boolean;
}
export type QuestKind = 'lesson' | 'story' | 'branch' | 'place' | 'side';
export interface Quest {
  title: string; kind: QuestKind; giver: Who; /** Кто даёт задание, если `giver` ушёл насовсем. */ heir?: Who; after: QuestId | null; /** Сколько дел нужно закончить, чтобы это появилось. */ need?: number; /** Сколько глав в ветвях героев. */ branches?: number;
  if?: string; /** С этой отметкой взятое задание закрывается: возможность упущена. */ until?: string; /** Что сказать игроку, когда оно закрылось. */ over?: string; intro: Told; stages: Stage[]; outro: Told; choices?: Choice[]; reward?: Reward; /** Сколько обычных доставок стоит задание. Без поля действует общее правило из `pay.quest`, 0 значит без платы сверх `reward`. */ fee?: number; xp: number; ending?: boolean; /** Окно после последнего разговора. */ close?: { title: string; text: string }; /** Глава начинается сама, когда закончена прошлая и хватает уровня. */ lvl?: number;
}
export const FACTIONS = factions as unknown as Record<FactionId, { name: string; short: string; color: string; perk: string; aid: string; tech: string; shop: TownId; foes: FactionId[]; /** Сюжетная ссора: при этой отметке деньгами её не уладить. */ feud?: { if: string; why: string } }>;
/** След поступка: что изменилось и почему. */
export interface Echo { id: string; if: string; title: string; text: string; town?: TownId; owner?: FactionId; about?: string; fx?: { goods?: Partial<Record<TownId, Partial<Record<GoodId, number>>>>; fuel?: Partial<Record<TownId, number>>; mix?: Record<string, number>; pay?: number; lure?: number; smuggle?: number; repair?: number } }
export const ECHOES = echoesRaw as unknown as Echo[];
export const CHARS = characters as unknown as Record<CharId, Character>;
export const QUESTS = quests as unknown as Record<QuestId, Quest>;
for (const Q of Object.values(QUESTS)) for (const st of Q.stages) for (const o of st.spots ?? []) { o.x = POIS[o.poi].x; o.z = POIS[o.poi].z; }
export interface Tale { kind: 'event' | 'chain'; chain?: string; step?: number; after?: TaleId; wait?: number; if?: string; look: 'people' | 'cart' | 'crate' | 'camp'; label: string; notice: string; title: string; speaker: string; face?: string[]; /** Чей живописный портрет показать. */ who?: string; text: Told; choices: Choice[] }
export const TALES = tales.tales as unknown as Record<TaleId, Tale>;
/** Безымянные люди с живописным портретом: водитель заглохшей машины, сдавшийся бандит, механик буксира. */
export const STRANGERS = ['stranded', 'captive', 'tow'];
export const RIDERS = tales.riders as unknown as Record<RiderId, Reward & { name: string; line: string; arrive: string }>;
export const WILDS = wilds;
/** Новость двигает цены в одном городе на несколько дней. Слух о ней ходит раньше. */
export const NEWS = news as unknown as { town: TownId; days: number; shift: Partial<Record<GoodId, number>>; rumor: string; text: string }[];
export const CHATTER = chatter;
export const PROLOGUE = prologue;
/** Люди, которых не встретишь в баре: они есть только в разговорах главной истории. */
export const CAST = cast as Record<string, { name: string; look: string[]; road?: string[] }>;
export const EPILOGUE = epilogue as unknown as { endings: Record<string, { title: string; text: string }>; heroes: Line[][] };
export const isPlace = (w: Who): w is PoiId => w in POIS;
export const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];
/** Главный торговый сосед. */
export const otherTown = (t: TownId): TownId => ({ port: 'wells', wells: 'port', crown: 'port', copper: 'evergreen', evergreen: 'copper', dora: 'port' } as const)[t];
export const townNear = (p: { x: number; z: number }): TownId => keys(TOWNS).reduce((a, b) => (Math.hypot(TOWNS[b].x - p.x, TOWNS[b].z - p.z) < Math.hypot(TOWNS[a].x - p.x, TOWNS[a].z - p.z) ? b : a));
/** С каким лицом говорят слова вне длинного разговора: в баре, в начале и в конце задания. Поле `mood` стоит в данных рядом с `text`. */
const MOODS = new Map<string, Feel>();
const learn = (o: unknown): void => { if (!o || typeof o !== 'object') return; const { text, mood } = o as { text?: unknown; mood?: Feel }; if (mood && typeof text === 'string') MOODS.set(text, mood); Object.values(o).forEach(learn); };
/** Сюжет, люди и слова нового побережья. Подставляет их `useCoast()`, поэтому остальной код о двух картах не знает. */
export const ACT1 = act1 as unknown as { quests: Record<string, Quest>; chars: Record<string, Character>; cast: typeof CAST; ride: { if?: string; zone?: string; text: string }[]; chatter: typeof CHATTER; pois: Record<string, Partial<Poi>> };
learn(QUESTS); learn(ACT1.quests); for (const C of [...Object.values(CHARS), ...Object.values(ACT1.chars)]) { learn(C.says); for (const k of ['hello', 'again', 'rumor'] as const) if (C.moods?.[k]) MOODS.set(k === 'rumor' ? `«${C.rumor}»` : C[k], C.moods[k]); }
export const moodOf = (text: string): Feel => MOODS.get(text) ?? 'normal';
