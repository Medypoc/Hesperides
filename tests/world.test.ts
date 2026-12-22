import { describe, expect, it } from 'vitest';
import { Terrain } from '../src/sim/terrain';
import { CHARS, FACTIONS, POIS, QUESTS, TOWNS, isPlace, keys, type Who } from '../src/sim/data';
import { dist2 } from '../src/sim/math';
import { bandAt, dangerAt } from '../src/sim/danger';
const t = new Terrain();
describe('карта', () => {
  it('восемь мест, каждое доступно и у каждого есть хозяин', () => {
    const ids = keys(POIS); expect(ids.length).toBe(8); for (const i of ids) { expect(POIS[i].who).toBeTruthy(); expect(keys(QUESTS).some((q) => QUESTS[q].giver === i), `${i}: нет своего дела`).toBe(true); }
    for (const id of ids) { const p = POIS[id], r = t.nearestRoad(p.x, p.z); expect(t.height(p.x, p.z), id).toBeGreaterThan(0.3); expect(t.riverDist(p.x, p.z), id).toBeGreaterThan(25); if (r) expect(r.d, id).toBeGreaterThan(8); for (const o of ids) if (o !== id) expect(dist2(p, POIS[o]), `${id}-${o}`).toBeGreaterThan(60); expect(t.props.some((q) => q.r > 0 && dist2(q, p) < q.r + 2), `${id} загорожено`).toBe(false); }
  });
  it('на дороге ничего не стоит, мостов четыре', () => {
    expect(t.bridges).toHaveLength(4);
    for (const p of t.props) if (p.r > 0) { const r = t.nearestRoad(p.x, p.z); if (r) expect(r.d, p.kind).toBeGreaterThan(r.road.width / 2 + Math.min(p.r * p.s, 1.2)); }
    for (const r of t.roads) for (let i = 1; i < r.pts.length; i++) expect(Math.abs(t.height(r.pts[i]!.x, r.pts[i]!.z) - t.height(r.pts[i - 1]!.x, r.pts[i - 1]!.z)) / r.step, `${r.id} ${i}`).toBeLessThan(0.35);
    const c: Record<string, number> = {}; for (const p of t.props) c[p.kind] = (c[p.kind] ?? 0) + 1; console.log(JSON.stringify(c), t.props.length, 'поля', t.fields.length);
  });
});
describe('логова', () => {
  it('стоят вдоль дорог в стороне, вдали от городов и мест', () => {
    console.log('логова', t.bases.length, t.bases.map((b) => `${b.kind}:${Math.round(b.x)},${Math.round(b.z)}`).join(' ')); expect(t.bases.length).toBeGreaterThan(12);
    const forts = t.bases.filter((b) => b.kind === 'fort'); expect(forts.map((b) => b.fort).sort()).toEqual([0, 1, 2, 3, 4]); for (const a of forts) for (const b of forts) if (a !== b) expect(dist2(a, b)).toBeGreaterThan(450);
    for (const b of t.bases) { const r = t.nearestRoad(b.x, b.z); if (r && b !== t.bases[0]) expect(r.d).toBeGreaterThan(20); for (const id of keys(TOWNS)) expect(dist2(TOWNS[id], b)).toBeGreaterThan(280); for (const id of keys(POIS)) expect(dist2(POIS[id], b), id).toBeGreaterThan(80); }
  });
});
describe('опасность', () => {
  it('растёт от Порт-Мёрси, на большой дороге на ступень ниже', () => {
    expect(bandAt(TOWNS.port.x, TOWNS.port.z)).toBe(0); expect(bandAt(1400, -1400)).toBe(3);
    for (const p of t.roads[0]!.pts) expect(dangerAt(t, p.x, p.z)).toBe(Math.max(0, bandAt(p.x, p.z) - 1));
  });
});
describe('люди и задания', () => {
  it('в каждом городе шесть посетителей и четыре фракции', () => { for (const town of keys(TOWNS)) { const l = keys(CHARS).filter((c) => CHARS[c].town === town); expect(l).toHaveLength(6); expect(new Set(l.map((c) => CHARS[c].faction)).size).toBe(4); } expect(keys(FACTIONS)).toHaveLength(4); });
  it('задания ссылаются на существующих людей и достижимые места', () => {
    expect(keys(QUESTS).filter((q) => QUESTS[q].kind === 'story')).toHaveLength(7); for (const h of ['doe', 'marta', 'osip', 'ruth']) expect(keys(QUESTS).filter((q) => QUESTS[q].kind === 'branch' && QUESTS[q].giver === h), h).toHaveLength(3);
    for (const id of keys(QUESTS)) { const Q = QUESTS[id]; const known = (w: Who) => (isPlace(w) ? !!POIS[w] : !!CHARS[w]); expect(known(Q.giver)).toBe(true); expect(!!Q.choices || !!Q.reward || !!Q.stages.at(-1)!.choices, id).toBe(true); for (const s of Q.stages) { if (s.who) expect(known(s.who)).toBe(true); if (s.x !== undefined && s.type !== 'kill') { expect(t.height(s.x, s.z!)).toBeGreaterThan(0.3); expect(t.props.some((p) => p.r > 0 && dist2(p, { x: s.x!, z: s.z! }) < p.r + 1), `${id} ${s.goal}`).toBe(false); } for (const p of s.points ?? []) { if (Q.kind === 'side') expect(t.nearestRoad(p[0]!, p[1]!)?.d ?? 99, String(p)).toBeLessThan(6); expect(t.height(p[0]!, p[1]!), String(p)).toBeGreaterThan(0.3); expect(t.props.some((k) => k.r > 1.5 && dist2(k, { x: p[0]!, z: p[1]! }) < k.r * k.s), `${id} ${p}`).toBe(false); } } }
  });
});
