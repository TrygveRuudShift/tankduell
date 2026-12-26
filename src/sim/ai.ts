/**
 * Bots and enemy units. They run inside the simulation on every client, so they only use the world's own
 * random numbers and spread their thinking over ticks by a fixed count, never by elapsed time.
 */
import { clamp, cos, DEG, hypot, sign, sin } from '../core/dmath.ts';
import { CRITTER } from '../data/critters.ts';
import { SHELLS, WEAPONS, type WeaponDef } from '../data/weapons.ts';
import { UNITS } from '../data/units.ts';
import { fire, hasAmmo, launchSpeed, useUlt } from './arms.ts';
import { bossThink } from './bosses.ts';
import { healTank } from './combat.ts';
import { addProp } from './props.ts';
import { HELD, jump, speedOf } from './tanks.ts';
import { putt, trace } from './trace.ts';
import type { Brain, Prop, Tank } from './types.ts';
import { DT, type World } from './world.ts';

export const newBrain = (): Brain => ({
  st: 0, t: 0, i: 0, best: -1e9, w: 'pea', a: 60, p: 50, x: 0, y: 0, mv: 0, until: 0, jump: 0, tries: 0, tgt: -1, miss: 0, cd: 0, phase: 0, n: 0,
});

/** Aim error by bot level: degrees and percent power. */
const ERR = [0, 9, 5, 2.2, 0.5];
/** How fast each level zeroes in on repeated shots at the same target. */
const ZERO = [[1], [1, 0.9, 0.75, 0.65], [1, 0.75, 0.55, 0.4], [1, 0.65, 0.4, 0.28], [1, 0.6, 0.35, 0.25]];
const ANGLES = [22, 32, 42, 50, 58, 66, 74, 81];

const wobble = (w: World): number => (w.rand() + w.rand() + w.rand() - 1.5) / 1.5;

export function foesOf(w: World, t: Tank): Tank[] {
  return w.s.tanks.filter(k => !k.dead && k.hp > 0 && k.team !== t.team && k.st !== HELD);
}

export function runBots(w: World): void {
  const s = w.s;
  if (s.phase !== 'aim' && s.phase !== 'act') return;
  if (s.flags.volley) { for (const id of s.actors) { const t = w.tank(id); if (t?.brain && !t.dead) runPlan(w, t, t.brain); } return; }
  if (s.order[s.ptr] === -1) {
    if (s.phase !== 'act') return;
    s.actors.forEach((id, k) => {
      const t = w.tank(id);
      if (!t || t.dead || t.hp <= 0 || !t.brain || t.brain.st >= 9) return;
      if (UNITS[t.unit]?.boss) bossThink(w, t, t.brain, s.pt - k * 14);
      else unitThink(w, t, t.brain, s.pt - k * 14);
    });
    return;
  }
  const t = w.active();
  if (t && t.slot >= 0 && s.players[t.slot].ai > 0 && t.brain) heroThink(w, t, t.brain);
}

// ------------------------------------------------------------------ aiming

/** Speed needed to hit (dx, dy) at an angle, ignoring wind. Returns -1 when out of reach. */
function neededSpeed(g: number, dx: number, dy: number, aRad: number): number {
  const c = cos(aRad), den = 2 * c * c * (dx * (sin(aRad) / c) - dy);
  if (den <= 0.001) return -1;
  return Math.sqrt((g * dx * dx) / den);
}

