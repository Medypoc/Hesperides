/** Поведение соперников. У каждого своя манера и слабое место. */
import type { Game } from './game';
import { idle, type Controls, type Vehicle } from './vehicle';
import { clamp, dist2, wrap } from './math';
import { CFG, TOWNS, WEAPONS, famOf, keys, type BossId, type QuestId, type RivalId } from './data';
import { trait } from './state';
import { ROLE, type Role } from './gang';
import { patrol, sortie } from './camps';
import type { Base, Road } from './terrain';

export type Mood = 'fight' | 'flee' | 'surrender' | 'travel' | 'parked';
export interface Brain {
  mood: Mood; age: number; orbit: number; burst: number; windup: number; stuck: number; /** Сколько раз подряд застрял. */ jam?: number; reverse: number; think: number; /** Наибольший ход, пока впереди преграда. */ clear?: number;
  charge: number; decided: boolean; road?: Road; roadI?: number; roadDir?: number; feeler: number; provoked: boolean; ransomed: boolean; aimLock?: { x: number; y: number; z: number }; tag?: string; mines: number;
  /** Хозяин: громадина, соперник или крепость, и место в ней. */ giant?: BossId; rival?: RivalId; fort?: number; post?: string;
  /** Лагерь, из которого машина, её дозор, место на просёлке и выехала ли она за ворота. */ camp?: Base; /** До какого тика огневая точка базы отвечает на дальний обстрел. */ far?: number; /** Сколько раз подряд в неё попали издали и на каком тике в последний раз. */ stung?: [number, number]; beat?: 'yard' | 'lane'; laneI?: number; laneDir?: number; out?: boolean;
  grudge?: number; /** С кем воюет чужой патруль: номер машины. */ duel?: number; lane?: boolean; quest?: QuestId; name?: string; talked?: number; cruise?: number; blocked?: number;
  /** Тик, на котором водитель поднял белый флаг. После этого добивать его значит предать. */
  /** Сдавался ли. Его судьба не меняет репутацию. */ gaveUp?: boolean; tier?: number; /** Уровень бандита: от него зависят прочность, урон, орудие и деньги. */ level?: number; role?: Role; /** Где врага видели в последний раз. */ seenAt?: { x: number; z: number }; /** Видит врага прямо сейчас. */ sure?: boolean; /** Уже разъехался с игроком. */ met?: boolean; /** Проехал мимо штурма и решил, вступаться ли. */ passed?: boolean;
}
/** С какого расстояния ИИ обычно открывает огонь из этого орудия. */
export const usual = (w: { range: number; pellets?: number }) => Math.min(CFG.foe.reach.most, w.range * (w.pellets! > 1 ? CFG.foe.reach.shot : CFG.foe.reach.share));
export const newBrain = (mood: Mood, orbit = 1): Brain => ({
  mood, age: 0, orbit, burst: 1.2, windup: 0, stuck: 0, reverse: 0, think: 0, charge: 0, decided: false, feeler: 0, provoked: false, ransomed: false, mines: 5,
});

