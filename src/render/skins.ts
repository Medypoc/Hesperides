/** Из чего сделана деталь постройки: решаем по её цвету, наклону и размеру. */
import * as THREE from 'three';
import { PAINTS, type House } from '../sim/data';
import { S } from './surface';

type Of = (color: number, slab: boolean, size: THREE.Vector3) => number;
const c = new THREE.Color(), q = { h: 0, s: 0, l: 0 }, read = (color: number) => { c.setHex(color).getHSL(q, THREE.SRGBColorSpace); return q; }, hex = (s: string) => parseInt(s.slice(1), 16);
const lying = (z: THREE.Vector3) => (Math.max(z.x, z.z) > z.y ? S.woodh : S.wood);
const masonry = (color: number) => { const { h, s, l } = read(color); return h < 0.075 && s > 0.24 && l > 0.28 && l < 0.6 ? S.brick : s < 0.17 && l < 0.74 ? S.stone : S.plaster; };
/** Латунь, бронза и медь красят по-разному, поэтому перечислены: у жёлтой краски такой же тон. */
/** Серебристый металл ускорителя блестит так же. */ const SILVER = 0xc6ccce;
const BRASS = new Set([SILVER, 0xb98d3e, 0xd9a94a, 0xa8743a, 0xb07f35, 0x9c7631, 0x8a6a2e, 0x7a5626, 0x8d6a2c, 0xd2a552, 0x6d5220, 0x5d4520, 0xb0603c, 0xb5742c, 0xc27548]);
const RUBBER = new Set([0x23282a, 0x211f1d, 0x2c2a27, 0x23201d]), CLOTH = new Set([0x9b8a66, 0x6d6a4c, 0xc2a56c, 0x6a3a2c, 0x7d4a36, 0xb99a62, 0x7a2a20, 0xa8843a, 0xffffff]), /** Краска, похожая тоном на дерево. */ PRIMER = new Set([0x8a5a42, 0x7a3a28, 0x7c4632, 0x5c291c, 0x6a4236, 0x5e4438, 0x8c6a48, 0x5f8a7c, ...Object.values(PAINTS).flatMap((p) => [hex(p.main), hex(p.dark)])]);
/** Стёкла домов (`LIT`, `PANE` в facades.ts) и лампы фонарей: ночью они светятся. Фар машин здесь нет: их включает игрок. */
const GLOWS = new Set([0xf0cf86, 0x46646a, 0xffe6a0]);
/** Машины, орудия и железные вещи. */
export const gear: Of = (color, _slab, z) => {
  if (GLOWS.has(color)) return S.pane;
  if (BRASS.has(color)) return S.brass; if (RUBBER.has(color)) return S.rubber; if (CLOTH.has(color)) return S.cloth;
  const { h, s, l } = read(color), wide = [z.x, z.y, z.z].sort((a, b) => b - a)[1]!; if (PRIMER.has(color)) return wide > 1.7 ? S.plate : S.paint;
  if (l > 0.68 && s > 0.6) return S.none; if (l > 0.72) return S.plaster; if (l > 0.55 && h > 0.4 && h < 0.6 && s < 0.4) return S.glass;
  if (h > 0.055 && h < 0.115 && s > 0.17 && s < 0.5 && l < 0.6) return lying(z);
  if (l < 0.13) return S.none; if (s < 0.16 && l < 0.7) return wide > 1.7 ? S.plate : S.iron;
  return wide > 1.7 ? S.plate : S.paint;
};
/** Растения: бурое это кора, остальное листва. */
export const flora: Of = (color, slab, z) => { const { h, s } = read(color); return color === 0xc7a877 ? S.wood : h > 0.03 && h < 0.105 && s < 0.5 ? S.bark : h > 0.1 && h < 0.5 ? S.leaves : gear(color, slab, z); };
export const cactus: Of = (color) => { const { h, s } = read(color); return h > 0.15 && h < 0.45 ? S.ribs : s < 0.35 ? S.bark : S.none; };
export const straw: Of = (color) => { const { h, s } = read(color); return h < 0.1 && s < 0.4 ? S.bark : S.grass; };
/** Шатры, флаги, одежда и мешки. */
export const cloth: Of = (color, slab, z) => { const k = gear(color, slab, z); return color === 0xd3a07c ? S.none : k === S.wood || k === S.woodh || k === S.brass || k === S.none ? k : S.cloth; };
/** Постройка без описания: сарай, форт, причал. */
export const guess: Of = (color, slab, z) => masonryOrWood(color, slab, z) || gear(color, slab, z);
const masonryOrWood: Of = (color, slab, z) => {
  if (GLOWS.has(color)) return S.pane;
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
    if (GLOWS.has(color)) return S.pane; if (color === wall) return walls; if (color === top) return flat ? S.plaster : S.tiles; if (color === base) return S.stone;
    if (color === trim) return rough ? lying(z) : S.none; if (color === door) return z.y > 1.6 ? S.wood : S.none;
    if (color === 0x8b857a || color === 0xb8b09d) return S.stone; if (color === 0x9a5a48) return S.brick; return Math.max(z.x, z.y, z.z) > 0.9 && read(color).l < 0.6 ? masonryOrWood(color, slab, z) : S.none;
  };
}
