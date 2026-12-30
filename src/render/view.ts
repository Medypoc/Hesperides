/** Отображение: читает состояние симуляции и рисует его. Правил игры здесь нет. */
import * as THREE from 'three';
import type { Game, Thing } from '../sim/game';
import { FACTIONS, TOWNS, keys, type TownId } from '../sim/data';
import { owner } from '../sim/echo';
import { active, lamps, newVehicle } from '../sim/state';
import { ITEMS, area } from '../sim/trunk';
import { clamp, wrap, dist2, lerp, smooth, type V3 } from '../sim/math';
import type { Vehicle } from '../sim/vehicle';
import { buildGround, Water, type Ground } from './ground';
import { buildProps } from './props';
import { Folk } from './folk';
import { Signs } from './signs';
import { Fx } from './fx';
import { Tracks } from './tracks';
import { Life } from './life';
import { Lamps, Storm } from './night';
import { VehicleView, lookOf, type Look } from './vehicles';
import { Builder } from './build';
import { GiantView } from './giants';
import type { FactionId } from '../sim/data';
import { RELICS } from './relics';
import { awning, claim, outpost } from './henley';
import { GuardView } from './guard';
import { Rain, sceneModel } from './scenes';
import { C } from './palette';
import { Outline } from './outline';
import { Eyes, frame, type Scatter } from './scatter';
import type { Quality } from './quality';
import { Sky } from './sky';
import { AIR, Rays, tone } from './air';
import { Reel, type Bulk } from './reel';
import { SKIN, CANOPY, char, dyed, flagShade, plain } from './surface';
import { cloth as clothSkin } from './skins';

const SKY: [number, number, number, number, number][] = [
  // время, небо, солнце, сила солнца, рассеянный свет
  [0, 0x1d2c3c, 0x8fb0d8, 0.75, 1.0], [0.2, 0x2f3f50, 0x9fb4d0, 0.8, 1.05], [0.27, 0xd9a58a, 0xffc090, 2.1, 1.2], [0.36, 0xb9cfc9, 0xfff0d6, 3.0, 1.5],
  [0.62, 0xc4cfbf, 0xfff2d8, 3.1, 1.5], [0.75, 0xe0a673, 0xffb070, 2.5, 1.25], [0.84, 0x6b5a6c, 0xc99aa0, 1.1, 1.05], [0.9, 0x24344a, 0x8fb0d8, 0.8, 1.0], [1, 0x1d2c3c, 0x8fb0d8, 0.75, 1.0],
];

