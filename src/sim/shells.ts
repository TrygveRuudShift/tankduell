/** Projectiles. Plain ones follow their ShellSpec; special ones add a behaviour from BRAINS. */
import { angDiff, atan2, clamp, cos, hypot, lerp, sign, sin, TAU } from '../core/dmath.ts';
import { SHELLS, WEAPONS, type ShellSpec } from '../data/weapons.ts';
import { UNITS } from '../data/units.ts';
import { addFlame, explode, hurt, touches, zap } from './combat.ts';
import { MODES } from './modes.ts';
import { addProp, portalShell, spawnCrate } from './props.ts';
import { HELD, place } from './tanks.ts';
import { MAT, type Hit } from './terrain.ts';
import type { Prop, Shell, Tank } from './types.ts';
import { DT, WIND_K, type World } from './world.ts';

const H: Hit = { pen: 0, nx: 0, ny: 0, mat: 0 };

/** What a behaviour tells the main loop: go on with normal physics, skip it, or remove the shell. */
const GO = 0, SKIP = 1, DEAD = 2;
interface Brain {
  tick?(w: World, s: Shell, sp: ShellSpec): number;
  /** Contact with ground (tank null) or a tank. */
  hit?(w: World, s: Shell, sp: ShellSpec, tank: Tank | null): number;
}

export function makeShell(w: World, k: string, weapon: string, own: number, slot: number, x: number, y: number, vx: number, vy: number, mul = 1, rad = 1): Shell {
  const sp = SHELLS[k];
  return {
    id: w.id(), k, w: weapon, own, slot, x, y, vx, vy, age: 0, t: sp.fuse ?? 0, st: 0, n: 0, d: vx < 0 ? -1 : 1, tgt: -1,
    mul, rad, sx: x, sy: y, hitIds: [], b: sp.bounces ?? 0, pc: 0, eagle: false,
  };
}
const spawn = (w: World, from: Shell, k: string, x: number, y: number, vx: number, vy: number): Shell => {
  const s = makeShell(w, k, from.w, from.own, from.slot, x, y, vx, vy, from.mul, from.rad);
  s.age = 20;
  w.s.shells.push(s);
  return s;
};

export function stepShells(w: World): void {
  const list = w.s.shells;
  if (!list.length) return;
  const count = list.length;
  const dead = new Set<number>();
  for (let i = 0; i < count; i++) {
    let alive = stepShell(w, list[i]);
    // Way above the map there is nothing to see, so feather-light shots hurry back down.
    for (let k = 0; k < 2 && alive && list[i].y > w.t.h + 60; k++) alive = stepShell(w, list[i]);
    if (!alive) dead.add(list[i].id);
  }
  if (dead.size) w.s.shells = w.s.shells.filter(s => !dead.has(s.id));
}

function detonate(w: World, s: Shell, sp: ShellSpec): boolean {
  if (sp.boom) explode(w, s.x, s.y, sp.boom, s.slot, s.w, s.mul, s.rad);
  if (sp.split && sp.split.at === 'end') burst(w, s, sp);
  noteRange(w, s);
  return false;
}
/** Longest-shot stat: distance from muzzle to impact. */
function noteRange(w: World, s: Shell): void {
  if (s.slot < 0) return;
  const st = w.s.players[s.slot].stats;
  const d = Math.round(hypot(s.x - s.sx, s.y - s.sy));
  if (d > st.longest && w.s.tanks.some(t => !t.dead && t.team !== w.s.players[s.slot].team && hypot(t.x - s.x, t.y - s.y) < t.r + 7)) st.longest = d;
}
function burst(w: World, s: Shell, sp: ShellSpec): void {
  const c = sp.split!;
  for (let i = 0; i < c.n; i++) {
    if (c.fan === 2) {
      const a = (i / c.n) * TAU + 0.2;
      spawn(w, s, c.k, s.x, s.y, s.vx * 0.35 + cos(a) * c.speed, sin(a) * c.speed + c.up);
    } else {
      const u = c.n > 1 ? (i / (c.n - 1)) * 2 - 1 : 0;
      spawn(w, s, c.k, s.x, s.y + 0.8, u * c.speed + w.range(-1.5, 1.5), c.up * (1 - 0.45 * u * u) * w.range(0.85, 1.1));
    }
  }
  w.emit('burst', { x: s.x, y: s.y, k: s.k });
}

