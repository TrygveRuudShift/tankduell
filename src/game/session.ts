/**
 * Runs one match from the first round to the result: steps the world, gathers input from this device and from the other
 * one, and moves between rounds.
 *
 * Networking is lockstep with turn ownership. Both devices run the same simulation. Whoever's turn it is plays without
 * any delay and streams commands stamped with their tick, plus how far they have simulated. The other device follows and
 * never runs past that point. Phases nobody controls run freely on both sides.
 */
import { Rng } from '../core/rng.ts';
import { MODE } from '../data/modes.ts';
import { CRITTER } from '../data/critters.ts';
import { WEAPON_LIST, WEAPONS } from '../data/weapons.ts';
import type { MatchMsg, Peer, Tagged } from '../net/peer.ts';
import { newBrain } from '../sim/ai.ts';
import { hasAmmo } from '../sim/arms.ts';
import { missionStars } from '../sim/mission.ts';
import type { Aim } from '../render/guide.ts';
import type { Cmd, Dir, Ev, PlanCmd, SlotConfig, Tank } from '../sim/types.ts';
import { DT, HZ, World } from '../sim/world.ts';
import { Clock } from './clock.ts';
import { makeConfig, rulesFor, type MatchChoice } from './config.ts';
import { buildReport, Tally, type Report } from './report.ts';

/** The part of the renderer a session needs. Tests pass a stub. */
export interface SessionView {
  aims: Map<number, Aim>; guideFor: number; guideSeconds: number; readonly timeScale: number;
  load(w: World, intro?: boolean): void; tick(ev: readonly Ev[]): void; frame(dt: number, k: number): void; emote(slot: number, text: string): void;
}
export interface SessionOpts {
  choice: MatchChoice; local: number[]; host: boolean; peer: Peer | null; view: SessionView; friend: boolean;
  /** Raw simulation events, for sound and the HUD. */
  events?(ev: readonly Ev[], w: World): void;
  /** Something the interface shows has changed. */
  changed?(): void;
  finished?(r: Report): void;
}
export type Stage = 'play' | 'between' | 'over';
/** Critter specials are aimed like weapons but charge up instead of using ammo. */
export const isUlt = (w: string): boolean => w.startsWith('u_');
export const EMOTES = ['Nice shot!', 'Oops!', 'Hurry up!', 'Good luck!', 'Ha ha ha!', 'No way!', 'Sorry!', 'Good game!'];

export class Session {
  o: SessionOpts;
  choice: MatchChoice;
  world!: World;
  clock = new Clock();
  tally = new Tally();
  round = 0;
  wins = [0, 0];
  first = 0;
  stage: Stage = 'play';
  local: Set<number>;
  /** Only honoured when nobody else is waiting for us. */
  paused = false;
  /** Stops our clock, for example while mission dialogue is up. The other device simply waits its turn. */
  hold = false;
  /** Runs the bots' turns quicker. Ignored online. */
  fast = false;
  /** Aim of each local player, kept between turns. */
  aim: Record<number, Aim> = {};
  report: Report | null = null;
  /** Result of the round that just ended, for the card between rounds. */
  last: { winner: number; reason: string } | null = null;
  ready = new Set<number>();
  buys: Record<number, Record<string, number>> = {};
  /** Seconds the other device has kept us waiting. */
  waiting = 0;
  lost = false;
  desyncs = 0;
  answers: Record<number, unknown> = {};
  private queue: Cmd[] = [];
  private out: [number, Cmd][] = [];
  private mine: [number, Cmd][] = [];
  private inbox = new Map<number, Cmd[]>();
  private horizon = 0;
  private sentH = -1; private sentAt = 0; private had = false;
  private later: Tagged[] = [];
  private bars = new Map<string, unknown>();
  private hashes = new Map<number, [number?, number?]>();
  private aimAt = 0; private aimKey = '';
  private doneT = 0;
  private gap = 0; private lastIn = 0;
  private now = 0;
  private driving: Dir = 0;
  /** Since when a relayed shot has been kept waiting. */
  private held = 0;

