import { expect, it } from 'vitest';
import { HOUSES } from '../src/sim/data';
import { facade } from '../src/render/facades';
import { houseSkin } from '../src/render/skins';
import { S } from '../src/render/surface';

it('полукруглое окно ночью горит целиком или не горит совсем', () => {
  let seen = 0;
  for (const h of Object.values(HOUSES).flat()) {
    if (h.win !== 'arch') continue; const g = facade(h).clad(houseSkin(h)).geo(), p = g.getAttribute('position'), m = g.getAttribute('mat'), at = new Map<string, number>();
    // Верхняя точка коробки окна и середина круга лежат рядом: сверяем жребий по нижней половине круга, он внутри коробки.
    const parts: { x: number; y: number; z: number; lot: number; n: number }[] = [];
    for (let i = 0; i < p.count; i++) { const v = i, q = m.getX(v); if (Math.floor(q) !== S.pane) continue; const last = parts.at(-1); if (last && last.lot === q) { last.x += p.getX(v); last.y += p.getY(v); last.z += p.getZ(v); last.n++; } else parts.push({ x: p.getX(v), y: p.getY(v), z: p.getZ(v), lot: q, n: 1 }); }
    for (const a of parts) { const key = [a.x / a.n, a.z / a.n].map((k) => k.toFixed(1)).join(':') + ':' + Math.floor(a.y / a.n / h.f); expect(at.get(key) ?? a.lot, key).toBe(a.lot); at.set(key, a.lot); seen++; }
  }
  expect(seen).toBeGreaterThan(10);
});