/** The player pressed the trigger while a remote-controlled shell is live. */
export function triggerShells(w: World, t: Tank): void {
  const gone = new Set<number>();
  for (const s of [...w.s.shells]) {
    if (s.own !== t.id || !WEAPONS[s.w]?.trigger || s.age < 8) continue;
    const sp = SHELLS[s.k];
    if (sp.split?.at === 'apex') { burst(w, s, sp); gone.add(s.id); }
    else if (s.k === 'chick' || s.k === 'drill' || s.k === 'roller' || s.k === 'snow') { blow(w, s, sp); gone.add(s.id); }
  }
  w.s.shells = w.s.shells.filter(s => !gone.has(s.id));
}
function blow(w: World, s: Shell, sp: ShellSpec): void {
  if (s.k === 'snow') { snowBoom(w, s); return; }
  detonate(w, s, sp);
}

function stepShell(w: World, s: Shell): boolean {
  const sp = SHELLS[s.k];
  s.age++;
  if (s.pc > 0) s.pc--;
  const brain = sp.brain ? BRAINS[sp.brain] : undefined;
  if (brain?.tick) {
    const r = brain.tick(w, s, sp);
    if (r === DEAD) return false;
    if (r === SKIP) return true;
  }
  if (s.t > 0 && --s.t === 0) return detonate(w, s, sp);
  if (sp.life && s.age > sp.life) return sp.boom ? detonate(w, s, sp) : false;

  s.vy -= w.g * (sp.g ?? 1) * DT;
  if (!s.eagle) s.vx += w.s.wind * WIND_K * (sp.wind ?? 1) * DT;
  if (sp.split?.at === 'apex' && s.vy <= 0 && s.age > 12) { burst(w, s, sp); return false; }

  const v = hypot(s.vx, s.vy);
  const n = clamp(Math.ceil((v * DT) / 0.45), 1, 14);
  for (let i = 0; i < n; i++) {
    s.x += (s.vx * DT) / n;
    s.y += (s.vy * DT) / n;
    if (s.y < w.s.waterY) return wet(w, s, sp);
    if (s.x < -90 || s.x > w.t.w + 90 || s.y > 1200) return false;
    portalShell(w, s);
    if (bumpers(w, s, sp)) break;

    if (sp.tank !== 'pass') {
      const t = tankAt(w, s, sp.r);
      if (t) {
        if (sp.tank === 'brain') { const r = brain!.hit!(w, s, sp, t); if (r === DEAD) return false; if (r === SKIP) return true; }
        else if (sp.tank === 'bounce') bounceOffTank(s, t, sp);
        else return detonate(w, s, sp);
      }
    }
    const prop = propAt(w, s, sp.r);
    if (prop && sp.hit !== 'pass') {
      if (sp.hit === 'boom' || !sp.hit) return detonate(w, s, sp);
      if (sp.hit === 'brain' && sp.boom && sp.brain !== 'moose' && sp.brain !== 'slam') return detonate(w, s, sp);
    }

    switch (sp.hit ?? 'boom') {
      case 'boom': {
        const l = hypot(s.vx, s.vy) || 1;
        if (!w.t.solid(s.x + (s.vx / l) * sp.r, s.y + (s.vy / l) * sp.r) && !w.t.solid(s.x, s.y)) break;
        const free = (w.has('bouncy') || (s.slot >= 0 && w.s.players[s.slot].mods.bounce > 0) ? 1 : 0) + (w.t.matAt(s.x + (s.vx / l) * sp.r, s.y + (s.vy / l) * sp.r) === MAT.JELLY ? 1 : 0);
        if (s.n < free) { s.n++; reflect(w, s, sp.r, 0.78, 0.98); w.emit('boing', { x: s.x, y: s.y }); break; }
        return detonate(w, s, sp);
      }
      case 'bounce': {
        if (!w.t.circle(s.x, s.y, sp.r, H)) break;
        const hard = -(s.vx * H.nx + s.vy * H.ny);
        reflect(w, s, sp.r, sp.e ?? 0.6, sp.f ?? 0.95);
        if (hard > 4) {
          w.emit('bounce', { x: s.x, y: s.y, k: s.k, v: hard });
          if (sp.each) { explode(w, s.x, s.y, sp.each, s.slot, s.w, s.mul, s.rad); s.vy = Math.max(s.vy, 17); }
          if (--s.b < 0) return detonate(w, s, sp);
        }
        break;
      }
      case 'roll': {
        const r = sp.r * (s.k === 'snow' ? s.rad : 1);
        if (!w.t.circle(s.x, s.y, r, H)) break;
        if (s.st === 0) { s.st = 1; s.n = 0; w.emit('bounce', { x: s.x, y: s.y, k: s.k, v: 12 }); }
        reflect(w, s, r, 0.12, 0.997);
        break;
      }
      case 'brain': {
        const l = hypot(s.vx, s.vy) || 1;
        const touch = s.k === 'chick' ? w.t.circle(s.x, s.y, sp.r, H) : w.t.solid(s.x + (s.vx / l) * sp.r * 0.8, s.y + (s.vy / l) * sp.r * 0.8) || w.t.solid(s.x, s.y);
        if (!touch) break;
        const r = brain!.hit!(w, s, sp, null);
        if (r === DEAD) return false;
        if (r === SKIP) return true;
        break;
      }
      case 'drill':
        if (s.st === 0 && w.t.solid(s.x, s.y)) { s.st = 1; s.n = 0; const l = hypot(s.vx, s.vy) || 1; s.vx /= l; s.vy /= l; w.emit('dig', { x: s.x, y: s.y }); return true; }
        break;
    }
  }
  if (sp.hit === 'roll' && s.st === 1) {
    // Out of puff: a rolling shell that has nearly stopped goes off.
    if (hypot(s.vx, s.vy) < 2.2) s.n++; else s.n = Math.max(0, s.n - 1);
    if (s.n > 34 || s.age > 60 * 9) { blow(w, s, sp); return false; }
  }
  return true;
}

