/** Машина: корпус Rapier и лучевой контроллер подвески. Одинакова для игрока и соперников. */
import type RAPIER from '@dimforge/rapier3d-compat';
import { CFG, ENGINES, WHEELS, type FactionId, type Spec } from './data';
import type { VehicleState } from './state';
import { clamp, conj, lerp, rotate, wrap, yawQuat, type Q4, type V3 } from './math';
import type { Surface, Terrain } from './terrain';
import type { Seg } from './giants';

export type R = typeof RAPIER;
export type Faction = 'player' | 'civil' | FactionId;
/** Куда смотрит камера: направление, половина угла обзора и дальность. */
export interface Eye { yaw: number; half: number; far: number }
export interface Controls { throttle: number; steer: number; handbrake: boolean; aim: V3; /** Первое орудие. */ fire: boolean; /** Второе орудие. */ fire2: boolean; device: boolean; eye?: Eye; /** Играют на геймпаде: стрельбе немного помогаем с упреждением. */ pad?: boolean }
export const idle = (): Controls => ({ throttle: 0, steer: 0, handbrake: false, aim: { x: 0, y: 0, z: 0 }, fire: false, fire2: false, device: false });

const GRIP: Record<Surface, number> = { road: 1, track: 0.86, grass: 0.74, sand: 0.6, mud: 0.52, water: 0.4 };
const DRAG: Record<Surface, number> = { road: 0, track: 0.05, grass: 0.12, sand: 0.3, mud: 0.34, water: 1.0 };
const TOP: Record<Surface, number> = { road: 1, track: 0.88, grass: 0.76, sand: 0.62, mud: 0.62, water: 0.38 };
/** Какое из трёх чисел колеса годится для этой земли: дорога, бездорожье, грязь. */
export const LAND: Record<Surface, number> = { road: 0, track: 0, grass: 1, sand: 2, mud: 2, water: 2 };
export const GRAVITY = 13;
let nextId = 1;

/** Где стоит орудие: первое над кабиной, второе над кузовом. Высота одна у всех кабин. */
export function mountAt(size: number[], i: number, lift = 0, long = 0): V3 { const [, h, L] = size as [number, number, number], l = +(L - long).toFixed(3); /* Кабина у длинной машины сдвинута вперёд. */ return { x: 0, y: h / 2 + 0.55 + lift, z: i ? -L * 0.31 : long / 2 + (l > 5.8 ? 0.42 : l === 3.9 ? -0.14 : -0.25) }; }

export class Vehicle {
  id = nextId++;
  body: RAPIER.RigidBody;
  ctrl: RAPIER.DynamicRayCastVehicleController;
  prevPos: V3; prevRot: Q4; pos: V3; rot: Q4;
  vel: V3 = { x: 0, y: 0, z: 0 }; lastVel: V3 = { x: 0, y: 0, z: 0 };
  speed = 0; steer = 0; /** Поворот каждого орудия: каждое смотрит в точку прицела со своего места. */ swing: number[] = [0, 0]; /** Он же шаг назад: картинка поворачивает орудие плавно, а не рывками. */ swung: number[] = [0, 0]; cool: number[] = [0, 0]; /** Сколько выстрелов ушло из магазина, сколько секунд его ещё менять и сколько орудие молчит. */ spent: number[] = [0, 0]; swap: number[] = [0, 0]; hush: number[] = [0, 0]; mineCool = 0; /** Во сколько раз слабее удары о камни и бамперы: прочность бандита зависит от уровня, а таран отнимает у него ту же долю. */ frail = 1; /** Множитель урона соперника: растёт с опасностью земель. */ power = 1; /** Какую долю брони цели пробивают его снаряды без потерь. */ pierce = 0; /** Воюет на стороне игрока. */ ally = false;
  /** Давление пара или обороты: от 0 до 1. */ steam = 0; /** Сколько секунд ещё гореть. */ fire = 0; arson: Vehicle | null = null; /** Насколько больнее жжёт огонь того, кто поджёг. */ burnMul = 1; /** Множители из навыков и доработок: сцепление и предел скорости на дороге и вне её, живучесть колёс и деталей. */ gripMul = 1; tops: [number, number] = [1, 1]; wheelTough = 1; partTough = 1; boostTime = 1.6; feel = false; /** За рулём игрок: на малом ходу машина вертится охотнее. */ agile = false; /** Сколько секунд скользить по маслу. */ slick = 0;
  boost = 0; boostCool = 0; surface: Surface = 'road'; slip = 0; flipped = 0; grace = 0.5; load = 0; gripBonus = 1; boostWait = 30; dead = false; surrendered = false;
  half: [number, number, number];
  /** Стоит под железным навесом базы: снаружи его не достать. */ cover = false;
  /** Стоит или едет по сценарию: ворота, турели, громадины. */ rail = false; /** Свои места для башен. */ mounts: V3[] | null = null; /** Части громадины, которые отрывают по одной. */ segs: Seg[] | null = null;
  private world: RAPIER.World;
  private wheelY: number;