  constructor(o: SessionOpts) {
    this.o = o; this.choice = o.choice; this.local = new Set(o.local);
  }
  private tx(m: MatchMsg): void { this.o.peer?.send({ ...m, g: this.choice.seed }); }

  get rules() { return rulesFor(this.choice.mode, this.choice.rules); }
  get net(): boolean { return !!this.o.peer; }
  get w(): World { return this.world; }

  // ------------------------------------------------------------ rounds
  start(): this { this.begin(0); return this; }

  /** Coins a player can spend between rounds: what they earned, plus an allowance so nobody shops with empty pockets. */
  purse(i: number): number { const w = this.world.s, p = w.players[i]; return p.money + 200 + (w.winner >= 0 && w.winner !== p.team ? 120 : 0); }
  /** A bot fills its basket with a mix of what it can afford. */
  private botShops(i: number, buy: Record<string, number>, money: number): void {
    const rng = new Rng((this.choice.seed ^ (this.round * 7919 + i * 104729)) >>> 0), stock = WEAPON_LIST.filter(d => d.price > 0 && !d.special && d.aim !== 'self' && d.id !== 'pea');
    for (let n = 0; n < 6; n++) { const can = stock.filter(d => d.price <= money && !buy[d.id]); if (!can.length) return; const d = can[Math.floor(rng.next() * can.length)]; buy[d.id] = 1; money -= d.price; }
  }
  private slots(): SlotConfig[] {
    const w = this.world as World | undefined, rules = this.rules;
    return this.choice.slots.map((c, i) => {
      if (!w || this.round === 0) return { ...c };
      const p = w.s.players[i], shop = rules.weapons === 'shop', buy = this.buys[i] ?? {};
      let money = shop ? this.purse(i) : p.money; const ammo: Record<string, number> = {};
      if (shop) {
        if (c.ai || p.ai) this.botShops(i, buy, money);
        for (const k in p.ammo) if (p.ammo[k] > 0) ammo[k] = p.ammo[k];
        for (const k of Object.keys(buy).sort()) { const d = WEAPONS[k]; for (let n = 0; d && n < buy[k] && money >= d.price; n++) { money -= d.price; ammo[k] = (ammo[k] ?? 0) + (d.pack ?? 1); } }
      }
      return { ...c, carry: { ammo, money: shop ? money : 0, wins: this.wins[c.team] ?? 0, up: c.carry?.up ?? {}, ...(this.choice.mode === 'golf' ? { score: p.score } : {}) } };
    });
  }
  private begin(round: number): void {
    this.round = round;
    this.world = new World(makeConfig(this.choice, round, this.slots(), this.first));
    this.stage = 'play'; this.ready.clear(); this.buys = {}; this.doneT = 0;
    this.resetStream();
    this.o.view.load(this.world);
    this.replay();
    this.o.changed?.();
  }
  /** Messages that arrived before we were ready for them. */
  private replay(): void { const late = this.later; this.later = []; for (const m of late) this.receive(m); }
  private resetStream(): void {
    this.queue = []; this.out = []; this.mine = []; this.inbox.clear(); this.horizon = 0; this.sentH = -1; this.had = false; this.answers = {}; this.hashes.clear(); this.clock.reset(); this.waiting = 0; this.driving = 0;
    this.o.view.aims.clear(); this.o.view.guideFor = -1;
  }

  /** Marks everyone on this device as ready for the next round. */
  next(buy: Record<number, Record<string, number>> = {}): void {
    if (this.stage !== 'between') return;
    const s = [...this.local];
    Object.assign(this.buys, buy);
    for (const k of s) this.ready.add(k);
    this.tx({ k: 'next', r: this.round, s, buy });
    this.maybeNext();
  }
  private maybeNext(): void {
    const need = this.choice.slots.map((c, i) => (c.ai || this.world.s.players[i].ai ? -1 : i)).filter(i => i >= 0);
    if (this.stage === 'between' && need.every(i => this.ready.has(i))) this.begin(this.round + 1); else this.o.changed?.();
  }

