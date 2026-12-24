/** Сборка низкополигональных моделей: простые тела с заливкой сливаются в одну сетку. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const flat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
/** Крона между камерой и машиной редеет точками, чтобы лес не прятал игрока. eye и car двигает View. */
export const CANOPY = { eye: { value: new THREE.Vector3() }, car: { value: new THREE.Vector3() } };
export const leafy = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
leafy.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, CANOPY);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 spot = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nspot = instanceMatrix * spot;\n#endif\nvSpot = (modelMatrix * spot).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nuniform vec3 eye;\nuniform vec3 car;').replace('void main() {', 'void main() {\nvec3 ray = car - eye; float along = clamp(dot(vSpot - eye, ray) / dot(ray, ray), 0.0, 0.94), off = distance(vSpot, eye + ray * along);\nif (off < 4.2 && off < 1.4 + 2.8 * fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711, 0.00584))))) discard;');
};
const col = new THREE.Color();

export class Builder {
  private parts: THREE.BufferGeometry[] = []; private hues: { color: number; /** Наклонная плита: скат крыши. */ slab: boolean }[] = [];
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
  /** Раздаёт деталям поверхности: по цвету детали решаем, из чего она сделана. Слои в surface.ts. */
  clad(of: (color: number, slab: boolean, size: THREE.Vector3) => number): this {
    const size = new THREE.Vector3(); this.parts.forEach((g, i) => { g.computeBoundingBox(); g.boundingBox!.getSize(size); const h = this.hues[i]!, a = new Float32Array(g.getAttribute('position').count).fill(of(h.color, h.slab, size)); g.setAttribute('mat', new THREE.BufferAttribute(a, 1)); }); return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: number, rx = 0, ry = 0, rz = 0) { return this.put(new THREE.BoxGeometry(w, h, d), x, y, z, c, rx, ry, rz); }
  cyl(r1: number, r2: number, h: number, x: number, y: number, z: number, c: number, seg = 8, rx = 0, ry = 0, rz = 0) { return this.put(new THREE.CylinderGeometry(r1, r2, h, seg), x, y, z, c, rx, ry, rz); }
  cone(r: number, h: number, x: number, y: number, z: number, c: number, seg = 6, rx = 0, ry = 0, rz = 0) { return this.put(new THREE.ConeGeometry(r, h, seg), x, y, z, c, rx, ry, rz); }
  ball(r: number, x: number, y: number, z: number, c: number, sx = 1, sy = 1, sz = 1, d = 0) { const g = new THREE.IcosahedronGeometry(r, d); g.scale(sx, sy, sz); return this.put(g, x, y, z, c); }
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
    const { y0, h, k } = this.wear!, p = g.getAttribute('position').array, n = g.getAttribute('normal').array, c = g.getAttribute('color').array, P: number[] = [], N: number[] = [], K: number[] = [], mud = new THREE.Color(0x6b5236), rust = new THREE.Color(0x74381f), soot = new THREE.Color(0x26221f), grime = new THREE.Color(0x6e5f49);
    // Крупные грани дробим, иначе ржавчина ложится целыми стенами, а не пятнами.
    const cut = (t: number[], i: number, deep: number) => {
      let far = 0, edge = 0; for (let e = 0; e < 3; e++) { const a = e * 3, b = ((e + 1) % 3) * 3, d = Math.hypot(t[a]! - t[b]!, t[a + 1]! - t[b + 1]!, t[a + 2]! - t[b + 2]!); if (d > far) { far = d; edge = e; } }
      if (far > 0.62 && deep < 5) { const a = t.slice(edge * 3, edge * 3 + 3), b = t.slice(((edge + 1) % 3) * 3, ((edge + 1) % 3) * 3 + 3), o = t.slice(((edge + 2) % 3) * 3, ((edge + 2) % 3) * 3 + 3), m = a.map((v, j) => (v + b[j]!) / 2); cut([...a, ...m, ...o], i, deep + 1); cut([...m, ...b, ...o], i, deep + 1); return; }
      const x = (t[0]! + t[3]! + t[6]!) / 3, y = (t[1]! + t[4]! + t[7]!) / 3, z = (t[2]! + t[5]! + t[8]!) / 3, r = (Math.abs(Math.sin(x * 41.3 + y * 17.9 + z * 29.7) * 43758.5) % 1), q = (r * 7.3) % 1, low = Math.max(0, 1 - (y - y0) / (h * 0.7));
      col.setRGB(c[i]!, c[i + 1]!, c[i + 2]!).lerp(grime, 0.16 * k); if (q < 0.26 * k) col.lerp(rust, 0.3 + r * 0.5); else if (q > 1 - 0.16 * k) col.lerp(soot, 0.35); col.lerp(mud, Math.min(0.85, low * (0.35 + r * 0.7) * k));
      P.push(...t); for (let j = 0; j < 3; j++) { N.push(n[i]!, n[i + 1]!, n[i + 2]!); K.push(col.r, col.g, col.b); }
    };
    for (let i = 0; i < p.length; i += 9) cut(Array.from(p.slice(i, i + 9)), i, 0);
    g.dispose(); const out = new THREE.BufferGeometry(); for (const [name, v] of [['position', P], ['normal', N], ['color', K]] as const) out.setAttribute(name, new THREE.Float32BufferAttribute(v, 3)); return out;
  }
  geo(): THREE.BufferGeometry { const g = mergeGeometries(this.parts); for (const p of this.parts) p.dispose(); return this.wear ? this.age(g) : g; }
  mesh(shadow = true): THREE.Mesh { const m = new THREE.Mesh(this.geo(), flat); m.castShadow = shadow; m.receiveShadow = true; return m; }
}
