/** Знаки «!» и «?»: объёмные фигуры в мире над головой человека, а не часть интерфейса, решение по отзыву. Столкновений с ними нет. */
import * as THREE from 'three';
import type { Game } from '../sim/game';
import { dist2 } from '../sim/math';
import type { Folk } from './folk';

type Mark = ReturnType<Game['quests']['signs']>[number];
/** Жёлтый только у основного сюжета, фиолетовый у остального, как на карте. */
const TONE = { story: 0xf3c02a, side: 0x9a45e4 }, INK = new THREE.MeshBasicMaterial({ color: 0x1a1512, side: THREE.BackSide });
const skin = (color: number) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.42 });
const PAINT = { story: skin(TONE.story), side: skin(TONE.side) };
/** Части знака. Второй проход, чуть толще и изнанкой наружу, даёт тёмный контур. */
function parts(text: '!' | '?', fat: number): THREE.BufferGeometry[] {
  const dot = new THREE.SphereGeometry(0.15 + fat, 14, 10).translate(0, 0.15, 0); if (text === '!') return [dot, new THREE.CylinderGeometry(0.19 + fat, 0.1 + fat, 0.72 + fat * 2, 14).translate(0, 0.78, 0)];
  const hook = new THREE.CatmullRomCurve3([[-0.27, 0.92], [-0.22, 1.12], [0, 1.23], [0.22, 1.12], [0.26, 0.9], [0.12, 0.72], [0, 0.6], [0, 0.42]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const end = (p: THREE.Vector3) => new THREE.SphereGeometry(0.1 + fat, 12, 8).translate(p.x, p.y, p.z); return [dot, new THREE.TubeGeometry(hook, 28, 0.1 + fat, 10), end(hook.getPoint(0)), end(hook.getPoint(1))];
}
const SHAPE = { '!': [parts('!', 0), parts('!', 0.045)], '?': [parts('?', 0), parts('?', 0.045)] };

export class Signs {
  readonly root = new THREE.Group(); private live = new Map<string, { o: THREE.Group; look: string }>(); private found: Mark[] = []; private wait = 0; private clock = 0;
  constructor(private g: Game) {}
  private make(m: Mark) { const o = new THREE.Group(), [body, rim] = SHAPE[m.text]; for (const k of body!) { const q = new THREE.Mesh(k, PAINT[m.story ? 'story' : 'side']); q.castShadow = true; o.add(q); } for (const k of rim!) o.add(new THREE.Mesh(k, INK)); this.root.add(o); return o; }
  /** Знак держится за человека: тот отходит от машины, и знак идёт за ним. Под открытым окном dt = 0, и знак замирает. */
  step(dt: number, folk: Folk, eye: THREE.Vector3) {
    const g = this.g; if ((this.wait -= dt) <= 0) { this.wait = 0.4; this.found = g.prologue.on || g.giants.awake ? [] : g.quests.signs(); }
    this.clock += dt; for (const [k, s] of this.live) if (!this.found.some((f) => f.key === k)) { this.root.remove(s.o); this.live.delete(k); }
    for (const f of this.found) {
      const look = `${f.text}${f.story}`; let s = this.live.get(f.key); if (s && s.look !== look) { this.root.remove(s.o); s = undefined; } if (!s) { s = { o: this.make(f), look }; this.live.set(f.key, s); }
      const w = folk.list.find((k) => !k.walks && !k.gone && dist2(k.home, f) < 1), x = w ? w.x + w.dx : f.x, z = w ? w.z + w.dz : f.z, big = w ? 1 : 1.9;
      s.o.position.set(x, g.terrain.height(x, z) + (w ? 2.25 * w.size : f.up - 0.6) + Math.sin(this.clock * 2.2) * 0.07, z); s.o.scale.setScalar(big); s.o.rotation.y = Math.atan2(eye.x - x, eye.z - z);
    }
  }
}
