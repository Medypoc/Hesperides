/** Туман на карте: что игрок уже видел своими глазами или на купленной карте. Хранится клетками по биту. */
import { POIS, TOWNS, keys, type PoiId, type TownId } from './data';
import { dist2 } from './math';
import { mark as remember, type GameState } from './state';
import { CELL } from './terrain';
import { LANDS } from './lands';
import type { Game } from './game';

/** Сторона клетки, метры. Как далеко открывает едущая машина и как широко виден город, в который въехали. */
export const SIDE = 48;
/** Как близко проехать мимо заправки, чтобы она попала на карту. */
const SIGHT = 200, TOWN = 300, NEAR = 60;

export class Fog {
  /** Клеток по стороне. */ readonly n: number; /** Растёт, когда открылось новое: карту перерисовывают только тогда. */ turn = 1;
  private bits: number[];
  constructor(private g: Game) {
    const T = g.terrain, s = g.state; this.n = Math.ceil(T.size / SIDE); const old = s.seen[T.land], size = Math.ceil((this.n * this.n) / 32);
    this.bits = s.seen[T.land] = old?.length === size ? old : new Array<number>(size).fill(0);
    // Сохранение старше тумана: большие дороги и места, где вы были, уже знакомы.
    if (s.drove.includes(T.land)) { s.drove = s.drove.filter((l) => l !== T.land); for (const r of T.roads) if (r.id === 'main') for (let i = 0; i < r.pts.length; i += 8) this.look(r.pts[i]!, SIGHT); for (const id of T.towns) this.look(TOWNS[id], TOWN); for (const id of T.places) if (s.pois.includes(id)) this.look(POIS[id], SIGHT); }
    // Взятая база остаётся на карте, даже если в новой версии игры она переехала.
    for (const b of T.bases) if (b.fort !== undefined && s.marks.includes(`fort:${b.fort}`) && !this.open(b)) this.look(b, SIGHT);
    this.step();
  }
  private at(i: number, j: number) { const k = j * this.n + i; return (this.bits[k >> 5]! >>> (k & 31)) & 1; }
  /** Открыта ли клетка с этим номером. Нужно карте. */
  cell(i: number, j: number): boolean { return i >= 0 && j >= 0 && i < this.n && j < this.n && !!this.at(i, j); }
  /** Открыта ли точка. */
  open(p: { x: number; z: number }): boolean { const T = this.g.terrain; return this.cell(Math.floor((p.x - T.x0) / SIDE), Math.floor((p.z - T.z0) / SIDE)); }
  /** Открывает круг. */
  look(p: { x: number; z: number }, r: number) {
    const T = this.g.terrain, u = (p.x - T.x0) / SIDE, v = (p.z - T.z0) / SIDE, R = r / SIDE;
    for (let j = Math.max(0, Math.floor(v - R)); j <= Math.min(this.n - 1, v + R); j++) for (let i = Math.max(0, Math.floor(u - R)); i <= Math.min(this.n - 1, u + R); i++) if (Math.hypot(i + 0.5 - u, j + 0.5 - v) <= R && !this.at(i, j)) { const k = j * this.n + i; this.bits[k >> 5]! |= 1 << (k & 31); this.turn++; }
  }
  /** Обучение начинается вдали от порта: всё, что открылось до этого, снова закрыто. */
  hide() { this.bits.fill(0); this.turn++; this.step(); }
  /** Карта картографа: открыта вся земля. */
  all() { this.bits.fill(-1); this.turn++; for (const p of this.g.terrain.pumps) remember(this.g.state, `pump:${p.name}`); }
  /** Команда консоли: тумана нет нигде, и там, где игрок ещё не был. */
  lift() { this.all(); const s: GameState = this.g.state; for (const l of keys(LANDS)) if (l !== this.g.terrain.land) { const n = Math.ceil((LANDS[l].cells * CELL) / SIDE); s.seen[l] = new Array<number>(Math.ceil((n * n) / 32)).fill(-1); s.drove = s.drove.filter((d) => d !== l); for (const [name] of LANDS[l].pumps) remember(s, `pump:${name}`); } }
  /** На карте ли заправка: мимо неё проезжали или она была на купленной карте. В начале игры их не видно, решение по отзыву. */
  pump(p: { name: string }): boolean { return this.g.state.marks.includes(`pump:${p.name}`); }
  /** Машина открывает землю вокруг себя. */
  step() { const p = this.g.player.pos; this.look(p, SIGHT); for (const id of this.g.terrain.towns) if (dist2(TOWNS[id], p) < 120) this.look(TOWNS[id], TOWN); for (const q of this.g.terrain.pumps) if (dist2(q, p) < NEAR && !this.pump(q)) { remember(this.g.state, `pump:${q.name}`); this.turn++; } }
  /** Нанесено ли место на карту: вы там были или проезжали рядом. Спрятанные места появляются, только когда вы в них побывали. */
  charted(id: PoiId): boolean { const g = this.g; return g.quests.known(id) && (g.state.pois.includes(id) || (!POIS[id].hid && this.open(POIS[id]))); }
  /** Знает ли игрок, где город: видел его сам или купил карту. Взятая работа город не открывает, на карте только метка цели, решение по отзыву. */
  town(id: TownId): boolean { return this.open(TOWNS[id]); }
  /** Открыта ли вся локация. */
  get full() { for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) if (!this.at(i, j)) return false; return true; }
}
