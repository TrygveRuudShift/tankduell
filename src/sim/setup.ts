/** Creating tanks and finding places for them to stand. */
import { hypot } from '../core/dmath.ts';
import { CRITTER } from '../data/critters.ts';
import { POOL, WEAPONS } from '../data/weapons.ts';
import { UNITS } from '../data/units.ts';
import { findFloors, makePad, type Floor } from './mapgen.ts';
import { putProp } from './props.ts';
import { place, TANK_R } from './tanks.ts';
import type { ModeId, Tank } from './types.ts';
import type { World } from './world.ts';

function blank(w: World): Tank {
  return {
    id: w.id(), slot: -1, team: 0, unit: 'critter', name: '', x: 0, y: 0, vx: 0, vy: 0, r: TANK_R, ground: true, face: 1, mv: 0, aim: 50, pow: 55,
    hp: 100, maxHp: 100, shield: 0, fuel: 0, maxFuel: 40, airJumps: 0, dead: false, dying: 0, burn: 0, poison: 0, frozen: 0, air: 0, hitBy: -1, hurt: 0,
    sx: 0, sy: 0, jet: 0, shots: 0, eagle: false, saved: 0, chute: 0, drill: 0, fired: false, freeUsed: 0, pc: 0, thr: false, brain: null, fly: 0, st: 0, stT: 0, carry: -1, ax: 0, ay: 0, an: 0, ring: 0,
  };
}

/** Modes without respawning give every tank one second chance in the water. */
const RINGS: Partial<Record<ModeId, boolean>> = { duel: true, showdown: true, horde: true, mission: true, tutorial: true };

export function addHero(w: World, slot: number, x: number, y: number): Tank {
  const p = w.s.players[slot];
  const t = blank(w);
  t.slot = slot;
  t.team = p.team;
  t.name = p.name;
  if (w.has('tiny')) t.r *= 0.68;
  t.maxHp = Math.round(CRITTER[p.critter].hp * (w.s.cfg.rules.hp / 100));
  t.hp = t.maxHp;
  t.shield = p.mods.shieldStart;
  t.ring = RINGS[w.s.cfg.mode] ? 1 : 0;
  t.maxFuel = w.maxFuel(t);
  t.face = x < w.t.w / 2 ? 1 : -1;
  t.aim = t.face > 0 ? 50 : 130;
  place(w, t, x, y + t.r + 0.02);
  t.ground = true;
  t.sx = t.x; t.sy = t.y;
  w.s.tanks.push(t);
  return t;
}

export function addUnit(w: World, unit: string, x: number, y: number): Tank {
  const u = UNITS[unit];
  const t = blank(w);
  t.team = 1;
  t.unit = unit;
  t.name = u.name;
  t.r = u.r;
  const hard = w.s.cfg.hard ?? 1;
  const party = w.s.cfg.slots.filter(s => s.team === 0).length;
  // Scale to party size so the campaign works alone, and difficulty raises the stakes.
  t.maxHp = Math.round(u.hp * [0.8, 1, 1.25][hard] * (u.boss ? 0.62 + 0.19 * party : 1) * (1 + 0.04 * (w.s.m.scale ?? 0)));
  t.hp = t.maxHp;
  t.fuel = t.maxFuel = u.fuel;
  t.fly = u.fly ?? 0;
  t.face = x > w.t.w / 2 ? -1 : 1;
  t.aim = t.face > 0 ? 50 : 130;
  if (t.fly) { t.x = x; t.y = y; t.sy = y; t.ground = true; }
  else { place(w, t, x, y + t.r + 0.02); }
  t.sx = t.x;
  if (!t.fly) t.sy = t.y;
  w.s.tanks.push(t);
  return t;
}

/** Order that alternates between teams: A1 B1 A2 B2. */
export function turnOrder(w: World): number[] {
  const teams = new Map<number, number[]>();
  for (const p of w.s.players) { if (!teams.has(p.team)) teams.set(p.team, []); teams.get(p.team)!.push(p.slot); }
  const lists = [...teams.keys()].sort((a, b) => a - b).map(k => teams.get(k)!);
  const out: number[] = [];
  for (let i = 0; i < Math.max(...lists.map(l => l.length)); i++) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}

/** 0..1, how easily a shove from here ends in the water. */
function edgeRisk(w: World, f: { x: number; y: number }): number {
  let risk = 0;
  for (const dir of [-1, 1]) for (let d = 3; d <= 15; d += 3) {
    const x = f.x + dir * d;
    if (x < 1 || x > w.t.w - 1 || w.t.floor(x, f.y + 4) < w.s.waterY + 1.5) { risk = Math.max(risk, 1.15 - d / 16); break; }
  }
  return risk;
}

