/** Things lying around: crates, barrels, mines, portals, turrets, the ball, acorns and mission objects. */
import { atan2, clamp, DEG, hypot } from '../core/dmath.ts';
import type { Boom } from '../data/weapons.ts';
import { WEAPONS } from '../data/weapons.ts';
import { explode, healTank, splashFire } from './combat.ts';
import { MODES } from './modes.ts';
import { makeShell } from './shells.ts';
import { HELD, place } from './tanks.ts';
import type { Hit } from './terrain.ts';
import type { Prop, PropKind, Shell, Tank } from './types.ts';
import { DT, VMAX, type World } from './world.ts';

const H: Hit = { pen: 0, nx: 0, ny: 0, mat: 0 };

interface PropDef { r: number; hp: number; fixed?: boolean; e?: number; f?: number; roll?: boolean }
export const PROP_DEF: Record<PropKind, PropDef> = {
  barrel: { r: 1.5, hp: 1, e: 0.25, f: 0.985, roll: true },
  oil: { r: 1.5, hp: 1, e: 0.25, f: 0.985, roll: true },
  crate: { r: 1.6, hp: 1, e: 0.15, f: 0.72 },
  mine: { r: 0.7, hp: 1, e: 0.3, f: 0.8 },
  portal: { r: 2.6, hp: 1, fixed: true },
  bumper: { r: 3, hp: 1, fixed: true },
  fan: { r: 3, hp: 1, fixed: true },
  sentry: { r: 1.5, hp: 30, e: 0.05, f: 0.6 },
  acorn: { r: 1.5, hp: 1, e: 0.4, f: 0.9 },
  ball: { r: 3, hp: 1, e: 0.74, f: 0.9955, roll: true },
  zone: { r: 13, hp: 1, fixed: true },
  hole: { r: 2.3, hp: 1, fixed: true },
  gen: { r: 3, hp: 90, e: 0.05, f: 0.6 },
  shieldgen: { r: 2.6, hp: 55, e: 0.05, f: 0.6 },
  tnt: { r: 1.1, hp: 1, e: 0.2, f: 0.8 },
  target: { r: 2.4, hp: 16, fixed: true },
  exit: { r: 3.4, hp: 1, fixed: true },
  spring: { r: 1.8, hp: 1, fixed: true },
  core: { r: 3.6, hp: 160, e: 0.02, f: 0.5 },
  cage: { r: 2.4, hp: 24, e: 0.05, f: 0.6 },
};

export function addProp(w: World, k: PropKind, x: number, y: number, slot = -1, team = -1): Prop {
  const d = PROP_DEF[k];
  const p: Prop = {
    id: w.id(), k, x, y, vx: 0, vy: 0, r: d.r, ground: false, hp: d.hp, maxHp: d.hp, t: 0, st: 0, a: 0, slot, team, v: '', n: 0,
    rest: 0, chute: false, fixed: !!d.fixed, ax: 0, ay: 0, an: 0, go: 0,
  };
  w.s.props.push(p);
  return p;
}

/** Drops something onto the ground at x (top surface). */
export function putProp(w: World, k: PropKind, x: number, slot = -1, team = -1): Prop {
  const y = w.t.floor(x, w.t.h - 1);
  const p = addProp(w, k, x, Math.max(y, w.s.waterY) + PROP_DEF[k].r + 0.1, slot, team);
  return p;
}

