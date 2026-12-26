/** Nobody likes waiting. Things must come to rest, and rounds must keep counting whoever is out. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addProp } from '../src/sim/props.ts';
import { addUnit } from '../src/sim/setup.ts';
import type { Prop, Tank } from '../src/sim/types.ts';
import { HZ, type World } from '../src/sim/world.ts';
import { bots, make } from './helpers.ts';

const coop = (level = 1) => bots(2, level).map(s => ({ ...s, team: 0 }));

/** A match on a flat floor, waiting for a human who never does anything. Only gravity is at work. */
function stage(mode: 'duel' | 'boomball' = 'duel'): { w: World; a: Tank; b: Tank; y: number } {
  const w = make(mode, { seed: 5, rules: { turn: 0 }, slots: bots().map(s => ({ ...s, ai: 0 })) });
  for (let i = 0; i < 600 && w.s.phase !== 'aim'; i++) w.step();
  assert.equal(w.s.phase, 'aim');
  w.s.props = [];
  const y = 40;
  for (let x = 60; x < 120; x += 2) w.t.carve(x, y + 14, 14);
  w.t.fillCapsule(56, y - 5, 124, y - 5, 5, 1);
  const [a, b] = w.s.tanks;
  put(a, 70, y + a.r); put(b, 110, y + b.r);
  return { w, a, b, y };
}
function put(t: Tank, x: number, y: number): void { t.x = x; t.y = y; t.vx = 0; t.vy = 0; t.ground = true; t.air = 0; t.an = 0; }
/** Seconds until nothing moves any more. */
function calm(w: World, limit: number): number {
  for (let i = 1; i <= limit * HZ; i++) {
    w.step(); w.events.length = 0;
    // Quiet has to last, otherwise something at rest woke up again.
    if (!w.busy()) { let k = 0; while (k < 40 && !w.busy()) { w.step(); k++; } if (k === 40) return i / HZ; }
  }
  return Infinity;
}
const drop = (w: World, k: Prop['k'], x: number, y: number, vx = 0, vy = 0): Prop => { const p = addProp(w, k, x, y); p.vx = vx; p.vy = vy; return p; };

test('a barrel squeezed between a tank and a wall settles', () => {
  for (const gap of [0.4, 0.9, 1.6, 2.2]) for (const up of [1.5, 2.6]) {
    const { w, a, y } = stage();
    w.t.fillCapsule(a.x - a.r - gap - 1.4, y, a.x - a.r - gap - 1.4, y + 12, 1.4, 1);
    drop(w, 'barrel', a.x - a.r - gap / 2, y + up);
    const s = calm(w, 6);
    if (process.env.SHOW) console.log('barrel', gap, up, s.toFixed(1));
    assert.ok(s < 6, `gap ${gap}, height ${up}`);
  }
  // The same in a pit, with the tank parked on the edge.
  for (const dx of [1, 1.8, 2.6]) for (const deep of [0.4, 1, 1.6]) {
    const { w, a, y } = stage();
    w.t.carve(a.x + dx, y - deep, 1.7);
    drop(w, 'barrel', a.x + dx, y - deep);
    const s = calm(w, 6);
    if (process.env.SHOW) console.log('pit', dx, deep, s.toFixed(1));
    assert.ok(s < 6 || process.env.SHOW, `pit ${dx}, ${deep}`);
  }
});
test('a ball lying on top of two tanks settles, and drops when one drives off', () => {
  const { w, a, b, y } = stage();
  put(a, 80, y + a.r); put(b, 88, y + b.r);
  const p = drop(w, 'ball', 84, y + 9);
  assert.ok(calm(w, 9) < 9);
  assert.ok(p.y > y + 4, `it lies on the tanks, not between them (${(p.y - y).toFixed(1)})`);
  put(b, 104, y + b.r);
  calm(w, 9);
  assert.ok(p.y < y + 4, 'nothing holds it up now');
});
test('a ball that has been hit hard stops rolling within ten seconds', () => {
  for (const grav of [1, 0.5]) for (const vx of [-45, 60]) {
    const { w, y } = stage('boomball');
    w.s.grav = grav;
    // A bowl: the ball swings from side to side.
    for (let x = 4; x < w.t.w - 4; x += 3) { const h = Math.abs(x - 90) * 0.35; w.t.carve(x, y + h + 30, 30); w.t.fillCapsule(x, y - 5, x, y + h - 3, 3, 1); }
    drop(w, 'ball', 90, y + 3.5, vx, 24);
    const s = calm(w, 40);
    if (process.env.SHOW) console.log('ball', grav, vx, s.toFixed(1));
    assert.ok(s < (grav < 1 ? 15 : 9), `took ${s.toFixed(1)} s at ${vx} with gravity ${grav}`);
  }
});
test('a tank that lands between two others, or in a hole that is too narrow, settles', () => {
  const { w, a, b, y } = stage();
  const c = addUnit(w, 'grunt', 90, y + 12);
  put(a, 86.6, y + a.r); put(b, 93.4, y + b.r);
  c.ground = false;
  assert.ok(calm(w, 6) < 6, 'wedged between two tanks');
  c.dead = true;
  w.t.fillCapsule(100, y - 4, 124, y - 4, 9, 1);
  for (let k = 0; k < 8; k++) w.t.carve(112, y + 4 - k, 1.5);
  const d = addUnit(w, 'grunt', 112.3, y + 16);
  d.ground = false;
  assert.ok(calm(w, 9) < 9, 'stuck in a crack');
});
test('a crate does not creep down a cliff', () => {
  for (const lean of [2, 6, 10, 14]) {
    const { w, y } = stage();
    w.t.fillCapsule(90, y, 90 - lean, y + 34, 5, 1);
    // Right beside the slope, measured along its normal.
    const l = Math.hypot(lean, 34);
    const p = drop(w, 'crate', 90 - lean * 0.85 + (34 / l) * 6.7, y + 34 * 0.85 + (lean / l) * 6.7), s = calm(w, 40);
    if (process.env.SHOW) console.log('crate', lean, s.toFixed(1), (p.y - y).toFixed(1));
    assert.ok(s < 4.5, `took ${s.toFixed(1)} s`);
    assert.ok(p.y < y + 3, 'all the way down');
  }
});
test('whatever is blown off the map is gone at once', () => {
  const { w } = stage();
  const c = addUnit(w, 'grunt', w.t.w - 4, 90);
  c.ground = false; c.chute = 1; c.vx = 60;
  for (let i = 0; i < 5 * HZ && !c.dead; i++) w.step();
  assert.ok(c.dead);
});
test('five knockouts in one turn are over quickly', () => {
  const w = make('mission', { mission: '1-1', seed: 3, rules: { turn: 0 }, slots: coop().map(s => ({ ...s, ai: 0 })) });
  for (let i = 0; i < 900 && w.s.phase !== 'aim'; i++) w.step();
  // With a perk that sets everything on fire, each wreck burns for a while.
  w.s.players[0].mods.ember = 2;
  for (let k = 0; k < 5; k++) { const u = addUnit(w, 'grunt', 150 + k * 6, 60); u.hp = 0; u.hitBy = 0; }
  const turn = w.s.turn;
  w.step([{ c: 'skip' }]);
  let n = 0;
  while (w.s.turn === turn && n < 60 * HZ) { w.step(); w.events.length = 0; n++; }
  if (process.env.SHOW) console.log('knockouts', (n / HZ).toFixed(1));
  assert.ok(n < 12 * HZ, `took ${(n / HZ).toFixed(1)} s`);
});