/** Руль к точке с объездом препятствий и выходом из тупика. */
export function steerTo(g: Game, v: Vehicle, b: Brain, x: number, z: number, speed: number, dt: number): Controls {
  const c = idle();
  const err = wrap(Math.atan2(x - v.pos.x, z - v.pos.z) - v.yaw);
  if (b.reverse > 0) {
    b.reverse -= dt; c.throttle = -1; c.steer = (err > 0 ? -1 : 1) * (b.jam && b.jam % 3 === 0 ? -1 : 1);
    return c;
  }
  b.think -= dt;
  if (b.think <= 0) {
    b.think = 0.1; const V = CFG.avoid, pace = Math.abs(v.speed), reach = Math.min(clamp(pace * V.look, V.near, V.far), Math.hypot(x - v.pos.x, z - v.pos.z) + 4);
    // Лучи веером по ширине машины с запасом: между двумя крайними помещается целый ствол. На малом ходу и на уступе запас меньше, чтобы не теряться в тесном дворе и не шарахаться от скалы к обрыву.
    const roomy = pace > 5 && !g.terrain.ledge?.on(v.pos.x, v.pos.z), wide = v.half[0] * (roomy ? 1 : 0.6) + (roomy ? V.room : 0), hit = (a: number) => { let k = 1; for (const u of FAN) k = Math.min(k, g.obstacle(v, v.yaw + a, reach, u * wide, true)); return k; }, goal = clamp(err, -0.6, 0.6), was = b.feeler; let ahead = hit(0);
    b.feeler = 0; if (ahead < 0.97 || (Math.abs(goal) > 0.1 && hit(goal) < 0.8)) { let top = -9; for (const a of DODGE) { const h = hit(a), k = h - Math.abs(a - goal) * 0.22 - Math.abs(a) * 0.05 - (was * a < 0 ? V.keep : 0); if (k > top) { top = k; b.feeler = a || 0.01; } } }
    // Перед преградой тормозят заранее: ход не больше того, с которого машина ещё успеет отвернуть.
    b.clear = ahead > 0.97 ? undefined : Math.max(V.crawl, Math.sqrt(2 * V.brake * Math.max(0, ahead * reach - v.half[2])));
  }
  c.steer = clamp((b.feeler || err) * 2.4, -1, 1);
  const turnSlow = Math.abs(err) > 1 ? 0.55 : 1, want = Math.min(speed * turnSlow * (b.feeler ? 0.8 : 1), b.clear ?? 99);
  c.throttle = v.speed < want ? 1 : v.speed > want + (b.clear ? 1 : 4) ? (b.clear ? -1 : -0.6) : 0;
  c.handbrake = Math.abs(err) > 1.5 && v.speed > 11 && !b.clear;
  b.stuck = Math.abs(v.speed) < 1 && speed > 2 ? b.stuck + dt : 0;
  if (Math.abs(v.speed) > 6) b.jam = 0;
  // Застрял снова на том же месте: сдаём назад дольше, а каждый третий раз с рулём в другую сторону.
  if (b.stuck > 1.3) { b.stuck = 0; b.reverse = 1.3 + 0.6 * Math.min(3, b.jam ?? 0); b.jam = (b.jam ?? 0) + 1; }
  return c;
}

/** Доли ширины, по которым водитель смотрит вперёд. */
const FAN = [0, 1, -1, 0.5, -0.5];
/** Куда свернуть от препятствия, радианы от носа. */
const DODGE = [0, 0.15, -0.15, 0.3, -0.3, 0.5, -0.5, 0.75, -0.75, 1.1, -1.1];
export function followRoad(g: Game, v: Vehicle, b: Brain, speed: number, dt: number): Controls {
  if (!b.road) {
    const n = g.terrain.nearestRoad(v.pos.x, v.pos.z, true);
    b.road = n?.road ?? g.terrain.roads[0]!; b.roadI = n?.i ?? 0; b.roadDir ??= 1;
  }
  const pts = b.road.pts;
  while (b.roadI! > 0 && b.roadI! < pts.length - 1 && dist2(pts[b.roadI!]!, v.pos) < 14) b.roadI! += b.roadDir!;
  b.roadI = clamp(b.roadI!, 0, pts.length - 1);
  // У Форт-Виктории с опущенным шлагбаумом разворачиваются перед КПП.
  // Мирные машины доезжают до города и разворачиваются, держась правой стороны.
  if (b.tag === 'traffic') { const lo = g.shutAt(pts[0]!) ? 27 : 9, hi = pts.length - 1 - (g.shutAt(pts.at(-1)!) ? 27 : 9); if (b.roadI < lo || b.roadI > hi) { b.roadDir = b.roadI < lo ? 1 : -1; b.roadI = b.roadI < lo ? lo + 3 : hi - 3; } }
  const p = pts[b.roadI]!;
  if (b.tag === 'traffic' || (b.lane && b.roadI > 8 && b.roadI < pts.length - 9)) {
    const q = pts[clamp(b.roadI + b.roadDir!, 0, pts.length - 1)]!, yaw = Math.atan2(q.x - p.x, q.z - p.z), lane = b.road.width * 0.22;
    return steerTo(g, v, b, p.x - Math.cos(yaw) * lane, p.z + Math.sin(yaw) * lane, speed, dt);
  }
  return steerTo(g, v, b, p.x, p.z, speed, dt);
}

