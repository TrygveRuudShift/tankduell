/** Game modes: how a match is set up, what scores, and when it ends. */
import { hypot } from '../core/dmath.ts';
import { ARMS_LADDER, BALL_POOL, POOL, WEAPONS } from '../data/weapons.ts';
import { botPlan, newBrain } from './ai.ts';
import { hordeMode } from './horde.ts';
import { generateTerrain, makePad } from './mapgen.ts';
import { missionMode, tutorialMode } from './mission.ts';
import { addProp, putProp } from './props.ts';
import { loadout, pickSpots, revive, reviveFallen, scatterProps, spawnTeams, turnOrder } from './setup.ts';
import { place } from './tanks.ts';
import type { Barrier, ModeId, PlanCmd, Prop, Shell, Tank } from './types.ts';
import type { World } from './world.ts';

export interface End { winner: number; reason: string }
export interface ModeDef {
  setup(w: World): void;
  /** Runs before a turn is handed out. Return true to take over the flow. */
  beforeTurn?(w: World): boolean;
  skip?(w: World, slot: number): boolean;
  turnStart?(w: World, slot: number): void;
  turnEnd?(w: World, slot: number): void;
  cycle?(w: World): void;
  tick?(w: World): void;
  tankDied?(w: World, t: Tank): void;
  knockout?(w: World, t: Tank, killer: number, how: string): void;
  damaged?(w: World, t: Tank, dmg: number, slot: number, weapon: string): void;
  picked?(w: World, p: Prop, t: Tank): void;
  propBroken?(w: World, p: Prop): void;
  /** A prop fell in the water. Return true to keep it. */
  propLost?(w: World, p: Prop): boolean;
  resolve?(w: World, b: Barrier, answers: Record<number, any>): void;
  holed?(w: World, s: Shell, speed: number): boolean;
  check(w: World): End | null;
}

const teamsLeft = (w: World): number[] => [...new Set(w.s.tanks.filter(t => !t.dead && t.hp > 0).map(t => t.team))];
export function lastStanding(w: World): End | null {
  const left = teamsLeft(w);
  if (left.length > 1) return null;
  return left.length === 1 ? { winner: left[0], reason: 'ko' } : { winner: -2, reason: 'draw' };
}
const leader = (w: World): number => {
  const s = w.s.score;
  return s[0] === s[1] ? -2 : s[0] > s[1] ? 0 : 1;
};
/** Point modes stop dragging on: past the limit, any lead wins. */
const OVERTIME = 16;
function points(w: World, goal: number, reason: string): End | null {
  const s = w.s;
  if (s.score[0] >= goal || s.score[1] >= goal) return { winner: leader(w), reason };
  return s.cycle >= OVERTIME && s.score[0] !== s.score[1] ? { winner: leader(w), reason: 'time' } : null;
}
function warnOvertime(w: World): void { if (w.s.cycle === OVERTIME - 2) w.emit('overtime', {}); }
const basics = (w: World): void => { w.s.order = turnOrder(w); loadout(w); };

// ------------------------------------------------------------------ draft: snake order picks from a shared pool
const DRAFT_PICKS = 6;
function draftStart(w: World): void {
  const pool = w.s.m.draft = { pool: [] as string[], taken: [] as number[], order: [] as number[], i: 0 };
  const humans = w.s.players.map(p => p.slot);
  const want = humans.length * DRAFT_PICKS + 4;
  while (pool.pool.length < want) { const id = w.drawWeapon(null, false, POOL); if (!pool.pool.includes(id)) pool.pool.push(id); }
  pool.pool.sort((a, b) => WEAPONS[b].tier - WEAPONS[a].tier || (a < b ? -1 : 1));
  pool.taken = pool.pool.map(() => -1);
  for (let r = 0; r < DRAFT_PICKS; r++) pool.order.push(...(r % 2 ? [...humans].reverse() : humans));
}
function draftNext(w: World): boolean {
  const d = w.s.m.draft;
  while (d && d.i < d.order.length) {
    const slot = d.order[d.i];
    if (!w.s.players[slot].ai) { w.hold({ kind: 'draft', need: [slot], data: null }); return true; }
    const free = d.pool.map((_: string, i: number) => i).filter((i: number) => d.taken[i] < 0);
    draftTake(w, slot, w.chance(0.7) ? free[0] : w.pick(free));
  }
  return false;
}
function draftTake(w: World, slot: number, i: number): void {
  const d = w.s.m.draft;
  if (!(i >= 0 && i < d.pool.length) || d.taken[i] >= 0) i = d.taken.findIndex((t: number) => t < 0);
  d.taken[i] = slot;
  d.i++;
  w.give(slot, d.pool[i], WEAPONS[d.pool[i]].tier <= 2 ? 2 : 1);
  w.emit('drafted', { slot, w: d.pool[i], i });
}

