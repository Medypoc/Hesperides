/** Повреждения на машине. Готовых помятых моделей нет: попадание мнёт саму сетку кузова в том месте, куда пришлось, темнит его копотью и сбивает мелкие детали.
 *  Работает на любой кабине, кузове и машине фракции. Каждая вмятина помнит прочность, при которой появилась: починили машину выше этой отметки, вмятина исчезла. */
import * as THREE from 'three';
import type { Vehicle } from '../sim/vehicle';

interface Dent { x: number; y: number; z: number; /** Радиус и глубина в метрах. */ r: number; deep: number; /** Доля прочности сразу после удара. */ hp: number; /** Пробоина от выстрела или общая вмятина от удара. */ shot: boolean }
/** Пробоина: маленькая тёмная точка с мягким полупрозрачным краем, решение по отзыву. Одна форма на все машины. */
const HOLE = (() => {
  const v: number[] = [], c: number[] = [], N = 8, at = (j: number, r: number) => { const f = (j / N) * 6.283; return [Math.cos(f) * r, Math.sin(f) * r, 0.012]; }, put = (p: number[], alpha: number) => { v.push(...p); c.push(0.02, 0.015, 0.012, alpha); };
  const IN = 0.034, OUT = 0.085, A = 0.62;
  for (let i = 0; i < N; i++) { put([0, 0, 0.012], A); put(at(i, IN), A); put(at(i + 1, IN), A); put(at(i, IN), A * 0.55); put(at(i, OUT), 0); put(at(i + 1, OUT), 0); put(at(i, IN), A * 0.55); put(at(i + 1, OUT), 0); put(at(i + 1, IN), A * 0.55); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.computeVertexNormals(); return g;
})();
const HOLED = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
/** Сколько вмятин держим на машине. Дальше самые старые мелкие забываются. */
const MOST = 26;
const SOOT = new THREE.Color(0x17120f), BARE = new THREE.Color(0x8f8a80), rnd = (i: number) => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };

