/** Сюжет, ветви героев, дела мест и поручения. Содержание лежит в src/data/quests.json и src/data/pois.json. */
import type { Effect, Game, Npc, Option } from './game';
import { CFG, CHARS, FACTIONS, POIS, QUESTS, SKILLS, TOWNS, WEAPONS, isPlace, keys, type CharId, type Choice, type FactionId, type ItemId, type PoiId, type QuestId, type Reward, type Stage, type Told, type TownId, type Who } from './data';
import { hearNews } from './ledger';
import { arenaOf } from './arenas';
import { itemName } from './gear';
import { active, count, give, has, holds, keep, mark as remember, room, skilled, stock, store, take, tied, within, type Contract, type QuestState } from './state';
import { favor } from './echo';
import { credit, feud, jobHint, jobSlots, makePeace, openOffers, peacePrice, questFee, ready, refuse, settle, takeContract, takeJob, type Settled } from './economy';
import type { Vehicle } from './vehicle';
import { dist2 } from './math';
import type { Prop, Road } from './terrain';
import { MOST } from './talk';
import { Route, length } from './route';

export interface Target { id: QuestId; x: number; z: number; label: string; story: boolean; /** Которая из точек, если их несколько. */ spot?: number; /** Цель видно и без столба света: машину, за которой гонятся или которую провожают, врагов, что уже дерутся. */ rides?: boolean }
/** Герои, у которых есть своя ветвь. */
/** Начало или конец дороги. */
const pts0 = (r: Road, end: 0 | 1) => r.pts[end ? r.pts.length - 1 : 0]!;
export const HEROES: CharId[] = ['doe', 'marta', 'osip', 'ruth'];

/** Тип задания: так его подписывают в разговоре и в журнале. */
export const KIND = { lesson: 'Обучение', story: 'Основной сюжет', branch: 'Доп. задание', place: 'Доп. задание', side: 'Доп. задание' } as const;
/** Строка разговора: тип, название и что сейчас произойдёт. */
const title = (kind: string, name: string, act: string) => `${kind}: ${name} — ${act}`;

/** Что выбор даст и чего будет стоить, без платы вперёд: её видно и так. Только значок и слова, чисел нет, решение по отзыву. */
export function effects(c: Choice): Effect[] {
  const out: Effect[] = [], put = (icon: Effect['icon'], text: string, good = true, faction?: FactionId) => out.push({ icon, text, good, faction });
  if ((c.money ?? 0) > 0) put('coin', 'Деньги');
  for (const f of keys(c.rep ?? {})) { const n = c.rep![f]!; if (n) put('flag', `${FACTIONS[f].short}: отношения ${n > 0 ? 'лучше' : 'хуже'}`, n > 0, f); }
  if (c.parts) put('gear', 'Запчасти'); if (c.engine) put('gear', 'Двигатель мощнее'); if (c.gun) put('gun', WEAPONS[c.gun].name); if (c.odd) put('star', itemName({ id: c.odd })); if ((c.apples ?? 0) > 0) put('star', 'Яблоко');
  if (c.ambush) put('skull', 'Засада', false); if (c.hurt) put('skull', 'Повреждения', false); return out;
}
/** Подсказка без чисел: сколько именно, игрок узнаёт только после выбора. */
export function bare(hint: string): string {
  const l = hint.split(/(?<=\.)\s+/).map((t) => t.replace(/\.$/, '').split(/, /).filter((k) => !/\d/.test(k)).join(', ')).filter(Boolean).map((t) => t[0]!.toUpperCase() + t.slice(1)); return l.join('. ');
}
/** Эти задания связаны с сюжетом и могут пропасть, поэтому их предлагают всегда. */
const URGENT: QuestId[] = ['floor', 'vigil', 'page'];
/** Отметка консоли: видны последствия любого выбора. */
export const SEE = 'see:all';

/** Сколько новых людей можно встретить в баре за раз. */
const CROWD = 3;

/** Первая буква строчная, имена остаются с большой. */
const low = (t: string) => t[0]!.toLowerCase() + t.slice(1);
export class Quests {
  /** Проверкам нужны все задания сразу, а не одно в день. */ every = false;
  constructor(private g: Game) {}
  /** Видит ли игрок последствия выбора: первый навык «Торговли» или команда в консоли. */
  get keen() { return has(this.s, 'haggle') || this.s.marks.includes(SEE); }
  /** Какие новые задания предлагает человек. В городе за день одно на весь бар, чтобы не сыпались все сразу; завтра очередь следующего. */
  offers(c: Who): QuestId[] {
    const s = this.s, open = (w: Who) => keys(QUESTS).filter((id) => this.giver(id) === w && !QUESTS[id].lvl && this.status(id) === 'available'), mine = open(c); if (isPlace(c) || this.every || !mine.length) return mine;
    const t = CHARS[c].town, all = keys(QUESTS).filter((id) => { const w = this.giver(id); return !isPlace(w) && CHARS[w].town === t && !URGENT.includes(id) && !QUESTS[id].lvl && this.status(id) === 'available'; }), one = all[(s.day + keys(TOWNS).indexOf(t)) % Math.max(1, all.length)];
    return mine.filter((id) => URGENT.includes(id) || id === one);
  }
  private get s() { return this.g.state; }
  told(t: Told | undefined): string { return !t ? '' : typeof t === 'string' ? t : t.find((l) => holds(this.s, l.if))?.text ?? ''; }
  name(w: Who) { return isPlace(w) ? POIS[w].who : CHARS[w].name; }
  home(w: Who): { x: number; z: number } { return isPlace(w) ? POIS[w] : TOWNS[CHARS[w].town]; }
  doneCount(kind?: string) { return keys(this.s.quests).filter((k) => this.s.quests[k]!.done && k !== 'lesson' && (!kind || QUESTS[k].kind === kind)).length; }

