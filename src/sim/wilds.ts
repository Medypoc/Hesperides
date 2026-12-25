/** Глушь: медные жилы и нефтяные выходы. */
import type { Game, Thing } from './game';
import { WILDS, type GoodId } from './data';
import { DT } from './game';
import { give, has } from './state';
import { dist2 } from './math';

export class Wilds {
  /** Идёт добыча: номер места, секунды до следующей порции, сколько взято и сколько вы простояли в стороне. */
  dig: { i: number; t: number; got: number; /** Сколько там сегодня есть. Заранее не говорим. */ all: number; away: number; thing: Thing } | null = null;
  constructor(private g: Game) {}
  /** Расставляет жилы. Жила стоит у подножия горы, up смотрит на склон. */
  plant() {
    const g = this.g;
    WILDS.digs.forEach((d, i) => { if (g.away(d)) return; const p = this.flat(d.x, d.z, 14), t = g.addThing({ kind: 'vein', look: d.kind, x: p.x, z: p.z, yaw: d.up + Math.PI, r: 12, label: '' }); t.use = () => this.start(i, t); this.name(i, t); });
  }
  /** Ровная площадка рядом с точкой: на склоне машина не устоит. */
  private flat(x: number, z: number, reach: number) {
    const T = this.g.terrain; let best = this.g.clearSpot(x, z, 0, 1), low = 1e9; for (let r = 0; r <= reach; r += 7) for (let a = 0; a < 6.28; a += r ? 7 / r : 7) {
      const q = this.g.clearSpot(x + Math.cos(a) * r, z + Math.sin(a) * r, 0, 1), h = T.height(q.x, q.z); let d = r * 0.006; for (const [i, j] of [[9, 0], [-9, 0], [0, 9], [0, -9]] as const) d += Math.abs(T.height(q.x + i, q.z + j) - h) / 4; if (h > 0.6 && T.riverDist(q.x, q.z) > 14 && d < low) { low = d; best = q; } if (low < 0.5) return best; }
    return best;
  }
  private name(i: number, t: Thing) { const d = WILDS.digs[i]!; t.label = this.rest(i) ? `${d.name}: пока пусто` : `${d.name}: начать добычу, будет шумно`; }
  /** Сколько единиц даёт одна порция. */
  private get load() { return has(this.g.state, 'miner') ? 2 : 1; }
  /** Сколько дней ещё ждать. */
  rest(i: number) { const s = this.g.state, day = s.dug[i]; return day === undefined ? 0 : Math.max(0, day + WILDS.dig.rest - s.day); }
  start(i: number, t: Thing) {
    const g = this.g; if (this.dig) return g.note('Добыча уже идёт, держитесь рядом'); if (this.rest(i)) return g.note(`Здесь пока пусто. Приезжайте через ${this.rest(i)} дн.`);
    if (Math.abs(g.player.speed) > 6) return g.note('Сначала остановитесь'); this.dig = { i, t: WILDS.dig.sec, got: 0, all: g.rng.int(WILDS.dig.units[0]!, WILDS.dig.units[1]!), away: 0, thing: t }; g.note('Насос застучал. Держитесь рядом и следите за дорогой: шум слышно далеко', 'good'); g.emit({ type: 'sound', name: 'horn' });
  }
  private stop(why: string, ok: boolean) { const d = this.dig!; this.dig = null; if (d.got) this.g.state.dug[d.i] = this.g.state.day; this.name(d.i, d.thing); this.g.note(why, ok ? 'good' : 'bad'); this.g.emit({ type: 'save' }); }
  step() {
    const g = this.g, d = this.dig; if (g.tick % 120 === 0) for (const t of g.things) if (t.kind === 'vein') { const i = WILDS.digs.findIndex((k) => dist2(k, t) < 140); if (i >= 0) this.name(i, t); }
    if (!d) return; const D = WILDS.digs[d.i]!, W = WILDS.dig; d.thing.label = `${D.name}: насос работает, добыто ${d.got * this.load}`;
    if (dist2(d.thing, g.player.pos) > W.reach) { if ((d.away += DT) > 9) this.stop('Вы уехали, и насос захлебнулся.', false); return; } d.away = 0;
    if (g.tick % 75 === 0) g.emit({ type: 'sound', name: 'pump' }); if ((d.t -= DT) > 0) return; d.t = W.sec;
    let n = 0; while (n < this.load && give(g.state, D.kind as GoodId)) n++; if (!n) return this.stop('Багажник полон. Насос заглушили.', d.got > 0); d.got++; g.refit(); g.gainXp(12); g.emit({ type: 'sound', name: 'loot' });
    if (W.waves.includes(d.got) && d.got < d.all) { const p = g.player.pos; if (g.director.ambush(undefined, { x: p.x, z: p.z, r0: 90, r1: 210, from: 'на шум' })) g.emit({ type: 'sound', name: 'alarm' }); }
    if (d.got >= d.all) this.stop(`Место выбрано до дна: ${D.kind === 'oil' ? 'нефть' : 'медь'}, ${d.got * this.load}. Через ${W.rest} дня наберётся снова.`, true);
  }
  clear() { if (this.dig) { if (this.dig.got) this.g.state.dug[this.dig.i] = this.g.state.day; this.dig = null; } }
}