export function spawnCrate(w: World, x: number, y: number, v = ''): Prop {
  const c = addProp(w, 'crate', x, y);
  if (!v) {
    const r = w.rand();
    v = r < 0.6 ? w.drawWeapon(null) : r < 0.8 ? 'hp' : r < 0.9 ? 'ult' : 'coin';
  }
  c.v = v;
  c.chute = true;
  return c;
}
export function maybeDropCrate(w: World): void {
  const s = w.s;
  const mode = s.cfg.mode;
  if (mode === 'golf' || mode === 'tutorial') return;
  let p = [0, 0.3, 0.55, 1][s.cfg.rules.crates] ?? 0.3;
  if (w.has('crates')) p = 1;
  const have = s.props.filter(k => k.k === 'crate').length;
  if (s.turn < 2 || have >= (w.has('crates') ? 9 : 4)) return;
  const n = w.has('crates') ? 2 : 1;
  for (let i = 0; i < n; i++) {
    if (!w.chance(p)) continue;
    for (let tries = 0; tries < 14; tries++) {
      const x = w.range(8, w.t.w - 8);
      const y = w.t.floor(x, w.t.h - 1);
      if (y < s.waterY + 3 || s.tanks.some(t => !t.dead && Math.abs(t.x - x) < 7)) continue;
      const c = spawnCrate(w, x, Math.min(w.t.h + 6, y + 40));
      w.emit('crate', { x, y: c.y, v: c.v });
      break;
    }
  }
}

function collect(w: World, p: Prop, t: Tank): void {
  const s = w.s;
  const pl = s.players[t.slot];
  p.hp = -1;
  pl.stats.crates++;
  const bonus = pl.mods.crateBonus > 0;
  let label = '';
  if (p.v === 'hp') { healTank(w, t, 25); t.poison = 0; label = '+25 HP'; }
  else if (p.v === 'coin') { pl.money += 150; label = '+150'; }
  else if (p.v === 'ult') { pl.ult = Math.min(100, pl.ult + 50); label = 'Special +50%'; }
  else if (WEAPONS[p.v]) { w.give(t.slot, p.v); label = WEAPONS[p.v].name; }
  if (bonus) { const extra = w.drawWeapon(pl); w.give(t.slot, extra); healTank(w, t, 10); label += ` + ${WEAPONS[extra].name}`; }
  w.emit('pick', { x: p.x, y: p.y, slot: t.slot, id: t.id, v: p.v, label });
}

export function stepProps(w: World): void {
  const s = w.s;
  if (!s.props.length) return;
  for (let i = 0; i < s.props.length; i++) {
    const p = s.props[i];
    if (p.st > 0 && p.k === 'bumper') p.st--;
    if (p.hp <= 0) continue;
    if (!p.fixed) move(w, p);
    logic(w, p);
  }
  // Removal can set off more explosions, so keep going until the list settles.
  for (let guard = 0; guard < 12; guard++) {
    const gone = s.props.filter(p => p.hp <= 0);
    if (!gone.length) break;
    s.props = s.props.filter(p => p.hp > 0);
    for (const p of gone) if (p.hp !== -1) breakProp(w, p);
  }
}