  status(id: QuestId): 'locked' | 'available' | 'active' | 'done' {
    const q = this.s.quests[id], Q = QUESTS[id], from = this.giver(id);
    if (q) return q.done ? 'done' : 'active';
    if (Q.lvl ? this.s.level < Q.lvl : !within(this.s, this.home(from)) || this.absent(from) || (!isPlace(from) && !this.familiar(from))) return 'locked';
    if ((Q.after && !this.s.quests[Q.after]?.done) || (Q.need && this.doneCount() < Q.need) || (Q.branches && this.doneCount('branch') < Q.branches) || !holds(this.s, Q.if)) return 'locked';
    return 'available';
  }
  /** Кто сейчас даёт задание: если его хозяин ушёл насовсем, то наследник. */
  giver(id: QuestId): Who { const Q = QUESTS[id]; return Q.heir && this.absent(Q.giver) ? Q.heir : Q.giver; }
  /** Ушёл ли человек из города насовсем. */
  private absent(w: Who) { return !isPlace(w) && !!CHARS[w].gone && holds(this.s, CHARS[w].gone); }
  /** Разговор этапа без места: начало игры на кладбище. */
  open_(id: QuestId) { this.converse(id); }
  /** Нужен ли человек прямо сейчас: ждёт разговора по начатому делу или должен заплатить. */
  private awaited(c: CharId, t = CHARS[c].town) { return this.asks().some(([, , st]) => st.who === c && st.type !== 'goto') || this.s.contracts.some((k) => k.giver === c && ready(this.s, t, k)); }
  /** Знаком ли вам этот человек. Трое в каждом городе сидят с начала, остальные приходят с репутацией у их фракции или с уровнем и больше не уходят. */
  familiar(c: CharId): boolean {
    const w = CHARS[c].come, s = this.s; return !w || s.marks.includes(`met:${c}`) || (!!w.if && holds(s, w.if)) || (this.every && this.ripe(c)) || keys(s.quests).some((k) => QUESTS[k].giver === c);
  }
  /** Готов ли человек прийти: хватает репутации у его фракции или уровня. */
  private ripe(c: CharId) { const w = CHARS[c].come; return !!w && !w.if && (this.s.rep[CHARS[c].faction] >= w.rep || this.s.level >= w.level); }
  /** С кем в этом баре ещё не знакомы. Амос не в счёт: с ним герой приехал. */
  strangers(t: TownId): CharId[] { return this.present(t).filter((c) => c !== 'amos' && !CHARS[c].met && !this.s.marks.includes(`hi:${c}`)); }
  /** Карточки знакомства: роль в обществе, характер и особенность, по одному. Без желаний, просьб и сюжета. Не больше трёх за раз, решение по отзыву. */
  introduce(t: TownId): boolean {
    const l = this.strangers(t).slice(0, CROWD), next = (i: number) => { const c = l[i]; if (!c) return; const C = CHARS[c]; remember(this.s, `hi:${c}`); this.g.ask({ title: C.name, speaker: C.role, face: 'none', look: C.look, who: c, text: C.hello, facts: [['Характер', C.temper], ['Особенность', C.quirk]], options: [{ label: i < l.length - 1 ? 'Дальше' : 'Понятно', hint: l.length > 1 ? `Знакомство ${i + 1} из ${l.length}` : '', kind: 'skip', run: () => next(i + 1) }] }); };
    next(0); return l.length > 0;
  }
  /** Кто впервые пришёл в бар с прошлого раза. За один заезд приходит один человек, и незнакомых никогда не больше трёх, решение по отзыву. */
  arrive(t: TownId) {
    let room = Math.min(1, CROWD - this.strangers(t).length);
    for (const c of keys(CHARS)) { const C = CHARS[c]; if (C.town !== t || !C.come || this.s.marks.includes(`met:${c}`) || this.absent(c)) continue; if (!this.familiar(c)) { if (!this.ripe(c) || room < 1) continue; room--; } this.s.marks.push(`met:${c}`); this.g.note(`В баре новый человек: ${C.name}, ${FACTIONS[C.faction].short}`, 'good'); }
  }
  /** Кого в этом городе ещё нет: каждая фракция и репутация, с которой придёт следующий. */
  waiting(t: TownId): { faction: FactionId; rep: number; level: number }[] {
    const out = new Map<FactionId, { faction: FactionId; rep: number; level: number }>(); for (const c of keys(CHARS)) { const C = CHARS[c]; if (C.town !== t || !C.come || C.come.if || this.absent(c) || this.familiar(c) || this.ripe(c) || this.awaited(c)) continue; const o = out.get(C.faction); if (!o || o.rep > C.come.rep) out.set(C.faction, { faction: C.faction, ...C.come }); } return [...out.values()];
  }
  /** Знает ли герой об этом месте. */
  known(id: PoiId) { return holds(this.s, POIS[id].if); }
  /** Следующая глава главной истории, для которой не хватает уровня. */
  coming(): QuestId | null { const id = keys(QUESTS).find((k) => QUESTS[k].lvl && !this.s.quests[k]); return id && (!QUESTS[id].after || this.s.quests[QUESTS[id].after!]?.done) ? id : null; }
  /** Главная история идёт сама: следующая глава начинается, как только закончена прошлая. Дела тех, кто уехал, закрываются. */
  chain() {
    if (this.g.prologue.on || (this.s.quests.lesson && !this.s.quests.lesson.done)) return;
    for (const [id, q, st] of this.active()) { if (!st.who || !this.absent(st.who)) continue; if (QUESTS[id].lvl) { q.stage--; this.next(id); } else { delete this.s.quests[id]; this.s.trunk = this.s.trunk.filter((i) => i.quest !== id); this.g.note(`${QUESTS[id].title}: ${this.name(st.who)} больше здесь не бывает`, 'bad'); } }
    // До 0.20.2 игра не пропускала последний этап, даже если он не для вас: тот же разговор ждал ещё и у второго человека.
    for (const [id, q, st] of this.active()) if (q.stage && st.if && !holds(this.s, st.if)) { if (this.ends(id)) { this.finish(id); return; } this.next(id); }
    for (const [id, q, st] of this.active()) { if (st.people && !this.unmet(id).length) { this.advance(id); return; } if (QUESTS[id].until && !q.done && holds(this.s, QUESTS[id].until)) { delete this.s.quests[id]; if (this.s.track?.startsWith(`q:${id}`)) this.s.track = null; this.g.note(`${QUESTS[id].title}: ${QUESTS[id].over ?? 'уже не успеть'}`); } }
    const id = keys(QUESTS).find((k) => QUESTS[k].lvl && this.status(k) === 'available'); if (!id) return;
    const track = this.s.track; this.accept(id); if (track) this.s.track = track; this.g.reveal(); this.g.note(`Глава: «${QUESTS[id].title}». ${QUESTS[id].stages[0]!.goal}`, 'good'); this.g.emit({ type: 'sound', name: 'quest' }); this.g.emit({ type: 'save' });
  }
  active(): [QuestId, QuestState, Stage][] { return keys(this.s.quests).filter((id) => !this.s.quests[id]!.done).map((id) => { const q = this.s.quests[id]!; return [id, q, QUESTS[id].stages[q.stage]!]; }); }
  /** С кем ещё не поговорили на этапе, где людей расспрашивают в любом порядке. */
  private unmet(id: QuestId) { const q = this.s.quests[id]!; return (QUESTS[id].stages[q.stage]!.people ?? []).filter((p) => !q.met?.includes(p.who) && holds(this.s, p.if)); }
  /** То же, что `active()`, но этап `people` разложен по людям: каждый ждёт своего разговора. */
  private asks(): [QuestId, QuestState, Stage][] { return this.active().flatMap(([id, q, st]): [QuestId, QuestState, Stage][] => (st.people ? this.unmet(id).map((p) => [id, q, p]) : [[id, q, st]])); }
  private have() { return stock(this.s, 'part'); }
  goalText(id: QuestId): string {
    const q = this.s.quests[id]!, st = QUESTS[id].stages[q.stage]!;
    if (q.ask) return `Решить в разговоре: ${this.name(st.who!)}`;
    if (st.type === 'shots') return `${st.goal}: ${q.shot?.length ?? 0} из ${st.spots!.length}. Осталось: ${this.unshot(id).map((k) => st.spots![k]!.name).join(', ')}`;
    if (st.people) { const l = this.unmet(id), n = q.met?.length ?? 0; if (l.length === 1 && !n) return l[0]!.goal; return `${st.goal}: ${n} из ${n + l.length}. Осталось: ${l.map((p) => p.name).join('; ')}`; }
    if (st.near && this.g.brakes.on) return st.near;
    return st.goal + (st.type === 'kill' && st.enemies!.length > 1 ? ` ${q.n}/${st.enemies!.length}` : st.type === 'bring' ? ` ${Math.min(this.have(), st.n!)}/${st.n}` : st.type === 'race' ? ` ${q.n}/${st.points!.length}` : '');
  }
  /** Какие точки ещё не сняты, ближайшая первая. */
  private unshot(id: QuestId): number[] { const q = this.s.quests[id]!, l = QUESTS[id].stages[q.stage]!.spots ?? [], p = this.g.player.pos; return l.map((_, i) => i).filter((i) => !q.shot?.includes(i)).sort((a, b) => dist2(l[a]!, p) - dist2(l[b]!, p)); }
  /** Цель задания. Если точек несколько, ведёт к выбранной, а без выбора к ближайшей. */
  target(id: QuestId, spot?: number): Target | null {
    const q = this.s.quests[id]; if (!q || q.done) return null;
    const st = QUESTS[id].stages[q.stage]!, story = QUESTS[id].kind === 'story', at = (x: number, z: number) => ({ id, x, z, label: this.goalText(id), story });
    if (st.here) return null; if (st.type === 'hold') { const p = this.g.brakes.at(); return { ...at(p.x, p.z), rides: true }; }
    if (st.spots) { const l = this.unshot(id), k = spot !== undefined && l.includes(spot) ? spot : l[0]!, o = st.spots[k]!; return { ...at(o.x, o.z), label: `Снять: ${o.name}`, spot: k }; }
    if (st.people) { const l = this.unmet(id), i = l.findIndex((p) => st.people!.indexOf(p) === spot), p = l[i] ?? [...l].sort((a, b) => dist2(this.home(a.who), this.g.player.pos) - dist2(this.home(b.who), this.g.player.pos))[0]; if (!p) return null; const h = this.home(p.who); return { ...at(h.x, h.z), label: p.goal, spot: st.people.indexOf(p) }; }
    if (st.type === 'race') { const p = st.points![Math.min(q.n, st.points!.length - 1)]!; return at(p[0]!, p[1]!); }
    const n = st.type === 'chase' || st.type === 'escort' ? this.g.npcs.find((k) => k.brain.quest === id && (k.brain.tag === 'chase' || k.brain.tag === 'escort')) : null; if (n) return { ...at(n.v.pos.x, n.v.pos.z), rides: true };
    if (st.who) { const t = this.home(st.who); return at(t.x, t.z); }
    if (st.boss) { const b = this.g.giants.where(st.boss); return { ...at(b.x, b.z), rides: this.g.giants.awake === st.boss }; }
    if (st.type === 'escape' && this.g.guard.on) return at(...st.exit!);
    return { ...at(st.x!, st.z!), rides: st.type === 'kill' && this.g.npcs.some((k) => k.brain.quest === id && k.brain.met) };
  }
  targets(): Target[] { return this.active().flatMap(([id, , st]) => (st.people ? this.unmet(id).map((p) => this.target(id, st.people!.indexOf(p))!) : st.spots ? this.unshot(id).map((k) => this.target(id, k)!) : [this.target(id)!])).filter(Boolean); }
  racing() { return this.active().some(([, q, st]) => (st.type === 'race' && q.n > 0) || ((st.type === 'chase' || st.type === 'escort') && this.g.npcs.some((n) => n.brain.tag === st.type))); }

