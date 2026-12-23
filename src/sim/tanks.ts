/** Tank movement: driving, climbing, shoving, jumping, flying through the air and landing. */
import { clamp, hypot, sign } from '../core/dmath.ts';
import { UNITS } from '../data/units.ts';
import { creditKo, hurt } from './combat.ts';
import { findFloors } from './mapgen.ts';
import { MODES } from './modes.ts';
import { portalJump } from './props.ts';
import { MAT, type Hit } from './terrain.ts';
import type { Tank } from './types.ts';
import { DT, type World } from './world.ts';

const H: Hit = { pen: 0, nx: 0, ny: 0, mat: 0 };
export const TANK_R = 2.2;
export const MOVE_SPEED = 11;
export const JUMP_COST = 7;
export const FALL_SAFE = 25;
/** Tank state while it is being carried by something else (bear leap, golf shot, abduction). */
export const HELD = 7;

const slips = (w: World, t: Tank, mat: number): boolean =>
  (mat === MAT.ICE || w.has('ice')) && !(t.slot >= 0 && w.s.players[t.slot].critter === 'penguin');

export function speedOf(w: World, t: Tank): number {
  if (t.slot < 0) return UNITS[t.unit]?.speed ?? 8;
  return w.s.players[t.slot].critter === 'hare' ? 14 : MOVE_SPEED;
}

export function stepTank(w: World, t: Tank): void {
  if (t.dead) return;
  if (t.hurt > 0) t.hurt--;
  if (t.pc > 0) t.pc--;
  if (t.st === HELD) return;
  if (t.fly && t.hp > 0) { hover(w, t); return; }
  if (t.ground) onGround(w, t); else inAir(w, t);
  if (t.pc === 0) portalJump(w, t);
  // Blown clean off the map counts as a swim too.
  if (t.y < w.s.waterY - 0.6 || t.x < -45 || t.x > w.t.w + 45) sink(w, t);
}

/** Moves along the ground by dx, following slopes. False when a wall or steep slope is in the way. */
export function crawl(w: World, t: Tank, dx: number): boolean {
  const nx = t.x + dx;
  const climb = Math.abs(dx) * 1.95 + 0.04;
  let y = t.y + climb;
  if (w.t.circle(nx, y, t.r, H)) return false;
  let found = false;
  for (let k = 0; k < 34; k++) {
    if (w.t.circle(nx, y - 0.04, t.r, H)) { found = true; break; }
    y -= 0.04;
  }
  t.x = nx;
  t.y = y;
  if (!found) { t.ground = false; t.vx = dx / DT; t.vy = 0; }
  return true;
}

function onGround(w: World, t: Tank): void {
  if (t.mv !== 0 && t.frozen === 0 && t.fuel > 0 && t.hp > 0) {
    let dx = t.mv * speedOf(w, t) * DT;
    let cost = 1;
    t.face = t.mv;
    for (const o of w.s.tanks) {
      if (o === t || o.dead || o.fly) continue;
      const rr = t.r + o.r;
      if (sign(o.x - t.x) !== t.mv || Math.abs(t.x + dx - o.x) > rr * 0.94 || Math.abs(t.y - o.y) > rr * 0.8) continue;
      // Bumping into someone turns into a slow, fuel-hungry shove.
      const antlers = t.slot >= 0 && w.s.players[t.slot].critter === 'moose';
      dx *= antlers ? 0.9 : 0.38;
      cost = antlers ? 1.1 : 2.3;
      const heavy = UNITS[o.unit]?.kbRes ?? 0;
      if (heavy > 0.9 || !o.ground || !crawl(w, o, dx)) dx = 0;
      else if (w.s.tick % 6 === 0) w.emit('shove', { id: t.id, to: o.id, x: (t.x + o.x) / 2, y: t.y });
      o.hitBy = t.slot;
      if (antlers && w.s.tick % 10 === 0 && o.team !== t.team) hurt(w, o, 2, t.slot, 'shove', 'shove');
    }
    if (dx !== 0 && crawl(w, t, dx)) t.fuel = Math.max(0, t.fuel - Math.abs(dx) * cost);
    if (!t.ground) return;
  }
  // Still supported?
  if (!w.t.circle(t.x, t.y - 0.14, t.r, H)) { if (onTank(w, t)) return; t.ground = false; t.vx = 0; t.vy = 0; t.air = 0; return; }
  if (t.an >= 0 && slips(w, t, H.mat) && Math.abs(H.nx) > 0.2) { t.ground = false; t.vx = H.nx * 1.5; t.vy = -0.5; t.air = 0; return; }
  // Lift out of fresh dirt or a girder that landed on us.
  if (w.t.circle(t.x, t.y, t.r * 0.82, H)) t.y += 0.12;
}

