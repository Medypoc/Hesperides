/** Машины фракций: где стоят, кому их продают и чем они лучше обычных. */
import { describe, expect, it } from 'vitest';
import { FACTIONS, MAKES, OWN, PAINTS, VEHICLES, baseOf } from '../src/sim/data';
import { buildSpec, loadGame, newGame, newVehicle, specOf, visited } from '../src/sim/state';
import * as E from '../src/sim/economy';

const rich = () => { const s = newGame(1); s.money = 9000; s.marks.push('high:in'); s.rep = { company: 70, british: 70, prospectors: 70, bandits: 70 }; return s; };

describe('машины фракций', () => {
  it('у каждой фракции есть своя машина', () => { expect(MAKES.map((k) => VEHICLES[k].maker).sort()).toEqual(Object.keys(FACTIONS).sort()); });
  it('стоят только в городах своей фракции, у Братства в форте', () => {
    const s = newGame(1); expect(E.makesAt(s, 'port')).toEqual(['inspector']); expect(E.makesAt(s, 'wells')).toEqual(['adit']); expect(E.makesAt(s, 'crown').sort()).toEqual(['uhlan', 'viper']); expect(E.makesAt(s, 'evergreen')).toEqual(['inspector']);
  });
  it('продают после поездки на нагорье и с репутацией 60', () => {
    const s = rich(); s.marks = []; expect(visited(s)).toBe(false); expect(E.carLock(s, 'adit')).toMatchObject({ far: true, left: 0 }); expect(E.buyVehicle(s, 'adit', 'wells')).toBe(false);
    s.marks.push('high:in'); s.rep.prospectors = 42; expect(E.carLock(s, 'adit')).toMatchObject({ who: 'prospectors', far: false, left: 18 }); expect(E.buyVehicle(s, 'adit', 'wells')).toBe(false);
    s.rep.prospectors = 60; expect(E.carLock(s, 'adit')).toBeNull(); expect(E.buyVehicle(s, 'adit', 'port')).toBe(false); expect(E.buyVehicle(s, 'adit', 'wells')).toBe(true); expect(E.buyVehicle(s, 'adit', 'wells')).toBe(false);
  });
  it('обычные машины продают всем и везде', () => { const s = newGame(1); for (const k of OWN) expect(E.carLock(s, k)).toBeNull(); });
  it.each(MAKES)('%s: лучше обычной машины на той же раме и дороже её', (k) => {
    const a = buildSpec(newVehicle(k)), b = buildSpec(newVehicle(baseOf(k))); expect(a.hp).toBeGreaterThan(b.hp * 1.3); expect(a.armor).toBeGreaterThan(b.armor); expect(a.guns).toBe(2); expect(a.price).toBeGreaterThanOrEqual(1200); expect(a.price).toBeLessThanOrEqual(2000); expect(a.size).toEqual(b.size); expect(VEHICLES[k].paint! in PAINTS).toBe(true);
  });
  it.each(MAKES)('%s: детали покупают и возвращают заводские, кабину и кузов не меняют', (k) => {
    const s = rich(); E.addVehicle(s, k); expect(s.paints).toContain(VEHICLES[k].paint); expect(specOf(s).guns).toBe(2); expect(s.garage[1]!.guns).toHaveLength(2);
    expect(E.partList(k, 'cab')).toEqual(['stock']); expect(E.partList(k, 'bed')).toEqual(['stock']); expect(E.setBody(s, 'cab', 'heavy')).toBe(false);
    const own = s.garage[1]!.wheels, other = own === 'road' ? 'field' : 'road', m = s.money; expect(E.ownsBody(s, 'wheels', own)).toBe(true); expect(E.setBody(s, 'wheels', other)).toBe(true); expect(s.money).toBeLessThan(m); const left = s.money; expect(E.setBody(s, 'wheels', own)).toBe(true); expect(s.money).toBe(left);
    const t = loadGame(JSON.parse(JSON.stringify(s)))!; expect(t.garage[1]!.kind).toBe(k); expect(t.garage[1]!.paint).toBe(VEHICLES[k].paint);
  });
});