  private roundOver(): void {
    const w = this.world, s = w.s, mode = this.choice.mode, rules = this.rules;
    this.tally.round(w);
    let winner = s.winner, more = false;
    this.last = { winner, reason: s.reason };
    if (mode === 'duel' || mode === 'showdown') {
      if (winner >= 0) { this.wins[winner]++; for (const p of s.players) p.wins = this.wins[p.team]; }
      more = Math.max(...this.wins) < rules.rounds && this.round < rules.rounds * 2 + 3;
      if (!more) winner = this.wins[0] === this.wins[1] ? -2 : this.wins[0] > this.wins[1] ? 0 : 1;
      // Whoever lost goes first next time.
      const loser = winner >= 0 || this.last.winner >= 0 ? this.choice.slots.findIndex(c => c.team !== this.last!.winner) : (this.first + 1) % this.choice.slots.length;
      this.first = Math.max(0, loser);
    } else if (mode === 'golf') { more = this.round + 1 < (rules.length || 3); this.first = (this.first + 1) % this.choice.slots.length; }
    if (more) { this.stage = 'between'; this.replay(); if (this.stage === 'between') this.maybeNext(); return; }
    this.stage = 'over';
    this.report = buildReport(w.s.cfg, w, this.tally, { wins: [...this.wins], winner, friend: this.o.friend, stars: mode === 'mission' && s.winner === 0 ? missionStars(w).filter(Boolean).length : 0, round: this.round });
    this.o.finished?.(this.report);
    this.o.changed?.();
  }

  // ------------------------------------------------------------ the clock
  frame(dt: number): void {
    this.now += dt;
    const peerLive = this.o.peer && !this.lost;
    if (this.paused && !peerLive) { this.o.view.frame(0, 1); return; }
    if (this.hold) { this.o.view.frame(dt, 1); return; }
    const w = this.world, c = w.controller(), remote = c >= 0 && !this.local.has(c) && !!this.o.peer;
    let pace = 1;
    if (remote) pace = this.pace(); else if (this.fast && c < 0 && !this.o.peer) pace = 3;
    const n = this.clock.advance(dt, this.o.view.timeScale * pace, pace > 1.5 ? 12 : 6);
    let ran = 0;
    for (let i = 0; i < n; i++) { if (!this.step()) break; ran++; }
    if (n > 0 && ran === 0 && this.blocked()) this.waiting += dt; else if (ran) this.waiting = 0;
    if (this.o.peer) this.flush();
    this.syncAim();
    this.o.view.frame(dt, ran || n === 0 ? this.clock.k : 1);
    if (w.s.phase === 'over' && this.stage === 'play') { this.doneT += dt; if (this.doneT > (w.coop && w.s.winner !== 0 ? 2.2 : 3)) this.roundOver(); }
  }

  /** How fast to follow the other device: enough buffer to stay smooth, and quick past the parts where nothing happens. */
  private pace(): number {
    const t = this.world.s.tick, back = this.horizon - t, want = this.o.peer!.kind === 'relay' ? Math.min(150, 30 + this.gap * HZ) : Math.min(24, 5 + this.gap * HZ * 1.2);
    let idle = back;
    for (const k of this.inbox.keys()) if (k > t) idle = Math.min(idle, k - t);
    if (back > want * 1.3 && idle > 20) return Math.min(8, 1 + (idle - 10) / 12);
    if (back > want * 2 + 30) return 2;
    if (back > want * 1.3) return 1.12;
    return back < want * 0.5 && back > 0 ? 0.92 : 1;
  }

  private blocked(): boolean {
    const w = this.world;
    if (w.s.phase === 'barrier') return true;
    const c = w.controller();
    return !!this.o.peer && c >= 0 && !this.local.has(c) && w.s.tick >= this.horizon;
  }