export function reflect(w: World, s: { x: number; y: number; vx: number; vy: number }, r: number, e: number, f: number): void {
  if (!w.t.circle(s.x, s.y, r, H)) { w.t.normal(s.x, s.y, N); H.nx = N.x; H.ny = N.y; H.pen = 0.2; }
  s.x += H.nx * H.pen;
  s.y += H.ny * H.pen;
  const vn = s.vx * H.nx + s.vy * H.ny;
  if (vn < 0) {
    const tx = s.vx - vn * H.nx, ty = s.vy - vn * H.ny;
    const k = -vn < 2 ? 0 : e;
    s.vx = tx * f - vn * k * H.nx;
    s.vy = ty * f - vn * k * H.ny;
  }
}
const N = { x: 0, y: 0 };

function wet(w: World, s: Shell, sp: ShellSpec): boolean {
  w.emit('splash', { x: s.x, y: w.s.waterY, v: sp.r + 0.5 });
  if (sp.brain === 'golf') return golfWet(w, s);
  if (sp.brain === 'slam') { release(w, s); return false; }
  if (sp.wet === 'boom') return detonate(w, s, sp);
  return false;
}
function tankAt(w: World, s: Shell, r: number): Tank | null {
  for (const t of w.s.tanks) {
    if (t.dead || t.st === HELD) continue;
    if (t.id === s.own && s.age < 14) continue;
    if (touches(t, s.x, s.y, r)) return t;
  }
  return null;
}
function propAt(w: World, s: Shell, r: number): Prop | null {
  for (const p of w.s.props) {
    if (p.hp <= 0 || !SOLID_PROPS.has(p.k)) continue;
    const dx = p.x - s.x, dy = p.y - s.y, rr = p.r + r;
    if (dx * dx + dy * dy < rr * rr) return p;
  }
  return null;
}
const SOLID_PROPS = new Set(['barrel', 'oil', 'crate', 'sentry', 'gen', 'shieldgen', 'tnt', 'target', 'core', 'cage', 'ball']);
function bumpers(w: World, s: Shell, sp: ShellSpec): boolean {
  for (const p of w.s.props) {
    if (p.k !== 'bumper') continue;
    const dx = s.x - p.x, dy = s.y - p.y, d = hypot(dx, dy), rr = p.r + sp.r;
    if (d >= rr || d === 0) continue;
    const nx = dx / d, ny = dy / d, vn = s.vx * nx + s.vy * ny;
    s.x = p.x + nx * (rr + 0.05); s.y = p.y + ny * (rr + 0.05);
    if (vn < 0) { s.vx -= 2.05 * vn * nx; s.vy -= 2.05 * vn * ny; }
    p.st = 12;
    w.emit('bumper', { x: p.x, y: p.y, id: p.id });
    return true;
  }
  return false;
}
function bounceOffTank(s: Shell, t: Tank, sp: ShellSpec): void {
  const dx = s.x - t.x, dy = s.y - t.y, d = hypot(dx, dy) || 1, nx = dx / d, ny = dy / d;
  s.x = t.x + nx * (t.r + sp.r + 0.02); s.y = t.y + ny * (t.r + sp.r + 0.02);
  const vn = s.vx * nx + s.vy * ny;
  if (vn < 0) { s.vx -= 1.45 * vn * nx; s.vy -= 1.45 * vn * ny; }
}

function enemiesOf(w: World, s: Shell): Tank[] {
  const team = s.slot >= 0 ? w.s.players[s.slot].team : (w.tank(s.own)?.team ?? 1);
  return w.s.tanks.filter(t => !t.dead && t.hp > 0 && t.team !== team && t.st !== HELD);
}
function nearest(list: Tank[], x: number, y: number): Tank | null {
  let best: Tank | null = null, bd = 1e9;
  for (const t of list) { const d = hypot(t.x - x, t.y - y); if (d < bd) { bd = d; best = t; } }
  return best;
}
function release(w: World, s: Shell): void {
  const t = w.tank(s.own);
  if (t && t.st === HELD) { t.st = 0; place(w, t, s.x, s.y); }
}
function snowBoom(w: World, s: Shell): void {
  const z = s.rad;
  explode(w, s.x, s.y, { r: 2.2 + z * 1.7, dmg: 14 + z * 11, kb: 12 + z * 8, fx: 'frost' }, s.slot, s.w, s.mul, 1);
}

