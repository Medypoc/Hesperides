/** Предметы мира. Массовые рисуются инстансами, чтобы держаться в бюджете вызовов отрисовки. */
import * as THREE from 'three';
import { Builder, flat } from './build';
import { C } from './palette';
import type { Prop, PropKind, Terrain } from '../sim/terrain';

const make: Record<PropKind, () => Builder> = {
  pine: () => new Builder().cyl(0.22, 0.34, 2, 0, 1, 0, 0x5d4636, 5).cone(1.9, 3, 0, 3, 0, 0x2f5a50, 6).cone(1.4, 2.6, 0.1, 4.9, 0, 0x376658, 6, 0, 0.5).cone(0.8, 2, 0, 6.6, 0, 0x437565, 6),
  tree: () => new Builder().cyl(0.2, 0.36, 2.6, 0, 1.3, 0, 0x65503c, 5).ball(1.9, 0, 3.8, 0, 0x8d8a3c, 1, 0.8, 1).ball(1.3, 1, 4.6, 0.5, 0xa39a45, 1, 0.8, 1).ball(1.1, -0.9, 4.4, -0.5, 0x7b7c38),
  bush: () => new Builder().ball(0.7, 0, 0.35, 0, 0x6f7a45, 1.2, 0.7, 1).ball(0.45, 0.6, 0.3, 0.3, 0x82874a, 1, 0.8, 1),
  rock: () => new Builder().ball(1.15, 0, 0.5, 0, 0x808681, 1.1, 0.85, 0.9).ball(0.6, 0.9, 0.2, 0.5, 0x6e7572),
  house: () => new Builder().box(7.6, 3.6, 6, 0, 1.6, 0, 0xbdb39c).box(8.4, 0.3, 4.2, 0, 4.2, 1.7, 0x5c4a48, 0.62).box(8.4, 0.3, 4.2, 0, 4.2, -1.7, 0x67524e, -0.62).box(7.4, 1.7, 2.6, 0, 3.9, 0, 0xa89d86).cyl(0.35, 0.4, 2.4, 2.4, 5.4, -0.8, 0x7c4b3a, 6).box(1.2, 2.1, 0.12, -1.4, 0.95, 3.02, 0x3f5a5c).box(1.3, 1, 0.12, 1.6, 1.8, 3.02, 0xe0c071),
  shed: () => new Builder().box(5, 2.8, 4.2, 0, 1.2, 0, 0x7f6a51).box(5.6, 0.25, 4.9, 0, 2.8, 0, 0x8c5a3c, 0.16).box(2, 2, 0.12, 0, 0.9, 2.12, 0x4a3c30),
  warehouse: () => new Builder().box(11.6, 4.4, 7.8, 0, 2, 0, 0x8b4a3a).box(12.2, 0.4, 8.4, 0, 4.3, 0, 0x4d4a48).box(3, 1.2, 8, -3, 5, 0, 0x74706a, 0, 0, 0.3).box(3, 1.2, 8, 1, 5, 0, 0x74706a, 0, 0, 0.3).box(3, 3, 0.15, 0, 1.3, 3.93, 0x2f5866).cyl(0.6, 0.8, 7, 4.6, 6, -2, 0x7c4b3a, 8),
  tank: () => new Builder().cyl(3, 3, 5, 0, 2.3, 0, 0x9aa39f, 12).cyl(0.6, 3.1, 0.9, 0, 5.2, 0, 0x76807d, 12).cyl(3.06, 3.06, 0.35, 0, 3, 0, C.copper, 12).cyl(3.06, 3.06, 0.35, 0, 1, 0, C.copper, 12),
  derrick: () => { const b = new Builder(); for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) b.cyl(0.1, 0.16, 13.2, x * 1.2, 6.4, z * 1.2, 0x5a4636, 4, -z * 0.13, 0, x * 0.13); for (let i = 0; i < 4; i++) { const s = 3.6 - i * 0.8, y = 1.5 + i * 3.1; b.box(s, 0.16, 0.16, 0, y, s / 2, 0x6e5642).box(s, 0.16, 0.16, 0, y, -s / 2, 0x6e5642).box(0.16, 0.16, s, s / 2, y, 0, 0x6e5642).box(0.16, 0.16, s, -s / 2, y, 0, 0x6e5642); } return b.box(1.4, 0.6, 1.4, 0, 13, 0, C.rust).cyl(0.25, 0.25, 12, 0, 6, 0, C.iron, 6); },
  crane: () => new Builder().box(3, 1.2, 3, 0, 0.6, 0, C.iron).box(0.9, 11, 0.9, 0, 6, 0, 0x9c6b2e).box(12, 0.7, 0.7, -4, 11.4, 0, 0x9c6b2e).box(2, 1.4, 1.6, 2.2, 10.6, 0, C.iron).cyl(0.05, 0.05, 6, -9, 8.4, 0, C.dark, 4).box(1.6, 1.4, 1.6, -9, 5, 0, C.wood),
  lighthouse: () => new Builder().cyl(2.3, 3.3, 14, 0, 7, 0, C.bone, 10).cyl(2.62, 2.8, 2.6, 0, 8.6, 0, 0xa84433, 10).cyl(3, 3, 0.4, 0, 14.2, 0, C.iron, 10).cyl(1.6, 1.6, 2.2, 0, 15.4, 0, C.glass, 8).cone(2.2, 1.8, 0, 17.4, 0, 0xa84433, 8),
  airship: () => { const b = new Builder().ball(5.2, 0, 3.2, -9, 0xb5ab95, 1, 0.8, 1.7, 1).box(2.2, 2.2, 7, 1, 1, 6, C.wood, 0, 0.1, 0.2); for (let i = 0; i < 6; i++) { const r = 5 - i * 0.45; b.put_ring(r, -2 + i * 3.2); } return b.box(0.3, 0.3, 19, 0, 8, 6, C.iron, 0.08).box(0.3, 5, 4, 0, 6, 15, 0xa84433, 0.3); },
  barn: () => new Builder().box(9.6, 4.6, 7.6, 0, 2.1, 0, 0x97493a).box(10.2, 0.3, 5, 0, 5.4, 2, 0x55504a, 0.66).box(10.2, 0.3, 5, 0, 5.4, -2, 0x4d4843, -0.66).box(9.4, 2.4, 3.2, 0, 5, 0, 0x86402f).box(3, 3.2, 0.15, 0, 1.4, 3.85, 0xd8cdb4),
  goldtree: () => new Builder().cyl(0.4, 0.8, 4.4, 0, 2.2, 0, 0x4d3a34, 6, 0, 0, 0.08).cyl(0.16, 0.3, 3, 1.1, 4.4, 0, 0x4d3a34, 5, 0, 0, -0.8).cyl(0.16, 0.3, 3, -1.1, 4.6, 0.3, 0x4d3a34, 5, 0.3, 0, 0.8).ball(1.5, 2.2, 5.6, 0, 0xb68c2e, 1.2, 0.6, 1).ball(1.6, -2, 5.9, 0.6, 0xc79a34, 1.2, 0.6, 1).ball(1.7, 0, 6.8, 0, 0xd8ab3d, 1.2, 0.6, 1).ball(0.42, 0.5, 4.6, 1, 0xffe27a),
  tent: () => new Builder().cone(2.2, 2.7, 0, 1.3, 0, 0x8a4434, 5).cyl(0.06, 0.06, 1.2, 0, 3, 0, C.wood, 4).box(0.05, 0.4, 0.7, 0, 3.4, 0.35, C.dark),
  pier: () => { const b = new Builder().box(70, 0.4, 7, -18, 2.4, 0, 0x7a6550); for (let i = 0; i < 11; i++) b.cyl(0.3, 0.3, 9, -50 + i * 6.6, -1.6, 3, 0x57473a, 5).cyl(0.3, 0.3, 9, -50 + i * 6.6, -1.6, -3, 0x57473a, 5); return b.box(3, 2, 2.4, -30, 3.6, 1, 0x8c5a3c).box(2.4, 1.6, 2.2, -26, 3.4, -1.4, 0x5b8a94); },
  ship: () => new Builder().box(46, 5, 9, 0, 2, 0, 0x2b3436).cone(4.6, 9, 26, 2, 0, 0x2b3436, 4, 0, 0, -Math.PI / 2).box(46.4, 0.8, 9.3, 0, 0.2, 0, 0x9c3f30).box(16, 4, 7, -6, 6.2, 0, C.bone).box(10, 2.4, 6, -5, 9.2, 0, 0xd0c7b2).cyl(1.5, 1.7, 8, -9, 13, 0, 0xa84433, 8).cyl(1.5, 1.7, 8, -2, 13, 0, 0xa84433, 8).cyl(0.2, 0.3, 14, 14, 10, 0, C.wood, 5),
  fence: () => new Builder().box(6, 0.14, 0.1, 0, 0.9, 0, 0x8b7355).box(6, 0.14, 0.1, 0, 0.45, 0, 0x8b7355).box(0.18, 1.3, 0.18, -2.9, 0.6, 0, 0x6d5842).box(0.18, 1.3, 0.18, 0, 0.6, 0, 0x6d5842),
};
declare module './build' { interface Builder { put_ring(r: number, z: number): Builder } }
Builder.prototype.put_ring = function (r: number, z: number) {
  for (let i = 0; i < 9; i++) { const a = -0.5 + (i / 8) * (Math.PI + 1); this.box(0.28, 0.28, r * 0.56, Math.cos(a) * r, 3 + Math.sin(a) * r, z, 0x6c6a62, 0, Math.PI / 2, 0); }
  return this;
};