const duel: ModeDef = {
  setup(w) {
    spawnTeams(w, w.s.cfg.rules.squad);
    scatterProps(w);
    basics(w);
    if (w.s.cfg.rules.weapons === 'draft') draftStart(w);
  },
  beforeTurn: w => draftNext(w),
  resolve(w, b, answers) { if (b.kind === 'draft') draftTake(w, b.need[0], Number(answers[b.need[0]])); w.nextTurn(); },
  check: lastStanding,
};

// ------------------------------------------------------------------ showdown: both sides plan in secret, then fire together
const showdown: ModeDef = {
  setup(w) { spawnTeams(w, 1); scatterProps(w); basics(w); if (w.s.cfg.rules.weapons === 'draft') draftStart(w); },
  beforeTurn(w) {
    if (draftNext(w)) return true;
    const s = w.s;
    s.turn++; s.cycle++;
    s.ptr = s.order.length - 1;
    s.flags.volley = 0;
    if (s.turn > 1) w.changeWind();
    const alive = s.players.filter(p => s.tanks.some(t => t.slot === p.slot && !t.dead));
    for (const p of alive) {
      p.turns++; p.used = {};
      if (s.cfg.rules.weapons === 'hand') w.refillHand(p);
      const t = s.tanks.find(k => k.slot === p.slot && !k.dead)!;
      t.maxFuel = w.maxFuel(t);
      t.fuel = t.frozen > 0 ? 0 : t.maxFuel; t.freeUsed = 0; t.airJumps = 0; t.hitBy = -1; t.eagle = false; t.shots = 1;
    }
    s.actors = alive.map(p => s.tanks.find(t => t.slot === p.slot && !t.dead)!.id);
    w.emit('turn', { slot: -1, id: -1, n: s.turn });
    w.hold({ kind: 'plan', need: alive.filter(p => !p.ai).map(p => p.slot), data: null });
    return true;
  },
  resolve(w, b, answers) {
    if (b.kind === 'draft') { draftTake(w, b.need[0], Number(answers[b.need[0]])); w.nextTurn(); return; }
    const s = w.s;
    for (const id of s.actors) {
      const t = w.tank(id);
      if (!t) continue;
      const p = s.players[t.slot];
      const plan: PlanCmd = p.ai ? botPlan(w, t) : answers[t.slot] ?? { mv: 0, jump: 0, w: 'pea', a: t.aim, p: 50, x: 0, y: 0 };
      const br = newBrain();
      br.mv = plan.mv; br.until = Math.round(Math.abs(plan.mv) * 90) + 4; br.jump = plan.jump;
      br.w = plan.w; br.a = plan.a; br.p = plan.p; br.x = plan.x; br.y = plan.y;
      t.brain = br;
    }
    s.flags.volley = 1;
    s.retreat = 0;
    w.toPhase('act');
    w.emit('reveal', {});
  },
  turnEnd(w) {
    // Everyone acted, so everyone's poison and turrets tick here.
    w.s.flags.volley = 0;
  },
  check: lastStanding,
};

