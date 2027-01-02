/** Ядро симуляции: постоянный шаг 60 раз в секунду, никаких ссылок на графику и браузер. */
import type RAPIER from '@dimforge/rapier3d-compat';
import { FIRST, BOSSES, CFG, famOf, fitOf, hardOf, suits, models, stepOf, type Fam, type Feel, FORTS, GOODS, heavy, ENGINES, POIS, RAMS, TOWNS, VEHICLES, WEAPONS, WHEELS, type Weapon, keys, houseOf, NAMED, TRAITS, type TraitId, type BossId, type GunId, type NamedId, type Spec, type PoiId, type TownId, type GoodId, type VehicleKind, type CharId, type QuestId, type FactionId } from './data';
import { Rng } from './rng';
import { CELL, Terrain, type PropKind, type Road } from './terrain';
import { PASS, WALL, passes } from './streets';
import { useCoast } from './coast';
import { BODIES, COAST_SOLID } from './districts';
import { LANDS, gateOf, landAt, type Gate, type LandId } from './lands';
import { GRAVITY, Vehicle, idle, type Controls, type Eye, type Faction, type R } from './vehicle';
import { RULES, rule } from './rules';
import { fixShare, active, tempo, addXp, admitted, within, changeRep, count, deed, gearFx, has, keep, take, nightAt, opened, specOf, tied, trait, type Contract, type GameState, type VehicleState, type Wreck } from './state';
import { defeat, dropPile, makeJob, makeOffers, moveItem, newDay, pumpPrice, ready, refuel, seat, towPrice, type Place } from './economy';
import { ITEMS, area, heft, qty, stow, type Item, type ItemId, type Size } from './trunk';
import { Quests } from './quests';
import { Traffic } from './traffic';
import { CHARS, FACTIONS } from './data';
import { aimedPart, burst, damage, hitPart, partDamage, tankHit, type Side } from './combat';
import { ROLE, assemble, type Role } from './gang';
import { Field } from './field';
import { Giants } from './giants';
import { Forts } from './forts';
import { Cliff } from './cliff';
import { Camps } from './camps';
import { Sight } from './aim';
import { Rivals } from './rivals';
import { Crew } from './crew';
import { BOARD_SIZE } from './decor';
import { Brittle } from './brittle';
import { Fog } from './fog';
import { Ruins } from './ruins';
import { Weather } from './weather';
import { Allies } from './allies';
import { Prologue } from './prologue';
import { Collectors } from './collectors';
import { turnPage } from './ledger';
import { Tales } from './tales';
import { Brakes } from './brakes';
import { Talk } from './talk';
import { Guard } from './guard';
import { Wilds } from './wilds';
import { Crates } from './crates';
import { gated, itemName, quality, rollArm, rollGizmo, trimWorth, weaponOf, type Trim } from './gear';
import { newBrain, think, usual, type Brain, type Mood } from './ai';
import { Director } from './events';
import { clamp, dist2, lerp, near, type V3, wrap, yawQuat } from './math';

/** Постройки базы: им всё равно, из чего в них стреляют. */
const SCENERY: VehicleKind[] = ['siren', 'weakwall'];
export const DT = 1 / 60;
export type Tone = 'good' | 'bad' | 'plain';
export type Out =
  | { type: 'toast'; text: string; tone?: Tone } | { type: 'shot'; gun: GunId; pos: V3; dir: V3; own: boolean }
  | { type: 'hit'; pos: V3; dmg: number; side: Side; weak: boolean; /** Орудие подошло к цели. */ fit?: boolean; mine: boolean; own: boolean; cause: 'shot' | 'mine' | 'crash'; /** В кого попали и куда, в местных точках машины: по ним мнётся модель. */ who: Vehicle; at: V3; part?: string; /** Точное попадание игрока: урон выше. */ crit?: 'двигатель' | 'орудие' | 'взрыв бака' } | { type: 'dirt'; pos: V3; big: boolean }
  | { type: 'fall' } | { type: 'boom'; pos: V3; size: number } | { type: 'sound'; name: string } | { type: 'crash'; pos: V3; power: number }
  | { type: 'level'; level: number } | { type: 'defeat'; text: string } | { type: 'save' } | { type: 'say'; id: number; name: string; faction: Faction; text: string } | { type: 'model' } | { type: 'ending' } | { type: 'gate' } | { type: 'stomp'; pos: V3 } | { type: 'clear'; i: number } | { type: 'break'; i: number; kind: PropKind; pos: V3; vel: V3 };
/** Последствие выбора: значок, короткая подпись и к добру ли оно. */
export interface Effect { icon: 'coin' | 'flag' | 'gear' | 'gun' | 'skull' | 'star'; text: string; good: boolean; faction?: FactionId }
export interface Option { label: string; hint: string; /** Последствия, если навык «Торг» их открыл. */ fx?: Effect[]; disabled?: boolean; /** Лицо героя на портрете, пока игрок смотрит на этот ответ. */ feel?: Feel; /** Вопрос, который можно не задавать, или пропуск разговора. */ kind?: 'ask' | 'skip'; run: () => void }
/** Сказанное в длинном разговоре. */
export interface Said { who: string; name: string; text: string }
export interface Dialog { /** Карточка знакомства: что о человеке стоит знать. */ facts?: [string, string][]; title: string; speaker: string; face: 'traveler' | 'guard' | 'bandit' | 'none'; look?: string[]; /** Чей живописный портрет показать и с каким выражением. */ who?: string; feel?: Feel; /** Выражение лица героя на его портрете. */ mine?: Feel; text: string; options: Option[]; /** Весь разговор по ролям и номер, с которого идут новые реплики. */ log?: Said[]; fresh?: number }
export type ThingKind = 'stalled' | 'wreckSmoke' | 'wreck' | 'pile' | 'poi' | 'oilcan' | 'junk' | 'store' | 'tale' | 'vein' | 'box' | 'bar' | 'clue' | 'awning' | 'claim' | 'outpost' | 'block' | 'fence' | 'pump';
export interface Thing { /** Пролёты забора: x, z начала и конца. */ rails?: number[][]; id: number; kind: ThingKind; x: number; z: number; y: number; yaw: number; r: number; label: string; /** Какую сценку рисовать. */ look?: string; event?: boolean; auto?: boolean; used?: boolean; life?: number; vehicle?: VehicleKind; poi?: PoiId; items?: Item[]; /** Из чего была собрана машина, от которой остались обломки. */ build?: VehicleState; /** Деньги в обломках и чьи они. */ money?: number; name?: string; body?: RAPIER.RigidBody; use?: () => void }
export interface Shot { id: number; gun: GunId; pos: V3; prev: V3; vel: V3; /** Сколько секунд снаряд летит до предела дальности. */ left: number; /** Как быстро он падает, м/с². */ g: number; owner: Vehicle; power: number; partMul: number; /** Именные свойства: сила огня и гарпуна. */ fire?: number; tear?: number; /** Взорвётся ли навесной бак, если в него попасть. Картечь одного залпа решает это один раз. */ luck: { bang?: boolean } }
/** Открытый чужой багажник: обломки, брошенный груз, находка. */
const PLAIN = keys(GOODS).filter((k) => k !== 'tools');
export interface Loot { title: string; text: string; items: Item[]; size: Size; thing: Thing }
export interface Mine { id: number; pos: V3; arm: number; owner: Vehicle; /** Кто её подорвал: выстрелом или взрывом рядом. */ lit?: Vehicle }
export interface Npc { v: Vehicle; brain: Brain }

/** Дом коменданта, лавка и мастерская на посту, от середины его площадки. */
const POST_WALLS = [[-19, 1.6, 2, 3, 1.8, 2.4], [19, 1.6, 3, 3.2, 1.8, 2.4]];
/** Заборчик никого не держит: ни машину, ни пулю, он только ломается. */
const THIN = new Set<PropKind>(['fence']);
const SOLID: Partial<Record<PropKind, (s: number, v: number) => [number, number, number]>> = {
  ...COAST_SOLID,
  boulder: (s, v) => { const q = [[2.8, 1.5, 2.3], [2.6, 1, 1.9], [3, 1.9, 2.5], [2.1, 3, 2]][v]!; return [q[0]! * s, q[1]! * s, q[2]! * s]; }, menhir: (s, v) => (v === 2 ? [2.2 * s, 0.7, 0.9 * s] : [0.9 * s, 2.4 * s, 0.7 * s]), roller: () => [1.6, 1.8, 3.4], portable: () => [1.2, 1.6, 2.3], thresher: () => [1.3, 1.8, 3.6], plough: () => [1.2, 1, 2.8], shovel: () => [1.8, 2.2, 3],
  pine: (s) => [0.35 * s, 3, 0.35 * s], tree: (s) => [0.4 * s, 3, 0.4 * s], rock: (s) => [1.0 * s, 0.9 * s, 0.9 * s],
  house: (s) => [4 * s, 3.2, 3.2 * s], shed: (s) => [2.6 * s, 2, 2.2 * s], warehouse: (s) => [6 * s, 3.4, 4 * s], tank: (s) => [3 * s, 3, 3 * s],
  derrick: () => [2.2, 6, 2.2], crane: () => [1.8, 6, 1.8], lighthouse: () => [3, 10, 3], barn: () => [5, 3.4, 4], tent: () => [1.6, 1.4, 1.6], goldtree: () => [0.6, 3, 0.6], airship: () => [4.6, 5, 14],
  tower: (s) => [2.4 * s, 6, 2.4 * s], church: () => [4, 6, 7], saloon: () => [6, 4, 4.5], fountain: () => [2.6, 1, 2.6], stall: () => [1.7, 1.3, 1.1], crates: () => [1.3, 1, 1.1], barrels: () => [1, 0.8, 0.8], lamp: () => [0.18, 2.5, 0.18], pole: () => [0.2, 4, 0.2],
  fuelpump: () => [2.3, 1.6, 0.6], boom: () => [0.4, 0.9, 0.4],
  hay: () => [1.2, 0.9, 1.2], windpump: () => [1, 5, 1], ruin: () => [3.2, 1.2, 0.5], cow: () => [0.4, 0.7, 0.9], sign: () => [0.2, 1.5, 0.2], billboard: (_, v) => BOARD_SIZE[v]!, cart: () => [1, 0.8, 1.7], mill: () => [3, 6, 3], chapel: () => [2.6, 4, 4], sandbags: () => [3.4, 0.6, 0.6],
  fir: (s) => [0.6 * s, 5, 0.6 * s], oak: (s) => [0.85 * s, 5, 0.85 * s], deadtree: () => [0.4, 3, 0.4], stump: () => [0.9, 0.7, 0.9], log: () => [4.4, 0.8, 0.7], crag: (s) => [2.7 * s, 4.5 * s, 2.5 * s], cairn: () => [0.9, 1.2, 0.8], totem: () => [0.7, 3, 0.7], traction: () => [1.4, 1.7, 2.6],
  saguaro: (s) => [0.55 * s, 4, 0.55 * s], acacia: (s) => [0.45 * s, 3, 0.45 * s], baobab: (s) => [3.7 * s, 8, 3.7 * s], palm: (s) => [0.35 * s, 4, 0.35 * s], termite: (s) => [1 * s, 1.8 * s, 1 * s], hoodoo: (s) => [2.4 * s, 5 * s, 2.4 * s],
  terrace: () => [3.95, 5, 3.6], clocktower: () => [2.6, 9, 2.6], cargo: () => [2.4, 1.9, 1.3], boat: () => [1.1, 0.9, 2.9], falsefront: () => [3.9, 3, 4.6], pumpjack: () => [1.1, 2.5, 3.5], cottage: () => [3.8, 3.4, 3.2], barrack: () => [7.6, 2.8, 3.6], gatepost: () => [1.5, 4, 1.7], rampart: () => [6.1, 2.9, 1.2], bastion: () => [3.8, 5, 3.8], cannon: () => [0.9, 0.8, 1.6],
  adobe: (s) => [3.9 * s, 3, 3.3 * s], smelter: () => [7.6, 4, 4], slag: (s) => [4 * s, 1.8, 3.2 * s], trolley: () => [0.8, 0.9, 3.6], villa: () => [4.2, 4, 3.4], gazebo: () => [3.2, 2.6, 3.2], glasshouse: () => [6.1, 2.5, 3.1],
  bench: () => [0.9, 0.5, 0.35], trough: () => [1.1, 0.5, 0.45], sentry: () => [0.7, 1.3, 0.7], planter: () => [0.7, 0.5, 0.7],
  husk: (s) => [4.6 * s, 3, 4 * s], halfhouse: (s) => [5 * s, 3, 3.9 * s], crushed: (s) => [4.6 * s, 0.9, 3.9 * s], steeple: () => [4.6, 5, 8.4], cistern: () => [3.6, 2.2, 2.6], vault: () => [3.6, 2.6, 3.2],
  coop: () => [5, 2.2, 2.8],
  spoil: () => [4.8, 2.3, 3], blocks: () => [3.6, 1.9, 1.7],
  fence: () => [3, 0.75, 0.14],
  survey: () => [0.9, 3, 0.9], level: () => [0.5, 0.9, 0.5],
  shell: () => [4.6, 2.2, 2.9], lair: () => [4.8, 2.1, 3.3], palisade: () => [3.4, 1.5, 0.3], lookout: () => [1.4, 4, 1.4],
  hulk: () => [0.95, 0.8, 1.9], minehead: () => [3, 5, 3], face: () => [0.9, 2, 0.8], wreckship: () => [15, 5, 4.4], station: () => [2.4, 2, 2.4], circus: () => [7, 4, 7], wagon: () => [1.7, 2, 7], cabin: () => [3, 2, 2.6], mast: () => [0.9, 9, 0.9], steamtank: () => [2, 1.7, 3.4], stone: () => [0.4, 0.4, 0.4],
};

export class Game {
  terrain: Terrain; world: RAPIER.World; rng: Rng;
  player: Vehicle; npcs: Npc[] = []; shots: Shot[] = []; mines: Mine[] = []; things: Thing[] = [];
  sight = new Sight(this); director: Director; quests: Quests; traffic: Traffic; field = new Field(this); giants = new Giants(this); brakes = new Brakes(this); cliff = new Cliff(this); forts = new Forts(this); camps = new Camps(this); rivals = new Rivals(this); crew = new Crew(this); brittle = new Brittle(this); tales = new Tales(this); talk = new Talk(this); guard = new Guard(this); wilds = new Wilds(this); crates = new Crates(this); ruins = new Ruins(this); collectors = new Collectors(this); allies = new Allies(this); prologue = new Prologue(this); weather!: Weather; /** Туман на карте. */ fog!: Fog; bar: { char: CharId; line: string; offer?: QuestId; rumor?: boolean; /** Лицо, если его выбирает не текст, а дело: с какой репликой оно и какое. */ tone?: [line: string, feel: Feel]; /** Речь о мире за деньги. */ peace?: boolean; /** Контракт, о котором идёт речь. */ deal?: number; /** Первая встреча: показать, кто это. */ fresh?: boolean } | null = null; mode: 'drive' | 'town' | 'dialog' | 'loot' = 'drive'; loot: Loot | null = null; dialog: Dialog | null = null; town: TownId = 'port';
  near: Thing | null = null; /** Сдавшийся рядом: разговор начинает игрок, кнопкой. */ captive: Npc | null = null; atTown: TownId | null = null; tick = 0;
  /** Что видит камера. Пока её нет, считаем, что взгляд идёт вслед за машиной. */ eye: Eye | null = null;
  aim: V3 = { x: 0, y: 0, z: 0 }; lastDamage: { side: Side; t: number } | null = null; bandits = true;
  private out: Out[] = []; private ids = 1; private saveIn = 15; private emptyWarned = false; private lowFuel = false; private pending = false; /** «Последняя заклёпка» уже спасла в этом рейсе. */ private spared = false; private bodyBed = 'stock'; stuck = 0; /** Сколько секунд осталось до конца починки в дороге. */ fixing: number | null = null;

