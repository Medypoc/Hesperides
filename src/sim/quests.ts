/** Сюжетные и дополнительные задания. Содержание лежит в src/data/quests.json. */
import type { Game, Option } from './game';
import type { Npc } from './game';
import { CFG, CHARS, POIS, QUESTS, TOWNS, keys, type CharId, type QuestId, type Reward, type Stage, type TownId } from './data';
import { active, cargoFree, changeRep, type QuestState } from './state';
import { isShown, jobHint, jobSlots, takeJob } from './economy';
import { dist2 } from './math';

export interface Target { id: QuestId; x: number; z: number; label: string; story: boolean }

export class Quests {
  constructor(private g: Game) {}
  private get s() { return this.g.state; }
  status(id: QuestId): 'locked' | 'available' | 'active' | 'done' {
    const q = this.s.quests[id], after = QUESTS[id].after, need = QUESTS[id].need ?? 0;
    if (q) return q.done ? 'done' : 'active';
    return (after && !this.s.quests[after]?.done) || (need && keys(this.s.quests).filter((k) => this.s.quests[k]!.done).length < need) ? 'locked' : 'available';
  }
  active(): [QuestId, QuestState, Stage][] { return keys(this.s.quests).filter((id) => !this.s.quests[id]!.done).map((id) => { const q = this.s.quests[id]!; return [id, q, QUESTS[id].stages[q.stage]!]; }); }
  goalText(id: QuestId): string {
    const q = this.s.quests[id]!, st = QUESTS[id].stages[q.stage]!;
    if (q.ask) return `Решить в разговоре: ${CHARS[st.who!].name}`;
    return st.goal + (st.type === 'kill' && st.enemies!.length > 1 ? ` ${q.n}/${st.enemies!.length}` : st.type === 'bring' ? ` ${Math.min(this.s[st.what!], st.n!)}/${st.n}` : st.type === 'race' ? ` ${q.n}/${st.points!.length}${q.n ? `, ${Math.ceil(q.timer ?? 0)} с` : ''}` : '');
  }
  target(id: QuestId): Target | null {
    const q = this.s.quests[id]; if (!q || q.done) return null;
    const st = QUESTS[id].stages[q.stage]!, story = QUESTS[id].kind === 'story', at = (x: number, z: number) => ({ id, x, z, label: this.goalText(id), story });
    if (st.type === 'race') { const p = st.points![Math.min(q.n, st.points!.length - 1)]!; return at(p[0]!, p[1]!); }
    if (st.who) { const t = TOWNS[CHARS[st.who].town]; return at(t.x, t.z); }
    return at(st.x!, st.z!);
  }
  targets(): Target[] { return this.active().map(([id]) => this.target(id)!).filter(Boolean); }
  racing() { return this.active().some(([, q, st]) => st.type === 'race' && q.n > 0); }

  accept(id: QuestId): string | null {
    if (this.status(id) !== 'available') return 'Это дело уже закрыто';
    if ((QUESTS[id].stages[0]!.cargo ?? 0) > cargoFree(this.s)) return 'Не хватает места в кузове';
    this.s.quests[id] = { stage: 0, n: 0 }; this.s.track = `q:${id}`; this.g.refit();
    return null;
  }
  private advance(id: QuestId) {
    const q = this.s.quests[id]!; q.stage++; q.n = 0; delete q.timer; this.g.refit();
    this.g.note(`${QUESTS[id].title}: ${this.goalText(id).toLowerCase()}`, 'good'); this.g.emit({ type: 'sound', name: 'quest' }); this.g.emit({ type: 'save' });
  }