  private step(): boolean {
    const w = this.world, s = w.s;
    if (s.phase === 'barrier') { if (!this.tryResolve()) return false; this.after(); return true; }
    const c = w.controller();
    let cmds: Cmd[] | undefined;
    if (c >= 0) {
      if (this.local.has(c)) {
        if (this.queue.length) { cmds = this.queue; this.queue = []; if (this.o.peer) for (const k of cmds) { this.out.push([s.tick + 1, k]); this.mine.push([s.tick + 1, k]); } }
      } else if (this.o.peer) {
        if (s.tick >= this.horizon) return false;
        cmds = this.inbox.get(s.tick + 1);
        // Relayed messages come about once a second. Collect more than that before showing a shot, or it would freeze in mid-air.
        if (cmds && this.o.peer.kind === 'relay' && s.phase === 'aim' && this.horizon - s.tick < 75 && cmds.some(k => k.c === 'fire' || k.c === 'ult')) { this.held ||= this.now; if (this.now - this.held < 4) return false; }
        this.held = 0;
        if (cmds) this.inbox.delete(s.tick + 1);
      }
    } else if (this.queue.length) this.queue = [];
    w.step(cmds);
    this.after();
    return true;
  }
  private after(): void {
    const w = this.world, ev = w.events;
    w.events = [];
    for (const e of ev) { this.tally.event(e, w); this.own(e); }
    this.o.view.tick(ev);
    if (ev.length) this.o.events?.(ev, w);
  }
  private own(e: Ev): void {
    const w = this.world;
    if (e.e === 'turn') {
      this.mine = []; this.driving = 0;
      if (this.o.peer) this.check(0, e.n, w.hash());
      const t = w.tank(e.id);
      if (t && t.slot >= 0 && this.local.has(t.slot)) this.prime(t);
      this.o.changed?.();
    }
    if (e.e === 'barrier') {
      this.answers = {};
      for (const slot of w.s.barrier?.need ?? []) { const k = `${this.round}:${w.s.tick}:${slot}`; if (this.bars.has(k)) { this.answers[slot] = this.bars.get(k); this.bars.delete(k); } }
      if (w.s.barrier?.kind === 'plan') for (const t of w.s.tanks) if (w.s.actors.includes(t.id) && this.local.has(t.slot)) this.prime(t);
      this.o.changed?.();
    }
    if (e.e === 'over' || e.e === 'draw' || e.e === 'pick' || e.e === 'promote' || e.e === 'drafted') this.o.changed?.();
  }

  // ------------------------------------------------------------ barriers
  private tryResolve(): boolean {
    const w = this.world, b = w.s.barrier;
    if (!b || !b.need.every(s => s in this.answers || w.s.players[s].ai)) return false;
    const a = { ...this.answers } as Record<number, unknown>;
    for (const s of b.need) if (!(s in a)) a[s] = b.kind === 'perk' ? (b.data as Record<number, string[]>)[s][0] : undefined;
    this.answers = {};
    w.resolve(a);
    this.o.changed?.();
    return true;
  }
  /** Is this player still expected to answer? */
  waitsFor(slot: number): boolean { const b = this.world.s.barrier; return !!b && b.need.includes(slot) && !(slot in this.answers); }
  answer(slot: number, v: unknown): void {
    if (!this.waitsFor(slot)) return;
    this.answers[slot] = v;
    this.tx({ k: 'bar', r: this.round, n: this.world.s.tick, s: slot, v });
    this.o.changed?.();
  }

  // ------------------------------------------------------------ input from this device
  /** The local player who may act right now, or -1. */
  get turnSlot(): number { const c = this.world.controller(); return c >= 0 && this.local.has(c) && !this.paused ? c : -1; }
  /** The local player choosing a secret plan right now, or -1. */
  get planSlot(): number { const b = this.world.s.barrier; if (b?.kind !== 'plan') return -1; for (const s of b.need) if (this.local.has(s) && !(s in this.answers)) return s; return -1; }
  get actor(): Tank | undefined {
    const w = this.world, p = this.planSlot;
    if (p >= 0) return w.s.tanks.find(t => t.slot === p && !t.dead);
    return this.turnSlot >= 0 ? w.active() : undefined;
  }
  send(c: Cmd): void { if (this.turnSlot >= 0) this.queue.push(c); }

