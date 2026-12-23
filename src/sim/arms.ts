/** Firing: turns a fire command into shells, beams, gadgets and specials. */
import { clamp, cos, DEG, hypot, sin } from '../core/dmath.ts';
import { CRITTER } from '../data/critters.ts';
import { GIFT_POOL, SHELLS, WEAPONS, type Boom, type WeaponDef } from '../data/weapons.ts';
import { addFlame, explode, gapTo, healTank, touches, zap } from './combat.ts';
import { addProp } from './props.ts';
import { makeShell, swapTanks } from './shells.ts';
import { HELD, place } from './tanks.ts';
import { MAT } from './terrain.ts';
import type { Queued, Tank } from './types.ts';
import { VMAX, type World } from './world.ts';

/** Named explosions used by the delayed-action queue. */
export const BOOMS: Record<string, Boom> = {
  fizz: { r: 2, dmg: 0, kb: 0, fx: 'fizz' },
};

export const BARREL = 3.5;
export function muzzle(t: Tank, a: number): { x: number; y: number } {
  return { x: t.x + cos(a * DEG) * (t.r + 1.3), y: t.y + 0.9 + sin(a * DEG) * (t.r + 1.3) };
}
export const launchSpeed = (w: World, p: number, spd: number): number => VMAX * Math.sqrt(w.s.grav) * (clamp(p, 4, 100) / 100) * spd;

/** Keeps aim angles in -180..180 and out of the driver's lap. */
export function normAngle(a: number): number {
  let d = a % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  if (d < -40 && d >= -90) d = -40;
  if (d < -90 && d > -140) d = -140;
  return d;
}

export function hasAmmo(w: World, t: Tank, id: string): boolean {
  if (t.slot < 0) return true;
  const n = w.s.players[t.slot].ammo[id] ?? 0;
  return n === -1 || n > 0;
}

/** Fires. Returns 0 when refused, 1 when it uses up the turn, 2 for free actions. */
export function fire(w: World, t: Tank, id: string, a: number, p: number, x: number, y: number): number {
  const def = WEAPONS[id];
  if (!def || t.st === HELD || t.hp <= 0 || !hasAmmo(w, t, id)) return 0;
  if (def.free && t.freeUsed >= 1 && t.slot >= 0) return 0;
  const pl = t.slot >= 0 ? w.s.players[t.slot] : null;
  const done = shoot(w, t, def, a, p, x, y);
  if (!done) return 0;
  if (pl) {
    if (pl.ammo[id] > 0) pl.ammo[id]--;
    pl.sel = id;
    if (!def.free) pl.stats.shots++;
  }
  if (def.free) { t.freeUsed++; return 2; }
  return 1;
}

export function useUlt(w: World, t: Tank, a: number, p: number, x: number, y: number): number {
  if (t.slot < 0) return 0;
  const pl = w.s.players[t.slot];
  if (pl.ult < 100 || t.st === HELD) return 0;
  const def = WEAPONS[CRITTER[pl.critter].ult];
  if (!shoot(w, t, def, a, p, x, y)) return 0;
  pl.ult = 0;
  pl.stats.ults++;
  w.emit('ult', { id: t.id, slot: t.slot, w: def.id });
  return def.free ? 2 : 1;
}