function move(w: World, p: Prop): void {
  const d = PROP_DEF[p.k];
  if (p.rest >= 12) {
    if (w.s.tick % 8 === 0 && !w.t.circle(p.x, p.y - 0.25, p.r, H) && !(d.roll && propped(w, p))) { p.rest = 0; p.ground = false; }
    else if (d.roll) pushed(w, p);
    return;
  }
  p.vy -= w.g * DT;
  if (p.chute && p.vy < -13) p.vy = -13;
  const v = hypot(p.vx, p.vy);
  const n = clamp(Math.ceil((v * DT) / 0.5), 1, 10);
  let touch = false;
  // Everybody is waiting for it to stop, so soon after the first bump it starts to lose its bounce and its roll.
  const tired = clamp((p.go - 100) / 220, 0, 1);
  for (let i = 0; i < n; i++) {
    p.x += (p.vx * DT) / n;
    p.y += (p.vy * DT) / n;
    if (d.roll && pushed(w, p)) touch = true;
    if (!w.t.circle(p.x, p.y, p.r, H)) continue;
    touch = true;
    p.chute = false;
    p.x += H.nx * H.pen; p.y += H.ny * H.pen;
    const vn = p.vx * H.nx + p.vy * H.ny;
    if (vn < 0) {
      const tx = p.vx - vn * H.nx, ty = p.vy - vn * H.ny;
      const e = -vn < 1.8 ? 0 : (d.e ?? 0.2) * (1 - tired * 0.6);
      // Cliffs hardly slow anything down, otherwise a crate creeps along the wall while everybody waits for it.
      const f = Math.max(d.f ?? 0.9, H.ny < 0.55 ? 0.985 : 0);
      p.vx = tx * f - vn * e * H.nx;
      p.vy = ty * f - vn * e * H.ny;
      if (-vn > 5) w.emit('knock', { x: p.x, y: p.y - p.r, k: p.k, v: -vn });
      if (-vn > 30 && (p.k === 'barrel' || p.k === 'oil')) p.hp = 0;
    }
  }
  if (d.roll) p.a -= (p.vx * DT) / p.r;
  const slow = hypot(p.vx, p.vy);
  if (d.roll) p.vx *= !touch ? 1 - tired * 0.008 : slow < 2.5 ? 0.96 : 1 - tired * 0.03;
  if (touch || p.go > 0) p.go++;
  // Contact flickers on bumpy ground, so once something has started to settle it only needs to stay slow.
  if (slow < (d.roll ? 0.9 : 0.7) && (touch || p.rest > 0)) { if (++p.rest >= 12) { p.vx = 0; p.vy = 0; p.ground = true; p.go = 0; } }
  else p.rest = 0;
  // Wedged in a crack: contact flips between two walls and it never slows down, but it is not going anywhere either.
  if (touch) {
    if (Math.abs(p.x - p.ax) + Math.abs(p.y - p.ay) > 0.6 + tired * 3) { p.ax = p.x; p.ay = p.y; p.an = 0; }
    else if (++p.an > 45) { p.rest = 12; p.vx = 0; p.vy = 0; p.ground = true; p.an = 0; p.go = 0; }
  }
  if (p.y < w.s.waterY - (p.k === 'ball' ? -1 : 0.5) || p.x < -30 || p.x > w.t.w + 30) {
    w.emit('splash', { x: p.x, y: w.s.waterY, v: p.r });
    if (!MODES[w.s.cfg.mode].propLost?.(w, p)) p.hp = -1;
  }
}

/** True when it balances on top of a tank, or lies between two of them, or between one and a wall. */
function propped(w: World, p: Prop): boolean {
  const wall = w.t.circle(p.x, p.y, p.r + 0.3, H) ? H.nx : 0;
  let left = wall > 0.1, right = wall < -0.1;
  for (const t of w.s.tanks) {
    const dx = p.x - t.x, rr = p.r + t.r + 0.3;
    if (t.dead || t.st === HELD || t.y >= p.y || hypot(dx, p.y - t.y) >= rr) continue;
    if (dx > -rr * 0.12) left = true;
    if (dx < rr * 0.12) right = true;
  }
  return left && right;
}
/** Rolling things get shoved by tanks. Returns true when one is touching. */
function pushed(w: World, p: Prop): boolean {
  let touch = false;
  for (const t of w.s.tanks) {
    if (t.dead || t.st === HELD) continue;
    const dx = p.x - t.x, dy = p.y - t.y, rr = p.r + t.r, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) continue;
    touch = true;
    // Something that has come to rest against a parked tank stays there.
    if (p.rest >= 12 && !t.mv && Math.abs(t.vx) + Math.abs(t.vy) < 1) continue;
    // Out of the way, but gently: between a tank and a wall it would otherwise be knocked back and forth for ever.
    const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d, out = Math.min(rr - d, 0.25);
    p.x += nx * out; p.y += ny * out;
    const tv = t.ground && t.mv ? t.mv * 11 : t.vx;
    const vn = (p.vx - tv) * nx + (p.vy - t.vy) * ny;
    if (vn < 0) { p.vx -= 1.4 * vn * nx; p.vy -= 1.4 * vn * ny; p.rest = 0; }
  }
  return touch;
}