// ------------------------------------------------------------------ king of the hill
function moveZone(w: World): void {
  const s = w.s;
  const old = s.props.find(p => p.k === 'zone');
  let f = pickSpots(w, 1, w.t.w * 0.25, w.t.w * 0.75, 40, old ? [old] : [])[0];
  if (!old) f = pickSpots(w, 1, w.t.w * 0.42, w.t.w * 0.58, 10)[0];
  if (old) { old.x = f.x; old.y = f.y + 3; } else addProp(w, 'zone', f.x, f.y + 3);
  w.emit('zone', { x: f.x, y: f.y });
}
const king: ModeDef = {
  setup(w) { spawnTeams(w, w.s.cfg.rules.squad); scatterProps(w); basics(w); moveZone(w); w.s.m.held = -1; },
  turnEnd(w) {
    const s = w.s, z = s.props.find(p => p.k === 'zone');
    if (z) {
      const inside = [...new Set(s.tanks.filter(t => !t.dead && hypot(t.x - z.x, t.y - z.y) < z.r + t.r * 0.4).map(t => t.team))];
      s.m.held = inside.length === 1 ? inside[0] : -1;
      if (inside.length === 1) { s.score[inside[0]]++; w.emit('hold', { team: inside[0], score: s.score[inside[0]], x: z.x, y: z.y }); }
      else if (inside.length > 1) w.emit('contested', { x: z.x, y: z.y });
    }
    reviveFallen(w);
  },
  cycle(w) { if (w.s.cycle > 0 && w.s.cycle % 3 === 0) moveZone(w); warnOvertime(w); },
  check: w => points(w, w.s.cfg.rules.length || 6, 'score'),
};

// ------------------------------------------------------------------ brawl: damage is points, everyone comes back
const brawl: ModeDef = {
  setup(w) { spawnTeams(w, w.s.cfg.rules.squad); scatterProps(w); basics(w); },
  damaged(w, t, dmg, slot) {
    if (slot < 0) return;
    const team = w.s.players[slot].team;
    if (team === t.team) return;
    const k = w.s.m.frenzy ? 2 : 1;
    w.s.score[team] += dmg * k;
    w.s.players[slot].score += dmg * k;
  },
  knockout(w, t, killer) {
    const k = w.s.m.frenzy ? 2 : 1;
    if (killer >= 0) { w.s.score[w.s.players[killer].team] += 40 * k; w.s.players[killer].score += 40 * k; }
    else w.s.score[t.team] = Math.max(0, w.s.score[t.team] - 25);
  },
  turnEnd: w => reviveFallen(w),
  cycle(w) {
    const n = w.s.cfg.rules.length || 8;
    if (!w.s.m.frenzy && w.s.cycle >= n - 2) { w.s.m.frenzy = 1; w.emit('frenzy', {}); }
  },
  check(w) {
    const n = w.s.cfg.rules.length || 8, last = w.s.ptr === w.s.order.length - 1;
    return w.s.cycle >= n - 1 && last ? { winner: leader(w), reason: 'score' } : null;
  },
};

// ------------------------------------------------------------------ arms race: every hit earns the next weapon
const arms: ModeDef = {
  setup(w) { spawnTeams(w, 1); scatterProps(w); w.s.order = turnOrder(w); },
  turnStart(w, slot) {
    if (slot < 0) return;
    const p = w.s.players[slot];
    const id = ARMS_LADDER[Math.min(p.gun, ARMS_LADDER.length - 1)];
    p.ammo = id === 'golden' ? { pea: -1 } : { [id]: -1 };
    p.sel = id === 'golden' ? 'pea' : id;
  },
  turnEnd(w, slot) {
    const s = w.s;
    if (slot >= 0) {
      const p = s.players[slot];
      if ((p.used['#dmg'] ?? 0) >= 5) {
        p.gun++;
        s.score[p.team] = p.gun;
        w.emit('promote', { slot, gun: p.gun, w: ARMS_LADDER[p.gun] ?? '' });
      }
    }
    reviveFallen(w);
  },
  check(w) {
    const p = w.s.players.find(k => k.gun >= ARMS_LADDER.length);
    return p ? { winner: p.team, reason: 'ladder' } : null;
  },
};