/** Expected value of a blast at (x, y) for tank t. */
function value(w: World, t: Tank, x: number, y: number, dmg: number, r: number): number {
  let v = 0;
  const dr = r * 1.35 + 1;
  if (w.s.cfg.mode === 'boomball') {
    // Only the ball matters: push it towards the other goal.
    const ball = w.s.props.find(p => p.k === 'ball');
    if (!ball) return 0;
    const gap = Math.max(0, hypot(ball.x - x, ball.y - y) - ball.r);
    if (gap > dr) return -gap * 0.1;
    const goal = t.team === 0 ? 1 : -1, d = hypot(ball.x - x, ball.y - y) || 1;
    return (1 - (gap / dr) * 0.6) * ((ball.x - x) / d) * goal * (20 + r * 2);
  }
  for (const k of w.s.tanks) {
    if (k.dead || k.hp <= 0 || k.st === HELD) continue;
    const gap = Math.max(0, hypot(k.x - x, k.y - y) - k.r);
    if (gap > dr) continue;
    const d = Math.min(k.hp + 6, dmg * (gap < 0.6 ? 1 : 0.2 + 0.8 * (1 - gap / dr)));
    if (k.team === t.team) v -= d * (k === t ? 1.5 : 1.1) + (d >= k.hp ? 60 : 0);
    else v += d + (d >= k.hp ? 26 : 0);
  }
  if (t.team === 0 && w.s.cfg.mode === 'mission') for (const p of w.s.props) {
    if (!JOBS[p.k]) continue;
    const gap = Math.max(0, hypot(p.x - x, p.y - y) - p.r);
    if (gap < dr) v += Math.min(p.hp + 6, dmg * (0.2 + 0.8 * (1 - gap / dr)));
  }
  return v;
}
/** Things a mission may ask the players to shoot at. */
const JOBS: Record<string, boolean> = { gen: true, shieldgen: true, cage: true, target: true };