function logic(w: World, p: Prop): void {
  const s = w.s;
  switch (p.k) {
    case 'crate':
      for (const t of s.tanks) if (!t.dead && t.hp > 0 && t.slot >= 0 && t.st !== HELD && hypot(t.x - p.x, t.y - p.y) < t.r + p.r + 0.5) { collect(w, p, t); break; }
      break;
    case 'mine':
      if (p.st === 0) { if (--p.t <= 0) p.st = 1; }
      else if (p.st === 1) {
        if (s.tick % 3 === 0 && s.tanks.some(t => !t.dead && t.st !== HELD && hypot(t.x - p.x, t.y - p.y) < t.r + 2.6)) { p.st = 2; p.t = 62; w.emit('beep', { x: p.x, y: p.y, id: p.id }); }
      } else if (--p.t <= 0) p.hp = 0;
      if (p.st === 2) p.rest = Math.min(p.rest, 5);
      break;
    case 'acorn':
      for (const t of s.tanks) if (!t.dead && t.hp > 0 && t.slot >= 0 && hypot(t.x - p.x, t.y - p.y) < t.r + p.r + 0.6) { p.hp = -1; MODES[s.cfg.mode].picked?.(w, p, t); break; }
      break;
    case 'spring':
      if (p.a !== s.turn) { p.a = s.turn; p.n = 0; }
      // Three launches per turn, always with a nudge sideways, so nobody bounces on the spot forever.
      if (p.n < 3) for (const t of s.tanks) if (!t.dead && Math.abs(t.x - p.x) < 2.4 && t.y - p.y < t.r + 1.2 && t.y > p.y && t.vy <= 1) {
        t.vy = 34; if (Math.abs(t.vx) < 6) t.vx = t.face * 6;
        t.ground = false; t.air = 0; p.n++; w.emit('boing', { x: p.x, y: p.y });
      }
      break;
    case 'exit':
      if (s.tick % 6 === 0) for (const t of s.tanks) if (!t.dead && t.slot >= 0 && hypot(t.x - p.x, t.y - p.y) < p.r + t.r) MODES[s.cfg.mode].picked?.(w, p, t);
      break;
  }
}

/** Damage from an explosion. */
export function hitProps(w: World, x: number, y: number, dr: number, b: Boom, slot: number, mul: number): void {
  for (const p of w.s.props) {
    if (p.hp <= 0) continue;
    const dx = p.x - x, dy = p.y - y, d = hypot(dx, dy), gap = d - p.r;
    if (gap > dr) continue;
    const k = clamp(1 - Math.max(0, gap) / dr, 0, 1);
    if (!p.fixed) {
      const l = hypot(dx, dy + 1) || 1, v = b.kb * (0.3 + 0.7 * k) * (p.k === 'ball' ? 2.1 * Math.sqrt(w.s.grav) : p.k === 'core' || p.k === 'gen' ? 0.05 : 0.9);
      p.vx += (dx / l) * v; p.vy += ((dy + 1) / l) * v; p.rest = 0; p.go = 0; p.ground = false;
      if (p.k === 'ball') p.slot = slot;
    }
    switch (p.k) {
      case 'barrel': case 'oil': case 'crate': if (b.dmg > 3 && k > 0.15) { p.hp = 0; p.slot = slot; } break;
      case 'mine': if (k > 0.3 && b.dmg > 3 && p.st < 2) { p.st = 2; p.t = 8 + (p.id % 9); p.slot = slot; } break;
      case 'tnt': if (p.v !== 'time' && b.dmg > 3) p.hp = 0; break;
      case 'sentry': case 'gen': case 'shieldgen': case 'core': case 'target': case 'cage': {
        const own = slot >= 0 && p.team === w.s.players[slot].team;
        const dmg = Math.round(b.dmg * mul * (0.2 + 0.8 * k) * (own ? 0.35 : 1));
        if (dmg > 0) { p.hp = Math.max(0, p.hp - dmg); if (p.hp === 0) p.slot = slot; w.emit('propHurt', { id: p.id, x: p.x, y: p.y + p.r, dmg, k: p.k }); }
        break;
      }
    }
  }
}