function shoot(w: World, t: Tank, def: WeaponDef, aDeg: number, pow: number, tx: number, ty: number): boolean {
  const s = w.s;
  const a = normAngle(Number.isFinite(aDeg) ? aDeg : 45);
  const p = clamp(Number.isFinite(pow) ? pow : 50, 4, 100);
  let x = clamp(Number.isFinite(tx) ? tx : t.x, 0, w.t.w), y = clamp(Number.isFinite(ty) ? ty : t.y, 0, w.t.h + 20);
  if (def.aim === 'target' && def.range) {
    const d = hypot(x - t.x, y - t.y);
    if (d > def.range) { x = t.x + ((x - t.x) / d) * def.range; y = t.y + ((y - t.y) / d) * def.range; }
  }
  t.aim = a; t.pow = p;
  if (def.aim === 'arc' || def.aim === 'line') t.face = cos(a * DEG) >= 0 ? 1 : -1;
  if (def.aim === 'target') t.face = x >= t.x ? 1 : -1;
  const pl = t.slot >= 0 ? s.players[t.slot] : null;
  const mul = (pl ? pl.mods.dmg : 1) * (t.eagle ? 1.5 : 1);
  const rad = pl ? pl.mods.rad : 1;
  const m = muzzle(t, a);
  w.emit('shot', { id: t.id, w: def.id, a, p, x: m.x, y: m.y, tx: x, ty: y });

  switch (def.id) {
    // ---------------------------------------------------- free actions
    case 'shield': t.shield += 30; w.emit('shield', { id: t.id }); return true;
    case 'repair': healTank(w, t, 25); t.poison = 0; return true;
    case 'jet': t.jet = 250; w.emit('jetOn', { id: t.id }); return true;
    case 'gust': {
      const max = w.has('gale') ? 12 : [6, 6, 8, 10][s.cfg.rules.wind] ?? 8;
      s.wind = Math.abs(a) < 90 ? max : -max;
      w.emit('gust', { x: t.x, y: t.y, d: Math.sign(s.wind) });
      return true;
    }
    case 'girder': {
      const ang = Math.round(p / 25) * 45 * DEG;    // power doubles as the rotation step
      const dx = cos(ang) * 6.5, dy = sin(ang) * 6.5;
      w.t.fillCapsule(x - dx, y - dy, x + dx, y + dy, 1.05, MAT.STEEL);
      for (const k of s.tanks) if (!k.dead && hypot(k.x - x, k.y - y) < 12) w.t.carve(k.x, k.y, k.r + 0.25);
      w.emit('build', { x, y });
      return true;
    }
    case 'warp': w.emit('warp', { x: t.x, y: t.y, x1: x, y1: y }); place(w, t, x, y); return true;
    case 'portal': {
      const ex = t.x + cos(a * DEG) * 8.5, ey = t.y + 0.9 + sin(a * DEG) * 8.5;
      const A = addProp(w, 'portal', ex, ey, t.slot), B = addProp(w, 'portal', x, y, t.slot);
      A.n = B.id; B.n = A.id; A.v = 'a'; B.v = 'b'; A.t = B.t = 3;
      w.emit('portalOpen', { x: ex, y: ey, x1: x, y1: y });
      return true;
    }
    case 'sentry': deploySentry(w, t, t.face * 3.6); return true;
    case 'flood': s.waterTo += 5; w.emit('flood', {}); return true;
    // ---------------------------------------------------- critter specials
    case 'u_hare': t.shots++; t.fuel = t.maxFuel; w.emit('buff', { id: t.id, k: 'double' }); return true;
    case 'u_owl': t.eagle = true; w.emit('buff', { id: t.id, k: 'eagle' }); return true;
    case 'u_hamster': deploySentry(w, t, -4.2); deploySentry(w, t, 4.2); return true;
    case 'u_mole': {
      const ox = t.x, oy = t.y;
      for (let k = 0; k <= 1; k += 0.04) w.t.carve(ox + (x - ox) * k, oy + (y - oy) * k, 2.7);
      w.emit('warp', { x: ox, y: oy, x1: x, y1: y });
      place(w, t, x, y);
      for (let i = -1; i <= 1; i++) { const mine = addProp(w, 'mine', ox + i * 1.6, oy + 1, t.slot); mine.t = 150; mine.vx = i * 4; mine.vy = 6; }
      return true;
    }
    case 'u_cat': {
      let best: Tank | null = null, bd = 16;
      for (const k of s.tanks) { if (k.dead || k === t) continue; const d = hypot(k.x - x, k.y - y); if (d < bd) { bd = d; best = k; } }
      if (!best) return false;
      swapTanks(w, t, best);
      return true;
    }
    case 'u_bear': {
      const dist = hypot(x - t.x, y - t.y);
      const T = clamp(dist / 38, 0.85, 1.7);
      const sh = makeShell(w, 'slam', def.id, t.id, t.slot, t.x, t.y + 0.3, (x - t.x) / T, (y - t.y) / T + (w.g * T) / 2, mul, rad);
      t.st = HELD; t.ground = false;
      s.shells.push(sh);
      return true;
    }
    // ---------------------------------------------------- direct fire
    case 'shotgun': {
      for (let i = 0; i < 7; i++) {
        const aa = (a + (i - 3) * 2.1 + w.range(-0.7, 0.7)) * DEG;
        ray(w, t, m.x, m.y, cos(aa), sin(aa), 44, { r: 1.7, dmg: 8, dr: 1.6, kb: 9, fx: 'pellet' }, mul, def.id, 0);
      }
      return true;
    }
    case 'laser': {
      ray(w, t, m.x, m.y, cos(a * DEG), sin(a * DEG), 170, { r: 1.5, dmg: 36, dr: 1.5, kb: 14, fx: 'laser' }, mul, def.id, 20 * rad);
      return true;
    }
    case 'flame': {
      for (let i = 0; i < 34; i++) s.queue.push({ t: s.tick + 1 + i, k: 'launch', tank: t.id, w: 'flame', a, p: 0, i, x: 0, y: 0 });
      return true;
    }
    // ---------------------------------------------------- called in from above
    case 'strike': case 'e_bombs': {
      const n = def.id === 'strike' ? 5 : 3;
      const d = x >= t.x ? 1 : -1;
      const y0 = def.id === 'strike' ? w.t.h + 14 : t.y - t.r - 1;
      const T = Math.sqrt((2 * Math.max(6, y0 - y)) / w.g);
      if (def.id === 'strike') w.emit('plane', { x, y: y0 + 6, d });
      for (let i = 0; i < n; i++) {
        const vx = def.id === 'strike' ? d * 15 : (x - t.x) / T + (i - 1) * 3.4;
        const sx = def.id === 'strike' ? x - vx * T + (i - 2) * 4.6 * d : t.x + (i - 1) * 1.4;
        s.queue.push({ t: s.tick + (def.id === 'strike' ? 34 : 2) + i * 6, k: 'shell', s: makeShell(w, def.shell!, def.id, t.id, t.slot, sx, y0, vx, 0, mul, rad) });
      }
      return true;
    }
    case 'meteor': case 'u_fox': case 'u_penguin': case 'u_frog': {
      const n = def.id === 'meteor' ? 8 : def.id === 'u_frog' ? 4 : 6;
      const d = w.chance(0.5) ? 1 : -1;
      const g = w.g * (SHELLS[def.shell!].g ?? 1), y0 = w.t.h + 18, vy = def.id === 'u_frog' ? -8 : -34, vx = d * (def.id === 'u_frog' ? 3 : 21);
      const drop = y0 - y;
      const T = (vy + Math.sqrt(vy * vy + 2 * g * drop)) / g;
      const span = def.id === 'meteor' ? 26 : 19;
      for (let i = 0; i < n; i++) s.queue.push({ t: s.tick + 20 + i * 11, k: 'shell', s: makeShell(w, def.shell!, def.id, t.id, t.slot, x - vx * T + (n > 1 ? i / (n - 1) - 0.5 : 0) * span + w.range(-2, 2), y0, vx, vy, mul, rad) });
      return true;
    }
    case 'piano': case 'moose': case 'u_moose':
      s.queue.push({ t: s.tick + 26, k: 'shell', s: makeShell(w, def.shell!, def.id, t.id, t.slot, x, w.t.h + 26, 0, -16, mul, rad) });
      w.emit('shadow', { x, y });
      return true;
    case 'orbital': { const sh = makeShell(w, 'orbital', def.id, t.id, t.slot, x, y, 0, 0, mul, rad); sh.d = x >= t.x ? 1 : -1; s.shells.push(sh); return true; }
    case 'quake': s.shells.push(makeShell(w, 'quake', def.id, t.id, t.slot, t.x, t.y, 0, 0, mul, rad)); return true;
    case 'ufo': {
      let best: Tank | null = null, bd = 1e9;
      for (const k of s.tanks) {
        if (k.dead || k === t || (w.coop && k.team === t.team)) continue;
        const dd = gapTo(k, x, y)[0];
        if (dd < bd) { bd = dd; best = k; }
      }
      if (!best || bd > 45) return false;
      const sh = makeShell(w, 'ufo', def.id, t.id, t.slot, best.x + 60, w.t.h + 40, 0, 0, mul, rad);
      sh.tgt = best.id;
      // Carry them towards whichever side has water or a long drop.
      sh.d = best.x < w.t.w / 2 ? -1 : 1;
      s.shells.push(sh);
      return true;
    }
    case 'gift': {
      const g = WEAPONS[w.pick(GIFT_POOL)];
      w.emit('gift', { id: t.id, w: g.id, x: t.x, y: t.y });
      launch(w, t, g, a, p, mul, rad);
      return true;
    }
    case 'golf': {
      const v = launchSpeed(w, p, 1);
      const sh = makeShell(w, 'golf', 'golf', t.id, t.slot, t.x, t.y + 0.4, cos(a * DEG) * v, sin(a * DEG) * v);
      sh.sx = t.x; sh.sy = t.y;
      t.st = HELD; t.ground = false;
      if (pl) pl.score++;
      s.shells.push(sh);
      return true;
    }
  }
  if (!def.shell) return false;
  launch(w, t, def, a, p, mul, rad);
  return true;
}

