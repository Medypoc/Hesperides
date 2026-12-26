/** Ящики с добычей. Лежат у находок в стороне от больших дорог (Terrain.finds). На карте их нет: они награда тому, кто свернул посмотреть. */
import type { Game, Thing } from './game';
import { CFG, type ItemId } from './data';
import { rollArm, type Trim } from './gear';
import type { Find, PropKind } from './terrain';

/** Возле чего люди оставляют вещи и что вы прочитаете, открыв ящик. */
const NEAR: Partial<Record<PropKind, string>> = {
  ruin: 'Ящик стоял под обвалившейся стеной. Хозяева дома уехали налегке.', shell: 'Стены обгорели, а ящик в углу уцелел.', hulk: 'Ящик выпал из кузова, когда машину бросили.', cart: 'Повозка сломалась, и груз оставили рядом с ней.',
  traction: 'Тягач заглох, а ящик с ним не увезли.', steamtank: 'Экипаж ушёл пешком и лишнего не взял.', campfire: 'Здесь ночевали и уехали в спешке.', cairn: 'Ящик спрятали за камнями, но не слишком старались.', hoodoo: 'Ящик убрали в тень скалы и не вернулись за ним.', baobab: 'Ящик спрятали между корнями.', totem: 'Племена обходят это место, поэтому ящик не тронули.', deadtree: 'Ящик привязали к сухому дереву, верёвка давно сгнила.',
};

export class Crates {
  private spots: Find[] = []; private made = new Map<number, Thing>();
  constructor(private g: Game) {}
  /** Новая земля: ставим все ящики, которые ещё не открыты. */
  plant() { this.spots = this.g.terrain.finds; this.made.clear(); this.fill(false); }
  /** Пустые ящики через несколько дней появляются снова, но не на глазах. */
  fill(careful = true) {
    const g = this.g, s = g.state; this.spots.forEach((p, i) => {
      const id = this.id(i), day = s.boxes[id]; if (this.made.get(i)?.used === false || (day !== undefined && s.day < day + CFG.crates.rest) || (careful && g.sees(p))) return; delete s.boxes[id];
      const t = g.addThing({ kind: 'box', x: p.x, z: p.z, yaw: p.yaw, r: 8, label: 'Брошенный ящик: открыть', used: false }); t.use = () => this.open(i, t); this.made.set(i, t);
    });
  }
  private id(i: number) { return `${this.g.terrain.land}:${this.spots[i]!.n}`; }
  private open(i: number, t: Thing) {
    const g = this.g, s = g.state; if (Math.abs(g.player.speed) > 6) return g.note('Сначала остановитесь');
    if (!t.items) { s.boxes[this.id(i)] = s.day; t.items = g.bundle(this.fillUp()); t.label = 'Открытый ящик'; g.emit({ type: 'sound', name: 'loot' }); }
    if (t.items.length) g.openLoot(t, 'Брошенный ящик', NEAR[this.spots[i]!.by]!); else { g.removeThing(t); g.emit({ type: 'save' }); }
  }
  /** Что внутри: немного денег всегда, остальное по случаю. */
  private fillUp() {
    const g = this.g, s = g.state, C = CFG.crates, ids: { id: ItemId; trim?: Trim }[] = [], add = (id: ItemId) => ids.push({ id }), cash = g.rng.int(C.money[0]!, C.money[1]!); s.money += cash; s.stats.earned += cash; g.gainXp(C.xp);
    g.note(`В ящике ${cash} $`, 'good'); if (g.rng.chance(C.goods)) add(g.swag()); if (g.rng.chance(C.part)) add('part'); if (g.rng.chance(C.gun)) ids.push(rollArm(g.model(g.rng.pick(['mg', 'shotgun', 'hmg'] as const), Math.min(2, Math.floor(s.level / 5))), g.rng, CFG.arms.loot[1]!, s.found, CFG.arms.flaw)); return ids;
  }
}