// ------------------------------------------------------------------ acorn rush
function dropAcorn(w: World): void {
  const s = w.s;
  const others = [...s.tanks.filter(t => !t.dead), ...s.props.filter(p => p.k === 'acorn')];
  const f = pickSpots(w, 1, w.t.w * 0.08, w.t.w * 0.92, 34, others)[0];
  addProp(w, 'acorn', f.x, f.y + 2.2);
  w.emit('acorn', { x: f.x, y: f.y + 2 });
}
const rush: ModeDef = {
  setup(w) {
    spawnTeams(w, w.s.cfg.rules.squad); scatterProps(w); basics(w);
    for (const p of w.s.players) p.mods.fuel *= 1.7;
    for (let i = 0; i < 3; i++) dropAcorn(w);
  },
  picked(w, p, t) {
    if (p.k !== 'acorn' || t.slot < 0) return;
    w.s.score[t.team]++;
    w.s.players[t.slot].score++;
    w.emit('acornGot', { x: p.x, y: p.y, slot: t.slot, team: t.team, score: w.s.score[t.team] });
  },
  knockout(w, t, killer) { if (killer >= 0 && w.s.score[t.team] > 0) { w.s.score[t.team]--; w.s.score[w.s.players[killer].team]++; w.emit('acornStolen', { team: w.s.players[killer].team, x: t.x, y: t.y }); } },
  turnEnd(w) { reviveFallen(w); while (w.s.props.filter(p => p.k === 'acorn').length < 3) dropAcorn(w); },
  cycle: warnOvertime,
  check: w => points(w, w.s.cfg.rules.length || 8, 'score'),
};

// ------------------------------------------------------------------ boom ball
export const GOAL_W = 17, GOAL_H = 14;
function kickoff(w: World): void {
  const s = w.s, W = w.t.w;
  s.props = s.props.filter(p => p.k !== 'ball' && p.k !== 'crate');
  s.shells.length = 0; s.flames.length = 0; s.queue.length = 0;
  const mine = s.tanks;
  const per: Record<number, number> = {};
  for (const t of mine) {
    const k = per[t.team] = (per[t.team] ?? 0) + 1;
    const x = t.team === 0 ? W * 0.3 - (k - 1) * 12 : W * 0.7 + (k - 1) * 12;
    const y = w.t.floor(x, w.t.h - 1);
    makePad(w.t, x, y);
    t.dead = false; t.hp = t.maxHp; t.frozen = 0;
    delete s.flags[`ko${t.id}`];
    place(w, t, x, y + t.r + 0.1);
    t.ground = true;
    t.face = t.team === 0 ? 1 : -1; t.aim = t.team === 0 ? 45 : 135;
  }
  const b = addProp(w, 'ball', W / 2, w.t.floor(W / 2, w.t.h - 1) + 16);
  b.v = 'ball';
  w.emit('kickoff', { x: b.x, y: b.y });
}
const boomball: ModeDef = {
  setup(w) {
    const s = w.s;
    s.order = turnOrder(w);
    for (const p of s.players) { p.ammo.pea = -1; p.mods.fuel *= 1.4; }
    for (const p of s.players) for (let q = 0; q < s.cfg.rules.squad; q++) {
      const y = w.t.floor(w.t.w * 0.3, w.t.h - 1);
      const t = addHeroAt(w, p.slot, w.t.w * (p.team ? 0.7 : 0.3), y);
      t.name = p.name;
    }
    kickoff(w);
  },
  turnStart(w, slot) {
    if (slot < 0) return;
    const p = w.s.players[slot];
    let guard = 0;
    while (w.handSize(p) < (p.turns <= 1 ? 4 : 5) && guard++ < 5) { const id = w.drawWeapon(p, false, BALL_POOL); w.give(slot, id); if (p.turns > 1) break; }
  },
  tick(w) {
    const s = w.s, b = s.props.find(p => p.k === 'ball');
    if (!b || b.st === 9) return;
    const W = w.t.w, floor = s.cfg.map.water + 12;
    const inL = b.x < GOAL_W && b.y < floor + GOAL_H, inR = b.x > W - GOAL_W && b.y < floor + GOAL_H;
    if (!inL && !inR) return;
    b.st = 9; b.vx *= 0.2; b.vy *= 0.2;
    const team = inL ? 1 : 0;
    s.score[team]++;
    s.m.goal = team + 1;
    w.emit('goal', { team, x: b.x, y: b.y, slot: b.slot, own: b.slot >= 0 && s.players[b.slot].team !== team });
  },
  turnEnd(w) {
    const s = w.s;
    if (s.m.goal) {
      const conceded = 2 - s.m.goal;
      s.m.goal = 0;
      const n = s.cfg.rules.length || 3;
      if (s.score[0] < n && s.score[1] < n) {
        w.t = generateTerrain(s.cfg.map, s.cfg.seed);
        w.emit('newmap', {});
        kickoff(w);
        // Whoever conceded kicks off.
        const i = s.order.findIndex(sl => s.players[sl].team === conceded);
        s.ptr = i - 1;
      }
      return;
    }
    if (!s.props.some(p => p.k === 'ball')) kickoff(w);
    reviveFallen(w);
  },
  propLost(w, p) {
    if (p.k !== 'ball') return false;
    p.x = w.t.w / 2; p.y = w.t.h * 0.8; p.vx = 0; p.vy = 0; p.rest = 0;
    w.emit('kickoff', { x: p.x, y: p.y });
    return true;
  },
  cycle: warnOvertime,
  check: w => points(w, w.s.cfg.rules.length || 3, 'goals'),
};