export function buildProps(t: Terrain): THREE.Group {
  const root = new THREE.Group(), groups = new Map<string, Prop[]>();
  // Делим мир на квадраты 512 м: далёкие рощи отсекаются камерой целиком.
  for (const p of t.props) { const k = `${p.kind}:${Math.floor((p.x + 768) / 512)}:${Math.floor((p.z + 768) / 512)}`; const l = groups.get(k); if (l) l.push(p); else groups.set(k, [p]); }
  const geos = new Map<PropKind, THREE.BufferGeometry>(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (const list of groups.values()) {
    const kind = list[0]!.kind; let g = geos.get(kind); if (!g) geos.set(kind, (g = make[kind]().geo()));
    const mesh = new THREE.InstancedMesh(g, flat, list.length);
    list.forEach((p, i) => {
      const y = kind === 'pier' || kind === 'ship' ? 0 : p.y - 0.12;
      m.compose(new THREE.Vector3(p.x, y, p.z), q.setFromEuler(e.set(0, p.rot, 0)), new THREE.Vector3(p.s, p.s, p.s)); mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.setHSL(0.09, kind === 'house' ? 0.18 : 0.06, 0.74 + p.tint * 0.24));
    });
    mesh.castShadow = kind !== 'bush'; mesh.receiveShadow = true; mesh.computeBoundingSphere(); root.add(mesh);
  }
  return root;
}