function breakProp(w: World, p: Prop): void {
  const slot = p.slot;
  switch (p.k) {
    case 'barrel': explode(w, p.x, p.y, { r: 7.4, dmg: 36, kb: 28, fx: 'big' }, slot, 'barrel'); break;
    case 'oil': explode(w, p.x, p.y, { r: 3.6, dmg: 14, kb: 12, fx: 'fire', fire: 18 }, slot, 'barrel'); break;
    case 'mine': explode(w, p.x, p.y, { r: 5, dmg: 30, kb: 26 }, slot, 'mine'); break;
    case 'tnt': explode(w, p.x, p.y, { r: 11.5, dmg: 58, kb: 38, fx: 'nuke' }, slot, 'timebomb'); break;
    case 'crate': explode(w, p.x, p.y, { r: 2.4, dmg: 6, kb: 8, fx: 'pop' }, slot, 'crate'); w.emit('crateLost', { x: p.x, y: p.y }); break;
    case 'gen': case 'shieldgen': case 'core': explode(w, p.x, p.y, { r: 7, dmg: 18, kb: 22, fx: 'big' }, slot, 'wreck'); break;
    case 'sentry': explode(w, p.x, p.y, { r: 2.2, dmg: 5, kb: 6, fx: 'pop' }, slot, 'wreck'); break;
    case 'portal': w.emit('portalGone', { x: p.x, y: p.y }); break;
    default: w.emit('broke', { x: p.x, y: p.y, k: p.k });
  }
  if (p.k === 'oil') splashFire(w, p.x, p.y, 4, slot, 18);
  MODES[w.s.cfg.mode].propBroken?.(w, p);
}

const twin = (w: World, p: Prop): Prop | undefined => w.s.props.find(q => q.id === p.n && q.hp > 0);
export function portalShell(w: World, s: Shell): void {
  if (s.pc > 0) return;
  for (const p of w.s.props) {
    if (p.k !== 'portal' || hypot(p.x - s.x, p.y - s.y) > p.r) continue;
    const q = twin(w, p);
    if (!q) continue;
    w.emit('portal', { x: p.x, y: p.y, x1: q.x, y1: q.y });
    s.x = q.x + (s.x - p.x) * 0.4; s.y = q.y + (s.y - p.y) * 0.4; s.pc = 16;
    return;
  }
}
export function portalJump(w: World, t: Tank): void {
  for (const p of w.s.props) {
    if (p.k !== 'portal' || hypot(p.x - t.x, p.y - t.y) > p.r + 0.4) continue;
    const q = twin(w, p);
    if (!q) continue;
    const { vx, vy } = t;
    w.emit('portal', { x: p.x, y: p.y, x1: q.x, y1: q.y });
    place(w, t, q.x, q.y);
    t.vx = vx; t.vy = Math.max(vy, 2); t.pc = 50;
    return;
  }
}

/** Sentry buddies take a shot after their owner's turn. */
export function sentriesFire(w: World, slot: number): void {
  const s = w.s;
  const team = s.players[slot].team;
  let k = 0;
  for (const p of s.props) {
    if (p.k !== 'sentry' || p.slot !== slot || p.hp <= 0) continue;
    let best: Tank | null = null, bd = 85;
    for (const t of s.tanks) {
      if (t.dead || t.hp <= 0 || t.team === team) continue;
      const dx = t.x - p.x, dy = t.y - p.y - 1, d = hypot(dx, dy);
      if (d >= bd) continue;
      const block = w.t.ray(p.x, p.y + 1, dx / d, dy / d, d - t.r);
      if (block >= 0) continue;
      bd = d; best = t;
    }
    if (!best) continue;
    const v = VMAX * 1.6 * Math.sqrt(s.grav);
    const time = bd / v;
    const a = atan2(best.y - p.y - 1 + 0.5 * w.g * 0.12 * time * time, best.x - p.x);
    p.a = a / DEG;
    const dx = (best.x - p.x) / bd, dy = (best.y - p.y - 1) / bd;
    const sh = makeShell(w, 'e_bolt', 'sentry', -1, slot, p.x + dx * 2, p.y + 1 + dy * 2, dx * v, dy * v + 0.5 * w.g * 0.12 * time, 0.65);
    s.queue.push({ t: s.tick + 10 + k * 12, k: 'shell', s: sh });
    w.emit('sentry', { id: p.id, x: p.x, y: p.y });
    k++;
  }
}