// ------------------------------------------------------------------ critter golf: one hole per world
export const MAX_STROKES = 10;
const golf: ModeDef = {
  setup(w) {
    const s = w.s, W = w.t.w;
    s.order = turnOrder(w);
    s.wind = Math.round(s.wind * 0.6 * 10) / 10;
    const tee = pickSpots(w, 1, W * 0.05, W * 0.16, 10)[0];
    makePad(w.t, tee.x, tee.y);
    s.players.forEach((p, i) => {
      p.ammo = { golf: -1 };
      p.sel = 'golf';
      addHeroAt(w, p.slot, tee.x + (i - (s.players.length - 1) / 2) * 1.4, tee.y);
      s.m[`base${p.slot}`] = p.score;
    });
    const pin = pickSpots(w, 1, W * 0.74, W * 0.93, 10)[0];
    w.t.fillCapsule(pin.x - 5, pin.y - 2.2, pin.x + 5, pin.y - 2.2, 2.2, 0);
    w.t.carve(pin.x, pin.y + 5.5, 6);
    const h = putProp(w, 'hole', pin.x);
    h.y -= 1.6;
    s.m.par = 2 + Math.round((pin.x - tee.x) / 90);
    s.m.done = {};
  },
  skip: (w, slot) => !!w.s.m.done[slot],
  holed(w, sh, v) {
    const s = w.s, h = s.props.find(p => p.k === 'hole');
    if (!h || v > 26 || hypot(sh.x - h.x, sh.y - h.y) > h.r + 0.7) return false;
    s.m.done[sh.slot] = 1;
    const strokes = s.players[sh.slot].score - s.m[`base${sh.slot}`];
    w.emit('holed', { slot: sh.slot, x: h.x, y: h.y, strokes, par: s.m.par });
    return true;
  },
  turnEnd(w, slot) {
    const s = w.s;
    for (const t of s.tanks) if (t.dead) { t.dead = false; t.hp = t.maxHp; delete s.flags[`ko${t.id}`]; place(w, t, t.sx, t.sy); }
    if (slot >= 0 && !s.m.done[slot] && s.players[slot].score - s.m[`base${slot}`] >= MAX_STROKES) { s.m.done[slot] = 2; w.emit('gaveUp', { slot }); }
  },
  check(w) {
    const s = w.s;
    if (!s.players.every(p => s.m.done[p.slot])) return null;
    const best = Math.min(...s.players.map(p => p.score));
    const win = s.players.filter(p => p.score === best);
    return { winner: win.length === 1 ? win[0].team : -2, reason: 'golf' };
  },
};

function addHeroAt(w: World, slot: number, x: number, y: number): Tank { return addHero(w, slot, x, y); }

export const MODES: Record<ModeId, ModeDef> = {
  duel, showdown, king, brawl, arms, rush, boomball, golf, horde: hordeMode, mission: missionMode, tutorial: tutorialMode,
};
export { revive };
import { addHero } from './setup.ts';
