/**
 * Уступ: узкая дорога по склону горы. С одной стороны отвесная скала, с другой обрыв.
 * Сетка земли крупная, край обрыва на ней вышел бы пилой, поэтому полотно, скала и обрыв это отдельная лента поверх склона.
 */
import { clamp, lerp, smooth } from './math';
import type { RoadPoint } from './terrain';

export interface LedgePlan {
  /** Точки от дороги до дороги: концы сами становятся на ближайшую дорогу. */ line: number[][]; /** Полуширина полотна и высота полки, метры. */ half: number; top: number; /** Наибольший уклон. */ grade: number;
  /** С какой стороны скала, если ехать от первой точки: 1 слева, -1 справа. */ rock: 1 | -1; /** Высота скалы и глубина обрыва. */ cliff: number; drop: number; /** Площадка наверху: доля пути и полуширина. */ yard: [at: number, half: number];
}
/** Толщина скалы: дальше неё начинается обычный склон. */
const SKIN = 10;
const NEAR = 24;
interface Row { x: number; y: number; z: number; /** Единичный вектор к скале. */ nx: number; nz: number; half: number; /** Насколько дорога уже стала уступом, 0–1. */ k: number; /** Верх скалы у дороги и высота склона за ней. */ wall: number; back: number }

export class Ledge {
  rows: Row[] = []; private cells = new Map<string, number[]>();
  constructor(readonly plan: LedgePlan, readonly pts: RoadPoint[], step: number, wobble: (i: number) => number) {
    const n = pts.length, len = (n - 1) * step;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(n - 1, i + 1)]!, l = Math.hypot(b.x - a.x, b.z - a.z) || 1, s = i * step, k = smooth(45, 120, s) * smooth(45, 120, len - s), yard = 1 - smooth(9, 20, Math.abs(s - plan.yard[0] * len));
      this.rows.push({ ...p, nx: ((b.z - a.z) / l) * plan.rock, nz: (-(b.x - a.x) / l) * plan.rock, half: lerp(plan.half, plan.yard[1], yard), k, wall: p.y + k * (plan.cliff + wobble(i) * 2.6), back: p.y });
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const c = `${Math.floor(p.x / NEAR) + u},${Math.floor(p.z / NEAR) + v}`, list = this.cells.get(c); if (list) list.push(i); else this.cells.set(c, [i]); }
    });
  }
  /** Ближайшее место дороги: s от оси, к скале плюс. Без `all` ищет только рядом. */
  find(x: number, z: number, all = false): { s: number; row: Row } | null {
    const list = all ? this.rows.keys() : this.cells.get(`${Math.floor(x / NEAR)},${Math.floor(z / NEAR)}`); if (!list) return null; let best = 1e9, at = -1, t = 0;
    for (const i of list) {
      const a = this.rows[i]!, b = this.rows[i + 1]; if (!b) continue; const dx = b.x - a.x, dz = b.z - a.z, u = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(a.x + dx * u - x, a.z + dz * u - z);
      if (d < best) { best = d; at = i; t = u; }
    }
    if (at < 0) return null; const a = this.rows[at]!, b = this.rows[at + 1]!, m = (p: keyof Row) => lerp(a[p], b[p], t), row = Object.fromEntries((['x', 'y', 'z', 'nx', 'nz', 'half', 'k', 'wall', 'back'] as const).map((p) => [p, m(p)])) as unknown as Row;
    return { s: best * ((x - row.x) * row.nx + (z - row.z) * row.nz < 0 ? -1 : 1), row };
  }
  /** Высота ленты в точке или null, если здесь обычная земля. */
  height(x: number, z: number): number | null {
    const f = this.find(x, z); if (!f || f.row.k <= 0.001) return null; const { s, row: r } = f, over = s - r.half; if (s < -r.half || over > SKIN) return null;
    return over <= 0 ? r.y : over < 0.8 ? lerp(r.y, r.wall, over / 0.8) : lerp(r.wall, r.back, (over - 0.8) / (SKIN - 0.8));
  }
  /** Лежит ли точка на полотне. */
  on(x: number, z: number, spare = 0): boolean { const f = this.find(x, z); return !!f && f.row.k > 0.15 && Math.abs(f.s) < f.row.half - spare; }
  /** Во что превращается склон вокруг дороги: под лентой он ниже неё, у обрыва уходит вниз, за скалой поднимается. */
  shape(x: number, z: number, h: number): number {
    const f = this.find(x, z, true)!, { s, row: r } = f, P = this.plan, off = Math.abs(s) - r.half; if (off > 62) return h;
    const flat = lerp(r.y, h, smooth(4, Math.min(60, 24 + Math.abs(h - r.y) * 2.4), off)); if (r.k <= 0) return flat;
    const under = r.y - 2.6 * r.k, low = Math.min(h, r.y - P.drop), high = Math.max(h, r.y + P.cliff * 1.25);
    const cut = s < 0 ? lerp(under, lerp(low, h, smooth(24, 60, off)), smooth(-r.half, 7, off)) : off < SKIN - 0.5 ? under : lerp(high, h, smooth(16, 60, off));
    return lerp(flat, cut, r.k);
  }
  /** Склон готов: скала сходится с ним сзади. */
  settle(ground: (x: number, z: number) => number) { for (const r of this.rows) r.back = lerp(r.y, Math.max(ground(r.x + r.nx * (r.half + SKIN), r.z + r.nz * (r.half + SKIN)), r.y - 1), Math.min(1, r.k * 4)); }
  /** Лента для столкновений и рисунка: ряды по шесть точек от подножия обрыва до склона за скалой. */
  strip(ground: (x: number, z: number) => number): { rows: number[][][] } {
    const rows: number[][][] = []; for (const r of this.rows) { if (r.k <= 0) continue; const P = (s: number, y: number) => [r.x + r.nx * s, y, r.z + r.nz * s], foot = -r.half - 1.6 * r.k, far = r.half + SKIN;
      rows.push([P(foot, Math.min(r.y - 0.4, ground(r.x + r.nx * foot, r.z + r.nz * foot)) - 3), P(-r.half, r.y), P(r.half, r.y), P(r.half + 0.8, r.wall), P(far, r.back), P(far + 1.5, r.back - 4)]); }
    return { rows };
  }
}
