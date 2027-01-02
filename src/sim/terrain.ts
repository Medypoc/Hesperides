/** Рельеф, дороги и расстановка предметов. Не знает ни о физике, ни о графике. */
import { Ledge, type LedgePlan } from './ledge';
import { Rng } from './rng';
import { clamp, dist2, lerp, smooth, wrap } from './math';
import { FORTS, TOWNS, POIS, QUESTS, WILDS, keys, type PoiId, type TownId } from './data';
import { layTown } from './streets';
import { RUINS, RUIN_R, layRuins } from './ruins';
import { ARENAS, layArena } from './arenas';
import { layDecor } from './decor';
import { layDistricts, type Site } from './districts';
import { layFences } from './fences';
import { layRoadside, type Post, type Pump } from './roadside';
import { PLANS, type Plan } from './yards';
import { LANDS, type Gate, type LandId, type Layout } from './lands';
import { Relief } from './relief';

/** Сторона клетки земли, метры. */
export const CELL = 6.4;
/** Грязь: ближе near метров от интересного её нет, level это порог шума, чем он ниже, тем пятна больше. */
/** Старая техника и крупные камни: вокруг них земля сухая, на них приятно посмотреть. */
const SIGHTS = new Set<PropKind>(['boulder', 'menhir', 'roller', 'portable', 'thresher', 'plough', 'shovel']);
const BOG = { near: 90, far: 110, level: 0.35 };
export type Surface = 'road' | 'track' | 'grass' | 'sand' | 'mud' | 'water';
export interface P2 { x: number; z: number }
export interface RoadPoint extends P2 { y: number }
/** dirt: просёлок к лагерю бандитов, от его двора к большой дороге. */
export interface Road { /** 'dirt' просёлок к лагерю, 'ledge' уступ: мирные по ним не ездят. */ id: 'main' | 'track' | 'spur' | 'dirt' | 'ledge'; width: number; pts: RoadPoint[]; step: number }
export type PropKind = 'pine' | 'tree' | 'bush' | 'rock' | 'house' | 'shed' | 'tank' | 'derrick' | 'crane' | 'lighthouse' | 'airship' | 'barn' | 'goldtree' | 'tent' | 'pier' | 'ship' | 'warehouse' | 'fence'
  | 'tower' | 'church' | 'saloon' | 'fountain' | 'stall' | 'crates' | 'barrels' | 'lamp' | 'pole' | 'hay' | 'windpump' | 'ruin' | 'cow' | 'sign' | 'billboard' | 'cart' | 'mill' | 'chapel' | 'sandbags' | 'hulk' | 'minehead'
  | 'face' | 'wreckship' | 'station' | 'circus' | 'wagon' | 'cabin' | 'mast' | 'steamtank' | 'stone' | 'crop' | 'person' | 'scarecrow' | 'bridge' | 'milestone' | 'reeds' | 'flag' | 'pipe' | 'cross' | 'flowers' | 'spring' | 'bones' | 'shell' | 'lair' | 'palisade' | 'lookout' | 'portal'
  | 'fir' | 'oak' | 'deadtree' | 'stump' | 'log' | 'crag' | 'campfire' | 'cairn' | 'totem' | 'traction'
  | 'saguaro' | 'pear' | 'barrelcactus' | 'agave' | 'acacia' | 'baobab' | 'palm' | 'straw' | 'drybush' | 'termite' | 'hoodoo' | 'skull'
  | 'terrace' | 'clocktower' | 'cargo' | 'boat' | 'falsefront' | 'pumpjack' | 'cottage' | 'barrack' | 'rampart' | 'gatepost' | 'bastion' | 'cannon' | 'adobe' | 'smelter' | 'slag' | 'trolley' | 'villa' | 'hedge' | 'topiary' | 'gazebo' | 'glasshouse'
  | 'bench' | 'laundry' | 'trough' | 'sentry' | 'picket' | 'planter' | 'survey' | 'level'
  | 'husk' | 'halfhouse' | 'crushed' | 'steeple' | 'cistern' | 'rubble' | 'vault' | 'stomp' | 'spoil' | 'blocks'
  | 'coop' | 'pen' | 'hens'
  | 'boulder' | 'menhir' | 'roller' | 'portable' | 'thresher' | 'plough' | 'shovel'
  | 'fuelpump' | 'boom' | 'crater'
  | 'croft' | 'headframe' | 'breaker' | 'conveyor' | 'coalheap' | 'rails' | 'minecar' | 'adit' | 'ropetower' | 'ropehouse' | 'bucket' | 'cokeoven' | 'viaduct' | 'ropebridge' | 'sluice' | 'waterwheel' | 'sawmill' | 'logpile' | 'planks'
  | 'flume' | 'tearow' | 'teahouse' | 'manor' | 'teashed' | 'arch' | 'stilthut' | 'nets' | 'jetty' | 'buoy' | 'beacon' | 'mole' | 'locomotive' | 'coalcar' | 'silo' | 'lookoutpoint' | 'beached' | 'stack';
export interface Field { x: number; z: number; w: number; d: number; rot: number; color: number }
/** Находка в стороне от дорог: приметная сценка, которую видно издалека. Возле неё лежит ящик. */
export interface Find { x: number; z: number; yaw: number; by: PropKind; /** Постоянный номер: по нему в сохранении помнят открытый ящик. */ n: number }
export interface Prop { kind: PropKind; x: number; z: number; y: number; rot: number; s: number; r: number; tint: number; /** Наклон вдоль длинной стороны: забор идёт по склону. */ lean?: number; /** Ближайший город щита: от него зависит плакат. */ near?: TownId; /** Который из домов этого вида, см. houses.json, или вид предмета, см. KINDS в decor.ts. */ v?: number; /** Что написано на указателе и куда он смотрит. */ say?: { text: string; yaw: number }[] }
/** Улица или дорожка внутри города. Езде не мешает и дорогой не считается. */
export interface Way { town: TownId; w: number; pts: P2[]; walk?: boolean }

/** Лагерь бандитов: развалины, самодельная база или крепость далеко от дороги. */
export interface Base { x: number; z: number; yaw: number; kind: 'ruins' | 'den' | 'fort'; /** Номер укреплённой базы, от ближней к порту до самой дальней. */ fort?: number; /** Просёлок: первая точка во дворе, последняя на большой дороге. */ lane?: Road }
export const CAMP = { x: 0, z: -390 };
/** Радиус частокола крепости. */
export const FORT_R = 34;
/** План двора, если он у базы свой. */
export const planOf = (b: Pick<Base, 'fort'>): Plan | null => { const id = b.fort === undefined ? undefined : FORTS[b.fort]?.plan; return id ? PLANS[id] : null; };
/** Радиус двора любого лагеря. */
export const yard = (b: { kind: Base['kind'] }) => (b.kind === 'fort' ? FORT_R : 27);
/** Плавная линия через точки с шагом step. */
export function spline(ctrl: number[][], step: number): P2[] {
  const raw: P2[] = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)]!, p1 = ctrl[i]!, p2 = ctrl[i + 1]!, p3 = ctrl[Math.min(ctrl.length - 1, i + 2)]!;
    for (let k = 0; k < 40; k++) {
      const t = k / 40, t2 = t * t, t3 = t2 * t;
      const f = (a: number) => 0.5 * (2 * p1[a]! + (p2[a]! - p0[a]!) * t + (2 * p0[a]! - 5 * p1[a]! + 4 * p2[a]! - p3[a]!) * t2 + (3 * p1[a]! - p0[a]! - 3 * p2[a]! + p3[a]!) * t3);
      raw.push({ x: f(0), z: f(1) });
    }
  }
  const last = ctrl[ctrl.length - 1]!;
  raw.push({ x: last[0]!, z: last[1]! });
  const out: P2[] = [raw[0]!];
  let need = step;
  for (let i = 1; i < raw.length; i++) {
    let a = raw[i - 1]!; const b = raw[i]!;
    let d = dist2(a, b);
    while (d >= need) {
      const t = need / d;
      a = { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) };
      out.push(a); d -= need; need = step;
    }
    need -= d;
  }
  return out;
}

/** Сколько находок в локации, как далеко от больших дорог и друг от друга, метры. */
export const FIND = { count: 24, near: 55, far: 130, apart: 170 };
type Piece = [kind: PropKind, x: number, z: number, rot: number, r: number, s?: number];
/** Сценки: у каждой есть высокая примета, которую видно с дороги. Последняя ось смотрит на дорогу. */
const FINDS: Record<LandId, { by: PropKind; box: [number, number]; set: Piece[] }[]> = {
  home: [
    { by: 'shell', box: [0.5, 4.5], set: [['shell', 0, -3, 0, 4.4], ['windpump', 8.5, -4, 0, 1.4], ['ruin', -8.5, 1, 1.2, 3], ['deadtree', -7, -8, 0, 0.6], ['barrels', 6, 2, 0.4, 1]] },
    { by: 'steamtank', box: [-4.5, 2], set: [['steamtank', 0, -2, 0.7, 3.4], ['flag', 3.6, 1.5, 0, 0.3], ['sandbags', 0, 5, 0, 1.5], ['bones', 5, -4, 1, 0], ['hulk', 8, -6, 2.1, 2]] },
    { by: 'campfire', box: [2.6, -3], set: [['campfire', 0, 0, 0, 1], ['tent', -4.5, -3.5, 0.6, 1.8], ['tent', 5.5, -4.5, -0.6, 1.8], ['cart', -6, 4, 1.1, 1.6], ['lookout', 0, -9, 0, 2]] },
    { by: 'traction', box: [4.2, 0], set: [['traction', 0, 0, 0.9, 2], ['log', -6, -3, 0.3, 2], ['log', -6, -6, 0.1, 2], ['derrick', 5, -9, 0, 2.6], ['barrels', 7, 3, 0, 1]] },
    { by: 'ruin', box: [0, -1], set: [['ruin', -4, -3, 1.5, 3], ['ruin', 4, -4, 1.7, 3], ['mast', 0, -9, 0, 1.2], ['cairn', -7, 4, 0, 1], ['cross', 7, 3, 0.2, 0.4], ['cross', 9, 2, -0.1, 0.4]] },
    { by: 'hulk', box: [-1, 3.4], set: [['hulk', -4, 0, 0.5, 2], ['hulk', 3.5, -1, 2.3, 2], ['mast', 0, -8, 0, 1.2], ['barrels', 7.5, 2, 0, 1], ['bones', -8, 3, 0.7, 0]] },
  ],
  high: [
    { by: 'shell', box: [0.5, 4.5], set: [['shell', 0, -3, 0, 4.4], ['windpump', 8.5, -4, 0, 1.4], ['ruin', -8.5, 1, 1.2, 3], ['skull', -6, 6, 0.4, 0.5], ['barrels', 6, 2, 0.4, 1]] },
    { by: 'totem', box: [2.6, -2.6], set: [['cairn', -5, 0, 0.6, 1], ['cairn', 5, 0, -0.6, 1], ['totem', 0, -5, 0, 1, 1.25], ['campfire', 0, 2, 0, 1], ['skull', 7, -5, -0.8, 0.5]] },
    { by: 'steamtank', box: [-4.5, 2], set: [['steamtank', 0, -2, 0.7, 3.4], ['flag', 3.6, 1.5, 0, 0.3], ['sandbags', 0, 5, 0, 1.5], ['bones', 5, -4, 1, 0], ['hulk', 8, -6, 2.1, 2]] },
    { by: 'hoodoo', box: [0, 1], set: [['hoodoo', -5.5, -3, 0, 2.8, 1.2], ['hoodoo', 5.5, -5, 1, 2.8, 1], ['cairn', 5, 4, 0, 1], ['bones', -4, 5, 0.6, 0]] },
    { by: 'cart', box: [2.8, 0.5], set: [['cart', 0, 0, 0.8, 1.6], ['tent', -6, -4, 0.7, 1.8], ['lookout', 3, -9, 0, 2], ['skull', 7, 3, 0.4, 0.5], ['barrels', -5, 3, 0, 1]] },
    { by: 'traction', box: [4.2, 0], set: [['traction', 0, 0, 0.9, 2], ['derrick', 5, -9, 0, 2.6], ['cairn', -6, 2, 0, 1], ['bones', -4, -6, 0.3, 0]] },
  ],
};