export function jump(w: World, t: Tank, d: number): void {
  const s = w.s;
  if (t.frozen > 0 || t.hp <= 0 || t.st === HELD || (s.phase === 'act' && s.retreat <= 0 && t.slot >= 0)) return;
  if (t.ground) {
    if (t.fuel < 4) return;
  } else {
    const extra = t.slot >= 0 ? s.players[t.slot].mods.jumps : 0;
    if (t.airJumps >= extra || t.fuel < 2) return;
    t.airJumps++;
  }
  t.fuel = Math.max(0, t.fuel - JUMP_COST);
  t.ground = false;
  t.air = 0;
  t.vy = 19.5 * (w.has('jumpy') ? 1.4 : 1);
  if (d !== 0) { t.vx = d * 11; t.face = d; } else t.vx *= 0.5;
  w.emit('jump', { id: t.id, x: t.x, y: t.y - t.r });
}

function inAir(w: World, t: Tank): void {
  t.air++;
  if (t.jet > 0 && t.thr) {
    t.jet--;
    t.vy = Math.min(14, t.vy + (w.g + 28) * DT);
    t.vx = clamp(t.vx + t.mv * 34 * DT, -15, 15);
    if (t.jet === 0) t.thr = false;
  } else if (t.mv !== 0 && t.frozen === 0 && t.hp > 0 && (Math.abs(t.vx) < 11 || sign(t.vx) !== t.mv)) {
    t.vx += t.mv * 16 * DT;
  }
  if (t.mv !== 0) t.face = t.mv;
  t.vy -= w.g * DT;
  if (t.chute > 0 && t.vy < -9) t.vy = -9;
  const n = clamp(Math.ceil((hypot(t.vx, t.vy) * DT) / 0.5), 1, 8);
  for (let i = 0; i < n; i++) {
    t.x += (t.vx * DT) / n;
    t.y += (t.vy * DT) / n;
    const on = bumpTanks(w, t);
    if (on > 0 && hypot(t.vx, t.vy) < 4) {
      // Balancing on somebody's roof: slide off, and settle there if there is no way down. The same goes for being wedged between two of them.
      if (t.air > 80 && onTank(w, t)) { t.ground = true; t.vx = 0; t.vy = 0; t.air = 0; t.chute = 0; w.emit('land', { id: t.id, x: t.x, y: t.y - t.r }); return; }
      if (on > 1) t.vx += (t.x !== 0 && rider.dx >= 0 ? 1 : -1) * 20 * DT;
    }
    if (!w.t.circle(t.x, t.y, t.r, H)) continue;
    t.x += H.nx * H.pen;
    t.y += H.ny * H.pen;
    const vn = t.vx * H.nx + t.vy * H.ny;
    if (vn < 0) {
      const impact = -vn;
      const e = impact > 12 ? 0.3 : 0;
      t.vx -= (1 + e) * vn * H.nx;
      t.vy -= (1 + e) * vn * H.ny;
      if (impact > 5) w.emit('thud', { id: t.id, x: t.x - H.nx * t.r, y: t.y - H.ny * t.r, v: impact });
      if (impact > FALL_SAFE) fallDamage(w, t, impact);
    }
    const slip = slips(w, t, H.mat);
    const f = slip ? 0.995 : H.ny > 0.5 ? 0.86 : 0.97;
    t.vx *= f;
    if (H.ny > 0.3) t.vy *= f;
    const calm = hypot(t.vx, t.vy);
    // Pinned in a crack or against someone: stop sliding on the spot and get a grip (an = -1). The longer it takes, the sooner it holds.
    if (Math.abs(t.x - t.ax) + Math.abs(t.y - t.ay) > 0.6 + clamp((t.air - 150) * 0.03, 0, 3.5)) { t.ax = t.x; t.ay = t.y; t.an = 0; }
    else if (i === 0 && ++t.an > 45) { land(w, t); t.an = -1; return; }
    if ((H.ny > (slip ? 0.965 : 0.5) && calm < (slip ? 1.4 : 3.2)) || (t.air > 300 && calm < 1.5)) { land(w, t); return; }
  }
}

