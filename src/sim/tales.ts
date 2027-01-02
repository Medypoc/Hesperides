/** Короткие истории в дороге: события, цепочки с продолжением и попутчики. Содержание лежит в src/data/tales.json. */
import type { Game, Thing } from './game';
import { RIDERS, TALES, keys, type RiderId, type TaleId } from './data';
import { holds } from './state';

export class Tales {
  private hush = 0; private last: TaleId | null = null;
  constructor(private g: Game) {}
  /** Что может случиться сегодня. Продолжения ждут своего дня. */
  ready(kind: 'event' | 'chain'): TaleId[] {
    const s = this.g.state; if (s.coast === 'new') return []; /* Дорожных историй на новом побережье пока нет. */ return keys(TALES).filter((id) => { const T = TALES[id]; if (T.kind !== kind || id === this.last || !holds(s, T.if)) return false; const seen = s.tales[id];
      if (kind === 'event') return (seen === undefined || s.day - seen >= 3) && !(s.rider && T.choices.some((c) => c.rider));
      const prev = T.after === undefined ? 0 : s.tales[T.after]; return seen === undefined && prev !== undefined && s.day >= prev + (T.wait ?? 0); });
  }
  /** Ставит историю у дороги впереди. Люди и тележки ждут на обочине, а не на полотне. */
  place(id: TaleId, at = this.g.director.spot(10)): Thing {
    const g = this.g, T = TALES[id]; this.last = id; const t = g.addThing({ kind: 'tale', look: T.look, x: at.x, z: at.z, yaw: at.yaw, r: 13, label: T.label, event: true, life: 150 });
    g.note(T.notice); t.use = () => this.tell(id, t); return t;
  }
  private tell(id: TaleId, t: Thing) {
    const g = this.g, T = TALES[id], base = { title: T.title, speaker: T.speaker, face: 'none' as const, look: T.face, who: T.who }; if (Math.abs(g.player.speed) > 9) return g.note('Сначала притормозите');
    g.ask({ ...base, text: g.quests.told(T.text), options: g.quests.pick(T.choices, (_, text) => { g.state.tales[id] = g.state.day; g.removeThing(t); if (T.chain) g.gainXp(20); g.ask({ ...base, text, options: [{ label: 'Дальше', hint: '', run: () => { g.refit(); g.emit({ type: 'save' }); } }] }); }) });
  }
  step(dt: number) {
    const g = this.g, id = g.state.rider; if (!id || this.hush < 0) return; this.hush += dt; if (this.hush > 14) { this.hush = -1; g.emit({ type: 'say', id: g.player.id, name: RIDERS[id].name, faction: 'player', text: RIDERS[id].line }); }
  }
  seat(id: RiderId) { this.g.state.rider = id; this.hush = 0; }
  /** Город: попутчик выходит и расплачивается. */
  arrive() { const g = this.g, id = g.state.rider; if (!id) return; const R = RIDERS[id]; g.state.rider = null; g.quests.reward(R); g.note(R.arrive, 'good'); }
}
