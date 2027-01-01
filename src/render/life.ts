/** Живой мир: стаи птиц, бабочки над лугом, летящие листья и пыльца в лучах. Только картинка, правил игры здесь нет.
 *  Всё это фон: мелкое, тихих цветов, на дорогу и врагов не похоже. Под открытым окном dt = 0, и всё замирает. */
import * as THREE from 'three';
import type { Game } from '../sim/game';
import type { Prop, PropKind } from '../sim/terrain';
import { clamp, dist2, smooth } from '../sim/math';

/** Сколько птиц и бабочек рисуем самое большее, сколько пылинок и листьев летает вокруг камеры. */
const WINGS = 96, MOTES = 420, LEAVES = 90, FLIES = 16;
const R = Math.random, near = (a: number, b: number) => a + R() * (b - a);
const LEAFY = new Set<PropKind>(['tree', 'oak', 'fir', 'pine', 'acacia', 'palm']);

/** Тело и два крыла. wing: насколько вершина далеко от тела, со знаком стороны. */
function winged(): THREE.InstancedBufferGeometry {
  const v: number[] = [], w: number[] = [], t = (...p: [number, number, number, number][]) => p.forEach(([x, y, z, k]) => { v.push(x, y, z); w.push(k); });
  t([0, 0.03, 0.55, 0], [-0.09, 0, 0, 0], [0.09, 0, 0, 0]); t([-0.09, 0, 0, 0], [0, 0.02, -0.5, 0], [0.09, 0, 0, 0]); t([0, 0, -0.35, 0], [-0.16, 0, -0.72, 0], [0.16, 0, -0.72, 0]);
  for (const s of [-1, 1]) { t([0.05 * s, 0.02, 0.24, 0], [0.55 * s, 0, 0.2, 0.55 * s], [0.05 * s, 0.02, -0.2, 0]); t([0.55 * s, 0, 0.2, 0.55 * s], [0.6 * s, 0, -0.14, 0.6 * s], [0.05 * s, 0.02, -0.2, 0]); t([0.55 * s, 0, 0.2, 0.55 * s], [1.15 * s, 0, -0.12, 1.15 * s], [0.6 * s, 0, -0.14, 0.6 * s]); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('wing', new THREE.Float32BufferAttribute(w, 1)); return g;
}
/** Дымка у всего живого простая: чем дальше, тем ближе к цвету воздуха. */
const HAZE = 'uniform vec3 haze; uniform float light, veil; vec3 aired(vec3 c, float d) { return mix(c * light, haze, 1. - exp(-pow(d / veil, 1.35))); }';

interface Bird { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; /** Своё место в стае и ход крыльев. */ ox: number; oy: number; oz: number; beat: number; size: number }
interface Flock { kind: 'sky' | 'ground' | 'gone'; x: number; y: number; z: number; yaw: number; turn: number; wait: number; hue: number; soar: boolean; birds: Bird[] }
interface Fly { x: number; z: number; hue: number; seed: number; size: number }

export class Life {
  readonly root = new THREE.Group(); private clock = 0; private u = { clock: { value: 0 }, haze: { value: new THREE.Color() }, light: { value: 1 }, veil: { value: 300 }, sun: { value: new THREE.Vector3(0, 1, 0) }, dust: { value: 0 }, leaf: { value: 0 }, tint: { value: new THREE.Color() }, foliage: { value: new THREE.Color() }, tall: { value: 700 } };
  private geo = winged(); private at = new THREE.InstancedBufferAttribute(new Float32Array(WINGS * 4), 4); private form = new THREE.InstancedBufferAttribute(new Float32Array(WINGS * 4), 4); private hue = new THREE.InstancedBufferAttribute(new Float32Array(WINGS * 3), 3);
  private motes: THREE.Points; private leaves: THREE.Mesh; private flocks: Flock[] = []; private flies: Fly[] = []; private check = 0; private woods = 0; private trees: Prop[] = []; private c = new THREE.Color(); private n = 0;
  constructor(public g: Game) {
    const wrapped = 'uniform float clock; vec3 roam(vec3 p, vec3 box) { return mod(p - cameraPosition + box * .5, box) - box * .5 + cameraPosition; }';
    for (const [k, a] of [['at', this.at], ['form', this.form], ['hue', this.hue]] as const) { a.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(k, a); } this.geo.instanceCount = 0;
    // form: размер, взмах, наклон в повороте, задирание носа.
    const birds = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: `attribute float wing; attribute vec4 at, form; attribute vec3 hue; varying vec3 vHue; varying float vFar;
void main() { vec3 p = position; p.y += abs(wing) * form.y - max(0., abs(wing) - .55) * form.y * .5; p.x *= 1. - abs(form.y) * .16; p *= form.x; float b = form.z, s = sin(b), c = cos(b); p.xy = mat2(c, s, -s, c) * p.xy; s = sin(form.w); c = cos(form.w); p.yz = mat2(c, -s, s, c) * p.yz; s = sin(at.w); c = cos(at.w); p.xz = mat2(c, -s, s, c) * p.xz;
  vHue = hue * (.82 + .3 * abs(wing)); vec4 m = viewMatrix * vec4(p + at.xyz, 1.); vFar = length(m.xyz); gl_Position = projectionMatrix * m; }`, fragmentShader: `varying vec3 vHue; varying float vFar; ${HAZE} void main() { gl_FragColor = vec4(aired(vHue, vFar), 1.); }` }));
    birds.frustumCulled = false; birds.castShadow = false;
    const spots = (n: number) => new Float32Array(n * 3).map(() => R() * 100), pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(spots(MOTES), 3));
    // Пыльца видна против солнца: сбоку и сзади её почти нет.
    this.motes = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: `${wrapped} uniform vec3 sun; uniform float dust, tall; varying float vA;
void main() { vec3 p = position; float k = fract(p.x * 7.13); p += vec3(clock * (.35 + k * .5) + sin(clock * .4 + p.z) * .8, sin(clock * (.3 + k * .4) + p.x * 3.) * .5, clock * .22 + cos(clock * .33 + p.y) * .7); p = roam(p, vec3(34., 11., 34.)); vec3 d = p - cameraPosition; float far = length(d);
  float back = pow(max(dot(d / far, sun), 0.), 3.); vA = dust * (.1 + back * .9) * smoothstep(1.2, 4., far) * smoothstep(17., 11., far) * (.5 + .5 * sin(clock * (.6 + k) + k * 40.)); vec4 m = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(tall * (.028 + k * .03) / -m.z, 1.5, 9.); }`, fragmentShader: 'varying float vA; uniform vec3 tint; void main() { vec2 q = gl_PointCoord - .5; float a = smoothstep(.5, .12, length(q)); gl_FragColor = vec4(tint, a * vA); }' }));
    this.motes.frustumCulled = false; this.motes.renderOrder = 4;
    const lg = new THREE.InstancedBufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.5, 0.26, 0, 0.05, -0.26, 0, 0.05, 0.26, 0, 0.05, 0, 0, -0.5, -0.26, 0, 0.05], 3)); lg.setAttribute('seed', new THREE.InstancedBufferAttribute(spots(LEAVES), 3)); lg.instanceCount = LEAVES;
    this.leaves = new THREE.Mesh(lg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: `attribute vec3 seed; ${wrapped} uniform float leaf; varying float vK; varying float vFar;
void main() { float k = fract(seed.x * 3.71), on = step(fract(seed.y * 5.3), leaf); vec3 q = seed + vec3(clock * (1.1 + k) + sin(clock * .9 + seed.z) * 1.1, -clock * (.55 + k * .5), clock * .5 + cos(clock * .7 + seed.x) * 1.1); q = roam(q, vec3(46., 13., 46.));
  float a = clock * (1.6 + k * 2.) + seed.z, b = clock * (1.1 + k) + seed.x, s = sin(a), c = cos(a); vec3 p = position * (.15 + k * .12); p.yz = mat2(c, s, -s, c) * p.yz; s = sin(b); c = cos(b); p.xz = mat2(c, s, -s, c) * p.xz; float far = distance(q, cameraPosition); p *= on * smoothstep(1.5, 4., far) * smoothstep(23., 17., far); vK = k; vFar = far; gl_Position = projectionMatrix * viewMatrix * vec4(p + q, 1.); }`, fragmentShader: `varying float vK, vFar; uniform vec3 foliage; ${HAZE} void main() { gl_FragColor = vec4(aired(foliage * mix(vec3(.8, .95, .6), vec3(1.25, .95, .55), vK), vFar), 1.); }` }));
    this.leaves.frustumCulled = false; this.root.add(birds, this.motes, this.leaves); this.settle();
  }
  /** Новая локация: своя птица и своя пыль. */
  settle() {
    const t = this.g.terrain, high = t.land === 'high'; this.trees = t.props.filter((p) => LEAFY.has(p.kind)); this.flocks = []; this.flies = []; this.check = 0;
    this.u.tint.value.setHex(high ? 0xe8c48a : 0xfff0b8, THREE.NoColorSpace); this.u.foliage.value.setHex(high ? 0xb89a58 : 0x9aa64c, THREE.NoColorSpace);
    for (let i = 0; i < 3; i++) this.flocks.push(this.flock('sky', 60, 260)); for (let i = 0; i < 2; i++) this.flocks.push(this.flock('ground', 90, 190));
  }
  private flock(kind: 'sky' | 'ground', from: number, to: number): Flock {
    const g = this.g, T = g.terrain, P = g.player.pos, high = T.land === 'high', soar = kind === 'sky' && high, f: Flock = { kind, x: 0, y: 0, z: 0, yaw: R() * 6.28, turn: soar ? 0.16 : (R() - 0.5) * 0.05, wait: 0, hue: high ? 0x3a2c26 : kind === 'sky' && T.inland(P.x, P.z) < 500 ? 0xe9e6dc : R() < 0.6 ? 0x33302f : 0x6b5a48, soar, birds: [] };
    for (let k = 0; k < 14; k++) { const a = R() * 6.28, d = near(from, to); f.x = P.x + Math.sin(a) * d; f.z = P.z + Math.cos(a) * d; if (T.outside(f.x, f.z)) continue; if (kind === 'sky' || (T.surface(f.x, f.z) === 'grass' && !g.sees(f))) break; if (k === 13) f.wait = 6; }
    f.y = T.height(f.x, f.z) + (kind === 'sky' ? near(soar ? 45 : 28, soar ? 70 : 55) : 0); const n = soar ? 3 : kind === 'sky' ? 7 + Math.floor(R() * 5) : 6 + Math.floor(R() * 5);
    for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, r = Math.ceil(i / 2); f.birds.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: R() * 6.28, ox: kind === 'sky' ? (soar ? near(-22, 22) : s * r * 1.9 + near(-0.5, 0.5)) : near(-5, 5), oy: soar ? near(-8, 8) : near(-0.7, 0.7), oz: kind === 'sky' ? (soar ? near(-22, 22) : -r * 1.7 + near(-0.5, 0.5)) : near(-5, 5), beat: R() * 6.28, size: soar ? 1.5 : kind === 'sky' ? 1 : 0.5 }); }
    return f;
  }
  private put(x: number, y: number, z: number, yaw: number, size: number, flap: number, bank: number, nose: number, hue: THREE.Color) { if (this.n >= WINGS) return; const i = this.n++; this.at.setXYZW(i, x, y, z, yaw); this.form.setXYZW(i, size, flap, bank, nose); this.hue.setXYZ(i, hue.r, hue.g, hue.b); }
  /** day это доля дневного света, wet сила дождя. */
  step(dt: number, eye: THREE.Vector3, o: { haze: THREE.Color; veil: number; sun: THREE.Vector3; day: number; rain: number; fog: number; tall: number }) {
    const g = this.g, T = g.terrain, P = g.player, U = this.u; this.clock += dt; const t = (U.clock.value = this.clock), calm = (1 - o.rain) * (1 - o.fog); U.haze.value.copy(o.haze); U.light.value = 0.25 + 0.75 * o.day; U.veil.value = o.veil; U.sun.value.copy(o.sun); U.tall.value = o.tall; U.dust.value = o.day * calm * (T.land === 'high' ? 0.55 : 0.8);
    if ((this.check -= dt) <= 0) { this.check = 1.2; let n = 0; for (const q of this.trees) if (Math.abs(q.x - eye.x) < 42 && Math.abs(q.z - eye.z) < 42) n++; this.woods = Math.min(1, n / 26); }
    U.leaf.value += (this.woods * (0.75 + o.rain * 0.25) - U.leaf.value) * Math.min(1, dt * 0.6); this.n = 0;
    this.flocks.forEach((f, i) => {
      const d = dist2(f, P.pos); if (f.wait > 0) { if ((f.wait -= dt) <= 0) this.flocks[i] = this.flock(i < 3 ? 'sky' : 'ground', i < 3 ? 280 : 110, i < 3 ? 340 : 200); return; }
      if (f.kind === 'sky') {
        if (d > 380 || o.rain > 0.6) { f.wait = near(3, 14); return; } f.yaw += (f.turn + Math.sin(t * 0.13 + i * 2) * 0.03) * dt; const v = f.soar ? 6 : 9; f.x += Math.sin(f.yaw) * v * dt; f.z += Math.cos(f.yaw) * v * dt; const ground = T.height(f.x, f.z) + 24; if (f.y < ground) f.y += dt * 4; this.c.setHex(f.hue, THREE.NoColorSpace); const s = Math.sin(f.yaw), c = Math.cos(f.yaw), grow = smooth(375, 300, d);
        for (const b of f.birds) {
          // Парящие птицы кружат каждая сама, остальные держат строй и машут не в лад.
          if (f.soar) { const a = t * 0.24 + b.beat, r = 14 + b.ox * 0.4; this.put(f.x + Math.sin(a) * r + b.ox, f.y + b.oy + Math.sin(t * 0.2 + b.beat) * 2, f.z + Math.cos(a) * r + b.oz, a + 1.57, b.size * grow, 0.24 + Math.max(0, Math.sin(t * 0.37 + b.beat) - 0.86) * Math.sin(t * 9) * 4, 0.35, 0, this.c); continue; }
          const x = b.ox + Math.sin(t * 0.5 + b.beat) * 0.5, z = b.oz + Math.cos(t * 0.43 + b.beat) * 0.6, glide = smooth(0.2, 0.6, Math.sin(t * 0.45 + b.beat * 0.3)); this.put(f.x + c * x + s * z, f.y + b.oy + Math.sin(t * 0.7 + b.beat) * 0.4, f.z - s * x + c * z, f.yaw, b.size * grow, Math.sin(t * 8.5 + b.beat) * 0.75 * (1 - glide) + 0.16, f.turn * 3, 0, this.c);
        } return;
      }
      if (f.kind === 'ground') {
        if (d > 230 || o.day < 0.3 || o.rain > 0.6) { f.wait = near(4, 10); return; } this.c.setHex(f.hue, THREE.NoColorSpace);
        // Машина рядом: стая взлетает прочь от неё.
        if (d < 20 + Math.abs(P.speed) * 0.9) { f.kind = 'gone'; f.turn = 0; for (const b of f.birds) { b.x = f.x + b.ox; b.z = f.z + b.oz; b.y = T.height(b.x, b.z) + 0.15; const a = Math.atan2(b.x - P.pos.x, b.z - P.pos.z) + near(-0.5, 0.5), v = near(6, 9); b.vx = Math.sin(a) * v; b.vz = Math.cos(a) * v; b.vy = near(4, 6.5); } return; }
        for (const b of f.birds) { const peck = Math.sin(t * 0.8 + b.beat * 5) > 0.3 ? 0.5 + Math.sin(t * 7 + b.beat) * 0.25 : 0, x = f.x + b.ox, z = f.z + b.oz; this.put(x, T.height(x, z) + 0.22, z, b.yaw + Math.sin(t * 0.3 + b.beat) * 0.8, b.size * 0.9, -0.9, 0, -peck, this.c); } return;
      }
      if ((f.turn += dt) > 13) { f.wait = near(5, 14); return; } this.c.setHex(f.hue, THREE.NoColorSpace); const out = smooth(13, 10, f.turn);
      for (const b of f.birds) { b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vy += (1.4 - b.vy) * Math.min(1, dt * 0.7); this.put(b.x, b.y, b.z, Math.atan2(b.vx, b.vz), b.size * out, Math.sin(t * (13 - Math.min(5, f.turn)) + b.beat) * 0.85, 0, clamp(b.vy * 0.08, 0, 0.5), this.c); }
    });
    // Бабочки: только побережье, день и сухая погода. Живут над травой вокруг игрока, отставшие садятся на новое место.
    if (T.land === 'home' && calm > 0.6 && o.day > 0.5) {
      while (this.flies.length < FLIES) { const f = { x: 1e6, z: 0, hue: [0xe8a13a, 0xf0ead6, 0x6f8fc0, 0xd9683c][this.flies.length % 4]!, seed: R() * 90, size: near(0.13, 0.2) }; this.flies.push(f); }
      for (const f of this.flies) {
        const d = Math.hypot(f.x - eye.x, f.z - eye.z); if (d > 48 && dt) { const a = R() * 6.28, r = near(26, 44), x = eye.x + Math.sin(a) * r, z = eye.z + Math.cos(a) * r; if (T.surface(x, z) !== 'grass') continue; f.x = x; f.z = z; continue; }
        const q = t * 0.5 + f.seed, x = f.x + Math.sin(q) * 2.6 + Math.sin(q * 2.7) * 0.8, z = f.z + Math.cos(q * 0.8) * 2.6 + Math.cos(q * 3.1) * 0.7, y = T.height(x, z) + 0.95 + Math.sin(q * 2.2) * 0.4 + Math.abs(Math.sin(t * 5 + f.seed)) * 0.14; this.c.setHex(f.hue, THREE.NoColorSpace); this.put(x, y, z, q * 1.4 + Math.sin(q * 3) * 0.8, f.size * smooth(46, 38, d), Math.sin(t * 17 + f.seed) * 1.25 + 0.3, 0, 0.2, this.c);
      }
    }
    this.geo.instanceCount = this.n; this.at.needsUpdate = this.form.needsUpdate = this.hue.needsUpdate = true;
  }
}