/** Picks well-spaced standing spots inside a horizontal band. */
export function pickSpots(w: World, n: number, x0: number, x1: number, gap: number, taken: { x: number; y: number }[] = []): Floor[] {
  const all = findFloors(w.t, w.s.waterY);
  let list = all.filter(f => f.x >= x0 && f.x <= x1);
  for (let grow = 10; list.length < n * 2 && grow < w.t.w; grow += 15) list = all.filter(f => f.x >= x0 - grow && f.x <= x1 + grow);
  const out: Floor[] = [];
  for (let i = 0; i < n; i++) {
    let best: Floor | null = null, bs = -1e9;
    for (let k = 0; k < 26 && list.length; k++) {
      const f = w.pick(list);
      let near = 1e9;
      for (const o of [...out, ...taken]) near = Math.min(near, hypot(o.x - f.x, o.y - f.y));
      const score = Math.min(near, gap * 1.6) - f.slope * 9 + Math.min(f.head, 30) * 0.12 - edgeRisk(w, f) * 24 + w.range(0, 5);
      if (score > bs) { bs = score; best = f; }
    }
    if (!best) {
      // Nowhere to stand: build a ledge.
      const x = (x0 + x1) / 2 + i * gap, y = w.s.waterY + 14;
      w.t.fillCapsule(x - 5, y - 2, x + 5, y - 2, 2, 0);
      best = { x, y, slope: 0, head: 40 };
    }
    out.push(best);
  }
  return out;
}

/** Puts every player's squad on the map, teams on opposite sides. */
export function spawnTeams(w: World, squad: number): void {
  const s = w.s, W = w.t.w;
  const teams = [...new Set(s.players.map(p => p.team))].sort((a, b) => a - b);
  const taken: { x: number; y: number }[] = [];
  teams.forEach((team, k) => {
    const n = teams.length;
    const side = s.cfg.round % 2 === 1 ? n - 1 - k : k;
    const slots = s.players.filter(p => p.team === team);
    const band = n === 1 ? [0.06, 0.4] : n === 2 ? (side ? [0.67, 0.95] : [0.05, 0.33]) : [side / n + 0.045, (side + 1) / n - 0.03];
    const spots = pickSpots(w, slots.length * squad, W * band[0], W * band[1], 17, taken);
    let i = 0;
    for (let q = 0; q < squad; q++) for (const p of slots) {
      const f = spots[i++];
      taken.push(f);
      makePad(w.t, f.x, f.y);
      const t = addHero(w, p.slot, f.x, f.y);
      if (squad > 1) t.name = `${p.name} ${'I'.repeat(q + 1)}`;
    }
  });
}

/** A spawn point away from enemies, for modes with respawning. */
export function revive(w: World, t: Tank, x0 = 0.05, x1 = 0.95): void {
  const foes = w.s.tanks.filter(k => !k.dead && k.team !== t.team);
  const f = pickSpots(w, 1, w.t.w * x0, w.t.w * x1, 45, foes)[0];
  makePad(w.t, f.x, f.y);
  t.dead = false;
  t.hp = t.maxHp;
  t.shield = 0; t.poison = 0; t.frozen = 0; t.burn = 0; t.saved = 0; t.st = 0; t.hitBy = -1;
  delete w.s.flags[`ko${t.id}`];
  place(w, t, f.x, f.y + t.r + 0.1);
  t.ground = true;
  w.emit('respawn', { id: t.id, x: t.x, y: t.y });
}
export function reviveFallen(w: World): void { for (const t of w.s.tanks) if (t.dead && t.slot >= 0) revive(w, t); }

/** Barrels and mines scattered by the match rules. */
export function scatterProps(w: World): void {
  const s = w.s, level = s.cfg.rules.props;
  let barrels = [0, 2, 4, 7][level] ?? 2, mines = [0, 0, 2, 4][level] ?? 0;
  if (w.has('barrels')) barrels += 12;
  if (w.has('mines')) mines += 12;
  const put = (k: 'barrel' | 'oil' | 'mine') => {
    for (let tries = 0; tries < 20; tries++) {
      const x = w.range(8, w.t.w - 8), y = w.t.floor(x, w.t.h - 1);
      if (y < s.waterY + 3 || s.tanks.some(t => hypot(t.x - x, t.y - y) < 9)) continue;
      const p = putProp(w, k, x);
      if (k === 'mine') p.t = 1;
      p.rest = 0;
      return;
    }
  };
  for (let i = 0; i < barrels; i++) put(w.chance(0.3) ? 'oil' : 'barrel');
  for (let i = 0; i < mines; i++) put('mine');
}

/** Starting weapons for the chosen rule set. */
export function loadout(w: World): void {
  const s = w.s;
  for (const p of s.players) {
    p.ammo.pea = -1;
    switch (s.cfg.rules.weapons) {
      case 'arsenal': for (const id of POOL) { const n = WEAPONS[id].stock; if (n > 0) p.ammo[id] = (p.ammo[id] ?? 0) + n; } break;
      case 'basic': Object.assign(p.ammo, { big: 2, tri: 2, bounce: 2, roller: 2, dart: 1, nade: 1 }); break;
      case 'shop': if (s.cfg.round === 0) { const kit = ['big', 'tri', 'roller', 'shield']; for (const id of kit) p.ammo[id] = (p.ammo[id] ?? 0) + 1; } break;
    }
  }
}