  constructor(private api: R, public state: GameState, seed = Date.now()) {
    this.rng = new Rng(seed); useCoast(state.coast);
    state.post = null; this.terrain = new Terrain(state.seed, landAt(state.pos.x, state.pos.z)); this.world = this.newWorld();
    this.buildStatics();
    // Нагорье меняло размер: машину из старого сохранения ставим на ближайшую дорогу.
    if (state.lands < 3) { if (this.terrain.land === 'high') { let best = 1e9; const c = { ...state.pos }; for (const r of this.terrain.roads) for (let i = 4; i < r.pts.length - 4; i++) { const p = r.pts[i]!, q = r.pts[i + 1]!, d = dist2(p, c); if (d < best) { best = d; state.pos = { x: p.x, z: p.z, yaw: Math.atan2(q.x - p.x, q.z - p.z) }; } } } state.lands = 3; }
    this.player = this.makePlayer(state.pos.x, state.pos.z, state.pos.yaw);
    this.weather = new Weather(this); this.director = new Director(this); this.quests = new Quests(this); this.traffic = new Traffic(this); this.fog = new Fog(this);
    this.furnish(); this.refit(); this.refreshOffers(); if (state.intro === 0) this.prologue.begin(); else if (state.intro > 0) this.prologue.fence();
  }
  private newWorld(): RAPIER.World {
    const w = new this.api.World({ x: 0, y: -GRAVITY, z: 0 }); w.timestep = DT;
    // Мягких тел в игре нет, а сверка их списка каждый шаг обходит тысячи камней и деревьев и съедает больше половины времени.
    (w as unknown as { mapNewSoftBodies(): void }).mapNewSoftBodies = () => {}; return w;
  }
  /** Места, жилы, ящики и потерянный груз этой локации. */
  private furnish() { this.reveal(); if (!opened(this.state)) for (const g of this.terrain.gates) this.placeBar(g); this.fortBars(); this.placePumps(); this.wilds.plant(); this.crates.plant(); this.ruins.plant(); if (this.state.pile && !this.away(this.state.pile)) this.placePile(); for (const w of this.state.wrecks) this.remains(w); this.state.wrecks = []; }

  /** Ставит на землю места, о которых герой уже знает. */
  reveal() { this.blockRoad(); for (const id of this.terrain.places) if (this.quests.known(id) && !this.things.some((t) => t.poi === id)) this.placePoi(id); }

  /** Грузовик Амоса поперёк дороги у тоннеля: стоит, пока идёт глава «Признание Амоса». */
  private blockRoad() {
    const q = this.state.quests.passage, on = !!q && !q.done && q.stage < 2 && this.terrain.land === 'home', t = this.things.find((k) => k.kind === 'block'); if (on === !!t) return; if (t) { this.removeThing(t); return; }
    const g = this.terrain.gates.find((k) => k.id === 'north')!, r = this.terrain.nearestRoad(g.x - Math.sin(g.yaw) * 48, g.z - Math.cos(g.yaw) * 48, true); if (!r) return; const a = r.road.pts[r.i]!; this.addThing({ kind: 'block', x: a.x, z: a.z, yaw: g.yaw + 1.35, r: 0, label: 'Грузовик Амоса' });
  }
  /** Забор вдоль дороги обучения: [x, z, x, z] каждого пролёта. */
  fence(rails: number[][]) { const [x, z] = rails[0]! as [number, number]; this.addThing({ kind: 'fence', x, z, yaw: 0, r: 0, label: '', rails }); }

  // ---------- переход между локациями ----------
  /** Тоннель, в который въехала машина. Пока мир не сменился, время стоит. */ leaving: Gate | null = null;
  /** Шлагбаум перед закрытым тоннелем. */
  private placeBar(g: Gate) { this.addThing({ kind: 'bar', x: g.x - Math.sin(g.yaw) * 21, z: g.z - Math.cos(g.yaw) * 21, yaw: g.yaw, r: 0, label: g.name }); }
  /** Шлагбаумы на КПП Форт-Виктории: опущены, пока у игрока нет пропуска, потом подняты. */
  private fortBars() {
    if (this.terrain.land !== 'home') return; const open = admitted(this.state), T = TOWNS.crown, own = this.things.filter((t) => t.kind === 'bar' && t.look?.startsWith('crown')); for (const t of own) this.removeThing(t);
    for (const p of passes(this.terrain)) this.addThing({ kind: 'bar', look: open ? 'crown:open' : 'crown', x: p.x, z: p.z, yaw: p.yaw, r: 0, label: T.name });
    // Без пропуска за стеной делать нечего: кто въехал туда раньше, пока её можно было объехать, выезжает к ближайшему КПП.
    const P = this.player.pos; if (!open && this.mode === 'drive' && Math.max(Math.abs(P.x - T.x), Math.abs(P.z - T.z)) < WALL + 4) { const at = this.outside(P); this.player.place(at.x, at.z, at.yaw, this.terrain); this.state.pos = at; }
  }
  /** Место на дороге перед ближайшим КПП Форт-Виктории, лицом от города. */
  private outside(from: { x: number; z: number }) {
    const g = passes(this.terrain).reduce((a, b) => (dist2(b, from) < dist2(a, from) ? b : a)), l = g.road.pts, i = clamp(g.i + g.out * 6, 0, l.length - 1), p = l[i]!, q = l[clamp(i + g.out, 0, l.length - 1)]!; return { x: p.x, z: p.z, yaw: Math.atan2(q.x - p.x, q.z - p.z) };
  }
  /** Город в конце дороги за закрытым КПП. */
  shutAt(p: { x: number; z: number }) { return this.terrain.land === 'home' && dist2(p, TOWNS.crown) < 6 && !admitted(this.state); }
  private shut() { return this.state.coast === 'new' ? 'Британцы пускают в форт только с пропуском. Сейчас проехать нельзя.' : 'Британцы пускают в форт только с пропуском. Его даёт капитан Харгрейв по основному сюжету.'; }
  /** Заправки у дороги. */
  private placePumps() { for (const p of this.terrain.pumps) { const t = this.addThing({ kind: 'pump', x: p.x, z: p.z, yaw: p.yaw, r: CFG.fuel.reach, label: p.name }); t.use = () => this.pump(t); } }
  private pump(t: Thing) {
    if (Math.abs(this.player.speed) > 9) return this.note('Сначала остановитесь'); const s = this.state, v = active(s), was = v.fuel, cost = refuel(s);
    if (!cost) return this.note(specOf(s).tank - was < 0.5 ? 'Бак уже полный' : 'На топливо не хватает денег', 'bad'); this.lowFuel = false; this.emptyWarned = false; this.note(`Залито ${Math.round(v.fuel - was)} л за ${cost} $`, 'good'); this.emit({ type: 'sound', name: 'coin' }); this.emit({ type: 'save' }); this.offer(t);
  }
  /** Надпись у заправки: сколько стоит полный бак. */
  private offer(t: Thing) { const s = this.state, need = specOf(s).tank - active(s).fuel; t.label = need < 0.5 ? `${this.pumpAt(t).name}: бак полный` : `${this.pumpAt(t).name}: полный бак за ${Math.ceil(need * pumpPrice(s))} $`; }
  /** Ближайшая заправка. */
  pumpAt(p: { x: number; z: number }) { return this.terrain.pumps.reduce((a, b) => (dist2(b, p) < dist2(a, p) ? b : a)); }
  /** Говорит у закрытого тоннеля, почему он закрыт, и убирает шлагбаумы, когда путь открыт. */
  private bars() {
    const own = this.things.filter((t) => t.kind === 'bar' && t.look === 'crown');
    if (own.length) { if (admitted(this.state)) { this.fortBars(); this.note('Капитан Харгрейв дал вам пропуск. Форт-Виктория открыта.', 'good'); } else { const t = own.find((k) => dist2(k, this.player.pos) < 34); if (t && this.barred !== t) this.note(this.shut()); if (t || this.barred?.look) this.barred = t ?? null; if (t) return; } }
    const l = this.things.filter((t) => t.kind === 'bar' && !t.look); if (!l.length) return;
    if (opened(this.state)) { for (const t of l) this.removeThing(t); this.note('Тоннели открыты. Можно ехать на Красное нагорье.', 'good'); return; }
    const t = l.find((k) => dist2(k, this.player.pos) < 38); if (t && this.barred !== t) this.note(`${t.label} закрыт. Компания пропускает на нагорье только свои колонны. ${this.state.coast === 'new' ? 'Сейчас проехать нельзя.' : 'Путь откроется по основному сюжету.'}`); this.barred = t ?? null;
  }
  private barred: Thing | null = null;
  /** Точка на здешней карте: цель из другой локации показывает на тоннель. */
  here(p: { x: number; z: number }): { x: number; z: number } { return this.away(p) ? this.wayOut(p) : p; }
  /** Лежит ли точка в другой локации. */
  away(p: { x: number; z: number }) { return this.terrain.outside(p.x, p.z, -60); }
  /** Тоннель, через который ближе всего до точки в другой локации. */
  wayOut(p: { x: number; z: number }): Gate { const len = (g: Gate) => dist2(g, this.player.pos) + dist2(gateOf(g.to, g.id), p); return [...this.terrain.gates].sort((a, b) => len(a) - len(b))[0]!; }
  /** Надписи в темноте, если переезд начался со взрыва. */ dark: string[] | null = null;
  /** Начинает переезд: точка входа закрывает экран и зовёт `cross()`. */
  travel(t: Gate, dark?: string[]) { this.leaving = t; this.dark = dark ?? null; this.emit({ type: 'gate' }); }
  /** Город, у ворот которого машина окажется после переезда. */ private landing: TownId | null = null;
  /** Команда консоли: перевозит к городу или в другую локацию. Тоннели после этого открыты, сюжет остаётся на прежнем месте. */
  warp(land: LandId, town: TownId | null) {
    this.prologue.skip(); if (this.mode === 'town') this.leaveTown(); if (land === 'high') this.state.high = true;
    if (land !== this.terrain.land) { this.landing = town; this.travel(this.terrain.gates[0]!); return; }
    if (!town) return; this.fixing = null; this.clearField(); this.sight.lock = null; this.cliff = new Cliff(this); this.stuck = 0; this.near = this.captive = null; this.atTown = null; this.eye = null; this.parkIn(town); this.traffic.leg(); this.emit({ type: 'save' });
  }
  /** Переносит машину на ближайшую дорогу у этой точки: для проверки карты из консоли. */
  hop(x: number, z: number) {
    const r = this.terrain.nearestRoad(x, z); if (this.mode === 'town') this.leaveTown(); this.fixing = null; this.clearField(); this.sight.lock = null; this.cliff = new Cliff(this); this.stuck = 0; this.near = this.captive = null; this.atTown = null; this.eye = null;
    const p = r ? r.road.pts[r.i]! : { x, z }, q = r ? r.road.pts[Math.min(r.i + 1, r.road.pts.length - 1)]! : { x, z: z + 1 }; this.player.place(p.x, p.z, Math.atan2(q.x - p.x, q.z - p.z), this.terrain); this.traffic.leg();
  }
  /** В каком районе машина и какие районы она уже видела в эту поездку. */ zone = ''; private zones = new Set<string>();
  private stepZone() {
    const l = this.terrain.lay.zones; if (!l) return; const p = this.player.pos; let best: (typeof l)[number] | null = null; for (const z of l) if (Math.hypot(z[1] - p.x, z[2] - p.z) < z[3] && (!best || z[3] < best[3])) best = z;
    const name = best?.[0] ?? ''; if (name === this.zone) return; this.zone = name; if (name && !this.zones.has(name)) { this.zones.add(name); this.note(name); }
  }
  /** Въезжает в соседнюю локацию: старый мир разбирают, новый собирают, машина выезжает из того же тоннеля с другой стороны. */
  cross(g: Gate) {
    const s = this.state; if (g.to === 'high' && !s.marks.includes('high:in')) s.marks.push('high:in'); const to = gateOf(g.to, g.id), hot = this.hostiles().length > 0; this.leaving = null; this.fixing = null; this.clearField(); for (const t of [...this.things]) this.removeThing(t);
    this.world.free(); this.terrain = new Terrain(s.seed, g.to); this.world = this.newWorld(); this.brittle = new Brittle(this); this.camps = new Camps(this); this.giants = new Giants(this); this.sight.lock = null; this.cliff = new Cliff(this); this.buildStatics();
    s.pos = { x: to.x - Math.sin(to.yaw) * 46, z: to.z - Math.cos(to.yaw) * 46, yaw: to.yaw + Math.PI }; this.player = this.makePlayer(s.pos.x, s.pos.z, s.pos.yaw); this.bodyBed = `${active(s).bed}${active(s).wheels}`; if (this.landing) this.parkIn(this.landing); this.landing = null;
    this.stuck = 0; this.near = this.captive = null; this.atTown = null; this.eye = null; this.fog = new Fog(this); this.furnish(); this.refit(); this.traffic.leg(); this.director.toEvent = Math.max(this.director.toEvent, 25);
    this.note(`${LANDS[g.to].name}. ${hot ? 'Погоня осталась за горой.' : LANDS[g.to].about}`, 'good'); this.emit({ type: 'save' });
  }

  emit(o: Out) { this.out.push(o); }
  drain(): Out[] { const o = this.out; this.out = []; return o; }
  /** Какое орудие сейчас в деле у игрока, кнопки шаг назад и сколько ещё стрелок переходит. */
  hand = { at: 0, held: [false, false], wait: 0, fired: 0 };
  note(text: string, tone: Tone = 'plain') { this.emit({ type: 'toast', text, tone }); }
  /** Куда вернуться после разговора: на дорогу или в город. */ back: 'drive' | 'town' = 'drive';
  ask(d: Dialog) { if (this.mode !== 'dialog') this.back = this.mode === 'town' ? 'town' : 'drive'; this.dialog = d; this.mode = 'dialog'; }
  answer(i: number) {
    const o = this.dialog?.options[i];
    if (!o || o.disabled) return;
    this.dialog = null; this.mode = this.back; o.run();
  }