  step(dt: number) {
    const g = this.g, p = g.player;
    for (const [id, q, st] of this.active()) {
      if (st.type === 'goto' && dist2({ x: st.x!, z: st.z! }, p.pos) < 15) {
        g.ask({ title: st.title!, speaker: QUESTS[id].title, face: 'none', text: st.text!, options: [{ label: 'Дальше', hint: '', run: () => { this.advance(id); g.gainXp(15); } }] });
        return;
      }
      if (st.type === 'kill' && dist2({ x: st.x!, z: st.z! }, p.pos) < 115 && !g.npcs.some((n) => n.brain.quest === id)) this.spawn(id, q, st);
      if (st.type === 'race') {
        const pt = st.points![q.n]!;
        if (q.n > 0 && (q.timer = (q.timer ?? 0) - dt) <= 0) { q.n = 0; g.note('Время вышло. Вернитесь к первой вешке и попробуйте снова.', 'bad'); continue; }
        if (dist2({ x: pt[0]!, z: pt[1]! }, p.pos) < 14) {
          if (q.n === 0) { q.timer = st.time!; g.note(`Гонка началась: ${st.time} секунд`, 'good'); }
          q.n++; g.emit({ type: 'sound', name: 'loot' });
          if (q.n >= st.points!.length) this.advance(id);
        }
      }
    }
  }
  private spawn(id: QuestId, q: QuestState, st: Stage) {
    const g = this.g, story = id === 'tree';
    st.enemies!.forEach((kind, i) => {
      if (i < q.n) return;
      const a = i * 2.4 + 0.6, spot = g.clearSpot(st.x! + Math.sin(a) * 14, st.z! + Math.cos(a) * 14, a, 1);
      const n = g.spawnNpc(kind, story ? 'company' : 'bandits', spot.x, spot.z, spot.yaw, 'fight', i % 2 ? -1 : 1);
      n.v.spec = { ...n.v.spec, name: st.names?.[i] ?? n.v.spec.name }; n.brain.quest = id; n.brain.provoked = true; n.brain.name = n.v.spec.name;
    });
    g.note(`${st.names?.slice(q.n).join(' и ')}: вас заметили`, 'bad'); g.emit({ type: 'sound', name: 'alarm' });
  }
  /** Противник по заданию подбит, сдался или сбежал. */
  beaten(n: Npc) {
    const id = n.brain.quest; if (!id) return; n.brain.quest = undefined;
    const q = this.s.quests[id], st = q && QUESTS[id].stages[q.stage]; if (!q || q.done || st?.type !== 'kill') return;
    q.n++; if (q.n >= st.enemies!.length) this.advance(id);
  }