export class Terrain {
  /** Клеток и точек по стороне, метров по стороне и до края. */ readonly cells: number; readonly n: number; readonly size: number; readonly half: number; /** Середина и северо-западный угол в общих координатах. */ readonly cx: number; readonly cz: number; readonly x0: number; readonly z0: number;
  readonly lay: Layout; gates: Gate[]; /** Города и приметные места этой локации. */ towns: TownId[]; places: PoiId[]; spots: Record<string, P2>; farmland: [number, number, number][];
  heights: Float32Array; /** Насколько земля мокрая, от 0 до 1. */ damp = 0;
  roads: Road[] = []; ways: Way[] = [];
  props: Prop[] = []; fields: Field[] = []; river: RoadPoint[] = []; bridges: { x: number; z: number; y: number; yaw: number; width: number }[] = []; wires: number[][] = []; bases: Base[] = []; finds: Find[] = [];
  readonly seed: number;
  private buckets = new Map<number, { road: Road; i: number }[]>(); private wet = new Map<number, RoadPoint[]>();
  /** Простор вокруг дорог, реки и жилья: хребты растут только вдали от них. */
  private open: Float32Array; /** Земля нового побережья. У прежних локаций её нет. */ readonly relief: Relief | null = null; /** Посёлки нового побережья. */ readonly sites: Site[];

