/** Из чего сделана деталь постройки: решаем по её цвету, наклону и размеру. */
import * as THREE from 'three';
import type { House } from '../sim/data';
import { S } from './surface';

type Of = (color: number, slab: boolean, size: THREE.Vector3) => number;
const c = new THREE.Color(), q = { h: 0, s: 0, l: 0 }, read = (color: number) => { c.setHex(color).getHSL(q, THREE.SRGBColorSpace); return q; }, hex = (s: string) => parseInt(s.slice(1), 16);
const lying = (z: THREE.Vector3) => (Math.max(z.x, z.z) > z.y ? S.woodh : S.wood);
const masonry = (color: number) => { const { h, s, l } = read(color); return h < 0.075 && s > 0.24 && l > 0.28 && l < 0.6 ? S.brick : s < 0.17 && l < 0.74 ? S.stone : S.plaster; };
/** Постройка без описания: сарай, форт, причал. */
export const guess: Of = (color, slab, z) => {
  const { h, s, l } = read(color), wide = Math.max(z.x, z.z);
  if (slab && wide > 3 && Math.min(z.x, z.z) > 1.4 && l < 0.6) return S.tiles;
  if (h > 0.03 && h < 0.13 && s > 0.12 && s < 0.6 && l > 0.13 && l < 0.6) return wide > 3.4 && z.y > 2.2 ? S.siding : lying(z);
  if (wide < 1.6 && z.y < 1.6 && s > 0.17) return S.none;
  return masonry(color) === S.plaster && (l < 0.55 || s > 0.45) ? S.none : l < 0.25 ? S.none : masonry(color);
};
export function houseSkin(h: House): Of {
  const wall = hex(h.wall), top = hex(h.top), trim = hex(h.trim), door = hex(h.door[2]), base = h.base ? hex(h.base) : -1, has = (k: string) => h.x.includes(k), flat = h.roof === 'flat' || h.roof === 'deck' || h.roof === 'dome' || h.roof === 'round';
  const walls = has('siding') ? S.siding : has('timber') || has('beams') ? S.plaster : masonry(wall), rough = has('timber') || read(trim).l < 0.5;
  return (color, slab, z) => {
    if (color === wall) return walls; if (color === top) return flat ? S.plaster : S.tiles; if (color === base) return S.stone;
    if (color === trim) return rough ? lying(z) : S.none; if (color === door) return z.y > 1.6 ? S.wood : S.none;
    if (color === 0x8b857a || color === 0xb8b09d) return S.stone; if (color === 0x9a5a48) return S.brick; return Math.max(z.x, z.y, z.z) > 0.9 && read(color).l < 0.6 ? guess(color, slab, z) : S.none;
  };
}