export class Dents {
  private list: Dent[] = []; private pos: Float32Array; private col: Float32Array; /** Детали кузова: с какой вершины по какую. */ private parts: { from: number; to: number; x: number; y: number; z: number; size: number }[] = []; private last = 1; private dirty = false; private wait = 0; private holes: THREE.InstancedMesh;
  constructor(private mesh: THREE.Mesh, private v: Vehicle, private half: [number, number, number]) {
    const g = mesh.geometry; this.pos = (g.getAttribute('position').array as Float32Array).slice(); this.col = (g.getAttribute('color').array as Float32Array).slice();
    const p = this.pos; for (const [from, to] of (g.userData.parts as [number, number][] | undefined) ?? []) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = from; i < to; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, p[i * 3 + k]!); hi[k] = Math.max(hi[k]!, p[i * 3 + k]!); } this.parts.push({ from, to, x: (lo[0]! + hi[0]!) / 2, y: (lo[1]! + hi[1]!) / 2, z: (lo[2]! + hi[2]!) / 2, size: Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) }); }
    this.holes = new THREE.InstancedMesh(HOLE, HOLED, MOST); this.holes.count = 0; this.holes.frustumCulled = false; mesh.add(this.holes);
    this.last = this.share; if (this.last < 0.9) this.guess();
  }
  private get share() { return Math.max(0, Math.min(1, this.v.state.hp / this.v.spec.hp)); }
  /** Побитая машина приехала издалека или из сохранения: где её били, неизвестно, поэтому следы раскладываем сами, каждый раз одинаково. */
  private guess() {
    const n = Math.round((1 - this.last) * 14), [w, h, d] = this.half, salt = this.v.state.kind.length * 5; for (let i = 0; i < n; i++) { const a = rnd(i + salt) * 6.283, k = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); this.list.push({ x: (Math.cos(a) / k) * w, y: (rnd(i + salt + 40) - 0.35) * h * 1.6, z: (Math.sin(a) / k) * d, r: 0.45 + rnd(i + 70) * 0.35, deep: (0.12 + rnd(i + 90) * 0.16) * Math.min(1, 0.35 + (1 - this.last)), hp: 1 - (i + 1) / 14.5, shot: i % 3 > 0 }); } this.dirty = n > 0;
  }
  /** Удар в местной точке машины. power это доля прочности, снятая ударом. */
  hit(at: { x: number; y: number; z: number }, power: number, shot: boolean) {
    // Удар внутри машины выносим на её борт в ту же сторону: мнётся обшивка, а не середина.
    const [w, h, d] = this.half, p = tmp.set(at.x, at.y, at.z); if (Math.hypot(p.x, p.z) < 0.05) p.z = d; const out = Math.max(Math.abs(p.x) / w, Math.abs(p.z) / d); if (out < 0.8) { p.x /= out; p.z /= out; }
    p.set(Math.max(-w * 1.05, Math.min(w * 1.05, p.x)), Math.max(-h, Math.min(h * 1.7, p.y)), Math.max(-d * 1.05, Math.min(d * 1.05, p.z)));
    const near = this.list.find((q) => Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < 0.22); if (near) { near.deep = Math.min(0.34, near.deep + 0.02); near.r = Math.min(1, near.r + 0.03); near.hp = this.share; }
    else { this.list.push({ x: p.x, y: p.y, z: p.z, r: Math.min(1.15, (shot ? 0.34 : 0.7) + power * 1.6), deep: Math.min(0.34, (shot ? 0.08 : 0.2) + power * 1.1), hp: this.share, shot }); if (this.list.length > MOST) this.list.splice(this.list.reduce((b, q, i) => (q.r < this.list[b]!.r ? i : b), 0), 1); }
    this.dirty = true;
  }
  step(dt: number) {
    const s = this.share; if (s > this.last + 0.004) { const n = this.list.length; this.list = this.list.filter((q) => q.hp >= s - 0.001 && s < 0.985); if (n !== this.list.length) this.dirty = true; } this.last = s;
    // Очередь пулемёта не должна пересчитывать кузов каждый кадр.
    this.wait -= dt; if (!this.dirty || this.wait > 0) return; this.wait = 0.12; this.dirty = false; this.bend();
  }
  /** Заново собирает кузов из целого: так вмятины не накапливают ошибок и легко исчезают. */
  private bend() {
    const g = this.mesh.geometry, P = g.getAttribute('position') as THREE.BufferAttribute, K = g.getAttribute('color') as THREE.BufferAttribute, p = P.array as Float32Array, c = K.array as Float32Array; p.set(this.pos); c.set(this.col);
    for (const q of this.list) {
      const R = q.r * (q.shot ? 1.15 : 1.5), len = Math.hypot(q.x, q.z) || 1, ix = -q.x / len, iz = -q.z / len;
      for (let i = 0; i < p.length; i += 3) {
        const dx = this.pos[i]! - q.x, dy = this.pos[i + 1]! - q.y, dz = this.pos[i + 2]! - q.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > R) continue;
        if (d < q.r) { const k = 1 - d / q.r, /* Складки плавные: накладной лист двери мнётся вместе с бортом и не проваливается сквозь него. */ j = Math.sin((this.pos[i]! + this.pos[i + 1]! * 3 + this.pos[i + 2]! * 7) * 1.7) * 0.22, f = q.deep * k * (1 + j); p[i]! += ix * f; p[i + 1]! -= f * 0.35; p[i + 2]! += iz * f; }
        const k = Math.min(1, (1 - d / R) * (q.shot ? 0.9 : 0.8)), t = d < q.r * 0.3 && !q.shot ? BARE : SOOT, m = k * k * (t === BARE ? 0.35 : q.shot ? 0.38 : 0.55); c[i]! += (t.r - c[i]!) * m; c[i + 1]! += (t.g - c[i + 1]!) * m; c[i + 2]! += (t.b - c[i + 2]!) * m;
      }
    }
    // Мелочь рядом с сильным ударом отлетает: фонарь, труба, канистра. Большие листы остаются на месте.
    const worn = 1 - this.last; if (worn > 0.3) this.parts.forEach((s, i) => { if (s.size < 0.95 && s.size > 0.12 && rnd(i + 11) < (worn - 0.3) * 1.1 && this.list.some((q) => Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z) < q.r * 1.5 + 0.2)) for (let k = s.from * 3; k < s.to * 3; k += 3) { p[k] = s.x; p[k + 1] = s.y; p[k + 2] = s.z; } });
    this.pierce(p); P.needsUpdate = K.needsUpdate = true;
  }
  /** Пробоины ложатся на ближайшую грань обшивки, лицом наружу. */
  private pierce(p: Float32Array) {
    let k = 0; for (const q of this.list) {
      if (!q.shot) continue; let best = 0.5, at = -1; for (let i = 0; i < p.length; i += 9) { const x = (p[i]! + p[i + 3]! + p[i + 6]!) / 3 - q.x, y = (p[i + 1]! + p[i + 4]! + p[i + 7]!) / 3 - q.y, z = (p[i + 2]! + p[i + 5]! + p[i + 8]!) / 3 - q.z, d = x * x + y * y + z * z; if (d >= best) continue; a.set(p[i + 3]! - p[i]!, p[i + 4]! - p[i + 1]!, p[i + 5]! - p[i + 2]!).cross(b.set(p[i + 6]! - p[i]!, p[i + 7]! - p[i + 1]!, p[i + 8]! - p[i + 2]!)); if (a.length() < 0.03 || a.x * q.x + a.z * q.z <= 0) continue; best = d; at = i; }
      if (at < 0) continue; a.set(p[at + 3]! - p[at]!, p[at + 4]! - p[at + 1]!, p[at + 5]! - p[at + 2]!).cross(b.set(p[at + 6]! - p[at]!, p[at + 7]! - p[at + 1]!, p[at + 8]! - p[at + 2]!)).normalize(); const s = 0.8 + Math.min(0.5, q.r * 0.5);
      this.holes.setMatrixAt(k++, m4.compose(tmp.set((p[at]! + p[at + 3]! + p[at + 6]!) / 3, (p[at + 1]! + p[at + 4]! + p[at + 7]!) / 3, (p[at + 2]! + p[at + 5]! + p[at + 8]!) / 3), qt.setFromUnitVectors(FRONT, a), b.set(s, s, s)));
    }
    this.holes.count = k; this.holes.instanceMatrix.needsUpdate = true;
  }
  /** Сколько вмятин сейчас видно. */ get count() { return this.list.length; }
}
const tmp = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), FRONT = new THREE.Vector3(0, 0, 1), qt = new THREE.Quaternion(), m4 = new THREE.Matrix4();
