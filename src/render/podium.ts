/** Мастерская на экране машины: машину можно осмотреть со всех сторон, а слоты стоят по краям. Ещё здесь снимки деталей для карточек. */
import * as THREE from 'three';
import { VEHICLES } from '../sim/data';
import type { VehicleState } from '../sim/state';
import { Snapshot } from './offscreen';
import { Builder } from './build';
import { C } from './palette';
import type { Faction } from '../sim/vehicle';
import { VehicleView, frameOf, lookOf } from './vehicles';

/** Что снимаем на карточку. */
export type Focus = 'car' | 'cab' | 'bed' | 'wheels' | 'ram';
/** Откуда смотрим сначала: спереди сбоку и чуть сверху. Наклон ограничен полом и видом прямо сверху. */
const YAW = -0.7, PITCH = 0.42, LOW = 0.06, HIGH = 1.5;
export class Podium {
  readonly canvas = document.createElement('canvas');
  private renderer: THREE.WebGLRenderer | null = null; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(30, 1, 0.5, 80); private table = new THREE.Group();
  private car: VehicleView | null = null; private key = ''; private yaw = YAW; private pitch = PITCH; private drag = false; private corners: { mesh: THREE.Object3D; x: number; z: number }[] = []; private w = 0; private h = 0; private drop = 0; private dirty = true; private room = new THREE.Group(); private shots = new Map<string, string>(); private queue: { key: string; v: VehicleState; what: Focus }[] = []; /** Рисует процессор: без теней и помельче. */ soft = false;

  /** На Switch один контекст WebGL на всю игру: мастерскую рисует рендер дороги, а сюда попадает готовая картинка. */ host: THREE.WebGLRenderer | null = null; private photo = new Snapshot();