  constructor(seed = 1921, readonly land: LandId = 'home') {
    this.sites = LANDS[land].sites ?? []; this.seed = seed; const L = this.lay = LANDS[land], N = this.n = L.cells + 1, on = (l: number[][]) => l.map(([x, z]) => [x! + L.x, z! + L.z]), HALF = this.half = (this.size = L.cells * CELL) / 2; this.cells = L.cells;
    this.cx = L.x; this.cz = L.z; this.x0 = L.x - HALF; this.z0 = L.z - HALF; this.heights = new Float32Array(N * N); this.open = new Float32Array(N * N).fill(400);
    const here = (p: P2) => Math.abs(p.x - L.x) < HALF && Math.abs(p.z - L.z) < HALF; this.towns = keys(TOWNS).filter((t) => here(TOWNS[t])); this.places = keys(POIS).filter((t) => here(POIS[t]));
    this.spots = Object.fromEntries([...this.places.filter((k) => !POIS[k].hid && k !== RUINS.place && !ARENAS.some((a) => a.place === k)).map((k) => [k, POIS[k]]), ...Object.entries(L.scenery).map(([k, p]) => [k, { x: p.x + L.x, z: p.z + L.z }])]); this.farmland = L.farms.map(([x, z, a]) => [x + L.x, z + L.z, a]);
    this.gates = L.gates.map((g) => ({ ...g, x: L.at[g.id][0] + L.x, z: L.at[g.id][1] + L.z }));
    const MAIN = on(L.main), TRACK = on(L.track), SPURS = L.spurs.map(on), CROWN = L.tracks.map(on), WIDE = L.mains.map(on), RIVER = on(L.river), HERMIT = on(L.hermit), FARMS = this.farmland, SPOTS = this.spots;
    const lines = [MAIN, TRACK, ...SPURS, ...CROWN, ...WIDE].map((l) => spline(l, 32)).flat(), dots: (readonly [P2, number])[] = [...lines.map((p) => [p, 0] as const), ...spline(RIVER, 40).map((p) => [p, -20] as const), ...this.towns.map((t) => [TOWNS[t], -110] as const), ...keys(SPOTS).map((t) => [SPOTS[t]!, -10] as const), ...FARMS.map((f) => [{ x: f[0], z: f[1] }, -40] as const)];
    // Базы стоят в ущельях: хребты подступают к самому просёлку, а во дворе ровно.
    const holds = L.forts.map((f) => ({ f, at: { x: f.x + L.x, z: f.z + L.z }, lane: spline([[f.x + L.x, f.z + L.z], ...on(f.lane)], 32) })); for (const h of holds) { dots.push([h.at, -25]); for (const p of h.lane) dots.push([p, 16]); }
    if (L.shape) this.relief = new Relief(L.shape, L.river, HALF, (x, z) => this.noise(x, z)); else for (const [p, near] of dots) this.eachNear(p.x, p.z, 300, (k, d) => { if (d + near < this.open[k]!) this.open[k] = d + near; });
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++)
      this.heights[j * N + i] = this.base(i * CELL + this.x0, j * CELL + this.z0, this.open[j * N + i]!);
    for (const h of holds) this.gorge(h.at, h.lane);
    this.flattenTowns();
    this.makeRoad('main', 10, MAIN);
    this.makeRoad('track', 6.5, TRACK);
    // На новом побережье съезды отходят и от дорог второго кольца, поэтому их кладут последними: высоту начала задаёт уже готовая дорога.
    if (!this.relief) for (const l of SPURS) this.makeRoad('spur', 5.5, l);
    for (const l of CROWN) this.makeRoad('track', 7, l);
    for (const l of WIDE) this.makeRoad('main', 9, l);
    if (this.relief) for (const l of SPURS) this.makeRoad('spur', 5.5, l);
    // Русло нужно лагерям раньше, чем его прорежут: просёлки не должны упираться в воду.
    for (const p of spline(RIVER, 5)) this.soak({ ...p, y: 0 });
    this.settle(new Rng(seed + 19)); this.wet.clear();
    // Дом картографа ставим после лагерей, чтобы они остались на прежних местах.
    for (const k of this.places) if (POIS[k].hid) { const p = POIS[k], y = this.height(p.x, p.z); this.spots[k] = p; this.eachNear(p.x, p.z, 74, (n, d) => { this.heights[n] = lerp(y, this.heights[n]!, smooth(26, 72, d)); }); this.trail = this.makeRoad('spur', 5, HERMIT); }
    if (this.places.includes(RUINS.place)) { const p = POIS[RUINS.place], y = this.height(p.x, p.z); this.spots[RUINS.place] = p; this.eachNear(p.x, p.z, 190, (n, d) => { this.heights[n] = lerp(y, this.heights[n]!, smooth(RUIN_R, 188, d)); }); this.waste = { x: p.x, z: p.z, road: this.makeRoad('spur', 6, RUINS.road.map(([x, z]) => [x! + p.x, z! + p.z])) }; }
    // Двор арены идёт за уклоном дороги, поэтому саму дорогу ровнять не нужно.
    for (const a of ARENAS) if (a.land === land) { const flat = this.height(a.x, a.z), way = this.roads.filter((r) => r.id === 'main').flatMap((r) => r.pts).filter((p) => dist2(p, a) < a.r + 60); this.eachNear(a.x, a.z, a.r + 46, (n, d) => { const x = (n % this.n) * CELL + this.x0, z = Math.floor(n / this.n) * CELL + this.z0, y = way.length ? way.reduce((b, p) => (dist2(p, { x, z }) < dist2(b, { x, z }) ? p : b)).y : flat; this.heights[n] = lerp(y + this.noise(x / 26, z / 26) * 0.5, this.heights[n]!, smooth(a.r, a.r + 44, d)); }); }
    this.carveRoads(); if (this.relief) this.soften();
    this.carveRiver(RIVER);
    this.plug();
    this.placeProps(new Rng(seed + 7));
    this.scatterFinds(new Rng(seed + 71));
    // Арену расчищаем последней: остальной мир остаётся на прежних местах.
    for (const a of ARENAS) if (a.land === land) { const off = (p: P2) => dist2(p, a) > a.r + 2, keep = this.props.filter((p) => off(p) || p.kind === 'pole' || p.kind === 'milestone'); this.props.length = 0; for (const p of keep) this.props.push(p); this.finds = this.finds.filter(off); this.spots[a.place] = POIS[a.place]; layArena(this, a, new Rng(seed + 101), (k, x, z, rot, s, r, tint) => this.add(k, x, z, rot, s, r, tint)); }
    if (L.ledge) this.layLedge(L.ledge);
    if (this.relief) layDistricts(this, new Rng(seed + 523), (k, x, z, rot, s, r, tint, v) => this.add(k, x, z, rot, s, r, tint, v));
    layDecor(this, new Rng(seed + 157), (k, x, z, rot, s, r, tint, v) => this.add(k, x, z, rot, s, r, tint, v));
    layRoadside(this, new Rng(seed + 211), (k, x, z, rot, s, r, tint, v) => this.add(k, x, z, rot, s, r, tint, v));
    layFences(this, new Rng(seed + 433), (k, x, z, rot, s, r, tint, v) => this.add(k, x, z, rot, s, r, tint, v));
    this.dullness();
  }

  /** Заправки у дороги, посты фракций и места прошлых боёв. */ pumps: Pump[] = []; posts: Post[] = []; battles: P2[] = [];
  /** Горная дорога по уступу. Её прокладывают после всего, чтобы остальной мир остался на прежних местах. */ ledge: Ledge | null = null;
  private layLedge(plan: LedgePlan) {
    const step = 4, line = plan.line.map(([x, z]) => [x! + this.cx, z! + this.cz]); for (const i of [0, line.length - 1]) { const [x, z] = line[i]! as [number, number], r = this.nearestRoad(x, z)!, p = r.road.pts[r.i]!; line[i] = [p.x, p.z]; }
    // У больших дорог полотно лежит на готовой обочине, подъём начинается за ней.
    const flat = spline(line, step), n = flat.length, EDGE = 8, low = (i: number) => this.height(flat[i]!.x, flat[i]!.z), a = low(EDGE), b = low(n - 1 - EDGE); let ys = flat.map((_, i) => (i < EDGE || i > n - 1 - EDGE ? low(i) : Math.min(plan.top, a + (i - EDGE) * step * plan.grade, b + (n - 1 - EDGE - i) * step * plan.grade)));
    for (let pass = 0; pass < 24; pass++) ys = ys.map((y, i) => (i < EDGE || i > n - 1 - EDGE ? y : (ys[i - 1]! + y + ys[i + 1]!) / 3));
    const pts = flat.map((p, i) => ({ ...p, y: ys[i]! })), L = new Ledge(plan, pts, step, (i) => this.noise(i * 0.55, 71)), src = this.heights.slice(), done = new Set<number>();
    for (const p of pts) this.eachNear(p.x, p.z, 72, (k) => {
      if (done.has(k)) return; done.add(k); const x = (k % this.n) * CELL + this.x0, z = Math.floor(k / this.n) * CELL + this.z0, r = this.nearestRoad(x, z), hold = r ? smooth(r.road.width / 2 + 2, r.road.width / 2 + 24, r.d) : 1;
      this.heights[k] = lerp(src[k]!, L.shape(x, z, src[k]!), hold);
    });
    L.settle((x, z) => this.height(x, z)); this.ledge = L; const road: Road = { id: 'ledge', width: plan.half * 2 - 0.3, step, pts }; this.roads.push(road); this.index(road);
    const keep = this.props.filter((p) => { const f = L.find(p.x, p.z, true)!; return Math.abs(f.s) > f.row.half + 13 || p.kind === 'pole' || p.kind === 'milestone'; }); this.props.length = 0;
    for (const p of keep) { if (Math.abs(p.x - this.cx) < 1e5 && done.size && L.find(p.x, p.z, true)!.s ** 2 < 5200) p.y = this.height(p.x, p.z); this.props.push(p); }
    // Наверху площадка с видом: здесь можно разъехаться, и здесь же ящик для того, кто доехал.
    const top = L.rows[Math.round(plan.yard[0] * (n - 1))]!, at = (a: number, s: number) => ({ x: top.x + top.nx * s - top.nz * a, z: top.z + top.nz * s + top.nx * a }), c = at(4, 5.2), f = at(-4, 5.6), yaw = Math.atan2(-top.nx, -top.nz);
    this.add('cairn', f.x, f.z, 0, 1, 1); this.finds.push({ ...c, yaw, by: 'cairn', n: 900 });
  }

  private hash(x: number, z: number): number {
    let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(this.seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /** Плавный шум в диапазоне −1…1. */
  noise(x: number, z: number): number {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    return lerp(lerp(this.hash(ix, iz), this.hash(ix + 1, iz), u), lerp(this.hash(ix, iz + 1), this.hash(ix + 1, iz + 1), u), v) * 2 - 1;
  }
  /** Берег. У Порт-Мёрси море подходит вплотную к складам. */
  shore(z: number): number { if (!this.lay.sea) return -1e6; if (this.relief) return this.quay(z); return -1085 + 92 * Math.exp(-(((z - 660) / 230) ** 2)) + (34 * Math.sin(z / 150 + 1) + 16 * Math.sin(z / 57)) * (1 - 0.7 * Math.exp(-(((z - 660) / 200) ** 2))); }

  /** Метры до моря: на суше больше нуля, в море меньше. */
  inland(x: number, z: number): number { return this.relief ? this.relief.inland(x - this.cx, z - this.cz) : x - this.shore(z); }
  /** Берег напротив Порт-Мёрси: идём от площади на запад, пока не кончится суша. */
  private quay(z: number): number { let x = TOWNS.port.x; while (this.inland(x, z) > 0 && x > this.x0) x -= 1; return x; }
  private base(x: number, z: number, open: number): number {
    if (this.relief) return this.relief.height(x - this.cx, z - this.cz);
    const d = x - this.shore(z);
    if (d < 0) return Math.max(-7, d * 0.11);
    const inland = smooth(20, 420, d);
    let h = Math.min(d * 0.05, 3);
    h += inland * (this.noise(x / 190, z / 190) * 10 + this.noise(x / 520 + 7, z / 520) * 14 + 13) + smooth(10, 120, d) * this.noise(x / 62, z / 62) * 3.2 + this.noise(x / 22, z / 22) * 0.45;
    // Хребты: тянутся гребнями, разрываются перевалами и не подходят к дорогам.
    const far = smooth(48, 185, open) * smooth(140, 420, d);
    if (far > 0) {
      // Координаты повёрнуты и изогнуты, иначе гребни ложатся по сетке шума.
      const wx = x + this.noise(x / 210 + 3, z / 210) * 110 + this.noise(x / 70, z / 70 + 9) * 22, wz = z + this.noise(x / 210 - 17, z / 210 + 5) * 110, u = wx * 0.82 + wz * 0.57, v = wz * 0.82 - wx * 0.57;
      const a = 1 - Math.abs(this.noise(u / 300 + 21, v / 430 - 8)), c = 1 - Math.abs(this.noise(u / 150 - 5, v / 190 + 31)), pass = smooth(-0.5, 0.2, this.noise(x / 390 - 13, z / 390 + 3));
      h += far * (Math.pow(a, 3.4) * 78 * (0.6 + 0.4 * c) * pass + Math.pow(c, 3.5) * 18);
    }
    const edge = this.half - 130, rim = Math.max(0, (this.lay.sea ? x - this.cx : Math.abs(x - this.cx)) - edge, Math.abs(z - this.cz) - edge);
    if (rim > 0) h += Math.pow(rim / 130, 1.6) * 80 * smooth(-20, 80, d) * (0.8 + 0.35 * this.noise(x / 40, z / 40));
    return Math.max(h, 0.5 * smooth(0, 14, d));
  }

  /** Горная стена за тоннелями: дорога упирается в скалу, а в скале чёрное устье. */
  private plug() { for (const g of this.gates) { const y = this.height(g.x, g.z), s = Math.sign(Math.sin(g.yaw)); this.eachNear(g.x, g.z, 90, (k) => { const d = ((k % this.n) * CELL + this.x0 - g.x) * s; if (d > 5) this.heights[k] = Math.max(this.heights[k]!, y + 13 + smooth(5, 26, d) * 34); }); } }

  /** Скалы вокруг базы: проехать к ней можно только по просёлку. Вдоль забора остаётся место для объезда. */
  private gorge(at: P2, lane: P2[]) {
    const y = this.height(at.x, at.z), near = lane.filter((p) => dist2(p, at) < 300);
    this.eachNear(at.x, at.z, 230, (k, d) => {
      const x = (k % this.n) * CELL + this.x0, z = Math.floor(k / this.n) * CELL + this.z0; let way = 1e9; near.forEach((p, i) => { const q = near[i + 1] ?? p, L = dist2(p, q) || 1, t = clamp(((x - p.x) * (q.x - p.x) + (z - p.z) * (q.z - p.z)) / (L * L), 0, 1); way = Math.min(way, Math.hypot(p.x + (q.x - p.x) * t - x, p.z + (q.z - p.z) * t - z)); });
      const ring = smooth(66, 108, d) * (1 - smooth(140, 228, d)) * smooth(20, 56, way), top = y + 34 + this.noise(x / 34, z / 34) * 9 + this.noise(x / 13, z / 13) * 2.5; if (ring > 0) this.heights[k] = lerp(this.heights[k]!, Math.max(this.heights[k]!, top), ring);
    });
  }

  private flattenTowns() {
    const SPOTS = this.spots;
    for (const id of this.towns) {
      if (id === 'dora') continue; // Дно карьера ровное само.
      const t = TOWNS[id];
      const wide = !!this.relief, y = clamp(this.height(t.x, t.z), wide ? 4 : 3, wide ? 38 : 1e3);
      this.eachNear(t.x, t.z, wide ? 220 : 130, (k, d) => { if (!wide || this.heights[k]! > 0) this.heights[k] = lerp(y, this.heights[k]!, wide ? smooth(84, 215, d) : smooth(68, 128, d)); });
    }
    for (const s of this.sites) if (s.flat) { const y = clamp(this.height(s.x, s.z), ...(s.y ?? [4, 1e3])); this.eachNear(s.x, s.z, s.flat + 75, (k, d) => { if (this.heights[k]! > 0) this.heights[k] = lerp(y, this.heights[k]!, smooth(s.flat! * 0.8, s.flat! + 74, d)); }); }
    for (const id of keys(SPOTS)) {
      const t = SPOTS[id]!; if (this.sites.some((s) => s.flat && dist2(s, t) < s.flat)) continue;
      const y = this.height(t.x, t.z);
      this.eachNear(t.x, t.z, 64, (k, d) => { this.heights[k] = lerp(y, this.heights[k]!, smooth(24, 62, d)); });
    }
  }
  private eachNear(x: number, z: number, r: number, f: (k: number, d: number) => void) {
    const N = this.n;
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / CELL)), i1 = Math.min(N - 1, Math.ceil((x + r - this.x0) / CELL));
    const j0 = Math.max(0, Math.floor((z - r - this.z0) / CELL)), j1 = Math.min(N - 1, Math.ceil((z + r - this.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(i * CELL + this.x0 - x, j * CELL + this.z0 - z);
      if (d <= r) f(j * N + i, d);
    }
  }

  private makeRoad(id: Road['id'], width: number, ctrl: number[][]): Road {
    const step = 4;
    const flat = spline(ctrl, step);
    let ys = flat.map((p) => this.height(p.x, p.z)); if (id === 'dirt') ys[ys.length - 1] = this.nearestRoad(flat.at(-1)!.x, flat.at(-1)!.z)?.y ?? ys.at(-1)!;
    // К тоннелю дорога поднимается полого: последние двести метров прорезают гору, а не лезут на неё.
    for (const back of [false, true]) if (id !== 'dirt' && this.gates.some((g) => dist2(g, flat.at(back ? -1 : 0)!) < 60)) { const n = ys.length, lift = step * (this.land === 'high' ? 0.09 : 0.13), at = (k: number) => (back ? n - 1 - k : k), y0 = ys[at(56)]!; for (let k = 0; k < 56; k++) ys[at(k)] = y0 + clamp(ys[at(k)]! - y0, -(56 - k) * lift, (56 - k) * lift); }
    // На новом побережье дороги сходятся на склонах: конец берёт высоту той дороги, в которую упирается.
    const wild = !!this.relief; if (wild && id !== 'dirt') for (const back of [false, true]) { const k = back ? ys.length - 1 : 0, e = flat[k]!, r = this.nearestRoad(e.x, e.z); ys[k] = r && r.d < 9 ? r.y : ys[back ? k - 8 : 8]!; }
    for (let pass = 0; pass < 130; pass++) ys = ys.map((y, i) => (i === 0 || i === ys.length - 1 ? y : (ys[i - 1]! + y + ys[i + 1]!) / 3));
    // Слишком крутой подъём растягиваем на соседние точки. Концы стоят на месте.
    const steep = step * (wild && id !== 'dirt' ? 0.17 : id !== 'dirt' ? 0.27 : this.land === 'high' ? 0.18 : 0.23); for (let pass = 0; pass < (wild ? 900 : 60); pass++) for (let i = wild ? 0 : 1; i < ys.length - (wild ? 1 : 2); i++) { const d = ys[i + 1]! - ys[i]!, over = Math.abs(d) - steep; if (over > 0) { const k = (over / 2) * Math.sign(d), a = wild && i === 0 ? 0 : wild && i === ys.length - 2 ? 2 : 1; ys[i]! += k * a; ys[i + 1]! -= k * (2 - a); } }
    const road: Road = { id, width, step, pts: flat.map((p, i) => ({ ...p, y: ys[i]! })) };
    this.roads.push(road); this.index(road); return road;
  }
  /** Дорога становится видна поиску ближайшей. */
  private index(road: Road) {
    road.pts.forEach((p, i) => {
      const key = this.bucket(p.x, p.z);
      let list = this.buckets.get(key);
      if (!list) this.buckets.set(key, (list = []));
      list.push({ road, i });
    });
  }
  private bucket(x: number, z: number) { return Math.floor((x - this.x0) / 32) * 1000 + Math.floor((z - this.z0) / 32); }

  private carveRoads() {
    const N = this.n, best = new Float32Array(N * N).fill(1e9), target = new Float32Array(N * N), /** На новом побережье склон начинается у самой обочины. */ cut = this.relief ? 34 : 58, W = cut;
    for (const road of this.roads) for (const p of road.pts) this.eachNear(p.x, p.z, W + 6, (k, d) => {
      const rel = d - road.width / 2;
      if (rel < best[k]!) { best[k] = rel; target[k] = p.y; }
    });
    for (let k = 0; k < best.length; k++) if (best[k]! < W) { const h = this.heights[k]!, t = target[k]!; this.heights[k] = lerp(t, h, smooth(this.relief ? 4 : 5, this.relief ? Math.min(W, 12 + Math.abs(h - t) * 1.5) : Math.min(W, 26 + Math.abs(h - t) * 2.4), best[k]!)); }
  }

  /** Река режет карту пополам. У дорог остаётся насыпь, там стоят мосты. */
  private carveRiver(RIVER: number[][]) {
    const N = this.n;
    const pts = spline(RIVER, 5); let bed = 1e9;
    this.river = pts.map((p) => { bed = Math.min(bed, this.height(p.x, p.z) - 3); return { ...p, y: Math.max(bed + 0.9, 0.02) }; });
    for (const p of this.river) this.soak(p);
    const src = this.heights.slice(), out = this.heights;
    for (const p of this.river) this.eachNear(p.x, p.z, 48, (k, d) => {
      const x = (k % N) * CELL + this.x0, z = Math.floor(k / N) * CELL + this.z0, h = src[k]!, floor = Math.min(p.y - 0.95, h); if (h - floor < 0.05) return;
      const r = this.nearestRoad(x, z), hold = r ? smooth(r.road.width / 2 + 1, r.road.width / 2 + 24, r.d) : 1, want = lerp(floor, h, smooth(5, Math.min(46, 9 + (h - floor) * 2.6), d));
      out[k] = Math.min(out[k]!, lerp(h, want, hold));
    });
    // Мост нужен только там, где дорога и правда пересекает реку.
    for (const road of this.roads) {
      if (this.relief) { this.span(road); continue; }
      let best = 1e9, at = 0; road.pts.forEach((q, i) => { const d = this.riverDist(q.x, q.z); if (d < best) { best = d; at = i; } }); if (best > 7) continue;
      const p = road.pts[at]!, a = road.pts[at - 1]!, b = road.pts[at + 1]!; this.bridges.push({ x: p.x, z: p.z, y: p.y, yaw: Math.atan2(b.x - a.x, b.z - a.z), width: road.width });
    }
  }
  /** Новая река петляет, и дорога пересекает её не раз: мост встаёт на каждом пересечении. */
  private span(road: Road) {
    const d = road.pts.map((q) => this.riverDist(q.x, q.z)); let last = -40;
    for (let i = 2; i < d.length - 2; i++) { if (d[i]! > 7 || i - last < 14 || [-4, -3, -2, -1, 1, 2, 3, 4].some((k) => (d[i + k] ?? 99) < d[i]!)) continue; last = i; const p = road.pts[i]!, a = road.pts[i - 1]!, b = road.pts[i + 1]!; this.bridges.push({ x: p.x, z: p.z, y: p.y, yaw: Math.atan2(b.x - a.x, b.z - a.z), width: road.width }); }
  }
  private soak(p: RoadPoint) { const k = this.bucket(p.x, p.z), l = this.wet.get(k); if (l) l.push(p); else this.wet.set(k, [p]); }
  /** Расстояние до русла, не точнее пяти метров. Дальше сорока метров ответ всегда «далеко». */
  riverDist(x: number, z: number): number { let b = 1e9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const l = this.wet.get(this.bucket(x + i * 32, z + j * 32)); if (l) for (const p of l) { const d = Math.hypot(p.x - x, p.z - z); if (d < b) b = d; } } return b; }

  /** Ближайшая точка дороги в радиусе около 30 м, иначе null. С big просёлки к лагерям не считаются: по ним мирные не ездят. */
  nearestRoad(x: number, z: number, big = false): { road: Road; i: number; d: number; y: number } | null {
    let out: { road: Road; i: number; d: number; y: number } | null = null, rel = 1e9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = this.buckets.get(this.bucket(x + a * 32, z + b * 32));
      if (list) for (const e of list) {
        if (big && (e.road.id === 'dirt' || e.road.id === 'ledge')) continue; const p = e.road.pts[e.i]!, d = Math.hypot(p.x - x, p.z - z), r = d - e.road.width / 2;
        if (r < rel) { rel = r; out = { road: e.road, i: e.i, d, y: p.y }; }
      }
    }
    return out;
  }

  /** Высота той же треугольной сетки, которую видит игрок и по которой едут колёса. */
  height(x: number, z: number): number {
    const shelf = this.ledge?.height(x, z); if (shelf !== null && shelf !== undefined) return shelf;
    const N = this.n, gx = clamp((x - this.x0) / CELL, 0, this.cells - 1e-4), gz = clamp((z - this.z0) / CELL, 0, this.cells - 1e-4);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * N + i;
    const a = this.heights[k]!, b = this.heights[k + 1]!, c = this.heights[k + N]!, d = this.heights[k + N + 1]!;
    return fz > fx ? a + (c - a) * fz + (d - c) * fx : a + (b - a) * fx + (d - b) * fz;
  }

  /** Метры до ближайшего места, куда стоит ехать: дороги, города, лагеря, находки, жилы, точки заданий. */ private idle: Float32Array | null = null;
  private dullness() {
    const f = new Float32Array(this.n * this.n).fill(BOG.far), near = (p: P2, own: number) => { if (!this.outside(p.x, p.z, -BOG.far)) this.eachNear(p.x, p.z, BOG.far + own, (k, d) => { if (d - own < f[k]!) f[k] = Math.max(0, d - own); }); };
    for (const r of this.roads) { const gap = Math.max(1, Math.round(14 / r.step)); r.pts.forEach((p, i) => { if (i % gap === 0) near(p, 0); }); }
    for (const t of this.towns) near(TOWNS[t], 150); for (const g of this.gates) near(g, 60); for (const b of this.bases) near(b, yard(b)); for (const c of this.finds) near(c, 20); for (const c of [...this.pumps, ...this.posts, ...this.battles]) near(c, 30); for (const p of this.places) near(POIS[p], 60); for (const p of Object.values(this.spots)) near(p, 30); for (const c of this.fields) near(c, 40); for (const p of this.props) if (SIGHTS.has(p.kind)) near(p, 20);
    for (const a of ARENAS) if (a.land === this.land) near(a, a.r); for (const d of WILDS.digs) near(d, 30); for (const q of keys(QUESTS)) for (const st of QUESTS[q].stages) { if (st.x !== undefined && st.z !== undefined) near({ x: st.x, z: st.z }, 30); for (const s of st.spots ?? []) near(s, 30); }
    this.idle = f;
  }
  /** Грязь лежит только там, где нет ничего интересного: она подсказывает, что сюда ехать незачем. */
  mud(x: number, z: number): boolean {
    if (!this.idle || (this.relief ? this.inland(x, z) < 300 || this.steep(x, z) > 0.2 : x <= -660)) return false; const i = clamp(Math.round((x - this.x0) / CELL), 0, this.cells), j = clamp(Math.round((z - this.z0) / CELL), 0, this.cells), d = this.idle[j * this.n + i]!;
    return d > BOG.near && this.noise(x / 46 + 40, z / 46 - 17) > BOG.level;
  }

  surface(x: number, z: number): Surface {
    if (this.height(x, z) < -0.25) return 'water';
    const r = this.nearestRoad(x, z);
    if (r && r.d < r.road.width / 2 + 0.6) return r.road.id === 'main' ? 'road' : 'track';
    for (const id of this.towns) if (dist2(TOWNS[id], { x, z }) < 46) return 'track';
    if (this.riverDist(x, z) < 6.5) return 'water';
    if (this.inland(x, z) < 42) return 'sand';
    return this.mud(x, z) ? 'mud' : 'grass';
  }

  /** Пересечение луча курсора с землёй. */
  raycast(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, max = 500) {
    let prev = 0;
    for (let t = 0; t < max; t += 3) {
      const y = o.y + d.y * t;
      if (y < Math.max(0, this.height(o.x + d.x * t, o.z + d.z * t))) {
        let a = prev, b = t;
        for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (o.y + d.y * m < Math.max(0, this.height(o.x + d.x * m, o.z + d.z * m))) b = m; else a = m; }
        return { x: o.x + d.x * b, y: o.y + d.y * b, z: o.z + d.z * b };
      }
      prev = t;
    }
    return { x: o.x + d.x * max, y: o.y + d.y * max, z: o.z + d.z * max };
  }

  private add(kind: PropKind, x: number, z: number, rot = 0, s = 1, r = 0, tint = 0.5, v?: number) {
    this.props.push({ kind, x, z, y: this.height(x, z), rot, s, r, tint, ...(v === undefined ? {} : { v }) });
  }

  /** Ближе m метров к краю карты или за ним. */
  outside(x: number, z: number, m = 0) { return Math.abs(x - this.cx) > this.half - m || Math.abs(z - this.cz) > this.half - m; }

  /** Свободно ли место: дороги, река, города, находки и поля не застраиваются. */
  clear(x: number, z: number, road: number, poi = 30, town = 100): boolean {
    const r = this.nearestRoad(x, z);
    if (r && r.d < r.road.width / 2 + road) return false;
    if (this.relief?.hole(x, z)) return false; for (const s of this.sites) if (dist2(s, { x, z }) < s.r) return false;
    if (this.outside(x, z, 25) || this.gates.some((g) => dist2(g, { x, z }) < 34) || this.height(x, z) < 0.3 || this.riverDist(x, z) < 15) return false;
    for (const id of this.towns) if (dist2(TOWNS[id], { x, z }) < town) return false; if (this.waste && dist2(this.waste, { x, z }) < RUIN_R) return false;
    if (poi) for (const k in this.spots) if (dist2(this.spots[k]!, { x, z }) < poi) return false;
    for (const f of this.fields) { const c = Math.cos(f.rot), q = Math.sin(f.rot), dx = x - f.x, dz = z - f.z; if (Math.abs(dx * c - dz * q) < f.w / 2 + 3 && Math.abs(dx * q + dz * c) < f.d / 2 + 3) return false; }
    return !WILDS.digs.some((d) => dist2(d, { x, z }) < 17) && !this.bases.some((b) => dist2(b, { x, z }) < yard(b) + 16);
  }

  private placeProps(rng: Rng) {
    this.farms(rng); this.dens(new Rng(this.seed + 19)); this.roadside(rng); this.landmarks(rng); for (const t of this.towns) layTown(this, t, new Rng(this.seed + TOWNS[t].x), (k, x, z, rot, s, r, tint, v) => this.add(k, x, z, rot, s, r, tint, v)); this.forest(new Rng(this.seed + 31));
    // Лагерный хлам у кривого просёлка мог лечь прямо на дорогу. Постройка стоит от большой дороги дальше: об её угол бьётся любой, кто срезал поворот.
    const wide = new Set<PropKind>(['shed', 'house', 'barn', 'warehouse', 'tank', 'cabin', 'shell', 'lair', 'ruin', 'windpump', 'mill', 'chapel']);
    const free = this.props.filter((p) => { const r = p.r > 0 ? this.nearestRoad(p.x, p.z) : null; const big = p.r > 0 && wide.has(p.kind) ? this.nearestRoad(p.x, p.z, true) : null; return (!r || r.d > r.road.width / 2 + Math.min(p.r * p.s, 1.2)) && (!big || big.d > big.road.width / 2 + Math.max(p.r * p.s, 3.4) + 1.5); }); this.props.length = 0; for (const p of free) this.props.push(p);
    this.hermit(new Rng(this.seed + 83)); if (this.waste) layRuins(this, this.waste.road, new Rng(this.seed + 97), (k, x, z, rot, s, r, tint) => this.add(k, x, z, rot, s, r, tint));
    for (const g of this.gates) this.add('portal', g.x, g.z, g.yaw, 1, 0);
    for (const b of this.bridges) this.props.push({ kind: 'bridge', x: b.x, z: b.z, y: b.y + 0.12, rot: b.yaw, s: b.width / 10, r: 0, tint: 0.6 });
    for (let i = 4; i < this.river.length - 4; i += 1) for (const s of [-1, 1]) if (rng.chance(0.5)) { const p = this.river[i]!, q = this.river[i + 1]!, l = dist2(p, q) || 1, o = s * rng.range(6, 9), x = p.x + ((q.z - p.z) / l) * o, z = p.z - ((q.x - p.x) / l) * o; const r = this.nearestRoad(x, z); if (!r || r.d > r.road.width / 2 + 3) this.add('reeds', x, z, rng.range(0, 6), rng.range(0.8, 1.5), 0, rng.next()); }
    // Рощи: лес держится шумовых пятен, между ними остаётся простор для манёвра.
    const solid = new Set<number>(), tile = (x: number, z: number) => Math.round((x - this.x0) / 9) * 1000 + Math.round((z - this.z0) / 9); for (const p of this.props) if (p.r > 1) for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) solid.add(tile(p.x + a * 9, p.z + b * 9));
    const reach = this.half - 20, dry = this.land === 'high'; for (let n = 0, all = Math.round(30000 * (this.size / 3072) ** 2); n < all; n++) {
      const x = this.cx + rng.range(-reach, reach), z = this.cz + rng.range(-reach, reach), d = this.inland(x, z);
      if (d < 45) continue;
      const south = dry ? smooth(-310, 600, z) : 0, g = this.noise(x / 85 + 9, z / 85 + 3), coast = 1 - smooth(150, 420, d), wet = this.riverDist(x, z) < 42 ? 0.18 : 0;
      if (solid.has(tile(x, z))) continue;
      if (this.relief) { this.wild(rng, x, z, g + wet, d); continue; }
      // Голые гребни: на крутом склоне остаются только камни.
      const y = this.height(x, z), steep = this.steep(x, z); if (steep > 0.55 || y > 52) { if (rng.chance(0.12) && this.clear(x, z, 8)) this.add('rock', x, z, rng.range(0, 6.28), rng.range(0.8, 2.6), 1, rng.next()); continue; }
      if (dry) { this.arid(rng, x, z, g + wet, rng.chance(south)); continue; }
      if (g > 0.27 - coast * 0.2 - wet && this.clear(x, z, 9) && rng.chance(0.7)) { const pine = rng.chance(0.25 + coast * 0.6); if (g > 0.42 && rng.chance(0.45) && this.clear(x, z, 9, 44, 112)) this.add(pine ? 'fir' : 'oak', x, z, rng.range(0, 6.28), rng.range(0.8, 1.35), 1, rng.next()); else this.add(pine ? 'pine' : 'tree', x, z, rng.range(0, 6.28), rng.range(0.75, 1.4), 0.5, rng.next()); }
      else if (g < -0.25 && rng.chance(0.1) && this.clear(x, z, 8)) this.add('rock', x, z, rng.range(0, 6.28), rng.range(0.6, 2.1), 1, rng.next());
      else if (rng.chance(0.22) && this.clear(x, z, 2)) this.add(rng.chance(0.3) ? 'flowers' : 'bush', x, z, rng.range(0, 6.28), rng.range(0.6, 1.3), 0, rng.next());
    }
  }

  /** Сглаживает крутые откосы нового побережья: на сетке в шесть метров они иначе идут зубцами. Полотно дорог не трогает. */
  private soften() {
    const N = this.n, H = this.heights, pts = new Uint8Array(N * N); for (const r of this.roads) for (const p of r.pts) this.eachNear(p.x, p.z, r.width / 2 + 5, (k) => { pts[k] = 1; });
    for (let pass = 0; pass < 3; pass++) { const was = H.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (pts[k]) continue; const e = Math.max(Math.abs(was[k + 1]! - was[k - 1]!), Math.abs(was[k + N]! - was[k - N]!)) / (CELL * 2), w = smooth(0.35, 0.8, e); if (w <= 0) continue; const m = (was[k]! * 4 + (was[k - 1]! + was[k + 1]! + was[k - N]! + was[k + N]!) * 2 + was[k - N - 1]! + was[k - N + 1]! + was[k + N - 1]! + was[k + N + 1]!) / 16; H[k] = lerp(was[k]!, m, w); } }
  }
  /** Растительность нового побережья: на Лесном хребте и у моря густой лес, в долине рощи, в каньоне редкие сосны, у шахты почти ничего. */
  private wild(rng: Rng, x: number, z: number, g: number, d: number) {
    const R = this.relief!, y = this.height(x, z), e = this.steep(x, z), turn = () => rng.range(0, 6.28), put = (k: PropKind, gap: number, from: number, to: number, r: number) => { if (this.clear(x, z, gap)) this.add(k, x, z, turn(), rng.range(from, to), r, rng.next()); };
    if (e > (x < 200 && z < -760 ? 0.85 : 0.66) || y > 215) { if (rng.chance(0.07)) put('rock', 8, 1, 2.8, 1); return; }
    const red = R.red(x, z), coal = R.coal(x, z), east = R.east(x, z), tea = R.tea(x, z); if (coal > 0.45) { if (rng.chance(0.05)) put(rng.chance(0.5) ? 'rock' : rng.chance(0.5) ? 'deadtree' : 'drybush', 8, 0.7, 1.5, 0.6); return; }
    if (red > 0.5) { if (rng.chance(0.16)) put(rng.chance(0.25) ? 'rock' : rng.chance(0.08) ? 'deadtree' : 'drybush', 6, 0.7, 1.7, 0.4); return; }
    const wood = 0.6 * Math.exp(-(((x + 620) / 760) ** 2 + ((z + 1220) / 430) ** 2)) + 0.2 * Math.exp(-(((x + 1480) / 300) ** 2 + ((z + 950) / 420) ** 2)), coast = 1 - smooth(170, 480, d), need = 0.3 - wood - coast * 0.1 + east * 0.16 + tea * 0.22, fir = 0.2 + wood * 1.5 + coast * 0.5 + east * 0.4 + smooth(70, 170, y) * 0.3;
    if (g > need && rng.chance(0.62 + wood * 0.6)) { const pine = rng.chance(fir); if (rng.chance(0.42)) put(pine ? 'fir' : 'oak', 9, 0.8, 1.35, 1); else put(pine ? 'pine' : 'tree', 9, 0.75, 1.4, 0.5); return; }
    if (g < -0.3 && rng.chance(0.06)) put('rock', 8, 0.6, 2, 1); else if (rng.chance(0.13)) put(east > 0.5 && rng.chance(0.6) ? 'drybush' : rng.chance(0.3) ? 'flowers' : 'bush', 2, 0.6, 1.3, 0);
  }

  /** Нагорье сухое: на севере пустыня с кактусами, на юге саванна с акациями и баобабами. Зелёных деревьев побережья здесь нет. */
  private arid(rng: Rng, x: number, z: number, g: number, savanna: boolean) {
    const put = (k: PropKind, gap: number, r: number, from: number, to: number) => { if (this.clear(x, z, gap)) this.add(k, x, z, rng.range(0, 6.28), rng.range(from, to), r, rng.next()); };
    if (savanna) {
      if (g > 0.3 && rng.chance(0.2)) put('acacia', 9, 1, 0.75, 1.25); else if (g > 0.12 && rng.chance(0.03)) put('baobab', 13, 2.4, 0.8, 1.3); else if (g < -0.2 && rng.chance(0.07)) put('termite', 8, 1, 0.6, 1.3);
      else if (rng.chance(0.5)) put('straw', 2, 0, 0.8, 1.7); else if (rng.chance(0.14)) put('drybush', 2, 0, 0.8, 1.6); else if (rng.chance(0.03)) put('rock', 8, 1, 0.6, 1.8);
    } else if (g > 0.25 && rng.chance(0.2)) put('saguaro', 8, 0.6, 0.65, 1.3); else if (g < -0.3 && rng.chance(0.05)) put('hoodoo', 14, 2.8, 0.7, 1.5); else if (g < -0.15 && rng.chance(0.16)) put('rock', 8, 1, 0.6, 2.1);
    else if (rng.chance(0.24)) put(rng.pick(['pear', 'barrelcactus', 'agave', 'pear', 'drybush', 'drybush', 'straw'] as const), 2.4, 0, 0.7, 1.5);
  }
  /** Крутизна: подъём на метр пути. */
  slope(x: number, z: number) { return this.steep(x, z); }
  private steep(x: number, z: number) { const y = this.height(x, z); return Math.max(Math.abs(this.height(x + 6, z) - y), Math.abs(this.height(x, z + 6) - y)) / 6; }
  /** Крупный лес стеной по обе стороны дороги: он ведёт взгляд и подсказывает, где ехать. Участки леса чередуются с простором. На нагорье вместо леса акации с баобабами, а на пустынном севере кактусы и скалы. */
  private forest(rng: Rng) {
    const dry = this.land === 'high', seen = new Map<number, P2[]>(), key = (x: number, z: number) => Math.floor(x / 8) * 8192 + Math.floor(z / 8);
    const room = (x: number, z: number, gap: number) => { for (const a of [-8, 0, 8]) for (const b of [-8, 0, 8]) if (seen.get(key(x + a, z + b))?.some((q) => Math.hypot(q.x - x, q.z - z) < gap)) return false; return true; }, keep = (x: number, z: number) => { const k = key(x, z), l = seen.get(k); if (l) l.push({ x, z }); else seen.set(k, [{ x, z }]); };
    for (const p of this.props) if (p.r > 0.9) keep(p.x, p.z);
    this.roads.forEach((r, n) => { if (r.id === 'dirt') return; for (let i = 12; i < r.pts.length - 12; i += 2) {
      const p = r.pts[i]!, q = r.pts[i + 1]!, yaw = Math.atan2(q.x - p.x, q.z - p.z), wood = this.noise(i / 34 + n * 17.3, 5.5), south = dry ? smooth(-310, 600, p.z) : 1; if (wood < (dry ? 0.02 - south * 0.12 : -0.1)) continue;
      const bare = dry && !rng.chance(south), firs = 0.75 - smooth(150, 700, this.inland(p.x, p.z)) * 0.5;
      for (const side of [-1, 1]) for (let row = 0; row < (dry ? 3 : 4); row++) {
        if (rng.chance(dry ? 0.5 + row * 0.08 : 0.22 + row * 0.08)) continue;
        const off = side * (r.width / 2 + 7 + row * (dry ? 9 : 7) + rng.range(0, 4.5)), along = rng.range(-3, 3), x = p.x + Math.cos(yaw) * off + Math.sin(yaw) * along, z = p.z - Math.sin(yaw) * off + Math.cos(yaw) * along;
        if (!this.clear(x, z, 6.5, 44, 112) || this.steep(x, z) > 0.6 || !room(x, z, dry ? 7 : 5.2)) continue; keep(x, z);
        const k: PropKind = bare ? rng.pick(['saguaro', 'saguaro', 'saguaro', 'saguaro', 'pear', 'hoodoo', 'crag', 'deadtree'] as const) : dry ? rng.pick(['acacia', 'acacia', 'acacia', 'acacia', 'acacia', 'baobab', 'termite', 'palm'] as const) : rng.chance(0.06) ? rng.pick(['stump', 'log', 'stump'] as const) : rng.chance(firs) ? 'fir' : 'oak';
        this.add(k, x, z, rng.range(0, 6.28), k === 'crag' || k === 'hoodoo' ? rng.range(0.6, 1) : rng.range(0.85, 1.35), 1, rng.next());
      }
    } });
    // Приметы у опушек: кострища, туры, брошенные паровые тягачи и столбы племён.
    const signs: PropKind[] = dry ? ['skull', 'cairn', 'traction', 'bones', 'totem', 'campfire', 'termite', 'skull', 'totem', 'deadtree'] : ['campfire', 'cairn', 'traction', 'log', 'cairn', 'traction', 'deadtree', 'campfire']; let n = 0;
    for (const r of this.roads) if (r.id !== 'dirt') for (let i = 24; i < r.pts.length - 20; i += 19) {
      const p = r.pts[i]!, q = r.pts[i + 1]!, yaw = Math.atan2(q.x - p.x, q.z - p.z), off = (rng.chance(0.5) ? 1 : -1) * (r.width / 2 + rng.range(6, 11)), x = p.x + Math.cos(yaw) * off, z = p.z - Math.sin(yaw) * off;
      if (!this.clear(x, z, 4, 40, 112) || this.steep(x, z) > 0.4 || !room(x, z, 4.6)) continue; keep(x, z); const k = signs[n++ % signs.length]!; this.add(k, x, z, rng.range(0, 6.28), 1, k === 'traction' ? 2 : 1, rng.next());
    }
  }

  /** Находки: брошенные дворы, стоянки и машины вдали от больших дорог, но на виду. Они награда тому, кто свернул посмотреть. */
  private scatterFinds(rng: Rng) {
    const big = this.roads.filter((r) => r.id === 'main' || r.id === 'track'), from = (x: number, z: number, l: Road[]) => { let d = 1e9, at: RoadPoint = l[0]!.pts[0]!; for (const r of l) for (let i = 0; i < r.pts.length; i += 2) { const e = dist2(r.pts[i]!, { x, z }); if (e < d) { d = e; at = r.pts[i]!; } } return { d, at }; };
    const tall = new Set<PropKind>(['fir', 'oak', 'pine', 'tree', 'acacia', 'baobab', 'saguaro', 'hoodoo', 'crag', 'palm']), sets = FINDS[this.land]; let n = rng.int(0, sets.length - 1);
    for (let tries = 0; tries < 9000 && this.finds.length < FIND.count; tries++) {
      const r = rng.pick(big), i = rng.int(10, r.pts.length - 11), p = r.pts[i]!, q = r.pts[i + 1]!, l = dist2(p, q) || 1, off = (rng.chance(0.5) ? 1 : -1) * rng.range(FIND.near, FIND.far), x = p.x + ((q.z - p.z) / l) * off, z = p.z - ((q.x - p.x) / l) * off;
      if (!this.clear(x, z, 26, 75, 170) || this.finds.some((f) => dist2(f, { x, z }) < FIND.apart) || this.bases.some((b) => dist2(b, { x, z }) < yard(b) + 60) || this.inland(x, z) < 60) continue;
      const y = this.height(x, z), road = from(x, z, big); if (road.d < FIND.near || y < 1) continue;
      let rough = 0; for (let k = 0; k < 8; k++) rough = Math.max(rough, Math.abs(this.height(x + Math.cos(k * 0.785) * 9, z + Math.sin(k * 0.785) * 9) - y)); if (rough > 2.6) continue;
      // С дороги находку должно быть видно: ни холма, ни густого леса на пути, и склон, по которому заедет любая машина.
      const a = road.at, hides = (k: number) => this.height(lerp(a.x, x, k), lerp(a.z, z, k)) > lerp(a.y + 2.4, y + 4, k), slope = (k: number) => Math.abs(this.height(lerp(a.x, x, k + 0.06), lerp(a.z, z, k + 0.06)) - this.height(lerp(a.x, x, k), lerp(a.z, z, k))) / (road.d * 0.06); let ok = true;
      for (let k = 0.1; k < 0.95 && ok; k += 0.06) if (hides(k) || slope(k) > 0.42 || this.riverDist(lerp(a.x, x, k), lerp(a.z, z, k)) < 14) ok = false; if (!ok) continue;
      const trees = this.props.filter((t) => tall.has(t.kind) && Math.abs((t.x - a.x) * (z - a.z) - (t.z - a.z) * (x - a.x)) / road.d < 3 && (t.x - a.x) * (x - a.x) + (t.z - a.z) * (z - a.z) > 0 && dist2(t, a) < road.d); if (trees.length > 1) continue;
      const set = sets[n++ % sets.length]!, yaw = Math.atan2(a.x - x, a.z - z), at = (dx: number, dz: number) => ({ x: x + Math.cos(yaw) * dx + Math.sin(yaw) * dz, z: z - Math.sin(yaw) * dx + Math.cos(yaw) * dz });
      const keep = this.props.filter((t) => dist2(t, { x, z }) > 15); this.props.length = 0; for (const t of keep) this.props.push(t);
      for (const [k, dx, dz, rot, rad, s = 1] of set.set) { const c = at(dx, dz); this.add(k, c.x, c.z, yaw + rot, s, rad, rng.next()); }
      const c = at(...set.box); this.finds.push({ x: c.x, z: c.z, yaw: yaw + rng.range(-0.5, 0.5), by: set.by, n: this.finds.length });
    }
  }

  /** Дорога или обочина не шире gap метров. Поле у дороги обрывается, а не ложится на неё. */
  verge(x: number, z: number, gap: number) { const r = this.nearestRoad(x, z); return !!r && r.d < r.road.width / 2 + gap; }
  private farms(rng: Rng) {
    const crops = [0xb9a03e, 0x8b8f3a, 0xa8743a];
    this.farmland.forEach(([fx, fz, rot], n) => {
      const at = (a: number, b: number) => [fx + a * Math.cos(rot) + b * Math.sin(rot), fz - a * Math.sin(rot) + b * Math.cos(rot)] as const;
      const put = (k: PropKind, a: number, b: number, r = 0, s = 1, rad = 2) => { const [x, z] = at(a, b); if (this.clear(x, z, rad + 2, 20)) this.add(k, x, z, rot + r, s, rad, rng.next()); };
      put('barn', -14, -4, 0, 1, 6); put('house', 6, -8, 0.2, 0.95, 5); put('windpump', 17, -2, 0, 1, 1.4); put('cart', -2, 5, 1.1, 1, 1.6); put('hay', -22, 7, 0, 1, 1.4); put('hay', -25, 3, 1, 0.8, 1.2); put('barrels', 11, -1, 0, 1, 1); put('person', 3, 0, rng.range(0, 6), 1, 0);
      for (const [k, side] of [[0, -1], [1, 1]] as const) {
        const [x, z] = at(side * 21, 32), w = 34, d = 30;
        if ([[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].some(([a, b]) => { const c = at(side * 21 + a!, 32 + b!); return !this.clear(c[0], c[1], 3, 22); })) continue;
        const color = crops[(n + k) % 3]!; this.fields.push({ x, z, w, d, rot, color });
        for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const c = at(side * 21 + (i - 4) * 3.6, 32 + (j - 4) * 3.2); const s = rng.range(0.85, 1.2); if (!this.verge(c[0], c[1], 3.2)) this.props.push({ kind: 'crop', x: c[0], z: c[1], y: this.height(c[0], c[1]), rot, s, r: 0, tint: (n + k) % 3 === 1 ? 0.15 : 0.7 }); }
        this.add('scarecrow', x, z, rot + 0.3); for (let i = -2; i <= 2; i++) { const c = at(side * 21 + i * 6.2, 32 + d / 2 + 2); if (!this.verge(c[0], c[1], 4)) this.add('fence', c[0], c[1], rot); }
      }
      for (let i = 0; i < 3; i++) put('cow', rng.range(20, 34), rng.range(2, 12), rng.range(0, 6), 1, 0.9);
    });
  }

  /** Лагеря выбираются до прокладки дорог: каждому выравниваем площадку и ведём к нему свой просёлок. */
  private settle(rng: Rng) {
    const FARMS = this.farmland, SPOTS = this.spots;
    const big = this.roads.slice(), way = (b: Base): number[][] | null => {
      // Просёлок уходит от ворот к ближайшей дороге с лёгким изгибом, в обход воды и чужих дворов.
      let near = 1e9, at: RoadPoint | null = null; for (const r of big) for (let i = 14; i < r.pts.length - 14; i++) { const p = r.pts[i]!, d = dist2(p, b); if (d < near) { near = d; at = p; } } if (!at || near < 108 || near > 215) return null;
      b.yaw = Math.atan2(at.x - b.x, at.z - b.z); const s = Math.sin(b.yaw), c = Math.cos(b.yaw), bow = rng.range(10, 22) * (rng.chance(0.5) ? 1 : -1), to = (f: number, a: number) => [b.x + s * f + c * a, b.z + c * f - s * a], R = yard(b);
      const l = [to(R * 0.3, 0), to(R + 16, 0), to((R + 16 + near) / 2, bow), [at.x, at.z]], y0 = this.height(b.x, b.z);
      if (this.land === 'high' && Math.abs(y0 - at.y) > near * 0.14) return null; // Слишком круто для просёлка.
      for (const p of spline(l, 10)) { const k = dist2(p, b) / near; if (this.riverDist(p.x, p.z) < 26 || Math.abs(this.height(p.x, p.z) - lerp(y0, at.y, k)) > 9 || FARMS.some((f) => Math.hypot(f[0] - p.x, f[1] - p.z) < 62) || keys(SPOTS).some((t) => dist2(SPOTS[t]!, p) < 45)) return null; }
      return l;
    };
    const rough = (x: number, z: number) => { let lo = 1e9, hi = -1e9; for (let k = 0; k < 25; k++) { const r = k ? [12, 24, 36][k % 3]! : 0, y = this.height(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; };
    const ways = new Map<Base, number[][]>(); if (this.land === 'home' && !this.relief) { const first: Base = { ...CAMP, yaw: 0, kind: 'den' }; const mid = big[1]!.pts[(big[1]!.pts.length * 0.55) | 0]!; ways.set(first, way(first) ?? [[CAMP.x, CAMP.z + 8], [mid.x, mid.z]]); this.bases.push(first); }
    for (const r of big) for (let i = 45; i < r.pts.length - 45; i += this.land === 'home' ? 16 : 34) {
      let best = 11, spot: Base | null = null, lane: number[][] | null = null; const p = r.pts[i]!, q = r.pts[i + 1]!, yaw = Math.atan2(q.x - p.x, q.z - p.z);
      for (let n = 0; n < 16; n++) {
        const off = (n % 2 ? 1 : -1) * rng.range(125, 205), x = p.x + Math.cos(yaw) * off, z = p.z - Math.sin(yaw) * off;
        if (this.outside(x, z, 170) || !this.clear(x, z, 60, 105, 310) || this.riverDist(x, z) < 38 || this.inland(x, z) < 90 || FARMS.some((f) => Math.hypot(f[0] - x, f[1] - z) < 105) || this.bases.some((b) => dist2(b, { x, z }) < 300)) continue;
        const e = rough(x, z); if (e >= best) continue; const b: Base = { x, z, yaw: 0, kind: 'fort' }, w = way(b); if (w) { best = e; spot = b; lane = w; }
      }
      if (spot) { spot.kind = this.bases.length % 2 ? 'ruins' : 'den'; this.bases.push(spot); ways.set(spot, lane!); }
    }
    this.placeForts(ways, big); this.thin();
    for (const b of this.bases) {
      let y = 0; const R = yard(b); for (let k = 0; k < 16; k++) y += this.height(b.x + Math.cos(k * 0.393) * (k % 2 ? 10 : R * 0.8), b.z + Math.sin(k * 0.393) * (k % 2 ? 10 : R * 0.8)) / 16;
      this.eachNear(b.x, b.z, R + 32, (k, d) => { this.heights[k] = lerp(y, this.heights[k]!, smooth(R + 6, R + 31, d)); }); b.lane = this.makeRoad('dirt', 4.6, ways.get(b)!);
    }
  }
  /** Побережье просторнее нагорья не станет, зато на нём меньше остановок: лишние лагеря рядом с городами, местами и крепостями убираем. Крепости остаются на своих местах. */
  private thin() {
    const gap = this.lay.apart; if (!gap) return; const kept: P2[] = [...this.towns.map((t) => TOWNS[t]), ...this.places.map((t) => POIS[t]), ...this.sites, ...this.bases.filter((b) => b.fort !== undefined || dist2(b, CAMP) < 1)];
    this.bases = this.bases.filter((b) => { if (kept.includes(b)) return true; if (kept.some((q) => dist2(q, b) < gap)) return false; kept.push(b); return true; });
  }
  /** Обстановка лагерей. Середина двора и круг для объезда всегда свободны. */
  private dens(rng: Rng) {
    for (const b of this.bases) {
      // Местные оси: вперёд это к воротам, откуда уходит просёлок.
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), R = yard(b), put = (k: PropKind, a: number, f: number, rot: number, r: number, size = 1) => this.add(k, b.x + a * c + f * s, b.z - a * s + f * c, b.yaw + rot, size, r, rng.next());
      // Забор кольцом: gap это половина проезда в радианах, holes пропускает звенья, чтобы стена не была сплошной.
      const wall = (gap: number, holes: number) => { const n = Math.floor((R * 6.283) / 7.1); for (let k = 0; k < n; k++) { const a = (k / n) * 6.283; if (Math.abs(wrap(a)) < gap || rng.chance(holes)) continue; put('palisade', Math.sin(a) * R, Math.cos(a) * R, a, 3.4); } };
      const plan = planOf(b); if (plan) {
        // Прежняя обстановка брала случайные числа: тратим столько же, иначе сдвинутся остальные лагеря.
        for (let k = 0; k < 81; k++) rng.next();
        const own = new Rng(this.seed + 313), set = (k: PropKind, a: number, f: number, rot: number, r: number, size = 1) => this.add(k, b.x + a * c + f * s, b.z - a * s + f * c, b.yaw + rot, size, r, own.next());
        for (let k = 1; k < 30; k++) { const a = (k / 30) * 6.283; if (!plan.gaps.includes(k)) set('palisade', Math.sin(a) * R, Math.cos(a) * R, a, 3.4); }
        for (const [k, a, f, rot, r, size] of plan.props) set(k, a, f, rot, r, size);
      } else if (b.kind === 'fort') {
        // Сплошной частокол и ворота. Внутри дом вожака, мастерская, склад, палатки. Вышек нет, решение по отзыву.
        wall(0.17, 0); put('lair', -14, -20, 0.45, 5); put('lair', 15, -20, -0.5, 5); put('shed', 27, -5, -1.4, 3.4); rng.next(); /* Бак тоже убран. */ put('tent', 26, 5, -1.3, 1.8); put('tent', 25, 13, -1, 1.8); put('tent', -27, 5, 1.3, 1.8); put('tent', -25, 13, 1, 1.8); put('hulk', -4, -28, 1.4, 2); put('hulk', 5, -29, 1.8, 2); put('crates', 23, -13, 0.4, 1.4); put('barrels', -23, -13, 0.6, 1); put('crates', -27, -13, 0.8, 1.4); put('barrels', 28, -13, 0.2, 1);
        for (const e of [-1, 1]) { rng.next(); /* Здесь стояли вышки: число тратим, чтобы остальное осталось на местах. */ put('flag', e * 5.6, FORT_R + 1.5, 0, 0.3); put('sandbags', e * 13, FORT_R + 9, e * 0.3, 3); put('sandbags', e * 22, FORT_R + 4, e * 0.6, 3); } put('flag', 0, -24, 0, 0.3);
      } else if (b.kind === 'ruins') {
        // Брошенный посёлок: каркасы домов вокруг площади.
        put('shell', 0, -20, 0, 4.4); put('shell', -20, -5, 1.5, 4.4); put('shell', 20, -3, -1.5, 4.4); put('ruin', -17, 13, 0.8, 3); put('ruin', 18, 13, -0.8, 3); put('ruin', -13, -19, 0.4, 3); put('ruin', 13, -20, 1.7, 2.6, 0.9); put('ruin', -26, 6, 1.5, 3); put('ruin', 27, 8, 1.4, 3); put('hulk', -10, 22, 0.8, 2); put('hulk', 24, -14, 2.1, 2); put('tent', 13, 20, -2.5, 1.8); put('tent', -23, -15, 1, 1.8); put('barrels', 7, -13, 0, 1); put('crates', -13, -11, 0.4, 1.4); put('bones', 8, 24, 0.4, 0); put('flag', -6, 24, 0, 0.3); put('cross', 9, 28, 0.2, 0.4);
      } else {
        // Самодельная база: забор с дырами, хибары, палатки и вышка у въезда.
        wall(0.3, 0.3); put('lair', -8, -18, 0.3, 5); put('lair', 10, -18, -0.4, 5); put('tent', 20, -8, -1.2, 1.8); put('tent', 21, 0, -1.5, 1.8); put('tent', 19, 8, -1.8, 1.8); put('shed', -20, -3, 1.4, 3.4); put('tent', -19, 7, 1.7, 1.8); put('lookout', -13, 18, 0, 2); put('hulk', 14, 17, 2, 2); put('hulk', -18, -13, 0.6, 2); put('barrels', 1, -16, 0.6, 1); put('crates', 16, -13, 0.3, 1.4); put('flag', 7.5, R + 1, 0, 0.3); put('flag', -7.5, R + 1, 0, 0.3);
      }
      // Там, где просёлок сворачивает с дороги, стоит примета: шест с тряпкой и кости.
      const p = b.lane!.pts, k = p.length - 7, q = p[k]!, o = p[k + 1]!, w = Math.atan2(o.x - q.x, o.z - q.z); this.add('flag', q.x + Math.cos(w) * 4.6, q.z - Math.sin(w) * 4.6, w, 0.8, 0.3, 0.1); this.add('bones', q.x - Math.cos(w) * 4.4, q.z + Math.sin(w) * 4.4, w + 1);
    }
  }

  /** Базы стоят на своих местах из lands.ts. Мелкие лагеря рядом с ними и на их просёлках убираем. */
  private placeForts(ways: Map<Base, number[][]>, big: Road[]) {
    for (const f of this.lay.forts) {
      const x = f.x + this.cx, z = f.z + this.cz, turns = f.lane.map(([a, b]) => ({ x: a! + this.cx, z: b! + this.cz })), end = turns.pop()!, first = turns[0]!, yaw = Math.atan2(first.x - x, first.z - z), s = Math.sin(yaw), c = Math.cos(yaw);
      let at: P2 = end, d = 1e9; for (const r of big) for (const p of r.pts) { const e = dist2(p, end); if (e < d) { d = e; at = p; } }
      const b: Base = { x, z, yaw, kind: 'fort', fort: f.n }, way = [[x + s * FORT_R * 0.3, z + c * FORT_R * 0.3], [x + s * (FORT_R + 16), z + c * (FORT_R + 16)], ...turns.map((p) => [p.x, p.z]), [at.x, at.z]], line = spline(way, 20);
      this.bases = this.bases.filter((o) => dist2(o, b) > 300 && line.every((p) => dist2(o, p) > 95)); this.bases.push(b); ways.set(b, way);
    }
  }

  /** Столбы, вешки, щиты и брошенные вещи: по ним видно скорость и расстояние. */
  private roadside(rng: Rng) {
    const all = this.roads.filter((r) => r.id !== 'dirt' && r !== this.trail && r !== this.waste?.road), [main, track, ...spurs] = all as [Road, Road, ...Road[]];
    const side = (r: Road, i: number, off: number) => { const p = r.pts[i]!, q = r.pts[Math.min(r.pts.length - 1, i + 1)]!, yaw = Math.atan2(q.x - p.x, q.z - p.z); return { x: p.x + Math.cos(yaw) * off, z: p.z - Math.sin(yaw) * off, yaw }; };
    for (const main of all.filter((r) => r.id === 'main')) { const line: number[] = [];
    for (let i = 16; i < main.pts.length - 14; i += 9) {
      const p = side(main, i, -(main.width / 2 + 3.4)); const cut = this.nearestRoad(p.x, p.z); if (this.riverDist(p.x, p.z) < 8 || (cut && cut.road !== main && cut.d < cut.road.width / 2 + 1.2)) continue;
      this.add('pole', p.x, p.z, p.yaw, 1, 0.4); line.push(p.x, this.height(p.x, p.z) + 6.6, p.z);
      if (i % 27 === 7) this.add('milestone', side(main, i, main.width / 2 + 1.8).x, side(main, i, main.width / 2 + 1.8).z, p.yaw);
    }
    this.wires.push(line); }
    const extras: PropKind[] = ['billboard', 'ruin', 'cart', 'crates', 'hulk', 'ruin', 'billboard', 'barrels', 'cross', 'bones'];
    for (const r of [main, track, ...spurs]) for (let i = r.id === 'spur' ? 15 : 30; i < r.pts.length - 15; i += 15) {
      const k = extras[(i / 15 + (r === track ? 4 : 0)) % extras.length | 0]!, off = (rng.chance(0.5) ? 1 : -1) * (r.width / 2 + (k === 'billboard' || k === 'ruin' ? 6.5 : 4.5)), p = side(r, i, off);
      if (this.riverDist(p.x, p.z) < 16 || !this.clear(p.x, p.z, 2, 24)) continue;
      this.add(k, p.x, p.z, k === 'billboard' ? p.yaw + (off > 0 ? -0.5 : 0.5) + (rng.chance(0.5) ? Math.PI : 0) : rng.range(0, 6), 1, 2.4, rng.next());
      if (k === 'ruin') this.add('ruin', p.x + Math.sin(p.yaw) * 5, p.z + Math.cos(p.yaw) * 5, p.yaw + 1.2, 0.8, 2, rng.next());
    }
    for (const r of spurs) { const p = side(r, 5, r.width / 2 + 2); this.add('sign', p.x, p.z, p.yaw, 1, 0.4); }
    for (const [r, i] of [[main, 13], [main, main.pts.length - 14], [track, 13], [track, track.pts.length - 14]] as const) { const p = side(r, i, r.width / 2 + 2); this.add('sign', p.x, p.z, p.yaw, 1, 0.4); }
  }

  /** Дом картографа в глуши и его вышки: стоят у съезда и вдоль заброшенной дороги, по ним его и находят. */
  /** Мёртвый город: ничего случайного внутри не растёт. */ waste: { x: number; z: number; road: Road } | null = null; private trail: Road | null = null;
  private hermit(rng: Rng) {
    const id = this.places.find((k) => POIS[k].hid), road = this.trail; if (!id || !road) return; const P = POIS[id];
    const free = (x: number, z: number) => { const r = this.nearestRoad(x, z); return (!r || r.d > r.road.width / 2 + 2.6) && this.riverDist(x, z) > 14 && !this.props.some((q) => q.r > 0 && dist2(q, { x, z }) < q.r * q.s + 3); };
    const mast = (r: Road, i: number, k: number) => { const p = r.pts[i], q = r.pts[i + 1]; if (!p || !q) return; const yaw = Math.atan2(q.x - p.x, q.z - p.z); for (const off of [k, -k, k * 1.5, -k * 1.5]) { const x = p.x + Math.cos(yaw) * off, z = p.z - Math.sin(yaw) * off; if (free(x, z)) { this.add('survey', x, z, yaw, 1, 1.2, rng.next()); return; } } };
    // Вышки у съезда видны с той дороги, по которой едут мимо.
    let from: Road | null = null, at = 0, best = 30; for (const r of this.roads) if (r !== road && r.id !== 'dirt') r.pts.forEach((p, i) => { const d = dist2(p, road.pts[0]!); if (d < best) { best = d; from = r; at = i; } });
    if (from) for (const d of [-26, -7, 9, 28]) mast(from, at + d, 8.5);
    for (let i = 14; i < road.pts.length - 12; i += 19) mast(road, i, i % 2 ? 7.5 : -7.5);
    const put = (k: PropKind, dx: number, dz: number, rot: number, r: number, s = 1) => this.add(k, P.x + dx, P.z + dz, rot, s, r, rng.next());
    put('cabin', -9, -13, 0.4, 3, 1.15); put('lookout', 3, -17, 0.2, 2); put('level', 8, -8, 0.8, 0.6); put('survey', 17, -6, 0.3, 1.2); put('person', -2, -8, 0.3, 0); put('laundry', -17, -2, 1.2, 0); put('crates', -14, -8, 0.3, 1.4); put('barrels', -4, -15, 0.4, 1); put('hulk', 13, 9, 2.2, 2);
  }

  private landmarks(rng: Rng) {
    const p = this.spots, ring = (id: string, k: PropKind, n: number, R: number, s = 1, r = 1, face = 0) => { if (!p[id]) return; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + 0.2; this.add(k, p[id]!.x + Math.cos(a) * R, p[id]!.z + Math.sin(a) * R, -a + face, s, r, rng.next()); } };
    const at = (id: string, k: PropKind, dx: number, dz: number, rot = 0, r = 2, s = 1) => { if (p[id]) this.add(k, p[id]!.x + dx, p[id]!.z + dz, rot, s, r, rng.next()); };
    at('lighthouse', 'lighthouse', -15, 0, 0, 4); at('lighthouse', 'cabin', -8, -15, 0.3, 3); at('lighthouse', 'person', -6, -4, 1.2, 0); at('lighthouse', 'crates', 4, -9, 0.4, 1.4);
    at('airship', 'airship', 8, 15, 0.7, 6); at('airship', 'person', 9, -6, 0.4, 0); at('airship', 'crates', -10, 4, 0.4, 1.4); at('airship', 'cross', -9, -7, 0.2, 0.4);
    at('farm', 'barn', -14, -8, 0.5, 6); at('farm', 'house', 13, -12, -0.4, 5); at('farm', 'windpump', 17, 6, 0, 1.4); at('farm', 'hay', -18, 8, 0, 1.4); for (let a = 0; a < 6; a++) at('farm', 'fence', -18 + a * 6.2, 18, 0, 0);
    at('field', 'derrick', 0, -13, 0.4, 4); at('field', 'person', 5, -8, 0.4, 0); at('field', 'shed', 14, 2, 0.4, 3.4); at('field', 'tank', -14, -6, 0, 4); at('field', 'pipe', -7, -10, 0, 0); at('field', 'barrels', 8, 9, 1, 1);
    at('grove', 'spring', 2, -10, 0, 0); at('grove', 'tent', 13, -6, 1, 1.8); at('grove', 'person', 6, -4, 0.5, 0); at('grove', 'barrels', -7, -8, 0.3, 1); at('grove', 'bones', -9, 4, 0.7, 0); ring('grove', 'stone', 16, 21, 1.2, 0.5);
    // Кладбище над портом: пустая могила, часовня и старый грузовик Амоса.
    at('cemetery', 'chapel', -13, -14, 0.5, 4.5); for (let i = 0; i < 15; i++) at('cemetery', 'cross', -4 + (i % 5) * 4.4, -20 + Math.floor(i / 5) * 5.2, 0, 0.4); at('cemetery', 'person', 4, -4.5, 0.2, 0); at('cemetery', 'hulk', 17, 5, 1.1, 2); at('cemetery', 'person', 14, 2, -0.8, 0); at('cemetery', 'fence', -9, 15, 0, 0); at('cemetery', 'fence', -3, 15, 0, 0);
    // Хутор Ханны: дворы вокруг колодца с насосом Компании.
    at('hamlet', 'windpump', 0, -11, 0, 1.4); at('hamlet', 'spring', 0, -11, 0, 0, 0.55); at('hamlet', 'house', 16, -9, -0.6, 5); at('hamlet', 'house', -17, -9, 0.6, 5); at('hamlet', 'cabin', -15, 11, 1.4, 3); at('hamlet', 'shed', 17, 10, -1.3, 3.4); for (const [x, z, a] of [[5, -7, 0.4], [-4, -8, 0.2], [-6, -6.5, 0.9], [7, -9, -0.5]] as const) at('hamlet', 'person', x, z, a, 0); at('hamlet', 'barrels', 8, -13, 0, 1);
    // Запруда племён: каменная гряда к реке, шесты и костёр.
    for (let i = 0; i < 12; i++) at('dam', 'rock', -3 + (i % 2) * 3, 17 + i * 6, i * 1.3, 2, 2.3 + (i % 3) * 0.3); for (const x of [-11, 9]) { at('dam', 'face', x, 15, 0.2, 1.2, 1.1); at('dam', 'tent', x * 1.3, -4, 0.4, 1.8); } at('dam', 'person', 3, 8, 3, 0); at('dam', 'person', -5, 9, 2.6, 0); at('dam', 'crates', 11, 5, 0.3, 1.4);
    // Скрытый город: каменные лица у входа, дома в скале, кувшины у дверей.
    ring('gorge', 'rock', 13, 31, 3.2, 3); ring('gorge', 'face', 7, 24, 1.5, 1.4, -1.57); for (const [x, z, a] of [[-17, -8, 0.9], [15, -12, -0.7], [-13, 14, 2.2], [17, 9, -1.9]] as const) at('gorge', 'cabin', x, z, a, 3); for (const [x, z, a] of [[4, -8, 0.3], [-6, -9, 0.4], [-9, 2, 1.4], [8, 5, -2]] as const) at('gorge', 'person', x, z, a, 0); at('gorge', 'spring', 0, -15, 0, 0, 0.6);
    // Дерево, с которого сняли плод, и бронемашины, которые за ним приехали.
    at('tree', 'goldtree', 0, -13, 0, 1, 1.7); ring('tree', 'face', 5, 27, 1.4, 1.3, -1.57); at('tree', 'steamtank', 15, 3, 2.1, 3.4); at('tree', 'steamtank', -15, 8, 0.6, 3.4); at('tree', 'steamtank', -13, -10, -0.8, 3.4); at('tree', 'steamtank', 13, -15, 1.4, 3.4); for (let i = 0; i < 5; i++) at('tree', 'bones', -8 + i * 4, 9 + (i % 2) * 5, i, 0);
    at('scouts', 'tent', 9, -7, 0.4, 1.8); at('scouts', 'person', 5, -5, 0.3, 0); at('scouts', 'person', -6, -6, 0.8, 0); at('scouts', 'face', -10, -9, 0.6, 1.2);
    at('windmill', 'mill', -8, -10, 0.4, 3.5); at('windmill', 'person', 1, -9, 2.9, 0); at('windmill', 'cart', 9, -4, 1, 1.6); at('windmill', 'hay', 6, 9, 0, 1.4);
    // Места нагорья. Дорога проходит рядом, поэтому всё крупное стоит с дальней от неё стороны.
    at('semaphore', 'mast', 12, -9, 0, 1.4, 0.8); at('semaphore', 'cabin', 15, 6, -1.4, 3); at('semaphore', 'person', 8, -2, 1.5, 0); at('semaphore', 'pole', 7, 12, 0, 0.4); at('semaphore', 'crates', 9, 15, 0.4, 1.4);
    at('pit', 'minehead', 6, -19, 0.2, 4); at('pit', 'person', 5, -8, 0.4, 0); at('pit', 'crates', 16, -6, 0.5, 1.4); at('pit', 'rock', 19, -16, 0, 2, 2.4); at('pit', 'rock', -13, -18, 1, 2, 2.8); at('pit', 'cart', 13, 4, 0.8, 1.6);
    at('stars', 'station', -15, -6, 0.3, 3); at('stars', 'lookout', -12, 8, 0.4, 2); at('stars', 'person', -8, 1, 1.6, 0); at('stars', 'crates', -17, 3, 0, 1.4); ring('stars', 'stone', 14, 22, 1.2, 0.5);
    at('apiary', 'cabin', -14, 18, 2.9, 3); at('apiary', 'person', 2, 11, 3, 0); for (let i = 0; i < 8; i++) at('apiary', 'stall', -4 + (i % 4) * 6.5, 17 + Math.floor(i / 4) * 7, 3.14, 1.4, 0.7); for (let i = 0; i < 16; i++) at('apiary', 'flowers', -16 + (i % 8) * 4.6, 13 + Math.floor(i / 8) * 17, i, 0, 1.3);
    at('hotel', 'saloon', 8, 20, 3.1, 7, 1.15); at('hotel', 'person', 3, 9, 3, 0); at('hotel', 'lamp', -5, 11, 0, 0.4); at('hotel', 'lamp', 15, 9, 0, 0.4); at('hotel', 'flag', 19, 14, 0, 0.3); at('hotel', 'hulk', -14, 15, 0.7, 2); at('hotel', 'flowers', 0, 13, 0, 0); at('hotel', 'flowers', 8, 12, 0, 0);
    at('sawmill', 'shed', 16, 9, -1.4, 3.4, 1.2); at('sawmill', 'person', 8, 2, 1.4, 0); at('sawmill', 'person', 8, 5, -1.4, 0); at('sawmill', 'cart', 10, -8, 0.4, 1.6); at('sawmill', 'crates', 17, -4, 0.3, 1.4); at('sawmill', 'crates', 20, -1, 1.1, 1.4); at('sawmill', 'cabin', 6, 19, 3.1, 3);
    at('dump', 'warehouse', 8, 19, 3.1, 6.6); at('dump', 'person', 3, 9, 3, 0); at('dump', 'crates', 15, 9, 0.2, 1.4); at('dump', 'crates', -5, 12, 0.9, 1.4); at('dump', 'crates', -9, 16, 0.4, 1.4); at('dump', 'cart', 18, 3, 1, 1.6); at('dump', 'lamp', 1, 12, 0, 0.4);
    at('chapel', 'chapel', 0, -13, 0, 4.5); ring('chapel', 'cross', 7, 19, 1, 0.4, 1.57);
    // Осыпь за спиной у жилы: камни скатились с горы.
    for (const d of WILDS.digs) if (!this.outside(d.x, d.z)) for (let i = -2; i <= 2; i++) { const a = d.up + i * 0.34, R = 15 + Math.abs(i) * 1.5; this.add('rock', d.x + Math.sin(a) * R, d.z + Math.cos(a) * R, i * 1.7 + 1, 2.3 - Math.abs(i) * 0.35, 1, rng.next()); }
    for (let i = 0; i < 5; i++) at('trench', 'sandbags', -14 + i * 7, -9 - (i % 2) * 2, (i % 2) * 0.3, 3); at('trench', 'flag', 0, -14, 0, 0.3); at('trench', 'crates', 9, 6, 1, 1.4); at('trench', 'cross', -11, 7, 0.1, 0.4);
    for (let i = 0; i < 15; i++) at('graveyard', 'hulk', -16 + (i % 5) * 8, 14 + Math.floor(i / 5) * 9, 1.57, 2); at('graveyard', 'person', 3, 8, 2.8, 0);
    at('mine', 'minehead', 0, 14, 0, 4); at('mine', 'person', 6, 7, 3, 0); at('mine', 'shed', 14, -6, -0.4, 3.4); at('mine', 'crates', -9, -4, 0.7, 1.4); at('mine', 'rock', -14, 12, 0, 2, 2.2); at('mine', 'rock', 9, 19, 1, 2, 2.6);
    ring('stones', 'face', 12, 17, 1, 1.2, -1.57); at('stones', 'flowers', 0, 0, 0, 0, 1.6);
    at('wreckship', 'wreckship', -16, 8, 0.5, 9); at('wreckship', 'crates', 6, -6, 0.3, 1.4); at('wreckship', 'barrels', 9, 3, 0.3, 1); at('wreckship', 'bones', 2, 10, 0.3, 0); at('wreckship', 'campfire', -4, -9, 0, 0); at('wreckship', 'log', -7, -12, 0.8, 0);
    at('weather', 'station', 0, -10, 0, 3); at('weather', 'mast', 8, -9, 0, 1, 0.5); at('weather', 'fence', 0, -16, 0, 0);
    at('circus', 'circus', 0, -18, 0, 8); at('circus', 'person', 4, -8, 0.2, 0); at('circus', 'wagon', 17, -4, 0.8, 5, 0.6); at('circus', 'stall', -13, -4, 0.5, 1.6); at('circus', 'flag', -8, 2, 0, 0.3);
    at('wagon', 'wagon', 0, -9, 1.4, 6); at('wagon', 'sign', 9, -5, 0.4, 0.4); at('wagon', 'bones', -7, 4, 0, 0);
    at('cabin', 'cabin', 0, -10, 0.2, 3); at('cabin', 'crates', 7, -7, 0, 1.4); at('cabin', 'fence', -8, -4, 0.7, 0);
    at('radio', 'mast', 0, -11, 0, 1.4); at('radio', 'shed', 9, -10, 0.2, 3.4);
    for (const z of [-14, 14]) { at('duel', 'stone', -2, z, 0, 0.4, 1.4); at('duel', 'stone', 2, z, 0, 0.4, 1.4); } at('duel', 'flowers', 0, -17, 0, 0); at('duel', 'cross', 0, 17, 0, 0.4);
    at('tank', 'steamtank', 0, -9, 0.6, 3.4); at('tank', 'crates', 8, -5, 0.3, 1.4); at('tank', 'ruin', -9, -9, 0.4, 3);
    at('spring', 'spring', 0, -9, 0, 0); ring('spring', 'rock', 7, 15, 0.8, 1); at('spring', 'flowers', 5, 3, 0, 0);
  }
}
