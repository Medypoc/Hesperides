/** Правки 0.39.3: штурм базы издали, легендарные орудия, прилавки, карта и карточки знакомства. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { CFG, CHARS, FORTS, NAMED, QUESTS, TOWNS, keys } from '../src/sim/data';
import { quality } from '../src/sim/gear';
import { ITEMS } from '../src/sim/trunk';
import * as E from '../src/sim/economy';
import { effects } from '../src/sim/quests';
import { active, loadGame, newGame, newVehicle } from '../src/sim/state';
import { dist2 } from '../src/sim/math';
import { idle } from '../src/sim/vehicle';
beforeAll(async () => { await RAPIER.init(); });
const make = (level = 3) => { const s = newGame(1921); s.level = level; const g = new Game(RAPIER, s, 5); g.bandits = false; g.traffic.step = () => {}; g.director.step = () => {}; return g; };
const O = { x: 0, y: 0, z: 0 };

describe('штурм базы издали', () => {
  it('турели отвечают дальше обычного после пяти попаданий, и попадает примерно половина выстрелов', () => {
    const rate: number[] = []; for (const n of [0, 1]) {
      const g = make(6), s = g.state; g.bandits = true; g.camps.step = () => {}; g.rivals.step = () => {}; const b = g.forts.list()[n]!; s.garage[0] = newVehicle('medium', ['cannon']); g.refit(); const run = (sec: number, each = () => {}) => { for (let i = 0; i < sec * 60; i++) { s.time = 0.5; s.sky = 'clear'; g.player.spec.hp = g.player.state.hp = 9e5; if (g.dialog) g.answer(0); each(); g.step({ ...idle(), handbrake: true, aim: O }); } };
      // Место напротив ворот, которое турель видит по прямой: ни холма, ни дерева между ними.
      const T = g.terrain, far = g.forts.at(b, 0, 150); g.player.place(far.x, far.z, b.yaw + Math.PI, T); run(1); const guns = g.forts.crew(n).filter((k) => k.v.rail && k.v.state.guns[0]); expect(guns.length).toBeGreaterThan(0); for (const k of g.forts.crew(n)) if (!k.v.rail) g.drop(k); /* Без машин база считалась бы взятой. */ (g.forts as unknown as { rest(): number }).rest = () => 1;
      let at = far, best = -1; for (let f = 125; f < 165; f += 4) for (let a = -60; a <= 60; a += 4) { const p = g.forts.at(b, a, f), y = T.height(p.x, p.z) + 1.2; if (y < 1.5) continue; let see = 0; for (const k of guns) { const m = k.v.muzzle(0), l = Math.hypot(p.x - m.x, y - m.y, p.z - m.z), h = g.world.castRay(new RAPIER.Ray(m, { x: (p.x - m.x) / l, y: (y - m.y) / l, z: (p.z - m.z) / l }), l - 1, true, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC); see += h ? h.timeOfImpact / l : 1; } if (see > best) { best = see; at = p; } }
      g.player.place(at.x, at.z, b.yaw + Math.PI, T); run(1);
      let shots = 0, hits = 0; const emit = g.emit.bind(g); g.emit = (e) => { if (e.type === 'shot' && !e.own) shots++; if (e.type === 'hit' && e.own) hits++; emit(e); };
      run(6); expect(shots, 'пока по базе не стреляют, она молчит').toBe(0); let t = 0; run(45, () => { if (t++ % 120 === 0) g.wound(guns[0]!.v, 1, 'side', O, 1, g.player, guns[0]!.v.pos); }); console.log(FORTS[n]!.name, FORTS[n]!.turrets, 'выстрелов', shots, 'попаданий', hits, 'видно', best); expect(shots).toBeGreaterThan(8); rate.push(hits / shots);
    }
    const k = rate.reduce((a, b) => a + b) / rate.length; expect(k).toBeGreaterThan(0.3); expect(k).toBeLessThan(0.7);
  }, 120000);
  it('ворота вдвое слабее прежнего', () => { expect(CFG.raid.gate).toBe(0.5); });
});
describe('легендарные орудия', () => {
  it('до десятого уровня не падают, а заслуженное именное орудие отдаёт сильный враг позже', () => {
    const g = make(3), s = g.state; for (let i = 0; i < 400; i++) expect(quality(g.prize('shotgun').trim)).toBeLessThan(3);
    const [i] = g.spoils('fort:0'); expect(quality(i!.trim)).toBe(2); expect(s.found).toEqual([]); expect(s.late).toEqual(['cockerel']); s.level = CFG.arms.legend; expect(g.prize('shotgun').trim!.named).toBe('cockerel'); expect(s.found).toContain('cockerel'); expect(s.late).toEqual([]);
    let got = 0; for (let k = 0; k < 200; k++) got += +(quality(g.prize('shotgun').trim) === 3); expect(got).toBeGreaterThan(3);
  });
  it('амулет с базы достаётся сразу', () => { const g = make(3), k = keys(NAMED).find((n) => NAMED[n].item === 'charm' && /^(fort|rival|boss)/.test(NAMED[n].from))!; expect(g.unique(k).trim!.named).toBe(k); });
});
describe('прилавки', () => {
  it('приборы продают в каждом городе, купленный встаёт на машину', () => {
    const s = newGame(1921); s.money = 999; for (const t of keys(TOWNS)) { const l = E.gears(s, t); expect(l.filter((i) => i.trim?.affix).length, t).toBe(CFG.gears.shelf); expect(new Set(l.map((i) => i.trim!.affix ?? i.trim!.named)).size).toBe(l.length); expect(l.every((i) => ITEMS[i.id].kind === 'gear')).toBe(true); }
    const l = E.gears(s, 'port').filter((i) => i.trim?.affix).map((i) => i.uid); expect(E.buyGear(s, 'port', l[0]!)).toBe('dash'); expect(E.buyGear(s, 'port', l[1]!)).toBe('dash'); expect(E.buyGear(s, 'port', l[2]!)).toBe('trunk'); expect(active(s).dash).toHaveLength(2); expect(s.money).toBe(999 - 3 * CFG.gears.price); expect(E.gears(s, 'port').some((i) => l.includes(i.uid))).toBe(false);
  });
  it('старое сохранение получает прилавок приборов', () => { const s = JSON.parse(JSON.stringify(newGame(1))); delete s.gears; delete s.late; s.arms = { port: [] }; const t = loadGame(s)!; expect(t.late).toEqual([]); expect(t.arms).toEqual({}); expect(E.gears(t, 'port').length).toBeGreaterThan(2); });
});
describe('слова и карта', () => {
  it('взятый контракт не открывает город на карте', () => {
    const g = make(), s = g.state; s.contracts.push({ id: 5, type: 'delivery', from: 'port', to: 'wells', title: 'Проба', text: '', pay: 1, xp: 1, item: 'crate' as never }); s.track = 'c:5'; expect(g.errands().some((e) => dist2(e, TOWNS.wells) < 40)).toBe(true); expect(g.fog.town('wells')).toBe(false); g.fog.look(TOWNS.wells, 100); expect(g.fog.town('wells')).toBe(true);
  });
  it('последствия показаны словами, без чисел', () => { const all = JSON.stringify(QUESTS, (_, v) => v), l: string[] = []; const walk = (o: unknown): void => { if (!o || typeof o !== 'object') return; if ('label' in o) l.push(...effects(o as never).map((e) => e.text)); Object.values(o).forEach(walk); }; walk(JSON.parse(all)); expect(l.length).toBeGreaterThan(30); expect(l.filter((t) => /\d/.test(t))).toEqual([]); });
  it('при знакомстве человек не говорит, чего хочет, и не выдаёт сюжет', () => { for (const c of keys(CHARS)) { if (c === 'amos') continue; const C = CHARS[c]; expect(`${C.hello} ${C.temper} ${C.quirk}`, c).not.toMatch(/хочу|хочет|верн[уё]|яблок|Страж|Хейл/); } });
});