function launch(w: World, t: Tank, def: WeaponDef, a: number, p: number, mul: number, rad: number): void {
  const extra = t.slot >= 0 ? w.s.players[t.slot].mods.shells : 0;
  const n = (def.n ?? 1) + extra;
  const spread = def.spread ?? 3.4;
  for (let i = 0; i < n; i++) {
    const aa = a + (n > 1 ? (i - (n - 1) / 2) * spread : 0);
    const k = extra > 0 && !def.n ? mul * (1 / (1 + extra * 0.45)) : mul;
    if (def.delay && i > 0) w.s.queue.push({ t: w.s.tick + i * def.delay, k: 'launch', tank: t.id, w: def.id, a: aa, p, i, x: k, y: rad });
    else launchOne(w, t, def, aa, p, k, rad);
  }
}
function launchOne(w: World, t: Tank, def: WeaponDef, a: number, p: number, mul: number, rad: number): void {
  const v = launchSpeed(w, p, def.spd ?? 1);
  const c = cos(a * DEG), sn = sin(a * DEG);
  const reach = t.r + 1.3;
  // A muzzle pushed into the ground fires right there.
  const block = w.t.ray(t.x, t.y + 0.9, c, sn, reach);
  const d = block >= 0 ? Math.max(0, block - 0.3) : reach;
  const sh = makeShell(w, def.shell!, def.id, t.id, t.slot, t.x + c * d, t.y + 0.9 + sn * d, c * v, sn * v, mul, rad);
  sh.eagle = t.eagle;
  w.s.shells.push(sh);
}