function golfWet(w: World, s: Shell): boolean {
  const t = w.tank(s.own);
  if (t) { t.st = 0; place(w, t, s.sx, s.sy); w.s.players[t.slot].score++; w.emit('penalty', { id: t.id }); }
  return false;
}

const BRAINS: Record<string, Brain> = {
  drill: {
    tick(w, s, sp) {
      if (s.st !== 1) return GO;
      const v = 25 * DT;
      s.x += s.vx * v; s.y += s.vy * v;
      s.n += v;
      if (s.age % 2 === 0) w.t.carve(s.x, s.y, 1.5);
      if (s.age % 5 === 0) w.emit('dig', { x: s.x, y: s.y });
      if (s.y < w.s.waterY) return DEAD;
      const ahead = w.t.solid(s.x + s.vx * 2.2, s.y + s.vy * 2.2);
      if (tankAt(w, s, sp.r + 0.3) || s.n > 30) { detonate(w, s, sp); return DEAD; }
      if (!ahead && s.n > 3) { s.st = 2; s.vx *= 34; s.vy *= 34; s.n = 0; }
      return SKIP;
    },
  },
  homing: {
    tick(w, s) {
      if (s.age < 32 || s.st === 9) return GO;
      if (s.tgt < 0 || s.age % 30 === 0) { const t = nearest(enemiesOf(w, s), s.x + s.vx * 0.5, s.y + s.vy * 0.3); s.tgt = t ? t.id : -1; if (s.st === 0) { s.st = 1; w.emit('lock', { x: s.x, y: s.y, id: s.tgt }); } }
      const t = w.tank(s.tgt);
      if (!t) return GO;
      const slow = s.k === 'e_plasma';
      const want = atan2(t.y - s.y, t.x - s.x), have = atan2(s.vy, s.vx);
      const turn = clamp(angDiff(have, want), slow ? -0.03 : -0.062, slow ? 0.03 : 0.062);
      const v = slow ? 22 : lerp(hypot(s.vx, s.vy), 46, 0.06);
      s.vx = cos(have + turn) * v;
      s.vy = sin(have + turn) * v + (slow ? 0 : w.g * DT);
      if (s.age > 330) s.st = 9;
      return GO;
    },
  },
  boomer: {
    tick(w, s) { if (s.age > 10) s.vx -= s.d * 46 * DT * (0.6 + 0.4 * w.s.grav); return GO; },
  },
  mud: {
    hit(w, s, _sp, tank) {
      const r = 6.4 * s.rad;
      w.t.fill(s.x, s.y + 1.2, r, MAT.MUD);
      for (const t of w.s.tanks) if (!t.dead && hypot(t.x - s.x, t.y - s.y) < r + 5) w.t.carve(t.x, t.y, t.r + 0.3);
      if (tank) hurt(w, tank, 8 * s.mul, s.slot, s.w, 'mud');
      w.emit('mud', { x: s.x, y: s.y, r });
      return DEAD;
    },
  },
  hole: {
    hit(w, s) { s.st = 1; s.t = 175; s.vx = 0; s.vy = 0; w.emit('holeOpen', { x: s.x, y: s.y, id: s.id }); return SKIP; },
    tick(w, s, sp) {
      if (s.st !== 1) return GO;
      s.n++;
      const R = 24 * s.rad;
      for (const t of w.s.tanks) {
        if (t.dead || t.st === HELD || (UNITS[t.unit]?.kbRes ?? 0) >= 1) continue;
        const dx = s.x - t.x, dy = s.y - t.y, d = hypot(dx, dy);
        if (d > R || d < 0.4) continue;
        const pull = 64 * (1 - d / R) * (1 - (t.slot >= 0 ? w.s.players[t.slot].mods.kbRes : 0) * 0.5);
        if (pull > 17 || !t.ground) {
          t.ground = false;
          t.vx = (t.vx + (dx / d) * pull * DT * 1.7) * 0.985;
          t.vy = (t.vy + (dy / d) * pull * DT * 1.7 + w.g * DT * 0.7) * 0.985;
          t.hitBy = s.slot;
        }
      }
      for (const p of w.s.props) {
        if (p.fixed) continue;
        const dx = s.x - p.x, dy = s.y - p.y, d = hypot(dx, dy);
        if (d < R && d > 0.4) { p.vx += (dx / d) * 60 * (1 - d / R) * DT; p.vy += ((dy / d) * 60 * (1 - d / R) + w.g * 0.8) * DT; p.rest = 0; }
      }
      if (s.n % 9 === 0) w.t.carve(s.x, s.y, lerp(1, 5, s.n / 175) * s.rad);
      if (--s.t <= 0) { detonate(w, s, sp); return DEAD; }
      return SKIP;
    },
  },
  orbital: {
    tick(w, s) {
      if (s.age === 1) w.emit('beamWarn', { x: s.x, y: s.y });
      if (s.age < 55) return SKIP;
      const k = (s.age - 55) / 110;
      if (k > 1) return DEAD;
      const x = s.x + lerp(-7.5, 7.5, k) * s.d;
      let y = w.t.floor(x, w.t.h - 0.6);
      if (y < w.s.waterY) y = w.s.waterY;
      s.vx = x; s.vy = y;                       // read by the view
      if (s.age % 3 === 0 && y > w.s.waterY) w.t.carve(x, y - 0.3, 1.7 * s.rad);
      if (s.age % 7 === 0) {
        for (const t of w.s.tanks) if (!t.dead && Math.abs(t.x - x) < t.r + 1.5 && t.y > y - 4) hurt(w, t, 5 * s.mul, s.slot, s.w, 'beam');
        for (const p of w.s.props) if (Math.abs(p.x - x) < p.r + 1.4 && p.y > y - 4) p.hp -= 6;
      }
      if (s.age === 56) w.emit('beamOn', { x, y });
      return SKIP;
    },
  },
  acid: {
    hit(w, s, sp) {
      detonate(w, s, sp);
      w.s.clouds.push({ id: w.id(), k: 'acid', x: s.x, y: s.y + 1.5, r: 8 * s.rad, t: 3, slot: s.slot });
      for (let i = 0; i < 9; i++) w.s.queue.push({ t: w.s.tick + 8 + i * 9, k: 'boom', x: s.x + w.range(-6, 6), y: s.y + w.range(-5, 1), spec: 'fizz', slot: s.slot, w: s.w, mul: 0, rad: 1 });
      return DEAD;
    },
  },
  chick: {
    hit(w, s) {
      s.x += H.nx * H.pen; s.y += H.ny * H.pen;
      if (s.st === 0) { s.st = 1; s.t = 390; w.emit('cluck', { x: s.x, y: s.y }); }
      const vn = s.vx * H.nx + s.vy * H.ny;
      if (vn < 0) { s.vx -= vn * H.nx; s.vy -= vn * H.ny; }
      if (H.ny > 0.35) {
        // On its feet: run, and hop when something is in the way.
        s.n = 5;
        s.vx = s.d * 12.5;
        const wall = w.t.sample(s.x + s.d * 1.7, s.y + 0.7) > 0;
        const gap = !w.t.solid(s.x + s.d * 2.2, s.y - 2.6);
        if ((wall || gap) && s.b <= 0) { s.vy = wall ? 17 : 12; s.b = 26; w.emit('hopc', { x: s.x, y: s.y }); }
        else if (s.vy < 0) s.vy = Math.min(4, H.nx * -s.d * 8);
      } else if (Math.abs(H.nx) > 0.8 && s.vy < 1) s.d = -s.d;
      return GO;
    },
    tick(w, s) {
      if (s.b > 0) s.b--;
      if (s.st === 1 && s.age % 40 === 0) w.emit('cluck', { x: s.x, y: s.y });
      return GO;
    },
  },
  pinata: {
    hit(w, s, sp) {
      detonate(w, s, sp);
      for (let i = 0; i < 9; i++) spawn(w, s, 'candy', s.x, s.y + 1, w.range(-15, 15), w.range(12, 27));
      const c = spawnCrate(w, s.x, s.y + 2, w.chance(0.5) ? 'hp' : '');
      c.vx = w.range(-7, 7); c.vy = 20; c.chute = false;
      return DEAD;
    },
  },
  quake: {
    tick(w, s) {
      if (s.age % 38 === 12) {
        w.emit('quake', { x: s.x, y: s.y });
        for (const t of w.s.tanks) {
          if (t.dead || t.id === s.own || !t.ground || t.fly || (UNITS[t.unit]?.kbRes ?? 0) >= 1) continue;
          hurt(w, t, 8 * s.mul, s.slot, s.w, 'quake');
          t.ground = false; t.air = 0; t.vy = w.range(10, 15); t.vx = w.range(-9, 9);
        }
        for (const p of w.s.props) if (!p.fixed && p.ground) { p.vy = w.range(6, 12); p.vx = w.range(-6, 6); p.rest = 0; }
        for (let i = 0; i < 8; i++) {
          const x = w.range(8, w.t.w - 8), y = w.t.floor(x, w.t.h - 1);
          if (y > w.s.waterY) { w.t.carve(x, y, w.range(1.2, 2.4)); w.emit('crumble', { x, y }); }
        }
      }
      return s.age > 100 ? DEAD : SKIP;
    },
  },
  mines: {
    hit(w, s) {
      for (let i = 0; i < 5; i++) { const m = addProp(w, 'mine', s.x, s.y + 1.2, s.slot); m.vx = (i - 2) * 6 + w.range(-2, 2); m.vy = w.range(12, 20); m.t = 100; }
      w.emit('burst', { x: s.x, y: s.y, k: 'mines' });
      return DEAD;
    },
  },
  timebomb: {
    hit(w, s) {
      const b = addProp(w, 'tnt', s.x, s.y + 0.6, s.slot);
      b.vx = s.vx * 0.15; b.vy = 2; b.t = 2; b.v = 'time';
      w.emit('armed', { x: s.x, y: s.y });
      return DEAD;
    },
  },
  swap: {
    hit(w, s, _sp, tank) {
      const own = w.tank(s.own);
      const t = tank && tank.id !== s.own ? tank : nearest(w.s.tanks.filter(k => !k.dead && k.id !== s.own && hypot(k.x - s.x, k.y - s.y) < 9), s.x, s.y);
      if (own && t && !own.dead && !UNITS[t.unit]?.boss) swapTanks(w, own, t); else w.emit('fizzle', { x: s.x, y: s.y });
      return DEAD;
    },
  },
  warp: {
    hit(w, s) {
      const own = w.tank(s.own);
      if (own && !own.dead) { w.emit('warp', { x: own.x, y: own.y, x1: s.x, y1: s.y }); place(w, own, s.x, s.y + 1); }
      return DEAD;
    },
  },
  snow: {
    tick(w, s) {
      if (s.st !== 1) return GO;
      s.rad = Math.min(3.3, s.rad + hypot(s.vx, s.vy) * DT * 0.05);
      const t = tankAt(w, s, SHELLS.snow.r * s.rad);
      if (t) { snowBoom(w, s); return DEAD; }
      return GO;
    },
  },
  volcano: {
    hit(w, s) { s.st = 1; s.t = 170; s.vx = 0; s.vy = 0; w.t.fill(s.x, s.y - 0.4, 2.2, MAT.ROCK); s.y += 1.6; w.emit('erupt', { x: s.x, y: s.y }); return SKIP; },
    tick(w, s, sp) {
      if (s.st !== 1) return GO;
      if (s.t % 9 === 0 && s.t < 150) { const lift = Math.sqrt(w.s.grav), l = spawn(w, s, 'lava', s.x, s.y + 1.4, w.range(-13, 13) * lift, w.range(20, 34) * lift); l.age = 0; w.emit('spit', { x: s.x, y: s.y }); }
      if (--s.t <= 0) { detonate(w, s, sp); return DEAD; }
      return SKIP;
    },
  },
  disco: {
    tick(w, s, sp) {
      if (s.st === 0) {
        if (s.t !== 1) return GO;
        s.st = 1; s.t = 0; s.n = 0; s.vx = 0; s.vy = 0;
        w.emit('disco', { x: s.x, y: s.y, id: s.id });
        return SKIP;
      }
      s.n++;
      if (s.n < 46) s.y += 0.09;
      if (s.n >= 46 && s.n % 13 === 0) {
        const base = s.n * 0.041;
        for (let i = 0; i < 4; i++) {
          const a = base + (i * TAU) / 4, dx = cos(a), dy = sin(a);
          let len = 46;
          let hit: Tank | null = null;
          for (let d = 1.6; d < 46; d += 0.6) {
            const x = s.x + dx * d, y = s.y + dy * d;
            if (w.t.solid(x, y)) { len = d; break; }
            hit = w.s.tanks.find(t => !t.dead && touches(t, x, y, 0.3)) ?? null;
            if (hit) { len = d; break; }
          }
          w.emit('ray', { x0: s.x, y0: s.y, x1: s.x + dx * len, y1: s.y + dy * len, c: i });
          if (hit) hurt(w, hit, 9 * s.mul, s.slot, s.w, 'beam');
          else if (len < 46) w.t.carve(s.x + dx * len, s.y + dy * len, 1.5);
        }
      }
      if (s.n > 46 + 13 * 8) { detonate(w, s, sp); return DEAD; }
      return SKIP;
    },
  },
  ufo: {
    tick(w, s) {
      const t = w.tank(s.tgt);
      if (s.st === 3) { s.y += 0.7; s.x += s.d * 0.4; return s.age > s.n + 60 ? DEAD : SKIP; }
      if (!t || t.dead) { s.st = 3; s.n = s.age; return SKIP; }
      if (s.st === 0) {
        s.x = lerp(s.x, t.x, 0.09); s.y = lerp(s.y, t.y + 15, 0.09);
        if (s.age > 58) { s.st = 1; s.n = 0; w.emit('abduct', { x: t.x, y: t.y, id: t.id }); }
        return SKIP;
      }
      t.ground = false; t.vx = 0; t.vy = 0; t.hitBy = s.slot; t.mv = 0; t.air = 0;
      if (s.st === 1) {
        t.y += 0.36; s.y += 0.36; s.x = lerp(s.x, t.x, 0.2); s.n += 0.36;
        w.t.circle(t.x, t.y, t.r, H);
        if (H.pen > 0) w.t.carve(t.x, t.y + 1, t.r + 0.8);
        if (s.n > 34) { s.st = 2; s.n = 0; }
        return SKIP;
      }
      s.n++;
      t.x = clamp(t.x + s.d * 0.42, 1, w.t.w - 1); s.x = t.x; s.y = t.y + 15;
      if (s.n > 66 || t.x <= 1.1 || t.x >= w.t.w - 1.1) { s.st = 3; s.n = s.age; t.vy = -6; w.emit('drop', { x: t.x, y: t.y }); }
      return SKIP;
    },
  },
  hive: {
    hit(w, s, sp) {
      detonate(w, s, sp);
      for (let i = 0; i < 10; i++) { const b = spawn(w, s, 'bee', s.x, s.y + 1.5, w.range(-14, 14), w.range(6, 20)); b.n = w.int(0, 999); }
      w.emit('buzz', { x: s.x, y: s.y });
      return DEAD;
    },
  },
  bee: {
    tick(w, s) {
      if (s.tgt < 0 || s.age % 45 === 0) { const foes = enemiesOf(w, s); const t = nearest(foes, s.x, s.y); s.tgt = t && hypot(t.x - s.x, t.y - s.y) < 70 ? t.id : -1; }
      const t = w.tank(s.tgt);
      if (t && !t.dead) {
        const dx = t.x - s.x, dy = t.y + 1 - s.y, d = hypot(dx, dy) || 1;
        const k = (s.age + s.n) * 0.13;
        s.vx = lerp(s.vx, (dx / d) * 27 + cos(k) * 9, 0.08);
        s.vy = lerp(s.vy, (dy / d) * 27 + sin(k * 1.3) * 9, 0.08);
      } else { s.vy = lerp(s.vy, 6, 0.05); s.vx *= 0.98; }
      return GO;
    },
    hit(w, s, _sp, tank) {
      if (!tank || (s.slot >= 0 && tank.slot === s.slot)) return GO;
      hurt(w, tank, 4.4 * s.mul, s.slot, s.w, 'sting');
      if (tank.ground && !tank.fly) { tank.ground = false; tank.vy = 4; tank.vx = sign(s.vx) * 3; tank.air = 0; }
      w.emit('sting', { x: s.x, y: s.y });
      return DEAD;
    },
  },
  twister: {
    hit(w, s) { s.st = 1; s.t = 0; s.n = 0; s.vx = 0; s.vy = 0; w.emit('twist', { x: s.x, y: s.y, id: s.id }); return SKIP; },
    tick(w, s) {
      if (s.st !== 1) return GO;
      s.n++;
      s.x += s.d * 13 * DT;
      const f = w.t.floor(s.x, s.y + 7);
      const y = f < w.s.waterY ? w.s.waterY : f;
      s.y = lerp(s.y, y, 0.18);
      for (const t of w.s.tanks) {
        if (t.dead || t.st === HELD || (UNITS[t.unit]?.kbRes ?? 0) >= 0.9) continue;
        const dx = s.x - t.x, dy = t.y - s.y;
        if (Math.abs(dx) > 5 || dy < -4 || dy > 24) continue;
        t.ground = false; t.air = 0; t.hitBy = s.slot;
        t.vy = Math.min(18, t.vy + (w.g + 44) * DT);
        t.vx = clamp(t.vx + dx * 9 * DT + s.d * 9 * DT, -20, 20);
        if (s.n % 20 === 0) hurt(w, t, 3 * s.mul, s.slot, s.w, 'wind');
      }
      for (const p of w.s.props) if (!p.fixed && Math.abs(p.x - s.x) < 5 && p.y > s.y - 4 && p.y < s.y + 22) { p.vy = Math.min(16, p.vy + (w.g + 40) * DT); p.vx += (s.x - p.x) * 6 * DT; p.rest = 0; }
      for (const o of w.s.shells) if (o !== s && o.st === 0 && Math.abs(o.x - s.x) < 5 && o.y > s.y && o.y < s.y + 26) o.vy += 90 * DT;
      return s.n > 60 * 5 || s.x < 0 || s.x > w.t.w ? DEAD : SKIP;
    },
  },
  moose: {
    hit(w, s, sp) {
      explode(w, s.x, s.y - 1, sp.boom!, s.slot, s.w, s.mul, s.rad);
      w.emit('stamp', { x: s.x, y: s.y, n: s.n });
      if (++s.n >= 3) return DEAD;
      s.vy = 21; s.vx = 0; s.y += 1;
      return SKIP;
    },
  },
  saw: {
    hit(w, s, _sp, tank) {
      if (tank) {
        if (s.hitIds.includes(tank.id) || tank.id === s.own) return GO;
        s.hitIds.push(tank.id);
        explode(w, s.x, s.y, { r: 0, dmg: 32, dr: 3.4, kb: 26, fx: 'spark', noDig: true }, s.slot, s.w, s.mul, 1, s.own);
        return GO;
      }
      if (s.st === 0) { s.st = 1; s.n = 0; s.vx = 0; s.vy = 0; w.emit('sawOn', { x: s.x, y: s.y, id: s.id }); }
      return SKIP;
    },
    tick(w, s, sp) {
      if (s.st !== 1) return GO;
      s.n++;
      // Hug the surface: step along the tangent, then slide back to the contour.
      w.t.normal(s.x, s.y, N);
      const tx = N.y * s.d, ty = -N.x * s.d;
      s.x += tx * 26 * DT; s.y += ty * 26 * DT;
      for (let k = 0; k < 6; k++) {
        const v = w.t.sample(s.x, s.y);
        w.t.normal(s.x, s.y, N);
        const step = v <= -127 ? -0.5 : clamp(v / 48, -0.5, 0.5) * 0.8;
        s.x += N.x * step; s.y += N.y * step;
      }
      if (s.n % 5 === 0) { w.t.carve(s.x - N.x * 0.1, s.y - N.y * 0.1, 0.85); w.emit('sawdust', { x: s.x, y: s.y }); }
      const t = tankAt(w, s, sp.r + 0.4);
      if (t && t.id !== s.own && !s.hitIds.includes(t.id)) { s.hitIds.push(t.id); explode(w, s.x, s.y, { r: 0, dmg: 32, dr: 3.4, kb: 26, fx: 'spark', noDig: true }, s.slot, s.w, s.mul, 1, s.own); }
      if (s.y < w.s.waterY || s.n > 60 * 4.4 || s.x < 1 || s.x > w.t.w - 1) { detonate(w, s, sp); return DEAD; }
      return SKIP;
    },
  },
  slam: {
    tick(w, s) { const t = w.tank(s.own); if (t) { t.x = s.x; t.y = s.y; } return s.age < 10 && s.vy > 0 ? moveOnly(w, s) : GO; },
    hit(w, s, sp) {
      release(w, s);
      explode(w, s.x, s.y - 1.4, sp.boom!, s.slot, s.w, s.mul, s.rad, s.own);
      w.emit('stamp', { x: s.x, y: s.y, n: 0 });
      return DEAD;
    },
  },
  golf: {
    tick(w, s, sp) {
      const t = w.tank(s.own);
      if (!t) return DEAD;
      t.x = s.x; t.y = s.y + 0.8;
      const v = hypot(s.vx, s.vy);
      if (MODES.golf.holed?.(w, s, v)) { release(w, s); return DEAD; }
      if (v < 3 && s.age > 20 && w.t.circle(s.x, s.y - 0.15, sp.r, H)) {
        s.n++;
        s.vx *= 0.9; s.vy *= 0.9;
        if (s.n > 16) { release(w, s); w.emit('lie', { x: s.x, y: s.y, id: t.id }); return DEAD; }
      } else if (s.n > 0) s.n--;
      if (s.age > 1200 || s.x < -20 || s.x > w.t.w + 20) { if (s.x < 0 || s.x > w.t.w) return golfWet(w, s) ? GO : DEAD; release(w, s); return DEAD; }
      return GO;
    },
  },
};
function moveOnly(w: World, s: Shell): number {
  s.vy -= w.g * DT; s.x += s.vx * DT; s.y += s.vy * DT;
  return SKIP;
}

export function swapTanks(w: World, a: Tank, b: Tank): void {
  const ax = a.x, ay = a.y;
  w.emit('warp', { x: a.x, y: a.y, x1: b.x, y1: b.y });
  w.emit('warp', { x: b.x, y: b.y, x1: ax, y1: ay });
  place(w, a, b.x, b.y + 0.2);
  place(w, b, ax, ay + 0.2);
  b.hitBy = a.slot;
}
export { addFlame, zap };
