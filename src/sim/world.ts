/**
 * The match simulation. Fixed 60 Hz steps, plain JSON state plus one Terrain, no wall clock and no Math.random.
 * Given the same config and the same commands on the same ticks, every client ends up in the same state.
 */
import { clamp } from '../core/dmath.ts';
import { hashBytes, hashStr, mulberry } from '../core/rng.ts';
import { pack, unpack } from '../core/bytes.ts';
import { CRITTER } from '../data/critters.ts';
import { POOL, TIER_WEIGHT, WEAPONS } from '../data/weapons.ts';
import { UNITS } from '../data/units.ts';
import { runBots } from './ai.ts';
import { fire, useUlt } from './arms.ts';
import { die, flamesStep, turnDamage } from './combat.ts';
import { generateTerrain } from './mapgen.ts';
import { MODES } from './modes.ts';
import { maybeDropCrate, sentriesFire, stepProps } from './props.ts';
import { stepShells, triggerShells } from './shells.ts';
import { jump, stepTank } from './tanks.ts';
import { Terrain } from './terrain.ts';
import type { Barrier, Cmd, Ev, MatchConfig, Mods, MutatorId, Player, Stats, Tank, WorldState } from './types.ts';

export const HZ = 60;
export const DT = 1 / 60;
export const GRAVITY = 25;
export const VMAX = 76;
/** Wind acceleration per displayed wind unit. */
export const WIND_K = 0.62;

export const newMods = (): Mods => ({
  dmg: 1, rad: 1, kb: 1, armor: 1, kbRes: 0, fuel: 1, crit: 0, leech: 0, regen: 0, shieldStart: 0, ember: 0, shells: 0, jumps: 0,
  crateBonus: 0, preview: 1, chain: 0, frost: 0, poison: 0, bounce: 0, thorns: 0, luck: 0, stomp: 1, ultGain: 1, nofall: 0,
});
const newStats = (): Stats => ({
  shots: 0, hits: 0, dmg: 0, taken: 0, self: 0, kos: 0, crates: 0, best: 0, longest: 0, dug: 0, fell: 0, combo: 0, heal: 0, stomps: 0, ults: 0,
});

export class World {
  s!: WorldState;
  t!: Terrain;
  events: Ev[] = [];

  constructor(cfg?: MatchConfig) { if (cfg) this.init(cfg); }

