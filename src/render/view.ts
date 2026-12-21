/** Отображение: читает состояние симуляции и рисует его. Правил игры здесь нет. */
import * as THREE from 'three';
import type { Game, Thing } from '../sim/game';
import { GOODS, TOWNS, keys } from '../sim/data';
import { active } from '../sim/state';
import { clamp, lerp, smooth, type V3 } from '../sim/math';
import type { Vehicle } from '../sim/vehicle';
import { buildGround, Water } from './ground';
import { buildProps } from './props';
import { Fx } from './fx';
import { VehicleView, type Look } from './vehicles';
import { Builder } from './build';
import { C } from './palette';

const SKY: [number, number, number, number, number][] = [
  // время, небо, солнце, сила солнца, рассеянный свет
  [0, 0x1d2c3c, 0x8fb0d8, 0.75, 1.0], [0.2, 0x2f3f50, 0x9fb4d0, 0.8, 1.05], [0.27, 0xd9a58a, 0xffc090, 2.1, 1.2], [0.36, 0xb9cfc9, 0xfff0d6, 3.0, 1.5],
  [0.62, 0xc4cfbf, 0xfff2d8, 3.1, 1.5], [0.75, 0xe0a673, 0xffb070, 2.5, 1.25], [0.84, 0x6b5a6c, 0xc99aa0, 1.1, 1.05], [0.9, 0x24344a, 0x8fb0d8, 0.8, 1.0], [1, 0x1d2c3c, 0x8fb0d8, 0.75, 1.0],
];

