/** Пять крепостей бандитов: ворота, турели, охрана, вожак и склад. После победы дороги рядом спокойнее. */
import type { Game, Npc, Thing } from './game';
import { CFG, FORTS, GOODS, VEHICLES, keys, type GunId, type VehicleKind } from './data';
import { newVehicle } from './state';
import { FORT_R, type Base } from './terrain';
import { dist2 } from './math';
import type { ItemId } from './trunk';
import type { Trim } from './gear';

export class Forts {
  /** Кого уже выбили сегодня: сбежать и вернуться к целой базе нельзя. */ private lost: Record<number, { day: number; who: string[] }> = {}; /** База, где подняли тревогу. */ alarm: number | null = null;
  constructor(private g: Game) {}
  list(): Base[] { return this.g.terrain.bases.filter((b) => b.fort !== undefined).sort((a, b) => a.fort! - b.fort!); }
  taken(n: number) { return this.g.state.marks.includes(`fort:${n}`); }
  /** Рядом взятая база: здесь спокойнее. */
  calm(p: { x: number; z: number }) { return this.list().some((b) => this.taken(b.fort!) && dist2(b, p) < CFG.calm); }
  crew(n: number): Npc[] { return this.g.npcs.filter((k) => k.brain.fort === n); }
  at(b: Base, a: number, f: number) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return { x: b.x + a * c + f * s, z: b.z - a * s + f * c }; }

  private build(b: Base) {
    const g = this.g, n = b.fort!, F = FORTS[n]!, mem = this.lost[n]?.day === g.state.day ? this.lost[n]!.who : (this.lost[n] = { day: g.state.day, who: [] }).who;
    const post = (id: string, kind: VehicleKind, a: number, f: number, turn: number, gun: GunId | null, hp: number) => {
      if (mem.includes(id)) return; const st = newVehicle(kind, [gun]), spec = { ...VEHICLES[kind] }; spec.hp = st.hp = Math.round(spec.hp * hp); const p = this.at(b, a, f), k = g.addNpc(kind, 'bandits', p.x, p.z, b.yaw + turn, 'parked', { st, spec }); k.v.anchor(g.rapier); k.v.power = CFG.danger.power[Math.min(3, n)]!; if (gun) { k.v.mounts = [{ x: 0, y: k.v.half[1] + 0.35, z: 0 }]; }
      Object.assign(k.brain, { fort: n, tag: 'fort', post: id, decided: true, tier: Math.min(3, n) });
    };
    const car = (id: string, i: number, kind: VehicleKind, a: number, f: number, gun: GunId, tough: number, name?: string) => {
      if (mem.includes(id)) return; const p = this.at(b, a, f), k = g.spawnNpc(kind, 'bandits', p.x, p.z, b.yaw, 'parked', a > 0 ? 1 : -1, { gun, tough, tier: Math.min(3, n) }); Object.assign(k.brain, { fort: n, tag: 'fort', post: id, provoked: true, camp: b, beat: id === 'boss' || id === 'guard2' ? 'yard' : 'lane', laneDir: i % 2 ? -1 : 1 }); if (name) { k.brain.name = name; k.brain.decided = true; k.v.spec = { ...k.v.spec, name }; }
    };
    post('gate', 'gate', 0, FORT_R, 0, null, 1 + n * 0.2); F.turrets.forEach((t, i) => post(`turret${i}`, 'turret', i ? -11 : 11, FORT_R + 2.6, 0, t as GunId, 1 + n * 0.15));
    for (let i = 0; i < F.guards; i++) car(`guard${i}`, i, i === 1 ? 'miner' : 'jackal', i === 2 ? -10 : (i ? 1 : -1) * 3.4, i === 2 ? -8 : FORT_R + 13 + i * 9, F.guns[i % F.guns.length] as GunId, 1);
    car('boss', 1, F.kind as VehicleKind, 12, 3, F.bossGun as GunId, F.hp, F.boss);
    const q = this.at(b, 0, -20), t: Thing = g.addThing({ kind: 'store', x: q.x, z: q.z, yaw: b.yaw + 0.3, r: 12, label: `Склад: ${F.name}` }); t.use = () => this.open(n, t);
  }
  step() {
    const g = this.g, p = g.player.pos; if (g.tick % 20) return;
    for (const b of this.list()) {
      const n = b.fort!; if (this.taken(n)) continue; const d = dist2(b, p), here = g.things.some((t) => t.kind === 'store' && dist2(t, b) < 30);
      if (!here) { if (d < CFG.far) this.build(b); continue; }
      if (d > CFG.far + 160) { for (const k of this.crew(n)) g.drop(k); for (const t of g.things.filter((t) => t.kind === 'store' && dist2(t, b) < 30)) g.removeThing(t); if (this.alarm === n) this.alarm = null; continue; }
      const gate = this.at(b, 0, FORT_R); if (this.alarm !== n && (dist2(gate, p) < Math.min(CFG.camp.fort, g.weather.reach * 0.6) || this.crew(n).some((k) => k.brain.mood === 'parked' && !k.v.rail && k.brain.beat === 'lane' && dist2(k.v.pos, p) < CFG.camp.spot))) this.raise(n);
      if (this.alarm === n) { const inner = this.crew(n).filter((k) => k.brain.mood === 'parked' && !k.v.rail); if (inner.length && !this.crew(n).some((k) => k.brain.post === 'gate')) { for (const k of inner) k.brain.mood = 'fight'; g.note(`${FORTS[n]!.boss} выезжает лично`, 'bad'); } if (d > 330) this.alarm = null; }
    }
  }
  /** Тревога: стреляют турели и наружная охрана. Вожак ждёт за воротами. */
  raise(n: number) {
    if (this.alarm === n) return; const g = this.g, all = this.crew(n); if (!all.length) return; this.alarm = n; const gate = all.some((k) => k.brain.post === 'gate');
    for (const k of all) if (k.brain.post !== 'gate' && k.brain.mood === 'parked' && (k.v.rail || !gate || !['boss', 'guard2'].includes(k.brain.post!))) { k.brain.mood = 'fight'; k.brain.age = 0; }
    g.note(`${FORTS[n]!.name}: тревога! ${gate ? 'Ломайте ворота огнём или тараном' : 'Ворота уже сломаны'}`, 'bad'); g.emit({ type: 'sound', name: 'alarm' });
  }
  /** Вычёркивает выбывшего и объявляет победу, когда не осталось никого. */
  gone(n: Npc) {
    const id = n.brain.fort!, g = this.g; (this.lost[id] ??= { day: g.state.day, who: [] }).who.push(n.brain.post!); n.brain.fort = undefined;
    if (n.brain.post === 'gate') g.note('Ворота упали. Путь открыт', 'good');
    if (!this.rest(id)) g.note(`${FORTS[id]!.name} молчит. Склад ваш`, 'good');
  }
  private rest(n: number) { return this.crew(n).filter((k) => k.brain.post !== 'gate' && (k.brain.mood === 'fight' || k.brain.mood === 'parked')).length; }
  private open(n: number, t: Thing) {
    const g = this.g, F = FORTS[n]!, rest = this.rest(n); if (rest) return g.note(`Сначала разберитесь с хозяевами: осталось ${rest}`, 'bad');
    if (!this.taken(n)) {
      const s = g.state, ids: (ItemId | { id: ItemId; trim?: Trim })[] = [...g.spoils(`fort:${n}`), g.odd(g.rng.pick(F.guns.concat(F.bossGun)) as GunId), 'part', 'part']; if (n > 1) ids.push(g.odd('gizmo'), 'part'); for (let i = 0; i < 2 + n; i++) ids.push(g.rng.pick(keys(GOODS)));
      t.items = g.bundle(ids); s.marks.push(`fort:${n}`); s.money += F.money; s.stats.earned += F.money; s.scrap += 4 + n; for (const k of this.crew(n)) if (k.brain.post === 'gate') g.drop(k); this.alarm = null;
      g.note(`${F.name} взята. Касса: ${F.money} $, металлолом +${4 + n}. Дороги рядом станут спокойнее`, 'good'); g.gainXp(F.xp); g.deed('forts'); g.emit({ type: 'sound', name: 'quest' });
    }
    g.openLoot(t, `Склад: ${F.name}`, F.about);
  }
  clear() { this.alarm = null; }
}