  constructor(api: R, world: RAPIER.World, terrain: Terrain, public spec: Spec, public state: VehicleState, public faction: Faction, x: number, z: number, public spawnYaw: number) {
    this.world = world;
    const [w, h, l] = spec.size as [number, number, number];
    this.half = [w / 2, h / 2, l / 2];
    this.wheelY = -h / 2 + 0.12;
    const y = Math.max(terrain.height(x, z), 0) + spec.wheelRadius + h / 2 + 0.25;
    const q = yawQuat(spawnYaw);
    this.body = world.createRigidBody(api.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(q).setAngularDamping(1.6).setLinearDamping(0.02).setCanSleep(false));
    world.createCollider(api.ColliderDesc.cuboid(...this.half).setDensity(0).setFriction(0.25).setRestitution(0.15), this.body);
    this.setMass();
    this.ctrl = world.createVehicleController(this.body);
    this.ctrl.indexUpAxis = 1; this.ctrl.setIndexForwardAxis = 2;
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const i = this.ctrl.numWheels();
      this.ctrl.addWheel({ x: sx * spec.track, y: this.wheelY, z: sz * spec.wheelbase }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, 0.34, spec.wheelRadius);
      this.ctrl.setWheelSuspensionStiffness(i, 34);
      this.ctrl.setWheelSuspensionCompression(i, 3.4);
      this.ctrl.setWheelSuspensionRelaxation(i, 4.6);
      this.ctrl.setWheelMaxSuspensionTravel(i, 0.34);
      this.ctrl.setWheelMaxSuspensionForce(i, 1e6);
    }
    this.pos = { x, y, z }; this.rot = q; this.prevPos = this.pos; this.prevRot = q;
  }
  setMass() {
    const m = this.mass, [a, b, c] = this.half;
    const k = m / 3;
    this.body.setAdditionalMassProperties(m, { x: 0, y: -b * 0.95, z: 0 }, { x: k * (b * b + c * c), y: k * (a * a + c * c) * 1.15, z: k * (a * a + b * b) * 1.6 }, { x: 0, y: 0, z: 0, w: 1 }, true);
  }
  get mass() { return this.spec.mass + this.load; }
  setLoad(kg: number) { if (Math.abs(kg - this.load) > 1) { this.load = kg; this.setMass(); } }

  get forward(): V3 { return rotate(this.rot, { x: 0, y: 0, z: 1 }); }
  get yaw(): number { const f = this.forward; return Math.atan2(f.x, f.z); }
  toLocal(p: V3): V3 { return rotate(conj(this.rot), { x: p.x - this.pos.x, y: p.y - this.pos.y, z: p.z - this.pos.z }); }
  toWorld(p: V3): V3 { const r = rotate(this.rot, p); return { x: r.x + this.pos.x, y: r.y + this.pos.y, z: r.z + this.pos.z }; }
  /** Снимает машину с колёс: дальше её двигает сценарий. */
  /** Сквозь неё проезжают: толкать машину игрока ей нечем. */ ghost() { for (let i = 0; i < this.body.numColliders(); i++) this.body.collider(i).setEnabled(false); }
  anchor(api: R) { this.rail = true; this.body.setBodyType(api.RigidBodyType.KinematicPositionBased, true); }
  gunMount(i: number): V3 { if (this.mounts) return this.mounts[i] ?? this.mounts[0]!; return mountAt(this.spec.size, i, this.spec.lift, this.spec.long); }
  muzzle(i: number): V3 {
    const m = this.gunMount(i), a = this.swing[i] ?? 0, reach = 1.5;
    return this.toWorld({ x: m.x + Math.sin(a) * reach, y: m.y, z: m.z + Math.cos(a) * reach });
  }
  wheel(i: number) {
    const rest = this.ctrl.wheelSuspensionLength(i) ?? 0.3, sx = i % 2 ? -1 : 1, sz = i < 2 ? 1 : -1;
    return { x: sx * this.spec.track, y: this.wheelY - rest, z: sz * this.spec.wheelbase, contact: this.ctrl.wheelIsInContact(i) };
  }

  /** Включает ускоритель. Не выйдет, пока он не перезарядился. */
  kick(): boolean { if (this.boostCool > 0) return false; this.boost = this.boostTime; this.boostCool = this.boostWait; return true; }
  drive(c: Controls, dt: number, terrain: Terrain, powered: boolean) {
    if (this.rail) return;
    const s = this.spec, p = this.state.parts, f = this.forward, W = WHEELS[this.state.wheels], E = ENGINES[this.state.engine];
    const v = this.vel.x * f.x + this.vel.y * f.y + this.vel.z * f.z;
    this.speed = v;
    this.surface = terrain.surface(this.pos.x, this.pos.z);
    const land = LAND[this.surface], off = (this.surface === 'road' ? 1 : this.gripBonus) * this.gripMul * W.grip[land]! * (this.slick > 0 ? (this.feel ? 0.7 : 0.16) : 1); this.slick = Math.max(0, this.slick - dt);
    const engine = 0.35 + 0.65 * p.engine;
    this.boostCool = Math.max(0, this.boostCool - dt); this.boost = Math.max(0, this.boost - dt);
    const B = CFG.boost, rush = this.boost > 0; if (rush && c.throttle >= 0) c = { ...c, throttle: 1 };
    const top = (s.vmax / 3.6) * this.tops[land ? 1 : 0]! * Math.min(1, TOP[this.surface] * W.top[land]!) * (0.55 + 0.45 * p.engine) * (rush ? B.top : 1);
    // Момент с места держит машину живой, у предела скорости тяга сходит на нет.
    let force = 0, brake = 0;
    const t = powered ? clamp(c.throttle, -1, 1) : 0;
    if (t > 0 && v < -1) brake = 1; else if (t < 0 && v > 1.5) brake = -t;
    else if (t > 0) force = t * s.accel * clamp(1.15 - Math.pow(Math.max(v, 0) / top, 3) * 1.15, -0.2, 1.15) * (rush ? B.force : 1);
    else if (t < 0) force = v < -top * 0.32 ? 0 : t * s.accel * 0.75;
    else brake = Math.abs(v) < 1 ? 0.5 : 0.05;
    const empty = s.mass / this.mass;
    // Паровик набирает давление не сразу, дизель почти сразу, бензину ждать нечего.
    this.steam = E.spool ? clamp(this.steam + (Math.abs(t) > 0.2 ? dt / E.spool : -dt / 1.6), 0, 1) : 1;
    const F = force * engine * s.mass * Math.pow(empty, E.load) * (0.3 + 0.7 * this.steam);

    const vk = clamp(Math.abs(v) / (s.vmax / 3.6), 0, 1);
    // У игрока на малом ходу колёса выворачиваются сильнее и быстрее: так проще развернуться на месте или выбраться.
    const V = CFG.pivot, low = this.agile ? clamp(1 - Math.abs(v) / V.below, 0, 1) : 0;
    const maxSteer = lerp(s.steer, 0.085, Math.pow(vk, 0.7)) * lerp(1, V.steer, low);
    const pull = (p.wheelL < 0.4 ? 0.045 : 0) - (p.wheelR < 0.4 ? 0.045 : 0);
    const want = clamp(c.steer, -1, 1) * maxSteer + pull * Math.min(1, Math.abs(v) / 6);
    this.steer += clamp(want - this.steer, -dt * lerp(2.6, V.rate, low), dt * lerp(2.6, V.rate, low));
    let contacts = 0;
    for (let i = 0; i < 4; i++) {
      const left = i % 2 === 0, frontW = i < 2, wear = left ? p.wheelL : p.wheelR;
      const grip = GRIP[this.surface] * (1 - terrain.damp * CFG.weather.wet[this.surface]) * off * (0.55 + 0.45 * wear);
      this.ctrl.setWheelSteering(i, frontW ? this.steer : 0);
      this.ctrl.setWheelEngineForce(i, F / 4);
      const hb = c.handbrake && !frontW;
      this.ctrl.setWheelBrake(i, (brake * 9 + (hb ? 5 : 0)) * this.mass * dt * 0.25);
      this.ctrl.setWheelFrictionSlip(i, (frontW ? 1.75 : 1.85) * grip * (hb ? 0.42 : 1));
      this.ctrl.setWheelSideFrictionStiffness(i, hb ? 0.55 : 1);
      if (this.ctrl.wheelIsInContact(i)) contacts++;
    }
    // Ускоритель толкает саму машину: на грязи колёса сорвались бы, и его никто не заметил бы.
    if (rush && contacts > 1 && c.throttle > 0 && v < top) { const k = B.push * (0.5 + 0.5 * p.engine) * this.mass * dt; this.body.applyImpulse({ x: f.x * k, y: 0, z: f.z * k }, true); }
    // Доворот корпуса: помогает только с газом и рулём, пока машина едва катится.
    if (low > 0 && contacts > 2 && t && Math.abs(this.body.angvel().y) < V.max) { const way = Math.sign(Math.abs(v) > 0.4 ? v : t); this.body.applyTorqueImpulse({ x: 0, y: clamp(c.steer, -1, 1) * way * Math.abs(t) * low * V.yaw * this.mass * s.steer * dt, z: 0 }, true); }
    if (contacts && DRAG[this.surface]) {
      const k = DRAG[this.surface] * (1 + terrain.damp * (land === 2 ? 0.45 : 0)) * W.drag * this.mass * dt;
      this.body.applyImpulse({ x: -this.vel.x * k, y: 0, z: -this.vel.z * k }, true);
    }
    const right = rotate(this.rot, { x: 1, y: 0, z: 0 });
    this.slip = contacts ? Math.abs(this.vel.x * right.x + this.vel.z * right.z) : 0;
    // Опрокинувшуюся машину ставим на колёса: сидеть вверх дном не интересно.
    const up = rotate(this.rot, { x: 0, y: 1, z: 0 });
    this.flipped = up.y < 0.35 ? this.flipped + dt : 0;
    if (this.flipped > 1.4) this.place(this.pos.x, this.pos.z, this.yaw, terrain);
    this.ctrl.updateVehicle(dt, undefined, undefined, (col) => col.parent()?.handle !== this.body.handle);
  }

  place(x: number, z: number, yaw: number, terrain: Terrain) {
    const y = Math.max(terrain.height(x, z), -0.5) + this.spec.wheelRadius + this.half[1] + 0.35;
    this.body.setTranslation({ x, y, z }, true); this.body.setRotation(yawQuat(yaw), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.pos = this.prevPos = { x, y, z }; this.rot = this.prevRot = yawQuat(yaw);
    this.vel = this.lastVel = { x: 0, y: 0, z: 0 }; this.grace = 0.5; this.flipped = 0; this.steer = 0;
  }

  /** Куда повернуть орудие, чтобы попасть в точку. Точку у самого борта отодвигаем, иначе орудия смотрели бы друг на друга. */
  private bearing(p: V3, i: number): number {
    const l = this.toLocal(p), m = this.gunMount(i), d = Math.hypot(l.x, l.z), k = d < 1e-3 ? 1 : Math.max(1, (this.half[2] + 2.5) / d); return Math.atan2(l.x * k - m.x, l.z * k - m.z);
  }
  /** Поворот орудия между двумя шагами. */
  turn(i: number, a: number): number { const b = this.swung[i] ?? 0; return b + wrap((this.swing[i] ?? 0) - b) * a; }
  /** Насколько орудие не довёрнуто до точки, радианы. */
  off(p: V3, i = 0): number { return Math.abs(wrap(this.bearing(p, i) - (this.swing[i] ?? 0))); }
  aimAt(p: V3, dt: number) {
    const step = this.spec.turretSpeed * dt * (0.5 + 0.5 * this.state.parts.gun);
    for (let i = 0; i < Math.max(2, this.state.guns.length); i++) { const a = this.swing[i] ?? 0; this.swung[i] = a; this.swing[i] = wrap(a + clamp(wrap(this.bearing(p, i) - a), -step, step)); }
  }

  /** Rapier изредка сам выключает тело только что поставленной машины (примерно одну стоящую из ста), и она навсегда замирает. Включаем обратно и чуть приподнимаем. */
  private wake() {
    this.body.setEnabled(true); this.body.setTranslation({ x: this.pos.x, y: this.pos.y + 0.08, z: this.pos.z }, true); this.body.setRotation(this.rot, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  /** Читает результат шага физики. Возвращает силу удара, если машина во что-то врезалась. */
  sync(dt: number): number {
    if (this.gone) return 0;
    if (!this.body.isEnabled()) this.wake();
    this.prevPos = this.pos; this.prevRot = this.rot;
    this.pos = { ...this.body.translation() }; this.rot = { ...this.body.rotation() };
    this.lastVel = this.vel; if (this.rail) { this.vel = { x: (this.pos.x - this.prevPos.x) / dt, y: 0, z: (this.pos.z - this.prevPos.z) / dt }; return 0; } this.vel = { ...this.body.linvel() };
    if (this.grace > 0) { this.grace -= dt; return 0; }
    return Math.hypot(this.vel.x - this.lastVel.x, this.vel.z - this.lastVel.z);
  }
  /** Попадание отрезка в корпус: доля пути, сторона и точка в осях машины. */
  segment(a: V3, b: V3, pad = 0.3): { t: number; side: 'front' | 'side' | 'rear'; l: V3 } | null {
    const p = this.toLocal(a), q = this.toLocal(b);
    let t0 = 0, t1 = 1, axis = -1, sign = 1;
    for (let i = 0; i < 3; i++) {
      const k = (['x', 'y', 'z'] as const)[i]!, o = p[k], d = q[k] - o, h = this.half[i]! + pad + (i === 1 ? 0.45 : 0);
      if (Math.abs(d) < 1e-7) { if (Math.abs(o) > h) return null; continue; }
      let n = (-h - o) / d, m = (h - o) / d, sg = -1;
      if (n > m) { [n, m] = [m, n]; sg = 1; }
      if (n > t0) { t0 = n; axis = i; sign = sg; }
      t1 = Math.min(t1, m);
      if (t0 > t1) return null;
    }
    const l = { x: lerp(p.x, q.x, t0), y: lerp(p.y, q.y, t0), z: lerp(p.z, q.z, t0) };
    if (axis === 0) return { t: t0, side: 'side', l };
    if (axis === 2) return { t: t0, side: sign > 0 ? 'front' : 'rear', l };
    const nz = p.z / this.half[2], nx = p.x / this.half[0];
    return { t: t0, side: Math.abs(nx) > Math.abs(nz) ? 'side' : nz > 0 ? 'front' : 'rear', l };
  }
  /** Убирает машину из физики. После этого обращаться к её телу нельзя: физика падает и больше не работает. Поэтому `dead` ставим здесь, а второй вызов ничего не делает. */
  private gone = false;
  free() { this.dead = true; if (this.gone) return; this.gone = true; this.world.removeVehicleController(this.ctrl); this.world.removeRigidBody(this.body); }
}
