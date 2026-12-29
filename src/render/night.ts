/** Ночь и гроза: звёзды и луну рисует небо (sky.ts), окна светятся сами (surface.ts), здесь свет фонарей и молнии. */
import * as THREE from 'three';
import type { Terrain } from '../sim/terrain';
import { AIR } from './air';

const VERT = 'uniform float night; varying vec2 vAt; varying float vFar;';
/** Фонари: мягкое сияние вокруг лампы и тёплое пятно на земле. Настоящих источников света нет, поэтому сотня фонарей ничего не стоит. */
export class Lamps {
  readonly root = new THREE.Group(); private geo: THREE.InstancedBufferGeometry[] = [];
  constructor(t: Terrain) {
    const at = t.props.filter((p) => p.kind === 'lamp'), spots = new Float32Array(at.length * 3); at.forEach((p, i) => spots.set([p.x, t.height(p.x, p.z), p.z], i * 3));
    const make = (vert: string, frag: string, flat: boolean) => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('spot', new THREE.InstancedBufferAttribute(spots, 3)); g.instanceCount = at.length; this.geo.push(g);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { night: AIR.night }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: flat, polygonOffsetFactor: -4, polygonOffsetUnits: -40, vertexShader: `attribute vec3 spot; ${VERT} void main() { vAt = position.xy; ${vert} }`, fragmentShader: `${VERT} void main() { float d = length(vAt); ${frag} }` })); m.frustumCulled = false; m.renderOrder = 4; this.root.add(m);
    };
    make('vec4 m = viewMatrix * vec4(spot + vec3(0., 4.45, 0.), 1.); vFar = -m.z; m.xy += position.xy * 1.9; m.z += .5; gl_Position = projectionMatrix * m;', 'float a = pow(max(0., 1. - d), 2.4) * .75 + smoothstep(.2, .05, d) * .5; gl_FragColor = vec4(1., .74, .38, a * night * smoothstep(420., 160., vFar));', false);
    make('vec3 p = spot + vec3(position.x * 6.5, .22, position.y * 6.5); vec4 m = viewMatrix * vec4(p, 1.); vFar = -m.z; gl_Position = projectionMatrix * m;', 'float a = floor(max(0., 1. - d) * 5. + .5) / 5.; gl_FragColor = vec4(1., .66, .3, mix(a, max(0., 1. - d), .6) * .34 * night * smoothstep(260., 120., vFar));', true);
  }
  step() { this.root.visible = AIR.night.value > 0.02; }
  dispose() { this.root.removeFromParent(); for (const g of this.geo) g.dispose(); }
}

/** Гроза в сильный дождь: вспышка, молния вдали и гром, который доходит с опозданием. Вспышки редкие и мягкие, чтобы не резали глаза. */
export class Storm {
  readonly mesh: THREE.Mesh; /** Сила вспышки от 0 до 1. */ flash = 0; private wait = 7; private age = 9; private mat = new THREE.MeshBasicMaterial({ color: 0xeaf0ff, fog: false, transparent: true, depthWrite: false, toneMapped: false });
  constructor(/** Гром в стольких метрах. */ private thunder: (far: number) => void) { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3; }
  /** Ломаная из неба в землю с парой веток. Лента развёрнута к камере. */
  private strike(eye: THREE.Vector3, yaw: number, ground: (x: number, z: number) => number): number {
    const R = Math.random, a = yaw + (R() - 0.5) * 1.5, far = 260 + R() * 260, x = eye.x + Math.sin(a) * far, z = eye.z + Math.cos(a) * far, sx = Math.cos(a), sz = -Math.sin(a), v: number[] = [];
    const run = (x0: number, y0: number, x1: number, y1: number, w: number, n: number) => { let px = x0, py = y0; for (let i = 1; i <= n; i++) { const k = i / n, qx = x0 + (x1 - x0) * k + (i < n ? (R() - 0.5) * (y0 - y1) * 0.16 : 0), qy = y0 + (y1 - y0) * k, t = w * (1 - k * 0.6); const P = (u: number, y: number) => [x + sx * u, y, z + sz * u]; v.push(...P(px - t, py), ...P(px + t, py), ...P(qx + t * 0.8, qy), ...P(px - t, py), ...P(qx + t * 0.8, qy), ...P(qx - t * 0.8, qy)); if (w > 0.6 && i > 2 && R() < 0.24) run(qx, qy, qx + (R() - 0.5) * 70, qy - 30 - R() * 40, w * 0.45, 4); px = qx; py = qy; } };
    const y = ground(x, z); run((R() - 0.5) * 60, y + 190, 0, y, far * 0.0032, 12); this.mesh.geometry.dispose(); this.mesh.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); this.mat.side = THREE.DoubleSide; return far;
  }
  step(dt: number, rain: number, eye: THREE.Vector3, yaw: number, ground: (x: number, z: number) => number) {
    this.age += dt; if (rain > 0.75 && (this.wait -= dt) <= 0) { this.wait = 11 + Math.random() * 20; this.age = 0; this.thunder(this.strike(eye, yaw, ground)); }
    const t = this.age; this.flash = t < 1.2 ? Math.min(1, t / 0.05) * Math.exp(-t * 5) : 0; this.mesh.visible = t < 0.42; this.mat.opacity = Math.max(0, 1 - t / 0.42);
  }
}