  reward(r: Reward) {
    const s = this.s; s.money += r.money ?? 0; s.stats.earned += r.money ?? 0; s.debt = Math.max(0, s.debt + (r.debt ?? 0)); s.parts += r.parts ?? 0; s.apples += r.apples ?? 0;
    for (const f of keys(r.rep ?? {})) changeRep(s, f, r.rep![f]!);
    if (r.engine) { const v = active(s); if (v.upgrades.engine < 2) v.upgrades.engine++; else s.money += 80; }
  }
  private open(): QuestId[] { return keys(QUESTS).filter((k) => this.status(k) === 'available'); }
  /** Кто сегодня предлагает работу: по одному человеку на бар со второго уровня, потом больше. */
  working(t: TownId): CharId[] {
    const s = this.s, lvl = CFG.jobLevel as Record<string, number>, turn = (c: CharId) => { let h = s.day * 31 + s.seed; for (const ch of c) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h ^ (h >>> 13)) >>> 0; };
    return this.present(t).filter((c) => s.level >= (lvl[CHARS[c].job] ?? 1)).sort((a, b) => turn(a) - turn(b)).slice(0, jobSlots(s));
  }
  private finish(id: QuestId) {
    const was = this.open(); this.s.quests[id]!.done = true; delete this.s.quests[id]!.ask; if (this.s.track === `q:${id}`) this.s.track = null; this.s.stats.trips++; this.g.gainXp(QUESTS[id].xp); this.g.refit(); this.g.emit({ type: 'save' });
    for (const k of this.open()) if (!was.includes(k)) { const c = CHARS[QUESTS[k].giver]; this.g.note(`Новое дело: ${c.name}, бар в ${TOWNS[c.town].name}`, 'good'); }
  }

  // ---------- бар ----------
  /** Кто сегодня в баре: от 4 до 6 человек. Нужные по заданиям сидят всегда. */
  present(t: TownId): CharId[] {
    const all = keys(CHARS).filter((c) => CHARS[c].town === t), must = (c: CharId) => this.mark(c) !== '';
    const luck = (c: CharId) => { let h = this.s.day * 7919 + this.s.seed; for (const ch of c) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return ((h ^ (h >>> 15)) >>> 0) % 100; };
    const here = [...all].sort((a, b) => Number(must(b)) - Number(must(a)) || luck(a) - luck(b)), size = Math.max(4 + (this.s.day % 3), all.filter(must).length);
    const pick = new Set(here.slice(0, Math.min(6, size)));
    return all.filter((c) => pick.has(c));
  }
  /** «!» — есть новое дело, «?» — ждёт результата. */
  mark(c: CharId): '' | '!' | '?' {
    for (const [, q, st] of this.active()) if (st.who === c && (q.ask || st.type === 'talk' || (st.type === 'bring' && this.s[st.what!] >= st.n!))) return '?';
    return keys(QUESTS).some((id) => QUESTS[id].giver === c && this.status(id) === 'available') ? '!' : '';
  }
  private say(line: string) { this.g.bar!.line = line; }
  options(c: CharId): Option[] {
    const g = this.g, s = this.s, bar = g.bar!, out: Option[] = [], C = CHARS[c];
    if (bar.offer) {
      const id = bar.offer, no = (QUESTS[id].stages[0]!.cargo ?? 0) > cargoFree(s);
      return [{ label: 'Взяться', hint: no ? 'Не хватает места в кузове' : QUESTS[id].stages[0]!.goal, disabled: no, run: () => { this.accept(id); bar.offer = undefined; this.say('«Договорились. Удачи не желаю, она денег стоит».'); } }, { label: 'Не сейчас', hint: '', run: () => { bar.offer = undefined; this.say(C.again); } }];
    }
    for (const [id, q, st] of this.active()) {
      if (st.who !== c) continue; const Q = QUESTS[id];
      if (q.ask) return Q.choices!.map((ch) => ({ label: ch.label, hint: ch.hint, run: () => { this.reward(ch); this.finish(id); this.say(ch.text + (Q.ending ? ' Конец начала: дальше история продолжится в следующих версиях.' : '')); } }));
      const lack = st.type === 'bring' && s[st.what!] < st.n!;
      out.push({ label: Q.title, hint: lack ? this.goalText(id) : 'Завершить', disabled: lack, run: () => {
        if (st.type === 'bring') s[st.what!] -= st.n!;
        if (q.stage < Q.stages.length - 1) { this.advance(id); return; }
        if (Q.choices) { q.ask = true; this.say(Q.outro); return; }
        this.reward(Q.reward ?? {}); this.finish(id); this.say(Q.outro);
      } });
    }
    for (const id of keys(QUESTS)) if (QUESTS[id].giver === c && this.status(id) === 'available')
      out.push({ label: QUESTS[id].kind === 'story' ? `Сюжет: ${QUESTS[id].title}` : QUESTS[id].title, hint: QUESTS[id].kind === 'story' ? 'Главная история' : 'Дополнительное дело', run: () => { bar.offer = id; this.say(QUESTS[id].intro); } });
    const j = s.jobs[c];
    if (j && this.working(C.town).includes(c)) { const cold = s.rep[C.faction] <= -50; out.push({ label: `Работа: ${j.title}`, hint: cold ? 'С врагами дел не ведут' : jobHint(j), disabled: cold, run: () => { const no = takeJob(s, c); this.say(no ? `«${no}».` : `«${j.text}»`); g.refit(); } }); }
    if (!isShown(s, C.reveals) || !bar.rumor) out.push({ label: 'Что слышно?', hint: isShown(s, C.reveals) ? 'Слухи' : 'Новое место на карте', run: () => { bar.rumor = true; const fresh = !isShown(s, C.reveals); if (fresh) s.revealed.push(C.reveals); this.say(`«${C.rumor}»${fresh ? ` На карте отмечено: ${POIS[C.reveals].name}.` : ''}`); } });
    if (s.drinks[c] !== s.day) out.push({ label: 'Угостить выпивкой', hint: '−3 $, репутация +2', disabled: s.money < 3, run: () => { s.money -= 3; s.drinks[c] = s.day; changeRep(s, C.faction, 2); this.say(C.again); } });
    return out;
  }
}