  private prime(t: Tank): void {
    const w = this.world, p = w.s.players[t.slot], old = this.aim[t.slot];
    let weapon = old?.w ?? p.sel;
    if (isUlt(weapon) || !hasAmmo(w, t, weapon)) weapon = hasAmmo(w, t, p.sel) ? p.sel : Object.keys(p.ammo).find(k => p.ammo[k] !== 0) ?? 'pea';
    let foe: Tank | null = null, d = 1e9;
    for (const q of w.s.tanks) if (!q.dead && q.team !== t.team) { const r = Math.abs(q.x - t.x); if (r < d) { d = r; foe = q; } }
    this.aim[t.slot] = { id: t.id, w: weapon, a: t.aim, p: old?.p ?? 60, x: foe?.x ?? t.x + t.face * 40, y: foe?.y ?? t.y };
  }
  get cur(): Aim | null { const t = this.actor; return t ? this.aim[t.slot] ?? null : null; }

  select(weapon: string): boolean {
    const t = this.actor, a = this.cur;
    if (!t || !a) return false;
    if (isUlt(weapon) ? !this.ultReady(t.slot) || CRITTER[this.world.s.players[t.slot].critter].ult !== weapon : !hasAmmo(this.world, t, weapon)) return false;
    a.w = weapon;
    this.world.s.players[t.slot].ai || this.o.changed?.();
    return true;
  }
  ultReady(slot: number): boolean { return this.world.s.players[slot].ult >= 100 && this.world.s.phase === 'aim'; }

  fire(): boolean {
    const w = this.world, t = this.actor, a = this.cur;
    if (!t || !a || w.s.phase !== 'aim' || this.turnSlot < 0) return false;
    if (this.queue.some(c => c.c === 'fire' || c.c === 'ult')) return false;
    const q = { a: Math.round(a.a * 100) / 100, p: Math.round(a.p * 100) / 100, x: Math.round(a.x * 100) / 100, y: Math.round(a.y * 100) / 100 };
    if (this.driving) this.drive(0);
    if (isUlt(a.w)) this.queue.push({ c: 'ult', ...q }); else this.queue.push({ c: 'fire', w: a.w, ...q });
    return true;
  }
  drive(d: Dir): void { if (d === this.driving) return; if (this.turnSlot < 0) { this.driving = 0; return; } this.driving = d; this.queue.push({ c: 'mv', d }); }
  jump(d: Dir = 0): void { this.send({ c: 'jump', d }); }
  thrust(on: boolean): void { this.send({ c: 'thr', on: on ? 1 : 0 }); }
  /** Ends the turn without firing. */
  pass(): void { this.send({ c: 'skip' }); }
  trigger(): void { if (this.world.canTrigger()) this.send({ c: 'act' }); }
  plan(slot: number, mv: number, jump: number): void { const a = this.aim[slot]; if (a) this.answer(slot, { mv, jump, w: a.w, a: a.a, p: a.p, x: a.x, y: a.y } satisfies PlanCmd); }