  // ---------- мир ----------
  private buildStatics() {
    const A = this.api, t = this.terrain, N = t.n, CELLS = t.cells, HALF = t.half, verts = new Float32Array(N * N * 3), idx = new Uint32Array(CELLS * CELLS * 6);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = (j * N + i) * 3; verts[k] = i * CELL + t.x0; verts[k + 1] = t.heights[j * N + i]!; verts[k + 2] = j * CELL + t.z0; }
    let n = 0;
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) { const a = j * N + i; idx.set([a, a + N, a + N + 1, a, a + N + 1, a + 1], n); n += 6; }
    this.world.createCollider(A.ColliderDesc.trimesh(verts, idx).setFriction(0.6));
    if (t.ledge) {
      const rows = t.ledge.strip((x, z) => t.height(x, z)).rows, W = rows[0]!.length, tri: number[] = []; for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < W; j++) { const a = i * W + j; tri.push(a, a + W, a + W + 1, a, a + W + 1, a + 1); }
      this.world.createCollider(A.ColliderDesc.trimesh(new Float32Array(rows.flat(2)), new Uint32Array(tri)).setFriction(0.6));
    }
    for (let k = 0; k < t.props.length; k++) this.place(k);
    const w = (x: number, z: number, hx: number, hz: number) => this.world.createCollider(A.ColliderDesc.cuboid(hx, 90, hz).setTranslation(t.cx + x, 0, t.cz + z).setFriction(0));
    w(HALF - 8, 0, 4, HALF); w(0, HALF - 8, HALF, 4); w(0, -HALF + 8, HALF, 4); w(t.lay.sea && !t.relief ? -HALF + 60 : -HALF + 8, 0, 4, HALF);
  }
  /** Ставит предмету с номером k твёрдое тело, если оно ему нужно. */
  place(k: number) {
    const p = this.terrain.props[k]!, parts = BODIES[p.kind]; if (parts) { const c = Math.cos(p.rot), s = Math.sin(p.rot); for (const [x, y, z, a, b, d] of parts) this.world.createCollider(this.api.ColliderDesc.cuboid(a, b, d).setTranslation(p.x + c * x + s * z, p.y + y, p.z - s * x + c * z).setRotation(yawQuat(p.rot)).setFriction(0.2)); }
    const h = houseOf(p.kind, p.v), f = h ? (s: number, _v: number): [number, number, number] => [(h.w / 2) * s, Math.min(6.5, (h.n * h.f) / 2 + 0.6), (h.d / 2) * s] : SOLID[p.kind]; if (!f) { this.brittle.add(k, p); return; }
    const [a, b, c] = f(p.s, p.v ?? 0);
    this.brittle.add(k, p, this.world.createCollider(this.api.ColliderDesc.cuboid(a, b, c).setTranslation(p.x, p.y + b - 0.3, p.z).setRotation(yawQuat(p.rot)).setFriction(0.2).setSensor(THIN.has(p.kind))), [a, c]);
  }
  private makePlayer(x: number, z: number, yaw: number) { return new Vehicle(this.api, this.world, this.terrain, specOf(this.state), active(this.state), 'player', x, z, yaw); }
  /** Пересобирает машину после покупки, смены груза или навыка. */
  refit() {
    const s = this.state, v = active(s);
    const sp = specOf(s), f = gearFx(v), p = (id: string) => has(s, id);
    if (this.player.state !== v || this.player.spec.guns !== sp.guns || `${v.bed}${v.wheels}` !== this.bodyBed) {
      this.bodyBed = `${v.bed}${v.wheels}`; const o = this.player, yaw = o.yaw; o.free(); this.player = this.makePlayer(o.pos.x, o.pos.z, yaw);
    }
    this.player.spec = sp; const P = this.player;
    P.gripBonus = p('drift') ? 1.35 : 1; P.gripMul = 1 + (f.grip ?? 0); P.wheelTough = 1 + (f.tough ?? 0); P.partTough = p('tough') ? 1.67 : 1; P.boostWait = CFG.boost.gap[p('wind') ? 1 : 0]! * (p('stocky') ? CFG.boost.stocky : 1); P.boostTime = CFG.boost.sec[p('wind') ? 1 : 0]!; P.feel = p('feel'); P.agile = true; P.tops = [p('asphalt') ? 1.1 : 1, p('mudder') ? 1.2 : 1];
    this.player.setLoad(heft(s.trunk, CFG.stackWeight) * this.player.spec.cargoMass + v.fuel * 0.8); this.player.setMass();
    v.hp = Math.min(v.hp, this.player.spec.hp); v.fuel = Math.min(v.fuel, this.player.spec.tank);
    this.emit({ type: 'model' });
  }
  /** Луч и фильтр для отображения: камере нужно знать, где стены. */
  ray(from: V3, dir: V3) { return new this.api.Ray(from, dir); }
  get fixedOnly() { const F = this.api.QueryFilterFlags; return F.EXCLUDE_DYNAMIC | F.EXCLUDE_SENSORS; }
  get rapier() { return this.api; }
  vehicles() { return [this.player, ...this.npcs.map((n) => n.v)]; }
  isNight() { return nightAt(this.state.time); }
  boostPlayer() { this.player.boostCool = Math.max(this.player.boostCool, 8); this.player.boost = 1.6; }

  addThing(t: Omit<Thing, 'id' | 'y'>): Thing {
    const th: Thing = { ...t, id: this.ids++, y: this.terrain.height(t.x, t.z) };
    if (t.kind === 'stalled' || t.kind === 'wreck' || t.kind === 'wreckSmoke') {
      th.body = this.world.createRigidBody(this.api.RigidBodyDesc.fixed().setTranslation(t.x, th.y + 0.9, t.z).setRotation(yawQuat(t.yaw)));
      this.world.createCollider(this.api.ColliderDesc.cuboid(1, 0.8, 2).setFriction(0.1), th.body);
    }
    if (t.kind === 'bar' && t.look !== 'crown:open') { th.body = this.world.createRigidBody(this.api.RigidBodyDesc.fixed().setTranslation(t.x, th.y + 1.2, t.z).setRotation(yawQuat(t.yaw))); this.world.createCollider(this.api.ColliderDesc.cuboid(t.look ? PASS + 0.6 : 17, 4, 0.35).setFriction(0.2), th.body); }
    if (t.kind === 'tale' && t.name === 'stand:cart') this.wall(th, [[0, 1, -0.6, 1.1, 1, 1.85], [0, 1, 3.5, 0.5, 1.1, 1.5]]);
    if (t.kind === 'block') this.wall(th, [[0, 1.4, 0, 1.4, 1.5, 3.4]]);
    if (t.kind === 'fence') { th.body = this.world.createRigidBody(this.api.RigidBodyDesc.fixed()); for (const [a, b, c, d] of t.rails! as [number, number, number, number][]) { const x = (a + c) / 2, z = (b + d) / 2; this.world.createCollider(this.api.ColliderDesc.cuboid(0.25, 1.4, Math.hypot(c - a, d - b) / 2 + 0.2).setTranslation(x, this.terrain.height(x, z) + 1.2, z).setRotation(yawQuat(Math.atan2(c - a, d - b))).setFriction(0.1), th.body); } }
    if (t.kind === 'outpost') this.wall(th, POST_WALLS);
    this.things.push(th); return th;
  }
  /** Неподвижные ящики вещи: [вбок, вверх, вперёд, половины сторон]. */
  private wall(t: Thing, l: number[][]) { t.body = this.world.createRigidBody(this.api.RigidBodyDesc.fixed().setTranslation(t.x, t.y, t.z).setRotation(yawQuat(t.yaw))); for (const [x, y, z, a, b, c] of l as [number, number, number, number, number, number][]) this.world.createCollider(this.api.ColliderDesc.cuboid(a, b, c).setTranslation(x, y, z).setFriction(0.2), t.body); }
  removeThing(t: Thing) { t.used = true; if (t.body) { this.world.removeRigidBody(t.body); t.body = undefined; } this.things = this.things.filter((x) => x !== t); if (this.near === t) this.near = null; }
  private placePoi(id: PoiId) {
    const p = POIS[id], t = this.addThing({ kind: 'poi', x: p.x, z: p.z, yaw: 0, r: 15, label: p.name, poi: id });
    t.use = () => { if (Math.abs(this.player.speed) > 9) return this.note('Сначала притормозите'); this.quests.visit(id); };
  }
  private placePile() {
    const p = this.state.pile!;
    const t = this.addThing({ kind: 'pile', x: p.x, z: p.z, yaw: 0.4, r: 12, label: 'Потерянный груз', items: p.items });
    t.use = () => this.openLoot(t, 'Потерянный груз', 'Всё лежит там, где упало. Дорога честнее людей.');
  }

  // ---------- добыча ----------
  openLoot(thing: Thing, title: string, text: string) { this.loot = { title, text, items: thing.items ??= [], size: [9, 5], thing }; this.mode = 'loot'; this.prologue.seen('loot'); }
  /** Собирает набор предметов в сетку добычи. */
  bundle(ids: (ItemId | { id: ItemId; trim?: Trim })[]): Item[] { const out: Item[] = []; for (const k of ids) stow(out, [9, 5], { uid: this.state.nextId++, x: 0, y: 0, rot: 0, ...(typeof k === 'string' ? { id: k } : k) }); return out; }
  /** Объявляет редкую находку. */
  praise(i: { id: ItemId; trim?: Trim }) { const q = quality(i.trim); if (q > 1) this.note(ITEMS[i.id].kind === 'gun' ? `${CFG.arms.names[q]} орудие: ${itemName(i)}` : `Именная вещь: ${itemName(i)}`, 'good'); }
  /** Вещь со случайным свойством, орудие не хуже необычного. */
  odd(id: ItemId): { id: ItemId; trim?: Trim } { return ITEMS[id].kind === 'gun' ? this.arm(id as GunId, CFG.arms.gift) : { id, trim: rollGizmo(this.rng) }; }
  /** Орудие из добычи. Легендарные падают только с уровня `legend`, решение по отзыву, до него вместо них редкие. */
  arm(id: GunId, odds: number[], flaw = 0, cap = this.rank) { return rollArm(id, this.rng, gated(odds, this.state.level), this.state.found, flaw, cap); }
  /** Трофей с громадины, соперника или крепости: редкое, а если повезёт, легендарное. Сначала отдают именные орудия, которые игрок заслужил раньше срока. */
  prize(id: GunId): { id: ItemId; trim?: Trim } { const s = this.state, k = s.level >= CFG.arms.legend ? s.late.shift() : undefined; if (k && !s.found.includes(k)) { s.found.push(k); return { id: NAMED[k].item, trim: { named: k } }; } return this.arm(id, CFG.arms.boss, 0, Math.max(this.rank, stepOf(id))); }
  /** Ступень орудий в этой локации. */ private get rank() { return LANDS[this.terrain.land].step; }
  /** Орудие следующей ступени: его дают только громадины побережья и последняя крепость нагорья. */
  best(f: Fam): GunId { return models(f).filter((k) => stepOf(k) <= this.rank + 1).at(-1)!; }
  /** Модель того же семейства под стать выучке и локации. Слишком хорошие до поры не попадаются, а ракет на побережье нет вовсе. */
  model(f: Fam, tier: number, lv = Math.min(this.state.level, this.harsh.level[1]!)): GunId { const M = models(models(f).some((k) => stepOf(k) <= this.rank) ? f : 'cannon').filter((k) => stepOf(k) <= this.rank), C = CFG.arms.model[tier]!, r = this.rng.next(), i = r < C[1]! ? 2 : r < C[1]! + C[0]! ? 1 : 0; let k = Math.min(i, M.length - 1); while (k && WEAPONS[M[k]!].lvl > lv + 1) k--; return M[k]!; }
  /** Именная вещь: каждая встречается один раз. Второй раз вместо неё лежит вещь попроще. Именное орудие до уровня `legend` откладывают: его отдаст первый сильный враг после. */
  unique(id: NamedId): { id: ItemId; trim?: Trim } { const s = this.state, N = NAMED[id]; if (s.found.includes(id)) return N.item === 'charm' ? this.odd('gizmo') : this.prize(N.item as GunId); if (N.item !== 'charm' && s.level < CFG.arms.legend) { if (!s.late.includes(id)) s.late.push(id); return this.prize(N.item as GunId); } s.found.push(id); return { id: N.item, trim: { named: id } }; }
  /** Все именные вещи одного хозяина: соперника, базы или громадины. */
  spoils(from: string) { return keys(NAMED).filter((k) => NAMED[k].from === from).map((k) => this.unique(k)); }
  /** Засчитывает поступок и объявляет новую черту характера. */
  /** Включает и выключает черту целиком, вместе с плюсом и минусом. Только в городе: в бою их не переключают. */
  tame(t: TraitId) { const s = this.state; if (this.mode !== 'town' || !s.traits.includes(t)) return; s.muted = s.muted.includes(t) ? s.muted.filter((k) => k !== t) : [...s.muted, t]; this.refit(); this.emit({ type: 'save' }); }
  deed(id: string, n = 1) { const t = deed(this.state, id, n); if (!t) return; const T = TRAITS[t]; this.note(`Новая черта: «${T.name}». ${T.plus}. ${T.minus}.`, 'good'); this.emit({ type: 'sound', name: 'quest' }); this.refit(); }
  lootTake(uid: number, at?: Place): boolean {
    const l = this.loot, s = this.state; if (!l) return false;
    const it = l.items.find((i) => i.uid === uid); if (!moveItem(l.items, s.trunk, specOf(s).grid, uid, at)) return false;
    for (const c of s.contracts) if (c.id === it?.contract) c.lost = false;
    return true;
  }
  /** Выбросить лишнее, чтобы освободить место. Чужие ящики выбрасывать нельзя. */
  lootLeave(uid: number, at?: Place): boolean {
    const l = this.loot, it = this.state.trunk.find((i) => i.uid === uid); if (!l || !it || tied(it)) return false;
    return moveItem(this.state.trunk, l.items, l.size, uid, at);
  }
  /** Берёт всё, что поместится, сначала чужие ящики и дорогое. */
  lootAll() {
    const worth = (i: Item) => (tied(i) ? 1e3 : ITEMS[i.id].kind === 'gear' ? 200 : ITEMS[i.id].kind === 'gun' ? WEAPONS[i.id as GunId].price * CFG.arms.resale * trimWorth(i.trim) : ITEMS[i.id].price ?? GOODS[i.id as GoodId]?.base ?? 0) * qty(i) / area(i.id);
    for (const i of [...(this.loot?.items ?? [])].sort((a, b) => worth(b) - worth(a))) this.lootTake(i.uid);
  }
  closeLoot() {
    const l = this.loot; this.loot = null; this.mode = 'drive'; if (!l) return;
    if (!l.items.length) { if (l.thing.kind === 'pile') this.state.pile = null; this.removeThing(l.thing); }
    this.refit(); this.emit({ type: 'save' });
  }

  /** Точка впереди по дороге. off задаёт отступ от её оси. */
  spotAhead(distance: number, off: number): { x: number; z: number; yaw: number; dir: number } {
    const p = this.player, side = this.rng.chance(0.5) ? 1 : -1, n = this.terrain.nearestRoad(p.pos.x, p.pos.z, true), f = p.forward;
    if (n) {
      const pts = n.road.pts, a = pts[Math.max(0, n.i - 1)]!, b = pts[Math.min(pts.length - 1, n.i + 1)]!;
      let dir = (b.x - a.x) * f.x + (b.z - a.z) * f.z >= 0 ? 1 : -1;
      let i = n.i + dir * Math.round(distance / n.road.step);
      if (pts.length < 110) return this.clearSpot(p.pos.x + f.x * distance, p.pos.z + f.z * distance, Math.atan2(f.x, f.z), 1);
      if (i < 25 || i > pts.length - 26) { i = clamp(i, 26, pts.length - 27); if (Math.abs(i - n.i) < 16) { dir = -dir; i = clamp(n.i + dir * 30, 26, pts.length - 27); } }
      const q = pts[i]!, r = pts[i + dir]!, yaw = Math.atan2(r.x - q.x, r.z - q.z);
      return this.clearSpot(q.x + Math.cos(yaw) * off * side, q.z - Math.sin(yaw) * off * side, yaw, dir);
    }
    const yaw = Math.atan2(f.x, f.z) + this.rng.range(-0.5, 0.5);
    return this.clearSpot(p.pos.x + Math.sin(yaw) * distance, p.pos.z + Math.cos(yaw) * distance, yaw, 1);
  }
  /** Видит ли игрок машину в этой точке: угол камеры, потом три луча сквозь холмы, стены и стволы. */
  sees(p: { x: number; z: number }): boolean {
    const e = this.eye ?? { yaw: this.player.yaw, half: 0.85, far: 780 }, o = this.player.pos, d = dist2(p, o); if (d > e.far * this.weather.view) return false; if (d < 25) return true;
    // Камера висит позади машины, поэтому угол меряем от неё.
    const back = e.half < 3 ? 14 : 0, ex = o.x - Math.sin(e.yaw) * back, ez = o.z - Math.cos(e.yaw) * back, yaw = Math.atan2(p.x - ex, p.z - ez), far = Math.hypot(p.x - ex, p.z - ez); if (Math.abs(wrap(yaw - e.yaw)) > e.half + 5 / far) return false;
    if (e.half >= 3) return true;
    const from = { x: o.x, y: Math.max(o.y + 5, this.terrain.height(ex, ez) + 3), z: o.z }, y = this.terrain.height(p.x, p.z);
    for (const [side, up] of [[0, 2.4], [-1.8, 1.5], [1.8, 1.5]] as const) {
      const v = { x: p.x + Math.cos(yaw) * side - from.x, y: y + up - from.y, z: p.z - Math.sin(yaw) * side - from.z }, l = Math.hypot(v.x, v.y, v.z);
      if (!this.world.castRay(new this.api.Ray(from, { x: v.x / l, y: v.y / l, z: v.z / l }), l - 2.2, true, this.fixedOnly)) return true;
    }
    return false;
  }
  /** Точка в кольце вокруг (x, z), где машина появится незаметно: за стеной, за холмом или за спиной. */
  hide(x: number, z: number, r0: number, r1: number, tries = 30): { x: number; z: number; yaw: number; dir: number } | null {
    const p = this.player.pos, T = this.terrain;
    for (let k = 0; k < tries; k++) {
      const a = this.rng.range(0, 6.283), r = this.rng.range(r0, r1), q = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r }; if (dist2(q, p) < 45 || this.sees(q)) continue;
      const s = this.clearSpot(q.x, q.z, Math.atan2(p.x - q.x, p.z - q.z), 1), y = T.height(s.x, s.z);
      if (y < 0.4 || T.riverDist(s.x, s.z) < 9 || Math.max(Math.abs(T.height(s.x + 4, s.z) - y), Math.abs(T.height(s.x, s.z + 4) - y)) > 2 || dist2(s, p) < 45 || this.npcs.some((n) => dist2(n.v.pos, s) < 7) || this.sees(s)) continue;
      return s;
    }
    return null;
  }
  /** Точка дороги впереди, которую пока не видно. Меньше min и больше max метров не предлагает. */
  roadAhead(min: number, max: number): { x: number; z: number; yaw: number; dir: number; i: number; road: Road } | null {
    const p = this.player, n = this.terrain.nearestRoad(p.pos.x, p.pos.z, true); if (!n) return null;
    const pts = n.road.pts, a = pts[Math.max(0, n.i - 1)]!, b = pts[Math.min(pts.length - 1, n.i + 1)]!, dir = (b.x - a.x) * p.forward.x + (b.z - a.z) * p.forward.z >= 0 ? 1 : -1;
    for (let k = 0; k < 14; k++) {
      const i = n.i + dir * Math.round(this.rng.range(min, max) / n.road.step), q = pts[i], r = pts[i + dir]; if (!q || !r || i < 14 || i > pts.length - 15 || this.sees(q)) continue;
      return { x: q.x, z: q.z, yaw: Math.atan2(r.x - q.x, r.z - q.z), dir, i, road: n.road };
    }
    return null;
  }
  clearSpot(x: number, z: number, yaw: number, dir: number) {
    const T = this.terrain;
    for (let k = 0; k < 30; k++) {
      const a = k * 2.4, r = k * 1.8, px = clamp(x + Math.cos(a) * r, T.cx - T.half + (T.lay.sea ? 150 : 100), T.cx + T.half - 100), pz = clamp(z + Math.sin(a) * r, T.cz - T.half + 100, T.cz + T.half - 100);
      if (this.terrain.height(px, pz) > 0.4 && !this.terrain.props.some((q) => q.r > 0 && Math.hypot(q.x - px, q.z - pz) < q.r * q.s + 4.5)) return { x: px, z: pz, yaw, dir };
    }
    return { x, z, yaw, dir };
  }
  /** Насколько суровы бандиты этой локации: прочность, урон, броня, награда и как часто они встречаются. */
  /** Первые уровни: врагов в дороге меньше, пока игрок осваивается. */
  get early() { return this.state.level <= CFG.early.level && this.terrain.land === 'home'; }
  get harsh() { return CFG.grade.land[this.terrain.land]; }
  /** Выучка бандитов от 0 до 3. Одинакова по всей карте и зависит от жребия: новичка не трогают, у взятой крепости народ пожиже. */
  grade(at: { x: number; z: number }): number {
    const G = CFG.grade; if (this.state.level < G.green) return 0; const { share } = this.harsh; let r = this.rng.next(), k = 0; while (k < 3 && (r -= share[k]!) >= 0) k++;
    return Math.max(0, k - (this.forts.calm(at) ? 1 : 0));
  }
  /** Уровень бандита: такой же, как у игрока, или чуть выше, решение по отзыву. За предел локации не выходит, а новичку до уровня `green` попадаются только ровни. Без автолевелинга уровень случайный и от игрока не зависит. */
  foeLevel(tier: number): number { if (!this.state.rules.auto) return this.rng.int(...RULES.fixed[this.terrain.land]); const F = CFG.foe, [lo, hi] = this.harsh.level, own = this.state.level; return clamp(own + (own < CFG.grade.green ? 0 : F.over[tier]! + this.rng.int(0, F.jitter)), lo!, hi!); }
  /** Уровень именного врага: выше игрока на over, а предел локации ему можно превысить на столько же. */
  eliteLevel(over: number): number { const [lo, hi] = this.harsh.level; return clamp(this.state.level, lo!, hi!) + over; }
  /** Прочность врага: столько, чтобы обычное для этого уровня орудие подбило равного за `ttk.sec` секунд без поправки на цель, а каждый уровень разницы менял это время на 20 %. Подходящее орудие справляется в полтора раза быстрее, неподходящее дольше (`fitOf`). Слабым орудием бой дольше, но не больше чем в полтора раза. Тяжёлые машины крепче, именные враги держатся ещё дольше. */
  vigor(kind: VehicleKind, lv: number, armor: number, elite = false): number {
    const T = CFG.ttk, own = this.state.level, big = clamp(VEHICLES[kind].hp / VEHICLES.jackal.hp, 1, T.heavy), sec = elite ? T.elite[0]! + T.elite[1]! * big : T.sec * big, gap = Math.pow(T.step, lv - own);
    // Второе орудие прочности не прибавляет: стреляют они по очереди, а выгода в том, что под каждую цель есть своё. Считаем по сильнейшему.
    const v = active(this.state), guns = v.guns.flatMap((k, i) => (k ? [{ k, w: weaponOf(k, v.trims?.[i]) }] : [])), real = Math.max(0, ...guns.map(({ w }) => burst(w, armor))), most = elite ? sec * T.most : Math.min(T.limit, sec * T.most);
    const norm = T.norm[Math.min(own, T.norm.length) - 1]! * this.harsh.pair * (hardOf(kind) ? 1 : damage(T.gun, armor) / damage(T.gun, 1));
    // Врага своего уровня нельзя подбить меньше чем тремя попаданиями: иначе пушка кончала бы бой раньше, чем он начался.
    const shot = Math.max(0, ...guns.map(({ k, w }) => (damage(w.power, armor) * w.pellets * fitOf(k, kind)) / T.right)) * (own - lv <= T.near ? T.hits : 0);
    return Math.round(Math.max(shot, Math.min(norm * sec, Math.max(real, T.least) * most) * gap) * CFG.foe.buff.hp);
  }
  /** Во сколько раз уровень сверх начального для локации меняет число. */
  byLevel(lv: number, k: number): number { return 1 + k * Math.max(0, lv - this.harsh.level[0]!); }
  /** Выучка для орудия и его редкости: с уровнем попадаются вещи получше. */
  private rich(tier: number, lv: number): number { return Math.min(3, tier + Math.floor(lv / CFG.foe.rich)); }
  /** Орудие под стать машине и выучке. */
  private armOf(kind: VehicleKind, tier: number): Fam {
    const r = this.rng.next();
    if (kind === 'bull') return tier >= 1 && r < 0.25 ? 'harpoon' : tier >= 2 && r < 0.55 ? 'rocket' : 'cannon';
    if (tier >= 1 && this.rng.chance(0.1)) return 'flamer';
    if (kind === 'patrol') return tier >= 2 ? 'hmg' : 'mg';
    return tier === 0 ? 'mg' : tier === 1 ? (r < 0.3 ? 'shotgun' : 'mg') : tier === 2 ? (r < 0.35 ? 'hmg' : r < 0.65 ? 'shotgun' : 'mg') : r < 0.5 ? 'hmg' : r < 0.75 ? 'shotgun' : r < 0.9 ? 'rocket' : 'mg';
  }
  spawnNpc(kind: VehicleKind, faction: Faction, x: number, z: number, yaw: number, mood: Mood, orbit: number, o: { gun?: GunId; tough?: number; tier?: number; role?: Role; /** Именной враг: крепче обычного и выше игрока уровнем. */ elite?: boolean; /** Уровень, если его задаёт хозяин: вожак базы всегда выше игрока. */ level?: number } = {}): Npc {
    const war = faction === 'bandits' || mood === 'fight', tier = o.tier ?? (war ? this.grade({ x, z }) : 0), D = CFG.grade, F = CFG.foe, lv = !war ? 0 : o.level ? o.level : o.elite ? this.eliteLevel(F.elite.over[0]!) : this.foeLevel(tier), fine = this.rich(tier, lv), role = o.role ?? (kind === 'jackal' && war && this.rng.chance(0.25) ? 'ram' : ROLE[kind] ?? 'flank'), { st, spec } = assemble(kind, faction, tier, o.gun ?? this.model(role === 'far' ? (tier > 1 ? this.rng.pick(['hmg', 'rocket'] as const) : 'mg') : this.armOf(kind, tier), fine, lv || undefined), this.rng, role);
    const up = this.harsh; if (war) { spec.armor += up.armor + (o.elite ? F.elite.armor : 0) + (tier >= 3 ? 1 : 0); spec.hp = Math.round(this.vigor(kind, lv, spec.armor, o.elite) * (o.tough ?? 1)); } else spec.hp = Math.round(spec.hp * up.power); /* Мирные держатся под усиленным огнём столько же. */
    const n = this.addNpc(kind, faction, x, z, yaw, mood, { st, spec }); n.brain.orbit = orbit;
    if (war) n.v.frail = Math.min(1, spec.hp / VEHICLES[kind].hp);
    n.v.power = war ? D.power[tier]! * up.power * this.byLevel(lv, F.power) * F.buff.dmg : 1; n.brain.tier = tier; if (war) n.brain.level = lv; n.brain.role = role; if (st.gadget === 'smoke') n.brain.mines = 1; return n;
  }
  /** Ставит в мир готовую машину. */
  addNpc(kind: VehicleKind, faction: Faction, x: number, z: number, yaw: number, mood: Mood, { st, spec }: { st: VehicleState; spec: Spec }): Npc {
    st.kind = kind; st.hp = spec.hp; 
    const n: Npc = { v: new Vehicle(this.api, this.world, this.terrain, spec, st, faction, x, z, yaw), brain: newBrain(mood) }; n.v.cool[0] = 1.5; this.npcs.push(n); return n;
  }
  /** Убирает машину без взрыва и добычи. */
  drop(n: Npc) { this.npcs = this.npcs.filter((x) => x !== n); n.v.dead = true; n.v.free(); }
  hostiles() { return this.npcs.filter((n) => !n.v.ally && (n.v.faction === 'bandits' || n.brain.provoked) && n.brain.mood === 'fight' && dist2(n.v.pos, this.player.pos) < 170); }
  pickFoe(v: Vehicle): Vehicle | null {
    const near = (list: Npc[], k = 1) => { let b: Vehicle | null = null, d = 1e9; for (const n of list) { const e = dist2(v.pos, n.v.pos) * k; if (e < d) { d = e; b = n.v; } } return { b, d }; };
    if (v.ally) { const t = near(this.npcs.filter((n) => !n.v.ally && n.brain.mood === 'fight' && (n.brain.provoked || n.v.faction === 'bandits'))); return t.d < 260 ? t.b : null; }
    const me = this.npcs.find((n) => n.v === v)?.brain;
    // Два патруля воюют друг с другом и вас не трогают, пока вы не вмешались.
    if (me?.duel !== undefined) { const t = this.npcs.find((n) => n.v.id === me.duel && n.brain.mood === 'fight'); if (me.provoked) me.duel = undefined; else if (t && dist2(t.v.pos, v.pos) < 300) return t.v; else { me.duel = undefined; me.mood = 'travel'; return null; } }
    let best: Vehicle | null = v.faction !== 'bandits' || this.state.rep.bandits < 25 || me?.provoked ? this.player : null, d = best ? dist2(v.pos, best.pos) : 1e9;
    const pals = near(this.npcs.filter((n) => n.v.ally && n.brain.mood !== 'flee'), 0.8); if (pals.b && pals.d < d) { d = pals.d; best = pals.b; }
    if (me?.tag === 'convoy') { const t = near(this.npcs.filter((n) => n.v.faction === 'company' && n.brain.tag === 'convoy'), this.director.convoy?.joined ? 1 : 0.25); if (t.b && t.d < d) best = t.b; }
    // Кто уже ввязался в бой, держит вас в виду немного дольше.
    const far = best === this.player && v.faction === 'bandits' ? (me?.far ?? 0) > this.tick ? CFG.raid.far.sight : this.weather.reach * (me?.sure ? 1.5 : 1) : 260, ok = !!best && dist2(v.pos, best.pos) < far; if (me) me.sure = ok; return ok ? best : null;
  }
  /** Доля свободного пути по направлению, 1 означает, что преграды нет. */
  obstacle(v: Vehicle, yaw: number, reach: number, off = 0, low = false): number {
    const from = { x: v.pos.x + Math.cos(yaw) * off, y: v.pos.y + 0.5, z: v.pos.z - Math.sin(yaw) * off }, dir = { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) };
    // Водитель смотрит вдоль земли: иначе луч проходит над пнём, бревном и валуном, а на склоне уходит в небо.
    if (low) { const T = this.terrain, h = T.height(from.x, from.z); from.y = Math.min(from.y, h + 0.8); dir.y = clamp((T.height(from.x + dir.x * reach, from.z + dir.z * reach) + 0.8 - from.y) / reach, -0.5, 0.5); }
    const h = this.world.castRayAndGetNormal(new this.api.Ray(from, dir), reach, true, this.api.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, v.body);
    // Пологий подъём впереди не препятствие.
    return h && h.normal.y < 0.6 && h.collider.parent()?.handle !== this.player.body.handle ? h.timeOfImpact / reach : 1;
  }

  // ---------- шаг ----------
  step(c: Controls) {
    if (this.mode !== 'drive' || this.leaving) return;
    const s = this.state, p = this.player, v = p.state; this.tick++;
    this.clock();
    if (this.mode !== 'drive') return;
    const powered = v.fuel > 0; if (this.fixing !== null) c = this.mend(c);
    if (has(s, 'nurse') && p.fire <= 0 && v.hp < p.spec.hp * 0.6 && this.tick % 30 === 0 && !this.hostiles().length) v.hp = Math.min(p.spec.hp * 0.6, v.hp + p.spec.hp * 0.004);
    p.drive(c, DT, this.terrain, powered);
    this.burnFuel(c, powered);
    this.sight.step(DT); const held = this.sight.lock; if (held) c = { ...c, aim: this.sight.lead(held, p.pos, WEAPONS[p.state.guns.find(Boolean) ?? FIRST].speed) }; else if (c.pad) c = { ...c, aim: this.sight.ease(c.aim) };
    this.aim = c.aim; this.eye = c.eye ?? null;
    p.aimAt(c.aim, DT); this.guns_(p, c);
    // Ускоритель не тратят впустую: на тормозе и на пустом баке он молчит.
    if (c.device && !(v.gadget === 'boost' && (c.throttle < 0 || c.handbrake || !powered))) this.field.use(p);
    for (const n of this.npcs) {
      if (n.v.dead) continue;
      const k = n.brain.tag === 'wasp' ? idle() : n.brain.giant ? this.giants.think(n) : think(this, n.v, n.brain, DT);
      n.v.drive(k, DT, this.terrain, true);
      n.v.aimAt(k.fire || n.v.state.guns.length ? k.aim : n.v.toWorld({ x: 0, y: 0, z: 9 }), DT);
      this.guns_(n.v, k);
      if (k.device && n.v.mineCool <= 0) { n.brain.mines--; this.field.use(n.v, 2.4); }
    }
    this.giants.step(); this.brittle.step();
    this.world.step();
    // Удар одной машины может уничтожить другую из этого же списка: ворота, турель, громадину.
    for (const w of [p, ...this.npcs.map((n) => n.v)]) if (!w.dead) this.impact(w, w.sync(DT));
    for (const w of this.vehicles()) this.smoulder(w);
    this.cliff.step(); this.stepZone(); this.moveShots(); this.stepMines(); this.field.step();
    if (this.prologue.on) this.prologue.step(c, DT); else if (this.bandits) { this.traffic.step(DT); this.director.step(DT); this.forts.step(); this.camps.step(); this.rivals.step(DT); }
    this.guard.step(DT); this.talk.ride(DT); this.crew.step(DT); this.weather.step(DT); this.tales.step(DT); this.wilds.step(); if (this.bandits && !this.prologue.on) this.allies.step(DT);
    if (this.mode === 'drive') this.quests.step(DT);
    this.cleanup(); this.look();
    this.stuck = Math.abs(c.throttle) > 0.3 && powered && Math.abs(p.speed) < 1.2 ? this.stuck + DT : Math.abs(p.speed) > 3 || this.mode !== 'drive' ? 0 : this.stuck;
    if (p.state.hp <= 0 && !this.spared && has(s, 'last')) { this.spared = true; p.state.hp = p.spec.hp * 0.2; p.fire = 0; this.note('Последняя заклёпка держит. Второго раза в этом рейсе не будет.', 'bad'); }
    if (p.state.hp <= 0) this.lose();
    if ((this.saveIn -= DT) <= 0) { this.saveIn = 15; this.emit({ type: 'save' }); }
    s.pos = { x: p.pos.x, z: p.pos.z, yaw: p.yaw };
  }
  private clock() {
    const s = this.state; s.stats.seconds += DT; s.time += DT / CFG.daySeconds;
    for (const k of s.contracts) if (k.type === 'express' && k.timeLeft! > 0) { k.timeLeft! -= DT; if (k.timeLeft! <= 0) this.note('Срочный пакет опоздал. Заплатят половину.', 'bad'); }
    if (s.pile && (s.pile.hours -= (DT / CFG.daySeconds) * 24) <= 0) {
      dropPile(s);
      const t = this.things.find((x) => x.kind === 'pile'); if (t) this.removeThing(t);
      this.note('Потерянный груз кто-то уже подобрал.', 'bad');
    }
    if (s.time >= 1) {
      s.time -= 1; newDay(s);
      this.refreshOffers();
    }
  }
  /** Переждать в городе до темноты или до утра. */
  rest() { this.pass(nightAt(this.state.time) ? 0.27 : 0.85); }
  /** Сцена идёт в свой час: если он только что наступил, часы не трогаем, иначе переводим их через затемнение. */
  until(hour: number) { const t = this.state.time; if (t >= hour - 0.02 && t < hour + 0.14) return; this.pass(hour); this.emit({ type: 'fall' }); }
  private pass(to: number) {
    const s = this.state, d = to > s.time ? to - s.time : to + 1 - s.time; s.time += d; s.skyLeft -= d * CFG.daySeconds; if (s.pile && (s.pile.hours -= d * 24) <= 0) { dropPile(s); const t = this.things.find((x) => x.kind === 'pile'); if (t) this.removeThing(t); }
    if (s.time >= 1) { s.time -= 1; newDay(s); this.refreshOffers(); } while (s.skyLeft <= 0) { const left = s.skyLeft; this.weather.set(this.rng.pick(['clear', 'clear', 'rain', 'fog'] as const)); s.skyLeft += left; }
    this.weather.settle(); this.emit({ type: 'save' });
  }
  refreshOffers() {
    const s = this.state; if (s.offersDay === s.day) return;
    s.offersDay = s.day; turnPage(s, this.rng); if (s.coast === 'new') { /* Контрактов на новом побережье пока нет. */ s.jobs = {}; this.crates.fill(); return; } for (const t of keys(TOWNS)) s.offers[t] = makeOffers(s, t, this.rng);
    for (const c of keys(CHARS)) s.jobs[c] = makeJob(s, c, this.rng);
    this.crates.fill();
  }
  /** Буксир ставит машину на дорогу у заправки. */
  private towTo(p: { x: number; z: number; name: string }) {
    const n = this.terrain.nearestRoad(p.x, p.z, true)!, a = n.road.pts[clamp(n.i, 3, n.road.pts.length - 4)]!, b = n.road.pts[clamp(n.i, 3, n.road.pts.length - 4) + 1]!; this.clearField(); this.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), this.terrain); this.state.pos = { x: a.x, z: a.z, yaw: this.player.yaw }; this.note(`Буксир привёз вас: ${p.name}`, 'good'); this.emit({ type: 'save' });
  }
  private burnFuel(c: Controls, powered: boolean) {
    const s = this.state, v = this.player.state;
    if (!powered) {
      if (!this.emptyWarned && Math.abs(this.player.speed) < 1.5) {
        this.emptyWarned = true; const F = CFG.fuel, tow = towPrice(s), at = this.pumpAt(this.player.pos);
        this.ask({ title: 'Бак пуст', speaker: 'Дорога', face: 'none', text: 'Топливо кончилось, машина встала. Буксир довезёт вас до ближайшей заправки и зальёт часть бака.', options: [
          { label: 'Вызвать буксир', hint: s.money >= tow ? `${tow} $, ${Math.round(F.tow * 100)} % бака` : s.money ? `Возьмут ${s.money} $, больше у вас нет` : 'Денег нет, довезут бесплатно', run: () => { s.money -= Math.min(s.money, tow); v.fuel = Math.max(v.fuel, this.player.spec.tank * F.tow); this.emptyWarned = this.lowFuel = false; this.towTo(at); } },
          { label: 'Слить остатки из котла', hint: '3 литра, −30 прочности', disabled: v.hp <= 40, run: () => { v.hp -= 30; v.fuel = 3; this.emptyWarned = false; } },
        ] });
      }
      return;
    }
    if (!this.lowFuel && !this.prologue.on && v.fuel < this.player.spec.tank * CFG.fuel.low) { this.lowFuel = true; const p = this.pumpAt(this.player.pos); this.note(`Топлива мало. Ближайшая заправка: ${p.name}, ${Math.round(dist2(p, this.player.pos) / 10) * 10} м`, 'bad'); } else if (this.lowFuel && v.fuel > this.player.spec.tank * (CFG.fuel.low + 0.1)) this.lowFuel = false;
    const sp = this.player.spec, km = Math.abs(this.player.speed) * DT / 1000, load = this.player.mass / sp.mass;
    const work = 0.35 + 0.65 * Math.abs(c.throttle), fast = Math.abs(this.player.speed) * 3.6 / sp.vmax, rush = this.player.boost > 0 ? Math.max(1, fast) : 1; // На ускорителе топливо уходит ещё и во столько раз быстрее, во сколько выросла скорость.
    v.fuel = Math.max(0, v.fuel - (km * sp.burn * load * work * tempo(fast) * rush + DT * 0.0035) * (s.leak ? 3 : 1) * (this.prologue.on ? 1 : rule(s, 'burn')));
  }

  // ---------- бой ----------
  /** Сколько выстрелов в магазине игрока и сколько секунд он его меняет. */
  magazine(w: Weapon) { return Math.round(w.mag * (has(this.state, 'cool') ? 1.25 : 1)); }
  /** Игрок меняет магазины сам, не дожидаясь последнего патрона. */
  swapNow() {
    if (this.mode !== 'drive') return; const v = this.player; let any = false;
    v.state.guns.forEach((id, i) => { if (!id) return; const w = weaponOf(id, v.state.trims?.[i]); if (w.mag && v.spent[i]! > 0 && !v.swap[i]) { v.swap[i] = this.reload(w); any = true; } });
    if (any) this.emit({ type: 'sound', name: 'jam' });
  }
  reload(w: Weapon) { return (w.load * (has(this.state, 'frugal') ? 0.7 : 1)) / (1 + trait(this.state, 'reload')); }
  /** Стрелок один, поэтому орудия игрока бьют по очереди: стреляет то, чью кнопку нажали последней, а на переход нужно `ttk.turn` секунд. Зато пока одно заряжают, можно бить из другого. */
  private pick_(v: Vehicle, c: Controls) {
    const h = this.hand, now = [c.fire, c.fire2], had = h.held; h.wait = Math.max(0, h.wait - DT); h.held = now;
    let to = h.at; if (now[0] && !had[0]) to = 0; if (now[1] && !had[1]) to = 1; if (!now[to] && now[1 - to]) to = 1 - to;
    if (to === h.at || !v.state.guns[to]) return; h.at = to; h.wait = h.fired > 0 ? CFG.ttk.turn : 0;
  }
  private guns_(v: Vehicle, c: Controls) {
    if (v === this.player) { this.hand.fired = Math.max(0, this.hand.fired - DT); this.pick_(v, c); }
    v.mineCool = Math.max(0, v.mineCool - DT);
    for (let i = 0; i < v.state.guns.length; i++) {
      v.cool[i] = Math.max(0, (v.cool[i] ?? 0) - DT); if (v.swap[i]! > 0 && (v.swap[i]! -= DT) <= 0) { v.swap[i] = 0; v.spent[i] = 0; if (v === this.player) this.emit({ type: 'sound', name: 'ready' }); }
      const gun = v.state.guns[i], mine = v === this.player; if (!gun) continue; const fam = famOf(gun);
      const w = weaponOf(gun, v.state.trims?.[i]), slow = w.wait > 0, P = (id: string) => mine && has(this.state, id), mag = mine && w.mag ? this.magazine(w) : 0;
      // Магазины есть только у игрока: бандиты и так стреляют очередями с передышкой. Молчащее орудие заряжают без команды.
      if (mag && !v.swap[i]) { v.hush[i] = (v.hush[i] ?? 0) + DT; if (v.spent[i]! > 0 && v.hush[i]! > this.reload(w) + 0.8) v.spent[i] = 0; }
      if (!(mine && i ? c.fire2 : c.fire) || (mine && (this.hand.at !== i || this.hand.wait > 0)) || v.cool[i]! > 0) continue; // У водителей под управлением ИИ один спуск на все орудия.
      if (v.state.parts.gun <= 0.12) { if (mine && this.tick % 60 === 0) this.note('Орудие разбито. Почините его: остановитесь и нажмите [Q], или гараж в городе.', 'bad'); continue; }
      if (v.swap[i]! > 0) continue;
      if (fam === 'harpoon' && this.field.release(v)) { v.cool[i] = 1.2; continue; }
      const off = v.off(c.aim, i); if (slow && mine && off > w.wait) continue; // Тяжёлое орудие ждёт, пока башня довернётся.
      v.cool[i] = (w.interval * (mag ? 1 : (P('cool') ? 0.92 : 1) * (P('frugal') ? 0.9 : 1)) * (P('volley') && v.state.guns.filter(Boolean).length > 1 ? 0.85 : 1)) / (0.5 + 0.5 * v.state.parts.gun) / (mine ? 1 + trait(this.state, 'reload') : 1);
      if (mine) this.hand.fired = CFG.ttk.turn;
      if (mag) { v.hush[i] = 0; if (++v.spent[i]! >= mag) { v.swap[i] = this.reload(w); this.emit({ type: 'sound', name: 'jam' }); } }
      const pos = v.muzzle(i), m = v.gunMount(i), turn = v.swing[i] ?? 0, sure = mine && off < 0.2 && fam !== 'flamer' ? this.sight.shot(pos, w) : null, f = sure ?? (v.mounts ? c.aim : v.toWorld({ x: m.x + Math.sin(turn) * 30, y: m.y, z: m.z + Math.cos(turn) * 30 }));
      const to = sure ?? c.aim, flat = Math.max(3, dist2(pos, to)), long = !mine && v.rail && flat > usual(w), stray = long && !this.rng.chance(CFG.raid.far.hit), reach = Math.max(w.range * (P('far') ? 1.22 : 1), long ? flat * 1.15 : 0), g = fam === 'flamer' ? 0 : this.sag(pos, reach, w.speed), rise = clamp((to.y - pos.y) / flat, -0.6, 0.4), dy = rise + (g * Math.min(flat, reach) * (1 + rise * rise)) / (2 * w.speed * w.speed), wide = w.spread * (sure && w.pellets < 2 ? CFG.lock.spread : 1) * (mine ? 1.2 : w.pellets > 1 ? 1.4   : slow ? 2.5 : 3);
      // Огневая точка базы достаёт дальше обычного, но там каждый второй выстрел идёт мимо, решение по отзыву.
      const skew = stray ? Math.atan(this.rng.range(CFG.raid.far.miss[0]!, CFG.raid.far.miss[1]!) / flat) * (this.rng.chance(0.5) ? 1 : -1) : 0, wander = long ? Math.min(wide, 0.7 / flat) : wide;
      let first: V3 | null = null; const luck: Shot['luck'] = {};
      for (let n = 0; n < w.pellets; n++) {
        const yaw = Math.atan2(f.x - pos.x, f.z - pos.z) + skew + (this.rng.next() + this.rng.next() - 1) * wander, up = dy + (w.pellets > 1 ? (this.rng.next() - 0.5) * w.spread * 0.7 : 0), k = 1 / Math.hypot(1, up), dir = { x: Math.sin(yaw) * k, y: up * k, z: Math.cos(yaw) * k };
        if (mine) this.weather.shot = this.tick;
        this.shots.push({ id: this.ids++, gun, pos, prev: pos, vel: { x: dir.x * w.speed, y: dir.y * w.speed, z: dir.z * w.speed }, left: reach / w.speed, g, luck, fire: 1 + (w.fire ?? 0), tear: 1 + (w.tear ?? 0), owner: v, power: (mine || v.ally ? w.power : w.foe ?? w.power) * v.power * (mine ? (P('heavy') && slow ? 1.15 : 1) * (1 + trait(this.state, 'dmg')) : fam === 'mg' ? 1 : 0.68), partMul: w.partMul * (P('parts') ? 1.4 : 1) * (mine ? 1 + trait(this.state, 'parts') : 1) });
        first ??= dir;
      }
      this.emit({ type: 'shot', gun, pos, dir: first!, own: mine });
      if (w.kick) v.body.applyImpulse({ x: -first!.x * w.kick, y: 0, z: -first!.z * w.kick }, true);
    }
  }
  /** Взрыв ракеты или мины: чем ближе, тем больнее. Своих союзников не задевает. */
  blast(at: V3, power: number, radius: number, owner: Vehicle, partMul: number, cause: 'shot' | 'mine', skip: Vehicle | null = null) {
    for (const m of this.mines) if (dist2(m.pos, at) < radius * 0.6) m.lit ??= owner;
    this.emit({ type: 'boom', pos: at, size: radius / 6.5 });
    for (const v of this.vehicles()) {
      const d = dist2(v.pos, at); if (v === skip || v.dead || d > radius + v.half[2] * (v.rail ? 0.8 : 0.4) || (v !== owner && this.friendly(owner, v))) continue;
      const l = v.toLocal(at), side: Side = Math.abs(l.x / v.half[0]) > Math.abs(l.z / v.half[2]) ? 'side' : l.z > 0 ? 'front' : 'rear', k = 1 - 0.6 * Math.min(1, d / radius);
      this.wound(v, power * k * (v === owner && cause === 'shot' ? 0.25 : v.feel && cause === 'mine' ? 0.5 : 1), side, { x: l.x, y: -0.4, z: l.z }, partMul, owner, v.pos, cause);
      if (!v.dead) v.body.applyImpulse({ x: 0, y: v.mass * 2.2 * k, z: 0 }, true);
    }
  }
  private friendly(a: Vehicle, b: Vehicle) { const mine = (v: Vehicle) => v === this.player || v.ally; return (mine(a) && mine(b)) || (a.faction === b.faction && !mine(a) && !mine(b)); }
  /** Падение снаряда: пущенный ровно, он касается земли как раз на дальности орудия. Наводка этот спуск учитывает, поэтому в точку прицела он приходит точно. */
  private sag(from: V3, reach: number, speed: number) { const t = reach / speed; return (2 * clamp(from.y - this.terrain.height(from.x, from.z), 1.4, 4)) / (t * t); }
  private moveShots() {
    const all = [this.player, ...this.npcs.map((n) => n.v)];
    this.shots = this.shots.filter((b) => {
      // За пределом дальности снаряд теряет силу и круто идёт к земле, даже если стреляли в небо.
      const g = b.g * (b.left > 0 ? 1 : 8); if (b.left <= 0 && b.g) { b.vel.x *= 0.985; b.vel.z *= 0.985; } b.vel.y -= g * DT;
      const to = { x: b.pos.x + b.vel.x * DT, y: b.pos.y + (b.vel.y + (g * DT) / 2) * DT, z: b.pos.z + b.vel.z * DT }, sp = Math.hypot(b.vel.x, b.vel.y, b.vel.z);
      let best = 1.01, target: Vehicle | null = null, hit: ReturnType<Vehicle['segment']> = null;
      for (const v of all) {
        if (v === b.owner || v.dead || this.friendly(b.owner, v) || dist2(v.pos, b.pos) > 6 + v.half[2]) continue;
        const h = v.segment(b.pos, to); if (h && h.t < best) { best = h.t; target = v; hit = h; }
      }
      if (this.guard.blocks(b.pos)) { this.emit({ type: 'dirt', pos: b.pos, big: false }); return false; }
      const ray = this.world.castRay(new this.api.Ray(b.pos, { x: b.vel.x / sp, y: b.vel.y / sp, z: b.vel.z / sp }), sp * DT, true, this.fixedOnly);
      // Заборчик пуля ломает и летит дальше.
      const thin = this.world.castRay(new this.api.Ray(b.pos, { x: b.vel.x / sp, y: b.vel.y / sp, z: b.vel.z / sp }), Math.min(ray?.timeOfImpact ?? 1e9, sp * DT * Math.min(1, best)), true, this.api.QueryFilterFlags.EXCLUDE_DYNAMIC | this.api.QueryFilterFlags.EXCLUDE_SOLIDS); if (thin) this.brittle.shot(thin.collider.handle, b.owner, b.vel);
      const end = Math.min(best, ray ? ray.timeOfImpact / (sp * DT) : 1, 1), mine = this.mines.find((m) => near(b.pos, to, m.pos, end) < CFG.mineHit);
      if (mine && !(target && best <= end)) { mine.lit = b.owner; if (famOf(b.gun) === 'flamer') this.field.spark(mine.pos); return false; }
      if (ray && ray.timeOfImpact / (sp * DT) < best) {
        const t = ray.timeOfImpact, at = { x: b.pos.x + b.vel.x / sp * t, y: b.pos.y + b.vel.y / sp * t, z: b.pos.z + b.vel.z / sp * t }, R = WEAPONS[b.gun].blast; const fam = famOf(b.gun); if (fam !== 'flamer') this.emit({ type: 'dirt', pos: at, big: fam === 'cannon' || R > 0 }); if (R) this.blast(at, b.power, R, b.owner, b.partMul, 'shot'); if (fam === 'flamer') this.field.spark(at); this.brittle.shot(ray.collider.handle, b.owner, b.vel); return false;
      }
      if (target && hit) {
        const pos = { x: b.pos.x + (to.x - b.pos.x) * best, y: b.pos.y + (to.y - b.pos.y) * best, z: b.pos.z + (to.z - b.pos.z) * best };
        this.wound(target, b.power * (b.owner === this.player && has(this.state, 'close') && dist2(b.owner.pos, target.pos) < 20 ? 1.2 : 1), hit.side, hit.l, b.partMul, b.owner, pos, 'shot', b);
        const R = WEAPONS[b.gun].blast; if (R) this.blast(pos, b.power * 0.6, R, b.owner, b.partMul, 'shot', target);
        const fam = famOf(b.gun); if (fam === 'flamer') { this.ignite(target, Math.min(7, target.fire + 0.7), b.owner, b.fire); this.field.spark(target.pos); }
        if (fam === 'harpoon' && !target.dead && !target.cover) { this.field.hook(b.owner, target, b.tear); return false; }
        if (WEAPONS[b.gun].wait && !target.dead && !target.cover) target.body.applyImpulse({ x: b.vel.x * b.power * 0.4, y: 0, z: b.vel.z * b.power * 0.4 }, true);
        return false;
      }
      b.prev = b.pos; b.pos = to; return (b.left -= DT) > (b.g ? -4 : 0);
    });
  }
  /** Настройки сложности: насколько сильнее или слабее бьют враги по игроку и игрок по остальным. Свои аварии и столкновения с мирными не меняются. */
  private might(v: Vehicle, by: Vehicle | null, cause: 'shot' | 'mine' | 'crash' | 'fire'): number {
    if (!by || v === by) return 1; if (by === this.player) return rule(this.state, 'deal'); if (v !== this.player) return 1;
    return cause !== 'crash' || by.faction === 'bandits' || this.npcs.some((n) => n.v === by && n.brain.mood === 'fight') ? rule(this.state, 'harm') : 1;
  }
  /** Попадание. Детали бьются только у машин: у ворот, турелей и громадин их нет. */
  wound(v: Vehicle, power: number, side: Side, l: V3, partMul: number, by: Vehicle | null, pos: V3, cause: 'shot' | 'mine' | 'crash' = 'shot', shot?: Shot) {
    if (v.dead) return; if (v.cover) { const n = this.npcs.find((x) => x.v === v); if (n?.brain.fort !== undefined && (by === this.player || by?.ally)) this.forts.struck(n, by); return; }
    const mine = by === this.player && v !== by, zone = mine && cause === 'shot' && !v.segs && !v.rail ? aimedPart(side, l.x, l.y, l.z, v.half) : null, bang = !!shot && this.bursts(v, shot, side, l), crit = !bang && (zone === 'engine' || zone === 'gun');
    // Орудие игрока сильнее по своей цели и слабее по чужой, решение по отзыву.
    const aim = mine && shot && !v.segs && !SCENERY.includes(v.state.kind) ? suits(shot.gun, v.state.kind) : null, fit = aim === null ? 1 : fitOf(shot!.gun, v.state.kind); if (aim === false) this.lesson(v);
    const might = this.might(v, by, cause), raw = might * damage(power, v.spec.armor * (1 - (cause === 'crash' ? 0 : by?.pierce ?? 0)), v === this.player ? CFG.bite : undefined) * (cause === 'crash' ? v.frail : 1) * (bang ? CFG.burst.dmg : crit ? CFG.crit : 1) * fit, dmg = v.segs ? this.giants.hit(v, raw, l, by, pos) : raw, part = v.segs || v.rail ? null : mine && cause === 'shot' ? zone : hitPart(side, l.x, l.y, l.z, v.half, this.rng);
    if (!v.segs) v.state.hp -= dmg;
    let broke: string | undefined;
    if (part) {
      const before = v.state.parts[part]; v.state.parts[part] = Math.max(0, before - partDamage(dmg, v.spec.hp, partMul) / (part === 'wheelL' || part === 'wheelR' ? WHEELS[v.state.wheels].tough * v.wheelTough : 1) / v.partTough);
      if (part === 'engine' && ENGINES[v.state.engine].fire && v.state.parts.engine < 0.55 && this.rng.chance(by === this.player && has(this.state, 'pyro') ? 0.6 : 0.3)) this.ignite(v, 5, by);
      if (before >= 0.4 && v.state.parts[part] < 0.4) broke = { engine: 'Двигатель', wheelL: 'Левое колесо', wheelR: 'Правое колесо', gun: 'Орудие' }[part];
    }
    this.emit({ type: 'hit', pos, dmg, side, weak: aim === false || dmg < power * might * 0.45, fit: aim === true, mine: by === this.player, part: broke, crit: bang ? 'взрыв бака' : crit ? zone === 'engine' ? 'двигатель' : 'орудие' : undefined, own: v === this.player, cause, who: v, at: l });
    if (v === this.player) { if (this.fixing !== null) this.dropFix('Починка сорвалась: в вас попали'); this.lastDamage = { side, t: 0.8 }; if (broke) this.note(`Повреждено: ${broke.toLowerCase()}`, 'bad'); this.pierced(dmg); }
    else if (by === this.player && !this.quests.tamed(v)) {
      const n = this.npcs.find((x) => x.v === v);
      // Авария или случайная пуля ещё не война: мирные злятся после заметного урона огнём.
      if (n && !n.brain.provoked && (v.faction === 'bandits' ? cause !== 'crash' || dmg > 24 : cause !== 'crash')) {
        n.brain.grudge = (n.brain.grudge ?? 0) + dmg;
        if (v.faction !== 'bandits' && n.brain.grudge < 30 && v.state.hp > 0) { this.traffic.shout(n, 'shot'); return; }
        n.brain.provoked = true;
        if (v.faction !== 'bandits') {
          const f = v.faction === 'civil' ? 'company' : v.faction as 'company'; changeRep(this.state, f, v.faction === 'civil' ? -6 : -12); this.traffic.shout(n, 'shot');
          this.note(`${v.faction === 'civil' ? 'Вы стреляете по мирным. Компания' : FACTIONS[f].short}: репутация ${v.faction === 'civil' ? -6 : -12}`, 'bad'); n.brain.mood = v.state.guns.length ? 'fight' : 'flee';
        } else if (n.brain.mood === 'surrender') { n.brain.mood = 'fight'; v.surrendered = false; }
      }
    }
    if (v !== this.player && !v.dead) { const n = this.npcs.find((x) => x.v === v); if (n?.brain.fort !== undefined && (by === this.player || by?.ally)) { if (cause === 'crash') this.forts.raise(n.brain.fort); else this.forts.struck(n, by); } if (n?.brain.rival && by === this.player) this.rivals.hurt(n); }
    if (v.state.hp <= 0 && v !== this.player) this.kill(v, by);
  }
  /** Одна подсказка за игру: чем бить такую цель. */
  private lesson(v: Vehicle) { const hard = hardOf(v.state.kind), m = hard ? 'seen:hard' : 'seen:light', l = this.state.marks; if (v.faction !== 'bandits' || this.prologue.on || l.includes(m)) return; l.push(m); this.note(hard ? 'Это бронированная машина, у имени щит. Пушка, ракета или гарпун подобьют её вдвое быстрее' : 'Это лёгкая машина, у имени колесо. Пулемёт, дробовик или огнемёт подобьют её вдвое быстрее'); }
  /** Навесной бак: попадание в него с вероятностью от 25 % у скорострельного орудия до 50 % у медленного бьёт впятеро сильнее, решение по отзыву. Больше нигде в бою случайных критов нет. */
  private bursts(v: Vehicle, b: Shot, side: Side, l: V3): boolean {
    if (v.state.kit !== 'tank' || v.rail || v.segs || !tankHit(side, l.x, l.y, l.z, v.half, heavy(v.state.frame ?? v.state.kind))) return false;
    const B = CFG.burst, w = WEAPONS[b.gun], k = clamp((w.interval - B.gap[0]!) / (B.gap[1]! - B.gap[0]!), 0, 1), bang = (b.luck.bang ??= this.rng.chance(lerp(B.chance[0]!, B.chance[1]!, k)));
    if (bang) this.emit({ type: 'boom', pos: v.toWorld(l), size: 0.7 }); return bang;
  }
  /** Сильный удар или попадание изредка пробивает бак. До починки топливо уходит втрое быстрее. */
  private pierced(dmg: number) { const L = CFG.leak, s = this.state; if (s.leak || this.prologue.on || dmg < this.player.spec.hp * L.hit || !this.rng.chance(L.chance)) return; s.leak = true; this.note('Бак пробит, топливо уходит втрое быстрее. Остановитесь и почините машину: [Q]', 'bad'); }
  /** Отказ от контракта: груз возвращают, а тот, кто его дал, это запомнит. */
  quit(id: number) {
    const s = this.state, c = s.contracts.find((k) => k.id === id); if (!c) return; const who = c.faction ?? 'company';
    s.contracts = s.contracts.filter((k) => k !== c); s.trunk = s.trunk.filter((i) => i.contract !== id); if (s.track === `c:${id}`) s.track = null;
    if (s.pile) { for (let i = s.pile.items.length - 1; i >= 0; i--) if (s.pile.items[i]!.contract === id) s.pile.items.splice(i, 1); if (!s.pile.items.length) { const p = s.pile; s.pile = null; const t = this.things.find((k) => k.kind === 'pile' && dist2(k, p) < 3); if (t) this.removeThing(t); } }
    changeRep(s, who, CFG.quit.rep); this.refit(); this.note(`${c.title}: вы отказались. ${FACTIONS[who].short}: репутация −${-CFG.quit.rep}`, 'bad'); this.emit({ type: 'save' });
  }
  /** Поджигает машину. Вода тушит, ремонт на стоянке тоже. */
  ignite(v: Vehicle, sec: number, by: Vehicle | null, mul = 1) { if (v.dead || v.cover || v.surface === 'water') return; if (v.fire <= 0 && v === this.player) this.note('Горим! Вода или починка на месте потушат.', 'bad'); v.fire = Math.max(v.fire, sec); if (by) { v.arson = by; v.burnMul = by === this.player ? mul * (has(this.state, 'pyro') ? 1.6 : 1) * (1 + trait(this.state, 'fire')) : mul; } }
  private smoulder(v: Vehicle) {
    if (v.fire <= 0) return; v.fire = v.surface === 'water' ? 0 : v.fire - DT; if (v.dead || this.tick % 30) return;
    // Огню всё равно, какая броня.
    v.state.hp -= (v.spec.hp * 0.012 + 2) * v.burnMul * this.might(v, v.arson, 'fire'); if (v.state.hp <= 0 && v !== this.player) this.kill(v, v.arson && !this.npcs.some((n) => n.v === v.arson) && v.arson !== this.player ? null : v.arson);
  }
  layMine(v: Vehicle, pos: V3) { this.mines.push({ id: this.ids++, pos, arm: 0.9, owner: v }); this.emit({ type: 'sound', name: 'mine' }); }
  private stepMines() {
    const all = [this.player, ...this.npcs.map((n) => n.v)];
    this.mines = this.mines.filter((m) => {
      m.arm -= DT; if (m.arm < -45) return false;
      // Подорванная мина бьёт от имени стрелка: враг рядом со своей миной тоже пострадает.
      if (m.arm > 0 && !m.lit) return true;
      if (!m.lit && !all.some((v) => !v.dead && !this.friendly(m.owner, v) && dist2(v.pos, m.pos) < 3.1 + v.half[2] * 0.3)) return true;
      const w = WEAPONS.mine; this.blast(m.pos, w.power * (m.owner === this.player ? 1 : 0.6 * m.owner.power), w.blast, m.lit ?? m.owner, w.partMul, 'mine');
      return false;
    });
  }
  private impact(v: Vehicle, dv: number) {
    if (dv < 3.2 || v.dead || v.rail || (v === this.player && this.cliff.falling)) return;
    const other = [this.player, ...this.npcs.map((n) => n.v)].find((o) => o !== v && dist2(o.pos, v.pos) < Math.max(o.half[0], o.half[2]) + v.half[2] + 0.8) ?? null;
    const push = v.toLocal({ x: v.pos.x + v.lastVel.x - v.vel.x, y: v.pos.y, z: v.pos.z + v.lastVel.z - v.vel.z });
    const side: Side = Math.abs(push.x) > Math.abs(push.z) ? 'side' : push.z > 0 ? 'front' : 'rear';
    this.emit({ type: 'crash', pos: v.pos, power: dv }); let soft = 1;
    if (v === this.player && other) { const n = this.npcs.find((x) => x.v === other); if (n?.brain.mood === 'travel') { this.traffic.shout(n, 'bump'); soft = 0.35; } }
    if (v !== this.player && other === this.player && this.npcs.find((x) => x.v === v)?.brain.mood === 'travel') soft = 0.35;
    if (v === this.player && has(this.state, 'drift')) soft *= 0.6;
    v.grace = 0.35;
    // Таран: считаем, кто бьёт носом, чем он обшит и насколько тяжелее.
    let part = 0.6;
    if (other) {
      const nose = other.toLocal(v.pos), hitter = nose.z > other.half[2] * 0.7 && Math.abs(nose.x) < other.half[0] + v.half[0], M = RAMS[other.state.ram];
      soft *= clamp(Math.sqrt(other.mass / v.mass), 0.6, 1.6);
      if (hitter) { if (other === this.player) { soft *= (has(this.state, 'ramming') ? 1.45 : 1) * (1 + trait(this.state, 'ram')); if (dv > 5 && v.faction === 'bandits') this.deed('ram'); } soft *= M.deal; part = M.part; if (M.push) { const f = other.forward, J = v.mass * M.push * clamp(dv / 12, 0.2, 1); v.body.applyImpulse({ x: f.x * J, y: J * 0.35, z: f.z * J }, true); } }
      if (side === 'front') soft *= RAMS[v.state.ram].take * (v === this.player && has(this.state, 'ramming') ? 0.67 : 1);
    }
    // Ворота и громадины сами не вздрагивают: удар по ним считаем от того, кто бьёт.
    if (other?.rail && other.faction !== v.faction) this.wound(other, (dv - 2.2) * 8 * RAMS[v.state.ram].deal * Math.sqrt(v.mass / 1500) * (v === this.player && has(this.state, 'ramming') ? 1.45 : 1), 'front', other.toLocal(v.pos), 1, v, v.pos, 'crash');
    // Дерево на обочине наказывает игрока мягко, а до 40 км/ч почти не наказывает.
    if (v === this.player && !other) { const B = CFG.bump; this.wound(v, Math.min(((Math.min(dv, B.easy) - 2.2) * B.mild + Math.max(0, dv - B.easy) * B.hard) * soft, v.spec.hp * B.cap), side, { x: push.x, y: 0.2, z: push.z }, B.part[dv > B.easy ? 1 : 0]!, null, v.pos, 'crash'); return; }
    // Чужую машину дерево тоже не убивает: иначе враги гибли бы сами, не доехав до боя.
    this.wound(v, other ? (dv - 2.2) * 7.5 * soft : Math.min((dv - 2.2) * CFG.avoid.hurt[0]! * soft, v.spec.hp * CFG.avoid.hurt[1]!), side, { x: push.x, y: 0.2, z: push.z }, part, other, v.pos, 'crash');
  }
  private kill(v: Vehicle, by: Vehicle | null) {
    const s = this.state, n = this.npcs.find((x) => x.v === v)!; if (n.brain.tag === 'wasp') { this.giants.wasps.burst(n); return; } v.dead = true;
    this.npcs = this.npcs.filter((x) => x !== n);
    this.emit({ type: 'boom', pos: v.pos, size: 1.7 });
    if (n.brain.tag === 'convoy' && v.faction === 'company') this.director.convoyLost();
    if (n.brain.fort !== undefined) this.forts.gone(n); this.camps.gone(n);
    if (v.rail && !v.segs) { if (by === this.player) this.gainXp(v.state.kind === 'turret' ? 25 : 15); v.free(); return; }
    const extra: { id: ItemId; trim?: Trim }[] = []; if (n.brain.giant) { if (this.giants.fell(n)) extra.push(...this.spoils(`boss:${n.brain.giant}`), this.prize(this.best(this.rng.pick(['cannon', 'rocket', 'hmg'] as const))), this.odd('gizmo')); } if (n.brain.rival && !n.brain.ransomed && n.brain.tag !== 'friend') { this.rivals.close(n); extra.push(...this.rivals.trophy(n.brain.rival)); }
    // С него уже взяли откуп: второй раз брать нечего. Репутации это не касается.
    if (by === this.player && n.brain.ransomed) { this.quests.beaten(n); v.free(); return; }
    if (by === this.player) {
      if (v.fire > 0 && v.arson === this.player) this.deed('burn');
      if (v.faction === 'bandits') { s.stats.kills++; if (v.state.kind === 'bull') this.deed('bulls'); this.director.mercy = Math.max(0, this.director.mercy - 1); this.huntDone(); if (!n.brain.gaveUp) { changeRep(s, 'bandits', -3); changeRep(s, 'company', 1); } this.gainXp((v.state.kind === 'bull' ? 60 : 38) * CFG.grade.xp[n.brain.tier ?? 0]! * this.harsh.xp); }
      else { if (!n.brain.quest) changeRep(s, v.faction === 'civil' ? 'company' : v.faction as 'company', -15); if (v.faction === 'company' && !n.brain.quest) { changeRep(s, 'bandits', 4); for (const c of s.contracts) if (c.type === 'raid' && c.progress! < c.need!) { c.progress!++; this.note('Компания получила привет. Награда ждёт в городе.', 'good'); break; } } }
    }
    this.quests.beaten(n);
    const heavy = v.state.kind === 'bull' || v.state.kind === 'hauler';
    if (v.ally) { v.free(); return; }
    this.wreck(v, n.brain.tier ?? 0, this.rng.int(8, heavy ? 24 : 15), extra, n.brain.level ?? 1); if (by === this.player) this.crew.say('kill');
    v.free();
  }
  /** Нашлась ли на машине целая запчасть. Навык «Снятие деталей» прибавляет к шансу. */
  partLuck() { const s = this.state; return this.rng.chance((CFG.part.drop + (has(s, 'strip') ? CFG.part.skill : 0)) * (1 + trait(s, 'scraps'))); }
  /** Случайный товар из находки. Инструменты попадаются реже всего остального. */
  swag(): GoodId { return this.rng.chance(CFG.loot.tools) ? 'tools' : this.rng.pick(PLAIN); }
  /** Во сколько раз больше денег у бандита этого уровня. */
  wealth(lv: number) { return 1 + CFG.foe.money * (lv - 1); }
  private wreck(v: Vehicle, tier: number, money: number, extra: { id: ItemId; trim?: Trim }[] = [], lv = 1) {
    const rng = this.rng, up = v.faction === 'bandits' ? this.harsh.loot : 1, k = CFG.grade.loot[tier]! * up, gun = v.state.guns[0], ids: (ItemId | { id: ItemId; trim?: Trim })[] = [], L = CFG.loot;
    if (this.partLuck()) ids.push('part');
    const A = CFG.arms; if (gun && stepOf(gun) <= this.rank && v.state.parts.gun > 0.45 && rng.chance((A.chance + tier * A.tier) * up)) ids.push(this.arm(gun, A.loot[this.rich(tier, lv)]!, A.flaw));
    if (rng.chance(0.07 + tier * 0.05)) ids.push(this.odd('gizmo'));
    if (tier >= 2 && rng.chance(0.05)) { const left = keys(NAMED).filter((k) => NAMED[k].from === 'loot' && (ITEMS[NAMED[k].item].kind !== 'gun' || (this.state.level >= A.legend && stepOf(NAMED[k].item as GunId) <= this.rank)) && !this.state.found.includes(k)); if (left.length) ids.push(this.unique(rng.pick(left))); }
    if (v.state.kind === 'hauler') for (let i = rng.int(L.hauler[0]!, L.hauler[1]!); i > 0; i--) ids.push(this.swag());
    else { if (rng.chance(L.tools)) ids.push('tools'); if (rng.chance(L.goods + tier * L.tier)) ids.push(rng.pick(PLAIN)); }
    // Огонь не разбирает, где враг, а где добыча.
    const burnt = v.fire > 0; if (burnt) { for (let i = ids.length; i-- > 0;) if (rng.chance(0.55)) ids.splice(i, 1); money = Math.round(money * 0.5); }
    ids.unshift(...extra); if (v.state.kind === 'cargowagon') for (let i = 0; i < L.wagon; i++) ids.push(this.swag());
    money = Math.round(money * k * this.wealth(lv) * (1 + trait(this.state, 'ransom') * (trait(this.state, 'pay') < 0 ? 1 : 0)));
    this.remains({ x: v.pos.x, z: v.pos.z, yaw: v.yaw, label: `${burnt ? 'Обгоревшие обломки' : 'Обломки'}: ${v.spec.name}`, name: v.spec.name, life: L.life, build: v.state, items: this.bundle(ids), money });
    // Старые обломки уступают место новым, но не на глазах.
    const old = this.things.filter((q) => q.kind === 'wreck'); if (old.length > L.most) { const far = old.find((q) => dist2(q, this.player.pos) > 60); if (far) this.removeThing(far); }
  }
  /** Кладёт обломки на землю: сразу после боя или из сохранения. */
  private remains(w: Wreck) {
    const t = this.addThing({ kind: 'wreck', r: 11, vehicle: w.build.kind, ...w });
    t.use = () => {
      const s = this.state, money = t.money;
      if (money) { s.money += money; this.gainXp(8); this.note(`Снято: ${money} $`, 'good'); this.emit({ type: 'sound', name: 'loot' }); t.money = 0; }
      for (const i of t.items!) this.praise(i);
      if (t.items!.length) this.openLoot(t, `Обломки: ${w.name}`, 'Хозяину уже не нужно. Вам, может быть, тоже, но это выяснится в городе.'); else this.removeThing(t);
    };
  }
  /** Состояние для сохранения: вместе с обломками, которые лежат вокруг. */
  snapshot(): GameState { this.state.wrecks = this.things.filter((t) => t.kind === 'wreck').map((t) => ({ x: t.x, z: t.z, yaw: t.yaw, label: t.label, name: t.name!, life: t.life!, build: t.build!, items: t.items!, money: t.money! })); return this.state; }
  private huntDone() { for (const c of this.state.contracts) if (c.type === 'hunt' && c.progress! < c.need!) { c.progress!++; this.note('Охота выполнена. Сдайте контракт в городе, в баре.', 'good'); break; } }
  surrendered(v: Vehicle) {
    const n = this.npcs.find((k) => k.v === v); if (n) n.brain.gaveUp = true;
    this.note(`${v.spec.name} сдаётся. Подъедьте к нему и нажмите [E], чтобы поговорить.`, 'good');
  }
  private parley(n: Npc) {
    if (n.brain.rival) return this.rivals.parley(n);
    const s = this.state, cash = Math.round(this.rng.int(16, 30) * CFG.grade.loot[n.brain.tier ?? 0]! * this.harsh.ransom * this.wealth(n.brain.level ?? 1) * (1 + trait(s, 'ransom')) * (has(s, 'tongue') ? 1.5 : 1)); n.brain.ransomed = true; this.quests.beaten(n);
    const leave = () => { n.brain.mood = 'flee'; n.v.surrendered = false; };
    this.ask({ title: 'Белый платок', speaker: `Водитель, ${n.v.spec.name}${n.brain.level ? `, уровень ${n.brain.level}` : ''}`, face: 'bandit', who: 'captive', text: '«Начальник, давай без нервов. У меня мать, у матери огород, в огороде деньги. Часть с собой».', options: [
      { label: 'Взять откуп', hint: `+${cash} $`, run: () => { s.money += cash; this.gainXp(30 * this.harsh.xp); this.huntDone(); s.stats.kills++; leave(); } },
      { label: 'Снять детали и отпустить', hint: 'Запчасть +1', run: () => { keep(s, 'part'); this.refit(); this.gainXp(30 * this.harsh.xp); this.huntDone(); s.stats.kills++; leave(); n.v.state.parts.gun = 0; } },
      { label: 'Просто отпустить', hint: 'Братство запомнит: репутация +8', run: () => { this.deed('mercy'); changeRep(s, 'bandits', 8); this.gainXp(35); this.huntDone(); s.stats.kills++; leave(); } },
    ] });
  }

  // ---------- игрок ----------
  gainXp(n: number) { this.levelUp(addXp(this.state, n)); }
  levelUp(ups: number) { if (ups > 0) { this.emit({ type: 'level', level: this.state.level }); this.note(`Уровень ${this.state.level}. Есть очко навыка: кнопка [K]`, 'good'); } }
  /** Чем сейчас чинить машину в дороге: инструментами, а с ремкомплектом и запчастью. null, если нечем. */
  get mender(): 'tools' | 'part' | null { const s = this.state; return count(s, 'tools') ? 'tools' : this.player.state.gadget === 'patch' && count(s, 'part') ? 'part' : null; }
  fieldRepair() {
    const s = this.state, v = this.player.state, sp = this.player.spec, p = v.parts;
    if (this.mode !== 'drive') return;
    if (this.fixing !== null) return;
    if (!this.mender) return this.note(count(s, 'part') ? 'Нет инструментов для починки. Запчастями чинят только с ремкомплектом' : 'Нет инструментов для починки', 'bad');
    if (Math.abs(this.player.speed) > 2) return this.note('Для ремонта нужно остановиться');
    if (this.player.fire <= 0 && v.hp >= sp.hp && Math.min(p.engine, p.wheelL, p.wheelR, p.gun) >= 1 && !s.leak) return this.note('Чинить нечего');
    this.fixing = CFG.fix.sec; this.emit({ type: 'sound', name: 'repair' });
  }
  /** Починка идёт, пока машина стоит и в неё не попадают. Газ или выстрел её прерывают, инструменты уходят только в конце. */
  private mend(c: Controls): Controls {
    if (Math.abs(this.player.speed) > 2 || Math.abs(c.throttle) > 0.15 || c.fire || c.fire2 || c.device) { this.dropFix('Починка прервана'); return c; }
    const was = this.fixing!; this.fixing = was - DT; if (this.fixing > 0) { if (Math.ceil(this.fixing) < Math.ceil(was)) this.emit({ type: 'sound', name: 'repair' }); } else this.patch();
    return { ...c, throttle: 0, handbrake: true };
  }
  private dropFix(why: string) { this.fixing = null; this.note(`${why}. ${this.mender === 'part' ? 'Запчасть цела' : 'Инструменты целы'}.`, 'bad'); }
  private patch() {
    const s = this.state, v = this.player.state, sp = this.player.spec, p = v.parts, k = has(s, 'field') ? 2 : 1, by = this.mender; this.fixing = null; if (!by) return;
    take(s, by); this.refit(); this.prologue.seen('repair'); v.hp = Math.min(sp.hp, v.hp + Math.round(sp.hp * fixShare(v.kind) * k)); this.player.fire = 0; s.leak = false;
    for (const q of keys(p)) p[q] = Math.min(1, p[q] + CFG.fix.part * k);
    this.emit({ type: 'sound', name: 'repair' }); this.note(`Починка: прочность ${Math.round(v.hp)}`, 'good');
  }
  private look() {
    const p = this.player; if (this.tick % 60 === 0 && this.giants.awake && this.forts.alarm === null) this.rivals.help();
    if (this.lastDamage && (this.lastDamage.t -= DT) <= 0) this.lastDamage = null;
    if (!this.prologue.on && this.mode === 'drive') { if (this.tick % 20 === 0) this.bars(); const g = opened(this.state) && this.terrain.gates.find((k) => dist2(k, p.pos) < 15); if (g) { this.travel(g); return; } }
    this.atTown = null; for (const t of this.terrain.towns) if (dist2(TOWNS[t], p.pos) < 27) this.atTown = t;
    // Своя метка на карте снимается сама, когда вы доехали.
    const tr = this.state.track; if (tr && (tr === `t:${this.atTown}` || (tr.startsWith('m:') && dist2(this.aimed() ?? p.pos, p.pos) < 24))) this.state.track = null;
    if (this.tick % 15 === 0) this.fog.step();
    if (this.tick % 12 === 0) for (const c of this.state.contracts) if (c.via && !c.seen && !c.lost && dist2(POIS[c.via], p.pos) < 36) { c.seen = true; this.note(`${POIS[c.via].name}: отметка есть. Теперь в ${TOWNS[c.to].name}.`, 'good'); this.emit({ type: 'sound', name: 'coin' }); this.emit({ type: 'save' }); }
    this.near = null; let best = 1e9;
    for (const t of this.things) { const d = dist2(t, p.pos); if (d < t.r && d < best) { best = d; this.near = t; } }
    if (this.near?.kind === 'pump' && this.near.look !== 'lesson') this.offer(this.near);
    if (this.near?.auto && this.near.use && !this.pending) { const t = this.near; this.pending = true; p.body.setLinvel({ x: p.vel.x * 0.15, y: 0, z: p.vel.z * 0.15 }, true); p.grace = 0.3; t.auto = false; t.use!(); this.pending = false; }
    let near = 14; this.captive = null; for (const n of this.npcs) { const d = dist2(n.v.pos, p.pos); if (n.brain.mood === 'surrender' && !n.brain.ransomed && d < near) { near = d; this.captive = n; } }
  }
  /** Есть ли рядом то, с чем можно что-то сделать: на геймпаде одна кнопка и действует, и меняет магазин. */
  get busy() { return this.stuck > 3 || !!this.captive || !!this.near?.use || !!this.atTown; }
  interact() {
    if (this.mode !== 'drive') return;
    if (this.stuck > 3) return this.winch();
    const n = this.captive; if (n) { if (Math.abs(this.player.speed) > 9) return this.note('Сначала остановитесь'); this.captive = null; return this.parley(n); }
    if (this.near?.use) this.near.use(); else if (this.atTown) this.enterTown(this.atTown);
  }
  /** Лебёдка: ставит застрявшую машину на ближайшую дорогу. */
  private winch() {
    const p = this.player, road = this.terrain.roads.map((r) => { let i = 0, d = 1e9; r.pts.forEach((q, k) => { const e = dist2(q, p.pos); if (e < d) { d = e; i = k; } }); return { r, i, d }; }).filter((k) => k.r.id !== 'ledge' || Math.abs(k.r.pts[k.i]!.y - p.pos.y) < 4).sort((a, b) => a.d - b.d)[0]!;
    const i = clamp(road.i, 6, road.r.pts.length - 7), a = road.r.pts[i]!, b = road.r.pts[i + 1]!; this.stuck = 0;
    p.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), this.terrain); this.note('Лебёдка вытащила машину на дорогу.', 'good');
  }
  enterTown(t: TownId, towed = false) {
    if (!within(this.state, TOWNS[t])) return this.note(this.shut(), 'bad');
    if (this.prologue.on && this.state.coast === 'new' && !towed) return this.note('Сначала закончите урок с Амосом', 'bad');
    if (!towed && this.hostiles().some((n) => dist2(n.v.pos, this.player.pos) < 70)) return this.note('Ворота закрыты, пока за вами погоня', 'bad');
    this.fixing = null; this.player.fire = 0; this.town = t; this.state.post = null; this.state.sold = []; this.mode = 'town'; this.state.lastTown = t; if (this.state.trail.at(-1) !== t) this.state.trail = [...this.state.trail, t].slice(-8); this.bar = null; this.clearField();
    this.tales.arrive(); this.prologue.arrive(); this.quests.chain(); this.quests.arrive(t);
    this.refreshOffers(); this.refit();
    this.parkIn(t); this.emit({ type: 'save' });
  }
  /** Точка дороги у ворот города. */
  gate(t: TownId, road = this.gateRoad(t)): number { let best = 0, d = 1e9; road.pts.forEach((p, i) => { const e = dist2(p, TOWNS[t]); if (e < d) { d = e; best = i; } }); return best; }
  /** Главная дорога города: по ней выезжают из ворот. */
  gateRoad(t: TownId): Road { return this.terrain.roads.find((r) => Math.min(dist2(r.pts[0]!, TOWNS[t]), dist2(r.pts[r.pts.length - 1]!, TOWNS[t])) < 6)!; }
  /** Пост фракции на взятой базе: тот же город, только маленький. Товар ему возят из города хозяина. */
  enterPost(n: number) {
    const f = this.state.holds[n]; if (!f) return; if (this.hostiles().length) return this.note('Ворота закрыты, пока за вами погоня', 'bad'); if (Math.abs(this.player.speed) > 9) return this.note('Сначала остановитесь');
    this.fixing = null; this.player.fire = 0; this.town = seat(f, this.forts.list().find((k) => k.fort === n) ?? this.player.pos); this.state.post = n; this.state.sold = []; this.mode = 'town'; this.bar = null; this.clearField(); this.tales.arrive(); this.refreshOffers(); this.refit(); this.parkAt(n); this.emit({ type: 'save' });
  }
  private parkAt(n: number) { const b = this.forts.list().find((k) => k.fort === n); if (!b) return; const p = this.forts.at(b, 0, 30); this.player.place(p.x, p.z, b.yaw, this.terrain); this.state.pos = { ...p, yaw: b.yaw }; }
  atGate(t: TownId) { this.parkIn(t); }
  private parkIn(t: TownId) {
    if (t === 'crown' && !within(this.state, TOWNS[t])) { const p = this.outside(this.player.pos); this.player.place(p.x, p.z, p.yaw, this.terrain); this.state.pos = p; return; }
    const road = this.gateRoad(t), main = road.pts, at = this.gate(t, road), d = at < main.length / 2 ? 1 : -1, i = clamp(at + d * 3, 3, main.length - 4), a = main[i]!, b = main[i + d * 2]!;
    this.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), this.terrain);
    this.state.pos = { x: a.x, z: a.z, yaw: this.player.yaw };
  }
  leaveTown() {
    this.state.sold = []; if (!active(this.state).guns.some((g) => g)) this.note('На машине нет орудия', 'bad'); this.refit(); if (this.state.post !== null) { this.parkAt(this.state.post); this.state.post = null; } else this.parkIn(this.town); this.mode = 'drive'; this.crew.say('start'); this.spared = false; this.traffic.leg();
    this.director.toEvent = Math.min(this.director.toEvent, 40); this.emit({ type: 'save' });
  }
  private clearField() {
    for (const n of this.npcs) n.v.free();
    for (const n of this.npcs) if (n.brain.tag === 'escort' || n.brain.tag === 'chase') this.quests.lost(n, true); this.npcs = []; this.shots = []; this.mines = []; this.field.clear(); this.guard.sleep(); this.giants.clear(); this.forts.clear(); this.wilds.clear(); this.director.convoy = null;
    for (const t of [...this.things]) if (!['poi', 'pile', 'wreck', 'vein', 'box', 'bar', 'clue', 'pump'].includes(t.kind)) this.removeThing(t);
  }
  private lose() {
    this.fixing = null; this.rivals.won(); const p = this.player, r = defeat(this.state, p.pos.x, p.pos.z); this.emit({ type: 'boom', pos: p.pos, size: 1.6 });
    const old = this.things.find((t) => t.kind === 'pile'); if (old) this.removeThing(old);
    if (this.state.pile) this.placePile();
    const text = `Буксир притащил вас в ${TOWNS[r.town].name}. ${r.cost ? `Буксир и ремонт: ${r.cost} $.` : 'Денег у вас не было, и механик махнул рукой.'} ${r.lostGoods ? 'Груз остался на месте боя, у вас есть один игровой день, чтобы за ним вернуться.' : 'Груза не было, терять было нечего.'}`;
    this.director.relief(); this.enterTown(r.town, true); this.emit({ type: 'defeat', text });
  }
  private cleanup() {
    const p = this.player.pos;
    if (this.tick % 15 === 0) this.npcs = this.npcs.filter((n) => {
      const d = dist2(n.v.pos, p), b = n.brain; if (b.fort !== undefined || (b.giant && d < CFG.far + 200)) return true; if (b.tag === 'traffic' && d < 60) b.met = true;
      // Задание решает само, когда подопечный отстал. Остальные исчезают только вне поля зрения.
      if (b.tag === 'escort' || b.tag === 'chase') { if (d < (b.tag === 'escort' ? 420 : 330)) return true; }
      else { const limit = b.quest ? 720 : b.tag === 'traffic' ? (b.met ? 170 : 720) : b.tag === 'convoy' ? 560 : b.camp && b.mood !== 'flee' ? CFG.camp.wake + 110 : b.mood === 'flee' ? 150 : 300; if (d < limit || (d < limit + 420 && this.sees(n.v.pos))) return true; }
      if (b.tag === 'escort' || b.tag === 'chase') this.quests.lost(n); else if (b.mood === 'flee') this.quests.beaten(n);
      n.v.free(); return false;
    });
    for (const t of [...this.things]) if (t.life !== undefined && (t.life -= DT) <= 0 && dist2(t, p) > 60) this.removeThing(t);
  }
  /** Где искать того, кто в розыске: «fort:2» или «boss:whale». */
  wanted(id: string): { x: number; z: number; name: string } | null {
    const [kind, k] = id.split(':') as [string, string];
    if (this.state.marks.includes(id) && kind !== 'fort') return null;
    if (kind === 'fort') { const b = this.forts.list().find((f) => f.fort === +k); return b ? { x: b.x, z: b.z, name: FORTS[+k]!.name } : null; }
    if (kind === 'boss' && k in BOSSES) { const p = this.giants.where(k as BossId); return { x: p.x, z: p.z, name: BOSSES[k as BossId].name }; }
    return null;
  }
  /** Метки на карте: жёлтые у основного сюжета, фиолетовые у дополнительных заданий и контрактов. */
  errands(): { key: string; x: number; z: number; label: string; story: boolean; /** Потерянный груз: на карте это черепок. */ lost?: boolean }[] {
    const s = this.state, out: ReturnType<Game['errands']> = this.quests.targets().map((t, i, l) => ({ key: `q:${t.id}${t.spot !== undefined && l[i - 1]?.id === t.id ? `:${t.spot}` : ''}`, x: t.x, z: t.z, label: t.label, story: t.story }));
    for (const c of s.contracts) {
      if (c.lost) { if (s.pile) out.push({ key: `c:${c.id}`, x: s.pile.x, z: s.pile.z, label: `${c.title}: потерянный груз`, story: false, lost: true }); continue; } const home = c.giver ? CHARS[c.giver].town : c.from, p = c.item ? (c.via && !c.seen ? POIS[c.via] : TOWNS[c.to]) : ready(s, home, c) ? TOWNS[home] : null;
      if (p) out.push({ key: `c:${c.id}`, x: p.x, z: p.z, label: `${c.title}: ${p.name}`, story: false });
    }
    if (s.pile && !out.some((e) => e.lost)) out.push({ key: 'pile', x: s.pile.x, z: s.pile.z, label: 'Потерянный груз', story: false, lost: true });
    return out;
  }
  /** Куда ехать: цель активного контракта или потерянный груз. */
  goal(): { x: number; z: number; name: string } | null {
    const t = this.aimed(); if (!t || !this.away(t)) return t; const g = this.wayOut(t); return { x: g.x, z: g.z, name: `${t.name}: через «${g.name}»` };
  }
  private aimed(): { x: number; z: number; name: string } | null {
    const s = this.state, cargo = s.contracts.find((k) => k.item && !k.lost), city = (c: Contract) => { const p = c.via && !c.seen ? POIS[c.via] : TOWNS[c.to]; return { x: p.x, z: p.z, name: p.name }; };
    if (s.track?.startsWith('q:')) { const [, id, spot] = s.track.split(':'), t = this.quests.target(id as QuestId, spot ? +spot : undefined); if (t) return { x: t.x, z: t.z, name: t.label }; }
    if (s.track?.startsWith('p:')) { const id = s.track.slice(2) as PoiId; if (POIS[id]) return { x: POIS[id].x, z: POIS[id].z, name: POIS[id].name }; }
    if (s.track?.startsWith('w:')) { const w = this.wanted(s.track.slice(2)); if (w) return w; }
    if (s.track?.startsWith('t:')) { const T = TOWNS[s.track.slice(2) as TownId]; if (T) return { x: T.x, z: T.z, name: T.name }; }
    if (s.track?.startsWith('m:')) { const [x, z] = s.track.slice(2).split(':').map(Number); if (Number.isFinite(x) && Number.isFinite(z)) return { x: x!, z: z!, name: 'Ваша метка' }; }
    if (s.track?.startsWith('c:')) { const c = this.errands().find((e) => e.key === s.track); if (c) return { x: c.x, z: c.z, name: c.label }; }
    if (s.track === 'cargo' && cargo) return city(cargo);
    if (s.pile) return { x: s.pile.x, z: s.pile.z, name: 'Потерянный груз' };
    if (cargo) return city(cargo);
    const q = this.quests.targets()[0]; if (q) return { x: q.x, z: q.z, name: q.label };
    if (s.contracts.length) return { ...TOWNS[s.lastTown], name: TOWNS[s.lastTown].name };
    return s.stats.trips === 0 ? { ...TOWNS.port, name: TOWNS.port.name } : null;
  }
}
