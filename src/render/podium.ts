/** Подиум в гараже: отдельная маленькая сцена, где машина медленно поворачивается. */
import * as THREE from 'three';
import { VEHICLES } from '../sim/data';
import type { VehicleState } from '../sim/state';
import { Builder } from './build';
import { C } from './palette';
import { VehicleView } from './vehicles';

export class Podium {
  readonly canvas = document.createElement('canvas');
  private renderer: THREE.WebGLRenderer | null = null; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(30, 1, 0.5, 80); private table = new THREE.Group();
  private car: VehicleView | null = null; private key = ''; private yaw = 0.7; private drag = false; private w = 0; private h = 0; private drop = 0; private rest = 0; private turn = 0; private plate = -1; /** Рисует процессор: без теней, помельче и только когда что-то меняется. */ soft = false;

  constructor() {
    this.canvas.className = 'podium'; this.canvas.setAttribute('aria-label', 'Машина на подиуме. Потяните, чтобы повернуть.');
    this.canvas.addEventListener('pointerdown', (e) => { this.drag = true; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener('pointermove', (e) => { if (this.drag) this.yaw += e.movementX * 0.01; });
    for (const n of ['pointerup', 'pointercancel']) this.canvas.addEventListener(n, () => { this.drag = false; });
  }
  /** Контекст WebGL создаём при первом входе в гараж, чтобы не занимать память в дороге. */
  private start() {
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !this.soft, powerPreference: 'high-performance' }); r.shadowMap.enabled = !this.soft; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; this.renderer = r;
    this.scene.background = new THREE.Color(0x1f1b16); this.scene.fog = new THREE.Fog(0x1f1b16, 16, 34);
    const lamp = new THREE.SpotLight(0xffd9a0, 420, 40, 0.62, 0.7, 1.7); lamp.position.set(3.5, 11, 5); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.002; lamp.shadow.normalBias = 0.05;
    const rim = new THREE.DirectionalLight(0x8fb6c4, 1.1); rim.position.set(-8, 5, -6);
    this.scene.add(new THREE.HemisphereLight(0xe8dcc4, 0x4a3a28, 1.25), lamp, rim);
    const disc = new Builder().cyl(4.1, 4.3, 0.34, 0, 0.17, 0, C.iron, 28).cyl(3.85, 3.85, 0.06, 0, 0.36, 0, 0x6a5238, 28);
    for (let i = 0; i < 28; i++) disc.cyl(0.07, 0.07, 0.08, Math.sin(i * 0.2244) * 3.98, 0.37, Math.cos(i * 0.2244) * 3.98, C.brass, 6);
    for (const x of [-1.3, 1.3]) disc.box(0.36, 0.05, 6.6, x, 0.41, 0, 0x3a3029);
    this.table.add(disc.mesh());
    // Мастерская вокруг: доски, верстак, бочки, цепь с крюком.
    const room = new Builder().box(40, 0.1, 40, 0, -0.05, 0, 0x4d4030);
    for (let i = -9; i <= 9; i++) room.box(1.42, 9, 0.2, i * 1.46, 4.5, -7.2 + (i % 2) * 0.05, i % 3 ? 0x5b4632 : 0x4c3a2a);
    room.box(28, 0.3, 0.4, 0, 6.4, -7, 0x3a2c20).box(5, 0.2, 1.4, -5.6, 1.5, -6, C.wood).box(0.25, 1.5, 1.2, -7.8, 0.75, -6, C.wood).box(0.25, 1.5, 1.2, -3.4, 0.75, -6, C.wood).box(0.9, 0.5, 0.6, -6.4, 1.85, -6, C.iron).cyl(0.2, 0.25, 0.5, -4.6, 1.85, -6, C.copper, 8);
    for (const [x, z, c] of [[5.4, -5.8, C.rust], [6.6, -5.4, 0x5c6b4a], [6, -4.4, C.company]] as const) room.cyl(0.55, 0.55, 1.5, x, 0.75, z, c, 10).cyl(0.58, 0.58, 0.08, x, 1.1, z, C.iron, 10);
    for (let i = 0; i < 4; i++) room.cyl(0.62, 0.62, 0.34, -7, 0.2 + i * 0.35, -3.6, C.tyre, 12);
    for (let i = 0; i < 6; i++) room.box(0.1, 0.9 + (i % 3) * 0.25, 0.06, 1.2 + i * 0.5, 3.6, -7, i % 2 ? C.iron : C.brass, 0, 0, (i % 3) * 0.12);
    for (let i = 0; i < 14; i++) room.box(0.1, 0.22, 0.06, 3.4, 9 - i * 0.24, -5, C.iron, 0, i * 1.57); room.cyl(0.05, 0.12, 0.5, 3.4, 5.5, -5, C.iron, 6);
    const back = room.weather(0, 5, 0.22).mesh(); back.traverse((o) => { o.castShadow = false; o.receiveShadow = true; });
    this.scene.add(back, this.table);
  }
  mount(slot: HTMLElement) { if (!this.renderer) this.start(); if (this.canvas.parentElement !== slot) { this.rest = 0; slot.append(this.canvas); this.w = 0; } }
  /** Показывает машину с её улучшениями. Новая машина чуть опускается на диск. */
  show(v: VehicleState) {
    const look = { kind: v.kind, cab: v.cab, bed: v.bed, upgrades: { ...v.upgrades }, kit: v.kit, guns: [...v.guns], cargo: [], faction: 'player' as const }, key = JSON.stringify(look); if (key === this.key) return;
    if (this.car?.look.kind !== v.kind) this.drop = 0.5; this.key = key; this.rest = 0;
    if (this.car) { this.table.remove(this.car.root); this.car.dispose(); }
    this.car = new VehicleView(null, look); this.table.add(this.car.root);
  }
  step(dt: number) {
    const slot = this.canvas.parentElement; if (!this.renderer || !slot?.isConnected) return;
    const w = slot.clientWidth, h = slot.clientHeight; if (!w || !h) return;
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setPixelRatio(this.soft ? 0.7 : Math.min(devicePixelRatio, 1.5)); this.renderer.setSize(w, h, false); this.rest = 0; }
    const plate = document.getElementById('stats')?.offsetHeight ?? 0; if (plate !== this.plate) { this.plate = plate; this.rest = 0; }
    // Машина крутится медленно: тридцати кадров в секунду хватает. Без видеокарты стоит, пока её не потянут мышью.
    this.turn += dt; this.rest -= dt; if (!this.drag && !this.drop && this.rest > 0) return; const spent = this.turn; this.turn = 0; this.rest = this.soft ? 1e9 : 1 / 31;
    if (!this.drag && !this.soft) this.yaw += spent * 0.32; this.table.rotation.y = this.yaw; this.drop = Math.max(0, this.drop - spent * 1.6);
    if (this.car) { const s = VEHICLES[this.car.look.kind]; this.car.root.position.y = 0.43 + s.size[1]! / 2 + 0.1 + s.wheelRadius + this.drop * this.drop * 3; }
    const seen = Math.max(h * 0.4, h - plate - 16), far = Math.max(9.8, (15.6 * seen) / w);
    // Машина стоит в свободной части окна, над табличкой с характеристиками. На узком подиуме камера отъезжает.
    this.cam.aspect = w / seen; this.cam.setViewOffset(w, seen, 0, 0, w, h); this.cam.position.set(0, 1.9 + far * 0.27, far); this.cam.lookAt(0, 1.45, 0); this.cam.updateProjectionMatrix();
    this.renderer.render(this.scene, this.cam);
  }
}
