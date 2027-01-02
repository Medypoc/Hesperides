/** Бот сюжета: сам ездит к цели (переставляет машину), выбирает ответы по списку и держит грузовик на спуске. */
import type { Game } from '../src/sim/game';
import { CHARS, POIS, QUESTS, TOWNS, keys, type CharId } from '../src/sim/data';
import { dist2 } from '../src/sim/math';
import { idle } from '../src/sim/vehicle';

export function drive(g: Game, want: string[], rich = false) {
  const log = { close: 0, lines: [] as string[] }; let guard = 0;
  const talk = () => { let n = 0; while (g.dialog) { if (n++ > 400) throw new Error(`разговор не кончается: ${g.dialog.title}: ${g.dialog.options.map((o) => o.label).join(' | ')}`); const d = g.dialog, o = d.options; if (d.title.startsWith('Конец версии')) log.close++; if (/undefined|null/.test(d.text)) throw new Error(d.text); log.lines.push(...(d.log ?? []).slice(d.fresh ?? 0).map((k) => k.text), d.text); let i = o.findIndex((k) => want.some((w) => w !== '$' && k.label.includes(w)) && !k.disabled); if (i < 0) i = o.findIndex((k) => k.label === '«Я уже умею»'); if (i < 0) i = o.findIndex((k) => k.kind !== 'skip' && !k.disabled); g.answer(Math.max(0, i)); } };
  const go = (x: number, z: number) => { const r = g.terrain.nearestRoad(x, z)!; const p = r && r.d < 30 ? r.road.pts[r.i]! : { x, z }; g.player.place(p.x, p.z, 0, g.terrain); };
  while (guard++ < 400) {
    talk(); if (rich && g.state.money < 400) g.state.money = 400;
    const id = keys(QUESTS).find((q) => g.state.quests[q] && !g.state.quests[q]!.done); if (!id) { for (let i = 0; i < 130; i++) g.step(idle()); talk(); if (keys(QUESTS).every((q) => g.state.quests[q]?.done)) break; continue; }
    const at = g.state.quests[id]!.stage, st = QUESTS[id].stages[at]!; g.player.state.hp = g.player.spec.hp; g.player.state.fuel = 30;
    if (st.type === 'talk') {
      const who = st.who!; if (who in CHARS) { const t = CHARS[who as CharId].town; if (g.mode !== 'town' || g.town !== t) { if (g.mode === 'town') g.leaveTown(); go(TOWNS[t].x, TOWNS[t].z); g.enterTown(t); } if (!g.quests.present(t).includes(who as CharId)) throw new Error(`${who} не в баре`); g.quests.sit(who as CharId); const o = g.quests.options().find((k) => k.label.includes(QUESTS[id].title)); if (!o) throw new Error(`нет строки задания у ${who}`); o.run(); }
      else { if (g.mode === 'town') g.leaveTown(); const p = POIS[who as keyof typeof POIS]; go(p.x, p.z); g.quests.visit(who as never); } talk(); continue;
    }
    if (g.mode === 'town') g.leaveTown();
    if (st.type === 'hold') { const b = g.brakes.at(); if (!g.brakes.on) go(b.x, b.z + 10); for (let i = 0; i < 60; i++) { g.step(idle()); if (g.dialog) break; if (g.brakes.on) { const q = g.brakes.at(), v = g.npcs.find((n) => n.brain.tag === 'brakes')!.v, back = v.half[2] + g.player.half[2] + 0.4; g.player.place(q.x - Math.sin(v.yaw) * back, q.z - Math.cos(v.yaw) * back, v.yaw, g.terrain); } } continue; }
    const t = g.quests.target(id); if (t && dist2(t, g.player.pos) > 14) go(t.x, t.z);
    for (let i = 0; i < 40 && !g.dialog && g.state.quests[id]!.stage === at; i++) g.step(idle());
    if (st.type === 'kill') for (const n of g.npcs.filter((k) => k.brain.tag === `q:${id}` || k.v.faction === 'bandits')) g.wound(n.v, 9999, 'rear', { x: 0, y: 0, z: -1 }, 1, g.player, n.v.pos);
  }
  if (guard >= 400) { const id = keys(QUESTS).find((q) => g.state.quests[q] && !g.state.quests[q]!.done); throw new Error(`застрял: ${id} ${id && g.state.quests[id]!.stage} ${log.lines.slice(-3).join(' // ')}`); }
  return log;
}
