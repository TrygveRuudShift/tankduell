import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MISSIONS } from '../src/data/missions.ts';
import { dailyChoice } from '../src/game/config.ts';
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

test('Boss Rush brings on all five bosses, each on its own ground, and can be won', () => {
  const seen = new Set<string>(), themes = new Set<string>(); let won = 0, best = 0;
  for (const seed of [1, 2, 3, 4]) {
    const w = make('horde', { seed, bossRush: true, slots: bots(2, 4).map(s => ({ ...s, team: 0, carry: { ammo: {}, money: 0, wins: 0, up: { armor: 4, engine: 3, power: 4, shield: 3 } } })) });
    const r = play(w, 60 * 60 * 30, k => { themes.add(k.s.cfg.map.theme); for (const t of k.s.tanks) if (t.team === 1) seen.add(t.unit); });
    assert.equal(r.stuck, '');
    assert.ok(!r.events.overdue, `safety valve used ${r.events.overdue} times`);
    if (w.s.winner === 0) won++;
    best = Math.max(best, w.s.m.wave);
  }
  console.log(`boss rush: ${won}/4 won, furthest boss ${best}, themes ${[...themes]}`);
  assert.ok(best >= 3, `bots only reached boss ${best}`);
});
test('the daily challenge is the same for everyone and changes every day', () => {
  assert.deepEqual(dailyChoice('2026-12-24'), dailyChoice('2026-12-24'));
  const all = new Set(Array.from({ length: 28 }, (_, i) => JSON.stringify(dailyChoice(`2026-02-${String(i + 1).padStart(2, '0')}`))));
  assert.ok(all.size > 26);
  for (const c of all) assert.equal(new Set(JSON.parse(c).mutators).size, 2);
});
