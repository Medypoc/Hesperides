import { describe, expect, it } from 'vitest';
import { Terrain } from '../src/sim/terrain';
import { CHARS, FACTIONS, POIS, QUESTS, TOWNS, isPlace, keys, type Who } from '../src/sim/data';
import { dist2 } from '../src/sim/math';
import { LANDS, gateOf, landAt } from '../src/sim/lands';
const LAND = { home: new Terrain(), high: new Terrain(1921, 'high') }, at = (x: number, z: number) => LAND[landAt(x, z)];
describe('карта', () => {
  it('двадцать два места, каждое доступно и у каждого есть хозяин', () => {
    const ids = keys(POIS); expect(ids.length).toBe(24); for (const i of ids) { if (!POIS[i].who) continue; expect(POIS[i].who).toBeTruthy(); expect(!!POIS[i].map || keys(QUESTS).some((q) => QUESTS[q].giver === i || QUESTS[q].stages.some((k) => k.who === i)), `${i}: нет своего дела`).toBe(true); }
    for (const id of ids) { const p = POIS[id], t = at(p.x, p.z), r = t.nearestRoad(p.x, p.z); expect(t.height(p.x, p.z), id).toBeGreaterThan(0.3); expect(t.riverDist(p.x, p.z), id).toBeGreaterThan(25); if (r) expect(r.d, id).toBeGreaterThan(8); for (const o of ids) if (o !== id) expect(dist2(p, POIS[o]), `${id}-${o}`).toBeGreaterThan(60); expect(t.props.some((q) => q.r > 0 && dist2(q, p) < q.r + 2), `${id} загорожено`).toBe(false); }
  });
  it.each(['home', 'high'] as const)('на дороге ничего не стоит, мосты на месте: %s', (land) => {
    const t = LAND[land]; expect(t.bridges).toHaveLength(4);
    for (const p of t.props) if (p.r > 0) { const r = t.nearestRoad(p.x, p.z); if (r) expect(r.d, `${p.kind} ${Math.round(p.x)},${Math.round(p.z)}`).toBeGreaterThan(r.road.width / 2 + Math.min(p.r * p.s, 1.2)); }
    for (const r of t.roads) for (let i = 1; i < r.pts.length; i++) if (t.gates.every((g) => dist2(g, r.pts[i]!) > 12 && Math.abs(r.pts[i]!.x - t.cx) < Math.abs(g.x - t.cx))) expect(Math.abs(t.height(r.pts[i]!.x, r.pts[i]!.z) - t.height(r.pts[i - 1]!.x, r.pts[i - 1]!.z)) / r.step, `${r.id} ${i}`).toBeLessThan(0.35);
    const c: Record<string, number> = {}; for (const p of t.props) c[p.kind] = (c[p.kind] ?? 0) + 1; console.log(JSON.stringify(c), t.props.length, 'поля', t.fields.length);
  });
});
describe('переход', () => {
  it('площадь нагорья вдвое меньше исходной (5376 м по стороне), тоннели ведут друг в друга, к каждому есть дорога', () => {
    const area = (k: 'home' | 'high') => LAND[k].size ** 2; expect(area('high') / 5376 ** 2).toBeGreaterThan(0.45); expect(area('high') / 5376 ** 2).toBeLessThan(0.55);
    for (const k of ['home', 'high'] as const) for (const g of LAND[k].gates) { expect(LANDS[g.to].gates.some((o) => o.id === g.id && o.to === k)).toBe(true); expect(landAt(gateOf(g.to, g.id).x, gateOf(g.to, g.id).z)).toBe(g.to); expect(LAND[k].nearestRoad(g.x, g.z)?.d ?? 99, `${k} ${g.id}`).toBeLessThan(6); }
  });
  it('между любыми городами есть две разные дороги', () => {
    // Граф дорог: концы, которые сходятся ближе десяти метров, это один перекрёсток.
    for (const k of ['home', 'high'] as const) {
      const t = LAND[k], big = t.roads.filter((r) => r.id !== 'dirt'), nodes: { x: number; z: number }[] = [], node = (p: { x: number; z: number }) => { let i = nodes.findIndex((q) => dist2(q, p) < 14); if (i < 0) { nodes.push(p); i = nodes.length - 1; } return i; };
      const ends = big.flatMap((r) => [r.pts[0]!, r.pts.at(-1)!]), edges: [number, number][] = [];
      for (const r of big) { let from = node(r.pts[0]!); r.pts.forEach((p, i) => { if (i < 5) return; const e = ends.find((q) => dist2(q, p) < 5); if (!e) return; const n = node(e); if (n !== from) { edges.push([from, n]); from = n; } }); }
      const flow = (a: number, b: number) => { const used = new Set<string>(); let f = 0; for (;;) { const prev = new Map<number, [number, string]>([[a, [-1, '']]]), q = [a]; while (q.length && !prev.has(b)) { const u = q.shift()!; edges.forEach(([m, n], i) => { for (const [x, y, id, back] of [[m, n, `${i}+`, `${i}-`], [n, m, `${i}-`, `${i}+`]] as const) if (x === u && !prev.has(y) && !used.has(id)) { prev.set(y, [u, id]); void back; q.push(y); } }); } if (!prev.has(b)) return f; f++; for (let v = b; v !== a; v = prev.get(v)![0]) used.add(prev.get(v)![1]); } };
      for (const a of t.towns) for (const b of t.towns) if (a < b) expect(flow(node(TOWNS[a]), node(TOWNS[b])), `${a}-${b}`).toBeGreaterThan(1);
    }
  });
});
describe('логова', () => {
  it.each(['home', 'high'] as const)('стоят вдоль дорог в стороне, вдали от городов и мест: %s', (land) => {
    const t = LAND[land];
    console.log('логова', t.bases.length, t.bases.map((b) => `${b.kind}:${Math.round(b.x)},${Math.round(b.z)}`).join(' ')); expect(t.bases.length).toBeGreaterThan(land === 'home' ? 7 : 12);
    const forts = t.bases.filter((b) => b.kind === 'fort'); expect(forts.map((b) => b.fort).sort()).toEqual(land === 'home' ? [0, 1, 2, 3, 4] : [5, 6, 7]); for (const a of forts) for (const b of forts) if (a !== b) expect(dist2(a, b)).toBeGreaterThan(450);
    for (const b of t.bases) { expect(t.nearestRoad(b.x, b.z, true)).toBeNull(); for (const id of keys(TOWNS)) expect(dist2(TOWNS[id], b)).toBeGreaterThan(280); for (const id of keys(POIS)) expect(dist2(POIS[id], b), id).toBeGreaterThan(80); }
  });
});
describe('люди и задания', () => {
  it('в каждом городе шесть посетителей и четыре фракции', () => { for (const town of keys(TOWNS)) { const l = keys(CHARS).filter((c) => CHARS[c].town === town && !CHARS[c].come?.if); expect(l).toHaveLength(6); expect(new Set(l.map((c) => CHARS[c].faction)).size).toBe(4); } expect(keys(FACTIONS)).toHaveLength(4); });
  it('задания ссылаются на существующих людей и достижимые места', () => {
    expect(keys(QUESTS).filter((q) => QUESTS[q].kind === 'story')).toHaveLength(10); for (const h of ['doe', 'marta', 'osip', 'ruth']) expect(keys(QUESTS).filter((q) => QUESTS[q].kind === 'branch' && QUESTS[q].giver === h), h).toHaveLength(3);
    for (const id of keys(QUESTS)) { const Q = QUESTS[id]; const known = (w: Who) => (isPlace(w) ? !!POIS[w] : !!CHARS[w]); expect(known(Q.giver)).toBe(true); expect(!!Q.choices || !!Q.reward || !!Q.stages.at(-1)!.choices || !!Q.stages.at(-1)!.people?.every((p) => p.choices && known(p.who)), id).toBe(true); expect(Q.kind === 'story', id).toBe(!!Q.lvl); for (const s of Q.stages) { if (s.who) expect(known(s.who)).toBe(true); if (s.x !== undefined && s.type !== 'kill') { const t = at(s.x, s.z!); expect(t.height(s.x, s.z!)).toBeGreaterThan(0.3); expect(t.props.some((p) => p.r > 0 && dist2(p, { x: s.x!, z: s.z! }) < p.r + 1), `${id} ${s.goal}`).toBe(false); } for (const p of s.points ?? []) { const t = at(p[0]!, p[1]!); if (Q.kind === 'side') expect(t.nearestRoad(p[0]!, p[1]!)?.d ?? 99, String(p)).toBeLessThan(6); expect(t.height(p[0]!, p[1]!), String(p)).toBeGreaterThan(0.3); expect(t.props.some((k) => k.r > 1.5 && dist2(k, { x: p[0]!, z: p[1]! }) < k.r * k.s), `${id} ${p}`).toBe(false); } } }
  });
});
