/** Сборка низкополигональных моделей: простые тела с заливкой сливаются в одну сетку. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const flat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const col = new THREE.Color();

export class Builder {
  private parts: THREE.BufferGeometry[] = [];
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
    this.parts.push(geo); return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: number, rx = 0, ry = 0, rz = 0) { return this.put(new THREE.BoxGeometry(w, h, d), x, y, z, c, rx, ry, rz); }
  cyl(r1: number, r2: number, h: number, x: number, y: number, z: number, c: number, seg = 8, rx = 0, ry = 0, rz = 0) { return this.put(new THREE.CylinderGeometry(r1, r2, h, seg), x, y, z, c, rx, ry, rz); }
  cone(r: number, h: number, x: number, y: number, z: number, c: number, seg = 6, rx = 0, ry = 0, rz = 0) { return this.put(new THREE.ConeGeometry(r, h, seg), x, y, z, c, rx, ry, rz); }
  ball(r: number, x: number, y: number, z: number, c: number, sx = 1, sy = 1, sz = 1, d = 0) { const g = new THREE.IcosahedronGeometry(r, d); g.scale(sx, sy, sz); return this.put(g, x, y, z, c); }
  geo(): THREE.BufferGeometry { const g = mergeGeometries(this.parts); for (const p of this.parts) p.dispose(); return g; }
  mesh(shadow = true): THREE.Mesh { const m = new THREE.Mesh(this.geo(), flat); m.castShadow = shadow; m.receiveShadow = true; return m; }
}
