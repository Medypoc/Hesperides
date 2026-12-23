/** Ящики с добычей у развалин и брошенных вещей. На карте их нет: они награда тому, кто смотрит по сторонам. */
import type { Game, Thing } from './game';
import { AMMO, CFG, WEAPONS, type GunId, type ItemId } from './data';
import { rollArm, type Trim } from './gear';
import { active } from './state';
import { dist2 } from './math';
import { Rng } from './rng';
import { yard, type PropKind, type Terrain } from './terrain';

/** Возле чего люди оставляют вещи и что вы прочитаете, открыв ящик. */
const NEAR: Partial<Record<PropKind, string>> = {
  ruin: 'Ящик стоял под обвалившейся стеной. Хозяева дома уехали налегке.', shell: 'Стены обгорели, а ящик в углу уцелел.', hulk: 'Ящик выпал из кузова, когда машину бросили.', cart: 'Повозка сломалась, и груз оставили рядом с ней.',
  traction: 'Тягач заглох, а ящик с ним не увезли.', steamtank: 'Экипаж ушёл пешком и лишнего не взял.', campfire: 'Здесь ночевали и уехали в спешке.', cairn: 'Ящик спрятали за камнями, но не слишком старались.', hoodoo: 'Ящик убрали в тень скалы и не вернулись за ним.', baobab: 'Ящик спрятали между корнями.', totem: 'Племена обходят это место, поэтому ящик не тронули.', deadtree: 'Ящик привязали к сухому дереву, верёвка давно сгнила.',
};
export interface Spot { x: number; z: number; yaw: number; by: PropKind }

/** Места ящиков зависят только от карты. Сначала развалины и обломки, потом приметы у обочин. */
export function spotsOf(t: Terrain): Spot[] {
  const rng = new Rng(t.seed + 71), C = CFG.crates, rank = (k: PropKind) => (['shell', 'ruin', 'hulk', 'steamtank', 'cart', 'traction'].includes(k) ? 0 : 0.15) + rng.next(), out: Spot[] = [];
  for (const [p] of t.props.filter((p) => p.kind in NEAR).map((p) => [p, rank(p.kind)] as const).sort((a, b) => a[1] - b[1])) {
    if (out.length >= C.count) break; if (out.some((o) => dist2(o, p) < C.apart) || t.bases.some((b) => dist2(b, p) < yard(b) + 25)) continue;
    for (let n = 0; n < 8; n++) {
      const a = rng.range(0, 6.28), r = p.kind === 'shell' ? 7.5 : p.kind === 'hoodoo' || p.kind === 'baobab' ? 5 : 4.5, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (!t.clear(x, z, 2.5, 25, 125) || t.props.some((q) => q.r > 0 && dist2(q, { x, z }) < q.r * q.s + 1.4)) continue; out.push({ x, z, yaw: rng.range(0, 6.28), by: p.kind }); break;
    }
  }
  return out;
}

export class Crates {
  private spots: Spot[] = []; private made = new Map<number, Thing>();
  constructor(private g: Game) {}
  /** Новая земля: ставим все ящики, которые ещё не открыты. */
  plant() { this.spots = spotsOf(this.g.terrain); this.made.clear(); this.fill(false); }
  /** Пустые ящики через несколько дней появляются снова, но не на глазах. */
  fill(careful = true) {
    const g = this.g, s = g.state; this.spots.forEach((p, i) => {
      const id = this.id(i), day = s.boxes[id]; if (this.made.get(i)?.used === false || (day !== undefined && s.day < day + CFG.crates.rest) || (careful && g.sees(p))) return; delete s.boxes[id];
      const t = g.addThing({ kind: 'box', x: p.x, z: p.z, yaw: p.yaw, r: 8, label: 'Брошенный ящик: открыть', used: false }); t.use = () => this.open(i, t); this.made.set(i, t);
    });
  }
  private id(i: number) { return `${this.g.terrain.land}:${i}`; }
  private open(i: number, t: Thing) {
    const g = this.g, s = g.state; if (Math.abs(g.player.speed) > 6) return g.note('Сначала остановитесь');
    if (!t.items) { s.boxes[this.id(i)] = s.day; t.items = g.bundle(this.fillUp()); t.label = 'Открытый ящик'; g.emit({ type: 'sound', name: 'loot' }); }
    if (t.items.length) g.openLoot(t, 'Брошенный ящик', NEAR[this.spots[i]!.by]!); else { g.removeThing(t); g.emit({ type: 'save' }); }
  }
  /** Что внутри: немного денег всегда, остальное по случаю. */
  private fillUp() {
    const g = this.g, s = g.state, C = CFG.crates, ids: { id: ItemId; trim?: Trim }[] = [], add = (id: ItemId) => ids.push({ id }), cash = g.rng.int(C.money[0]!, C.money[1]!); s.money += cash; s.stats.earned += cash; g.gainXp(C.xp); let text = `В ящике ${cash} $`;
    const v = active(s), gun = v.guns.find((k): k is GunId => !!k); if (gun && g.rng.chance(C.ammo)) { const a = WEAPONS[gun].ammo, n = Math.min(AMMO[a].pack, AMMO[a].max - v.ammo[a]); if (n > 0) { v.ammo[a] += n; text += ` и ${AMMO[a].name.toLowerCase()}: ${n}`; } }
    g.note(text, 'good'); if (g.rng.chance(C.goods)) add(g.swag()); if (g.rng.chance(C.part)) add('part'); if (g.rng.chance(C.gun)) ids.push(rollArm(g.model(g.rng.pick(['mg', 'shotgun', 'hmg'] as const), Math.min(2, Math.floor(s.level / 5))), g.rng, CFG.arms.loot[1]!, s.found, CFG.arms.flaw)); return ids;
  }
}
