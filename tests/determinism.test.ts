import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Cmd } from '../src/sim/types.ts';
import { World } from '../src/sim/world.ts';
import { answer, bots, make } from './helpers.ts';

test('the simulation never touches platform maths, clocks or Math.random', () => {
  const dir = new URL('../src/sim/', import.meta.url);
  const bad = /Math\.(sin|cos|tan|atan2?|asin|acos|pow|exp|log\w*|hypot|cbrt|random|sinh|cosh|tanh)\b|\bDate\b|performance\.|\*\*/;
  for (const f of readdirSync(dir)) {
    readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '').replace(/^\s*\/?\*.*$/, '');
      assert.ok(!bad.test(code), `${f}:${i + 1} uses something that differs between browsers: ${line.trim()}`);
    });
  }
});

/** A scripted pair of humans. */
function script(tick: number): Cmd[] {
  if (tick % 97 === 0) return [{ c: 'mv', d: tick % 2 ? 1 : -1 }];
  if (tick % 97 === 40) return [{ c: 'mv', d: 0 }, { c: 'jump', d: 1 }];
  if (tick % 211 === 0) return [{ c: 'fire', w: 'pea', a: 35 + (tick % 110), p: 45 + (tick % 50), x: 80, y: 50 }];
  return [];
}

test('two clients fed the same commands stay identical', () => {
  for (const seed of [3, 77, 4096]) {
    const slots = bots(2, 0);
    const a = make('duel', { seed, slots }), b = make('duel', { seed, slots });
    for (let i = 1; i < 60 * 70; i++) {
      const c = script(i);
      a.step(c); b.step(JSON.parse(JSON.stringify(c)));
      if (i % 600 === 0) assert.equal(a.hash(), b.hash(), `seed ${seed} diverged by tick ${i}`);
    }
  }
});

test('a snapshot taken mid-match continues exactly like the original', () => {
  for (const mode of ['duel', 'horde', 'boomball', 'showdown'] as const) {
    const a = make(mode, { seed: 5150 });
    let b: World | null = null;
    for (let i = 1; i < 60 * 80 && a.s.phase !== 'over'; i++) {
      if (a.s.phase === 'barrier') { answer(a); if (b) answer(b); continue; }
      if (i % 1111 === 0) { if (b) assert.equal(a.hash(), b.hash(), `${mode} diverged by tick ${i}`); b = World.restore(a.snapshot()); assert.equal(a.hash(), b.hash()); }
      a.step(); b?.step();
    }
    assert.ok(b);
    assert.equal(a.hash(), b!.hash(), mode);
  }
});