function lead(v: Vehicle, t: Vehicle, speed: number) {
  const time = dist2(v.pos, t.pos) / speed;
  return { x: t.pos.x + t.vel.x * time, y: t.pos.y, z: t.pos.z + t.vel.z * time };
}

export function think(g: Game, v: Vehicle, b: Brain, dt: number): Controls {
  b.age += dt;
  if (v.cover) return { ...idle(), handbrake: true };
  if (b.mood === 'parked' && b.camp && !v.rail) return patrol(g, v, b, dt);
  if (b.mood === 'surrender' || b.mood === 'parked') return { ...idle(), handbrake: true, throttle: v.speed > 1.5 ? -1 : 0 };
  const foe = g.pickFoe(v);
  if (b.mood === 'travel' && (b.tag === 'chase' || b.tag === 'escort' || !(b.provoked && foe))) {
    // Подопечный ждёт отставшего, но под огнём не останавливается.
    if (b.tag === 'escort' && dist2(v.pos, g.player.pos) > 110) return { ...idle(), handbrake: true, throttle: v.speed > 1.5 ? -1 : 0 };
    const c = followRoad(g, v, b, b.cruise ?? v.spec.vmax / 3.6 * 0.7, dt);
    if (b.tag === 'chase') { const k = g.player; /* Далеко не уходит, но с места трогается бодро. */ if (dist2(k.pos, v.pos) > 90 && v.speed > CFG.runner.easy) c.throttle = Math.min(c.throttle, 0.3); }
    if (b.tag !== 'traffic') return c;
    // Пропускаем того, кто впереди. Если он стоит слишком долго, объезжаем.
    const ahead = g.vehicles().some((o) => { if (o === v) return false; const l = v.toLocal(o.pos); return l.z > 0 && l.z < v.half[2] + o.half[2] + 3 + Math.max(0, v.speed) * 0.9 && Math.abs(l.x) < v.half[0] + o.half[0] + 0.3; });
    b.blocked = ahead ? (b.blocked ?? 0) + dt : Math.max(0, (b.blocked ?? 0) - dt * 2);
    if (ahead && b.blocked < 4) { b.stuck = 0; c.throttle = v.speed > 0.6 ? -1 : 0; c.handbrake = v.speed < 2; } else if (ahead) c.steer = clamp(c.steer - 0.8, -1, 1);
    return c;
  }
  // Противник по заданию ждёт на месте, пока вы не подъедете.
  if (b.quest && !v.ally && (!foe || (!b.met && v.state.hp >= v.spec.hp))) return b.camp ? patrol(g, v, b, dt) : { ...idle(), handbrake: true };
  const leave = b.camp && !b.quest && !v.rail && !v.ally && b.mood === 'fight' ? sortie(g, v, b, !!foe, dt) : null; if (leave && !foe) return leave;
  if (!foe) return v.ally ? steerTo(g, v, b, g.player.pos.x - g.player.forward.x * 14, g.player.pos.z - g.player.forward.z * 14, clamp((dist2(v.pos, g.player.pos) - 12) * 0.8, 0, 24), dt) : followRoad(g, v, b, 12, dt);
  const d = dist2(v.pos, foe.pos), away = Math.atan2(v.pos.x - foe.pos.x, v.pos.z - foe.pos.z);

  // Раненый решает один раз: сбежать, сдаться или драться дальше.
  if (!b.decided && v.state.hp < v.spec.hp * 0.32 && v.faction === 'bandits' && !v.ally) {
    b.decided = true;
    const r = g.rng.next();
    const yields = Math.max(0, 0.35 * (1 + trait(g.state, 'surrender') * 1.5)), runs = yields + 0.3 + trait(g.state, 'flee'); if (r < yields) { b.mood = 'surrender'; v.surrendered = true; g.surrendered(v); return idle(); }
    if (r < runs) { b.mood = 'flee'; g.emit({ type: 'toast', text: `${v.spec.name} уходит. Можно догнать.` }); }
  }
  // Затянувшаяся возня никому не нужна: через полторы минуты бандит уезжает.
  if (v.faction === 'bandits' && !b.quest && !b.tag && b.age > 90 * (1 - trait(g.state, 'hidden'))) b.mood = 'flee';
  for (const id of keys(TOWNS)) if (v.faction === 'bandits' && !v.ally && dist2(TOWNS[id], v.pos) < 125) b.mood = 'flee';
  if (b.mood === 'flee') {
    const home = Math.atan2(g.terrain.cx - v.pos.x, g.terrain.cz - v.pos.z);
    const a = Math.hypot(v.pos.x - g.terrain.cx, v.pos.z - g.terrain.cz) > g.terrain.half * 0.72 ? home : away;
    return steerTo(g, v, b, v.pos.x + Math.sin(a) * 60, v.pos.z + Math.cos(a) * 60, 40, dt);
  }

  let c: Controls; const role = b.role ?? ROLE[v.state.kind] ?? 'flank', kind = v.state.kind;
  // Сквозь дым никто не видит: едут туда, где вас видели, и не стреляют.
  if (g.field.smoked(v.pos, foe.pos)) { b.windup = 0; b.seenAt ??= { x: foe.pos.x, z: foe.pos.z }; const k = b.seenAt; return dist2(k, v.pos) < 12 ? { ...idle(), handbrake: true } : steerTo(g, v, b, k.x, k.z, 11, dt); }
  b.seenAt = undefined;
  const flank = (r: number, turn: number) => ({ x: foe.pos.x + foe.vel.x * 0.7 + Math.sin(away + b.orbit * turn) * r, z: foe.pos.z + foe.vel.z * 0.7 + Math.cos(away + b.orbit * turn) * r });
  if (role === 'ram' && kind === 'bull') {
    // «Буллок» держит к врагу лоб и время от времени идёт на таран.
    b.charge -= dt;
    if (b.charge < -5 && d < 48) b.charge = 3.2;
    if (b.charge > 0) c = steerTo(g, v, b, foe.pos.x + foe.vel.x * 0.5, foe.pos.z + foe.vel.z * 0.5, 40, dt);
    else c = d > 42 ? steerTo(g, v, b, foe.pos.x, foe.pos.z, 13, dt) : steerTo(g, v, b, foe.pos.x, foe.pos.z, d < 20 ? 2.2 : 5, dt);
  } else if (role === 'dive') {
    // Рустер кружит на скорости вне боя, а потом пролетает вплотную и бьёт картечью в упор.
    const D = CFG.raid.dive; b.charge -= dt; if (b.charge < -D.rest && d > D.close) b.charge = 4; if (b.charge > 0 && d < 6 && b.charge < 3.4) { b.charge = 0; b.orbit *= -1; }
    const t = clamp(d / 28, 0.1, 0.9), s = 3.2 * b.orbit, p = b.charge > 0 ? { x: foe.pos.x + foe.vel.x * t + Math.cos(away) * s, z: foe.pos.z + foe.vel.z * t - Math.sin(away) * s } : flank(D.far, 0.8); c = steerTo(g, v, b, p.x, p.z, b.charge > 0 ? 40 : 26, dt);
  } else if (role === 'ram') {
    // Лёгкий таран разгоняется издалека, бьёт и уходит на новый круг.
    b.charge -= dt; if (b.charge < -3.4 && d > 14) b.charge = 4; if (b.charge > 0 && d < 5.5 && b.charge < 3.4) b.charge = 0;
    const t = clamp(d / 26, 0.1, 0.9), p = b.charge > 0 ? { x: foe.pos.x + foe.vel.x * t, z: foe.pos.z + foe.vel.z * t } : flank(34, 0.7); c = steerTo(g, v, b, p.x, p.z, b.charge > 0 ? 40 : 20, dt);
  } else if (role === 'far') {
    // Стрелок держит дистанцию, а раненый прячется в дыму.
    if (g.rng.chance(dt * 0.1)) b.orbit *= -1; const p = d > 72 ? foe.pos : flank(56, d < 40 ? 0.35 : 0.6); c = steerTo(g, v, b, p.x, p.z, d < 40 || d > 72 ? 32 : 10, dt);
    c.device = b.mines > 0 && v.state.gadget === 'smoke' && v.state.hp < v.spec.hp * 0.6 && d < 50;
  } else if (role === 'mine') {
    // «Диггер» обгоняет, подрезает и сыплет мины или масло перед носом.
    const s = Math.max(Math.hypot(foe.vel.x, foe.vel.z), 6), fx = foe.vel.x / s, fz = foe.vel.z / s;
    const ahead = d < 14 ? 60 : 24;
    c = steerTo(g, v, b, foe.pos.x + fx * ahead + fz * 4 * b.orbit, foe.pos.z + fz * ahead - fx * 4 * b.orbit, 40, dt);
    const inFront = (v.pos.x - foe.pos.x) * fx + (v.pos.z - foe.pos.z) * fz;
    c.device = b.mines > 0 && inFront > 9 && d < 34;
    if (d < 6) c.throttle = 1;
  } else {
    // Налётчики и патруль кружат и ищут борт.
    const w = v.state.guns[0] && famOf(v.state.guns[0]), r = w === 'shotgun' ? 11 : w === 'flamer' ? 7 : w === 'rocket' ? 38 : kind === 'patrol' ? 26 : 20;
    if (g.rng.chance(dt * 0.12)) b.orbit *= -1;
    const p = d > 60 ? { x: foe.pos.x, z: foe.pos.z } : flank(r, 0.85);
    c = steerTo(g, v, b, p.x, p.z, d > 60 ? 40 : 17, dt);
  }

  if (leave) c = leave;
  const gun = v.state.guns[0];
  if (gun && v.state.parts.gun > 0.12) {
    const w = WEAPONS[gun], fam = w.fam, slow = w.wait > 0 && fam !== 'shotgun', aim = lead(v, foe, w.speed);
    c.aim = { x: aim.x, y: fam === 'rocket' ? foe.pos.y - 0.5 : foe.pos.y, z: aim.z };
    const range = fam === 'flamer' ? 14 : role === 'dive' ? CFG.raid.dive.close : (b.far ?? 0) > g.tick ? CFG.raid.far.sight : usual(w), off = v.off(c.aim);
    if (slow) {
      // Перед выстрелом тяжёлое орудие замирает: это окно, чтобы уйти с линии.
      if (b.windup > 0) { b.windup -= dt; c.aim = b.aimLock ?? c.aim; if (b.windup <= 0) c.fire = true; }
      else if (d < range && d > (w.blast ? 14 : 0) && off < 0.05 && v.cool[0]! <= 0 && !(fam === 'harpoon' && g.field.roped(v))) { b.windup = 0.75; b.aimLock = c.aim; }
    } else {
      b.burst -= dt;
      if (b.burst < -1.7) b.burst = 1.1;
      c.fire = b.burst > 0 && d < range && off < 0.09;
    }
  }
  return c;
}