  accept(id: QuestId): string | null {
    if (this.status(id) !== 'available') return 'Это дело уже закрыто';
    const held = this.s.shelved[id], box = QUESTS[id].stages[held?.stage ?? 0]!.cargo; if (box && !room(this.s, box, true)) return 'Не хватает места в багажнике';
    this.s.quests[id] = { stage: (held?.stage ?? 0) - 1, n: 0 }; this.next(id); if (held) { const q = this.s.quests[id]!; if (held.shot) q.shot = held.shot; if (held.met) q.met = held.met; delete this.s.shelved[id]; } this.s.track = `q:${id}`; this.g.refit();
    return null;
  }
  /** Можно ли бросить задание. Сюжет и обучение не бросают, а если осталось только решить, то решают. */
  canQuit(id: QuestId) { const q = this.s.quests[id]; return !!q && !q.done && !q.ask && QUESTS[id].kind !== 'story' && QUESTS[id].kind !== 'lesson' && !QUESTS[id].lvl; }
  /** Бросает задание. Взять его снова можно у того же человека: уже решённое и отвезённое второй раз не делают. */
  quit(id: QuestId) {
    if (!this.canQuit(id)) return; const g = this.g, s = this.s, q = s.quests[id]!, list = QUESTS[id].stages, now = list[q.stage]!; let from = 0;
    for (let i = 0; i < q.stage; i++) if (list[i]!.choices || list[i]!.people || list[i]!.spots || list[i]!.type === 'bring') from = i + 1; if (now.people || now.spots) from = q.stage;
    if (from) s.shelved[id] = { stage: from, n: 0, ...(from === q.stage && q.shot ? { shot: q.shot } : {}), ...(from === q.stage && q.met ? { met: q.met } : {}) };
    delete s.quests[id]; s.trunk = s.trunk.filter((i) => i.quest !== id); if (s.track?.startsWith(`q:${id}`)) s.track = null; if (now.type === 'escape' && g.guard.on) g.guard.sleep();
    for (const n of g.npcs.filter((k) => k.brain.quest === id)) { if (!g.sees(n.v.pos)) { g.drop(n); continue; } n.brain.quest = undefined; if (n.brain.tag) n.brain.tag = 'traffic'; if (n.brain.mood === 'parked') n.brain.mood = 'travel'; }
    g.refit(); g.reveal(); g.note(`${QUESTS[id].title}: вы отказались от задания. Взять его снова можно у того же человека`); g.emit({ type: 'save' });
  }
  /** Сколько секунд дают на дорогу до точки k: общее время делим по длине пути между точками. */
  private legs = new WeakMap<Stage, number[]>();
  lap(st: Stage, k: number): number {
    let l = this.legs.get(st);
    if (!l) { const R = new Route(), P = st.points!.map(([x, z]) => ({ x: x!, z: z! })), way = P.map((p, i) => (i ? length(R.find(this.g.terrain, P[i - 1]!, p)) : 0)), all = way.reduce((a, b) => a + b, 0) || 1; l = way.map((w) => Math.ceil(Math.max(CFG.race.least, (st.time! * w * CFG.race.ease) / all))); this.legs.set(st, l); }
    return l[k] ?? CFG.race.least;
  }
  /** Секунды до следующей точки, если идёт гонка. */
  get countdown(): number | null { const r = this.active().find(([, q, st]) => st.type === 'race' && q.n > 0); return r ? Math.max(0, r[1].timer ?? 0) : null; }
  /** Знак над человеком или городом: «!» новое дело, «?» вас ждут с результатом. Жёлтый только у основного сюжета. */
  sign(who: Who[]): { text: '!' | '?'; story: boolean } | null {
    let out: { text: '!' | '?'; story: boolean } | null = null;
    for (const w of who) { const m = this.mark(w); if (!m) continue; const story = this.asks().some(([id, , st]) => st.who === w && st.type !== 'goto' && QUESTS[id].kind === 'story'); if (!out || (story && !out.story)) out = { text: m, story }; }
    return out;
  }
  /** Над чем висит знак: над головой ближайшего человека, а если людей нет, то над самым близким предметом. */
  private head(p: { x: number; z: number }): { x: number; z: number; up: number } {
    const T = this.g.terrain, key = `${T.land}:${Math.round(p.x)}:${Math.round(p.z)}`, old = this.heads.get(key); if (old) return old;
    const near = (l: Prop[], r: number) => l.reduce<Prop | null>((a, b) => (dist2(b, p) < Math.min(r, a ? dist2(a, p) : 1e9) ? b : a), null), man = near(T.props.filter((q) => q.kind === 'person'), 32), it = man ?? near(T.props.filter((q) => q.r > 0.6), 26);
    const out = man ? { x: man.x, z: man.z, up: 2.7 * man.s } : it ? { x: it.x, z: it.z, up: Math.min(7, 2.4 + it.r) } : { ...p, up: 2.7 }; this.heads.set(key, out); return out;
  }
  private heads = new Map<string, { x: number; z: number; up: number }>();
  /** Знаки над людьми в глуши, над баром города, где кто-то ждёт, и там, где назначен разговор. Видны только вблизи, решение по отзыву. */
  signs(): { key: string; x: number; z: number; up: number; text: '!' | '?'; story: boolean }[] {
    const g = this.g, p = g.player.pos, out: ReturnType<Quests['signs']> = [], T = g.terrain, reach = CFG.signs;
    for (const id of T.places) if (dist2(POIS[id], p) < reach && this.known(id) && !this.empty(id)) { const s = this.sign([id]); if (s) out.push({ key: id, ...this.head(POIS[id]), ...s }); }
    for (const t of T.towns) if (dist2(TOWNS[t], p) < reach) { const s = this.sign(this.present(t)); if (s) { const bar = T.props.filter((q) => q.kind === 'saloon').sort((a, b) => dist2(a, TOWNS[t]) - dist2(b, TOWNS[t]))[0], at = bar && dist2(bar, TOWNS[t]) < 70 ? bar : TOWNS[t]; out.push({ key: t, x: at.x, z: at.z, up: 9, ...s }); } }
    for (const [id, , st] of this.active()) if (st.type === 'goto' && st.talk && !st.gate && st.x !== undefined && dist2({ x: st.x, z: st.z! }, p) < reach) out.push({ key: `q:${id}`, ...this.head({ x: st.x, z: st.z! }), text: '!', story: QUESTS[id].kind === 'story' });
    return out;
  }
  /** Люди и телега у дороги, пока идёт этап: стоят на обочине, разговор начинается сам. */
  private stands() {
    const g = this.g, st = this.active().map(([, , s]) => s).find((s) => s.stand), old = g.things.filter((t) => t.name?.startsWith('stand:')), key = st && `stand:${st.stand}`; for (const t of old) if (t.name !== key && !g.sees(t)) g.removeThing(t);
    if (!st || old.some((t) => t.name === key) || st.x === undefined) return; const at = st.stand === 'cart' ? { x: -1262, z: 246 } : { x: st.x, z: st.z! }, r = g.terrain.nearestRoad(at.x, at.z, true); if (!r) return;
    const P = r.road.pts, a = P[r.i]!, b = P[Math.min(P.length - 1, r.i + 1)]!, yaw = Math.atan2(b.x - a.x, b.z - a.z), w = st.stand === 'cart' ? 3.4 : r.road.width / 2 + 2.6, side = [1, -1].map((s) => ({ x: a.x + Math.cos(yaw) * w * s, z: a.z - Math.sin(yaw) * w * s })).sort((p, q) => Math.abs(g.terrain.height(p.x, p.z) - a.y) - Math.abs(g.terrain.height(q.x, q.z) - a.y))[0]!;
    g.addThing({ kind: 'tale', look: st.stand === 'cart' ? 'cart' : st.stand === 'guard' ? 'booth' : 'people', name: key, ...side, yaw: st.stand === 'cart' ? yaw + 1.3 : Math.atan2(a.x - side.x, a.z - side.z), r: 0, label: '' });
  }
  /** Про какой разговор уже сказали, что сначала надо закончить бой. */ private wary: QuestId | null = null;
  /** Следующий этап. Этапы с невыполненным условием пропускаются. */
  private next(id: QuestId) {
    const q = this.s.quests[id]!, list = QUESTS[id].stages; this.s.trunk = this.s.trunk.filter((i) => i.quest !== id);
    do q.stage++; while (q.stage < list.length - 1 && !holds(this.s, list[q.stage]!.if));
    q.n = 0; delete q.timer; if (list[q.stage]!.spots) q.shot = []; if (list[q.stage]!.people) q.met = []; const now = list[q.stage]!; if (now.cargo && holds(this.s, now.load)) this.load(id, now.cargo); if (now.wake !== undefined) this.g.until(now.wake);
  }
  /** Груз по сюжету едет обязательно: если тесно, вещи по одной уезжают на склад. Чужой груз не трогаем, а если на складе нет места, едем без ящика: заданию он не мешает. */
  private load(id: QuestId, box: ItemId) {
    const s = this.s; let moved = 0;
    while (!give(s, box, { quest: id })) { const i = s.trunk.findIndex((k) => !tied(k)); if (i < 0 || !store(s, { ...s.trunk[i]! })) break; s.trunk.splice(i, 1); moved++; }
    if (moved) this.g.note(`Багажник был полон. На склад уехало вещей: ${moved}`);
  }
  private advance(id: QuestId) {
    if (this.ends(id)) { this.finish(id); return; }
    this.next(id); this.g.reveal(); this.g.refit();
    this.g.note(`${QUESTS[id].title}: ${low(this.goalText(id))}`, 'good'); this.g.emit({ type: 'sound', name: 'quest' }); this.g.emit({ type: 'save' });
  }

