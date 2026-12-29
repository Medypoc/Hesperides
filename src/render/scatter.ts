/** Россыпь одинаковых предметов. На видеокарту уходят только те, что рядом или в кадре, вдали модель проще. */
import { flagShade } from './surface';
import * as THREE from 'three';
import type { Terrain } from '../sim/terrain';

const STEP = 64, MOST = 84, /** Ближе этого тень видна, даже если сам предмет за спиной. */ CLOSE = 110;
/** Сетка клеток для той локации, которую сейчас строят и показывают. */
let SIDE = 48, X0 = 0, Z0 = 0;
export const frame = (t: Terrain) => { SIDE = Math.ceil(t.size / STEP); X0 = t.x0; Z0 = t.z0; };
export interface Spot { x: number; z: number }

/** Общая для всех россыпей сетка: расстояние до каждой клетки и попала ли она в кадр. Считается один раз за кадр. */
export class Eyes {
  readonly dist = new Float32Array(SIDE * SIDE); readonly seen = new Uint8Array(SIDE * SIDE); sight = 780; shadows = true;
  private frustum = new THREE.Frustum(); private m = new THREE.Matrix4(); private ball = new THREE.Sphere(new THREE.Vector3(), 62);
  constructor(private height: (x: number, z: number) => number) {}
  look(cam: THREE.PerspectiveCamera, x: number, z: number) {
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (let j = 0, k = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, k++) {
      const cx = (i + 0.5) * STEP + X0, cz = (j + 0.5) * STEP + Z0, d = Math.max(0, Math.hypot(cx - x, cz - z) - STEP * 0.7); this.dist[k] = d;
      if (d > this.sight) { this.seen[k] = 0; continue; }
      this.ball.center.set(cx, this.height(cx, cz) + 6, cz); this.seen[k] = this.frustum.intersectsSphere(this.ball) ? 1 : 0;
    }
  }
  static cell(x: number, z: number) { const f = (v: number) => Math.min(SIDE - 1, Math.max(0, Math.floor(v / STEP))); return f(z - Z0) * SIDE + f(x - X0); }
}

export interface Style { /** Видно не дальше, метры. */ range?: number; /** Простая модель для дальних. */ far?: THREE.BufferGeometry; /** С какого расстояния она включается. */ swap?: number; shadow?: boolean }

export class Scatter {
  range: number; /** Доля показанных. */ thin = 1; swap: number; private shadow: boolean;
  private cells: [cell: number, from: number, count: number][] = []; private mats: Float32Array; private cols: Float32Array; private near: THREE.InstancedMesh; private far: THREE.InstancedMesh; private keys = [NaN, NaN]; private at: Int32Array;
  constructor(root: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, list: Spot[], put: (i: number, m: THREE.Matrix4, c: THREE.Color) => void, o: Style = {}) {
    const n = list.length, order = list.map((p, i) => [Eyes.cell(p.x, p.z), i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]), m = new THREE.Matrix4(), c = new THREE.Color();
    this.at = new Int32Array(n); this.mats = new Float32Array(n * 16); this.cols = new Float32Array(n * 3); this.range = o.range ?? 1e4; this.swap = o.swap ?? 100; this.shadow = o.shadow ?? true;
    order.forEach(([cell, i], k) => { this.at[i] = k; put(i, m, c); m.toArray(this.mats, k * 16); c.toArray(this.cols, k * 3); const last = this.cells[this.cells.length - 1]; if (last?.[0] === cell) last[2]++; else this.cells.push([cell, k, 1]); });
    const make = (g: THREE.BufferGeometry, cast: boolean) => { const im = new THREE.InstancedMesh(g, mat, n); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.castShadow = cast; im.renderOrder = mat.userData.order ?? 0; if (cast && mat.userData.depth) im.customDepthMaterial = mat.userData.depth; else if (cast && g.hasAttribute('flap')) im.customDepthMaterial = flagShade; im.receiveShadow = true; im.count = 0; im.visible = false; root.add(im); return im; };
    this.near = make(geo, this.shadow); this.far = make(o.far ?? geo, false);
  }
  dispose() { for (const m of [this.near, this.far]) { m.removeFromParent(); m.dispose(); } }
  /** Сколько места занимает модель вместе с кроной: радиус и высота. */
  bounds(): [r: number, top: number] { const p = this.near.geometry.getAttribute('position'); let r = 0, top = 0; for (let i = 0; i < p.count; i++) { r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); top = Math.max(top, p.getY(i)); } return [r, top]; }
  /** Убирает один предмет: его сломали. */
  hide(i: number) { const k = this.at[i]! * 16; for (let j = 0; j < 12; j++) this.mats[k + j] = 0; this.keys = [NaN, NaN]; }
  /** Ближние держим со всех сторон, иначе пропадут тени от того, что за спиной. Дальние только в кадре. */
  step(e: Eyes) {
    const all = e.shadows && this.shadow, reach = Math.min(this.range, e.sight), pick = [NEAR, FAR]; let a = 0, b = 0, ha = 0, hb = 0;
    for (let k = 0; k < this.cells.length; k++) {
      const c = this.cells[k]![0], d = e.dist[c]!; if (d > reach) continue;
      if (d < this.swap) { if ((all && d < CLOSE) || e.seen[c]) { NEAR[a++] = k; ha = (ha * 31 + k + 1) | 0; } } else if (e.seen[c]) { FAR[b++] = k; hb = (hb * 31 + k + 1) | 0; }
    }
    const t = Math.round(this.thin * 100); ha = ha * 101 + t; hb = hb * 101 + t;
    if (ha !== this.keys[0]) { this.keys[0] = ha; this.fill(this.near, pick[0]!.subarray(0, a), e.dist); }
    if (hb !== this.keys[1]) { this.keys[1] = hb; this.fill(this.far, pick[1]!.subarray(0, b), e.dist); }
  }
  private fill(im: THREE.InstancedMesh, pick: Int32Array, dist: Float32Array) {
    // Ближние первыми: то, что они закрыли, видеокарта пропускает.
    pick.sort((a, b) => dist[this.cells[a]![0]]! - dist[this.cells[b]![0]]!); const m = im.instanceMatrix, c = im.instanceColor!, n = pick.length; let o = 0;
    for (let i = 0; i < n; i++) { const [, from, count] = this.cells[pick[i]!]!, k = this.thin < 1 ? Math.ceil(count * this.thin) : count; m.array.set(this.mats.subarray(from * 16, (from + k) * 16), o * 16); c.array.set(this.cols.subarray(from * 3, (from + k) * 3), o * 3); o += k; }
    im.count = o; im.visible = o > 0; if (!o) return;
    m.clearUpdateRanges(); m.addUpdateRange(0, o * 16); m.needsUpdate = true; c.clearUpdateRanges(); c.addUpdateRange(0, o * 3); c.needsUpdate = true;
  }
}
const NEAR = new Int32Array(MOST * MOST), FAR = new Int32Array(MOST * MOST);