export class View {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, 1, 1500); fx = new Fx();
  zoom = 64; chase = true; camYaw = 0; camPitch = -0.13; private dist = 12; private beams: THREE.Mesh[] = []; shake = 0; private sun = new THREE.DirectionalLight(0xffffff, 3); private hemi = new THREE.HemisphereLight(0xdfeaf0, 0x8a7448, 1.4); private lamp = new THREE.SpotLight(0xffe2a8, 0, 75, 0.5, 0.6, 1.1);
  private water = new Water(); private sky = new Sky(); /** Мягкий свет: ярче рассеянный, размытые тени, живое небо. Выключается в настройках. */ private soft = true; private storm = new Rain(); private cars = new Map<Vehicle, VehicleView | GiantView>(); private things = new Map<number, THREE.Object3D>(); private mines = new Map<number, THREE.Mesh>();
  private look = new THREE.Vector3(); private focus = new THREE.Vector3(); private time = 0; private rings: THREE.Mesh[] = []; private first = true; private ray = new THREE.Raycaster();
  private aimLine: THREE.Line; private land!: Ground; private props: Scatter[] = []; private homes: Scatter[] = []; /** Прячет сломанный предмет. */ smash: (i: number) => void = () => {}; private eyes!: Eyes; private folk!: Folk; private world: THREE.Object3D[] = []; private count = 0;

  constructor(canvas: HTMLCanvasElement, private g: Game, private q: Quality) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !q.soft, stencil: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.18;
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.25;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene.add(this.sky.mesh, this.sun, this.sun.target, this.hemi, this.lamp, this.lamp.target, this.bolts.mesh, this.tracks.mesh, this.water.mesh, this.fx.root, this.storm.mesh);
    this.scene.fog = new THREE.Fog(0xffffff, 200, 700); this.scene.background = new THREE.Color();
    this.settle();
    this.aimLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]), new THREE.LineBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.85 })); this.aimLine.frustumCulled = false; this.scene.add(this.aimLine);
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 60, 20, 1, true), new THREE.MeshBasicMaterial({ color: C.apple, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, fog: false })); m.visible = false; this.scene.add(m); this.beams.push(m); }
    q.onChange = () => this.tune(); this.faceCar(); this.tune();
  }
  /** Знаки над людьми. */ private signs: Signs | null = null; private hang() { const s = new Signs(this.g); this.scene.add(s.root); return s; }
  /** Строит землю той локации, в которой стоит игрок, а прежнюю убирает. */
  settle() {
    const g = this.g; for (const o of this.world) { o.removeFromParent(); o.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); }); } for (const p of this.props) p.dispose(); this.folk?.dispose(); this.land?.grass.dispose(); this.world = []; this.rings = []; this.flags = [];
    frame(g.terrain); this.land = buildGround(g.terrain); const props = buildProps(g.terrain); this.props = props.list; this.homes = props.homes; this.bulk = props.bulk; this.smash = props.hide; this.eyes = new Eyes((x, z) => g.terrain.height(x, z)); this.folk = new Folk(g); this.world.push(this.land.root, props.root, this.folk.root); this.scene.add(this.land.root, props.root, this.folk.root);
    for (const id of g.terrain.towns) {
      const t = TOWNS[id], r = new THREE.Mesh(new THREE.RingGeometry(25.4, 26.4, 48), new THREE.MeshBasicMaterial({ color: C.apple, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }));
      r.rotation.x = -Math.PI / 2; r.position.set(t.x, g.terrain.height(t.x, t.z) + 0.3, t.z); this.scene.add(r); this.rings.push(r); this.world.push(r);
      // Флаг над площадью показывает, кто держит город. В Порт-Мёрси его убрали по отзыву: он стоял посреди проезда.
      if (id === 'port') continue;
      const pole = new Builder().cyl(0.12, 0.16, 15, 0, 7.5, 0, C.wood, 6).mesh(), cloth = new THREE.Mesh(new Builder().sail(0.08, 2.4, 4.4, 0, 13.4, 2.3, 0xffffff, 0).clad(clothSkin).geo(), dyed()), at = [t.x + 16, t.z + 16] as const; pole.material = plain; pole.position.set(at[0], g.terrain.height(...at), at[1]); cloth.castShadow = true; cloth.customDepthMaterial = flagShade; pole.add(cloth); this.scene.add(pole); this.world.push(pole); this.flags.push([id, cloth]);
    }
    this.dirty = true; this.first = true; this.tracks.clear(); this.life?.settle(); this.lamps?.dispose(); this.lamps = new Lamps(g.terrain); this.scene.add(this.lamps.root); this.water.survey(g.terrain);
  }
  /** После смены локации: новая земля, прежний вид. */
  move() { this.settle(); this.faceCar(); this.tune(); }
  /** Применяет ступень качества: размер картинки, дальность, тени и густоту мелочи. */
  private tune() {
    SKIN.detail.value = this.q.level.skin; const l = this.q.level, S = this.sun.shadow; this.sun.castShadow = l.shadow > 0; if (l.shadow && S.mapSize.x !== l.shadow) { S.mapSize.set(l.shadow, l.shadow); S.map?.dispose(); S.map = null; }
    this.eyes.sight = l.sight; this.eyes.shadows = l.shadow > 0; for (const p of this.props) p.thin = p.range < 200 ? Math.max(0.3, l.thin) : 1; for (const p of this.homes) p.swap = l.homes; this.land.grass.range = l.grass; this.land.grass.thin = l.thin; this.count = 0; this.resize();
  }
  /** Включает и выключает мягкий свет. */
  mellow(on: boolean) { this.soft = on; AIR.on.value = on ? 1 : 0; AIR.airBase.value = this.g.player.pos.y; this.sky.mesh.visible = on; SKIN.soft.value = on ? 1 : 0; this.sun.shadow.radius = on ? 1.5 : 1; this.hemi.groundColor.setHex(on ? 0xa48c68 : 0x8a7448); this.count = 0; }
  /** Место, занятое предметами: по нему заставка ищет свободный путь для камеры. */ private bulk: Bulk[] = []; /** Заставка в меню. */ reel: Reel | null = null; private own: { g: Game; chase: boolean } | null = null;
  /** Включает заставку: вместо игры рисуем машину игрока на дороге. Возвращает false, если снять её негде. */
  film(on: boolean): boolean {
    if (on === !!this.reel) return on;
    if (on) { const reel = new Reel(this.g, this.bulk, this.ground); if (reel.empty) return false; this.own = { g: this.g, chase: this.chase }; this.reel = reel; this.g = reel.g; this.chase = true; }
    else { this.g = this.own!.g; this.chase = this.own!.chase; this.own = this.reel = null; this.cam.clearViewOffset(); this.renderer.domElement.style.opacity = ''; this.faceCar(); }
    if (this.life) this.life.g = this.g; if (this.signs) this.signs.root.visible = !on; for (const o of this.rings) o.visible = !on; this.mark = null; this.dirty = this.first = true; this.count = 0; this.tracks.clear(); this.look.set(0, 0, 0); return on;
  }
  /** Угол обзора по горизонтали, половина. Симуляции нужно знать, что игрок сейчас видит. */
  eye() { return this.chase ? { yaw: this.camYaw, half: Math.atan(Math.tan((58 * Math.PI) / 360) * this.cam.aspect), far: this.q.level.sight } : { yaw: this.camYaw, half: Math.PI, far: this.zoom + 60 }; }
  /** Ставит взгляд за корму: после города и при смене вида. */
  faceCar() { this.camYaw = this.g.player.yaw; this.camPitch = -0.13; }
  /** Плавно поворачивает взгляд на точку: `k` это скорость, доля пути за секунду растёт вместе с ней. */
  follow(p: V3, dt: number, k: number, tilt = true) {
    const v = this.g.player, o = this.at(v), y = o.y + 1.55 + v.spec.size[1]! * 0.55, w = 1 - Math.exp(-dt * k), d = Math.hypot(p.x - o.x, p.z - o.z); if (d < 2) return;
    this.camYaw += wrap(Math.atan2(p.x - o.x, p.z - o.z) - this.camYaw) * w; if (tilt) this.camPitch += (clamp(Math.atan2(p.y - y, d), -0.62, 0.3) - this.camPitch) * w;
  }
  turn(yaw: number, pitch: number) { this.camYaw += yaw; this.camPitch = clamp(this.camPitch + pitch, -0.62, 0.3); }
  private gaze() { const c = Math.cos(this.camPitch); return { x: Math.sin(this.camYaw) * c, y: Math.sin(this.camPitch), z: Math.cos(this.camYaw) * c }; }
  /** Столбы света над целями заданий и вешками гонки. */
  /** Столбы света над целями. Как только началась погоня, бой или проводы, столб гаснет, решение по отзыву: машину видно и так, а метка есть на карте. */
  private marks() {
    if (this.reel) { for (const m of this.beams) m.visible = false; return; }
    const p = this.g.player.pos, list = this.g.quests.targets().filter((t) => !t.rides);
    this.beams.forEach((m, i) => {
      const t = list[i]; m.visible = !!t && dist2(t, p) < 420 && !keys(TOWNS).some((id) => dist2(TOWNS[id], t) < 5); if (!m.visible || !t) return;
      const race = this.g.quests.racing(), R = race ? 9 : 3.2; m.position.set(t.x, this.g.terrain.height(t.x, t.z) + (race ? 5 : 28), t.z); m.scale.set(R, race ? 0.2 : 1, R);
      const mat = m.material as THREE.MeshBasicMaterial; mat.color.setHex(t.story ? C.apple : 0xb06cf0); mat.opacity = 0.24 + Math.sin(this.time * 3) * 0.08;
    });
  }
  resize() {
    const w = innerWidth, h = innerHeight; const r = this.q.level.ratio; this.renderer.setPixelRatio(r > 1 ? Math.min(devicePixelRatio, r) : r); this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  private lookOf(v: Vehicle): Look {
    const s = this.g.state, mine = v === this.g.player, cargo: string[] = [];
    if (mine) for (const t of s.trunk) for (let i = area(t.id); i > 0; i -= 2) cargo.push(ITEMS[t.id].color);
    else if (v.state.kind === 'hauler') for (let i = 0; i < 12; i++) cargo.push(i % 3 ? '#c9a15c' : '#5b8a94');
    return lookOf(v.state, v.faction, cargo);
  }
  private syncCars(a: number, dt: number) {
    const live = new Set<Vehicle>([this.g.player, ...this.g.npcs.map((n) => n.v)]);
    for (const [v, w] of this.cars) if (!live.has(v)) { this.scene.remove(w.root); w.dispose(); this.cars.delete(v); }
    for (const v of live) {
      let w = this.cars.get(v);
      if (!w && v.rail) { w = new GiantView(v); this.cars.set(v, w); this.scene.add(w.root); }
      if (!w || (v === this.g.player && this.dirty && w instanceof VehicleView)) {
        const l = this.lookOf(v), key = JSON.stringify(l);
        if (!w || w.key !== key) { const spin = w?.spin ?? 0; if (w) { this.scene.remove(w.root); w.dispose(); } w = new VehicleView(v, l); w.key = key; w.spin = spin; this.cars.set(v, w); this.scene.add(w.root); }
      }
      w.sync(a, dt, this.ground); if (v === this.g.player && w instanceof VehicleView) w.shine(this.lamp.intensity / 420); w.root.visible = dist2(v.pos, this.g.player.pos) < this.eyes.sight; w.blob.visible = !this.eyes.shadows; if (w instanceof GiantView && dt) for (const q of w.smoke) if (Math.random() < dt * 7) this.fx.smoke(q.x, q.y, q.z, true, 1.1);
    }
    if (this.dirty) for (const [id, m] of this.flags) m.material.color.set(FACTIONS[owner(this.g.state, id)].color);
    this.dirty = false; this.outline.set(this.mark && live.has(this.mark) ? this.cars.get(this.mark)!.root : null);
  }
  /** Враг под прицелом: его обводит контур, и над ним видна полоска прочности. */ mark: Vehicle | null = null; private outline = new Outline();
  /** Попадание мнёт модель в том месте, куда пришлось. */
  dent(e: { who: Vehicle; at: V3; dmg: number; cause: string }) { const w = this.cars.get(e.who); if (w instanceof VehicleView) w.hit(e.at, e.dmg / e.who.spec.hp, e.cause === 'shot'); }
  dirty = true; private flags: [TownId, THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>][] = [];
  /** Видимая поверхность: полотно дороги и площади лежит выше сетки земли. */
  private ground = (x: number, z: number) => { const t = this.g.terrain, r = t.nearestRoad(x, z), on = (r && r.d < r.road.width / 2 + 0.3) || t.towns.some((id) => dist2(TOWNS[id], { x, z }) < 16); return t.height(x, z) + (on ? 0.13 : 0.02); };

  /** Птицы, бабочки, листья и пыльца. */ private life: Life | null = null; private alive(dt: number, at: THREE.Vector3) { if (!this.life) { this.life = new Life(this.g); this.scene.add(this.life.root); } const W = this.g.weather, t = this.g.state.time, fog = this.scene.fog as THREE.Fog; this.life.root.visible = this.soft; if (this.soft) this.life.step(dt, at, { haze: c1.copy(fog.color).convertLinearToSRGB(), veil: fog.far * this.airy, sun: AIR.airSun.value, day: smooth(0.22, 0.32, t) * (1 - smooth(0.76, 0.86, t)), rain: W.rain, fog: W.fog, tall: this.renderer.domElement.height }); }
  /** Свет фонарей и гроза. */ private lamps?: Lamps; private bolts = new Storm((far) => this.thunder(far)); /** Гром: куда его передать, решает main. */ thunder: (far: number) => void = () => {};
  /** Следы шин. */ private tracks = new Tracks(this.ground);
  private thingModel(t: Thing): THREE.Object3D {
    const g = new THREE.Group();
    if (t.kind === 'stalled' || t.kind === 'wreck' || t.kind === 'wreckSmoke') {
      const kind = t.vehicle ?? (t.kind === 'stalled' ? 'light' : 'patrol'), w = new VehicleView(null, { ...lookOf(t.build ?? newVehicle(kind), 'company', t.kind === 'stalled' ? ['#5b8a94', '#c9a15c'] : []), guns: [] });
      w.root.position.y = 0.95; if (t.kind !== 'stalled') { w.root.rotation.z = 0.14; w.root.position.y = 0.7; w.root.traverse((o) => { if (o instanceof THREE.Mesh) o.material = char; }); }
      g.add(w.root);
    }
    else if (t.kind === 'block') { const w = new VehicleView(null, { ...lookOf(newVehicle('medium'), 'company', ['#6d6a4c', '#c9a15c']), guns: [] }); w.root.position.y = 1; w.root.rotation.z = 0.05; g.add(w.root); }
    else if (t.kind === 'fence') { const b = new Builder(), at = (x: number, z: number, up: number) => new THREE.Vector3(x - t.x, this.g.terrain.height(x, z) - t.y + up, z - t.z); for (const [i, [a, c, d, e]] of (t.rails as [number, number, number, number][]).entries()) { const p = at(a, c, -0.3), q = at(a, c, 1.75), r = at(d, e, 0); b.rod(p, q, 0.15, 0.12, 0x6a4a36, 5).rod(at(d, e, -0.3), at(d, e, 1.75), 0.15, 0.12, 0x6a4a36, 5); for (const h of [0.65, 1.35]) b.rod(at(a, c, h), r.clone().setY(r.y + h + (i % 3) * 0.05), 0.09, 0.08, i % 2 ? 0x8a5a42 : 0x7a5236, 4); } g.add(b.mesh()); }
    else if (t.kind === 'pump') { /* Обычная заправка стоит среди предметов земли, своя модель нужна только той, что в обучении. */ if (t.look === 'lesson') g.add(RELICS.fuelpump!().mesh()); }
    else if (t.kind === 'bar' && t.look?.startsWith('crown')) {
      // Шлагбаум КПП Форт-Виктории между каменными столбами: опущен без пропуска, с пропуском поднят.
      const b = new Builder().box(0.8, 1.7, 0.8, -5, 0.8, 0, 0x2f4a7c).box(0.9, 0.16, 0.9, -5, 1.72, 0, C.bone), up = t.look !== 'crown', a = up ? 1.35 : 0, c = Math.cos(a), s = Math.sin(a), arm = (d: number, w: number, y: number, th: number, col: number) => b.box(w, th, th, -5 + c * d - s * y, 1.45 + s * d + c * y, 0, col, 0, 0, a);
      arm(5, 10.4, 0, 0.3, C.bone); arm(-0.7, 0.9, 0, 0.6, C.iron); for (let i = 0; i < 5; i++) arm(1.4 + i * 2, 1, 0, 0.33, 0xb3402a);
      if (!up) { b.box(0.8, 1.5, 0.8, 5, 0.7, 0, 0x2f4a7c).box(9.4, 0.16, 0.16, 0, 0.75, 0, C.iron); arm(5, 2.2, -0.05, 0.36, 0xb3402a); } g.add(b.mesh());
    } else if (t.kind === 'bar') { const own = C.company, b = new Builder().box(0.7, 1.7, 0.7, -5.2, 0.8, 0, own).box(0.7, 1.7, 0.7, 5.2, 0.8, 0, own).box(10.6, 0.3, 0.3, 0, 1.45, 0, C.bone).box(10.6, 0.22, 0.22, 0, 0.75, 0, C.iron); for (let i = -2; i <= 2; i++) b.box(1, 0.33, 0.33, i * 2, 1.45, 0, 0xb3402a); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box(0.34, 2.6, 0.34, s * (6.4 + i * 1.9), 1 + i * i * 0.05, 0, C.wood).box(2, 0.3, 0.16, s * (7.3 + i * 1.9), 0.9 + i * i * 0.06, 0, 0x6a4a36, 0, 0, s * i * 0.05).box(2, 0.3, 0.16, s * (7.3 + i * 1.9), 1.7 + i * i * 0.06, 0, 0x8a5a42, 0, 0, s * i * 0.05); g.add(b.box(3.4, 1.3, 0.12, 0, 2.7, -0.1, C.bone).box(3.6, 0.16, 0.16, 0, 3.4, -0.1, C.companyDark).box(0.14, 2, 0.14, -1.5, 2, 0, C.wood).box(0.14, 2, 0.14, 1.5, 2, 0, C.wood).box(2.5, 0.3, 0.16, 0, 2.7, -0.13, 0xb3402a).box(2.6, 2.6, 2.6, -8, 1.2, -1, own).box(3.2, 0.3, 3.2, -8, 2.6, -1, C.companyDark).mesh()); }
    else if (t.kind === 'store') { const b = new Builder().box(4.4, 0.3, 3.4, 0, 0.15, 0, C.wood).box(4.2, 2.2, 0.14, 0, 1.3, -1.6, 0x8a5a42).box(0.14, 2.2, 3.2, -2.1, 1.3, 0, 0x6a4a36).box(0.14, 2.2, 3.2, 2.1, 1.3, 0, 0x6a4a36).box(4.8, 0.14, 3.9, 0, 2.5, 0, 0x7c4632, 0.12); for (const [x, y, z, c] of [[-1.3, 0.8, -0.7, 0xc9a15c], [-0.2, 0.8, -0.8, 0x5b8a94], [1, 0.8, -0.7, 0xb0603c], [-0.8, 1.7, -0.8, 0x6d6a4c], [0.4, 1.7, -0.8, 0xc9a15c]] as const) b.box(1, 0.9, 0.9, x, y, z, c, 0, x * 0.1); g.add(b.cyl(0.4, 0.4, 1, 1.4, 0.8, 0.6, 0xb3402a, 9).cyl(0.4, 0.4, 1, -1.4, 0.8, 0.7, C.company, 9).box(0.5, 0.6, 0.1, 0, 2.1, 1.9, C.brass).mesh()); }
    else if (t.kind === 'awning') g.add(awning().mesh()); else if (t.kind === 'claim') g.add(claim().mesh()); else if (t.kind === 'outpost') g.add(outpost(t.look as FactionId).mesh());
    else if (t.kind === 'tale' || t.kind === 'vein') g.add(sceneModel(t.look!).mesh());
    else if (t.kind === 'box') { const b = new Builder().box(1.7, 0.95, 1.1, 0, 0.5, 0, 0xe07f24).box(1.8, 0.14, 1.2, 0, 1.02, 0, 0xf2b53a, 0.05); for (const s of [-1, 1]) b.box(0.14, 1.02, 1.2, s * 0.55, 0.52, 0, 0x3a3734).box(0.1, 0.3, 0.4, s * 0.9, 0.62, 0, C.brass); g.add(b.box(0.24, 0.26, 0.08, 0, 0.82, 0.58, C.brass).box(0.9, 0.6, 0.8, 1.35, 0.3, 0.35, 0x8a5a34, 0, 0.5).cyl(0.36, 0.4, 0.9, -1.35, 0.45, -0.2, 0x5b8a94, 8).cyl(0.42, 0.42, 0.1, -1.35, 0.62, -0.2, 0x3a3734, 8).mesh()); }
    else if (t.kind === 'junk') g.add(new Builder().cyl(0.5, 0.5, 0.26, 0, 0.3, 0, C.tyre, 10, 0.5).cyl(0.28, 0.28, 0.3, 0, 0.32, 0, C.brass, 8, 0.5).box(0.6, 0.3, 0.4, 0.7, 0.2, 0.3, C.iron, 0, 0.6).box(0.08, 1.6, 0.08, 0, 1, 0, 0xf3cf4a).mesh());
    else if (t.kind === 'pile') g.add(new Builder().box(1.2, 1, 1.2, 0, 0.5, 0, 0xc9a15c).box(1, 0.9, 1, 1.4, 0.45, 0.3, 0x5b8a94, 0, 0.5).box(1, 0.9, 1, 0.5, 1.4, 0.1, 0xb0603c, 0, 0.3).mesh());
    g.position.set(t.x, t.y, t.z); g.rotation.y = t.yaw; return g;
  }
  private guard: GuardView | null = null;
  private syncGuard(a: number, dt: number) { const G = this.g.guard; if (!G.on) { if (this.guard) this.guard.root.visible = false; return; } if (!this.guard) { this.guard = new GuardView(); this.scene.add(this.guard.root); } this.guard.sync(G, a, dt); }
  private pools = new Map<number, THREE.Mesh>(); private cords = new Map<number, THREE.Mesh>();
  /** Лужи масла и тросы гарпунов. */
  private syncField(a: number, dt: number) {
    const F = this.g.field; this.fx.spills(F.spills, dt);
    for (const s of F.spills) if (s.kind !== 'smoke') { let m = this.pools.get(s.id); if (!m) { m = new THREE.Mesh(new THREE.CircleGeometry(1, 14), slickMat); m.rotation.x = -Math.PI / 2; m.rotation.z = s.id; m.renderOrder = 1; this.scene.add(m); this.pools.set(s.id, m); } const k = Math.min(1, (s.max - s.life) * 2 + 0.2, s.life); m.scale.set(s.r * k, s.r * k * 0.86, 1); m.position.set(s.pos.x, this.ground(s.pos.x, s.pos.z) + 0.07, s.pos.z); }
    for (const [id, m] of this.pools) if (!F.spills.some((s) => s.id === id)) { this.scene.remove(m); m.geometry.dispose(); this.pools.delete(id); }
    for (const r of F.ropes) { let m = this.cords.get(r.id); if (!m) { m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1), cordMat); this.scene.add(m); this.cords.set(r.id, m); } const mid = (v: Vehicle, h: number) => new THREE.Vector3(lerp(v.prevPos.x, v.pos.x, a), lerp(v.prevPos.y, v.pos.y, a) + h, lerp(v.prevPos.z, v.pos.z, a)), p = mid(r.a, r.a.half[1] + 0.6), q = mid(r.b, 0.2); m.position.copy(p).add(q).multiplyScalar(0.5); m.lookAt(q); m.scale.z = p.distanceTo(q); }
    for (const [id, m] of this.cords) if (!F.ropes.some((r) => r.id === id)) { this.scene.remove(m); m.geometry.dispose(); this.cords.delete(id); }
  }
  private syncThings(dt: number) {
    const live = new Set(this.g.things.map((t) => t.id));
    for (const [id, o] of this.things) if (!live.has(id)) { this.scene.remove(o); o.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); }); this.things.delete(id); }
    for (const t of this.g.things) {
      if (!this.things.has(t.id)) { const o = this.thingModel(t); this.scene.add(o); this.things.set(t.id, o); }
      if (t.kind === 'wreckSmoke' && Math.random() < dt * 14) this.fx.add(t.x, t.y + 1.5, t.z, { color: 0x2f2d2c, vx: 2 + Math.random(), vy: 5 + Math.random() * 2, vz: (Math.random() - 0.5) * 1.2, size: 1.4, grow: 1.5, life: 4 });
      const far = dist2(t, this.g.player.pos);
      // Над добычей стоит столб дыма: его видно из-за холма и травы, и о нём не забывают.
      if (t.kind === 'wreck' || t.kind === 'block') { if (far < 90 && Math.random() < dt * 6) this.fx.smoke(t.x, t.y + 1.4, t.z, true, 0.8); if (far < 420 && Math.random() < dt * 4) this.fx.add(t.x, t.y + 1.8, t.z, { color: 0x55504c, vx: 0.9 + Math.random() * 0.5, vy: 4.6 + Math.random(), vz: (Math.random() - 0.5) * 0.5, size: 0.8, grow: 0.9, life: 4.2 }); }
      if (t.look === 'camp' && Math.random() < dt * 9) this.fx.smoke(t.x, t.y + 1, t.z, false, 0.5);
      if (t.kind === 'vein' && this.g.wilds.dig?.thing === t && Math.random() < dt * 12) this.fx.smoke(t.x + 0.8, t.y + 3.4, t.z, true, 0.9);
      if ((t.kind === 'box' || t.kind === 'clue' || t.kind === 'wreck') && Math.random() < dt * (far < 70 ? 3 : 0.8)) this.fx.add(t.x + (Math.random() - 0.5) * 1.8, t.y + 1.3 + Math.random() * 0.8, t.z + (Math.random() - 0.5) * 1.8, { color: 0xffe9a8, vx: 0, vy: 0.6, vz: 0, size: far < 70 ? 0.2 : 0.11, life: 1, hot: true });
      if (t.kind === 'stalled' && Math.random() < dt * 4) this.fx.smoke(t.x, t.y + 1.8, t.z, false, 0.6);
    }
    const ids = new Set(this.g.mines.map((m) => m.id));
    for (const [id, m] of this.mines) if (!ids.has(id)) { this.scene.remove(m); m.geometry.dispose(); this.mines.delete(id); }
    for (const m of this.g.mines) { let o = this.mines.get(m.id); if (!o) { o = new Builder().cyl(0.45, 0.55, 0.24, 0, 0.12, 0, C.dark, 8).cyl(0.15, 0.15, 0.16, 0, 0.3, 0, 0xff5a3c, 6).mesh(); o.position.set(m.pos.x, m.pos.y, m.pos.z); this.scene.add(o); this.mines.set(m.id, o); } o.scale.setScalar(m.arm > 0 ? 0.8 : 1.15 + Math.sin(this.time * 9) * 0.12); }
  }

  /** Точка под курсором. Если курсор на машине, берём её центр. */
  aim(nx: number, ny: number): V3 {
    this.ray.setFromCamera(new THREE.Vector2(nx, ny), this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction, p = new THREE.Vector3(); let best = this.chase ? 2 : 2.7, hit: V3 | null = null; const skip = this.chase ? this.dist + 3 : 0; if (this.chase) o.addScaledVector(d, skip);
    for (const n of this.g.npcs) { if (this.chase && (n.v.pos.x - o.x) * d.x + (n.v.pos.z - o.z) * d.z < 0) continue;
      // У громадины целимся в уцелевшую часть под прицелом, а мимо частей в корпус.
      if (n.v.segs) { for (const s of n.v.segs) if (s.hp > 0) { const w = n.v.toWorld(s.at), e = this.ray.ray.distanceToPoint(p.set(w.x, w.y, w.z)) - Math.max(s.r.x, s.r.y, s.r.z) * 0.8; if (e < Math.min(best, 0.6)) { best = e; hit = w; } } if (!hit && this.ray.ray.distanceToPoint(p.set(n.v.pos.x, n.v.pos.y, n.v.pos.z)) < n.v.half[1] * 1.3) hit = n.v.pos; continue; }
      const e = this.ray.ray.distanceToPoint(p.set(n.v.pos.x, n.v.pos.y, n.v.pos.z)); if (e < best) { best = e; hit = n.v.pos; } }
    if (hit) return { ...hit };
    if (this.chase && d.y > -0.03) return { x: o.x + d.x * 90, y: o.y + d.y * 90, z: o.z + d.z * 90 };
    const q = this.g.terrain.raycast(o, d); return { x: q.x, y: q.y + 0.9, z: q.z };
  }
  /** Где машина нарисована в этом кадре: между двумя шагами физики. */
  at(v: Vehicle): V3 { const a = this.part; return { x: lerp(v.prevPos.x, v.pos.x, a), y: lerp(v.prevPos.y, v.pos.y, a), z: lerp(v.prevPos.z, v.pos.z, a) }; } private part = 1;
  project(p: V3): { x: number; y: number; on: boolean } { const v = new THREE.Vector3(p.x, p.y, p.z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, on: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 }; }

  /** Насколько камера растянута рывком. */ private rush = 0;
  /** Костёр Амоса ночью: по огню его видно издалека. */
  private hearth(dt: number) {
    const b = this.g.quests.blaze; if (!b) return; for (let i = 0; i < 2; i++) if (Math.random() < dt * 26) { const a = Math.random() * 6.28, d = Math.random() * 0.6; this.fx.add(b.x + Math.cos(a) * d, b.y + 0.3, b.z + Math.sin(a) * d, { color: Math.random() < 0.5 ? 0xffb03a : 0xe0561c, hot: true, vy: 1.8 + Math.random() * 2, size: 0.6 + Math.random() * 0.6, life: 0.6, grow: -0.6 }); }
    if (Math.random() < dt * 3) this.fx.smoke(b.x, b.y + 1.6, b.z, false, 0.6);
  }
  private camera(a: number, dt: number) {
    if (this.reel) { // Слева в меню текст, поэтому машину держим правее середины.
      const w = innerWidth, h = innerHeight, p = this.g.player.pos, wide = w > h * 1.2; if (wide) this.cam.setViewOffset(w, h, -w * 0.17, 0, w, h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); this.first = false; CANOPY.eye.value.copy(this.cam.position); CANOPY.car.value.set(p.x, p.y + 1.2, p.z); return;
    }
    const v = this.g.player, x = lerp(v.prevPos.x, v.pos.x, a), y = lerp(v.prevPos.y, v.pos.y, a), z = lerp(v.prevPos.z, v.pos.z, a), k = this.first ? 1 : 1 - Math.exp(-dt * 2.6);
    const lead = this.chase ? 0 : 0.55; this.look.lerp(new THREE.Vector3(v.vel.x * lead, 0, v.vel.z * lead), k);
    this.focus.set(x + this.look.x, y, z + this.look.z); this.shake = Math.max(0, this.shake - dt * 2.4); const s = this.shake * this.shake, r = () => (dt ? (Math.random() - 0.5) * s : 0); // Под открытым окном время стоит (dt = 0): камера не дрожит.
    if (this.chase) {
      // Камера крутится мышью вокруг машины. Стены и холмы придвигают её ближе.
      const d = this.gaze(), [, tall, long] = v.spec.size as [number, number, number], py = y + 1.55 + tall * 0.55, want = 3 + this.zoom * 0.06 + long * 0.52 + Math.max(0, long - 6) * 1.1, w = this.g.world, big = (c: { halfExtents(): { x: number; z: number } | null }) => { const e = c.halfExtents(); return !e || Math.max(e.x, e.z) > 1.7; };
      const h = w.castRay(this.g.ray({ x, y: py, z }, { x: -d.x, y: -d.y, z: -d.z }), want + 0.6, true, this.g.fixedOnly, undefined, undefined, undefined, big as never), free = h ? Math.max(2.6, h.timeOfImpact - 0.6) : want;
      this.dist = this.first || free < this.dist ? free : lerp(this.dist, free, 1 - Math.exp(-dt * 3)); const cx = x - d.x * this.dist, cz = z - d.z * this.dist, cy = Math.max(py - d.y * this.dist, this.g.terrain.height(cx, cz) + 0.9);
      this.rush = lerp(this.rush, v.boost > 0 ? 1 : 0, 1 - Math.exp(-dt * (v.boost > 0 ? 7 : 2.5))); this.cam.fov = 58 + this.rush * 8; this.cam.position.set(cx + r(), cy + r(), cz); this.cam.lookAt(cx + d.x * 50, cy + d.y * 50, cz + d.z * 50);
    } else {
      const pitch = (50 * Math.PI) / 180, D = this.zoom * Math.max(1, 1.3 / this.cam.aspect); this.cam.fov = 30; this.cam.position.set(this.focus.x + r(), y + Math.sin(pitch) * D + r(), this.focus.z + Math.cos(pitch) * D); this.cam.lookAt(this.focus);
    }
    this.cam.updateProjectionMatrix(); this.first = false; CANOPY.eye.value.copy(this.cam.position); CANOPY.car.value.set(x, y + 1.2, z);
  }
  private light() {
    const t = this.g.state.time; let i = 0; while (i < SKY.length - 2 && SKY[i + 1]![0] < t) i++;
    const a = SKY[i]!, b = SKY[i + 1]!, k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), sky = c1.setHex(a[1]).lerp(c2.setHex(b[1]), k);
    (this.scene.background as THREE.Color).copy(sky); const fog = this.scene.fog as THREE.Fog; fog.color.copy(sky); const far = this.q.level.sight; fog.near = this.chase ? far * 0.22 : this.zoom + 60; fog.far = this.chase ? far : this.zoom + Math.min(330, far); this.cam.far = Math.max(440, fog.far + 30);
    // Дождь сереет небо, туман съедает даль, ночью без фар почти ничего не видно.
    const W = this.g.weather, gray = Math.max(W.rain * 0.7, W.fog * 0.75), dim = 0.3 + 0.7 * smooth(0.18, 0.32, t) * (1 - smooth(0.76, 0.9, t)); sky.lerp(c2.setHex(W.fog > W.rain ? 0xc9ccc4 : 0x7d8a8c).multiplyScalar(dim), gray); (this.scene.background as THREE.Color).copy(sky); fog.color.copy(sky); fog.far *= W.view; fog.near *= 1 - 0.85 * W.fog; const murk = 1 - 0.45 * gray; fog.color.multiply(c2.setRGB(0.92, 0.9, 0.92));
    this.sun.color.setHex(a[2]).lerp(c2.setHex(b[2]), k); this.sun.intensity = lerp(a[3], b[3], k) * murk * (W.dark ? 0.62 : 1); this.hemi.intensity = lerp(a[4], b[4], k) * (1 - 0.12 * gray) * (W.dark ? 0.55 : 1);
    const day = clamp((t - 0.24) / 0.6, 0.12, 0.88), ang = Math.PI * day, P = this.g.player.pos, ahead = this.chase ? 26 : 0, f = { x: P.x + Math.sin(this.camYaw) * ahead, y: P.y, z: P.z + Math.cos(this.camYaw) * ahead }, R = 52 + this.zoom * 0.35, cam = this.sun.shadow.camera;
    this.sun.target.position.set(f.x + this.look.x, f.y, f.z + this.look.z); this.sun.position.set(f.x + this.look.x + Math.cos(ang) * 90, f.y + 35 + Math.sin(ang) * 85 - (AIR.on.value ? 46 * (1 - smooth(0.36, 0.8, Math.sin(ang))) : 0), f.z + this.look.z - 45); cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 5; cam.far = 260; cam.updateProjectionMatrix();
    // Ночью тени даёт луна: она всходит на закате и садится к рассвету. Пока светила меняются, прямой свет гаснет.
    const moon = this.soft && (t > 0.865 || t < 0.215), flash = this.soft ? this.bolts.flash : 0; if (this.soft) this.sun.intensity *= Math.min(1, smooth(0, 0.03, Math.abs(t - 0.865)) + 0.02, smooth(0, 0.03, Math.abs(t - 0.215)) + 0.02);
    if (moon) { const a = Math.PI * (0.22 + 0.56 * (((t - 0.865 + 1) % 1) / 0.35)); this.sun.position.set(this.sun.target.position.x + Math.cos(a) * 80, f.y + 26 + Math.sin(a) * 34, this.sun.target.position.z - 62); }
    AIR.night.value = this.soft ? 1 - smooth(0.2, 0.29, t) * (1 - smooth(0.77, 0.86, t)) : 0; AIR.wet.value = this.soft ? W.wet : 0; AIR.rainy.value = W.rain; AIR.airTime.value = this.time;
    if (this.soft) { this.hemi.intensity *= 1.3; this.sky.step(sky, this.sun.color, this.sun.intensity, this.sun.position.clone().sub(this.sun.target.position), smooth(0.24, 0.36, t) * (1 - smooth(0.7, 0.84, t)), gray, this.time, moon ? smooth(0.86, 0.92, t) + 1 - smooth(0.17, 0.22, t) : 0, flash); this.hemi.intensity *= 1 + flash * (W.dark ? 1.6 : 0.5); }
    const A = AIR; if (A.on.value) { tone(this.g.terrain.land); A.airLong.value = fog.far * this.airy; A.airSun.value.copy(this.sun.position).sub(this.sun.target.position).normalize(); A.airGlow.value.copy(this.sun.color).multiplyScalar(Math.min(1, this.sun.intensity / 2.5) * smooth(0.22, 0.3, t) * (1 - smooth(0.78, 0.86, t)) * (1 - gray)); A.airBase.value += (P.y - A.airBase.value) * 0.04; }
    const v = this.g.player, dark = 1 - smooth(0.2, 0.3, t) * (1 - smooth(0.76, 0.85, t)), h = v.toWorld({ x: 0, y: 0.6, z: v.half[2] }), e = v.toWorld({ x: 0, y: -1.2, z: 24 }); this.lamp.intensity = (this.g.state.lights && lamps(v.state) ? dark : 0) * 420; this.lamp.position.set(h.x, h.y, h.z); this.lamp.target.position.set(e.x, e.y, e.z);
  }
  render(alpha: number, dt: number) {
    this.part = alpha;
    this.time += dt; if (this.reel) { this.camYaw = this.reel.step(dt, this.cam); this.renderer.domElement.style.opacity = `${this.reel.shade}`; } const driving = !!this.reel || this.g.mode === 'drive';
    this.light(); this.camera(alpha, dt); this.cam.updateMatrixWorld(); this.marks(); const at = this.cam.position, l = this.q.level; this.eyes.look(this.cam, at.x, at.z); for (const p of this.props) p.step(this.eyes); this.land.grass.step(this.cam, this.time); this.land.step(at.x, at.z, l.sight); this.syncCars(alpha, dt); this.syncField(alpha, driving ? dt : 0); this.syncGuard(alpha, dt); this.hearth(dt); this.folk.step(dt, at); if (!this.reel) (this.signs ??= this.hang()).step(dt, this.folk, at); this.syncThings(driving ? dt : 0); this.water.step(this.time, at.x, at.z, l.sight); this.renderer.shadowMap.needsUpdate = l.shadow > 0 && this.count++ % l.every === 0;
    this.tracks.step(this.g, driving ? dt : 0, at); this.alive(driving ? dt : 0, at); this.lamps?.step(); if (this.soft) this.bolts.step(driving ? dt : 0, this.g.weather.rain, at, this.camYaw, this.ground); else this.bolts.mesh.visible = false; this.storm.step(dt, this.cam, this.g.weather.rain); if (driving) { this.fx.trail(this.g, dt); this.fx.step(dt, this.g.shots, alpha); }
    for (const r of this.rings) (r.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(this.time * 3) * 0.25;
    const bull = this.g.npcs.find((n) => n.brain.windup > 0 && n.brain.aimLock); this.aimLine.visible = !!bull;
    if (bull) { const m = bull.v.muzzle(0), p = bull.brain.aimLock!, at = this.aimLine.geometry.getAttribute('position') as THREE.BufferAttribute; at.setXYZ(0, m.x, m.y, m.z); at.setXYZ(1, p.x, p.y, p.z); at.needsUpdate = true; }
    this.renderer.render(this.scene, this.cam);
    if (this.soft && this.q.level.rays) this.rays.render(this.renderer, this.cam, AIR.airSun.value, AIR.airGlow.value, 1);
  }
  /** Доля дальности вида, на которой густеет дымка. */ airy = 0.27; private rays = new Rays();
  compile() { void active(this.g.state); this.renderer.compile(this.scene, this.cam); }
}
const c1 = new THREE.Color(), c2 = new THREE.Color(), slickMat = new THREE.MeshBasicMaterial({ color: 0x15120f, transparent: true, opacity: 0.78, depthWrite: false }), cordMat = new THREE.MeshLambertMaterial({ color: 0x9a7d4c });
