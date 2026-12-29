/** Следы шин: колёса оставляют колею на грунте, траве, песке и в грязи, на дороге бледную, тёмную при заносе. Лента кусочков в одной сетке: старые затираются новыми. */
import * as THREE from 'three';
import type { Game } from '../sim/game';
import type { Surface } from '../sim/terrain';
import { baseOf } from '../sim/data';
import { dist2 } from '../sim/math';
import type { Vehicle } from '../sim/vehicle';

/** Сколько кусочков помним, длина кусочка в метрах, сколько секунд живёт след и с какого расстояния его видно. */
const MOST = 2600, STEP = 0.55, LIFE = 70, SEEN = 95;
/** Цвет и густота колеи. На накатанной дороге след бледный, тёмный он там только от заноса. */
const MARK: Record<Surface, [number, number]> = { road: [0x3c2e22, 0.42], track: [0x4d3a26, 0.4], grass: [0x4b4426, 0.42], sand: [0x7d6440, 0.44], mud: [0x2e2116, 0.62], water: [0, 0] };
interface Trail { x: number; y: number; z: number; ax: number; ay: number; az: number; bx: number; by: number; bz: number; on: boolean }

export class Tracks {
  mesh: THREE.Mesh; private at = 0; private used = 0; private clock = { value: 0 }; private eye = { value: new THREE.Vector3() }; private trails = new Map<Vehicle, Trail[]>(); private c = new THREE.Color();
  private pos = new THREE.BufferAttribute(new Float32Array(MOST * 12), 3); private tone = new THREE.BufferAttribute(new Float32Array(MOST * 16), 4); private born = new THREE.BufferAttribute(new Float32Array(MOST * 12), 3);
  constructor(private ground: (x: number, z: number) => number) {
    const g = new THREE.BufferGeometry(), idx = new Uint16Array(MOST * 6); for (let i = 0; i < MOST; i++) idx.set([0, 2, 1, 1, 2, 3].map((k) => i * 4 + k), i * 6);
    for (const [n, a] of [['position', this.pos], ['tone', this.tone], ['born', this.born]] as const) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); } g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    // born: когда появился кусочек, место поперёк колеи и пройденный путь: по нему рисуем рисунок протектора.
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8, side: THREE.DoubleSide, uniforms: { clock: this.clock, eye: this.eye },
      vertexShader: 'attribute vec4 tone; attribute vec3 born; uniform float clock; uniform vec3 eye; varying vec4 vTone; varying vec2 vAt; void main() { vTone = tone; vTone.a *= smoothstep(1., .55, (clock - born.x) / ' + LIFE.toFixed(1) + ') * smoothstep(' + SEEN.toFixed(1) + ', 45., distance(position, eye)); vAt = born.yz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec4 vTone; varying vec2 vAt; void main() { float tread = .72 + .28 * step(.5, fract(vAt.y * 2.2 + abs(vAt.x - .5) * .8)), rim = smoothstep(0., .16, vAt.x) * smoothstep(1., .84, vAt.x); gl_FragColor = vec4(vTone.rgb, vTone.a * tread * rim); }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false;
  }
  /** Новая локация: прежние следы остались на старой земле. */
  clear() { this.at = this.used = 0; this.trails.clear(); this.mesh.geometry.setDrawRange(0, 0); }
  private lay(p: Trail, x: number, z: number, nx: number, nz: number, w: number, s: Surface, k: number, run: number) {
    const ax = x - nx * w, az = z - nz * w, bx = x + nx * w, bz = z + nz * w, ay = this.ground(ax, az) + 0.03, by = this.ground(bx, bz) + 0.03;
    if (p.on) {
      const i = this.at; this.at = (i + 1) % MOST; this.used = Math.max(this.used, i + 1); this.pos.array.set([p.ax, p.ay, p.az, p.bx, p.by, p.bz, ax, ay, az, bx, by, bz], i * 12);
      const [hex, a] = MARK[s]; this.c.setHex(hex, THREE.NoColorSpace); for (let j = 0; j < 4; j++) { this.tone.array.set([this.c.r, this.c.g, this.c.b, a * k], i * 16 + j * 4); this.born.array.set([this.clock.value, j % 2, j < 2 ? run - STEP : run], i * 12 + j * 3); }
      this.pos.addUpdateRange(i * 12, 12); this.tone.addUpdateRange(i * 16, 16); this.born.addUpdateRange(i * 12, 12); this.fresh = true;
    }
    Object.assign(p, { ax, ay, az, bx, by, bz });
  }
  private fresh = false; private run = 0;
  step(g: Game, dt: number, eye: THREE.Vector3) {
    this.clock.value += dt; this.eye.value.copy(eye); if (!dt) return; if (this.pos.updateRanges.length > 400) for (const a of [this.pos, this.tone, this.born]) a.clearUpdateRanges();
    const live = new Set<Vehicle>(); for (const v of [g.player, ...g.npcs.map((n) => n.v)]) {
      if (v.rail || v.dead || dist2(v.pos, eye) > SEEN) continue; live.add(v); let t = this.trails.get(v); if (!t) this.trails.set(v, (t = Array.from({ length: 4 }, () => ({ x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, on: false }))));
      const wide = baseOf(v.state.kind) === 'light' || baseOf(v.state.kind) === 'buggy' ? 0.17 : 0.26, belt = v.state.wheels === 'track';
      for (let i = 0; i < 4; i++) {
        const w = v.wheel(i), p = t[i]!, s = v.surface, slide = v.slip > 3.2, k = s === 'road' ? (slide ? Math.min(1, v.slip / 6) : 0.32) : 1; if (!w.contact || !k || !MARK[s][1]) { p.on = false; continue; }
        const q = v.toWorld({ x: w.x, y: w.y, z: w.z }), d = Math.hypot(q.x - p.x, q.z - p.z); if (p.on && d < STEP) continue; const jump = d > 3;
        const dx = p.on && !jump ? (q.x - p.x) / d : v.forward.x, dz = p.on && !jump ? (q.z - p.z) / d : v.forward.z; if (jump) p.on = false;
        this.run += STEP * 0.25; this.lay(p, q.x, q.z, dz, -dx, belt && i > 1 ? wide * 1.35 : wide, s, k, this.run); p.x = q.x; p.z = q.z; p.on = true;
      }
    }
    for (const v of this.trails.keys()) if (!live.has(v)) this.trails.delete(v);
    if (this.fresh) { this.fresh = false; this.mesh.geometry.setDrawRange(0, this.used * 6); this.pos.needsUpdate = this.tone.needsUpdate = this.born.needsUpdate = true; }
  }
}