  /** Shows our aim to the view, and to the other device. */
  private syncAim(): void {
    const v = this.o.view, t = this.actor, a = this.cur, w = this.world;
    const live = !!t && !!a && (w.s.phase === 'aim' || this.planSlot >= 0);
    v.guideFor = live ? t!.id : this.partner();
    if (live) {
      a!.id = t!.id;
      v.aims.set(t!.id, a!);
      v.guideSeconds = this.rules.preview * w.s.players[t!.slot].mods.preview;
      if (this.o.peer && this.planSlot < 0) {
        const key = `${a!.w}|${a!.a.toFixed(1)}|${a!.p.toFixed(0)}|${a!.x.toFixed(0)}|${a!.y.toFixed(0)}`, every = this.o.peer.kind === 'relay' ? 2.5 : 0.09;
        if (key !== this.aimKey && this.now - this.aimAt > every) { this.aimKey = key; this.aimAt = this.now; this.tx({ k: 'aim', r: this.round, id: t!.id, w: a!.w, a: +a!.a.toFixed(1), p: +a!.p.toFixed(1), x: +a!.x.toFixed(1), y: +a!.y.toFixed(1) }); }
      }
    }
  }
  /** In co-op you can see where your partner is aiming. */
  private partner(): number { const w = this.world, t = w.active(); if (!w.coop || !t || t.slot < 0 || w.s.phase !== 'aim' || !this.o.view.aims.has(t.id) || w.s.players[t.slot].ai) return -1; this.o.view.guideSeconds = this.rules.preview; return t.id; }

  emote(slot: number, i: number): void { this.o.view.emote(slot, EMOTES[i] ?? '...'); this.tx({ k: 'emote', s: slot, i }); }

  // ------------------------------------------------------------ network
  private flush(): void {
    const w = this.world, c = w.controller(), ours = c >= 0 && this.local.has(c), t = w.s.tick, relay = this.o.peer!.kind === 'relay';
    // One last message when control ends, so the other side can run past this point.
    if (!ours) { if (this.had) { this.had = false; this.push(t); } return; }
    this.had = true;
    const age = this.now - this.sentAt, hot = this.out.some(o => o[1].c === 'fire' || o[1].c === 'ult' || o[1].c === 'skip');
    if (hot || (this.out.length ? age > (relay ? 0.7 : 0.05) : age > (relay ? (w.s.phase === 'act' ? 0.9 : 3.5) : w.s.phase === 'act' ? 0.1 : 0.25))) this.push(t);
  }
  private push(h: number): void {
    if (h === this.sentH && !this.out.length) return;
    this.tx({ k: 's', r: this.round, h, ...(this.out.length ? { c: this.out } : {}) });
    this.out = []; this.sentH = h; this.sentAt = this.now;
  }

  receive(m: Tagged): void {
    const w = this.world as World | undefined;
    if (m.k !== 'snap' && m.g !== undefined && m.g !== this.choice.seed) return;
    if ('r' in m && m.k !== 'snap' && (!w || m.r > this.round || (m.r === this.round && m.k === 'next' && this.stage === 'play'))) { this.later.push(m); if (this.later.length > 4000) this.later.shift(); return; }
    if (!w) return;
    switch (m.k) {
      case 's': {
        if (m.r !== this.round) return;
        const g = this.now - this.lastIn; this.lastIn = this.now;
        if (g < 6) this.gap = Math.max(g, this.gap * 0.94);
        for (const [t, c] of m.c ?? []) { if (t <= w.s.tick) continue; const l = this.inbox.get(t); if (l) l.push(c); else this.inbox.set(t, [c]); }
        this.horizon = Math.max(this.horizon, m.h);
        break;
      }
      case 'aim': if (m.r === this.round) { this.o.view.aims.set(m.id, { id: m.id, w: m.w, a: m.a, p: m.p, x: m.x, y: m.y }); } break;
      case 'bar': {
        if (m.r !== this.round) return;
        if (w.s.phase === 'barrier' && w.s.tick === m.n) { if (w.s.barrier?.need.includes(m.s)) this.answers[m.s] = m.v; this.o.changed?.(); }
        else if (m.n > w.s.tick || w.s.phase !== 'barrier') this.bars.set(`${m.r}:${m.n}:${m.s}`, m.v);
        break;
      }
      case 'hash': if (m.r === this.round) this.check(1, m.n, m.h); break;
      case 'need': this.sendSnap(); break;
      case 'snap': this.adopt(m); break;
      case 'emote': this.o.view.emote(m.s, EMOTES[m.i] ?? '...'); break;
      case 'next': if (m.r === this.round && this.stage === 'between') { for (const s of m.s) if (!this.local.has(s)) { this.ready.add(s); this.buys[s] = m.buy?.[s] ?? {}; } this.maybeNext(); } break;
    }
  }

