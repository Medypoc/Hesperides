/** Туман на карте и картографы: что открывает машина, что карта из рук, и что картографа можно найти только самому. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { BOSSES, POIS, TOWNS, keys, type PoiId } from '../src/sim/data';
import { landAt } from '../src/sim/lands';
import { makeOffers } from '../src/sim/economy';
import { Rng } from '../src/sim/rng';
import { loadGame, newGame, type GameState } from '../src/sim/state';
import { idle } from '../src/sim/vehicle';
import { dist2 } from '../src/sim/math';
beforeAll(async () => { await RAPIER.init(); });
const make = (s: GameState = newGame(1921)) => { const g = new Game(RAPIER, s, 5); g.bandits = false; return g; };
const go = (g: Game, p: { x: number; z: number }) => { g.player.place(p.x, p.z, 0, g.terrain); for (let i = 0; i < 20; i++) g.step(idle()); };
const share = (g: Game) => { let n = 0; for (let j = 0; j < g.fog.n; j++) for (let i = 0; i < g.fog.n; i++) if (g.fog.cell(i, j)) n++; return n / g.fog.n ** 2; };

describe('туман', () => {
  it('в новой игре открыт только порт, машина открывает землю, и это сохраняется', () => {
    const g = make(); expect(share(g)).toBeLessThan(0.05); expect(g.fog.open(TOWNS.port)).toBe(true); expect(g.fog.open(TOWNS.wells)).toBe(false); expect(g.fog.charted('circus')).toBe(false);
    go(g, { x: POIS.circus.x + 120, z: POIS.circus.z }); expect(g.fog.charted('circus')).toBe(true); expect(g.state.pois).not.toContain('circus');
    const s = loadGame(JSON.parse(JSON.stringify(g.state)))!, h = make(s); expect(h.fog.charted('circus')).toBe(true); expect(share(h)).toBeCloseTo(share(g), 5);
  });
  it('туман каждой локации свой', () => {
    const s = newGame(1921); s.high = true; const g = make(s), was = share(g); g.cross(g.terrain.gates[0]!); expect(g.terrain.land).toBe('high'); expect(share(g)).toBeLessThan(0.05); go(g, TOWNS.copper); expect(g.fog.open(TOWNS.copper)).toBe(true);
    g.cross(g.terrain.gates[0]!); expect(g.terrain.land).toBe('home'); expect(share(g)).toBeGreaterThanOrEqual(was); expect(g.fog.open(TOWNS.port)).toBe(true);
  });
  it('в сохранении старше тумана открыты большие дороги и места, где были', () => {
    const s = JSON.parse(JSON.stringify(newGame(1921))); delete s.seen; delete s.drove; s.pois = ['lighthouse']; const l = loadGame(s)!; expect(l.drove).toEqual(['home']); const g = make(l);
    expect(g.fog.open(TOWNS.wells)).toBe(true); expect(g.fog.charted('lighthouse')).toBe(true); expect(g.fog.charted('conrad')).toBe(false); expect(share(g)).toBeLessThan(0.6); expect(g.state.drove).toEqual([]);
  });
});

describe('картографы', () => {
  const list = keys(POIS).filter((id) => POIS[id].hid);
  it('по одному в каждой локации, далеко от городов и большой дороги', () => {
    expect(list.map((id) => landAt(POIS[id].x, POIS[id].z)).sort()).toEqual(['high', 'home']);
    for (const id of list) { const s = newGame(1921); s.high = true; const g = make(s); if (landAt(POIS[id].x, POIS[id].z) === 'high') g.cross(g.terrain.gates[0]!); const T = g.terrain, P = POIS[id];
      for (const t of T.towns) expect(dist2(TOWNS[t], P)).toBeGreaterThan(500); for (const r of T.roads) if (r.id === 'main') for (const p of r.pts) expect(dist2(p, P)).toBeGreaterThan(300);
      for (const b of keys(BOSSES)) if (BOSSES[b].home) expect(dist2({ x: BOSSES[b].home![0]!, z: BOSSES[b].home![1]! }, P), `${id} у лежбища ${b}`).toBeGreaterThan(400);
      expect(T.props.filter((p) => p.kind === 'survey').length, id).toBeGreaterThan(5); expect(T.nearestRoad(P.x, P.z)!.d).toBeLessThan(40);
      // На карте его нет, даже если проехать рядом или купить карту. Груз к нему тоже не возят.
      go(g, { x: P.x + 60, z: P.z }); g.fog.all(); expect(g.fog.charted(id)).toBe(false); g.quests.visit(id); expect(g.fog.charted(id)).toBe(true); }
    const s = newGame(1921); s.level = 9; s.high = true; for (const t of keys(TOWNS)) for (let i = 0; i < 80; i++) for (const c of makeOffers(s, t, new Rng(i))) expect(list).not.toContain(c.via as PoiId);
  });
  it('карта открывает всю землю, но не имена мест', () => {
    const g = make(), s = g.state; s.money = 50; g.quests.visit('conrad'); const buy = () => g.dialog!.options.findIndex((o) => o.label.startsWith('Купить карту')); expect(g.dialog!.options[buy()]!.disabled).toBe(true);
    s.money = 200; g.dialog = null; g.mode = 'drive'; g.quests.visit('conrad'); g.answer(buy()); expect(s.money).toBe(80); expect(g.fog.full).toBe(true); expect(g.fog.charted('mine')).toBe(true); expect(s.pois).toEqual(['conrad']); expect(g.dialog).not.toBeNull(); expect(buy()).toBe(-1);
    const ask = g.dialog!.options.findIndex((o) => o.label === POIS.conrad.asks![1]![0]); g.answer(ask); expect(g.dialog!.text).toContain('Инес');
  });
});