function land(w: World, t: Tank): void {
  t.ground = true; t.vx = 0; t.vy = 0; t.air = 0; t.airJumps = 0; t.chute = 0;
  for (let k = 0; k < 6 && !w.t.circle(t.x, t.y - 0.05, t.r, H); k++) t.y -= 0.05;
  w.emit('land', { id: t.id, x: t.x, y: t.y - t.r });
}

function fallDamage(w: World, t: Tank, impact: number): void {
  if (t.slot >= 0 && w.s.players[t.slot].mods.nofall) return;
  const d = Math.min(35, (impact - FALL_SAFE) * 1.15 + 1);
  if (t.slot >= 0) w.s.players[t.slot].stats.fell += Math.round(d);
  hurt(w, t, d, t.hitBy, 'fall', 'fall');
}

/** True when a tank is resting on top of another one, or held up by one on either side. */
function onTank(w: World, t: Tank): boolean {
  let left = false, right = false;
  for (const o of w.s.tanks) {
    if (o === t || o.dead || o.st === HELD || (!o.ground && hypot(o.vx, o.vy) > 4)) continue;
    const dx = t.x - o.x, dy = t.y - o.y, rr = t.r + o.r + 0.15;
    if (dy <= 0 || dx * dx + dy * dy >= rr * rr) continue;
    if (dx > 0) left = true; else right = true;
    if (dy > rr * 0.45 || (left && right)) return true;
  }
  return false;
}
const rider = { dx: 0 };
/** Pushes overlapping tanks apart. Returns 0 when t is clear, 1 when it leans on someone and 2 when it sits on top of them. */
function bumpTanks(w: World, t: Tank): number {
  let on = 0;
  for (const o of w.s.tanks) {
    if (o === t || o.dead || o.st === HELD) continue;
    const dx = t.x - o.x, dy = t.y - o.y, rr = t.r + o.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) continue;
    const d = Math.sqrt(d2) || 0.01;
    const nx = dx / d, ny = d2 > 0 ? dy / d : 1;
    t.x += nx * (rr - d);
    t.y += ny * (rr - d);
    on = Math.max(on, 1);
    if (ny > 0.5) { on = 2; rider.dx = dx; }
    const vn = (t.vx - o.vx) * nx + (t.vy - o.vy) * ny;
    if (vn >= 0) continue;
    if (ny > 0.6 && t.vy < -10 && t.team !== o.team && t.hp > 0) {
      // Landing on somebody's head is a perfectly good attack.
      const mul = t.slot >= 0 ? w.s.players[t.slot].mods.stomp : 1;
      const dmg = Math.min(34, -t.vy * 0.8) * mul;
      t.vy = 9;           // too low to stomp again on the way down
      t.vx += (dx >= 0 ? 1 : -1) * 4;
      w.emit('stomp', { id: t.id, to: o.id, x: o.x, y: o.y + o.r });
      if (t.slot >= 0) w.s.players[t.slot].stats.stomps++;
      hurt(w, o, dmg, t.slot, 'stomp', 'stomp');
      continue;
    }
    const k = 0.72;
    t.vx -= nx * vn * k; t.vy -= ny * vn * k;
    if (-vn > 5 && !(UNITS[o.unit]?.kbRes ?? 0)) { o.vx += nx * vn * k; o.vy += ny * vn * k + 2; o.ground = false; o.air = 0; o.hitBy = o.hitBy < 0 ? t.hitBy : o.hitBy; }
  }
  return on;
}

