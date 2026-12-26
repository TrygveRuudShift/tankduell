import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARMS_LADDER, BALL_POOL, GIFT_POOL, SHELLS, WEAPON_LIST, WEAPONS } from '../src/data/weapons.ts';
import { CRITTERS } from '../src/data/critters.ts';
import { MISSIONS } from '../src/data/missions.ts';
import { PERKS } from '../src/data/perks.ts';
import { UNIT_LIST } from '../src/data/units.ts';
import { World } from '../src/sim/world.ts';
import { bots, check, make } from './helpers.ts';

const known = (id: string, where: string) => assert.ok(WEAPONS[id], `${where} names an unknown weapon: ${id}`);

test('data tables only refer to things that exist', () => {
  for (const w of WEAPON_LIST) {
    if (w.shell) assert.ok(SHELLS[w.shell], `${w.id} -> shell ${w.shell}`);
    assert.ok(w.name && (w.special || w.desc), `${w.id} needs a name and a description`);
  }
  for (const [k, s] of Object.entries(SHELLS)) if (s.split) assert.ok(SHELLS[s.split.k], `${k} splits into ${s.split.k}`);
  for (const c of CRITTERS) known(c.ult, c.id);
  for (const u of UNIT_LIST) for (const g of u.guns) known(g, u.id);
  for (const m of MISSIONS) for (const id of Object.keys(m.kit)) known(id, m.id);
  for (const p of PERKS) for (const a of p.ammo ?? []) if (a !== '?') known(a, p.id);
  for (const id of [...ARMS_LADDER.slice(0, -1), ...BALL_POOL, ...GIFT_POOL]) known(id, 'pool');
});

function toAim(w: World): void { for (let i = 0; i < 900 && w.s.phase !== 'aim'; i++) w.step(); assert.equal(w.s.phase, 'aim'); }

for (const def of WEAPON_LIST.filter(w => !w.special)) {
  test(`${def.name} (${def.id}) fires and the turn carries on`, () => {
    for (const seed of [11, 12]) {
      const w = make('duel', { seed, map: 'apple', slots: bots(2, 0), rules: { wind: 0, props: 0, crates: 0, turn: 0 } });
      toAim(w);
      const me = w.active()!, foe = w.s.tanks.find(t => t !== me)!;
      // Stand the two within comfortable range of everything.
      const x = 95 + seed; foe.x = x + 26; me.x = x;
      for (const t of [me, foe]) { t.y = w.t.floor(t.x, w.t.h - 1) + t.r + 0.1; t.ground = true; }
      w.s.players[me.slot].ammo[def.id] = 1;
      const before = w.s.turn;
      w.step([{ c: 'fire', w: def.id, a: def.aim === 'line' ? 4 : 58, p: 36, x: foe.x, y: foe.y }]);
      assert.equal(w.s.players[me.slot].ammo[def.id], 0, 'ammo is used up');
      if (def.free) assert.equal(w.s.phase, 'aim', 'free actions keep the turn');
      else assert.notEqual(w.s.phase, 'aim', 'weapons use up the turn');
      if (def.free) w.step([{ c: 'skip' }]);
      let n = 0;
      while (w.s.turn === before && w.s.phase !== 'over' && n++ < 60 * 45) { w.step(); if (n % 20 === 0) check(w); }
      assert.ok(n < 60 * 28, `took ${Math.round(n / 60)} s to settle`);
      assert.ok(!w.events.some(e => e.e === 'overdue'), 'needed the safety valve');
    }
  });
}

for (const c of CRITTERS) {
  test(`${c.name}'s special (${c.ult}) works`, () => {
    const w = make('duel', { seed: 21, map: 'apple', slots: bots(2, 0).map((s, i) => ({ ...s, critter: i ? 'bear' : c.id })), rules: { wind: 0, props: 0, crates: 0, turn: 0 } });
    toAim(w);
    const me = w.active()!, foe = w.s.tanks.find(t => t !== me)!;
    foe.x = 122; me.x = 96;
    for (const t of [me, foe]) { t.y = w.t.floor(t.x, w.t.h - 1) + t.r + 0.1; t.ground = true; }
    w.step([{ c: 'ult', a: 50, p: 50, x: foe.x, y: foe.y }]);
    assert.equal(w.s.phase, 'aim', 'refused until charged');
    w.s.players[me.slot].ult = 100;
    w.step([{ c: 'ult', a: 50, p: 50, x: foe.x, y: foe.y }]);
    assert.equal(w.s.players[me.slot].ult < 100, true, 'charge is spent');
    const before = w.s.turn;
    if (WEAPONS[c.ult].free) { assert.equal(w.s.phase, 'aim'); w.step([{ c: 'skip' }]); }
    let n = 0;
    while (w.s.turn === before && (w.s.phase as string) !== 'over' && n++ < 60 * 45) w.step();
    assert.ok(n < 60 * 25, `took ${Math.round(n / 60)} s to settle`);
  });
}