  constructor() {
    this.canvas.className = 'podium'; this.canvas.setAttribute('aria-label', 'Ваша машина. Потяните в любую сторону, чтобы повернуть и наклонить, двойной щелчок вернёт вид.');
    this.canvas.addEventListener('pointerdown', (e) => { this.drag = true; if (e.pointerType !== 'pad') this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener('pointermove', (e) => { if (this.drag) { this.yaw += e.movementX * 0.01; this.pitch = Math.min(HIGH, Math.max(LOW, this.pitch + e.movementY * 0.008)); this.dirty = true; } });
    this.canvas.addEventListener('dblclick', () => { this.yaw = YAW; this.pitch = PITCH; this.dirty = true; });
    for (const n of ['pointerup', 'pointercancel']) this.canvas.addEventListener(n, () => { this.drag = false; });
  }
  /** Контекст WebGL создаём при первом входе в гараж, чтобы не занимать память в дороге. */
  private start() {
    if (this.host) this.renderer = this.host; else {
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !this.soft, powerPreference: 'high-performance', preserveDrawingBuffer: true }); r.shadowMap.enabled = !this.soft; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; this.renderer = r;
    }
    this.scene.background = new THREE.Color(0x1f1b16); this.scene.fog = new THREE.Fog(0x1f1b16, 16, 34);
    const lamp = new THREE.SpotLight(0xffd9a0, 420, 40, 0.62, 0.7, 1.7); lamp.position.set(4.5, 11, 3); lamp.castShadow = !this.host; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.002; lamp.shadow.normalBias = 0.05;
    const rim = new THREE.DirectionalLight(0x8fb6c4, 1.1); rim.position.set(-8, 5, -6);
    // Свет от зрителя: камера стоит на месте, крутится диск, и ближний борт всегда виден.
    const fill = new THREE.DirectionalLight(0xfff0d8, 1.3); fill.position.set(-3, 4, 10);
    this.scene.add(new THREE.HemisphereLight(0xe8dcc4, 0x4a3a28, 1.4), lamp, rim, fill);
    const disc = new Builder().cyl(4.1, 4.3, 0.34, 0, 0.17, 0, C.iron, 28).cyl(3.85, 3.85, 0.06, 0, 0.36, 0, 0x4b5150, 28);
    for (let i = 0; i < 28; i++) disc.cyl(0.07, 0.07, 0.08, Math.sin(i * 0.2244) * 3.98, 0.37, Math.cos(i * 0.2244) * 3.98, C.brass, 6);
    for (const x of [-1.3, 1.3]) disc.box(0.36, 0.05, 6.6, x, 0.41, 0, 0x363a39);
    this.table.add(disc.mesh());
    // Пол мастерской: доски, пятна масла, бочки и колёса по углам.
    const room = new Builder().box(40, 0.1, 40, 0, -0.05, 0, 0x3a3127); for (let i = -9; i <= 9; i++) room.box(1.3, 0.05, 30, i * 1.42, 0.02, 0, i % 3 ? 0x3d3830 : 0x35312a);
    const back = room.weather(0, 5, 0.22).mesh(); back.traverse((o) => { o.castShadow = false; o.receiveShadow = true; });
    const corner = (x: number, z: number, b: Builder) => { const mesh = b.weather(0, 5, 0.22).mesh(); this.corners.push({ mesh, x, z }); this.room.add(mesh); };
    for (const [x, z, c] of [[4.6, -4.6, C.rust], [-4.7, 4.4, 0x5c6b4a], [4.9, 4.7, C.company]] as const) corner(x, z, new Builder().cyl(0.55, 0.55, 1.1, x, 0.55, z, c, 10).cyl(0.4, 0.4, 0.08, x, 1.12, z, C.iron, 10));
    const pile = new Builder(); for (let i = 0; i < 3; i++) pile.cyl(0.62, 0.62, 0.34, -4.7, 0.2 + i * 0.35, -4.5, C.tyre, 12); corner(-4.7, -4.5, pile);
    this.room.add(back); this.table.add(this.room); this.scene.add(this.table);
  }
  mount(slot: HTMLElement) { if (!this.renderer) this.start(); if (this.canvas.parentElement !== slot) { slot.append(this.canvas); this.dirty = true; } }
  /** Показывает машину с её улучшениями. Новая машина чуть опускается на диск. */
  show(v: VehicleState, faction: Faction = 'player') {
    const look = lookOf(v, faction), key = JSON.stringify(look); if (key === this.key) return;
    if (frameOf(this.car?.look ?? look) !== frameOf(look)) { this.yaw = YAW; this.pitch = PITCH; this.drop = 0.5; } this.key = key; this.dirty = true;
    if (this.car) { this.table.remove(this.car.root); this.car.dispose(); }
    this.car = new VehicleView(null, look); this.table.add(this.car.root);
  }
  /** Снимок детали на машине. Готовый отдаёт сразу, остальные снимает по одному за кадр и подставляет в img[data-shot]. */
  shot(v: VehicleState, what: Focus): { key: string; url: string } {
    const bare = { ...v, guns: what === 'car' ? v.guns : v.guns.map(() => null), trophy: undefined, emblem: undefined }, key = `${what}|${JSON.stringify(lookOf(bare, 'player'))}`, url = this.shots.get(key) ?? '';
    if (!url && !this.queue.some((q) => q.key === key)) this.queue.push({ key, v: structuredClone(bare), what }); return { key, url };
  }
  private snap({ key, v, what }: { key: string; v: VehicleState; what: Focus }) {
    const r = this.renderer!, look = lookOf(v, 'player'), car = new VehicleView(null, look), s = VEHICLES[frameOf(look)], [W, H, L] = s.size as [number, number, number], old = this.scene.background, w = Math.min(176, this.w), h = Math.round(w * 0.7);
    // Камера смотрит туда, где деталь: на нос, на корму или на колесо сбоку.
    const A = { car: [0, 0.2, 0, 0.75, 0.34, L * 1.42], cab: [0, H * 0.35, L * 0.2, 0.7, 0.36, L * 0.86], bed: [0, H * 0.2, -L * 0.24, 2.35, 0.62, L * 0.92], wheels: [W * 0.5, -H * 0.55, -s.wheelbase * 0.72, 1.25, 0.12, s.wheelRadius * 7.4], ram: [0, -H * 0.2, L * 0.46, 0.62, 0.26, L * 0.66] }[what] as [number, number, number, number, number, number];
    this.table.visible = false; this.scene.background = new THREE.Color(0xb9a980); this.scene.fog = null; this.scene.add(car.root); this.cam.aspect = w / h; this.cam.clearViewOffset();
    const at = new THREE.Vector3(A[0], A[1], A[2]), d = A[5] * 1.35; this.cam.position.set(at.x + Math.sin(A[3]) * Math.cos(A[4]) * d, at.y + Math.sin(A[4]) * d, at.z + Math.cos(A[3]) * Math.cos(A[4]) * d); this.cam.lookAt(at); this.cam.updateProjectionMatrix();
    const c = document.createElement('canvas');
    if (this.host) this.photo.take(r, this.scene, this.cam, c, w, h); else {
    r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h); r.setScissorTest(true); r.render(this.scene, this.cam); r.setScissorTest(false); r.setViewport(0, 0, this.w, this.h);
    const k = r.getPixelRatio(); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d')!.drawImage(this.canvas, 0, this.canvas.height - c.height, c.width, c.height, 0, 0, c.width, c.height);
    }
    const url = c.toDataURL('image/jpeg', 0.85);
    this.scene.remove(car.root); car.dispose(); this.scene.background = old; this.table.visible = true; this.shots.set(key, url); this.dirty = true;
    for (const i of document.querySelectorAll<HTMLImageElement>('img[data-shot]')) if (i.dataset.shot === key) { if (this.host) { const n = document.createElement('img'); n.src = url; i.replaceWith(n); } else i.src = url; }
  }
  step(dt: number) {
    const slot = this.canvas.parentElement; if (!this.renderer || !slot?.isConnected) return;
    const w = Math.round(slot.clientWidth), h = Math.round(slot.clientHeight); if (!w || !h) return;
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.dirty = true; if (!this.host) { this.renderer.setPixelRatio(this.soft ? 0.8 : Math.min(devicePixelRatio, 1.75)); this.renderer.setSize(w, h, false); } }
    const q = this.queue.shift(); if (q) this.snap(q);
    // Кадр рисуется, только когда что-то поменялось: машина стоит, пока её не тронут.
    if (!this.dirty && !this.drop) return; this.dirty = false; this.drop = Math.max(0, this.drop - dt * 1.8); this.table.rotation.y = this.yaw; if (!this.car) return;
    const s = VEHICLES[frameOf(this.car.look)], [W, H, L] = s.size as [number, number, number], tv = Math.tan((this.cam.fov * Math.PI) / 360), th = (tv * w) / h, base = 0.43 + s.wheelRadius + 0.1, mid = base + H * 0.62; this.car.root.position.y = base + H / 2 + this.drop * this.drop * 3;
    // Отдаляемся ровно настолько, чтобы машина с орудием влезла в окно при любом повороте: тогда она не прыгает в размере, пока её крутят.
    const sin = Math.sin(this.pitch), cos = Math.cos(this.pitch), round = Math.hypot(W, L) / 2, tall = H * 0.62 + 0.75, far = Math.max(round / th + round * cos * 0.6, (tall * cos + round * sin) / tv + (round * cos + tall * sin) * 0.6) * 1.04;
    // Бочки между камерой и машиной прячем, чтобы не заслоняли.
    for (const c of this.corners) c.mesh.visible = -Math.sin(this.yaw) * c.x + Math.cos(this.yaw) * c.z < 1.5 || sin > 0.85;
    this.cam.up.set(0, 1, 0); this.cam.aspect = w / h; this.cam.position.set(0, mid + sin * far, cos * far); this.cam.lookAt(0, mid, 0); this.cam.updateProjectionMatrix(); if (this.host) this.photo.take(this.host, this.scene, this.cam, this.canvas, w, h); else this.renderer.render(this.scene, this.cam);
  }
}