  step(dt: number) {
    const g = this.g, p = g.player; if (g.tick % 60 === 0) this.chain(); if (g.tick % 30 === 0) this.stands();
    for (const [id, q, st] of this.active()) {
      const d = st.x === undefined ? 1e9 : dist2({ x: st.x, z: st.z! }, p.pos), mine = g.npcs.some((n) => n.brain.quest === id);
      if (st.gate) {
        // Кто отъехал далеко от тоннеля (или загрузил такое сохранение), доезжает до него сам.
        if (g.terrain.land !== 'high') { const t = g.terrain.gates.find((k) => k.id === st.gate); if (t && dist2(t, p.pos) < 130) { g.travel(t, st.dark); return; } } else { this.converse(id); return; }
      }
      if (st.here) { if (g.prologue.on && q.stage) continue; if (g.npcs.some((n) => n.v.faction === 'bandits' && !n.v.ally && !n.v.dead && n.brain.mood === 'fight' && dist2(n.v.pos, p.pos) < 90)) continue; if ((q.timer = (q.timer ?? 1.6) - dt) <= 0) { this.converse(id); return; } continue; }
      if (st.type === 'hold') { g.brakes.step(st, dt, () => this.advance(id)); if (g.mode !== 'drive') return; continue; }
      if (st.drill && d < 15 && !g.prologue.close()) continue;
      if (st.type === 'goto' && d < 45 && st.night && !g.isNight()) { if (this.early !== id) { this.early = id; g.note('Днём здесь никого нет. Возвращайтесь, когда стемнеет, или переждите в баре до ночи'); } continue; }
      if (st.type === 'goto' && d > 90 && this.early === id) this.early = null;
      if (st.type === 'goto' && d < 15 && st.clear && g.npcs.some((n) => n.v.faction === 'bandits' && !n.v.ally && !n.v.dead && n.brain.mood === 'fight' && dist2(n.v.pos, p.pos) < 90)) { if (this.wary !== id) { this.wary = id; g.note('Сначала разберитесь с врагами рядом', 'bad'); } continue; }
      if (st.type === 'goto' && d < 15) { if (st.talk) this.converse(id); else this.scene(id, st); return; }
      if (st.spots) { const k = this.unshot(id)[0]!; if (dist2(st.spots[k]!, p.pos) < 15) { this.shoot(id, q, st, k); return; } continue; }
      if (st.type === 'boss') { if (this.duel(id, st)) return; continue; }
      if (st.sky && d < 450 && this.s.sky !== st.sky) g.weather.set(st.sky);
      if (st.type === 'escape') { if (!g.guard.on && d < 60) g.guard.wake({ x: st.exit![0], z: st.exit![1] }); else if (g.guard.on && dist2({ x: st.exit![0], z: st.exit![1] }, p.pos) < 20) { g.guard.sleep(); this.advance(id); return; } }
      // Противники встают на место заранее, пока его не видно, а замечают вас вблизи.
      const early = !mine && d < 600 && (st.type === 'kill' || st.type === 'chase' || st.type === 'escort') && d > 125 && g.tick % 30 === 0 && !g.sees({ x: st.x!, z: st.z! });
      if (st.type === 'kill') { if (g.prologue.on) continue; if (!mine && (d < 125 || early)) this.spawn(id, q, st); if (d < 125) this.alert(id, q, st); }
      if (st.type === 'chase') { const far = CFG.runner.far; if (!mine && (d < far || early)) this.runner(id, st); else if (d > far && g.tick % 30 === 0) this.face(id); if (d < far) this.flee(id, st); }
      if (st.type === 'escort') this.escort(id, q, st, d, early);
      if (st.type === 'race') {
        const pt = st.points![q.n]!;
        if (q.n > 0 && (q.timer = (q.timer ?? 0) - dt) <= 0) { q.n = 0; g.note('Время вышло. Вернитесь к первой вешке и попробуйте снова.', 'bad'); continue; }
        if (dist2({ x: pt[0]!, z: pt[1]! }, p.pos) < 15) {
          if (q.n === 0) g.note('Время пошло. Счёт до следующей точки сверху', 'good');
          q.n++; q.timer = this.lap(st, q.n); g.emit({ type: 'sound', name: 'loot' });
          if (q.n >= st.points!.length) this.advance(id);
        }
      }
    }
  }
  /** Снимок: точки объезжают в любом порядке, после последней задание идёт дальше. */
  private shoot(id: QuestId, q: QuestState, st: Stage, k: number) {
    const g = this.g, o = st.spots![k]!, all = st.spots!.length; q.shot = [...(q.shot ?? []), k]; const n = q.shot.length; if (this.s.track?.startsWith(`q:${id}:`)) this.s.track = `q:${id}`; if (n >= all) this.advance(id); g.gainXp(15); g.emit({ type: 'sound', name: 'loot' }); g.emit({ type: 'save' });
    g.ask({ title: `Снимок ${n} из ${all}`, speaker: o.name, face: 'none', text: n >= all ? `${o.text} ${this.told(st.text)}` : o.text, options: [{ label: 'Дальше', hint: '', run: () => {} }] });
  }
  /** Бой на арене: сначала разговор, потом бой. Бой можно отложить, тогда босс ждёт, пока вы не вернётесь. */
  private later = false;
  private duel(id: QuestId, st: Stage): boolean {
    const g = this.g, G = g.giants, boss = st.boss!, at = arenaOf(boss)!, d = dist2(at, g.player.pos); if (G.done(boss)) { this.advance(id); return true; }
    if (d > at.r + 60) this.later = false; if (this.later || G.awake || d > at.r + 14 || !G.cars(boss).length) return false;
    const met = `met:${boss}`; if (this.s.marks.includes(met)) { G.wake(boss); return false; }
    g.talk.play(st.talk!, st.choices, (c) => { if (c?.wait) this.later = true; else { remember(this.s, met); G.wake(boss); } }); return true;
  }
  /** Костёр, у которого сейчас ждут игрока: горит только ночью. */
  get blaze(): { x: number; y: number; z: number } | null { const st = this.active().find(([, , s]) => s.night)?.[2]; return st && this.g.isNight() && dist2(this.g.player.pos, { x: st.x!, z: st.z! }) < 260 ? this.g.terrain.props.find((p) => p.kind === 'campfire' && dist2(p, { x: st.x!, z: st.z! }) < 20) ?? null : null; }
  /** Про какое ночное место уже сказали, что днём оно пустое. */ private early: QuestId | null = null;
  /** Длинный разговор этапа. Он же двигает задание дальше. Если людей расспрашивают в любом порядке, `who` говорит, с кем разговор. */
  private converse(id: QuestId, who?: Who) {
    const g = this.g, Q = QUESTS[id], q = this.s.quests[id]!, one = Q.stages[q.stage]!, st = one.people?.find((p) => p.who === who) ?? one;
    if (st.hour !== undefined) g.until(st.hour);
    g.talk.play(st.talk!, st.choices, () => { for (const r of st.gain ?? []) if (holds(this.s, r.if)) this.reward(r); if (st.gain?.some((r) => r.money && holds(this.s, r.if))) g.emit({ type: 'sound', name: 'coin' }); if (one.people) this.hear(id, q, who!); else this.advance(id); g.gainXp(15); }, () => {
      if (Q === QUESTS.hopes && g.prologue.on) g.prologue.offer(); if (st.dusk !== undefined) g.until(st.dusk); if (st.into) g.enterTown(st.into, true); if (Q.close && this.s.quests[id]!.done) g.ask({ title: Q.close.title, speaker: '', face: 'none', text: Q.close.text, options: [{ label: 'Дальше', hint: '', run: () => {} }] }); if (Q.ending && this.s.quests[id]!.done) g.emit({ type: 'ending' }); });
  }
  /** Один из людей рассказал своё: после последнего задание идёт дальше. */
  private hear(id: QuestId, q: QuestState, who: Who) {
    const g = this.g; q.met = [...(q.met ?? []), who]; if (this.s.track?.startsWith(`q:${id}:`)) this.s.track = `q:${id}`; if (!this.unmet(id).length) { this.advance(id); return; }
    g.note(`${QUESTS[id].title}: ${low(this.goalText(id))}`, 'good'); g.emit({ type: 'sound', name: 'quest' }); g.emit({ type: 'save' });
  }
  /** Сцена в дороге: текст, а если есть, и выбор. `gone` срабатывает, когда разговор закрыт. */
  private scene(id: QuestId, st: Stage, gone: () => void = () => {}) {
    const g = this.g, face = 'none' as const, who = st.who, look = who ? (isPlace(who) ? POIS[who].look : CHARS[who].look) : undefined, base = { title: st.title!, speaker: st.speaker ?? (who ? this.name(who) : QUESTS[id].title), face, look, who };
    const last = this.s.quests[id]!.stage >= QUESTS[id].stages.length - 1, go = () => { if (last) this.finish(id); else this.advance(id); g.gainXp(15); };
    g.ask({ ...base, text: this.told(st.text), options: st.choices ? this.pick(st.choices, (c, text) => { go(); g.ask({ ...base, text, options: [{ label: 'Дальше', hint: '', run: () => { gone(); if (last && QUESTS[id].ending) g.emit({ type: 'ending' }); } }] }); }) : [{ label: 'Дальше', hint: '', run: () => { gone(); go(); } }] });
  }
  /** Варианты выбора: награда и отметка о поступке применяются сразу. */
  pick(list: Choice[], then: (c: Choice, text: string) => void): Option[] {
    const s = this.s; return list.filter((c) => holds(s, c.if)).map((c) => {
      const poor = (c.money ?? 0) < 0 && s.money < -c.money! || (c.apples ?? 0) < 0 && s.apples < -c.apples! || !!c.cost && !stock(s, c.cost), shy = !!c.trust && s.rep[c.trust[0]] < c.trust[1], k = c.check, weak = !!k && skilled(s, k) < k.need;
      // Условие и плату вперёд видят все, последствия только тот, кто умеет торговаться.
      const need = k ? `${SKILLS[k.skill].name}: нужно ${k.need}, у вас ${skilled(s, k)}` : shy ? `${FACTIONS[c.trust![0]].short}: нужна репутация ${c.trust![1]}` : '', price = [(c.money ?? 0) < 0 ? `${-c.money!} $` : '', c.cost ? itemName({ id: c.cost }).toLowerCase() : '', (c.apples ?? 0) < 0 ? 'яблоко' : ''].filter(Boolean).join(', '), fx = effects(c), plain = !fx.length && !price && !c.mark;
      const words = plain ? c.hint : this.keen ? bare(c.hint) : '';
      return { label: c.label, hint: [need, price && `Цена: ${price}`, words].filter(Boolean).join('. '), fx: this.keen && fx.length ? fx : undefined, feel: c.feel, disabled: poor || shy || weak, run: () => {
        this.reward(c); then(c, c.text);
      } };
    });
  }

