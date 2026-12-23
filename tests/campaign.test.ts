import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MISSIONS } from '../src/data/missions.ts';
import { bots, make, play } from './helpers.ts';

const only = process.env.WORLD ? Number(process.env.WORLD) : -1;
for (const m of MISSIONS.filter(k => only < 0 || k.world === only)) {
  test(`${m.id} ${m.name}`, () => {
    for (const party of [1, 2]) {
      const w = make('mission', { mission: m.id, slots: bots(party, 3).map(s => ({ ...s, team: 0 })) });
      assert.equal(w.s.tanks.filter(t => t.slot >= 0).length, 2, 'two tanks, even when playing alone');
      assert.equal(w.s.tanks.filter(t => t.team === 1).length, m.enemies.length);
      for (const t of w.s.tanks) if (!t.fly && t.unit !== 'b_kraken') assert.ok(t.y > w.s.waterY, `${t.name} starts under water`);
      for (const p of w.s.props) assert.ok(p.y > w.s.waterY - 1, `${p.k} starts under water`);
      const r = play(w, 60 * 60 * 14);
      assert.equal(r.stuck, '', `party of ${party}: ${r.stuck}`);
      assert.ok(!r.events.overdue, `party of ${party}: safety valve used ${r.events.overdue} times`);
    }
  });
}
test('Last Stand runs until everyone is down', () => {
  for (const seed of [1, 2, 3]) {
    const w = make('horde', { seed, slots: bots(2, 3).map(s => ({ ...s, team: 0 })) });
    const r = play(w, 60 * 60 * 25);
    assert.equal(r.stuck, '');
    assert.ok(w.s.m.wave >= 2, `only reached wave ${w.s.m.wave}`);
  }
});
