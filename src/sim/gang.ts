/** Чужие машины собираются из тех же кабин, кузовов и колёс, что стоят в гараже игрока. */
import { BEDS, CABS, CFG, ENGINES, PAINTS, VEHICLES, WHEELS, keys, stretch, type BedId, type CabId, type EngineId, type GunId, type OwnKind, type PaintId, type Spec, type VehicleKind, type WheelId } from './data';
import { newVehicle, type VehicleState } from './state';
import type { Faction } from './vehicle';
import type { Rng } from './rng';

/** Ремесло в банде: один таранит, другой бьёт издалека, третий портит дорогу, остальные заходят с борта. */
export type Role = 'ram' | 'far' | 'mine' | 'flank' | 'dive';
export const ROLE: Partial<Record<VehicleKind, Role>> = { bull: 'ram', miner: 'mine' };
export const ROLE_NAME: Record<Role, string> = { ram: 'таран', far: 'стрелок', mine: 'минёр', dive: '', flank: '' };
interface Recipe { frame: OwnKind[]; cab: CabId[]; bed: BedId[]; wheels: WheelId[]; engine: EngineId[] }
/** Чем дальше от порта, тем больше выбор: список длиннее на ступень земли. */
const RECIPES: Partial<Record<VehicleKind, Recipe>> = {
  jackal: { frame: ['light', 'buggy', 'light', 'buggy'], cab: ['stock', 'swift', 'stock', 'heavy'], bed: ['stock', 'war', 'van', 'war'], wheels: ['road', 'field', 'road', 'armor'], engine: ['petrol', 'petrol', 'diesel'] },
  miner: { frame: ['light'], cab: ['heavy', 'stock', 'swift'], bed: ['van', 'stock', 'war'], wheels: ['field', 'road', 'armor', 'track'], engine: ['diesel', 'petrol', 'steam'] },
  bull: { frame: ['medium'], cab: ['heavy', 'stock', 'heavy', 'swift'], bed: ['stock', 'war', 'van', 'war'], wheels: ['road', 'armor', 'track', 'armor'], engine: ['steam', 'diesel', 'steam'] },
};
const NICK: Record<CabId, string> = { stock: '', swift: 'Быстрый ', heavy: 'Толстолобый ' };

/** Машина по заданному рецепту: соперники и их друзья. Уровень игрока делает её крепче и точнее. */
export function assembleAs(R: { kind: VehicleKind; frame: OwnKind; cab: CabId; bed: BedId; wheels: WheelId; engine: EngineId; ram: VehicleState['ram']; gadget: VehicleState['gadget']; gun: GunId; paint: PaintId; hp: number; name: string }, level: number): { st: VehicleState; spec: Spec } {
  const st = newVehicle(R.kind, [R.gun]), up = level >= 12 ? 2 : level >= 8 ? 1 : 0; Object.assign(st, { frame: R.frame, cab: R.cab, bed: R.bed, wheels: R.wheels, engine: R.engine, ram: R.ram, gadget: R.gadget, paint: R.paint, upgrades: { engine: up, armor: up } });
  if (BEDS[R.frame][R.bed].guns && level >= 9) st.guns.push(level >= 13 ? 'hmg' : 'mg'); const spec = specFrom(VEHICLES[R.kind], st, R.frame); spec.name = R.name; spec.hp = Math.round(spec.hp * R.hp * (1 + level * 0.05)); spec.armor += up; return { st, spec };
}
/** Характеристики чужой машины: основа вида плюс половина прибавок от деталей. */
function specFrom(b: Spec, st: VehicleState, frame: OwnKind): Spec {
  const F = VEHICLES[frame], cab = CABS[frame][st.cab], bed = BEDS[frame][st.bed], S = stretch(F, bed), W = WHEELS[st.wheels], E = ENGINES[st.engine], thin = frame === 'buggy';
  return { ...b, name: `${NICK[st.cab]}${b.name}`, size: S.size, long: S.long, wheelRadius: F.wheelRadius, track: F.track, wheelbase: S.wheelbase, guns: st.guns.length,
    hp: Math.round(b.hp * (thin ? 0.78 : 1) + (cab.hp + bed.hp) * 0.5), armor: Math.max(0, b.armor + Math.min(1, cab.armor) - (thin ? 1 : 0)), mass: b.mass * (thin ? 0.8 : 1) + (cab.mass + bed.mass) * 0.5,
    vmax: (b.vmax * (thin ? 1.12 : 1) + cab.vmax * 0.5) * (1 + W.vmax + E.vmax * 0.5), accel: (b.accel + cab.accel * 0.4) * (0.6 + 0.4 * E.pull), steer: b.steer * (S.steer / F.steer) * W.steer };
}
export function assemble(kind: VehicleKind, faction: Faction, tier: number, gun: GunId, rng: Rng, role: Role = ROLE[kind] ?? 'flank'): { st: VehicleState; spec: Spec } {
  const st = newVehicle(kind, [gun]), R = RECIPES[kind], b = VEHICLES[kind]; if (!R) return { st, spec: { ...b } };
  const pick = <T,>(l: T[]) => l[Math.min(l.length - 1, rng.int(0, 1 + tier))]!, frame = pick(R.frame);
  Object.assign(st, { frame, cab: pick(R.cab), bed: pick(R.bed), wheels: pick(R.wheels), engine: pick(R.engine), upgrades: { engine: 0, armor: tier > 1 ? rng.int(0, tier) : 0 } });
  st.ram = role === 'ram' ? (kind === 'bull' ? 'plow' : 'spikes') : 'none'; st.gadget = role === 'mine' ? (tier > 0 && rng.chance(0.4) ? 'oil' : 'mines') : role === 'far' && tier > 0 ? 'smoke' : 'none';
  // Навесной бак у бандита это слабое место, в которое можно целиться.
  if (faction === 'bandits' && rng.chance(CFG.burst.foes)) st.kit = 'tank';
  if (faction === 'bandits') st.paint = rng.pick(keys(PAINTS).filter((p) => PAINTS[p].gang)) as PaintId;
  // У отборных на кузове с турелью стоит второе орудие.
  if (BEDS[frame][st.bed].guns && tier >= 2 && kind !== 'miner') st.guns.push('mg');
  return { st, spec: specFrom(b, st, frame) };
}