  private spawn(id: QuestId, q: QuestState, st: Stage) {
    const g = this.g;
    st.enemies!.forEach((kind, i) => {
      if (i < q.n) return;
      const a = i * 2.4 + 0.6, spot = g.clearSpot(st.x! + Math.sin(a) * 16, st.z! + Math.cos(a) * 16, a, 1);
      const n = g.spawnNpc(kind, st.side ?? 'bandits', spot.x, spot.z, spot.yaw, 'fight', i % 2 ? -1 : 1, { tier: g.state.level < CFG.grade.green ? 0 : 1, gun: st.guns?.[i], tough: (i === st.enemies!.length - 1 ? st.tough ?? 1 : 1) * (st.soft ?? 1) }); if (st.soft) n.v.power *= st.soft;
      n.v.spec = { ...n.v.spec, name: st.names?.[i] ?? n.v.spec.name }; n.brain.quest = id; n.brain.provoked = true; n.brain.name = n.v.spec.name; if (st.tough || st.side) n.brain.decided = true;
      const home = g.terrain.bases.find((b) => b.kind !== 'fort' && dist2(b, { x: st.x!, z: st.z! }) < 60); if (home && !st.side) { n.brain.camp = home; n.brain.beat = i % 2 ? 'lane' : 'yard'; }
    });
  }
  /** Первая встреча: враги вас увидели, и те, кому вы помогли, приезжают сами. */
  private alert(id: QuestId, q: QuestState, st: Stage) {
    const g = this.g, foes = g.npcs.filter((n) => n.brain.quest === id && !n.v.ally); if (!foes.length || foes.some((n) => n.brain.met)) return; for (const n of foes) { n.brain.met = true; n.brain.age = 0; }
    for (const [i, a] of (st.allies ?? []).filter((k) => holds(this.s, k.if)).entries()) {
      const f = g.player.forward, spot = g.clearSpot(g.player.pos.x - f.x * (18 + i * 9) + 6 * (i % 2 ? 1 : -1), g.player.pos.z - f.z * (18 + i * 9), g.player.yaw, 1);
      const n = g.spawnNpc(a.kind, 'prospectors', spot.x, spot.z, g.player.yaw, 'fight', i % 2 ? 1 : -1, { gun: a.gun, tough: 1.5, tier: 1 });
      n.v.ally = true; n.v.spec = { ...n.v.spec, name: a.name }; n.brain.name = a.name; g.note(`${a.name}: пришли на помощь`, 'good');
    }
    g.note(st.note ?? (st.soft ? 'Бандиты вас заметили' : `${st.names?.slice(q.n).join(' и ')}: вас заметили`), 'bad'); g.emit({ type: 'sound', name: 'alarm' });
  }
  /** Беглец едет по дороге. Половина прочности долой, и он останавливается. */
  private runner(id: QuestId, st: Stage) {
    const g = this.g, spot = g.clearSpot(st.x!, st.z!, 0, 1), n = g.spawnNpc(st.enemies![0]!, st.side ?? 'company', spot.x, spot.z, spot.yaw, 'parked', 1, { tier: 1, tough: 1.4 });
    const w = this.away({ x: st.x!, z: st.z! }), dir = w?.dir ?? 1; if (w) n.v.place(w.a.x, w.a.z, w.yaw, g.terrain);
    Object.assign(n.brain, { quest: id, name: st.names![0], roadDir: dir }); n.v.spec = { ...n.v.spec, name: st.names![0]! };
  }
  /** В какую сторону по дороге беглецу уходить от игрока: 1 по порядку точек, −1 назад. */
  private away(p: { x: number; z: number }) { const g = this.g, r = g.terrain.nearestRoad(p.x, p.z, true); if (!r) return null; const P = r.road.pts, a = P[r.i]!, b = P[Math.min(P.length - 1, r.i + 4)]!, dir = (b.x - a.x) * (a.x - g.player.pos.x) + (b.z - a.z) * (a.z - g.player.pos.z) < 0 ? -1 : 1; return { a, dir, yaw: Math.atan2((b.x - a.x) * dir, (b.z - a.z) * dir) }; }
  /** Пока беглеца не видно, он встаёт носом от игрока: тогда ему не придётся разворачиваться у него на глазах. */
  private face(id: QuestId) { const g = this.g, n = g.npcs.find((k) => k.brain.quest === id); if (!n || n.brain.mood !== 'parked' || g.sees(n.v.pos)) return; const w = this.away(n.v.pos); if (!w || w.dir === n.brain.roadDir) return; n.brain.roadDir = w.dir; n.v.place(w.a.x, w.a.z, w.yaw, g.terrain); }
  /** Беглец заметил погоню и трогается. */
  private flee(id: QuestId, st: Stage) {
    const g = this.g, n = g.npcs.find((k) => k.brain.quest === id); if (!n || n.brain.mood !== 'parked') return; n.brain.mood = 'travel'; n.brain.tag = 'chase'; n.brain.roadDir = this.away(n.v.pos)?.dir ?? 1; n.brain.cruise = g.player.spec.vmax / 3.6 * 0.74;
    g.note(`${st.names![0]} уходит. Догоните и остановите огнём.`, 'bad'); g.emit({ type: 'sound', name: 'alarm' });
  }
  private escort(id: QuestId, q: QuestState, st: Stage, d: number, early: boolean) {
    const g = this.g, n = g.npcs.find((k) => k.brain.quest === id && (k.brain.tag === 'escort' || k.brain.mood === 'parked')), to = TOWNS[st.to!];
    if (!n) {
      if (d > 45 && !early) return;
      const r = g.terrain.nearestRoad(st.x!, st.z!, true); if (!r) return;
      const pts = r.road.pts, dir = dist2(pts0(r.road, 1), to) < dist2(pts0(r.road, 0), to) ? 1 : -1, a = pts[r.i]!, b = pts[r.i + dir * 3]!, t = g.spawnNpc('hauler', 'civil', a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), 'parked', 1, { tough: 1.6, tier: 1 });
      t.v.ally = true; t.v.spec = { ...t.v.spec, name: st.names![0]! }; Object.assign(t.brain, { quest: id, name: st.names![0], road: r.road, roadI: r.i, roadDir: dir, cruise: 11.5 }); return;
    }
    if (n.brain.mood === 'parked') { if (d < 45) { n.brain.mood = 'travel'; n.brain.tag = 'escort'; q.n = 0; q.timer = dist2(n.v.pos, to); g.note(`${st.names![0]} трогается. Держитесь рядом.`, 'good'); } return; }
    const left = dist2(n.v.pos, to), way = q.timer || 1;
    if (left < 130) { n.brain.tag = 'traffic'; n.brain.quest = undefined; this.advance(id); return; }
    // Две волны: на трети и на двух третях пути.
    if (q.n < 2 && left < way * (q.n ? 0.4 : 0.72)) {
      const list = st.enemies!, half = Math.ceil(list.length / 2), wave = q.n ? list.slice(half) : list.slice(0, half); q.n++;
      wave.forEach((k, i) => { const y = n.v.yaw + (i % 2 ? 0.7 : -0.7), s = g.hide(n.v.pos.x, n.v.pos.z, 70, 160) ?? g.clearSpot(n.v.pos.x + Math.sin(y) * 110, n.v.pos.z + Math.cos(y) * 110, y + Math.PI, 1); const e = g.spawnNpc(k, 'bandits', s.x, s.z, s.yaw, 'fight', i % 2 ? 1 : -1); e.brain.provoked = true; });
      g.note(wave.length > 1 ? `Засада на караван: ${wave.length} машины` : 'Засада на караван', 'bad'); g.emit({ type: 'sound', name: 'alarm' });
    }
  }
  /** Противник по заданию подбит, сдался или сбежал. */
  beaten(n: Npc) {
    const id = n.brain.quest; if (!id) return;
    if (n.brain.tag === 'escort') return this.lost(n);
    n.brain.quest = undefined; const q = this.s.quests[id], st = q && QUESTS[id].stages[q.stage]; if (!q || q.done || (st?.type !== 'kill' && st?.type !== 'chase')) return;
    if (st.type === 'chase' && st.text) return this.scene(id, st, () => { if (this.g.npcs.includes(n)) this.g.drop(n); }); // Разговор окончен, и пойманная машина исчезает, решение по отзыву.
    q.n++; if (st.type === 'chase' || q.n >= st.enemies!.length) this.advance(id);
  }
  /** Беглец ушёл или подопечный потерян: этап начинается заново. */
  lost(n: Npc, quiet = false) {
    const id = n.brain.quest; if (!id) return; n.brain.quest = undefined; const q = this.s.quests[id]; if (q) q.n = 0;
    if (!quiet) this.g.note(n.brain.tag === 'chase' ? `${n.brain.name} ушёл. Он ещё вернётся на то же место.` : `${n.brain.name}: груз потерян. Вторую попытку дадут на том же месте.`, 'bad');
  }
  /** Беглец с половиной прочности сдаётся сразу и не считается жертвой. */
  tamed(v: Vehicle): boolean {
    const n = this.g.npcs.find((k) => k.v === v), id = n?.brain.quest, st = id && QUESTS[id].stages[this.s.quests[id]?.stage ?? 0]; if (id && st && st.type === 'chase') this.flee(id, st); if (n?.brain.tag !== 'chase') return false;
    v.state.hp = Math.max(v.state.hp, 20); // Добить сдавшегося курьера нельзя.
    if (n.brain.quest && v.state.hp < v.spec.hp * 0.5) { n.brain.mood = 'parked'; this.beaten(n); }
    return true;
  }

  reward(r: Reward) {
    const s = this.s; s.money = Math.max(0, s.money + (r.money ?? 0)); s.stats.earned += Math.max(0, r.money ?? 0); s.apples = Math.max(0, s.apples + (r.apples ?? 0));
    for (let i = r.parts ?? 0; i > 0; i--) keep(s, 'part');
    if (r.gun && keep(s, r.gun) === 'stash') this.g.note('Орудие отправлено на склад.');
    for (const f of keys(r.rep ?? {})) favor(s, f, r.rep![f]!, keys(r.rep!));
    if (r.engine) { const v = active(s); if (v.upgrades.engine < 3) v.upgrades.engine++; else s.money += 120; }
    remember(s, r.mark); remember(s, r.also); if (r.xp) this.g.gainXp(r.xp); if (r.deed) this.g.deed(r.deed); if (r.rider) this.g.tales.seat(r.rider); if (r.cost) take(s, r.cost);
    if (r.odd) { const o = this.g.odd(r.odd); this.g.note(`${itemName(o)}${keep(s, o.id, o.trim) === 'stash' ? ': отправлено на склад' : ''}`, 'good'); }
    if (r.ambush) this.g.director.ambush(r.ambush); if (r.hurt) active(s).hp = Math.max(8, active(s).hp - r.hurt);
  }
  /** Награда словами: её видно до того, как задание взято. */
  prize(id: QuestId): string {
    const Q = QUESTS[id], r = Q.reward ?? {}, fee = questFee(this.s, id), own = !!Q.choices?.some((c) => c.rep), out = [fee ? `${fee} $` : '', r.engine ? 'двигатель мощнее' : '', r.gun ? WEAPONS[r.gun].name.toLowerCase() : '', r.parts ? `запчастей ${r.parts}` : '', ...keys(r.rep ?? {}).map((f) => `${FACTIONS[f].short} ${r.rep![f]! > 0 ? '+' : '−'}${Math.abs(r.rep![f]!)}`), own ? 'репутация по вашему решению' : ''].filter(Boolean);
    return out.length ? `Награда: ${out.join(', ')}` : '';
  }
  /** Последний ли это этап: дальше остались только пропускаемые. */
  private ends(id: QuestId) { return !QUESTS[id].stages.slice(this.s.quests[id]!.stage + 1).some((k) => holds(this.s, k.if)); }
  private open(): QuestId[] { return keys(QUESTS).filter((k) => !QUESTS[k].lvl && this.status(k) === 'available'); }
  /** Кто сегодня предлагает работу: по одному человеку на бар со второго уровня, потом больше. */
  working(t: TownId): CharId[] {
    const s = this.s, lvl = CFG.jobLevel as Record<string, number>, turn = (c: CharId) => { let h = s.day * 31 + s.seed; for (const ch of c) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h ^ (h >>> 13)) >>> 0; };
    return this.present(t).filter((c) => s.level >= (lvl[CHARS[c].job] ?? 1)).sort((a, b) => turn(a) - turn(b)).slice(0, jobSlots(s, t));
  }
  /** Контракты города раздают люди в баре, по кругу. Братство чужие грузы не раздаёт, а враги с вами дел не ведут, пока есть кто-то ещё. */
  deals(t: TownId, who: CharId): Contract[] {
    const s = this.s, here = this.present(t), sober = here.filter((c) => CHARS[c].faction !== 'bandits'), warm = sober.filter((c) => s.rep[CHARS[c].faction] > -50), list = warm.length ? warm : sober.length ? sober : here;
    return openOffers(s, t).filter((k) => list[k.id % list.length] === who);
  }
  /** Какие контракты примет этот человек: свои берёт тот, кто их дал, если он здесь, остальные делят между собой люди бара. */
  due(t: TownId, who: CharId): Contract[] {
    const s = this.s, done = s.contracts.filter((k) => ready(s, t, k)); if (!done.length) return [];
    const here = this.present(t), sober = here.filter((c) => CHARS[c].faction !== 'bandits'), list = sober.length ? sober : here;
    return done.filter((k) => (k.giver && here.includes(k.giver) ? k.giver : list[k.id % list.length]) === who);
  }
  /** Сдать контракт человеку в баре. */
  hand(id: number): Settled | null {
    const g = this.g, r = settle(this.s, g.town, id), d = r.done[0]; if (!d) return null;
    g.levelUp(r.ups); g.refreshOffers(); g.refit(); g.emit({ type: 'sound', name: 'coin' }); g.emit({ type: 'save' }); return d;
  }
  private finish(id: QuestId) {
    const was = this.open(), Q = QUESTS[id], fee = questFee(this.s, id); this.reward({ ...Q.reward, money: fee }); if (fee) { this.g.note(`${Q.title}: заплатили ${fee} $`, 'good'); this.g.emit({ type: 'sound', name: 'coin' }); }
    this.s.quests[id]!.done = true; this.s.trunk = this.s.trunk.filter((i) => i.quest !== id); delete this.s.quests[id]!.ask; if (this.s.track?.startsWith(`q:${id}`)) this.s.track = null; if (id !== 'lesson') this.s.stats.trips++;
    this.g.gainXp(Q.xp); this.g.refit(); this.g.emit({ type: 'save' }); if (Q.ending) { this.s.ending = this.s.marks.filter((m) => m.startsWith('act2:')).at(-1) ?? null; }
    this.g.reveal(); this.chain();
    for (const k of this.open()) if (!was.includes(k) && QUESTS[k].kind !== 'place' && this.offers(this.giver(k)).includes(k)) this.g.note(`Новое дело: ${this.name(this.giver(k))}${isPlace(this.giver(k)) ? '' : `, бар в ${TOWNS[CHARS[this.giver(k) as CharId].town].name}`}`, 'good');
  }

  // ---------- разговор ----------
  /** Кто в баре: в начале трое, остальные приходят со временем. Нужные по заданиям сидят всегда. */
  present(t: TownId): CharId[] { return keys(CHARS).filter((c) => CHARS[c].town === t && !this.absent(c) && (this.familiar(c) || this.awaited(c))); }
  /** «!» — есть новое дело, «?» — ждёт результата. */
  mark(c: Who): '' | '!' | '?' {
    if (this.asks().some(([id, q, st]) => st.who === c && st.type !== 'goto' && (q.stage || !QUESTS[id].lvl))) return '?';
    if (this.asks().some(([, , st]) => st.who === c && st.type !== 'goto')) return '!';
    return this.offers(c).length ? '!' : '';
  }
  /** Чем вас встречают: самое свежее из того, что о вас помнят, иначе обычные слова. */
  greet(c: Who, first: boolean): string {
    const P = isPlace(c) ? POIS[c] : CHARS[c], l = (P.says ?? []).filter((x) => holds(this.s, x.if));
    if (l.length && (!first || this.g.rng.chance(0.7))) return this.g.rng.pick(l.slice(-2)).text;
    return first ? P.hello : P.again;
  }
  /** Люди отсюда ушли: насос увезли или запруду взорвали. */
  empty(id: PoiId) { const m = POIS[id].empty; return !!m && holds(this.s, m); }
  /** Подсесть к человеку. Обычно они уже знакомы по карточке. */
  sit(c: CharId) { const s = this.s, fresh = !s.marks.includes(`hi:${c}`); remember(s, `hi:${c}`); this.g.bar = { char: c, line: fresh ? CHARS[c].hello : this.greet(c, false), fresh }; }
  /** Место в глуши: хозяин говорит сам, выбор открывается тут же, на дороге. */
  visit(id: PoiId, line?: string) {
    const g = this.g, s = this.s, P = POIS[id], first = !s.pois.includes(id); if (first) { s.pois.push(id); g.gainXp(25); }
    if (this.empty(id)) { g.ask({ title: P.name, speaker: 'Здесь никого нет', face: 'none', text: this.told(P.says!.filter((l) => l.if === P.empty || !P.who)), options: [{ label: 'Ехать дальше', hint: '', run: () => { g.emit({ type: 'save' }); } }] }); return; }
    const tale = this.asks().find(([, , st]) => st.who === id && st.talk && st.type === 'talk'); if (tale && line === undefined) return this.converse(tale[0], id);
    const talk: { offer?: QuestId; line: string } = { line: line ?? this.greet(id, first) }, asked = new Set<string>(), bar = g.bar; g.bar = null;
    const show = () => {
      const list = options(), lines = g.talk.parts(talk.line); if (lines) { g.talk.chorus(P.name, lines, list); return; }
      const one = P.solo && holds(s, P.solo.if) ? P.solo.who : undefined, C = one ? g.talk.cast(one) : null;
      g.ask({ title: P.name, speaker: C?.name ?? `${P.who}, ${P.solo?.then ?? P.role}`, face: 'none', look: C?.look ?? P.look, who: one ?? id, text: talk.line, options: list });
    };
    const options = (): Option[] => { const own = this.lines(id, talk); return [
      ...own.map((o) => ({ ...o, run: () => { const was = talk.line; o.run(); if (g.mode === 'drive' && (talk.line !== was || talk.offer)) show(); } })),
      ...(talk.offer ? [] : this.chart(id, talk, asked, MOST - 1 - own.length).map((o) => ({ ...o, run: () => { o.run(); show(); } }))),
      ...(talk.offer ? [] : [{ label: 'Ехать дальше', hint: '', run: () => { g.emit({ type: 'save' }); } }]),
    ]; };
    g.bar = bar; show();
  }
  /** Картограф продаёт карту своей локации и отвечает на вопросы. Больше `room` строк не занимает: остальные вопросы ждут, пока зададут эти. */
  private chart(id: PoiId, talk: { line: string }, asked: Set<string>, room: number): Option[] {
    const g = this.g, s = this.s, P = POIS[id], out: Option[] = [];
    if (P.map && !g.fog.full) out.push({ label: `Купить карту: ${g.terrain.lay.name}, ${P.map} $`, hint: s.money < P.map ? `Не хватает ${P.map - s.money} $` : 'Откроет всю землю и дороги', disabled: s.money < P.map, run: () => { s.money -= P.map!; g.fog.all(); g.emit({ type: 'sound', name: 'coin' }); g.emit({ type: 'save' }); talk.line = '«Вот карта. На ней вся земля и все дороги. Места я не подписываю: что там сейчас, вы увидите сами, когда приедете».'; } });
    const left = (P.asks ?? []).filter(([q, , when]) => !asked.has(q) && holds(s, when)).sort((a, b) => +!!b[2] - +!!a[2]);
    for (const [q, a] of left.slice(0, Math.max(0, room - out.length))) out.push({ label: q, hint: '', run: () => { asked.add(q); talk.line = a; } });
    return out;
  }
  /** Реплики бара: свои варианты плюс контракты, работа и новости. */
  options(): Option[] {
    const g = this.g, bar = g.bar, s = this.s; if (!bar) return [];
    const c = bar.char, C = CHARS[c], out = this.lines(c, bar); if (bar.offer || this.active().some(([, q, st]) => q.ask && st.who === c)) return out;
    for (const k of this.due(C.town, c)) out.push({ label: title('Контракт', k.title, 'сдать'), hint: `${k.type === 'express' && (k.timeLeft ?? 0) <= 0 ? 'С опозданием, половина платы' : `${k.pay} $`}`, run: () => {
      const d = this.hand(k.id); bar.line = !d ? '«Этот контракт ещё не выполнен».' : d.late ? `«Вы опоздали, поэтому плачу половину: ${d.pay} $».` : `«Всё верно, контракт выполнен. Вот ваши ${d.pay} $».`; bar.tone = [bar.line, d && !d.late ? 'sly' : 'angry'];
    } });
    // Контракт рассказывают словами, а берут его вторым ответом.
    const deals = this.deals(C.town, c), deal = deals.find((k) => k.id === bar.deal);
    if (deal) {
      const no = refuse(s, deal), when = deal.timeLeft ? `, ${Math.floor(deal.timeLeft / 60)}:${String(deal.timeLeft % 60).padStart(2, '0')} мин` : '';
      return [{ label: 'По рукам', hint: no ?? `${jobHint(deal.type === 'duty' ? deal : { ...deal, faction: C.faction })}${when}`, disabled: !!no, run: () => { bar.deal = undefined; if (deal.type !== 'duty') deal.faction = C.faction; const e = takeContract(s, C.town, deal.id); bar.line = e ? `«${e}».` : `«Договорились». ${deal.item ? `Груз в багажнике, везём в ${TOWNS[deal.to].name}.` : 'Записано в журнал.'}`; g.refit(); } }, { label: 'Не сегодня', hint: '', run: () => { bar.deal = undefined; bar.line = this.greet(c, false); } }];
    }
    // Мир за деньги: сначала человек называет цену, платят вторым ответом.
    const cost = peacePrice(s, C.faction), F = FACTIONS[C.faction];
    if (bar.peace && cost) return [{ label: `Заплатить ${cost} $`, hint: s.money < cost ? `Не хватает ${cost - s.money} $` : `${F.short}: репутация станет 0`, disabled: s.money < cost, run: () => { bar.peace = false; if (!makePeace(s, C.faction)) return; g.emit({ type: 'sound', name: 'coin' }); g.emit({ type: 'save' }); g.refreshOffers(); bar.line = '«Деньги приняты. Я скажу своим, что ссора закончена».'; } }, { label: 'Не сейчас', hint: '', run: () => { bar.peace = false; bar.line = this.greet(c, false); } }];
    for (const k of deals) out.push({ label: title('Контракт', k.title, 'взять'), hint: `${k.type === 'express' ? 'Срочно, ' : ''}${k.pay} $${k.item ? `, в ${TOWNS[k.to].name}` : ''}${k.type === 'duty' ? '' : `, ${F.short} +${credit(k)}`}`, run: () => { bar.deal = k.id; bar.line = `«${k.title}. ${k.text.replace(/\.$/, '')}».${k.item && k.type !== 'express' ? ` Везти в ${TOWNS[k.to].name}.` : ''} Завтра этой работы уже не будет.`; } });
    const j = s.jobs[c];
    if (j && this.working(C.town).includes(c)) { const cold = s.rep[C.faction] <= -50; out.push({ label: title('Контракт', j.title, 'взять'), hint: cold ? 'С врагами дел не ведут' : jobHint(j), disabled: cold, run: () => { const no = takeJob(s, c); bar.line = no ? `«${no}».` : `«${j.text}»`; g.refit(); } }); }
    // Сверху основной сюжет, потом то, что можно сдать, потом новое.
    const rank = (o: Option) => (o.label.startsWith(KIND.story) ? 0 : o.label.endsWith('взять') ? 2 : 1); out.sort((a, b) => rank(a) - rank(b));
    if (cost) { const why = feud(s, C.faction); out.push({ label: `Помириться: ${F.short}`, hint: why ? 'Эту ссору деньгами не уладить' : `Репутация ${s.rep[C.faction]}, мир стоит ${cost} $`, run: () => { bar.line = why ? `«${why}»` : `«Из-за вас у наших одни убытки. Заплатите ${cost} $, и мы забудем об этом. Но если нападёте снова, придётся платить ещё раз».`; bar.tone = [bar.line, 'angry']; bar.peace = !why; } }); }
    if (!bar.rumor) out.push({ label: 'Как дела?', hint: 'Просто разговор, иногда новости о ценах', run: () => { bar.rumor = true; const fresh = s.heardDay[C.town] !== s.day && s.level > 1, price = fresh ? hearNews(s) : null; if (price) s.heardDay[C.town] = s.day; bar.line = `«${price ?? C.rumor}»`; } });
    return out;
  }
  private lines(c: Who, bar: { offer?: QuestId; line: string }): Option[] {
    const s = this.s, out: Option[] = [], say = (t: string) => { bar.line = t; };
    if (bar.offer) {
      const id = bar.offer, Q = QUESTS[id], box = Q.stages[0]!.cargo, no = !!box && !room(s, box, true);
      return [{ label: 'Взяться', hint: no ? 'Не хватает места в багажнике' : `${Q.stages[0]!.goal}. ${this.prize(id)}`, disabled: no, run: () => { this.accept(id); bar.offer = undefined; say(Q.kind === 'side' || Q.kind === 'place' ? '«Договорились. Буду ждать».' : `Записано в журнал: ${low(this.goalText(id))}.`); } }, { label: 'Не сейчас', hint: '', run: () => { bar.offer = undefined; say(this.greet(c, false)); } }];
    }
    for (const [id, q, st] of this.asks()) {
      if (st.who !== c || st.type === 'goto') continue; if (st.talk) { out.unshift({ label: title(KIND[QUESTS[id].kind], QUESTS[id].title, !q.stage && !q.met?.length && id !== 'lesson' ? 'взять' : this.ends(id) && this.unmet(id).length < 2 ? 'завершить' : 'продолжить'), hint: '', run: () => this.converse(id, c) }); continue; } const Q = QUESTS[id], last = q.stage >= Q.stages.length - 1, picks = last ? Q.choices : st.choices, text = last ? Q.outro : st.text;
      if (q.ask) return this.pick(picks!, (_, text) => { delete q.ask; if (last) this.finish(id); else this.advance(id); say(text); });
      const lack = st.type === 'bring' && this.have() < st.n!;
      out.push({ label: title(KIND[Q.kind], Q.title, last ? 'завершить' : 'продолжить'), hint: lack ? this.goalText(id) : '', disabled: lack, run: () => {
        if (st.type === 'bring') take(s, 'part', st.n!);
        say(this.told(text)); if (picks) { q.ask = true; return; }
        if (!last) { this.advance(id); return; }
        this.finish(id);
      } });
    }
    for (const id of this.offers(c)) { const Q = QUESTS[id];
      out.push({ label: title(KIND[Q.kind], Q.title, 'взять'), hint: this.prize(id), run: () => { /* Длинный разговор сам и есть предложение. */ const one = Q.stages[0]!, st = one.people?.find((p) => p.who === c && holds(s, p.if)) ?? one; if (st.talk && st.who === c) { this.accept(id); this.converse(id, c); return; } bar.offer = id; say(this.told(Q.intro)); } }); }
    return out;
  }
  /** Сколько запчастей при себе: для подсказок. */
  parts() { return count(this.s, 'part'); }
}
