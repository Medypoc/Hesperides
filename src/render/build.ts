/** Сборка низкополигональных моделей: простые тела с заливкой сливаются в одну сетку. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gear } from './skins';
import { LEAF, S, WEAR, hull, flagShade } from './surface';

export const flat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const col = new THREE.Color();
/** Цвет стекла фары. */
export const LENS = 0xffe9a8; /** Глаза «Вайпера» и черепа на «Джаггернауте»: это тоже фары. */ export const AMBER = 0xffb43a, EMBER = 0xff7a2c;

export class Builder {
  private parts: THREE.BufferGeometry[] = []; private hues: { color: number; /** Наклонная плита: скат крыши. */ slab: boolean; leaf?: boolean; /** Полотнище флага: ось, сторона и место древка. */ sail?: { x: number; z: number; o: number } }[] = [];
  private put(g: THREE.BufferGeometry, x: number, y: number, z: number, color: number, rx = 0, ry = 0, rz = 0): this {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    const n = geo.getAttribute('position').count, a = new Float32Array(n * 3);
    // Лёгкий разнобой граней имитирует мазок, а не идеальную заливку.
    for (let i = 0; i < n; i += 3) {
      const k = 0.94 + ((Math.sin(i * 12.9898 + x * 7.1 + z * 3.3) * 43758.5453) % 1) * 0.06;
      col.setHex(color).multiplyScalar(k);
      for (let j = 0; j < 3; j++) { a[(i + j) * 3] = col.r; a[(i + j) * 3 + 1] = col.g; a[(i + j) * 3 + 2] = col.b; }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(geo); this.hues.push({ color, slab: (Math.abs(rx) > 0.1 && Math.abs(rx) < 1.2) || (Math.abs(rz) > 0.1 && Math.abs(rz) < 1.2) }); return this;
  }
  private clothed = false;
  /** Раздаёт деталям поверхности: по цвету детали решаем, из чего она сделана. Слои в surface.ts. Без вызова детали считаются частями машины (`gear`). */
  clad(of: (color: number, slab: boolean, size: THREE.Vector3) => number): this {
    this.clothed = true; const size = new THREE.Vector3(), mid = new THREE.Vector3(), last = new THREE.Vector3(1e9, 0, 0); let lot = 0; this.parts.forEach((g, i) => { g.computeBoundingBox(); g.boundingBox!.getSize(size); const h = this.hues[i]!, a = new Float32Array(g.getAttribute('position').count).fill(h.leaf ? LEAF : of(h.color, h.slab, size) + WEAR * 0.45); /* У окна дробь это жребий: горит оно ночью или нет. */ if (Math.floor(a[0]!) === S.pane) { /* Полукруглый верх окна это отдельная деталь в той же плоскости: жребий у них общий, иначе половина окна горит, половина тёмная. */ g.boundingBox!.getCenter(mid); if (Math.hypot(mid.x - last.x, mid.z - last.z) > 0.02 || Math.abs(mid.y - last.y) > 0.8) lot = ((i * 0.618) % 1) * 0.9; last.copy(mid); a.fill(S.pane + lot); } g.setAttribute('mat', new THREE.BufferAttribute(a, 1)); }); return this;
  }
  /** Мягкий объём для крон: шапка чуть кривая, и свет огибает её, а не ломается по граням. */
  puff(of: number): this { const c = new THREE.Vector3(), v = new THREE.Vector3(); for (const g of this.parts) { if (Math.floor(g.getAttribute('mat').getX(0)) !== of) continue; g.computeBoundingBox(); g.boundingBox!.getCenter(c); const p = g.getAttribute('position'), n = g.getAttribute('normal'); for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)); const k = 1 + Math.sin(v.x * 3.1 + v.z * 1.7) * Math.sin(v.y * 2.3 + v.z * 2.9 + v.x) * 0.13; v.sub(c); p.setXYZ(i, c.x + v.x * k, c.y + v.y * k, c.z + v.z * k); v.normalize().multiplyScalar(1.6); n.setXYZ(i, ...v.add(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i))).normalize().toArray()); } } return this; }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: number, rx = 0, ry = 0, rz = 0) { return this.put(new THREE.BoxGeometry(w, h, d), x, y, z, c, rx, ry, rz); }
  /** Полотнище флага: такой же ящик, как `box`, но его качает ветер. pole это место древка по длинной стороне ящика. */
  sail(w: number, h: number, d: number, x: number, y: number, z: number, c: number, pole: number, rx = 0): this { const X = w > d, n = Math.max(2, Math.ceil(Math.max(w, d) / 0.2)); this.put(new THREE.BoxGeometry(w, h, d, X ? n : 1, 1, X ? 1 : n), x, y, z, c, rx); const s = Math.sign((X ? x : z) - pole); this.hues[this.hues.length - 1]!.sail = { x: X ? s : 0, z: X ? 0 : s, o: pole }; return this; }
  cyl(r1: number, r2: number, h: number, x: number, y: number, z: number, c: number, seg = 8, rx = 0, ry = 0, rz = 0) { return this.put(new THREE.CylinderGeometry(r1, r2, h, seg), x, y, z, c, rx, ry, rz); }
  cone(r: number, h: number, x: number, y: number, z: number, c: number, seg = 6, rx = 0, ry = 0, rz = 0) { return this.put(new THREE.ConeGeometry(r, h, seg), x, y, z, c, rx, ry, rz); }
  ball(r: number, x: number, y: number, z: number, c: number, sx = 1, sy = 1, sz = 1, d = 0) { const g = new THREE.IcosahedronGeometry(r, d); g.scale(sx, sy, sz); return this.put(g, x, y, z, c); }
  /** Валун: шар, обтёсанный крупными неровными гранями. seed меняет форму. */
  boulder(r: number, x: number, y: number, z: number, c: number, sx = 1, sy = 1, sz = 1, seed = 0, ry = 0) {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.getAttribute('position'), v = new THREE.Vector3(), cuts = Array.from({ length: 9 }, (_, i) => { const a = i * 2.4 + seed * 1.7, h = Math.sin(i * 1.9 + seed * 2.3); return new THREE.Vector4(Math.cos(a) * Math.sqrt(1 - h * h), h, Math.sin(a) * Math.sqrt(1 - h * h), 0.66 + (Math.sin(i * 5.1 + seed * 3.7) * 0.5 + 0.5) * 0.24); });
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + Math.sin(v.x * 4.1 + seed) * Math.sin(v.y * 3.3 + v.z * 2.7 + seed) * 0.12); for (const q of cuts) { const d = v.x * q.x + v.y * q.y + v.z * q.z - q.w; if (d > 0) v.set(v.x - q.x * d, v.y - q.y * d, v.z - q.z * d); } p.setXYZ(i, v.x * r * sx, v.y * r * sy, v.z * r * sz); }
    g.computeVertexNormals(); return this.put(g, x, y, z, c, 0, ry);
  }
  /** Прут из точки в точку: ствол, ветка, побег. Торцы открыты, их не видно. */
  rod(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, c: number, seg = 5) { const d = b.clone().sub(a), l = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l))), m = a.clone().add(b).multiplyScalar(0.5); return this.put(new THREE.CylinderGeometry(r1, r0, l * 1.04, seg, 1, true), m.x, m.y, m.z, c, e.x, e.y, e.z); }
  /** Веточка с прозрачным фоном: растёт из точки at вдоль up, ширина по side. cell это клетка картинки в sprigs.ts, bend клонит конец вниз. */
  card(cell: number, at: THREE.Vector3, up: THREE.Vector3, side: THREE.Vector3, w: number, h: number, color: number, n: THREE.Vector3, k = 1, bend = 0): this {
    const pos: number[] = [], nor: number[] = [], hue: number[] = [], uv: number[] = [], rows = bend ? 2 : 1, u0 = cell % 4, v0 = 2 - Math.floor(cell / 4); col.setHex(color).multiplyScalar(k);
    const put = (s: number, r: number) => { const t = r / rows, d = h * t; pos.push(at.x + up.x * d + side.x * s * w * 0.5, at.y + up.y * d + side.y * s * w * 0.5 - bend * t * t * h * 0.6, at.z + up.z * d + side.z * s * w * 0.5); nor.push(n.x, n.y, n.z); hue.push(col.r, col.g, col.b); uv.push((u0 + 0.5 + s * 0.494) / 4, (v0 + 0.004 + t * 0.99) / 3); };
    for (let r = 0; r < rows; r++) for (const [s, q] of [[-1, r], [1, r], [1, r + 1], [-1, r], [1, r + 1], [-1, r + 1]] as const) put(s, q);
    const g = new THREE.BufferGeometry(); for (const [name, a, m] of [['position', pos, 3], ['normal', nor, 3], ['color', hue, 3], ['leaf', uv, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, m)); this.parts.push(g); this.hues.push({ color, slab: false, leaf: true }); return this;
  }
  /** Тело по боковому профилю: точки [z, y, полуширина] по кругу. Из него собираются капоты, кабины и крылья. */
  hull(pts: [number, number, number][], x: number, c: number): this {
    const v: number[] = [], n = pts.length, P = (i: number, s: number) => { const p = pts[i % n]!; return [x + s * p[2], p[1], p[0]]; }; let area = 0;
    for (let i = 0; i < n; i++) { const a = pts[i]!, b = pts[(i + 1) % n]!; area += a[0] * b[1] - b[0] * a[1]; }
    const tri = (a: number[], b: number[], d: number[]) => { if (area > 0) v.push(...a, ...b, ...d); else v.push(...a, ...d, ...b); };
    for (let i = 0; i < n; i++) { const a = P(i, -1), b = P(i, 1), d = P(i + 1, 1), e = P(i + 1, -1); tri(a, b, d); tri(a, d, e); }
    for (let i = 1; i < n - 1; i++) { tri(P(0, -1), P(i, -1), P(i + 1, -1)); tri(P(0, 1), P(i + 1, 1), P(i, 1)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return this.put(g, 0, 0, 0, c);
  }
  /** Тело по поперечным сечениям вдоль z: [z, низ, верх, полуширина внизу, полуширина вверху]. Из него собраны суда и лодки. */
  loft(cuts: [number, number, number, number, number][], c: number): this {
    const v: number[] = [], ring = ([z, y0, y1, a, b]: [number, number, number, number, number]) => [[-a, y0, z], [a, y0, z], [b, y1, z], [-b, y1, z]], tri = (...p: number[][]) => { for (const q of p) v.push(...q); };
    for (let k = 1; k < cuts.length; k++) { const p = ring(cuts[k - 1]!), q = ring(cuts[k]!); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(p[i]!, p[j]!, q[j]!); tri(p[i]!, q[j]!, q[i]!); } }
    const a = ring(cuts[0]!), b = ring(cuts[cuts.length - 1]!); tri(a[0]!, a[2]!, a[1]!); tri(a[0]!, a[3]!, a[2]!); tri(b[0]!, b[1]!, b[2]!); tri(b[0]!, b[2]!, b[3]!);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return this.put(g, 0, 0, 0, c);
  }
  /** Тело вращения вокруг оси y: точки [радиус, y] снизу вверх. Из него собраны шины и ободья. */
  lathe(pts: [number, number][], seg: number, c: number, /** Плоские грани вместо гладкого тела. */ flat = false): this { let g: THREE.BufferGeometry = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); if (flat) { g = g.toNonIndexed(); g.computeVertexNormals(); } return this.put(g, 0, 0, 0, c); }
  /** Шашка протектора: стоит на окружности под углом a, ось колеса вдоль y, skew поворачивает её наискось. */
  block(long: number, high: number, thick: number, x: number, y: number, z: number, a: number, skew: number, c: number): this { const g = new THREE.BoxGeometry(high, long, thick); g.rotateX(skew); return this.put(g, x, y, z, c, 0, -a, 0); }
  /** Добавляет уже собранную модель. */
  join(o: Builder, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): this { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)); for (const p of o.parts) p.applyMatrix4(m); this.parts.push(...o.parts); this.hues.push(...o.hues); return this; }
  /** Поворачивает всё, что уже собрано. */
  turn(rx: number, ry: number, rz: number): this { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)); for (const p of this.parts) p.applyMatrix4(m); return this; }
  /** Опускает собранное, например в песок. */
  drop(y: number): this { for (const p of this.parts) p.translate(0, -y, 0); return this; }
  /** Крыло дугой над колесом. */
  arc(x: number, y: number, z: number, r: number, w: number, from: number, to: number, n: number, c: number, t = 0.06): this {
    for (let i = 0; i < n; i++) { const a = from + ((to - from) * (i + 0.5)) / n, len = (2 * r * Math.sin(Math.abs(to - from) / n / 2)) * 1.12; this.box(w, t, len, x, y + Math.sin(a) * r, z + Math.cos(a) * r, c, Math.PI / 2 - a); }
    return this;
  }
  private wear: { y0: number; h: number; k: number } | null = null;
  /** Старит краску: снизу налипает грязь, по граням ползут ржавчина и копоть. */
  weather(y0: number, h: number, k: number): this { this.wear = { y0, h, k }; return this; }
  private age(g: THREE.BufferGeometry): THREE.BufferGeometry {
    const { y0, h, k } = this.wear!, p = g.getAttribute('position').array, n = g.getAttribute('normal').array, c = g.getAttribute('color').array, s = g.getAttribute('mat').array, worn = Math.min(1, k) * WEAR, ranges: [number, number][] = [], P: number[] = [], N: number[] = [], K: number[] = [], M: number[] = [], tint = new THREE.Color(), mud = new THREE.Color(0x6b5236), rust = new THREE.Color(0x74381f), soot = new THREE.Color(0x26221f), grime = new THREE.Color(0x6e5f49);
    // Крупные грани дробим, иначе ржавчина ложится целыми стенами, а не пятнами.
    const cut = (t: number[], i: number, deep: number) => {
      let far = 0, edge = 0; for (let e = 0; e < 3; e++) { const a = e * 6, b = ((e + 1) % 3) * 6, d = Math.hypot(t[a]! - t[b]!, t[a + 1]! - t[b + 1]!, t[a + 2]! - t[b + 2]!); if (d > far) { far = d; edge = e; } }
      if (far > 0.62 && deep < 5) { const pick = (e: number) => t.slice((e % 3) * 6, (e % 3) * 6 + 6), a = pick(edge), b = pick(edge + 1), o = pick(edge + 2), m = a.map((v, j) => (v + b[j]!) / 2); cut([...a, ...m, ...o], i, deep + 1); cut([...m, ...b, ...o], i, deep + 1); return; }
      const x = (t[0]! + t[6]! + t[12]!) / 3, y = (t[1]! + t[7]! + t[13]!) / 3, z = (t[2]! + t[8]! + t[14]!) / 3, r = (Math.abs(Math.sin(x * 41.3 + y * 17.9 + z * 29.7) * 43758.5) % 1), q = (r * 7.3) % 1;
      // Пятна ржавчины рисует поверхность, а грани только чуть расходятся по тону. Грязь снизу ложится плавно, по вершинам.
      col.setRGB(c[i]!, c[i + 1]!, c[i + 2]!).lerp(grime, 0.14 * k); if (q < 0.2 * k) col.lerp(rust, 0.04 + r * 0.1); else if (q > 1 - 0.16 * k) col.lerp(soot, 0.1);
      for (let j = 0; j < 3; j++) { const o = j * 6, low = Math.max(0, 1 - (t[o + 1]! - y0) / (h * 0.7)); tint.copy(col).lerp(mud, Math.min(0.8, low * (0.6 + r * 0.2) * k)); P.push(t[o]!, t[o + 1]!, t[o + 2]!); N.push(t[o + 3]!, t[o + 4]!, t[o + 5]!); K.push(tint.r, tint.g, tint.b); M.push(Math.floor(s[i / 3]!) + worn); }
    };
    const spans = (g.userData.parts as [number, number][]).values(); let span = spans.next().value, from = 0;
    for (let i = 0; i < p.length; i += 9) { cut([0, 3, 6].flatMap((o) => [p[i + o]!, p[i + o + 1]!, p[i + o + 2]!, n[i + o]!, n[i + o + 1]!, n[i + o + 2]!]), i, 0); if (span && i / 3 + 3 >= span[1]) { ranges.push([from, P.length / 3]); from = P.length / 3; span = spans.next().value; } }
    g.dispose(); const out = new THREE.BufferGeometry(); for (const [name, v] of [['position', P], ['normal', N], ['color', K]] as const) out.setAttribute(name, new THREE.Float32BufferAttribute(v, 3)); out.setAttribute('mat', new THREE.Float32BufferAttribute(M, 1)); out.userData.parts = ranges; return out;
  }
  /** В густой кроне каждая вторая веточка не бросает тень: тень та же, а рисовать вдвое меньше. Помечена она лишней двойкой в развёртке, читает её `lace()` (surface.ts). */
  private sparse() { const cards = this.parts.filter((_, i) => this.hues[i]!.leaf); if (cards.length > 40) cards.forEach((g, i) => { const uv = g.getAttribute('leaf'); if (i % 2) for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) + 2); }); }
  /** Помечает вершины флагов: куда тянется полотнище и как далеко вершина от древка. Читает это `fly()` (surface.ts). */
  private unfurl(g: THREE.BufferGeometry) { if (!this.hues.some((h) => h.sail)) return g; const p = g.getAttribute('position'), a = new Float32Array(p.count * 3); this.hues.forEach(({ sail: s }, i) => { const span = s && (g.userData.parts as [number, number][])[i]; if (span) for (let k = span[0]; k < span[1]; k++) a.set([s.x, s.z, Math.max(0, (s.x ? p.getX(k) - s.o : p.getZ(k) - s.o) * (s.x || s.z))], k * 3); }); g.setAttribute('flap', new THREE.BufferAttribute(a, 3)); return g; }
  geo(): THREE.BufferGeometry { if (!this.clothed) this.clad(gear); if (this.hues.some((h) => h.leaf)) for (const p of this.parts) if (!p.hasAttribute('leaf')) p.setAttribute('leaf', new THREE.BufferAttribute(new Float32Array(p.getAttribute('position').count * 2), 2)); this.sparse(); const eyes = this.lenses(), g = mergeGeometries(this.parts); /* Где в общей сетке какая деталь: повреждения (dents.ts) сбивают их по одной. */ let from = 0; g.userData = { parts: this.parts.map((p) => [from, (from += p.getAttribute('position').count)]) }; for (const p of this.parts) p.dispose(); const out = this.unfurl(this.wear ? this.age(g) : g); out.userData.eyes = eyes; return out; }
  /** Стёкла фар: круглые диски цвета `LENS`, лицом вперёд. Номера деталей, по ним сияние (night.ts) находит фару на готовой модели. */
  private lenses(): number[] { const s = new THREE.Vector3(), out: number[] = []; this.hues.forEach((h, i) => { if (h.color !== LENS && h.color !== AMBER && h.color !== EMBER) return; const g = this.parts[i]!; g.computeBoundingBox(); g.boundingBox!.getSize(s); if (s.z < (h.color === LENS ? 0.08 : 0.22) && Math.abs(s.x - s.y) < s.x * 0.3) out.push(i); }); return out; }
  mesh(shadow = true): THREE.Mesh { const m = new THREE.Mesh(this.geo(), hull); if (m.geometry.hasAttribute('flap')) m.customDepthMaterial = flagShade; m.castShadow = shadow; m.receiveShadow = true; return m; }
}
