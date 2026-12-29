/** Трава и полевые цветы вокруг камеры. Участки по 16 м заводятся на ходу и забываются позади, поэтому луг густой, а памяти занимает мало. */
import * as THREE from 'three';
import { Rng } from '../sim/rng';
import { yard, type P2, type Terrain } from '../sim/terrain';
import { smooth } from '../sim/math';
import { CANOPY, ORDER } from './surface';
import { oilify } from './oil';
import { COLS, L, LEAF_GLSL, LEAVES, ROWS } from './sprigs';

/** Сторона участка, пучков на участок при полной густоте, дальность в метрах, чисел на пучок. */
const TILE = 16, FULL = 440, REACH = 120, NODE = 4, W = 12, MOST = 32000;
interface Tile { x: number; z: number; y: number; n: number; data: Float32Array; /** Докуда виден каждый пучок, по убыванию. */ fade: Float32Array }
type Paint = (x: number, z: number, out: THREE.Color) => number;

/** Пучок: три скрещённые картинки. */
function star(): THREE.InstancedBufferGeometry {
  const pos: number[] = []; for (let i = 0; i < 3; i++) { const a = i * 1.047, c = Math.cos(a) / 2, s = Math.sin(a) / 2, o = (i - 1) * 0.16; for (const [u, y] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]] as const) pos.push(c * u - s * o * 2, y, s * u + c * o * 2, u); }
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.InterleavedBuffer(new Float32Array(pos), 4); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('across', new THREE.InterleavedBufferAttribute(b, 1, 3)); return g;
}
/** Точки улицы через каждые полтора метра. */
const along = (l: P2[]) => l.flatMap((p, i) => { const q = l[i + 1]; if (!q) return [p]; const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 1.5)); return Array.from({ length: n }, (_, k) => ({ x: p.x + ((q.x - p.x) * k) / n, z: p.z + ((q.z - p.z) * k) / n })); });
const REACHED = { value: 1 };
const lawn = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaToCoverage: true });
lawn.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, LEAVES, { car: CANOPY.car, reached: REACHED });
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float across; attribute vec4 spot, tint, form; uniform float wind, reached; uniform vec3 car; varying vec2 vLeaf; varying vec3 vTint;')
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
    // Вдали пучок плавно уходит в землю, под машиной игрока трава примята.
    .replace('#include <begin_vertex>', `float far = distance(spot.xz, cameraPosition.xz) / reached, grown = 1. - smoothstep(form.z * .78, form.z, far); vec2 off = spot.xz - car.xz; grown *= mix(.25, 1., smoothstep(1.4, 2.6, length(off)));
float c = cos(spot.w), n = sin(spot.w), at = wind * 1.7 + spot.x * .21 + spot.z * .17; vec3 q = vec3(position.x * c - position.z * n, position.y, position.x * n + position.z * c) * vec3(form.x, form.y * grown, form.x);
// Дальше 45 м хватает двух картинок из трёх: третья сжимается в точку.
if (gl_VertexID > 11 && far > 45.) q = vec3(0.);
vec3 transformed = spot.xyz + q + vec3(sin(at) + sin(at * 2.3) * .4, 0., cos(at * .8)) * q.y * position.y * .11;
float cell = tint.w; vLeaf = vec2((mod(cell, ${COLS}.) + .5 + across * .494) / ${COLS}., (${ROWS - 1}. - floor(cell / ${COLS}.) + .004 + position.y * .99) / ${ROWS}.); vTint = tint.rgb * mix(.72, form.w, position.y);`);
  oilify(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vLeaf; varying vec3 vTint;\n${LEAF_GLSL}`)
    .replace('#include <color_fragment>', 'vec4 leafage = sprig(vLeaf, vTint); if (leafage.a < .3) discard; /* Цветы это фон: красный мак не должен спорить с врагом и добычей. */ gForce = .15; leafage.rgb = mix(leafage.rgb, vTint, .34); diffuseColor = vec4(mix(vec3(dot(leafage.rgb, vec3(.3, .55, .15))), leafage.rgb, .88), clamp((leafage.a - .5) / max(fwidth(leafage.a), 1e-3) + .5, 0., 1.)); diffuseColor.rgb = leafy(diffuseColor.rgb); gLeaf = .45;')
    .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);');
};
lawn.customProgramCacheKey = () => 'lawn';

export class Meadow {
  /** Дальность в метрах и доля пучков: задаёт ступень качества. */ range = REACH; thin = 1;
  private tiles = new Map<number, Tile | null>(); private mesh: THREE.Mesh; private geo = star(); private buf = new THREE.InstancedInterleavedBuffer(new Float32Array(MOST * W), W); private last = { x: 1e9, z: 0, key: 0 };
  private frustum = new THREE.Frustum(); private m = new THREE.Matrix4(); private ball = new THREE.Sphere(new THREE.Vector3(), 13); private streets = new Map<number, { x: number; z: number; w: number }[]>();
  constructor(private t: Terrain, root: THREE.Group, /** Цвет земли в точке, возвращает долю травы. */ private paint: Paint) {
    this.buf.setUsage(THREE.DynamicDrawUsage); (['spot', 'tint', 'form'] as const).forEach((n, i) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4))); this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, lawn); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = ORDER.lawn; root.add(this.mesh);
    for (const w of t.ways) for (const p of along(w.pts)) for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const k = this.key(Math.floor(p.x / TILE) + a, Math.floor(p.z / TILE) + b), l = this.streets.get(k), s = { x: p.x, z: p.z, w: w.w / 2 + 0.9 }; if (l) l.push(s); else this.streets.set(k, [s]); }
  }
  private key(i: number, j: number) { return (i + 4096) * 8192 + j + 4096; }
  /** Сажает участок. Цвет и густоту берём в узлах через 4 м, между ними смешиваем. */
  private grow(i: number, j: number): Tile | null {
    const t = this.t, x0 = i * TILE, z0 = j * TILE; if (t.outside(x0 + TILE / 2, z0 + TILE / 2)) return null;
    const n = TILE / NODE + 1, col: number[] = [], thick: number[] = [], c = new THREE.Color(); let any = 0; for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const k = this.paint(x0 + a * NODE, z0 + b * NODE, c); any = Math.max(any, k); thick.push(k); col.push(c.r, c.g, c.b); }
    if (any < 0.05) return null; const r = new Rng((i * 7349 + j * 9151) >>> 0), high = t.land === 'high', streets = this.streets.get(this.key(i, j)), camp = t.bases.find((q) => Math.hypot(q.x - x0, q.z - z0) < yard(q) + TILE), list: { fade: number; v: number[] }[] = [];
    for (let q = 0; q < FULL; q++) {
      const u = r.next(), w = r.next(), x = x0 + u * TILE, z = z0 + w * TILE, luck = r.next(), gx = u * (n - 1), gz = w * (n - 1), a = Math.min(n - 2, gx | 0), b = Math.min(n - 2, gz | 0), fx = gx - a, fz = gz - b, at = b * n + a, mix = (f: (k: number) => number) => (f(at) * (1 - fx) + f(at + 1) * fx) * (1 - fz) + (f(at + n) * (1 - fx) + f(at + n + 1) * fx) * fz;
      const far = 26 + (REACH - 26) * r.next() ** 1.7, turn = r.range(0, 6.28), size = r.range(0.8, 1.25), pick = r.next(), light = r.range(0.86, 1.14);
      if (luck > mix((k) => thick[k]!)) continue; const s = t.surface(x, z); if (s !== 'grass' && s !== 'mud') continue; if (streets?.some((p) => Math.hypot(p.x - x, p.z - z) < p.w)) continue; if (camp && Math.hypot(camp.x - x, camp.z - z) < yard(camp) * 0.8 && luck > 0.12) continue;
      // Высокая трава и цветы растут полянами, а не поштучно.
      const tall = t.noise(x / 38, z / 38 + 60), red = t.noise(x / 27 + 70, z / 27), blue = t.noise(x / 31, z / 31 - 140), lawnish = !!streets, bloom = !high && !lawnish;
      const cell = bloom && pick < (red > 0.36 ? 0.07 : 0.006) ? L.poppy : bloom && pick > (blue > 0.36 ? 0.87 : 0.994) ? L.bell : !lawnish && r.next() < smooth(-0.15, 0.45, tall) * 0.7 + (high ? 0.2 : 0) ? L.seed : L.grass;
      const h = (lawnish ? 0.28 : cell === L.grass ? 0.5 + smooth(-0.2, 0.5, tall) * 0.22 : cell === L.seed ? 0.92 : 0.78) * size, rgb = (o: number) => mix((k) => col[k * 3 + o]!) * light;
      list.push({ fade: cell === L.grass ? far : Math.min(REACH, far + 14), v: [x, t.height(x, z) - 0.04, z, turn, rgb(0), rgb(1), rgb(2), cell, (lawnish ? 0.9 : 1.15) * size, h, 0, r.range(0.86, 1.08)] });
    }
    if (!list.length) return null; list.sort((a, b) => b.fade - a.fade); const data = new Float32Array(list.length * W), fade = new Float32Array(list.length); list.forEach((p, k) => { p.v[10] = p.fade; data.set(p.v, k * W); fade[k] = p.fade; });
    return { x: x0 + TILE / 2, z: z0 + TILE / 2, y: t.height(x0 + TILE / 2, z0 + TILE / 2), n: list.length, data, fade };
  }
  step(cam: THREE.PerspectiveCamera, time: number) {
    LEAVES.wind.value = time; const { x, z } = cam.position, k = this.range / REACH; REACHED.value = k || 1; this.mesh.visible = this.range > 0; if (!this.range) return;
    const i0 = Math.floor(x / TILE), j0 = Math.floor(z / TILE), R = Math.ceil(this.range / TILE), leap = Math.hypot(this.last.x - x, this.last.z - z) > 60; let spare = leap ? 1e9 : 1, key = 0; const pick: [Tile, number][] = [];
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) {
      const d = Math.max(0, Math.hypot((i0 + a + 0.5) * TILE - x, (j0 + b + 0.5) * TILE - z) - 12); if (d > this.range) continue; const id = this.key(i0 + a, j0 + b); let t = this.tiles.get(id);
      if (t === undefined) { if (spare-- <= 0) continue; t = this.grow(i0 + a, j0 + b); this.tiles.set(id, t); } if (!t) continue;
      this.ball.center.set(t.x, t.y + 1, t.z); if (this.frustum.intersectsSphere(this.ball)) { pick.push([t, d]); key = (key * 31 + id) | 0; }
    }
    if (this.tiles.size > 900) for (const id of this.tiles.keys()) { const i = Math.floor(id / 8192) - 4096, j = (id % 8192) - 4096; if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) > R + 3) this.tiles.delete(id); }
    // Список обновляем, когда сменились участки в кадре или камера отъехала, а не каждый кадр.
    if (key === this.last.key && Math.hypot(this.last.x - x, this.last.z - z) < 4) return; this.last = { x, z, key }; const out = this.buf.array as Float32Array; let o = 0;
    pick.sort((a, b) => a[1] - b[1]); for (const [t, d] of pick) { const near = (d - 4) / k, most = Math.min(Math.ceil(t.n * this.thin), MOST - o); let n = 0, hi = most; while (n < hi) { const m = (n + hi) >> 1; if (t.fade[m]! > near) n = m + 1; else hi = m; } out.set(t.data.subarray(0, n * W), o * W); o += n; }
    this.geo.instanceCount = o; this.buf.clearUpdateRanges(); if (o) this.buf.addUpdateRange(0, o * W); this.buf.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); }
}
