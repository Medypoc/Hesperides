/** Всё, что машины оставляют на поле боя: дым, масло, огонь, тросы гарпунов и сорванные детали. */
import type { Game, Tone } from './game';
import { GADGETS, type GadgetId } from './data';
import { DT } from './game';
import { give, has } from './state';
import type { Vehicle } from './vehicle';
import { clamp, dist2, type V3 } from './math';

export interface Spill { id: number; kind: 'smoke' | 'oil' | 'fire'; pos: V3; r: number; life: number; max: number }
export interface Rope { id: number; a: Vehicle; b: Vehicle; len: number; life: number; /** Сколько уже тянут изо всех сил. */ pull: number; tear: number }
const PARTS = ['engine', 'wheelL', 'wheelR', 'gun'] as const, NAME = { engine: 'мотор', wheelL: 'колесо', wheelR: 'колесо', gun: 'орудие' };

export class Field {
  spills: Spill[] = []; ropes: Rope[] = []; private ids = 1;
  constructor(private g: Game) {}
  clear() { this.spills = []; this.ropes = []; }

  /** Оснастка на клавише Q. Возвращает правду, если сработала. */
  use(v: Vehicle, cool = 0): boolean {
    const g = this.g, id = v.state.gadget as GadgetId, G = GADGETS[id], own = v === g.player, a = G.ammo; if (id === 'boost') { const ok = v.kick(); if (ok && own) g.emit({ type: 'sound', name: 'boost' }); return ok; } if (!a || v.mineCool > 0) return false;
    if (v.state.ammo[a] <= 0) { if (own) { v.mineCool = 0.6; g.note(`${G.name}: запас кончился`, 'bad'); g.emit({ type: 'sound', name: 'empty' }); } return false; }
    if (id === 'patch' && own && v.fire <= 0 && v.state.hp >= v.spec.hp * 0.98 && Math.min(...PARTS.map((p) => v.state.parts[p])) > 0.95) { v.mineCool = 0.6; g.note('Чинить нечего'); return false; }
    const spare = own && has(g.state, 'stocky'); if (!spare || g.rng.chance(0.5)) v.state.ammo[a]--; v.mineCool = (cool || G.cool) * (spare ? 0.67 : 1); const q = v.toWorld({ x: 0, y: 0, z: -v.half[2] - 1 }), pos = { x: q.x, y: g.terrain.height(q.x, q.z), z: q.z };
    if (id === 'mines') g.layMine(v, pos);
    if (id === 'smoke') { for (const [x, z] of [[0, 0], [5, 3], [-5, 3], [0, 7]] as const) { const s = v.toWorld({ x, y: 0, z }); this.spill('smoke', { x: s.x, y: g.terrain.height(s.x, s.z), z: s.z }, 7.5, 8); } g.emit({ type: 'sound', name: 'smoke' }); }
    if (id === 'oil') { this.spill('oil', pos, 4.6, 26); g.emit({ type: 'sound', name: 'oil' }); }
    if (id === 'patch') { const p = v.state.parts; v.state.hp = Math.min(v.spec.hp, v.state.hp + v.spec.hp * 0.2); for (const k of PARTS) p[k] = Math.min(1, p[k] + 0.4); v.fire = 0; g.emit({ type: 'sound', name: 'repair' }); if (own) g.note(`Заплата держится. Прочность ${Math.round(v.state.hp)}`, 'good'); }
    return true;
  }
  spill(kind: Spill['kind'], pos: V3, r: number, life: number) { this.spills.push({ id: this.ids++, kind, pos, r, life, max: life }); if (this.spills.length > 60) this.spills.shift(); }
  /** Закрывает ли дым линию между двумя точками. */
  smoked(a: { x: number; z: number }, b: { x: number; z: number }): boolean {
    const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1;
    return this.spills.some((s) => { if (s.kind !== 'smoke' || s.max - s.life < 0.4) return false; const t = clamp(((s.pos.x - a.x) * dx + (s.pos.z - a.z) * dz) / L, 0, 1); return Math.hypot(a.x + dx * t - s.pos.x, a.z + dz * t - s.pos.z) < s.r * 0.85; });
  }
  /** Пламя коснулось земли: масло рядом загорается. */
  spark(at: { x: number; z: number }) { for (const s of this.spills) if (s.kind === 'oil' && dist2(s.pos, at) < s.r + 1) { s.kind = 'fire'; s.life = s.max = 7; this.g.emit({ type: 'sound', name: 'smoke' }); } }

