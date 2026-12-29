/** Крепости бандитов: ворота, турели, охрана, вожак и склад. У базы с планом (yards.ts) есть ещё сирена, генератор, цистерна и три входа, а после победы её отдают фракции. */
import type { Game, Npc, Thing } from './game';
import { CFG, FACTIONS, FORTS, POSTS, VEHICLES, WEAPONS, keys, type FactionId, type Fam, type GunId, type VehicleKind } from './data';
import { favor } from './echo';
import { guide, zoneOf, type P } from './yards';
import { usual } from './ai';
import type { Vehicle } from './vehicle';
import type { Role } from './gang';
import { newVehicle } from './state';
import { FORT_R, planOf, type Base } from './terrain';
import { dist2 } from './math';
import type { ItemId } from './trunk';
import type { Trim } from './gear';

export class Forts {
  /** Кого уже выбили сегодня: сбежать и вернуться к целой базе нельзя. */ private lost: Record<number, { day: number; who: string[] }> = {}; /** База, где подняли тревогу. */ alarm: number | null = null;
  /** Сирена воет: когда началось и позвали ли уже подмогу. */ private call: { n: number; at: number; done: boolean } | null = null;
  constructor(private g: Game) {}
  list(): Base[] { return this.g.terrain.bases.filter((b) => b.fort !== undefined).sort((a, b) => a.fort! - b.fort!); }
  taken(n: number) { return this.g.state.marks.includes(`fort:${n}`); }
  /** Рядом взятая база: здесь спокойнее. */
  calm(p: { x: number; z: number }) { return this.list().some((b) => this.taken(b.fort!) && dist2(b, p) < CFG.calm); }
  crew(n: number): Npc[] { return this.g.npcs.filter((k) => k.brain.fort === n); }
  at(b: Base, a: number, f: number) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return { x: b.x + a * c + f * s, z: b.z - a * s + f * c }; }
  /** Точка мира в местных осях базы. */
  local(b: Base, p: { x: number; z: number }): P { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), x = p.x - b.x, z = p.z - b.z; return { a: x * c - z * s, f: x * s + z * c }; }
  /** Сломана ли сегодня эта постройка. */
  broken(n: number, id: string) { return this.taken(n) ? id !== 'tower' || this.g.state.marks.includes(`fall:${n}`) : this.lost[n]?.day === this.g.state.day && this.lost[n]!.who.includes(id); }
  /** Куда ехать по двору с планом, чтобы попасть к цели. null, если прямая дорога свободна. */
  way(b: Base, from: { x: number; z: number }, to: { x: number; z: number }) { const plan = planOf(b), w = plan && guide(plan, (id) => this.broken(b.fort!, id), this.local(b, from), this.local(b, to)); return w ? this.at(b, w.a, w.f) : null; }
  /** Осмотрена ли база с точки обзора. */
  spied(n: number) { return this.g.state.marks.includes(`spy:${n}`); }
  /** Кому отдана база. */
  holder(n: number): FactionId | null { return this.g.state.holds[n] ?? null; }
  /** База Братства рядом: здешние бандиты вас не трогают. */
  truce(p: { x: number; z: number }) { return this.list().some((b) => this.holder(b.fort!) === 'bandits' && dist2(b, p) < CFG.hold.calm); }
  /** Чей пост рядом. */
  near(p: { x: number; z: number }): FactionId | null { const b = this.list().find((k) => this.holder(k.fort!) && dist2(k, p) < CFG.hold.calm); return b ? this.holder(b.fort!) : null; }

  private build(b: Base) {
    const plan = planOf(b), R = CFG.raid;
    const g = this.g, n = b.fort!, F = FORTS[n]!, mem = this.lost[n]?.day === g.state.day ? this.lost[n]!.who : (this.lost[n] = { day: g.state.day, who: [] }).who;
    const post = (id: string, kind: VehicleKind, a: number, f: number, turn: number, gun: GunId | null, hp: number) => {
      if (mem.includes(id)) return; const st = newVehicle(kind, [gun]), spec = { ...VEHICLES[kind] }; spec.hp = st.hp = Math.round(spec.hp * hp * (gun ? g.harsh.post : 1)); const p = this.at(b, a, f), k = g.addNpc(kind, 'bandits', p.x, p.z, b.yaw + turn, 'parked', { st, spec }); k.v.anchor(g.rapier); k.v.power = CFG.grade.power[Math.min(3, n)]! * g.harsh.power; if (gun) { k.v.mounts = [{ x: 0, y: k.v.half[1] + 0.35, z: 0 }]; }
      Object.assign(k.brain, { fort: n, tag: 'fort', post: id, decided: true, tier: Math.min(3, n) });
    };
    const car = (id: string, i: number, kind: VehicleKind, a: number, f: number, gun: GunId, tough: number, name?: string, role?: Role) => {
      if (mem.includes(id)) return; const p = this.at(b, a, f), k = g.spawnNpc(kind, 'bandits', p.x, p.z, b.yaw, 'parked', a > 0 ? 1 : -1, { gun, tough, tier: Math.min(3, n), elite: !!name, ...(name ? { level: Math.max(g.harsh.level[0]!, g.state.level) + g.rng.int(CFG.foe.elite.over[0]!, CFG.foe.elite.over[1]!) } : {}), ...(role ? { role } : {}) }); Object.assign(k.brain, { fort: n, tag: 'fort', post: id, provoked: true, camp: b, beat: id === 'boss' || id === 'guard2' || (plan && id !== 'guard0') ? 'yard' : 'lane', laneDir: i % 2 ? -1 : 1 }); if (name) { k.brain.name = name; k.brain.decided = true; k.v.spec = { ...k.v.spec, name }; k.v.cover = true; g.addThing({ kind: 'awning', ...p, yaw: b.yaw, r: 0, label: 'Навес' }); }
    };
    post('gate', 'gate', 0, FORT_R, 0, null, (1 + n * 0.2) * R.gate); F.turrets.forEach((t, i) => post(`turret${i}`, 'turret', i ? -11 : 11, FORT_R + 2.6, 0, t as GunId, 1 + n * 0.15));
    if (plan) {
      for (const k of plan.posts) { post(k.id, k.kind, k.at[0], k.at[1], k.turn, null, 1); if (mem.includes(k.id) && k.id === 'tower') this.debris(b); }
      for (let i = 0; i < F.guards; i++) { const [a, f] = plan.cars[`guard${i}`]!; car(`guard${i}`, i, i === 2 ? 'miner' : 'jackal', a, f, g.model(F.guns[i % F.guns.length] as Fam, Math.min(3, n)), i ? 0.8 : 1, undefined, 'flank'); }
      const [a, f] = plan.cars.boss!; car('boss', 1, F.kind as VehicleKind, a, f, g.model(F.bossGun as Fam, 3), F.hp, F.boss, 'dive'); const q = this.at(b, ...plan.store), t: Thing = g.addThing({ kind: 'store', x: q.x, z: q.z, yaw: b.yaw, r: 11, label: `Склад: ${F.name}` }); t.use = () => this.open(n, t);
      const boss = this.crew(n).find((k) => k.brain.post === 'boss'); if (boss) boss.v.power *= R.dive.power; if (mem.includes('power')) this.dark(n); return;
    }
    for (let i = 0; i < F.guards; i++) car(`guard${i}`, i, i === 1 ? 'miner' : 'jackal', i === 2 ? -10 : (i ? 1 : -1) * 3.4, i === 2 ? -8 : FORT_R + 13 + i * 9, g.model(F.guns[i % F.guns.length] as Fam, Math.min(3, n)), 1);
    car('boss', 1, F.kind as VehicleKind, 12, 3, g.model(F.bossGun as Fam, 3), F.hp, F.boss);
    const q = this.at(b, 0, -20), t: Thing = g.addThing({ kind: 'store', x: q.x, z: q.z, yaw: b.yaw + 0.3, r: 12, label: `Склад: ${F.name}` }); t.use = () => this.open(n, t);
  }
  step() {
    const g = this.g, p = g.player.pos; if (g.tick % 20) return; for (const k of g.npcs) if (k.brain.stung && !this.beyond(k)) k.brain.stung = undefined;
    for (const b of this.list()) {
      const n = b.fort!, d = dist2(b, p), plan = planOf(b); if (plan) this.spy(b); if (this.taken(n)) { if (d > CFG.far) for (const t of g.things.filter((t) => t.kind === 'awning' && dist2(t, b) < FORT_R)) g.removeThing(t); if (plan) this.settled(b, d); continue; } const here = g.things.some((t) => t.kind === 'store' && dist2(t, b) < FORT_R);
      if (!here) { if (d < CFG.far) this.build(b); continue; }
      if (d > CFG.far + 160) { for (const k of this.crew(n)) g.drop(k); for (const t of g.things.filter((t) => t.kind === 'store' && dist2(t, b) < FORT_R)) g.removeThing(t); if (this.alarm === n) this.alarm = null; for (const t of g.things.filter((t) => (t.kind === 'debris' || t.kind === 'awning') && dist2(t, b) < FORT_R)) g.removeThing(t); continue; }
      const gate = this.at(b, 0, FORT_R); if (this.alarm !== n && plan ? this.noticed(b) : this.alarm !== n && (d < FORT_R || dist2(gate, p) < Math.min(CFG.camp.fort, g.weather.reach * 0.6) || this.crew(n).some((k) => k.brain.mood === 'parked' && !k.v.rail && k.brain.beat === 'lane' && dist2(k.v.pos, p) < CFG.camp.spot))) this.raise(n); if (plan && this.alarm === n) this.howl(b);
      if (this.alarm === n) { const inner = this.crew(n).filter((k) => k.brain.mood === 'parked' && !k.v.rail); if (inner.length && (plan ? this.breached(b) : d < FORT_R - 3 || !this.crew(n).some((k) => k.brain.post === 'gate'))) { for (const k of inner) if (!k.v.cover) k.brain.mood = 'fight'; else if (this.entered(b)) { k.v.cover = false; k.brain.mood = 'fight'; } } if (d > 330) this.alarm = null; }
    }
  }
  /** Тревога: стреляют турели и наружная охрана. Вожак ждёт за воротами, пока их не сломают или пока игрок не окажется во дворе. */
  raise(n: number) {
    if (this.alarm === n) return; const g = this.g, all = this.crew(n); if (!all.length) return; this.alarm = n; const gate = all.some((k) => k.brain.post === 'gate');
    const plan = !!FORTS[n]!.plan, off = plan && this.broken(n, 'power');
    for (const k of all) if ((k.v.rail ? k.v.state.guns[0] && !off : plan ? k.brain.beat !== 'yard' : k.brain.post !== 'gate' && (!gate || !['boss', 'guard2'].includes(k.brain.post!))) && k.brain.mood === 'parked') { k.brain.mood = 'fight'; k.brain.age = 0; }
    g.emit({ type: 'sound', name: 'alarm' });
  }
  /** Въехал ли игрок во двор. До этого вожак сидит под навесом, и достать его нельзя, решение по отзыву: иначе базу расстреливали с горы. */
  private entered(b: Base) { const p = this.g.player.pos; return planOf(b) ? zoneOf(this.local(b, p)) !== 'out' : dist2(b, p) < FORT_R - 3; }
  /** По базе стреляют: тревога. Охрана, в которую попали, идёт в бой, решение по отзыву.
   *  Огневая точка отвечает дальше обычного, только если игрок сам обстреливает её издали: пять попаданий подряд, ни разу не заехав в её обычную дальность. Остальные точки базы при этом молчат. */
  struck(k: Npc, by: Vehicle | null) {
    const n = k.brain.fort!, g = this.g, F = CFG.raid.far; this.raise(n);
    if (k.v.rail && k.v.state.guns[0] && by === g.player && this.beyond(k)) { const [hits, at] = k.brain.stung ?? [0, -99], now = g.tick - at > 3 ? hits + 1 : hits; /* Картечь одного залпа это одно попадание. */ k.brain.stung = [now, g.tick]; if (now >= F.hits) k.brain.far = g.tick + F.sec * 60; }
    if (k.v.cover) { if (g.tick > this.told) { this.told = g.tick + 900; g.note('Вожак под железным навесом, снаружи его не достать. Он выедет, когда вы ворвётесь во двор', 'bad'); } }
    else if (!k.v.rail && k.brain.mood === 'parked') { k.brain.mood = 'fight'; k.brain.age = 0; }
  }
  /** Стоит ли игрок дальше обычной дальности огневой точки. */
  private beyond(k: Npc) { const gun = k.v.state.guns[0]; return !!gun && dist2(k.v.pos, this.g.player.pos) > usual(WEAPONS[gun]); }
  private told = 0;
  /** Вычёркивает выбывшего и объявляет победу, когда не осталось никого. */
  gone(n: Npc) {
    const id = n.brain.fort!, g = this.g, post = n.brain.post!; (this.lost[id] ??= { day: g.state.day, who: [] }).who.push(n.brain.post!); n.brain.fort = undefined;
    if (FORTS[id]!.plan && this.fell(n, id, post)) return;
    if (!this.rest(id)) g.note(`${FORTS[id]!.name} молчит. Склад ваш`, 'good');
  }
  private rest(n: number) { return this.crew(n).filter((k) => (k.v.rail ? !!k.v.state.guns[0] && !k.brain.off : !k.brain.post!.startsWith('help')) && (k.brain.mood === 'fight' || k.brain.mood === 'parked')).length; }
  private open(n: number, t: Thing) {
    const g = this.g, F = FORTS[n]!, rest = this.rest(n); if (rest) return g.note(`Сначала разберитесь с хозяевами: осталось ${rest}`, 'bad');
    if (!this.taken(n)) {
      const s = g.state, ids: (ItemId | { id: ItemId; trim?: Trim })[] = [...g.spoils(`fort:${n}`), g.prize(n === FORTS.length - 1 ? g.best(g.rng.pick(['cannon', 'rocket', 'hmg'] as const)) : g.model(g.rng.pick(F.guns.concat(F.bossGun)) as Fam, 3)), 'part', 'part']; if (n > 1) ids.push(g.odd('gizmo'), 'part'); for (let i = 0; i < 1 + n; i++) ids.push(g.swag());
      t.items = g.bundle(ids); s.marks.push(`fort:${n}`); if (this.lost[n]?.who.includes('tower')) s.marks.push(`fall:${n}`); s.money += F.money; s.stats.earned += F.money; for (const k of this.crew(n)) if (k.v.rail) g.drop(k); this.alarm = this.call = null;
      g.note(`${F.name} взята. Касса: ${F.money} $. Дороги рядом станут спокойнее`, 'good'); g.gainXp(F.xp); g.deed('forts'); g.emit({ type: 'sound', name: 'quest' });
    }
    g.openLoot(t, `Склад: ${F.name}`, F.about);
  }
  clear() { this.alarm = this.call = null; }

  // ---------- база со своим планом ----------
  /** Вошли ли на базу: сломан вход или игрок уже за забором. */
  private breached(b: Base) { return this.broken(b.fort!, 'gate') || this.broken(b.fort!, 'weak') || zoneOf(this.local(b, this.g.player.pos)) !== 'out'; }
  /** Заметили ли игрока. Ночью без фар видят вдвое ближе, дым закрывает совсем, а сзади базы смотреть некому. */
  private noticed(b: Base): boolean {
    const g = this.g, p = g.player.pos, R = CFG.raid, see = g.weather.reach, gate = this.at(b, 0, FORT_R), hid = (q: { x: number; z: number }) => g.field.smoked(q, p);
    if (this.local(b, p).f > FORT_R * 0.5 && dist2(gate, p) < Math.min(R.reach, see * 0.25) && !hid(gate)) return true;
    return this.crew(b.fort!).some((k) => {
      if (k.v.rail || k.brain.mood !== 'parked') return false; const d = dist2(k.v.pos, p); if (d > (k.brain.beat === 'lane' ? Math.min(CFG.camp.spot, see * 0.14) : Math.min(R.see, see * 0.09)) || hid(k.v.pos)) return false;
      return g.obstacle(k.v, Math.atan2(p.x - k.v.pos.x, p.z - k.v.pos.z), d) > 0.9;
    });
  }
  /** Сирену крутят несколько секунд, потом по просёлку выезжает подмога. Сломали сирену раньше, никто не приедет. Из-за того, кто просто ехал мимо, подмогу не зовут. */
  private howl(b: Base) {
    const g = this.g, n = b.fort!, R = CFG.raid; if (this.broken(n, 'called') || (this.broken(n, 'siren') && !this.call?.done)) { this.call = null; return; }
    if (this.call?.n !== n) this.call = { n, at: g.tick, done: false }; const c = this.call!; if (dist2(b, g.player.pos) > R.siege) { c.at += 20; return; } const t = (g.tick - c.at) / 60;
    if (!c.done) { if (g.tick % 120 < 20) g.emit({ type: 'sound', name: 'siren' }); if (t > R.wind) c.done = true; return; }
    if (t < R.help) return; const l = b.lane!.pts, i = [l.length - 4, l.length - 1].find((k) => !g.sees(l[k]!)); if (i === undefined && t < R.help + 20) return;
    const at = i ?? l.length - 1; this.lost[n]!.who.push('called'); this.call = null;
    for (let k = 0; k < R.crew; k++) {
      const p = l[Math.max(1, at - k * 3)]!, q = l[Math.max(0, at - k * 3 - 1)]!, F = FORTS[n]!, m = g.spawnNpc('jackal', 'bandits', p.x, p.z, Math.atan2(q.x - p.x, q.z - p.z), 'travel', k ? -1 : 1, { gun: g.model(F.guns[0] as Fam, 0), tough: 0.9, tier: Math.min(3, n) });
      Object.assign(m.brain, { fort: n, tag: 'fort', post: `help${k}`, provoked: true, camp: b, beat: 'lane', road: b.lane, roadI: Math.max(0, at - k * 3 - 2), roadDir: -1, cruise: 13 });
    }
  }
  /** Подмога доехала: дальше она дерётся как все. */
  private arrive(b: Base) { const p = this.g.player.pos; for (const k of this.crew(b.fort!)) if (k.brain.post!.startsWith('help') && k.brain.mood === 'travel' && (dist2(k.v.pos, b) < 75 || dist2(k.v.pos, p) < 90 || k.v.state.hp < k.v.spec.hp)) { k.brain.mood = 'fight'; k.brain.age = 0; } }
  /** Генератор встал: огневые точки молчат и победе не мешают. */
  private dark(n: number) { for (const k of this.crew(n)) if (k.v.rail && k.v.state.guns[0]) { k.brain.mood = 'parked'; k.brain.off = true; } }
  /** Сломана постройка. true: это не человек, победу считать не нужно. */
  private fell(k: Npc, n: number, id: string): boolean {
    const g = this.g, b = this.list().find((q) => q.fort === n)!, R = CFG.raid, y = g.terrain.height(k.v.pos.x, k.v.pos.z);
    if (id === 'siren') { g.note(this.call?.done || this.broken(n, 'called') ? 'Сирена сломана, но подмогу уже позвали' : 'Сирена сломана: подмогу не позовут', this.call?.done ? 'plain' : 'good'); return true; }
    if (id === 'power') { this.dark(n); g.note('Генератор сломан: огневые точки молчат', 'good'); if (!this.rest(n)) g.note(`${FORTS[n]!.name} молчит. Склад ваш`, 'good'); return true; }
    if (id === 'fuel') {
      for (let i = 0; i < 5; i++) { const a = i * 1.257, r = i ? 4.5 : 0, x = k.v.pos.x + Math.cos(a) * r, z = k.v.pos.z + Math.sin(a) * r; g.field.spill('fire', { x, y, z }, 3.6, 12); }
      g.blast({ x: k.v.pos.x, y: y + 1, z: k.v.pos.z }, R.blast[0]!, R.blast[1]!, g.player, 1, 'mine', k.v); return true;
    }
    if (id === 'tower') {
      const { at, half } = planOf(b)!.fall; this.debris(b); g.emit({ type: 'boom', pos: { ...this.at(b, at[0], at[1]), y: y + 1 }, size: 2.2 }); g.note('Башня рухнула и завалила правый проход', 'good');
      for (const v of g.vehicles()) { if (v.dead || v.rail) continue; const q = this.local(b, v.pos); if (Math.abs(q.a - at[0]) < half[0] + 1 && Math.abs(q.f - at[1]) < half[1] + 1) { g.wound(v, R.fall, 'side', { x: 0, y: 1, z: 0 }, 0.6, g.player, v.pos, 'mine'); if (!v.dead) { const out = this.at(b, at[0], (q.f < 0 ? -1 : 1) * (half[1] + 4.5)); v.place(out.x, out.z, v.yaw, g.terrain); } } }
      return true;
    }
    return id === 'weak' || id === 'gate';
  }
  /** Завал в проходе. */
  private debris(b: Base) { const { at } = planOf(b)!.fall, p = this.at(b, ...at); if (!this.g.things.some((t) => t.kind === 'debris' && dist2(t, p) < 3)) this.g.addThing({ kind: 'debris', ...p, yaw: b.yaw, r: 0, label: 'Завал' }); }
  /** Точка обзора: остановились наверху, и двор виден на карте. */
  private spy(b: Base) {
    const g = this.g, n = b.fort!; this.arrive(b); if (!b.watch || this.spied(n) || this.taken(n) || dist2(b.watch, g.player.pos) > 11) return;
    g.state.marks.push(`spy:${n}`); g.fog.look(b, 120); g.note(`${FORTS[n]!.name} как на ладони. Входы и постройки отмечены на карте`, 'good'); g.gainXp(25); g.emit({ type: 'sound', name: 'quest' }); g.emit({ type: 'save' });
  }

  // ---------- взятая база ----------
  /** Ставит на взятой базе то, что там должно стоять: разговор о хозяине или его посёлок. */
  private settled(b: Base, d: number) {
    const g = this.g, n = b.fort!, who = this.holder(n), p = this.at(b, ...planOf(b)!.home), old = g.things.find((t) => (t.kind === 'claim' || t.kind === 'outpost') && dist2(t, p) < 3), want = who ? 'outpost' : 'claim'; if (d > CFG.far) { if (old) g.removeThing(old); return; }
    if (this.crew(n).some((k) => k.brain.mood === 'travel' && k.brain.post!.startsWith('help'))) this.arrive(b); if (old?.kind === want) return; if (old) g.removeThing(old);
    if (this.broken(n, 'tower') || g.state.marks.includes(`fall:${n}`)) this.debris(b);
    if (who) { g.brittle.clear(b, FORT_R + 14, ['flag', 'bones', 'tent', 'sandbags', 'laundry', 'sign']); g.addThing({ kind: 'outpost', ...p, yaw: b.yaw, r: CFG.hold.near, look: who, label: `${FORTS[n]!.name}, ${FACTIONS[who].short}`, use: () => g.enterPost(n) }); }
    else g.addThing({ kind: 'claim', ...p, yaw: b.yaw, r: 11, label: `Решить, кому отдать ${FORTS[n]!.name}`, use: () => this.claim(n) });
  }
  /** Выбор хозяина: у каждого своя польза и своя цена. */
  claim(n: number) {
    const g = this.g, H = CFG.hold; if (g.hostiles().length) return g.note('Сначала закончите бой', 'bad');
    g.ask({ title: FORTS[n]!.name, speaker: 'База свободна', face: 'none', text: 'Бандитов здесь больше нет. Вы можете отдать базу одной из фракций. Она поставит здесь своих людей, откроет лавку и мастерскую. Изменить решение потом нельзя.', options: [
      ...keys(POSTS).map((f) => ({ label: `Отдать: ${FACTIONS[f].short}`, hint: `Репутация +${H.rep}. ${FACTIONS[f].foes.map((x) => `${FACTIONS[x].short} −${Math.round(H.rep * H.foes)}`).join(', ')}. ${POSTS[f].gain}`, run: () => this.give(n, f) })),
      { label: 'Решу позже', hint: 'База подождёт', run: () => {} },
    ] });
  }
  give(n: number, f: FactionId) {
    const g = this.g, s = g.state, F = FACTIONS[f]; if (!this.taken(n) || s.holds[n]) return; s.holds[n] = f; favor(s, f, CFG.hold.rep, [], CFG.hold.foes);
    g.note(`${FORTS[n]!.name} передана. ${F.short}: репутация +${CFG.hold.rep}`, 'good'); g.emit({ type: 'sound', name: 'quest' }); g.emit({ type: 'model' }); g.emit({ type: 'save' });
    const b = this.list().find((k) => k.fort === n); if (b) this.settled(b, dist2(b, g.player.pos));
  }
}