export class View {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, 1, 1400); fx = new Fx();
  zoom = 64; chase = false; shake = 0; private sun = new THREE.DirectionalLight(0xffffff, 3); private hemi = new THREE.HemisphereLight(0xdfeaf0, 0x8a7448, 1.4); private lamp = new THREE.SpotLight(0xffe2a8, 0, 75, 0.5, 0.6, 1.1);
  private water = new Water(); private cars = new Map<Vehicle, VehicleView>(); private things = new Map<number, THREE.Object3D>(); private mines = new Map<number, THREE.Mesh>();
  private look = new THREE.Vector3(); private focus = new THREE.Vector3(); private time = 0; private rings: THREE.Mesh[] = []; private first = true; private ray = new THREE.Raycaster();
  private aimLine: THREE.Line; private chaseYaw = 0;

  constructor(canvas: HTMLCanvasElement, private g: Game) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.18;
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.25;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.lamp, this.lamp.target, buildGround(g.terrain), buildProps(g.terrain), this.water.mesh, this.fx.root);
    this.scene.fog = new THREE.Fog(0xffffff, 200, 700); this.scene.background = new THREE.Color();
    for (const id of keys(TOWNS)) {
      const t = TOWNS[id], r = new THREE.Mesh(new THREE.RingGeometry(25.4, 26.4, 48), new THREE.MeshBasicMaterial({ color: C.apple, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }));
      r.rotation.x = -Math.PI / 2; r.position.set(t.x, g.terrain.height(t.x, t.z) + 0.3, t.z); this.scene.add(r); this.rings.push(r);
    }
    this.aimLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]), new THREE.LineBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.85 })); this.aimLine.frustumCulled = false; this.scene.add(this.aimLine);
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6)); this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  private lookOf(v: Vehicle): Look {
    const s = this.g.state, mine = v === this.g.player, cargo: string[] = [];
    if (mine) { for (const c of s.contracts) if (!c.lost) for (let i = 0; i < c.slots; i++) cargo.push('#c9a15c'); for (const k of keys(s.cargo)) for (let i = 0; i < (s.cargo[k] ?? 0); i++) cargo.push(GOODS[k].color); }
    else if (v.state.kind === 'hauler') for (let i = 0; i < 12; i++) cargo.push(i % 3 ? '#c9a15c' : '#5b8a94');
    return { kind: v.state.kind, upgrades: { ...v.state.upgrades }, kit: v.state.kit, guns: [...v.state.guns], cargo, faction: v.faction };
  }
  private syncCars(a: number, dt: number) {
    const live = new Set<Vehicle>([this.g.player, ...this.g.npcs.map((n) => n.v)]);
    for (const [v, w] of this.cars) if (!live.has(v)) { this.scene.remove(w.root); w.dispose(); this.cars.delete(v); }
    for (const v of live) {
      let w = this.cars.get(v);
      if (!w || (v === this.g.player && this.dirty)) {
        const l = this.lookOf(v), key = JSON.stringify(l);
        if (!w || w.key !== key) { const spin = w?.spin ?? 0; if (w) { this.scene.remove(w.root); w.dispose(); } w = new VehicleView(v, l); w.key = key; w.spin = spin; this.cars.set(v, w); this.scene.add(w.root); }
      }
      w.sync(a, dt);
    }
    this.dirty = false;
  }
  dirty = false;

  private thingModel(t: Thing): THREE.Object3D {
    const g = new THREE.Group(), none = { engine: 0, front: 0, side: 0, rear: 0 };
    if (t.kind === 'stalled' || t.kind === 'wreck' || t.kind === 'wreckSmoke') {
      const kind = t.vehicle ?? (t.kind === 'stalled' ? 'light' : 'patrol'), w = new VehicleView(null, { kind, upgrades: none, kit: 'none', guns: [], cargo: t.kind === 'stalled' ? ['#5b8a94', '#c9a15c'] : [], faction: 'company' });
      w.root.position.y = 0.95; if (t.kind !== 'stalled') { w.root.rotation.z = 0.14; w.root.position.y = 0.7; w.root.traverse((o) => { if (o instanceof THREE.Mesh) o.material = burnt; }); }
      g.add(w.root);
    } else if (t.kind === 'checkpoint') g.add(new Builder().box(0.5, 1.5, 0.5, -6, 0.7, 0, C.company).box(11, 0.28, 0.28, 0, 1.35, 0, C.bone).box(1.6, 0.3, 0.3, -3, 1.35, 0, 0xb3402a).box(1.6, 0.3, 0.3, 0, 1.35, 0, 0xb3402a).box(1.6, 0.3, 0.3, 3, 1.35, 0, 0xb3402a).box(3, 2.6, 3, -9, 1.2, 1, C.company).box(3.6, 0.3, 3.6, -9, 2.6, 1, C.companyDark).cyl(0.08, 0.08, 6, -7, 3, -1, C.wood, 5).box(0.06, 1.1, 1.8, -7, 5.4, -0.1, C.bone).box(0.08, 0.35, 1.8, -7, 5.4, -0.1, C.company).mesh());
    else if (t.kind === 'pile') g.add(new Builder().box(1.2, 1, 1.2, 0, 0.5, 0, 0xc9a15c).box(1, 0.9, 1, 1.4, 0.45, 0.3, 0x5b8a94, 0, 0.5).box(1, 0.9, 1, 0.5, 1.4, 0.1, 0xb0603c, 0, 0.3).mesh());
    g.position.set(t.x, t.y, t.z); g.rotation.y = t.yaw; return g;
  }
  private syncThings(dt: number) {
    const live = new Set(this.g.things.map((t) => t.id));
    for (const [id, o] of this.things) if (!live.has(id)) { this.scene.remove(o); o.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); }); this.things.delete(id); }
    for (const t of this.g.things) {
      if (!this.things.has(t.id)) { const o = this.thingModel(t); this.scene.add(o); this.things.set(t.id, o); }
      if (t.kind === 'wreckSmoke' && Math.random() < dt * 14) this.fx.add(t.x, t.y + 1.5, t.z, { color: 0x2f2d2c, vx: 2 + Math.random(), vy: 5 + Math.random() * 2, vz: (Math.random() - 0.5) * 1.2, size: 1.4, grow: 1.5, life: 4 });
      if (t.kind === 'wreck' && Math.random() < dt * 6) this.fx.smoke(t.x, t.y + 1.4, t.z, true, 0.8);
      if (t.kind === 'stalled' && Math.random() < dt * 4) this.fx.smoke(t.x, t.y + 1.8, t.z, false, 0.6);
    }
    const ids = new Set(this.g.mines.map((m) => m.id));
    for (const [id, m] of this.mines) if (!ids.has(id)) { this.scene.remove(m); m.geometry.dispose(); this.mines.delete(id); }
    for (const m of this.g.mines) { let o = this.mines.get(m.id); if (!o) { o = new Builder().cyl(0.45, 0.55, 0.24, 0, 0.12, 0, C.dark, 8).cyl(0.15, 0.15, 0.16, 0, 0.3, 0, 0xff5a3c, 6).mesh(); o.position.set(m.pos.x, m.pos.y, m.pos.z); this.scene.add(o); this.mines.set(m.id, o); } o.scale.setScalar(m.arm > 0 ? 0.8 : 1.15 + Math.sin(this.time * 9) * 0.12); }
  }

  /** Точка под курсором. Если курсор на машине, берём её центр. */
  aim(nx: number, ny: number): V3 {
    this.ray.setFromCamera(new THREE.Vector2(nx, ny), this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction, p = new THREE.Vector3(); let best = 2.7, hit: V3 | null = null;
    for (const n of this.g.npcs) { const e = this.ray.ray.distanceToPoint(p.set(n.v.pos.x, n.v.pos.y, n.v.pos.z)); if (e < best) { best = e; hit = n.v.pos; } }
    if (hit) return { ...hit };
    const q = this.g.terrain.raycast(o, d); return { x: q.x, y: q.y + 0.9, z: q.z };
  }
  project(p: V3): { x: number; y: number; on: boolean } { const v = new THREE.Vector3(p.x, p.y, p.z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, on: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 }; }

  private camera(a: number, dt: number) {
    const v = this.g.player, x = lerp(v.prevPos.x, v.pos.x, a), y = lerp(v.prevPos.y, v.pos.y, a), z = lerp(v.prevPos.z, v.pos.z, a), k = this.first ? 1 : 1 - Math.exp(-dt * 2.6);
    const lead = this.chase ? 0 : 0.55; this.look.lerp(new THREE.Vector3(v.vel.x * lead, 0, v.vel.z * lead), k);
    this.focus.set(x + this.look.x, y, z + this.look.z); this.shake = Math.max(0, this.shake - dt * 2.4); const s = this.shake * this.shake, r = () => (Math.random() - 0.5) * s;
    if (this.chase) {
      let d = v.yaw - this.chaseYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.chaseYaw += d * (this.first ? 1 : 1 - Math.exp(-dt * 4)); const L = 7 + this.zoom * 0.09, H = 3.4 + this.zoom * 0.035, cx = x - Math.sin(this.chaseYaw) * L, cz = z - Math.cos(this.chaseYaw) * L;
      this.cam.fov = 58; this.cam.position.set(cx + r(), Math.max(y + H, this.g.terrain.height(cx, cz) + 1.6) + r(), cz); this.cam.lookAt(x + Math.sin(this.chaseYaw) * 12, y + 0.8, z + Math.cos(this.chaseYaw) * 12);
    } else {
      const pitch = (50 * Math.PI) / 180, D = this.zoom * Math.max(1, 1.3 / this.cam.aspect); this.cam.fov = 30; this.cam.position.set(this.focus.x + r(), y + Math.sin(pitch) * D + r(), this.focus.z + Math.cos(pitch) * D); this.cam.lookAt(this.focus);
    }
    this.cam.updateProjectionMatrix(); this.first = false;
  }
  private light() {
    const t = this.g.state.time; let i = 0; while (i < SKY.length - 2 && SKY[i + 1]![0] < t) i++;
    const a = SKY[i]!, b = SKY[i + 1]!, k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), sky = c1.setHex(a[1]).lerp(c2.setHex(b[1]), k);
    (this.scene.background as THREE.Color).copy(sky); const fog = this.scene.fog as THREE.Fog; fog.color.copy(sky); fog.near = this.chase ? 110 : this.zoom + 60; fog.far = this.chase ? 620 : this.zoom + 330;
    this.sun.color.setHex(a[2]).lerp(c2.setHex(b[2]), k); this.sun.intensity = lerp(a[3], b[3], k); this.hemi.intensity = lerp(a[4], b[4], k);
    const day = clamp((t - 0.24) / 0.6, 0.12, 0.88), ang = Math.PI * day, f = this.g.player.pos, R = 52 + this.zoom * 0.35, cam = this.sun.shadow.camera;
    this.sun.target.position.set(f.x + this.look.x, f.y, f.z + this.look.z); this.sun.position.set(f.x + this.look.x + Math.cos(ang) * 90, f.y + 35 + Math.sin(ang) * 85, f.z + this.look.z - 45); cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 5; cam.far = 260; cam.updateProjectionMatrix();
    const v = this.g.player, dark = 1 - smooth(0.2, 0.3, t) * (1 - smooth(0.76, 0.85, t)), h = v.toWorld({ x: 0, y: 0.6, z: v.half[2] }), e = v.toWorld({ x: 0, y: -1.2, z: 24 }); this.lamp.intensity = dark * 260; this.lamp.position.set(h.x, h.y, h.z); this.lamp.target.position.set(e.x, e.y, e.z);
  }
  render(alpha: number, dt: number) {
    this.time += dt; const driving = this.g.mode === 'drive';
    this.camera(alpha, dt); this.light(); this.syncCars(alpha, dt); this.syncThings(driving ? dt : 0); this.water.step(this.time);
    if (driving) { this.fx.trail(this.g, dt); this.fx.step(dt, this.g.shots, alpha); }
    for (const r of this.rings) (r.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(this.time * 3) * 0.25;
    const bull = this.g.npcs.find((n) => n.brain.windup > 0 && n.brain.aimLock); this.aimLine.visible = !!bull;
    if (bull) { const m = bull.v.muzzle(0), p = bull.brain.aimLock!, at = this.aimLine.geometry.getAttribute('position') as THREE.BufferAttribute; at.setXYZ(0, m.x, m.y, m.z); at.setXYZ(1, p.x, p.y, p.z); at.needsUpdate = true; }
    this.renderer.render(this.scene, this.cam);
  }
  compile() { void active(this.g.state); this.renderer.compile(this.scene, this.cam); }
}
const c1 = new THREE.Color(), c2 = new THREE.Color(), burnt = new THREE.MeshLambertMaterial({ color: 0x3b3734, flatShading: true });