  // ---------- гарпун ----------
  roped(v: Vehicle) { return this.ropes.find((r) => r.a === v || r.b === v); }
  hook(a: Vehicle, b: Vehicle, tear = 1) {
    this.ropes = this.ropes.filter((r) => r.a !== a); this.ropes.push({ id: this.ids++, a, b, len: Math.max(7, dist2(a.pos, b.pos) * 0.9), life: 9, pull: 0, tear });
    if (a === this.g.player) this.tell('Трос натянут. Тяните, пока что-нибудь не оторвётся'); else if (b === this.g.player) this.tell('Вас зацепили гарпуном. Ускоритель рвёт трос, меткий выстрел тоже помогает', 'bad');
    this.g.emit({ type: 'sound', name: 'hook' });
  }
  release(a: Vehicle): boolean { const n = this.ropes.length; this.ropes = this.ropes.filter((r) => r.a !== a); return this.ropes.length < n; }
  private tell(t: string, tone: Tone = 'plain') { this.g.note(t, tone); }
  private stretch(r: Rope): boolean {
    const { a, b } = r; if (b.boost > 1) return false; if (a.dead || b.dead || (r.life -= DT) <= 0) return false;
    const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dy, dz) || 1; if (d > 62) return false;
    r.len = Math.max(7, r.len - DT * 1.6); const over = d - r.len; if (over <= 0) { r.pull = Math.max(0, r.pull - DT * 0.2); return true; }
    const n = { x: dx / d, y: dy / d, z: dz / d }, apart = (b.vel.x - a.vel.x) * n.x + (b.vel.y - a.vel.y) * n.y + (b.vel.z - a.vel.z) * n.z, m = Math.min(a.mass, b.mass);
    const J = m * clamp(over * 3.2 + Math.max(0, apart) * 2.4, 0, 26) * DT;
    a.body.applyImpulse({ x: n.x * J, y: n.y * J * 0.3, z: n.z * J }, true); b.body.applyImpulse({ x: -n.x * J, y: -n.y * J * 0.3, z: -n.z * J }, true);
    r.pull += DT * r.tear * clamp(over / 2.2, 0.3, 1.8); if (r.pull < 2) return true;
    this.tear(a, b); return false;
  }
  /** Трос вырывает деталь. Уцелеет она не чаще, чем запчасть в обломках, и тогда её можно подобрать. */
  private tear(a: Vehicle, b: Vehicle) {
    if (b.segs) return this.g.giants.rip(b); if (b.rail) return;
    const g = this.g, own = b === g.player, list = PARTS.filter((p) => b.state.parts[p] > 0.15), p = g.rng.pick(list.length ? list : [...PARTS]);
    b.state.parts[p] = own ? Math.max(0.25, b.state.parts[p] - 0.4) : 0; g.emit({ type: 'sound', name: 'tear' });
    g.wound(b, b.spec.hp * 0.07 + b.spec.armor, 'rear', { x: 0, y: 0, z: -1 }, 0.2, a, b.pos); if (own) { g.note(`Гарпун сорвал: ${NAME[p]} держится на честном слове`, 'bad'); return; }
    const whole = g.partLuck(), s = b.toWorld({ x: 0, y: 0, z: -b.half[2] - 1.5 }); if (whole) g.addThing({ kind: 'junk', x: s.x, z: s.z, yaw: b.yaw, r: 0, label: 'Сорванная деталь', life: 120 }); if (a === g.player) g.note(`Сорвано: ${NAME[p]}. ${whole ? 'Подберите на ходу' : 'Чинить там уже нечего'}`, 'good');
  }

  step() {
    const g = this.g, all = g.vehicles();
    this.ropes = this.ropes.filter((r) => this.stretch(r));
    this.spills = this.spills.filter((s) => {
      s.life -= DT; if (s.kind === 'smoke') return s.life > 0;
      for (const v of all) {
        if (v.dead || dist2(v.pos, s.pos) > s.r + v.half[2] * 0.4 || v.pos.y - s.pos.y > 4) continue;
        if (s.kind === 'fire') g.ignite(v, 2.5, null); else if (s.max - s.life > 0.8) { v.slick = 1.5; if (v.fire > 0) { s.kind = 'fire'; s.life = s.max = 7; } }
      }
      return s.life > 0;
    });
    for (const t of g.things) if (t.kind === 'junk' && !t.used && dist2(t, g.player.pos) < 5) {
      // Деталь остаётся лежать, если багажник полон: место можно освободить и вернуться.
      if (!give(g.state, 'part')) { if (g.tick % 180 === 0) g.note('Для запчасти нет места в багажнике', 'bad'); continue; }
      g.removeThing(t); g.refit(); g.note('Подобрана запчасть', 'good'); g.emit({ type: 'sound', name: 'loot' }); break;
    }
  }
}
