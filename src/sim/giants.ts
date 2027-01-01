/** Громадины: машины больше дороги, которые разбирают по частям. Едут по рельсам сценария, а не по физике колёс. */
import type { Game, Npc } from './game';
import { BOSSES, CFG, TOWNS, VEHICLES, keys, type BossId, type GunId } from './data';
import { newVehicle } from './state';
import type { Controls, Vehicle } from './vehicle';
import { idle } from './vehicle';
import { clamp, dist2, wrap, type V3 } from './math';
import { DT } from './game';
import { arenaOf, around, covers, postOf } from './arenas';
import type { Prop } from './terrain';
import { Wasps } from './wasps';

export interface Seg { id: string; name: string; hp: number; max: number; at: V3; r: V3; role: 'gun' | 'plate' | 'engine' | 'nest'; gun?: number }
const V = (a: number[]): V3 => ({ x: a[0]!, y: a[1]!, z: a[2]! });
/** Сколько точек дороги состав не доезжает до города. */
const STOP = 75;

export class Giants {
  /** Кто сейчас разбужен. */ awake: BossId | null = null;
  private way: Record<string, { s: number; dir: number; yaw: number; x: number; z: number; goal: number }> = {}; private hatch = 6; private clock = 0;
  wasps: Wasps;
  constructor(private g: Game) { this.wasps = new Wasps(g); }
  done(id: BossId) { return this.g.state.marks.includes(`boss:${id}`); }
  /** Живёт ли громадина в мире: появляется, когда о ней уже ходят слухи, а босс арены вместе со своим заданием. */
  known(id: BossId) { const B = BOSSES[id], s = this.g.state; return this.g.terrain.land === 'home' && !this.g.terrain.relief && (B.quest ? !!s.quests[B.quest] || this.done(id) : s.level >= B.level); }
  /** Идёт ли бой по заданию: без него босс арены сам не нападает. */
  called(id: BossId) { return this.g.quests.active().some(([, , st]) => st.type === 'boss' && st.boss === id); }
  private walls: Record<string, Prop[]> = {}; private cover(id: BossId) { const a = arenaOf(id); return a ? (this.walls[id] ??= covers(this.g.terrain, a)) : []; }
  cars(id?: BossId): Npc[] { return this.g.npcs.filter((n) => n.brain.giant && (!id || n.brain.giant === id)); }
  /** Где искать. Состав едет сам по себе, даже когда его никто не видит. */
  where(id: BossId): { x: number; z: number } {
    const v = this.cars(id)[0]?.v; if (v) return v.pos; const h = this.home(id); if (h) return { x: h.x, z: h.z };
    const p = this.at(this.track(id).s); return { x: p.x, z: p.z };
  }
  /** Лежбище: у босса арены это место на ней. */
  private home(id: BossId): { x: number; z: number; yaw: number } | null { const a = arenaOf(id), h = BOSSES[id].home; return a ? postOf(a) : h ? { x: h[0]!, z: h[1]!, yaw: 0.6 } : null; }
  private track(id: BossId) { const h = this.home(id); return (this.way[id] ??= { s: this.g.terrain.roads[0]!.pts.length * 2, dir: 1, yaw: h?.yaw ?? 0.6, x: h?.x ?? 0, z: h?.z ?? 0, goal: 0 }); }
  /** Точка большой дороги на расстоянии s метров от порта. */
  private at(s: number) { const r = this.g.terrain.roads[0]!, k = clamp(s / r.step, 0, r.pts.length - 1.01), i = Math.floor(k), t = k - i, a = r.pts[i]!, b = r.pts[i + 1]!; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t }; }

  /** Доля урона, которая доходит до корпуса: чем больше сорвано, тем он уязвимее. */
  exposed(id: BossId) { const all = this.cars(id).flatMap((n) => n.v.segs ?? []), gone = BOSSES[id].cars.reduce((n, c) => n + c.segs.length, 0) - all.filter((s) => s.hp > 0).length, total = BOSSES[id].cars.reduce((n, c) => n + c.segs.length, 0); return 0.1 + 0.9 * (gone / total) ** 1.5; }
  left(id: BossId) { return this.cars(id).flatMap((n) => n.v.segs ?? []).filter((s) => s.hp > 0).length; }

  private build(id: BossId) {
    const g = this.g, B = BOSSES[id], w = this.track(id), up = 1 + Math.max(0, g.state.level - B.level) * 0.05, /* Прибавка прочности, как у всех врагов. Урон громадин прежний: бой с ними и так стал в полтора раза дольше. */ firm = up * CFG.foe.buff.hp;
    B.cars.forEach((c, i) => {
      const st = newVehicle(c.kind, c.guns as GunId[]); st.guns = [...(c.guns as GunId[])]; const spec = { ...VEHICLES[c.kind], name: i || B.track ? `${B.name}: ${VEHICLES[c.kind].name.toLowerCase()}` : B.name }; if (c.kind === 'loco') spec.name = B.name; spec.hp = Math.round(spec.hp * firm); st.hp = spec.hp;
      const p = B.track ? this.at(w.s - w.dir * this.gap(id, i)) : { x: w.x, z: w.z }, n = g.addNpc(c.kind, 'bandits', p.x, p.z, w.yaw, 'parked', { st, spec });
      n.v.anchor(g.rapier); n.v.mounts = c.mounts.map(V); n.v.power = (B.might ?? 0.9) * up; n.v.pierce = B.pierce ?? 0; n.v.segs = c.segs.map((s) => ({ ...s, hp: Math.round(s.hp * firm), max: Math.round(s.hp * firm), at: V(s.at), r: V(s.r) })) as Seg[];
      Object.assign(n.brain, { giant: id, tag: 'giant', decided: true, name: spec.name, tier: 2 }); this.lay(n.v, p.x, p.z, w.yaw, true);
    });
  }
  private gap(id: BossId, i: number) { let d = 0; for (let k = 1; k <= i; k++) d += (VEHICLES[BOSSES[id].cars[k - 1]!.kind].size[2]! + VEHICLES[BOSSES[id].cars[k]!.kind].size[2]!) / 2 + 0.7; return d; }
  /** Ставит тело на землю с учётом уклона. */
  private lay(v: Vehicle, x: number, z: number, yaw: number, now = false) {
    const T = this.g.terrain, L = v.half[2] * 0.8, W = v.half[0] * 0.8, s = Math.sin(yaw), c = Math.cos(yaw), h = (a: number, f: number) => T.height(x + s * f + c * a, z + c * f - s * a), y1 = h(0, L), y2 = h(0, -L), pitch = -Math.atan2(y1 - y2, L * 2), mid = Math.max((y1 + y2) / 2, h(0, 0), h(W, 0) - 0.4, h(-W, 0) - 0.4);
    const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2), q = { x: cy * sp, y: sy * cp, z: -sy * sp, w: cy * cp }, p = { x, y: mid + v.half[1] + 0.75, z };
    if (now) { v.body.setTranslation(p, true); v.body.setRotation(q, true); v.pos = v.prevPos = p; v.rot = v.prevRot = q; } else { v.body.setNextKinematicTranslation(p); v.body.setNextKinematicRotation(q); }
  }

  step() {
    const g = this.g, p = g.player.pos; if (g.tick % 20 === 0) for (const id of keys(BOSSES)) if (this.known(id) && !this.done(id) && !this.cars(id).length && dist2(this.where(id), p) < CFG.far) this.build(id);
    for (const id of keys(BOSSES)) if (this.known(id) && !this.done(id)) this.move(id);
    const id = this.awake; if (!id) return; const list = this.cars(id); if (!list.length) { this.awake = null; this.wasps.halt(); return; }
    this.clock += DT; if (dist2(list[0]!.v.pos, p) > 260) { this.awake = null; this.wasps.halt(); g.note(`${BOSSES[id].name} потерял вас из виду`); return; }
    const nests = list.flatMap((n) => (n.v.segs ?? []).filter((s) => s.role === 'nest' && s.hp > 0).map((s) => [n, s] as const));
    const W = BOSSES[id].wasps; if (!W) return; this.wasps.step(id, this.cover(id));
    if (nests.length && (this.hatch -= DT) <= 0) {
      const mad = this.furious(id), room = W.most + (mad ? 1 : 0) - this.wasps.list().length; this.hatch = W.every;
      for (const [n, s] of nests.map((k) => ({ k, r: g.rng.next() })).sort((a, b) => a.r - b.r).map((a) => a.k).slice(0, Math.min(room, W.pack + (mad ? 1 : 0)))) { const q = n.v.toWorld({ x: Math.sign(s.at.x) * (n.v.half[0] + 1.5), y: 0, z: s.at.z }); this.wasps.launch(id, q.x, q.z, n.v.yaw + Math.sign(s.at.x) * 1.57); }
    }
  }
  /** Осталась половина частей: машина злится, едет быстрее и стреляет дольше. */
  furious(id: BossId) { const all = BOSSES[id].cars.reduce((n, c) => n + c.segs.length, 0); return !!BOSSES[id].quest && this.awake === id && this.left(id) <= all / 2; }
  private slow(id: BossId) { const seg = this.cars(id).flatMap((n) => n.v.segs ?? []); return seg.some((s) => s.role === 'engine' && s.hp <= 0) ? 0.5 : 1; }
  private move(id: BossId) {
    const g = this.g, B = BOSSES[id], w = this.track(id), list = this.cars(id), sp = B.speed * this.slow(id) * (this.awake === id && B.track ? 1.15 : 1) * (this.furious(id) ? 1.6 : 1), p = g.player.pos, up = this.awake === id;
    if (B.track) {
      const end = (g.terrain.roads[0]!.pts.length - STOP) * 4; w.s += w.dir * sp * DT; if (w.s > end) w.dir = -1; else if (w.s < STOP * 4) w.dir = 1;
      // Задним ходом состав идёт так же уверенно, как передним: голова смотрит туда же.
      list.forEach((n) => { const i = BOSSES[id].cars.findIndex((c) => c.kind === n.v.state.kind), s = w.s - this.gap(id, i), a = this.at(s - 2.5), b = this.at(s + 2.5), m = this.at(s); this.lay(n.v, m.x, m.z, Math.atan2(b.x - a.x, b.z - a.z)); n.v.speed = sp * w.dir; }); return;
    }
    const n = list[0]; if (!n) return; const T = g.terrain, home = this.home(id)!, yard = arenaOf(id), walls = this.cover(id);
    // Разбуженный ползёт к вам, но далеко от лежбища не уходит. Спящий топчется на месте.
    // На арене он держится двора и объезжает укрытия, которые не может снести.
    if (yard && !up) { n.v.speed = 0; this.lay(n.v, w.x, w.z, w.yaw); return; }
    const to = up && dist2(yard ?? home, p) < (yard ? yard.r : 170) ? p : yard ?? home, d = dist2(to, w), go = around(w, to, walls, 4.4), want = up ? Math.atan2(go.x, go.z) : w.yaw + 0.3, turn = clamp(wrap(want - w.yaw), -1, 1) * (up ? 0.34 : 0.05) * DT; w.yaw = wrap(w.yaw + turn);
    const v = up && d > 9 ? sp : up ? 0 : 0.5, x = w.x + Math.sin(w.yaw) * v * DT, z = w.z + Math.cos(w.yaw) * v * DT;
    if (T.height(x, z) > 0.4 && T.riverDist(x, z) > 12 && !T.outside(x, z, 110) && keys(TOWNS).every((t) => dist2(TOWNS[t], { x, z }) > 170) && dist2(home, { x, z }) < 185 && !walls.some((k) => { const q = dist2(k, { x, z }); return q < k.r * k.s + 3 && q < dist2(k, w); })) { w.x = x; w.z = z; }
    n.v.speed = v; this.lay(n.v, w.x, w.z, w.yaw);
  }
  /** Башни стреляют, пока целы: очередь, пауза, очередь. */
  think(n: Npc): Controls {
    const g = this.g, id = n.brain.giant!, B = BOSSES[id], v = n.v, p = g.player, d = dist2(v.pos, p.pos); if (!this.awake && !B.track && !B.quest && d < B.range * 0.8 && g.tick % 20 === 0) this.wake(id);
    if (this.awake !== id) return idle(); n.brain.age += DT;
    const t = d / 130, c = idle(), [on, lap] = B.quest ? (this.furious(id) ? [1.6, 3.8] : [1.1, 4]) : [1.5, 3.4]; c.aim = { x: p.pos.x + p.vel.x * t, y: p.pos.y, z: p.pos.z + p.vel.z * t }; c.fire = (this.clock + v.id * 1.3) % lap < on && d < B.range && !g.field.smoked(v.pos, p.pos) && this.clock > 1.5; return c;
  }
  wake(id: BossId) { if (this.awake) return; const g = this.g; this.awake = id; this.clock = 0; this.hatch = 3; for (const n of this.cars(id)) { n.brain.mood = 'fight'; n.brain.provoked = true; } g.note(BOSSES[id].wake, 'bad'); g.emit({ type: 'sound', name: 'horn' }); g.crew.say('boss'); }

  /** Попадание в громадину: сначала страдает часть, в которую целились. */
  hit(v: Vehicle, dmg: number, l: V3, by: Vehicle | null, pos: V3): number {
    const id = this.g.npcs.find((n) => n.v === v)?.brain.giant; if (!id) return 0; if (by === this.g.player) this.wake(id);
    let best: Seg | null = null, gap = 1.1; for (const s of v.segs!) { if (s.hp <= 0) continue; const d = Math.hypot(Math.max(0, Math.abs(l.x - s.at.x) - s.r.x), Math.max(0, Math.abs(l.y - s.at.y) - s.r.y), Math.max(0, Math.abs(l.z - s.at.z) - s.r.z)); if (d < gap) { gap = d; best = s; } }
    if (best) { best.hp -= dmg; if (best.hp <= 0) this.rip(v, best, pos); }
    const core = dmg * this.exposed(id) * (best ? 0.35 : 1); v.state.hp -= core; return best ? dmg : core;
  }
  /** Часть отлетела: башня замолкает, котёл глохнет. */
  rip(v: Vehicle, s: Seg | undefined = v.segs!.find((k) => k.hp > 0), pos: V3 = v.pos) {
    if (!s) return; const g = this.g, n = g.npcs.find((k) => k.v === v), id = n?.brain.giant; s.hp = 0; if (s.gun !== undefined) v.state.guns[s.gun] = null; if (!id) return;
    g.emit({ type: 'boom', pos: v.toWorld(s.at), size: 1.3 }); g.gainXp(20); const left = this.left(id), mad = this.furious(id); g.note(left ? `Сорвано: ${s.name.toLowerCase()}. Осталось частей: ${left}` : `Сорвано: ${s.name.toLowerCase()}. Корпус открыт, добивайте!`, 'good'); void pos;
    if (mad && this.left(id) + 1 > BOSSES[id].cars.reduce((n, c) => n + c.segs.length, 0) / 2 && BOSSES[id].rage) g.note(BOSSES[id].rage!, 'bad');
    const q = v.toWorld({ x: (Math.sign(s.at.x) || 1) * (v.half[0] + 4), y: 0, z: s.at.z }); g.addThing({ kind: 'junk', x: q.x, z: q.z, yaw: v.yaw, r: 0, label: 'Сорванная деталь', life: 180 });
  }
  /** Вагон или вся машина уничтожены. Возвращает добычу, если это конец. */
  fell(n: Npc): boolean {
    const id = n.brain.giant!, g = this.g, B = BOSSES[id], rest = this.cars(id); if (n.v.state.kind !== B.cars[0]!.kind && rest.length) return false;
    for (const k of rest) { g.emit({ type: 'boom', pos: k.v.pos, size: 2.2 }); g.drop(k); } this.wasps.halt();
    this.awake = null; g.state.marks.push(`boss:${id}`); g.state.money += B.money; g.state.stats.earned += B.money; g.note(`${B.end} Награда: ${B.money} $`, 'good'); g.emit({ type: 'sound', name: 'quest' }); g.gainXp(B.xp); g.deed('bosses'); g.emit({ type: 'save' }); return true;
  }
  clear() { this.awake = null; }
}
