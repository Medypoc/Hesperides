/** Глушь: тайники по слухам и нарисованным картам, медные жилы и нефтяные выходы. */
import type { Game, Thing } from './game';
import { WILDS, type GoodId, type ItemId } from './data';
import { DT } from './game';
import { give, type GameState } from './state';
import { dist2 } from './math';
import { Rng } from './rng';

export const cacheOf = (s: GameState, i: number) => (s.marks.includes(`cache:${i}`) ? 'found' : s.rumors.includes(i) ? 'known' : 'hidden');
export class Wilds {
  /** Идёт добыча: номер места, секунды до следующей порции, сколько взято и сколько вы простояли в стороне. */
  dig: { i: number; t: number; got: number; /** Сколько там сегодня есть. Заранее не говорим. */ all: number; away: number; thing: Thing } | null = null;
  spots: { x: number; z: number }[] = [];
  constructor(private g: Game) {}
  /** Расставляет тайники и жилы. Тайник виден только вблизи: грядка камней и палка. Жила стоит у подножия горы, up смотрит на склон. */
  plant() {
    const g = this.g; this.spots = WILDS.caches.map((c) => (g.away(c) ? c : this.flat(c.x, c.z, 28)));
    this.spots.forEach((p, i) => { if (g.away(p) || cacheOf(g.state, i) === 'found') return; const t = g.addThing({ kind: 'cache', x: p.x, z: p.z, yaw: i, r: 8, label: 'Камни сложены нарочно: копать' }); t.use = () => this.open(i, t); });
    WILDS.digs.forEach((d, i) => { if (g.away(d)) return; const p = this.flat(d.x, d.z, 14), t = g.addThing({ kind: 'vein', look: d.kind, x: p.x, z: p.z, yaw: d.up + Math.PI, r: 12, label: '' }); t.use = () => this.start(i, t); this.name(i, t); });
  }
  /** Ровная площадка рядом с точкой: на склоне машина не устоит. */
  private flat(x: number, z: number, reach: number) {
    const T = this.g.terrain; let best = this.g.clearSpot(x, z, 0, 1), low = 1e9; for (let r = 0; r <= reach; r += 7) for (let a = 0; a < 6.28; a += r ? 7 / r : 7) {
      const q = this.g.clearSpot(x + Math.cos(a) * r, z + Math.sin(a) * r, 0, 1), h = T.height(q.x, q.z); let d = r * 0.006; for (const [i, j] of [[9, 0], [-9, 0], [0, 9], [0, -9]] as const) d += Math.abs(T.height(q.x + i, q.z + j) - h) / 4; if (h > 0.6 && T.riverDist(q.x, q.z) > 14 && d < low) { low = d; best = q; } if (low < 0.5) return best; }
    return best;
  }
  private name(i: number, t: Thing) { const d = WILDS.digs[i]!; t.label = this.rest(i) ? `${d.name}: пока пусто` : `${d.name}: начать добычу, будет шумно`; }
  /** Сколько дней ещё ждать. */
  rest(i: number) { const s = this.g.state, day = s.dug[i]; return day === undefined ? 0 : Math.max(0, day + WILDS.dig.rest - s.day); }
  /** Новый слух: карта или рассказ о тайнике, которого вы ещё не знаете. Ближние к порту всплывают раньше. */
  rumor(): number | null {
    const s = this.g.state, left = WILDS.caches.map((_, i) => i).filter((i) => cacheOf(s, i) === 'hidden' && !this.g.away(WILDS.caches[i]!)); // Слухи местные: про чужую сторону здесь не знают.
    if (!left.length) return null;
    const far = (i: number) => Math.hypot(WILDS.caches[i]!.x + 860, WILDS.caches[i]!.z - 660), i = new Rng(s.seed + s.rumors.length * 77 + s.day).pick(left.sort((a, b) => far(a) - far(b)).slice(0, 4)); s.rumors.push(i); this.g.note(WILDS.caches[i]!.map ? 'У вас новая карта с крестиком. Смотрите журнал' : 'Новый слух о тайнике. Смотрите журнал', 'good'); return i;
  }
  private open(i: number, t: Thing) {
    const g = this.g, C = WILDS.caches[i]!, s = g.state; if (Math.abs(g.player.speed) > 6) return g.note('Сначала остановитесь');
    if (!t.items) { s.marks.push(`cache:${i}`); s.money += C.money; s.stats.earned += C.money; g.gainXp(55); g.note(`Тайник: ${C.money} $`, 'good'); g.emit({ type: 'sound', name: 'quest' }); t.items = g.bundle([...g.spoils(`cache:${i}`), ...(C.items as ItemId[])]); t.label = 'Раскопанный тайник'; }
    g.openLoot(t, 'Тайник', 'Кто-то копал это в спешке, а вернуться не успел. Вы успели.');
  }

  start(i: number, t: Thing) {
    const g = this.g; if (this.dig) return g.note('Добыча уже идёт, держитесь рядом'); if (this.rest(i)) return g.note(`Здесь пока пусто. Приезжайте через ${this.rest(i)} дн.`);
    if (Math.abs(g.player.speed) > 6) return g.note('Сначала остановитесь'); this.dig = { i, t: WILDS.dig.sec, got: 0, all: g.rng.int(WILDS.dig.units[0]!, WILDS.dig.units[1]!), away: 0, thing: t }; g.note('Насос застучал. Держитесь рядом и следите за дорогой: шум слышно далеко', 'good'); g.emit({ type: 'sound', name: 'horn' });
  }
  private stop(why: string, ok: boolean) { const d = this.dig!; this.dig = null; if (d.got) this.g.state.dug[d.i] = this.g.state.day; this.name(d.i, d.thing); this.g.note(why, ok ? 'good' : 'bad'); this.g.emit({ type: 'save' }); }
  step() {
    const g = this.g, d = this.dig; if (g.tick % 120 === 0) for (const t of g.things) if (t.kind === 'vein') { const i = WILDS.digs.findIndex((k) => dist2(k, t) < 140); if (i >= 0) this.name(i, t); }
    if (!d) return; const D = WILDS.digs[d.i]!, W = WILDS.dig; d.thing.label = `${D.name}: насос работает, добыто ${d.got}`;
    if (dist2(d.thing, g.player.pos) > W.reach) { if ((d.away += DT) > 9) this.stop('Вы уехали, и насос захлебнулся.', false); return; } d.away = 0;
    if (g.tick % 75 === 0) g.emit({ type: 'sound', name: 'pump' }); if ((d.t -= DT) > 0) return; d.t = W.sec;
    if (!give(g.state, D.kind as GoodId)) return this.stop('Багажник полон. Насос заглушили.', d.got > 0); d.got++; g.refit(); g.gainXp(12); g.emit({ type: 'sound', name: 'loot' });
    if (W.waves.includes(d.got) && d.got < d.all) { const p = g.player.pos; if (g.director.ambush(undefined, { x: p.x, z: p.z, r0: 90, r1: 210, from: 'на шум' })) g.emit({ type: 'sound', name: 'alarm' }); }
    if (d.got >= d.all) this.stop(`Место выбрано до дна: ${D.kind === 'oil' ? 'нефть' : 'медь'}, ${d.got}. Через ${W.rest} дня наберётся снова.`, true);
  }
  clear() { if (this.dig) { if (this.dig.got) this.g.state.dug[this.dig.i] = this.g.state.day; this.dig = null; } }
}