/** Tries one weapon, target and angle and keeps it if it beats the current best plan. */
function consider(w: World, t: Tank, b: Brain, id: string, foe: Tank, angle: number): void {
  const def = WEAPONS[id];
  const ai = def.ai;
  if (!ai || ai.k === 'none') return;
  const dir = foe.x >= t.x ? 1 : -1;
  const cost = (def.tier - 1) * 1.6;
  if (ai.k === 'strike') {
    if (angle !== ANGLES[0]) return;
    let v = def.aim === 'self' ? foesOf(w, t).length * ai.dmg * 0.8 : value(w, t, foe.x, foe.y, ai.dmg, ai.r * 0.8);
    if (def.aim === 'target' && id !== 'ufo') { const roof = w.t.floor(foe.x, w.t.h - 1); if (roof > foe.y + 4) v *= 0.4; }
    if (def.range && hypot(foe.x - t.x, foe.y - t.y) > def.range) return;
    v = v * ai.w - cost;
    if (v > b.best) { b.best = v; b.w = id; b.x = foe.x; b.y = foe.y; b.a = dir > 0 ? 45 : 135; b.p = 50; b.tgt = foe.id; }
    return;
  }
  const mx = t.x + dir * 2, my = t.y + 0.9;
  if (ai.k === 'line') {
    if (angle !== ANGLES[0]) return;
    const dx = foe.x - t.x, dy = foe.y - my, d = hypot(dx, dy);
    if (d > ai.r) return;
    const wall = w.t.ray(t.x, my, dx / d, dy / d, d - foe.r);
    if (wall >= 0 && !(id === 'laser' && d < 60)) return;
    const v = value(w, t, foe.x, foe.y, ai.dmg * (1 - (d / ai.r) * 0.35), 1) * ai.w - cost;
    if (v > b.best) { b.best = v; b.w = id; b.a = angleTo(dx, dy + (id === 'flame' ? d * 0.16 : drop(w, def, d))); b.p = 100; b.tgt = foe.id; }
    return;
  }
  const shell = def.shell ?? 'pea';
  const sp = SHELLS[shell];
  const g = w.g * (sp.g ?? 1), vmax = launchSpeed(w, 100, def.spd ?? 1);
  const a = angle * DEG, dx = Math.abs(foe.x - mx), dy = foe.y - my;
  if (dx < 5) return;
  let v = neededSpeed(Math.max(g, 2), dx, dy, a);
  if (v < 0) return;
  const deg = dir > 0 ? angle : 180 - angle;
  let end = null;
  for (let k = 0; k < 3; k++) {
    if (v > vmax) return;
    const c = cos(deg * DEG), sn = sin(deg * DEG);
    end = trace(w, shell, t.x + c * (t.r + 1.3), my + sn * (t.r + 1.3), c * v, sn * v, t.id, 520);
    if (end.tank === foe) break;
    const off = (end.x - foe.x) * dir;        // positive = overshoot
    if (Math.abs(off) < 1.6 || end.t < 12) break;
    v *= Math.sqrt(clamp(dx / Math.max(4, dx + off), 0.6, 1.6));
  }
  if (!end || end.wet) return;
  const loose = ai.k === 'roll' ? 5 : 0;
  const val = value(w, t, end.x, end.y, ai.dmg, ai.r + loose) * ai.w - cost - end.t * 0.012;
  if (val > b.best) { b.best = val; b.w = id; b.a = deg; b.p = (v / vmax) * 100; b.tgt = foe.id; b.x = foe.x; b.y = foe.y; }
}
/** How far a flat shot sags over a distance. */
function drop(w: World, def: WeaponDef, d: number): number {
  if (!def.shell) return 0;
  const time = d / launchSpeed(w, 100, def.spd ?? 1);
  return 0.5 * w.g * (SHELLS[def.shell].g ?? 1) * time * time;
}
/** No shot worth the name: lob one over, or with a flat gun drill away at whatever is in between. */
export function blind(w: World, t: Tank, b: Brain, gun: string, x: number, y: number): void {
  const dx = x - t.x, dy = y - t.y - 0.9;
  b.w = gun;
  if (WEAPONS[gun].ai?.k === 'line') { b.a = angleTo(dx, dy + drop(w, WEAPONS[gun], hypot(dx, dy))); b.p = 100; }
  else { b.a = dx > 0 ? 59 : 121; b.p = clamp(Math.abs(dx) * 0.45 + 20, 18, 100); }
}
function angleTo(dx: number, dy: number): number {
  // atan2 via bisection on the exact sin/cos keeps this file independent of extra helpers.
  let lo = 0, hi = 180;
  if (dy < 0) { lo = -180; hi = 0; }
  const d = hypot(dx, dy) || 1, want = dx / d;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; const c = cos(m * DEG); if (dy < 0 ? c < want : c > want) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

function targets(w: World, t: Tank): Tank[] {
  if (w.s.cfg.mode === 'boomball') {
    const ball = w.s.props.find(p => p.k === 'ball');
    // Aim at the back of the ball, as if a tank were parked there.
    if (ball) return [{ ...t, id: -7, x: ball.x - (t.team === 0 ? 2.4 : -2.4), y: ball.y + 0.4, r: ball.r }];
  }
  const foes = foesOf(w, t);
  // Mission goals count as targets too, dressed up as tanks so the rest of the code need not care.
  if (t.team === 0 && w.s.cfg.mode === 'mission') for (const p of w.s.props) if (JOBS[p.k]) foes.push({ ...t, id: -10 - p.id, team: 1, x: p.x, y: p.y, r: p.r, hp: p.hp });
  foes.sort((p, q) => hypot(p.x - t.x, p.y - t.y) - hypot(q.x - t.x, q.y - t.y) || p.id - q.id);
  return foes.slice(0, 3);
}

/** Evaluates up to `n` more candidates. True when every option has been looked at. */
function search(w: World, t: Tank, b: Brain, guns: string[], n: number): boolean {
  const foes = targets(w, t);
  const total = guns.length * foes.length * ANGLES.length;
  for (let k = 0; k < n && b.i < total; k++, b.i++) {
    const g = guns[Math.floor(b.i / (foes.length * ANGLES.length))];
    const f = foes[Math.floor(b.i / ANGLES.length) % foes.length];
    consider(w, t, b, g, f, ANGLES[b.i % ANGLES.length]);
  }
  return b.i >= total;
}

// ------------------------------------------------------------------ driving

/** True when driving that way for a bit stays on dry land. */
export function safeAhead(w: World, t: Tank, dir: number, dist: number): boolean {
  for (let d = 2; d <= dist; d += 2) {
    const x = t.x + dir * d;
    if (x < 5 || x > w.t.w - 5) return false;
    const f = w.t.floor(x, t.y + 6);
    if (f < w.s.waterY + 2.5 || t.y - f > 16 + d) return false;
    if (w.s.props.some(p => p.k === 'mine' && Math.abs(p.x - x) < 3 && Math.abs(p.y - f) < 4)) return false;
  }
  return true;
}
/** Drives towards mv for `until` ticks, hopping over obstacles. True when finished. */
export function drive(w: World, t: Tank, b: Brain): boolean {
  if (b.until <= 0 || t.fuel <= 0 || t.frozen > 0) { t.mv = 0; return t.ground; }
  b.until--;
  if (t.ground && !safeAhead(w, t, b.mv, 5)) { t.mv = 0; b.until = 0; return true; }
  t.mv = b.mv;
  if (t.ground && b.until % 12 === 0) {
    if (Math.abs(t.x - b.x) < 0.3 && b.jump < 3) { jump(w, t, b.mv); b.jump++; }
    b.x = t.x;
  }
  return false;
}

// ------------------------------------------------------------------ getting somewhere

/** What is worth the trip: the nearest acorn, a crate close by, otherwise the hill or the way out. */
function errand(w: World, t: Tank): Prop | undefined {
  const s = w.s;
  if (s.m.out?.includes(t.id)) return undefined;
  const nut = s.props.filter(c => c.k === 'acorn').sort((m, n) => Math.abs(m.x - t.x) + Math.abs(m.y - t.y) - Math.abs(n.x - t.x) - Math.abs(n.y - t.y) || m.id - n.id)[0];
  if (nut) return nut;
  const crate = s.props.find(c => c.k === 'crate' && Math.abs(c.x - t.x) < t.fuel * 0.8 && Math.abs(c.y - t.y) < 9);
  if (crate) return crate;
  const zone = s.props.find(c => c.k === 'zone' || c.k === 'exit');
  return zone && Math.abs(zone.x - t.x) > zone.r * 0.6 ? zone : undefined;
}
/** How far a tank gets that way on its tracks, up to `dist`. Small steps can be jumped, walls and gaps cannot. */
function road(w: World, t: Tank, dir: number, dist: number): number {
  let y = t.y - t.r;
  for (let d = 1.5; d <= dist; d += 1.5) {
    const x = t.x + dir * d, f = w.t.floor(x, y + 9);
    if (f < w.s.waterY + 2 || y - f > 14 || f - y > 6 || w.s.props.some(p => p.k === 'mine' && Math.abs(p.x - x) < 3 && Math.abs(p.y - f) < 4)) return d - 1.5;
    y = f;
  }
  return dist;
}
/** One tick with a jetpack: over the hills towards gx, or down onto the best dry spot before the fuel runs out. */
function fly(w: World, t: Tank, gx: number, gy: number): void {
  const T = w.t, dir = gx > t.x ? 1 : -1, sky = T.h + 10, reach = t.jet * 0.4;
  let x = gx, y = gy;
  if (Math.abs(gx - t.x) > reach) {
    x = t.x;
    for (let d = 0; d <= reach * 0.85; d += 2) {
      const q = t.x + dir * d, f = T.floor(q, sky);
      if (q > 5 && q < T.w - 5 && f > w.s.waterY + 4 && Math.abs(T.floor(q + 2, sky) - T.floor(q - 2, sky)) < 4 && !w.s.props.some(p => p.k === 'mine' && Math.abs(p.x - q) < 5)) { x = q; y = f + t.r; }
    }
  }
  const dx = x - t.x, far = Math.abs(dx);
  let top = w.s.waterY + 4;
  for (let d = 0; d <= Math.min(far, 20); d += 2) top = Math.max(top, T.floor(t.x + (dx > 0 ? d : -d), sky));
  const want = clamp(dx * 1.1, -15, 15), up = far > 7 ? t.y + t.vy * 0.35 < top + t.r + 4 : t.vy < -8 || t.y + t.vy * 0.3 < y + 0.5;
  t.mv = want > t.vx + 1 ? 1 : want < t.vx - 1 ? -1 : 0;
  w.apply({ c: 'thr', on: up && (far > 3 || !t.ground) ? 1 : 0 });
}

// ------------------------------------------------------------------ bots in player seats

/** Golf: play out many candidate shots and keep the one that ends closest to the pin. */
const TEES = [45, 56, 36, 66, 27, 76];
function golfThink(w: World, t: Tank, b: Brain, level: number): void {
  const s = w.s, hole = s.props.find(p => p.k === 'hole');
  if (!hole) return;
  if (b.st === 0) { if (b.t < 24) return; b.st = 1; b.i = 0; b.best = -1e9; }
  if (b.st === 1) {
    const dir = hole.x > t.x ? 1 : -1, near = hypot(hole.x - t.x, hole.y - t.y);
    for (let k = 0; k < 3 && b.i < TEES.length * 30; k++, b.i++) {
      const deg = TEES[Math.floor(b.i / 30)], a = dir > 0 ? deg : 180 - deg, p = 8 + (b.i % 30) * 3.1;
      const v = launchSpeed(w, p, 1), end = putt(w, t.x, t.y + 0.4, cos(a * DEG) * v, sin(a * DEG) * v);
      const score = (end.holed ? 300 : 0) - (end.wet ? 200 : 0) - hypot(end.x - hole.x, (end.y - hole.y) * 1.4) - end.t * 0.01;
      if (score > b.best) { b.best = score; b.a = a; b.p = p; }
    }
    if (b.i < TEES.length * 30) return;
    const e = ERR[level] * 0.5 * clamp(near / 70, 0.25, 1);
    b.a += wobble(w) * e; b.p = clamp(b.p + wobble(w) * e, 5, 100);
    b.st = 3; b.t = 0;
    return;
  }
  if (b.st === 3) {
    t.aim += clamp(b.a - t.aim, -4.5, 4.5); t.pow += clamp(b.p - t.pow, -3, 3);
    t.face = cos(t.aim * DEG) >= 0 ? 1 : -1;
    if (b.t < 30 || Math.abs(b.a - t.aim) > 0.5) return;
    b.st = 5;
    w.fired(t, fire(w, t, 'golf', b.a, b.p, 0, 0));
  }
}

function heroThink(w: World, t: Tank, b: Brain): void {
  const s = w.s, p = s.players[t.slot], level = p.ai;
  b.t++;
  if (s.cfg.mode === 'golf') { if (s.phase === 'aim') golfThink(w, t, b, level); return; }
  if (s.phase === 'act') {
    // Retreat: back away from the enemy, or simply stay put.
    if (b.st === 5) { b.st = 6; const f = targets(w, t)[0]; b.mv = f && f.x > t.x ? -1 : 1; b.until = level >= 3 && safeAhead(w, t, b.mv, 9) ? 45 : 0; b.x = -99; }
    if (b.st === 6) drive(w, t, b);
    const mine = s.shells.find(k => k.own === t.id && k.st === 1 && (k.k === 'chick' || k.k === 'roller' || k.k === 'snow'));
    if (mine && foesOf(w, t).some(f => hypot(f.x - mine.x, f.y - mine.y) < f.r + 3)) w.apply({ c: 'act' });
    return;
  }
  switch (b.st) {
    case 0: {
      if (b.t < 24) return;
      b.t = 0;
      const ult = CRITTER[p.critter].ult;
      if (p.ult >= 100 && WEAPONS[ult].free && ult !== 'u_cat' && ult !== 'u_mole') { w.fired(t, useUlt(w, t, 60, 50, t.x, t.y)); return; }
      if (t.freeUsed === 0) {
        if (t.hp < t.maxHp * 0.6 && hasAmmo(w, t, 'repair')) { fire(w, t, 'repair', 0, 0, 0, 0); return; }
        if (hasAmmo(w, t, 'shield') && t.shield <= 0 && w.chance(0.7)) { fire(w, t, 'shield', 0, 0, 0, 0); return; }
        if (hasAmmo(w, t, 'sentry')) { fire(w, t, 'sentry', 0, 0, 0, 0); return; }
      }
      const goal = errand(w, t), away = goal ? Math.abs(goal.x - t.x) : 0;
      // Too far for the tracks: strap on a jetpack, or beam over.
      if (goal && goal.k !== 'crate' && b.tries === 0 && b.n < 4 && road(w, t, goal.x > t.x ? 1 : -1, Math.min(away, t.fuel)) < away - 3) {
        b.n++;
        if (t.jet > 30) { b.st = 7; return; }
        if (hasAmmo(w, t, 'jet') && fire(w, t, 'jet', 0, 0, 0, 0)) return;
        if (goal.k !== 'zone' && hasAmmo(w, t, 'warp') && fire(w, t, 'warp', 0, 0, goal.x, goal.y + 1.5)) return;
      }
      b.st = 1; b.i = 0; b.best = -1e9;
      // Fetch what is in reach, or shuffle about like a human would.
      if (goal && b.tries === 0) { b.mv = goal.x > t.x ? 1 : -1; b.until = Math.min(goal.k !== 'crate' ? 420 : 150, Math.round((away / speedOf(w, t)) * 60) + 4); b.st = 2; b.x = -99; b.tries++; }
      else if (w.chance(0.3) && b.tries === 0) { b.mv = w.chance(0.5) ? 1 : -1; b.until = w.int(15, 50); b.st = 2; b.x = -99; b.tries++; }
      return;
    }
    case 1: {
      // Nobody left to shoot at: do not waste a shell on the scenery, or on a friend.
      if (s.cfg.mode === 'mission' && !targets(w, t).length) { w.apply({ c: 'skip' }); return; }
      const guns = Object.keys(p.ammo).filter(id => p.ammo[id] !== 0 && WEAPONS[id]?.ai && WEAPONS[id].ai!.k !== 'none');
      const ult = CRITTER[p.critter].ult;
      if (p.ult >= 100 && WEAPONS[ult].ai) guns.push(ult);
      if (!search(w, t, b, guns, 9)) return;
      if (b.best < 6 && b.tries < 3 && t.fuel > 6 && s.timer !== 0 && (s.timer < 0 || s.timer > 420)) {
        // No good shot from here. Try from somewhere else.
        const f = targets(w, t)[0];
        const toward = f && f.x > t.x ? 1 : -1;
        // Keep closing in while the road is clear, otherwise back up and try the other side.
        b.mv = safeAhead(w, t, toward, 8) || b.tries % 2 ? toward : -toward;
        b.until = 90; b.tries++; b.st = 2; b.x = -99;
        return;
      }
      b.st = 3; b.t = 0;
      if (b.best < -1e8) { const f = targets(w, t)[0]; const dir = f && f.x < t.x ? -1 : 1; b.w = 'pea'; b.a = dir > 0 ? 62 : 118; b.p = clamp(Math.abs((f?.x ?? t.x + 60) - t.x) * 0.45 + 22, 20, 100); }
      const foe = b.tgt >= 0 ? b.tgt : 0;
      const again = s.flags[`aim${t.id}`] === foe + 1 ? (s.flags[`miss${t.id}`] ?? 0) : 0;
      const e = ERR[level] * ZERO[level][Math.min(3, again)];
      s.flags[`aim${t.id}`] = foe + 1;
      s.flags[`miss${t.id}`] = again + 1;
      b.a += wobble(w) * e;
      b.p = clamp(b.p + wobble(w) * e * 0.9, 5, 100);
      if (WEAPONS[b.w].aim === 'target') { b.x += wobble(w) * e; b.y += wobble(w) * e * 0.4; }
      return;
    }
    case 2:
      if (drive(w, t, b)) { b.st = 1; b.i = 0; b.best = -1e9; }
      return;
    case 3: {
      // Swing the barrel round so people can see what is coming.
      t.aim += clamp(b.a - t.aim, -4.5, 4.5);
      t.pow += clamp(b.p - t.pow, -3, 3);
      t.face = cos(t.aim * DEG) >= 0 ? 1 : -1;
      p.sel = WEAPONS[b.w].special ? p.sel : b.w;
      if (b.t < 34 || Math.abs(b.a - t.aim) > 0.5) return;
      b.st = 5;
      const isUlt = b.w === CRITTER[p.critter].ult;
      const r = isUlt ? useUlt(w, t, b.a, b.p, b.x, b.y) : fire(w, t, b.w, b.a, b.p, b.x, b.y);
      if (r === 0) { w.fired(t, fire(w, t, 'pea', b.a, b.p, b.x, b.y)); if (s.phase === 'aim') w.apply({ c: 'skip' }); return; }
      w.fired(t, r);
      if (r === 2 || t.shots > 0) { b.st = 0; b.t = 0; }
      return;
    }
    case 7: {
      const goal = errand(w, t);
      // Down again, or out of fuel or time: carry on with the turn from here.
      if ((t.ground && b.t > 30) || t.jet <= 0 || !goal || b.t > 1100 || (s.timer >= 0 && s.timer < 420)) { t.thr = false; t.mv = 0; if (t.ground) { b.st = t.jet > 90 && b.n < 4 && goal && b.t < 900 ? 0 : 1; b.t = 0; b.i = 0; b.best = -1e9; } return; }
      fly(w, t, goal.x, goal.y);
      return;
    }
    case 5: if (s.phase === 'aim') { b.st = 0; b.t = 0; } return;
    case 6: if (s.phase === 'aim') { b.st = 0; b.t = 0; } return;
  }
}

// ------------------------------------------------------------------ simultaneous turns

/** Showdown: everyone drives first, then everyone fires on the same tick. */
function runPlan(w: World, t: Tank, b: Brain): void {
  const pt = w.s.pt;
  if (t.hp <= 0) { b.st = 9; return; }
  if (pt < 95) {
    if (b.jump > 0 && pt === 6) jump(w, t, sign(b.mv) * (b.mv === 0 ? 0 : 1));
    t.mv = pt < b.until && b.mv !== 0 ? sign(b.mv) : 0;
    return;
  }
  t.mv = 0;
  if (pt === 118) {
    if (!t.ground && t.st !== HELD) { /* mid-air shots are allowed */ }
    const r = fire(w, t, b.w, b.a, b.p, b.x, b.y);
    if (r !== 1) fire(w, t, 'pea', b.a, b.p, b.x, b.y);
    b.st = 9;
  }
}
/** Plan for a bot in Showdown, computed from the same state the humans saw. */
export function botPlan(w: World, t: Tank): { mv: number; jump: number; w: string; a: number; p: number; x: number; y: number } {
  const p = w.s.players[t.slot], b = newBrain();
  const guns = Object.keys(p.ammo).filter(id => p.ammo[id] !== 0 && WEAPONS[id]?.ai && !WEAPONS[id].free && WEAPONS[id].ai!.k !== 'none');
  search(w, t, b, guns, 9999);
  const e = ERR[p.ai] * 0.7;
  const mv = w.chance(0.6) ? w.range(-0.6, 0.6) : 0;
  return { mv: safeAhead(w, t, sign(mv), 9) ? mv : 0, jump: 0, w: b.w, a: b.a + wobble(w) * e, p: clamp(b.p + wobble(w) * e, 5, 100), x: b.x + wobble(w) * e, y: b.y };
}

// ------------------------------------------------------------------ robot units

function unitThink(w: World, t: Tank, b: Brain, time: number): void {
  if (time < 0) return;
  const s = w.s, u = UNITS[t.unit];
  const foes = targets(w, t);
  if (!foes.length || time > 60 * 9) { t.mv = 0; b.st = 9; return; }
  const near = foes[0];
  const skill = u.skill * [1.35, 1, 0.65][s.cfg.hard ?? 1];

  if (t.frozen > 0 && u.ai === 'rusher') { b.st = 9; return; }
  switch (u.ai) {
    case 'rusher': {
      const dx = near.x - t.x, d = hypot(dx, near.y - t.y);
      t.mv = dx > 0 ? 1 : -1;
      if (time % 14 === 0 && t.ground) { if (Math.abs(t.x - b.x) < 0.5 || w.chance(0.12)) jump(w, t, t.mv); b.x = t.x; }
      if (d < t.r + near.r + 1.4) { t.mv = 0; b.st = 9; w.emit('beep', { x: t.x, y: t.y, id: t.id }); t.hitBy = -1; t.hp = 0; boomSelf(w, t); return; }
      if (t.fuel <= 0 || time > 260) { t.mv = 0; b.st = 9; }
      return;
    }
    case 'bomber': {
      const dx = near.x - t.x;
      if (b.st === 0) {
        t.mv = Math.abs(dx) < 2.5 ? 0 : dx > 0 ? 1 : -1;
        if (Math.abs(dx) < 3 || time > 150 || t.fuel <= 0) { b.st = 1; b.t = 0; }
        return;
      }
      t.mv = 0;
      if (++b.t < 24) return;
      const g = u.guns[0];
      if (g === 'e_plasma') fire(w, t, g, dx > 0 ? -20 : -160, 60, near.x, near.y);
      else fire(w, t, g, -90, 50, near.x + wobble(w) * skill * 1.4, near.y);
      b.st = 9;
      return;
    }
  }

  // Everyone else: maybe reposition, then shoot or support.
  switch (b.st) {
    case 0: {
      b.st = 1;
      if (u.speed > 0 && t.frozen === 0 && w.chance(u.ai === 'miner' ? 0.95 : 0.5)) {
        const far = Math.abs(near.x - t.x);
        b.mv = (far > 70 || w.chance(0.5)) === near.x > t.x ? 1 : -1;
        b.until = w.int(20, 70);
        b.x = -99;
      }
      return;
    }
    case 1:
      if (!drive(w, t, b)) return;
      b.st = 2; b.i = 0; b.best = -1e9; b.t = 0;
      if (u.ai === 'miner' && t.ground) { const m = addProp(w, 'mine', t.x - t.face * 2.5, t.y, -1, 1); m.t = 120; m.vx = -t.face * 4; m.vy = 6; w.emit('deploy', { x: t.x, y: t.y }); }
      return;
    case 2: {
      if (u.ai === 'medic' && b.i === 0) {
        const pal = s.tanks.filter(k => !k.dead && k.hp > 0 && k !== t && k.team === t.team && k.hp < k.maxHp * 0.85 && hypot(k.x - t.x, k.y - t.y) < 90).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp || p.id - q.id)[0];
        if (pal) { healTank(w, pal, 18); w.emit('mend', { x0: t.x, y0: t.y, x1: pal.x, y1: pal.y }); b.st = 9; return; }
      }
      if (u.ai === 'shield' && b.i === 0) {
        const pals = s.tanks.filter(k => !k.dead && k.hp > 0 && k.team === t.team && k !== t && k.shield <= 0 && hypot(k.x - t.x, k.y - t.y) < 80).slice(0, 2);
        if (pals.length) { for (const k of pals) { k.shield = 16; w.emit('shield', { id: k.id }); w.emit('mend', { x0: t.x, y0: t.y, x1: k.x, y1: k.y }); } b.st = 9; return; }
      }
      if (!u.guns.length) { b.st = 9; return; }
      if (!search(w, t, b, u.guns, 5)) return;
      if (b.best < -1e8) blind(w, t, b, u.guns[0], near.x, near.y);
      b.a += wobble(w) * skill; b.p = clamp(b.p + wobble(w) * skill * 0.8, 5, 100);
      b.st = 3; b.t = 0;
      return;
    }
    case 3:
      t.aim += clamp(b.a - t.aim, -6, 6);
      t.face = cos(t.aim * DEG) >= 0 ? 1 : -1;
      if (++b.t < 16 || Math.abs(b.a - t.aim) > 0.6) return;
      fire(w, t, b.w, b.a, b.p, b.x, b.y);
      b.st = 9;
      return;
  }
}

function boomSelf(w: World, t: Tank): void {
  t.dead = true;
  w.emit('die', { id: t.id, x: t.x, y: t.y });
  explode(w, t.x, t.y, { r: 6.4, dmg: 26, kb: 28, fx: 'big' }, -1, 'rusher');
}

export { search, consider, wobble, targets, DT };
import { explode } from './combat.ts';