  /** Compares notes at the start of every turn. If we disagree, the guest takes the host's version. */
  private check(side: 0 | 1, turn: number, h: number): void {
    const p = this.hashes.get(turn) ?? [];
    p[side] = h; this.hashes.set(turn, p);
    if (side === 0) this.tx({ k: 'hash', r: this.round, n: turn, h });
    if (p[0] === undefined || p[1] === undefined) return;
    this.hashes.delete(turn);
    if (p[0] === p[1]) return;
    this.desyncs++;
    if (!this.o.host) this.tx({ k: 'need' });
  }
  sendSnap(): void { this.tx({ k: 'snap', choice: this.choice, r: this.round, wins: this.wins, first: this.first, snap: this.world.snapshot() }); }

  /** Replaces our world with the other side's, then replays whatever we did after that point. */
  adopt(m: Extract<MatchMsg, { k: 'snap' }>): void {
    const mine = m.r === this.round ? this.mine : [], at = this.world?.s.tick ?? 0, sameRound = m.r === this.round;
    this.choice = m.choice; this.round = m.r; this.wins = m.wins; this.first = m.first;
    const w = this.world = World.restore(m.snap), keep = this.inbox, hz = this.horizon, aims = this.aim;
    this.stage = 'play'; this.doneT = 0;
    this.resetStream();
    this.aim = aims; this.horizon = sameRound ? Math.max(hz, w.s.tick) : w.s.tick;
    if (sameRound) for (const [t, c] of keep) if (t > w.s.tick) this.inbox.set(t, c);
    if (w.s.barrier) this.answers = {};
    const c = w.controller();
    if (sameRound && c >= 0 && this.local.has(c)) {
      const by = new Map<number, Cmd[]>();
      for (const [t, k] of mine) if (t > w.s.tick) by.set(t, [...(by.get(t) ?? []), k]);
      while (w.s.tick < at && w.controller() === c) w.step(by.get(w.s.tick + 1));
      w.events = []; this.mine = mine;
    }
    this.o.view.load(w, false);
    const t = this.actor; if (t && !this.aim[t.slot]) this.prime(t);
    this.o.changed?.();
  }

  // ------------------------------------------------------------ connection trouble
  drop(): void { this.lost = true; this.o.changed?.(); }
  /** The other device is back. `blank` means it has lost the match, for example after a page reload. */
  back(blank = false): void {
    this.lost = false;
    for (const [i, p] of this.world.s.players.entries()) if (this.covered.has(i)) { p.ai = 0; const t = this.world.s.tanks.find(k => k.slot === i && this.world.s.actors.includes(k.id)); if (t) t.brain = null; }
    this.covered.clear();
    if (this.o.host || blank) this.sendSnap();
    this.o.changed?.();
  }
  /** Slots a bot is minding until their owner returns. */
  covered = new Set<number>();
  /** Lets a bot play for everyone who is not on this device. */
  cover(level = 2): void {
    const w = this.world;
    w.s.players.forEach((p, i) => {
      if (p.ai || this.local.has(i)) return;
      p.ai = level; this.covered.add(i);
      for (const t of w.s.tanks) if (t.slot === i && w.s.actors.includes(t.id)) t.brain = newBrain();
    });
    this.maybeNext();
  }
  /** Ends a match on this device right away. Never used online. */
  concede(winner: number, reason: string): void { const w = this.world; if (w.s.phase === 'over') return; w.finish(winner, reason); this.after(); this.o.changed?.(); }
  get modeName(): string { return MODE[this.choice.mode].name; }
  get secondsLeft(): number { const t = this.world.s.timer; return t < 0 ? -1 : Math.ceil(t * DT); }
}
