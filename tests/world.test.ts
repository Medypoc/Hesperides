import { describe, expect, it } from 'vitest';
import { Terrain } from '../src/sim/terrain';
import { CHARS, FACTIONS, POIS, QUESTS, TOWNS, keys } from '../src/sim/data';
import { dist2 } from '../src/sim/math';
const t = new Terrain();
describe('карта', () => {
  it('находок около двадцати, половина видна сразу, каждая доступна', () => {
    const ids = keys(POIS); expect(ids.length).toBe(20); expect(ids.filter((i) => POIS[i].known).length).toBe(10);
    for (const id of ids) { const p = POIS[id], r = t.nearestRoad(p.x, p.z); expect(t.height(p.x, p.z), id).toBeGreaterThan(0.3); expect(t.riverDist(p.x, p.z), id).toBeGreaterThan(25); if (r) expect(r.d, id).toBeGreaterThan(8); for (const o of ids) if (o !== id) expect(dist2(p, POIS[o]), `${id}-${o}`).toBeGreaterThan(60); expect(t.props.some((q) => q.r > 0 && dist2(q, p) < q.r + 2), `${id} загорожено`).toBe(false); }
  });
  it('на дороге ничего не стоит, мосты есть на обеих дорогах', () => {
    expect(t.bridges).toHaveLength(2);
    for (const p of t.props) if (p.r > 0) { const r = t.nearestRoad(p.x, p.z); if (r) expect(r.d, p.kind).toBeGreaterThan(r.road.width / 2 + Math.min(p.r * p.s, 1.2)); }
    for (const r of t.roads) for (let i = 1; i < r.pts.length; i++) expect(Math.abs(t.height(r.pts[i]!.x, r.pts[i]!.z) - t.height(r.pts[i - 1]!.x, r.pts[i - 1]!.z)) / r.step, `${r.id} ${i}`).toBeLessThan(0.35);
    const c: Record<string, number> = {}; for (const p of t.props) c[p.kind] = (c[p.kind] ?? 0) + 1; console.log(JSON.stringify(c), t.props.length, 'поля', t.fields.length);
  });
});
describe('люди и задания', () => {
  it('в каждом городе шесть посетителей и четыре фракции', () => { for (const town of keys(TOWNS)) { const l = keys(CHARS).filter((c) => CHARS[c].town === town); expect(l).toHaveLength(6); expect(new Set(l.map((c) => CHARS[c].faction)).size).toBe(4); } expect(keys(FACTIONS)).toHaveLength(4); });
  it('задания ссылаются на существующих людей и достижимые места', () => {
    expect(keys(QUESTS).filter((q) => QUESTS[q].kind === 'story')).toHaveLength(3); expect(keys(QUESTS)).toHaveLength(8);
    for (const id of keys(QUESTS)) { const Q = QUESTS[id]; expect(CHARS[Q.giver]).toBeTruthy(); expect(!!Q.choices || !!Q.reward).toBe(true); expect(Q.stages.at(-1)!.who).toBeTruthy(); for (const s of Q.stages) { if (s.who) expect(CHARS[s.who]).toBeTruthy(); if (s.x !== undefined && s.type !== 'kill') { expect(t.height(s.x, s.z!)).toBeGreaterThan(0.3); expect(t.props.some((p) => p.r > 0 && dist2(p, { x: s.x!, z: s.z! }) < p.r + 1), `${id} ${s.goal}`).toBe(false); } for (const p of s.points ?? []) expect(t.nearestRoad(p[0]!, p[1]!)?.d ?? 99, String(p)).toBeLessThan(6); } }
  });
});