  // ------------------------------------------------------------ small helpers
  rand(): number { const [v, s] = mulberry(this.s.rng); this.s.rng = s; return v; }
  range(a: number, b: number): number { return a + (b - a) * this.rand(); }
  int(a: number, b: number): number { return a + Math.floor(this.rand() * (b - a + 1)); }
  chance(p: number): boolean { return this.rand() < p; }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.rand() * list.length)]; }
  id(): number { return this.s.nextId++; }
  emit(e: string, data?: Record<string, any>): void { this.events.push({ e, ...data }); }
  tank(id: number): Tank | undefined { for (const t of this.s.tanks) if (t.id === id) return t; return undefined; }
  has(m: MutatorId): boolean { return this.s.cfg.mutators.includes(m); }
  get g(): number { return GRAVITY * this.s.grav; }
  get coop(): boolean { const m = this.s.cfg.mode; return m === 'horde' || m === 'mission' || m === 'tutorial'; }
  alive(team: number): Tank[] { return this.s.tanks.filter(t => !t.dead && t.team === team); }
  active(): Tank | undefined { return this.s.actors.length === 1 ? this.tank(this.s.actors[0]) : undefined; }
  /** Slot that may issue commands right now, or -1. */
  controller(): number {
    const s = this.s;
    if (s.phase !== 'aim' && s.phase !== 'act') return -1;
    const t = this.active();
    if (!t || t.slot < 0 || s.players[t.slot].ai) return -1;
    if (s.phase === 'act' && s.retreat <= 0 && !this.canTrigger()) return -1;
    return t.slot;
  }
  canTrigger(): boolean {
    const t = this.active();
    return !!t && this.s.shells.some(s => s.own === t.id && !!WEAPONS[s.w]?.trigger);
  }

  // ------------------------------------------------------------ setup
  private init(cfg: MatchConfig): void {
    const lunar = cfg.map.theme === 'lunar';
    this.s = {
      tick: 0, rng: (cfg.seed ^ 0x9e3779b9) >>> 0, cfg, phase: 'intro', pt: 0, turn: 0, cycle: 0, order: [], ptr: -1, actors: [],
      timer: -1, retreat: 0, wind: 0, waterY: cfg.map.water, waterTo: cfg.map.water,
      grav: (lunar ? 0.5 : 1) * (cfg.mutators.includes('lowgrav') ? 0.5 : 1),
      nextId: 1, players: [], tanks: [], shells: [], props: [], flames: [], clouds: [], queue: [],
      winner: -1, reason: '', barrier: null, score: [0, 0, 0, 0], m: {}, flags: {},
    };
    this.t = generateTerrain(cfg.map, cfg.seed);
    cfg.slots.forEach((c, i) => {
      const p: Player = {
        slot: i, name: c.name, team: c.team, critter: c.critter, paint: c.paint, hat: c.hat, trail: c.trail, ai: c.ai,
        ammo: { ...(c.carry?.ammo ?? {}) }, money: c.carry?.money ?? 0, score: c.carry?.score ?? 0, wins: c.carry?.wins ?? 0,
        ult: 0, sel: 'pea', gun: 0, turns: 0, next: 0, perks: [], up: { ...(c.carry?.up ?? {}) }, mods: newMods(), stats: newStats(), used: {},
      };
      p.ammo.pea = -1;
      if (p.critter === 'bear') { p.mods.kbRes = 0.4; p.mods.nofall = 1; }
      if (p.critter === 'fox') p.mods.ember = 1;
      if (p.critter === 'penguin') p.mods.frost = 1;
      if (p.critter === 'hare') p.mods.jumps = 1;
      if (p.critter === 'owl') p.mods.preview = 2;
      if (p.critter === 'mole') p.mods.rad = 1.25;
      if (p.critter === 'hamster') p.mods.crateBonus = 1;
      if (p.up.armor) p.mods.armor *= 1 - 0.08 * p.up.armor;
      if (p.up.engine) p.mods.fuel *= 1 + 0.2 * p.up.engine;
      if (p.up.power) p.mods.dmg *= 1 + 0.07 * p.up.power;
      if (p.up.shield) p.mods.shieldStart += 12 * p.up.shield;
      this.s.players.push(p);
    });
    this.changeWind(true);
    MODES[cfg.mode].setup(this);
    if (this.has('vampire')) for (const p of this.s.players) p.mods.leech = Math.max(p.mods.leech, 0.4);
    this.t.dirty.length = 0;
    this.t.cuts.length = 0;
    // Start one step before the chosen first slot, so the first nextTurn() lands on it.
    const first = this.s.order.indexOf(cfg.first ?? 0);
    this.s.ptr = (first < 0 ? 0 : first) - 1;
  }

  changeWind(fresh = false): void {
    const s = this.s;
    const max = this.has('gale') ? 12 : [0, 4, 7, 10][s.cfg.rules.wind] ?? 7;
    if (max === 0) { s.wind = 0; return; }
    const next = fresh || this.has('gale') ? this.range(-max, max) : s.wind + this.range(-4.5, 4.5);
    s.wind = Math.round(clamp(next, -max, max) * 10) / 10;
  }

  // ------------------------------------------------------------ snapshots
  snapshot(): string {
    return JSON.stringify({ s: this.s, w: this.t.w, h: this.t.h, f: pack(this.t.field), m: pack(this.t.mat) });
  }
  static restore(json: string): World {
    const o = JSON.parse(json);
    const w = new World();
    w.s = o.s;
    w.t = new Terrain(o.w, o.h);
    w.t.field = unpack(o.f, w.t.field.length);
    w.t.mat = unpack(o.m, w.t.mat.length);
    return w;
  }
  hash(): number {
    let h = hashStr(JSON.stringify(this.s));
    h = hashBytes(this.t.field, h);
    return hashBytes(this.t.mat, h);
  }

  // ------------------------------------------------------------ commands
  apply(cmd: Cmd): void {
    const s = this.s;
    const t = this.active();
    if (!t || t.dead || (s.phase !== 'aim' && s.phase !== 'act')) return;
    switch (cmd.c) {
      case 'mv': t.mv = cmd.d === 0 ? 0 : cmd.d > 0 ? 1 : -1; break;
      case 'jump': jump(this, t, cmd.d); break;
      case 'thr': t.thr = !!cmd.on && t.jet > 0; if (t.thr && t.ground) { t.ground = false; t.vy = 4; } break;
      case 'act': triggerShells(this, t); break;
      case 'fire': if (s.phase === 'aim') this.fired(t, fire(this, t, cmd.w, cmd.a, cmd.p, cmd.x, cmd.y)); break;
      case 'ult': if (s.phase === 'aim') this.fired(t, useUlt(this, t, cmd.a, cmd.p, cmd.x, cmd.y)); break;
      case 'skip': if (s.phase === 'aim') { this.emit('skip', { id: t.id }); this.toPhase('settle'); } break;
    }
  }
  /** Reacts to a shot: 0 = refused, 1 = turn-ending weapon, 2 = free action. */
  fired(t: Tank, result: number): void {
    if (result !== 1) return;
    t.shots--;
    t.fired = true;
    this.s.retreat = 150;
    this.toPhase('act');
  }

  toPhase(p: WorldState['phase']): void { this.s.phase = p; this.s.pt = 0; }

  // ------------------------------------------------------------ main step
  step(cmds?: readonly Cmd[]): void {
    const s = this.s;
    if (s.phase === 'barrier') return;
    s.tick++;
    s.pt++;
    if (cmds) for (const c of cmds) this.apply(c);

    // Delayed launches and explosions.
    if (s.queue.length) {
      const due = s.queue.filter(q => q.t <= s.tick);
      if (due.length) {
        s.queue = s.queue.filter(q => q.t > s.tick);
        stepQueue(this, due);
      }
    }
    if (s.waterY < s.waterTo) s.waterY = Math.min(s.waterTo, s.waterY + 0.05);
    runBots(this);
    for (let i = 0; i < s.tanks.length; i++) stepTank(this, s.tanks[i]);
    stepShells(this);
    stepProps(this);
    flamesStep(this);
    MODES[s.cfg.mode].tick?.(this);
    this.flow();
  }

  busy(fire = true): boolean {
    const s = this.s;
    if (this.live(fire)) return true;
    for (const t of s.tanks) if (!t.dead && !t.fly && !t.ground) return true;
    for (const p of s.props) if (!p.fixed && p.rest < 12) return true;
    return false;
  }

  /** Something is flying, burning or rising, as opposed to a tank or barrel that is still rolling to a stop. */
  private live(fire = true): boolean { const s = this.s; return s.shells.length > 0 || s.queue.length > 0 || (fire && s.flames.length > 0) || s.waterY < s.waterTo; }

  /** Last resort: a phase has waited far too long, so clear whatever is still moving and carry on. */
  private overdue(seconds: number): boolean {
    const s = this.s;
    if (s.pt < seconds * HZ) return false;
    s.shells.length = 0; s.queue.length = 0; s.flames.length = 0;
    s.waterY = s.waterTo;
    for (const p of s.props) { p.vx = 0; p.vy = 0; p.rest = 99; }
    for (const t of s.tanks) if (!t.fly && !t.dead) { if (t.st === 7) t.st = 0; t.vx = 0; t.vy = 0; t.ground = true; }
    this.emit('overdue', { phase: s.phase });
    return true;
  }

  private flow(): void {
    const s = this.s;
    switch (s.phase) {
      case 'intro':
        if (s.pt >= 130 && (!this.busy() || this.overdue(15))) this.nextTurn();
        break;
      case 'ready': {
        const enemy = s.order[s.ptr] === -1;
        const bot = !enemy && s.players[s.order[s.ptr]]?.ai > 0;
        if (s.pt >= (enemy ? 40 : bot ? 40 : 66)) {
          if (enemy) { this.toPhase('act'); s.retreat = 0; }
          else {
            this.toPhase('aim');
            s.timer = s.cfg.rules.turn > 0 ? s.cfg.rules.turn * HZ : -1;
          }
        }
        break;
      }
      case 'aim': {
        const t = this.active();
        if (!t || t.dead || t.hp <= 0) { this.toPhase('settle'); break; }
        if (s.timer > 0 && --s.timer === 0) { this.emit('timeout', { id: t.id }); this.toPhase('settle'); }
        break;
      }
      case 'act': {
        if (s.retreat > 0 && --s.retreat === 0) { const a = this.active(); if (a) { a.mv = 0; a.thr = false; } }
        const enemy = s.order[s.ptr] === -1 || s.flags.volley;
        const done = enemy ? s.actors.every(id => { const t = this.tank(id); return !t || t.dead || t.hp <= 0 || !t.brain || t.brain.st >= 9; }) : s.retreat === 0;
        const t = this.active();
        if (!enemy && t && t.shots > 0 && !t.dead && t.hp > 0 && !this.busy()) { this.toPhase('aim'); t.fired = false; s.retreat = 0; break; }
        if ((done && (!this.busy() || (s.pt > HZ * 15 && !this.live()))) || s.pt > HZ * 40) this.toPhase('settle');
        break;
      }
      case 'settle': {
        for (const t of s.tanks) { t.mv = 0; t.thr = false; }
        // Knocked-out tanks blow up one at a time so each one gets its moment, without waiting for the last one to burn out.
        const doomed = s.tanks.find(t => !t.dead && t.hp <= 0);
        if (doomed && s.pt >= (s.flames.length ? 46 : 14) && !this.busy(false)) { die(this, doomed); s.pt = 0; break; }
        if (s.pt < 14 || (this.busy() && !this.overdue(this.live() ? 20 : 10))) break;
        if (doomed) { die(this, doomed); s.pt = 0; break; }
        this.toPhase('close');
        break;
      }
      case 'close':
        if (s.pt === 1) this.closeTurn();
        else if (s.pt >= 8 && (!this.busy() || this.overdue(15))) {
          if (s.tanks.some(t => !t.dead && t.hp <= 0)) { s.flags.closing = 1; this.toPhase('settle'); break; }
          s.flags.closing = 0;
          const end = MODES[s.cfg.mode].check(this);
          if (end) { this.finish(end.winner, end.reason); break; }
          this.nextTurn();
        }
        break;
      case 'over':
        break;
    }
  }

  finish(winner: number, reason: string): void {
    this.s.winner = winner;
    this.s.reason = reason;
    this.toPhase('over');
    this.emit('over', { winner, reason });
  }

  private closeTurn(): void {
    const s = this.s;
    if (s.flags.closing) return;
    const slot = s.order[s.ptr];
    turnDamage(this);
    if (slot >= 0) sentriesFire(this, slot);
    const mode = MODES[s.cfg.mode];
    mode.turnEnd?.(this, slot);
    for (const id of s.actors) { const t = this.tank(id); if (t && t.frozen > 0) t.frozen--; }
    for (const p of s.props) if (p.k === 'portal' && --p.t <= 0) p.hp = 0;
    const lastOfCycle = this.lastOfRound();
    if (lastOfCycle && s.cfg.rules.sudden > 0 && s.cycle + 1 >= s.cfg.rules.sudden) {
      if (!s.flags.sudden) { s.flags.sudden = 1; this.emit('sudden'); }
      s.waterTo += 2.4;
    } else if (lastOfCycle && this.has('tide')) s.waterTo += 1.3;
  }

  // ------------------------------------------------------------ turns
  /** True when nobody else gets a turn before the order starts over. Players who are out and beaten robots do not count. */
  lastOfRound(): boolean {
    const s = this.s, mode = MODES[s.cfg.mode];
    for (let i = s.ptr + 1; i < s.order.length; i++) {
      const slot = s.order[i];
      if (slot === -1 ? s.tanks.some(t => !t.dead && t.slot < 0 && t.unit !== 'decoy') : !mode.skip?.(this, slot) && s.tanks.some(t => !t.dead && t.slot === slot)) return false;
    }
    return true;
  }
  nextTurn(): void {
    const s = this.s;
    const mode = MODES[s.cfg.mode];
    if (mode.beforeTurn?.(this)) return;
    for (let i = 0; i < s.order.length; i++) {
      s.ptr++;
      if (s.ptr >= s.order.length) { s.ptr = 0; s.cycle++; mode.cycle?.(this); }
      const slot = s.order[s.ptr];
      if (slot >= 0 && mode.skip?.(this, slot)) continue;
      if (slot === -1) {
        const units = s.tanks.filter(t => !t.dead && t.slot < 0 && t.unit !== 'decoy');
        if (!units.length) continue;
        this.beginTurn(units.map(t => t.id), -1);
        return;
      }
      const t = this.nextTankOf(slot);
      if (t) { this.beginTurn([t.id], slot); return; }
    }
    // Nobody can act. Let the mode decide, otherwise call it a draw.
    const end = mode.check(this) ?? { winner: -2, reason: 'draw' };
    this.finish(end.winner, end.reason);
  }

  nextTankOf(slot: number): Tank | undefined {
    const s = this.s;
    const mine = s.tanks.filter(t => t.slot === slot);
    if (!mine.length) return undefined;
    const p = s.players[slot];
    for (let i = 0; i < mine.length; i++) {
      const t = mine[(p.next + i) % mine.length];
      if (!t.dead) { p.next = (p.next + i + 1) % mine.length; return t; }
    }
    return undefined;
  }

  beginTurn(ids: number[], slot: number): void {
    const s = this.s;
    s.turn++;
    s.actors = ids;
    s.retreat = 0;
    this.changeWind();
    for (const t of s.tanks) t.hitBy = -1;
    for (const id of ids) {
      const t = this.tank(id)!;
      const unit = UNITS[t.unit];
      t.maxFuel = this.maxFuel(t);
      t.fuel = t.frozen > 0 ? 0 : t.maxFuel * (s.flags[`chill${id}`] ? 0.5 : 1);
      delete s.flags[`chill${id}`];
      t.airJumps = 0; t.fired = false; t.freeUsed = 0; t.shots = 1; t.jet = 0; t.thr = false; t.eagle = false; t.mv = 0;
      if (unit) t.brain = newBrain();
    }
    if (slot >= 0) {
      const p = s.players[slot];
      p.turns++;
      p.used = {};
      const t = this.tank(ids[0])!;
      if (p.mods.regen > 0 && t.hp < t.maxHp) { const h = Math.min(p.mods.regen, t.maxHp - t.hp); t.hp += h; this.emit('heal', { id: t.id, hp: h, x: t.x, y: t.y }); }
      if (p.ai) t.brain = newBrain();
      if (s.cfg.rules.weapons === 'hand') this.refillHand(p);
    }
    maybeDropCrate(this);
    MODES[s.cfg.mode].turnStart?.(this, slot);
    if (this.has('meteor') && s.turn > 2 && this.chance(0.4)) randomMeteors(this);
    if (this.has('swap') && s.turn > 1 && s.turn % 4 === 0) shufflePositions(this);
    this.toPhase('ready');
    s.timer = -1;
    this.emit('turn', { slot, id: ids[0], n: s.turn });
  }

  maxFuel(t: Tank): number {
    if (t.slot < 0) return UNITS[t.unit]?.fuel ?? 20;
    const p = this.s.players[t.slot];
    let f = CRITTER[p.critter].fuel * p.mods.fuel;
    if (this.has('jumpy')) f *= 1.6;
    return f;
  }

  /** Special cards a player holds: everything with a positive count. */
  handSize(p: Player): number { let n = 0; for (const k in p.ammo) if (p.ammo[k] > 0) n += p.ammo[k]; return n; }
  refillHand(p: Player): void {
    const first = p.turns <= 1;
    const limit = 5;
    let give = first ? 4 : 1;
    while (give-- > 0 && this.handSize(p) < limit) {
      const w = this.drawWeapon(p, first);
      p.ammo[w] = (p.ammo[w] ?? 0) + 1;
      this.emit('draw', { slot: p.slot, w });
    }
  }
  drawWeapon(p: Player | null, noLegend = false, pool: readonly string[] = POOL): string {
    let best = 'big';
    for (let tries = 0; tries < 12; tries++) {
      const list = pool.filter(id => !(noLegend && WEAPONS[id].tier === 4));
      const luck = p ? p.mods.luck : 0;
      const weight = (id: string) => TIER_WEIGHT[WEAPONS[id].tier] * (WEAPONS[id].tier >= 3 ? 1 + luck : 1);
      let sum = 0;
      for (const id of list) sum += weight(id);
      let r = this.rand() * sum;
      best = list[list.length - 1];
      for (const id of list) { r -= weight(id); if (r <= 0) { best = id; break; } }
      if (!p || !(p.ammo[best] > 0)) return best;
    }
    return best;
  }

  give(slot: number, w: string, n = 1): void {
    const p = this.s.players[slot];
    if (!p || p.ammo[w] === -1) return;
    p.ammo[w] = (p.ammo[w] ?? 0) + n;
  }

  // ------------------------------------------------------------ barriers
  hold(b: Barrier): void { this.s.barrier = b; this.toPhase('barrier'); this.emit('barrier', { kind: b.kind }); }
  /** Applies everyone's answers at once. The caller guarantees all needed slots are present. */
  resolve(answers: Record<number, any>): void {
    const b = this.s.barrier;
    if (!b) return;
    this.s.barrier = null;
    MODES[this.s.cfg.mode].resolve?.(this, b, answers);
  }
}

import { newBrain } from './ai.ts';
import { randomMeteors, shufflePositions } from './arms.ts';
import { stepQueue } from './arms.ts';
