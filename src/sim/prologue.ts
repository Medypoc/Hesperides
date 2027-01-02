/** Пролог: первый рейс с попутчиком, который показывает всё, что нужно в дороге. Слова лежат в src/data/prologue.json. */
import type { Game } from './game';
import type { Road } from './terrain';
import { CFG, POIS, PROLOGUE, TOWNS } from './data';
import type { Controls } from './vehicle';
import { active, count, give } from './state';
import { dist2, wrap } from './math';
import { mountItem, unmount } from './economy';
import { ITEMS } from './trunk';

export class Prologue {
  private sum = 0; private yaw: number | null = null; private from = { x: 0, z: 0 }; private hush = 0; private told = -1; private lone = 0; private chatter = 0; private done = new Set<string>();
  constructor(private g: Game) {}
  /** Идёт ли обучение. Пока оно идёт, случайных встреч нет. */
  get on() { return this.g.state.intro >= 0; }
  /** На новой карте порядок другой: пулемёт лежит в багажнике, и сначала его ставят на машину. */
  get steps() { return this.g.state.coast === 'new' ? PROLOGUE.fresh : PROLOGUE.steps; }
  get step_() { return this.on ? this.steps[this.g.state.intro] ?? null : null; }
  private get fresh() { return this.g.state.coast === 'new'; }
  /** Дорога, по которой едут в порт: в новой игре это спуск с кладбища. */
  private way_(): { road: Road; far: number } { const g = this.g; if (!this.fresh) { const road = g.gateRoad('port'); return { road, far: PROLOGUE.start }; } const r = g.terrain.nearestRoad(POIS.cemetery.x, POIS.cemetery.z, true)!; return { road: r.road, far: Math.abs(r.i - g.gate('port', r.road)) * r.road.step }; }
  /** Закончить уроки раньше: игрок уже доехал до места. Без орудия на машине дальше нельзя. */
  close(): boolean {
    if (!this.on) return true; const g = this.g; if (!this.armed() || this.steps.findIndex((k) => k.id === 'arm') >= g.state.intro) { if (!this.warned) g.note('Сначала остановитесь и поставьте пулемёт на машину', 'bad'); this.warned = true; if (this.steps.findIndex((k) => k.id === 'arm') > g.state.intro) { g.state.intro = this.steps.findIndex((k) => k.id === 'arm'); this.hush = 0; } return false; }
    this.end(); return true;
  }
  private warned = false;
  private end() { const g = this.g; g.state.intro = -1; this.arm(); this.open(); for (const n of g.npcs.filter((k) => k.brain.tag === 'lesson')) if (!g.sees(n.v.pos)) g.drop(n); else n.brain.tag = undefined; const v = active(g.state); v.fuel = Math.max(v.fuel, g.player.spec.tank * 0.5); g.emit({ type: 'save' }); }
  /** Ставит машину на большую дорогу к порту и сажает попутчика. */
  begin() {
    const g = this.g, { road, far } = this.way_(), at = g.gate('port', road), d = at < road.pts.length / 2 ? 1 : -1, i = at + d * Math.round(far / road.step), a = road.pts[i]!, b = road.pts[i - d]!;
    g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), g.terrain); g.state.pos = { x: a.x, z: a.z, yaw: g.player.yaw }; this.from = { x: a.x, z: a.z }; g.fog.hide(); this.fence(); if (g.state.coast === 'new') { active(g.state).guns.forEach((k, i) => { if (k) unmount(g.state, i, 'trunk'); }); g.refit(); }
    if (this.fresh) { const H = g.state.quests.hopes; if (H && !H.stage) g.quests.open_('hopes'); else this.offer(); return; }
    const [learn, skip] = [PROLOGUE.learn, PROLOGUE.skip]; g.ask({ title: 'Попутчик', speaker: PROLOGUE.name, face: 'none', look: PROLOGUE.look, who: 'amos', text: PROLOGUE.hello, options: [{ label: learn[0]!, hint: learn[1]!, run: () => {} }, { label: skip[0]!, hint: skip[1]!, run: () => this.skip() }] });
  }
  /** Сцена на кладбище закончилась: учиться ездить или ехать сразу. */
  offer() { const g = this.g, O = PROLOGUE.ride; g.ask({ title: O.title, speaker: PROLOGUE.name, face: 'none', look: PROLOGUE.look, who: 'amos', text: O.text, options: [{ label: O.learn[0]!, hint: O.learn[1]!, run: () => {} }, { label: O.skip[0]!, hint: O.skip[1]!, run: () => this.skip() }] }); }
  /** Заборы по сторонам дороги, пока идёт обучение: новичок не уедет в поле и не заблудится. Дорога в порт остаётся открытой, а сзади проезд закрыт. */
  fence() {
    const g = this.g, { road, far: start } = this.way_(), at = g.gate('port', road), P = road.pts, d = at < P.length / 2 ? 1 : -1, far = at + d * Math.round((start + 45) / road.step), near = at + d * Math.round(70 / road.step), T = g.terrain, W = 24, n = Math.max(1, Math.round(9 / road.step)), rails: number[][] = [];
    const edge = (i: number, s: number) => { const p = P[i]!, q = P[Math.min(P.length - 1, i + 1)]!, r = P[Math.max(0, i - 1)]!, l = Math.hypot(q.x - r.x, q.z - r.z) || 1; return [p.x + ((q.z - r.z) / l) * W * s, p.z - ((q.x - r.x) / l) * W * s] as [number, number]; };
    const lay = (a: [number, number], b: [number, number]) => { const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 0.5 && T.height(x, z) > 0.2 && !P.some((p, i) => i % 2 === 0 && dist2(p, { x, z }) < W - 5)) rails.push([...a, ...b]); };
    for (const s of [-1, 1]) for (let i = near; d > 0 ? i + n <= far : i - n >= far; i += d * n) if (P[i] && P[i + d * n]) lay(edge(i, s), edge(i + d * n, s));
    const a = edge(Math.min(P.length - 1, Math.max(0, far)), -1), b = edge(Math.min(P.length - 1, Math.max(0, far)), 1); for (let k = 0; k < 6; k++) rails.push([a[0] + ((b[0] - a[0]) * k) / 6, a[1] + ((b[1] - a[1]) * k) / 6, a[0] + ((b[0] - a[0]) * (k + 1)) / 6, a[1] + ((b[1] - a[1]) * (k + 1)) / 6]);
    if (rails.length) g.fence(rails);
  }
  private open() { const g = this.g; this.unpump(); const t = g.things.find((k) => k.kind === 'fence'); if (t) g.removeThing(t); }
  skip() { const g = this.g; if (!this.on) return; if (this.fresh) { this.end(); return; } g.state.intro = -1; this.arm(); this.open(); for (const n of g.npcs.filter((k) => k.brain.tag === 'lesson')) g.drop(n); g.atGate('port'); g.note('Порт-Мёрси рядом. Кладбище сразу над ним: там ждёт мистер Пайк'); g.emit({ type: 'save' }); }
  private armed() { return active(this.g.state).guns.some((k) => k); }
  /** Ставит пулемёт из багажника на машину, если игрок пропустил урок. */
  private arm() { const s = this.g.state, it = s.trunk.find((k) => ITEMS[k.id].kind === 'gun'); if (!this.armed() && it && mountItem(s, 0, it.uid, [s.trunk], 'trunk')) this.g.refit(); }
  /** Заправка для урока: стоит у дороги, пока идёт обучение. Первый бак оплачивает Амос. */
  private station() {
    const g = this.g, v = active(g.state), { road } = this.way_(), P = road.pts, end = g.gate('port', road), p = g.player.pos, T = g.terrain; this.unpump(); v.fuel = Math.min(v.fuel, g.player.spec.tank * 0.2);
    // Впереди, ближе к порту: сначала место за сто с лишним метров, а у самых ворот ближе.
    let me = 0; P.forEach((q, i) => { if (dist2(q, p) < dist2(P[me]!, p)) me = i; }); const d = end < me ? -1 : 1, i = me + d * Math.max(2, Math.min(Math.round((this.fresh ? 85 : 120) / road.step), Math.abs(end - me) - Math.round(90 / road.step))), at = P[i]!, to = P[i + d] ?? at, l = dist2(at, to) || 1, ux = (to.x - at.x) / l, uz = (to.z - at.z) / l, w = road.width / 2 + 4.2;
    const drop = (q: { x: number; z: number }) => Math.abs(T.height(q.x, q.z) - T.height(at.x, at.z)) + T.props.filter((k) => dist2(k, q) < k.r + 3).length * 3, side = [1, -1].map((s) => ({ x: at.x + uz * w * s, z: at.z - ux * w * s, yaw: Math.atan2(-uz * s, ux * s) })).sort((a, b) => drop(a) - drop(b))[0]!;
    const t = g.addThing({ kind: 'pump', look: 'lesson', x: side.x, z: side.z, yaw: side.yaw, r: CFG.fuel.reach, label: 'Заправка: полный бак, платит Амос' });
    t.use = () => { if (Math.abs(g.player.speed) > 9) return g.note('Сначала остановитесь'); v.fuel = g.player.spec.tank; t.label = 'Заправка: бак полный'; this.seen('fuel'); g.note('Бак полный. За топливо заплатил Амос', 'good'); g.emit({ type: 'sound', name: 'coin' }); };
  }
  private unpump() { const g = this.g; for (const t of g.things.filter((k) => k.kind === 'pump' && k.look === 'lesson')) g.removeThing(t); }
  /** Экран или действие, которое ждал урок. */
  seen(what: string) { if (this.on) this.done.add(what); }
  private say(text: string) { this.hush = (this.fresh ? 3 : 5) + text.length * (this.fresh ? 0.03 : 0.04); this.g.emit({ type: 'say', id: this.g.player.id, name: PROLOGUE.name, faction: 'player', text }); }
  private next() { const g = this.g; g.state.intro++; this.sum = 0; this.yaw = null; this.lone = 0; g.emit({ type: 'sound', name: 'loot' }); g.emit({ type: 'save' }); }
  step(c: Controls, dt: number) {
    if (!this.on) return; const g = this.g, s = g.state, S = this.step_; if (!S) { if (this.fresh) this.end(); else s.intro = -1; return; } this.hush -= dt; this.lone += dt;
    if (this.told !== s.intro) { if (this.hush > 0) return; this.told = s.intro; this.say(S.say); this.enter(S.id); return; }
    if (this.hush < -16 && S.id !== 'fight' && !this.fresh && this.chatter < PROLOGUE.chat.length) this.say(PROLOGUE.chat[this.chatter++]!);
    if (this.check(S.id, c, dt)) this.next();
  }
  private enter(id: string) { const g = this.g; if (id === 'shoot') this.target(); if (id === 'fuel') { this.done.delete(id); this.station(); } if (id === 'repair') { if (!count(g.state, 'tools')) give(g.state, 'tools'); g.player.state.hp = Math.min(g.player.state.hp, g.player.spec.hp - 20); } if (id === 'repair' || id === 'trunk' || id === 'loot') this.done.delete(id); }
  private check(id: string, c: Controls, dt: number): boolean {
    const g = this.g, p = g.player, fast = Math.abs(p.speed) > 5;
    switch (id) {
      case 'go': return dist2(this.from, p.pos) > 25;
      case 'look': { if (this.lone > 20) return true; const y = Math.atan2(c.aim.x - p.pos.x, c.aim.z - p.pos.z); if (this.yaw !== null) this.sum += Math.abs(wrap(y - this.yaw)); this.yaw = y; return this.sum > 1.2; }
      case 'steer': return (this.sum += fast ? Math.abs(c.steer) * dt : 0) > 1.1 || this.lone > 22;
      case 'brake': return (this.sum += c.handbrake && Math.abs(p.speed) > 4 ? dt : 0) > 0.35 || this.lone > 40;
      case 'arm': return this.armed();
      case 'shoot': { const t = g.npcs.find((n) => n.brain.tag === 'lesson'); if (t && dist2(t.v.pos, p.pos) < 400) return false; if (g.things.some((q) => q.kind === 'wreck')) return true; this.target(); return false; }
      case 'loot': return this.done.has('loot') || !g.things.some((t) => t.kind === 'wreck' && dist2(t, p.pos) < 400);
      case 'repair': return this.done.has('repair') || !count(g.state, 'tools') || p.state.hp >= p.spec.hp;
      case 'trunk': return this.done.has('trunk') || this.lone > 40;
      // Проехал мимо: заправка встаёт впереди ещё раз.
      case 'fuel': { const t = g.things.find((k) => k.kind === 'pump' && k.look === 'lesson'); if (!this.done.has('fuel') && (!t || dist2(t, p.pos) > 260)) this.station(); return this.done.has('fuel'); }
      case 'fight': if (g.npcs.some((n) => n.brain.tag === 'lesson')) return this.lone > 150; if (this.sum) return true; if (this.lone > 1) this.sum = this.foe() ? 1 : 0; return this.lone > 30 && !this.sum;
      default: return false;
    }
  }
  /** Пустая машина у обочины: в ней никого нет, и она не отвечает. */
  private target() {
    const g = this.g, s = g.spotAhead(this.fresh ? 95 : 130, 7), n = g.spawnNpc('jackal', 'bandits', s.x, s.z, s.yaw + 1.3, 'parked', 1, { gun: 'lewis', tier: 0, tough: 0.45 }); Object.assign(n.brain, { tag: 'lesson', provoked: true, decided: true, name: 'Брошенный «Джекал»' }); n.v.spec = { ...n.v.spec, name: 'Брошенный «Джекал»' };
  }
  private foe(): boolean {
    const g = this.g, at = g.roadAhead(80, 240) ?? this.behind(); if (!at) return false;
    const n = g.spawnNpc('jackal', 'bandits', at.x, at.z, at.yaw, 'fight', 1, { gun: 'lewis', tier: 0, tough: 0.7 }); n.brain.tag = 'lesson'; n.v.power = 0.55; g.note('Бандит!', 'bad'); g.emit({ type: 'sound', name: 'alarm' }); return true;
  }
  /** Точка дороги за спиной: по сторонам стоят заборы, и чужая машина появляется только на дороге. */
  private behind() { const g = this.g, p = g.player, r = g.terrain.nearestRoad(p.pos.x, p.pos.z, true); if (!r) return null; for (let k = 60; k < 170; k += 10) for (const s of [-1, 1]) { const q = r.road.pts[r.i + s * Math.round(k / r.road.step)]; if (q && !g.sees(q) && !g.things.some((t) => t.kind === 'fence' && t.rails!.slice(-6).some(([x, z]) => dist2({ x: x!, z: z! }, q) < 40))) return { x: q.x, z: q.z, yaw: Math.atan2(p.pos.x - q.x, p.pos.z - q.z) }; } return null; }
  /** Приехали: последний урок сдают Амосу в баре, он платит и рассказывает, что делать дальше. */
  arrive() { const s = this.g.state; if (!this.on) return; if (this.fresh) { this.end(); return; } s.intro = -1; this.arm(); this.open(); s.quests.lesson = { stage: 0, n: 0 }; s.track = 'q:lesson'; }
  get way() { const p = this.g.player.pos; return this.on ? dist2(p, TOWNS.port) : 0; }
}