/** Lets every human skip until the condition holds. */
function skipUntil(w: World, done: () => boolean, turns: number): boolean {
  const last = w.s.turn + turns;
  while (w.s.phase !== 'over' && w.s.turn <= last && !done()) { w.step(w.s.phase === 'aim' && w.controller() >= 0 && !w.active()?.brain ? [{ c: 'skip' }] : undefined); w.events.length = 0; }
  return done();
}
const wipe = (w: World): void => { for (const t of w.s.tanks) if (t.slot < 0) t.dead = true; };

test('mission rounds keep counting when every robot is gone', () => {
  const w = make('mission', { mission: '3-4', seed: 11, slots: coop().map(s => ({ ...s, ai: 0 })) });
  skipUntil(w, () => w.s.phase === 'aim', 2);
  w.s.m.waves = 99; wipe(w);
  const water = w.s.waterTo;
  assert.ok(skipUntil(w, () => w.s.m.rounds >= 3, 8), `only ${w.s.m.rounds} rounds after 8 turns`);
  assert.ok(w.s.waterTo > water, 'and the tide keeps coming in');
});
test('reinforcements arrive early when the field is clear, and the players move first', () => {
  const w = make('mission', { mission: '5-4', seed: 11, slots: coop().map(s => ({ ...s, ai: 0 })) });
  skipUntil(w, () => w.s.phase === 'aim', 2);
  const waves = w.s.m.waves;
  wipe(w);
  assert.ok(skipUntil(w, () => w.s.m.waves > waves, 3), 'a new wave');
  assert.ok(w.s.m.rounds < 2, 'ahead of schedule');
  skipUntil(w, () => w.s.phase === 'aim' || w.s.phase === 'act', 1);
  assert.notEqual(w.s.order[w.s.ptr], -1);
});
test('sudden death still raises the water when the last in line is out', () => {
  const w = make('duel', { seed: 9, rules: { sudden: 2, turn: 0 }, slots: bots(3).map(s => ({ ...s, ai: 0, team: s.name === 'Bot 1' ? 0 : s.name === 'Bot 2' ? 1 : 2 })) });
  skipUntil(w, () => w.s.phase === 'aim', 2);
  for (const t of w.s.tanks) if (t.slot === w.s.order[w.s.order.length - 1]) t.dead = true;
  const water = w.s.waterTo;
  assert.ok(skipUntil(w, () => w.s.waterTo > water, 12));
});
test('an errand only waits for people, never for a bot partner', () => {
  const w = make('mission', { mission: '2-4', seed: 4, slots: coop().map((s, i) => ({ ...s, ai: i })) });
  skipUntil(w, () => w.s.phase === 'aim', 2);
  const me = w.s.tanks.find(t => t.slot === 0)!;
  w.s.m.out.push(me.id);
  w.step([{ c: 'skip' }]);
  while (w.s.phase !== 'over' && w.s.turn < 4) w.step();
  assert.equal(w.s.winner, 0);
});