/** The closest dry, reasonably flat place to an x position. */
function shore(w: World, x: number): { x: number; y: number } {
  let best = { x: clamp(x, 8, w.t.w - 8), y: w.s.waterY + 4 }, bs = 1e9;
  for (const f of findFloors(w.t, w.s.waterY, 3, 9)) {
    let c = Math.abs(f.x - x) + f.slope * 6;
    for (const d of [-6, 6]) if (w.t.floor(f.x + d, f.y + 4) < w.s.waterY + 1.5) c += 14;
    for (const t of w.s.tanks) if (!t.dead && Math.abs(t.x - f.x) < 6) c += 12;
    if (c < bs) { bs = c; best = f; }
  }
  return best;
}
/** Water is deadly to everyone except frogs, but the first dunk of a round only costs a life ring. */
export function sink(w: World, t: Tank): void {
  const s = w.s;
  w.emit('splash', { x: t.x, y: s.waterY, v: 2.2 });
  if (t.slot >= 0 && s.players[t.slot].critter === 'frog' && t.hp > 20 && t.x > 2 && t.x < w.t.w - 2) {
    t.hp -= 20;
    t.y = s.waterY + 1;
    t.vy = 31;
    t.vx = clamp((w.t.w / 2 - t.x) * 0.2, -9, 9);
    t.air = 0;
    w.emit('hurt', { id: t.id, dmg: 20, x: t.x, y: t.y, kind: 'water', slot: -1 });
    w.emit('hop', { id: t.id });
    return;
  }
  if (t.ring > 0 && t.hp > 0) {
    const cost = Math.min(30, t.hp - 1), f = shore(w, t.x), x = t.x;
    t.ring = 0;
    t.hp -= cost;
    s.players[t.slot].stats.taken += cost;
    place(w, t, f.x, f.y + 24);
    t.chute = 1;
    if (cost > 0) w.emit('hurt', { id: t.id, dmg: cost, x, y: s.waterY + 2, kind: 'water', slot: -1 });
    w.emit('ring', { id: t.id, x, y: s.waterY, x1: t.x, y1: t.y });
    return;
  }
  t.hp = 0;
  t.dead = true;
  t.vx = 0; t.vy = 0;
  w.emit('drown', { id: t.id, x: t.x, y: s.waterY });
  creditKo(w, t, 'drown');
  MODES[s.cfg.mode].tankDied?.(w, t);
}

function hover(w: World, t: Tank): void {
  const s = w.s;
  t.ground = true;
  // Knockback fades, then the engines pull it back to its patrol height.
  t.vx *= 0.95; t.vy *= 0.94;
  if (t.mv !== 0 && t.fuel > 0) { const v = speedOf(w, t); t.vx += clamp(t.mv * v - t.vx, -v, v) * 0.12; t.face = t.mv; t.fuel -= v * DT * 0.6; }
  const under = Math.max(w.t.floor(t.x, t.y), s.waterY);
  const want = Math.max(t.sy, under + t.fly * 0.6);
  t.vy += clamp(want - t.y, -10, 10) * 0.9 * DT * 6;
  t.x = clamp(t.x + t.vx * DT, -6, w.t.w + 6);
  t.y += t.vy * DT;
  if (w.t.circle(t.x, t.y, t.r, H)) { t.x += H.nx * H.pen; t.y += H.ny * H.pen; t.vx *= 0.8; t.vy *= 0.8; }
}

/** Puts a tank at a point, nudging upwards until it fits. */
export function place(w: World, t: Tank, x: number, y: number): void {
  t.x = clamp(x, 3, w.t.w - 3);
  t.y = y;
  for (let k = 0; k < 400 && w.t.circle(t.x, t.y, t.r, H); k++) t.y += 0.25;
  t.vx = 0; t.vy = 0; t.ground = false; t.air = 0;
}
