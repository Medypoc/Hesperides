/** Мёртвый город: развалины на месте, всё можно осмотреть один раз, а виновника игра не называет. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { POIS, TOWNS } from '../src/sim/data';
import { dist2 } from '../src/sim/math';
import { loadGame, newGame, type GameState } from '../src/sim/state';
import { makeOffers } from '../src/sim/economy';
import { Rng } from '../src/sim/rng';
import { RUINS, RUIN_R } from '../src/sim/ruins';
import { idle } from '../src/sim/vehicle';
beforeAll(async () => { await RAPIER.init(); });
const C = POIS.reston, start = () => { const s = newGame(1921); s.high = true; s.level = 8; s.pos = { x: C.x, z: C.z, yaw: 0 }; return s; };
const make = (s: GameState = start()) => { const g = new Game(RAPIER, s, 5); g.bandits = false; for (let i = 0; i < 10; i++) g.step(idle()); return g; };
const clues = (g: Game) => g.things.filter((t) => t.kind === 'clue');

describe('Рестон', () => {
  it('стоит в стороне от городов и лагерей, к нему ведёт дорога, внутри свободно', () => {
    const g = make(), T = g.terrain; expect(T.land).toBe('high'); for (const id of T.towns) expect(dist2(TOWNS[id], C)).toBeGreaterThan(500); for (const b of T.bases) expect(dist2(b, C)).toBeGreaterThan(200);
    const n = (k: string) => T.props.filter((p) => p.kind === k && dist2(p, C) < RUIN_R + 30).length; expect(n('steeple')).toBe(1); expect(n('vault')).toBe(1); expect(n('husk')).toBeGreaterThan(4); expect(n('crushed')).toBeGreaterThan(3); expect(n('stomp')).toBeGreaterThan(6); expect(n('person')).toBe(0);
    expect(T.props.filter((p) => p.kind === 'cross' && dist2(p, C) < RUIN_R + 30)).toHaveLength(23);
    // Ко всему, что можно осмотреть, подъезжает машина.
    for (const c of RUINS.clues) { const x = C.x + c.x, z = C.z + c.z; let ok = false; for (let a = 0; a < 6.28 && !ok; a += 0.26) for (const r of [0, 3, 5, 7]) { const q = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r }; if (r < c.r && T.props.every((p) => p.r === 0 || dist2(p, q) > p.r * p.s + 1.6)) ok = true; } expect(ok, c.id).toBe(true); }
  });
  it('каждую находку осматривают один раз, это помнит сохранение', () => {
    const g = make(), s = g.state, all = RUINS.clues.length; expect(clues(g)).toHaveLength(all); const print = clues(g).find((t) => t.label.startsWith('Вмятина'))!, xp = s.xp; print.use!(); expect(g.dialog!.title).toBe('Вмятина в земле'); g.answer(0); expect(s.xp).toBeGreaterThan(xp); expect(s.marks).toContain('reston:print'); expect(clues(g)).toHaveLength(all - 1);
    const h = make(loadGame(JSON.parse(JSON.stringify(s)))!); expect(clues(h)).toHaveLength(all - 1);
    const safe = clues(h).find((t) => t.label.startsWith('Сейф'))!, was = h.state.money; safe.use!(); expect(h.mode).toBe('dialog'); h.answer(0); expect(h.mode).toBe('loot'); expect(h.state.money).toBeGreaterThan(was); expect(h.state.money - was).toBeLessThan(100); expect(h.loot!.items).toHaveLength(2);
    const again = make(loadGame(JSON.parse(JSON.stringify(h.state)))!); expect(clues(again)).toHaveLength(all - 2);
  });
  it('в городе никого нет, грузы сюда не возят, а Инес отвечает на вопрос только тому, кто видел следы', () => {
    const g = make(), s = g.state; g.quests.visit('reston'); expect(g.dialog!.speaker).toBe('Здесь никого нет'); expect(g.dialog!.options).toHaveLength(1); g.answer(0); expect(s.pois).toContain('reston');
    for (const t of ['copper', 'evergreen'] as const) for (let i = 0; i < 80; i++) for (const c of makeOffers(s, t, new Rng(i))) expect(c.via).not.toBe('reston');
    const asks = () => { g.quests.visit('ines'); const n = g.dialog!.options.some((o) => o.label.includes('Рестоном')); g.dialog = null; g.mode = 'drive'; return n; }; expect(asks()).toBe(false); s.marks.push('reston:print'); expect(asks()).toBe(true);
  });
  it('тексты не называют виновника', () => { const all = JSON.stringify([RUINS, C, POIS.ines]).toLowerCase(); for (const w of ['страж', 'яблок', 'великан']) expect(all).not.toContain(w); });
});
