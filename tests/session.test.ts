/** Two devices playing whole matches against each other over a slow, uneven network. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rng } from '../src/core/rng.ts';
import { slot, type MatchChoice } from '../src/game/config.ts';
import { Session, type SessionView } from '../src/game/session.ts';
import type { LinkKind, Msg, Peer } from '../src/net/peer.ts';
import type { ModeId } from '../src/sim/types.ts';

const view = (): SessionView => ({ aims: new Map(), guideFor: -1, guideSeconds: 1, timeScale: 1, load() {}, tick() {}, frame() {}, emote() {} });

/** A pair of peers on a pretend clock, in milliseconds. */
class Net {
  now = 0; q: { at: number; to: number; s: string }[] = []; last = [0, 0]; peers: Peer[]; cut = false; bytes = 0; count = 0;
  rng: Rng; lag: number; jitter: number;
  constructor(seed: number, lag: number, jitter: number, kind: LinkKind = 'lan') {
    this.rng = new Rng(seed); this.lag = lag; this.jitter = jitter;
    this.peers = [0, 1].map(i => ({ kind, rtt: lag * 2, state: 'open' as const, onmsg: null, onstate: null, close() {}, send: (m: Msg) => { if (this.cut) return; const s = JSON.stringify(m), at = Math.max(this.last[1 - i], this.now + this.lag + this.rng.next() * this.jitter); this.last[1 - i] = at; this.bytes += s.length; this.count++; this.q.push({ at, to: 1 - i, s }); } }));
  }
  run(ms: number): void { this.now += ms; while (this.q.length && this.q[0].at <= this.now) { const m = this.q.shift()!; this.peers[m.to].onmsg?.(JSON.parse(m.s)); } this.q.sort((a, b) => a.at - b.at); }
}

/** Plays like an impatient human: a bit of driving, a random weapon, a random shot. */
class Hand {
  t = 0; plan = 0; s: Session; rng: Rng;
  constructor(s: Session, seed: number) { this.s = s; this.rng = new Rng(seed); }
  frame(): void {
    const s = this.s, r = this.rng, w = s.world, b = w.s.barrier;
    if (s.stage === 'between') { if (!s.ready.has([...s.local][0]) && r.chance(0.05)) s.next(w.s.cfg.rules.weapons === 'shop' ? { [[...s.local][0]]: { big: 1, tri: 1 } } : {}); return; }
    if (b) for (const k of s.local) if (s.waitsFor(k) && r.chance(0.04)) { if (b.kind === 'plan') { const a = s.aim[k]; if (a) { a.a = r.range(20, 160); a.p = r.range(30, 95); } s.plan(k, r.range(-1, 1), r.chance(0.3) ? 1 : 0); } else s.answer(k, b.kind === 'perk' ? (b.data as Record<number, string[]>)[k][r.int(0, 2)] : w.s.m.draft.taken.indexOf(-1)); }
    if (s.turnSlot < 0) { this.t = 0; return; }
    this.t++;
    const t = s.actor!, a = s.cur!;
    if (w.s.phase === 'aim') {
      if (this.t === 1) this.plan = r.int(20, 160);
      if (r.chance(0.04)) s.drive(r.pick([-1, 0, 1] as const));
      if (r.chance(0.01)) s.jump(r.pick([-1, 1] as const));
      if (this.t % 9 === 0) { a.a += r.range(-12, 12); a.p = Math.max(20, Math.min(100, a.p + r.range(-9, 9))); a.x = t.x + r.range(-60, 60); a.y = t.y + r.range(0, 20); }
      if (this.t >= this.plan) { const have = Object.keys(w.s.players[t.slot].ammo).filter(k => w.s.players[t.slot].ammo[k] !== 0); s.select(r.pick(have)); if (s.ultReady(t.slot)) s.select(w.s.players[t.slot].critter === 'fox' ? 'u_fox' : 'u_penguin'); s.fire(); this.plan = this.t + 90; }
    } else if (w.canTrigger() && r.chance(0.03)) s.trigger();
    else if (r.chance(0.05)) s.drive(r.pick([-1, 0, 1] as const));
  }
}

interface Rig { a: Session; b: Session; net: Net; frame(): void; frames: number }
function pair(mode: ModeId, over: Partial<MatchChoice>, lag: number, jitter: number, kind?: LinkKind): Rig {
  const choice: MatchChoice = { mode, map: 'random', rules: {}, mutators: [], seed: 4242, slots: [slot('Ada', 0, 'fox'), slot('Bo', 1, 'penguin')], ...over };
  const net = new Net(choice.seed, lag, jitter, kind), mk = (i: number): Session => new Session({ choice: JSON.parse(JSON.stringify(choice)), local: [i], host: i === 0, peer: net.peers[i], view: view(), friend: true });
  const a = mk(0), b = mk(1), ha = new Hand(a, 1), hb = new Hand(b, 2), r = new Rng(99);
  net.peers[0].onmsg = m => a.receive(m as never); net.peers[1].onmsg = m => b.receive(m as never);
  a.start(); b.start();
  const rig: Rig = { a, b, net, frames: 0, frame() { rig.frames++; net.run(1000 / 60); ha.frame(); a.frame(1 / 60); if (!r.chance(0.03)) { hb.frame(); b.frame(1 / 60); } } };
  return rig;
}
function finish(g: Rig, max: number, what: string): void {
  while ((g.a.stage !== 'over' || g.b.stage !== 'over') && g.frames < max) g.frame();
  assert.equal(g.a.stage, 'over', `${what}: host never finished (${g.a.world.s.phase}, turn ${g.a.world.s.turn}, ${g.a.stage})`);
  assert.equal(g.b.stage, 'over', `${what}: guest never finished (${g.b.world.s.phase}, turn ${g.b.world.s.turn}, ${g.b.stage})`);
  // The clock keeps running behind the results screen, so bring both to the same moment first.
  const [x, y] = [g.a.world, g.b.world];
  while (x.s.tick < y.s.tick) x.step(); while (y.s.tick < x.s.tick) y.step();
  assert.equal(x.hash(), y.hash(), `${what}: final worlds differ`);
  assert.deepEqual(g.a.report!.players.map(p => p.stats), g.b.report!.players.map(p => p.stats), `${what}: stats differ`);
  assert.equal(g.a.report!.winner, g.b.report!.winner);
}

