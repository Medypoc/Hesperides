/** Команды консоли: деньги, машины, репутация и переезд. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { cheat, help } from '../src/sim/cheats';
import { MAKES, OWN, TOWNS, keys } from '../src/sim/data';
import { active, give, loadGame, newGame, opened } from '../src/sim/state';
import { idle } from '../src/sim/vehicle';
import { dist2 } from '../src/sim/math';
beforeAll(async () => { await RAPIER.init(); });
const make = (s = newGame(1921)) => { const g = new Game(RAPIER, s, 5); g.bandits = false; return g; };
const run = (g: Game, line: string) => { const r = cheat(g, line); expect(r.ok, `${line}: ${r.text}`).toBe(true); return r.text; };
const roll = (g: Game, sec = 1) => { for (let i = 0; i < sec / DT; i++) g.step(idle()); };

describe('консоль', () => {
  it('деньги прибавляет и отнимает, но не уводит в минус', () => {
    const g = make(), was = g.state.money; run(g, 'деньги 5000'); expect(g.state.money).toBe(was + 5000); run(g, 'MONEY -100'); expect(g.state.money).toBe(was + 4900); run(g, 'money -99999'); expect(g.state.money).toBe(0);
    for (const l of ['деньги', 'деньги много', 'деньги 1.5', 'деньги NaN']) expect(cheat(g, l).ok).toBe(false); expect(g.state.money).toBe(0); expect(g.state.stats.earned).toBe(0);
  });
  it('каждую машину можно получить на дороге и поехать', () => {
    const g = make(); for (const k of [...OWN, ...MAKES]) { if (active(g.state).kind !== k) run(g, `car ${k}`); expect(active(g.state).kind).toBe(k); expect(g.player.state).toBe(active(g.state)); expect(active(g.state).guns.every((x) => x)).toBe(true); roll(g, 0.5); }
    expect(new Set(g.state.garage.map((v) => v.kind)).size).toBe(g.state.garage.length); run(g, 'машина «хоппер»'); expect(active(g.state).kind).toBe('light'); expect(cheat(g, 'машина gate').ok).toBe(false); expect(cheat(g, 'машина хоппер').ok).toBe(false);
  });
  it('все машины разом встают в гараж, за рулём остаётся прежняя', () => {
    const g = make(); run(g, 'машина все'); expect(g.state.garage).toHaveLength(OWN.length + MAKES.length); expect(active(g.state).kind).toBe('light'); expect(loadGame(JSON.parse(JSON.stringify(g.snapshot())))!.garage).toHaveLength(OWN.length + MAKES.length);
  });
  it('если груз не помещается, машина ждёт в гараже', () => {
    const g = make(); run(g, 'машина маммот'); while (give(g.state, 'part')); const n = g.state.trunk.length; expect(run(g, 'машина дрэгонфлай')).toContain('гараже'); expect(active(g.state).kind).toBe('mammoth'); expect(g.state.trunk).toHaveLength(n);
  });
  it('репутация не ссорит с врагами фракции', () => {
    const g = make(), r = g.state.rep, old = { ...r }; run(g, 'репутация компания 60'); expect(r).toEqual({ ...old, company: 60 }); run(g, 'rep company +10'); expect(r.company).toBe(70); run(g, 'реп братство -50'); expect(r.bandits).toBe(-50); run(g, 'реп все 999'); expect(Object.values(r)).toEqual([100, 100, 100, 100]);
    for (const l of ['реп', 'реп компания', 'реп никто 5']) expect(cheat(g, l).ok).toBe(false);
  });
  it('перевозит на нагорье и обратно, сюжет стоит на месте', () => {
    const g = make(); roll(g); const q = JSON.stringify(g.state.quests); run(g, 'переход нагорье'); expect(g.leaving?.to).toBe('high'); expect(cheat(g, 'деньги 5').ok).toBe(false); g.cross(g.leaving!); expect(g.terrain.land).toBe('high'); roll(g); expect(g.leaving).toBeNull(); expect(opened(g.state)).toBe(true); expect(JSON.stringify(g.state.quests)).toBe(q);
    expect(cheat(g, 'go high').ok).toBe(false); run(g, 'go home'); g.cross(g.leaving!); expect(g.terrain.land).toBe('home'); roll(g); expect(g.things.some((t) => t.kind === 'bar' && !t.look)).toBe(false);
  });
  it('ставит к воротам любого города, и из города тоже', () => {
    const g = make(); g.enterTown('port'); for (const t of [...keys(TOWNS), ...keys(TOWNS)].reverse()) { run(g, `переход ${TOWNS[t].name}`); if (g.leaving) g.cross(g.leaving); expect(g.mode).toBe('drive'); expect(dist2(g.player.pos, TOWNS[t]), t).toBeLessThan(80); roll(g); expect(g.leaving).toBeNull(); expect(dist2(g.player.pos, TOWNS[t]), t).toBeLessThan(80); g.enterTown(t); expect(g.mode).toBe('town'); }
  });
  it('обучение пропускает, а в разговоре не работает', () => {
    const g = make({ ...newGame(1921), intro: 0 }); expect(g.mode).toBe('dialog'); expect(cheat(g, 'деньги 5').ok).toBe(false); g.answer(0); expect(g.prologue.on).toBe(true); run(g, 'переход нагорье'); expect(g.prologue.on).toBe(false);
  });
  it('помощь называет каждую команду, а опечатка объясняется', () => { const g = make(); expect(run(g, 'помощь')).toBe(help()); expect(help().split('\n')).toHaveLength(10); expect(cheat(g, 'деньжата 5').text).toContain('помощь'); expect(cheat(g, '').ok).toBe(false); });
});
