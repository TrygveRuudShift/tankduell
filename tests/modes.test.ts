import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAPS } from '../src/data/maps.ts';
import { MODE, MUTATORS, VERSUS } from '../src/data/modes.ts';
import { bots, make, play } from './helpers.ts';

for (const mode of VERSUS) {
  test(`${MODE[mode].name}: bots play it to the end`, () => {
    let done = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const w = make(mode, { seed: seed * 37, slots: bots(seed === 4 ? 4 : 2, 3) });
      const r = play(w, 60 * 60 * 15);
      assert.equal(r.stuck, '', `seed ${seed}: ${r.stuck}`);
      assert.ok(!r.events.overdue, `seed ${seed}: safety valve used ${r.events.overdue} times`);
      if (w.s.phase === 'over') done++;
    }
    assert.ok(done >= 3, `only ${done} of 4 finished within 15 minutes of game time`);
  });
}
for (const weapons of ['hand', 'draft', 'shop', 'arsenal', 'basic'] as const) {
  test(`duel with the ${weapons} weapon rule`, () => {
    const w = make('duel', { seed: 808, rules: { weapons } });
    const r = play(w, 60 * 60 * 12);
    assert.equal(r.stuck, '');
    assert.equal(w.s.phase, 'over');
  });
}
for (const m of MUTATORS) {
  test(`mutator: ${m.name}`, () => {
    const w = make('duel', { seed: 606, mutators: [m.id] });
    const r = play(w, 60 * 60 * 12);
    assert.equal(r.stuck, '');
    assert.equal(w.s.phase, 'over');
  });
}
for (const map of MAPS) {
  test(`map: ${map.name}`, () => {
    for (const seed of [5, 6]) {
      const w = make('duel', { seed, map: map.id, slots: bots(2, 3) });
      const start = w.s.tanks.map(t => ({ x: t.x, y: t.y }));
      assert.ok(Math.abs(start[0].x - start[1].x) > w.t.w * 0.3, 'tanks start well apart');
      for (const t of start) assert.ok(t.y > w.s.waterY + 1, 'tanks start on dry land');
      const r = play(w, 60 * 60 * 12);
      assert.equal(r.stuck, '');
      assert.equal(w.s.phase, 'over');
    }
  });
}