const cases: [string, ModeId, Partial<MatchChoice>, number, number][] = [
  ['duel over Wi-Fi', 'duel', { rules: { rounds: 1 } }, 4, 6],
  ['best of three with a shop, bad mobile network', 'duel', { rules: { rounds: 2, weapons: 'shop', hp: 60 }, seed: 7 }, 160, 220],
  ['duel with a draft', 'duel', { rules: { rounds: 1, weapons: 'draft' }, seed: 31 }, 40, 30],
  ['showdown', 'showdown', { rules: { rounds: 1, hp: 60 }, seed: 8 }, 60, 90],
  ['boom ball', 'boomball', { rules: { length: 1 }, seed: 5 }, 30, 60],
  ['golf', 'golf', { rules: { length: 2 }, seed: 6 }, 90, 60],
  ['brawl', 'brawl', { rules: { length: 5 }, seed: 12 }, 25, 25],
];
for (const [name, mode, over, lag, jitter] of cases) test(`${name}: both devices agree all the way`, () => {
  const g = pair(mode, over, lag, jitter);
  finish(g, 60 * 60 * 25, name);
  assert.ok(g.a.tally.ticks > 1500, `${name}: only ${g.a.tally.ticks} ticks were played`);
  assert.equal(g.a.desyncs + g.b.desyncs, 0, 'no resync should be needed');
});

test('co-op campaign and Last Stand stay in step, bots included', () => {
  const m = pair('mission', { mission: '1-1', map: '', slots: [slot('Ada', 0, 'fox'), slot('Bo', 0, 'penguin')] }, 50, 50);
  finish(m, 60 * 60 * 25, 'mission');
  assert.equal(m.a.desyncs + m.b.desyncs, 0);
  const h = pair('horde', { slots: [slot('Ada', 0, 'fox'), slot('Bo', 0, 'penguin')], seed: 77 }, 50, 50);
  finish(h, 60 * 60 * 40, 'horde');
  assert.equal(h.a.desyncs + h.b.desyncs, 0);
});

test('the slow Firestore relay uses few messages', () => {
  const g = pair('duel', { rules: { rounds: 1 }, seed: 21 }, 350, 250, 'relay');
  finish(g, 60 * 60 * 25, 'relay');
  assert.equal(g.a.desyncs + g.b.desyncs, 0);
  const perMin = g.net.count / (g.frames / 3600);
  assert.ok(perMin < 75, `${perMin.toFixed(0)} messages a minute`);
});

test('a device that drifted apart takes over the host version and carries on', () => {
  const g = pair('duel', { rules: { rounds: 1 }, seed: 15 }, 40, 30);
  while (g.a.world.s.turn < 3) g.frame();
  g.b.world.s.tanks[0].hp -= 7; g.b.world.s.wind += 1.5;
  finish(g, 60 * 60 * 25, 'desync');
  assert.ok(g.b.desyncs > 0, 'the difference was noticed');
});

test('losing the connection: a bot covers, then the player comes back', () => {
  const g = pair('duel', { rules: { rounds: 1, hp: 150 }, seed: 19 }, 30, 20);
  while (g.a.world.s.turn < 3) g.frame();
  g.net.cut = true; g.net.q = [];
  g.a.drop(); g.b.drop();
  const turn = g.a.world.s.turn;
  for (let i = 0; i < 120; i++) g.frame();
  g.a.cover(2);
  for (let i = 0; i < 60 * 60 * 3 && g.a.world.s.turn < turn + 2 && g.a.stage === 'play'; i++) g.frame();
  assert.ok(g.a.world.s.turn >= turn + 2 || g.a.stage !== 'play', 'the host could keep playing');
  g.net.cut = false; g.net.q = [];
  g.a.back(); g.b.back();
  finish(g, 60 * 60 * 40, 'reconnect');
});

test('messages from an earlier match are ignored', () => {
  const g = pair('duel', { rules: { rounds: 1 } }, 5, 5), h = g.a.world.hash();
  g.a.receive({ k: 's', r: 0, h: 99999, c: [[5, { c: 'fire', w: 'pea', a: 45, p: 50, x: 0, y: 0 }]], g: 1 });
  for (let i = 0; i < 60; i++) g.a.frame(1 / 60);
  assert.notEqual(g.a.world.hash(), h);
  finish(g, 60 * 60 * 25, 'stragglers');
});