/** Instant hits: pellets and lasers. `through` is how much ground the ray may burn. */
function ray(w: World, t: Tank, x: number, y: number, dx: number, dy: number, max: number, b: Boom, mul: number, weapon: string, through: number): void {
  let left = through, d = 0;
  const hit: number[] = [];
  let px = x, py = y;
  for (; d < max; d += 0.4) {
    px = x + dx * d; py = y + dy * d;
    const tank = w.s.tanks.find(k => !k.dead && k.id !== t.id && !hit.includes(k.id) && touches(k, px, py, 0.25));
    if (tank) {
      hit.push(tank.id);
      explode(w, px, py, { ...b, r: 0, noDig: true }, t.slot, weapon, mul, 1, t.id);
      if (through === 0) break;
    }
    const prop = w.s.props.find(k => k.hp > 0 && !k.fixed && hypot(k.x - px, k.y - py) < k.r);
    if (prop) { explode(w, px, py, b, t.slot, weapon, mul, 1, t.id); if (through === 0) break; }
    if (w.t.solid(px, py)) {
      if (left <= 0) { explode(w, px, py, b, t.slot, weapon, mul, 1, t.id); break; }
      left -= 0.4;
      if (through > 0) w.t.carve(px, py, 1.15);
    }
    if (py < w.s.waterY) { w.emit('splash', { x: px, y: w.s.waterY, v: 0.6 }); break; }
  }
  w.emit('ray', { x0: x, y0: y, x1: px, y1: py, c: through > 0 ? 'laser' : 'pellet' });
}

function deploySentry(w: World, t: Tank, dx: number): void {
  const p = addProp(w, 'sentry', t.x + dx, t.y + 1.5, t.slot, t.team);
  p.vx = dx * 1.2; p.vy = 7;
  if (w.t.solid(p.x, p.y)) p.x = t.x;
  w.emit('deploy', { x: p.x, y: p.y });
}

export function stepQueue(w: World, due: Queued[]): void {
  for (const q of due) {
    if (q.k === 'shell') { w.s.shells.push(q.s); w.emit('incoming', { x: q.s.x, y: q.s.y, k: q.s.k }); }
    else if (q.k === 'boom') explode(w, q.x, q.y, BOOMS[q.spec], q.slot, q.w, q.mul, q.rad);
    else if (q.k === 'zap') zap(w, q.x, q.y, q.slot, q.dmg, q.left, q.hit);
    else {
      const t = w.tank(q.tank);
      if (!t || t.dead) continue;
      if (q.w === 'flame') {
        const m = muzzle(t, q.a), a = (q.a + w.range(-4.5, 4.5)) * DEG, v = w.range(34, 44);
        addFlame(w, m.x, m.y, cos(a) * v, sin(a) * v, 70 + w.int(0, 40), t.slot);
        if (q.i % 4 === 0) w.emit('flamePuff', { x: m.x, y: m.y, a: q.a });
      } else {
        const m = muzzle(t, q.a);
        w.emit('shot', { id: t.id, w: q.w, a: q.a, p: q.p, x: m.x, y: m.y, tx: 0, ty: 0 });
        launchOne(w, t, WEAPONS[q.w], q.a, q.p, q.x, q.y);
      }
    }
  }
}

/** Mutators. */
export function randomMeteors(w: World): void {
  const s = w.s;
  for (let i = 0; i < 3; i++) s.queue.push({ t: s.tick + 10 + i * 16, k: 'shell', s: makeShell(w, 'meteor', 'meteor', -1, -1, w.range(0, w.t.w), w.t.h + 20, w.range(-20, 20), -30, 0.8) });
  w.emit('meteors', {});
}
export function shufflePositions(w: World): void {
  const list = w.s.tanks.filter(t => !t.dead && t.slot >= 0);
  if (list.length < 2) return;
  const pos = list.map(t => ({ x: t.x, y: t.y }));
  list.forEach((t, i) => { const q = pos[(i + 1) % list.length]; w.emit('warp', { x: t.x, y: t.y, x1: q.x, y1: q.y }); place(w, t, q.x, q.y + 0.2); });
  w.emit('shuffled', {});
}
