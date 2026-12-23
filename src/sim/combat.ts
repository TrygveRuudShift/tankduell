/** Damage, explosions, knockouts, fire and poison. */
import { clamp, hypot } from '../core/dmath.ts';
import { UNITS } from '../data/units.ts';
import type { Boom } from '../data/weapons.ts';
import { MODES } from './modes.ts';
import { hitProps } from './props.ts';
import { HELD } from './tanks.ts';
import type { Tank } from './types.ts';
import { DT, type World } from './world.ts';

/** Global shove strength. */
const KB = 0.78;
const PEACEFUL: Record<string, boolean> = { boomball: true, golf: true };

/** Distance from a point to the nearest hit circle, and that circle's damage multiplier. */
export function gapTo(t: Tank, x: number, y: number): [number, number] {
  let gap = hypot(t.x - x, t.y - y) - t.r, m = 1;
  const hull = UNITS[t.unit]?.hull;
  if (hull) for (const h of hull) {
    const g = hypot(t.x + h.dx * t.face - x, t.y + h.dy - y) - h.r;
    if (g < gap || (g < 0.6 && h.m > m)) { gap = Math.min(gap, g); m = h.m; }
  }
  return [gap, m];
}
export function touches(t: Tank, x: number, y: number, r: number): boolean {
  const dx = t.x - x, dy = t.y - y, rr = t.r + r;
  if (dx * dx + dy * dy < rr * rr) return true;
  const hull = UNITS[t.unit]?.hull;
  if (hull) for (const h of hull) {
    const hx = t.x + h.dx * t.face - x, hy = t.y + h.dy - y, hr = h.r + r;
    if (hx * hx + hy * hy < hr * hr) return true;
  }
  return false;
}

/** Applies damage. Returns what was actually dealt. */
export function hurt(w: World, t: Tank, amount: number, slot: number, weapon: string, kind = 'blast'): number {
  if (t.dead || t.hp <= 0 || !(amount > 0)) return 0;
  const s = w.s;
  if (slot >= 0 && slot !== t.slot) t.hitBy = slot;
  if (PEACEFUL[s.cfg.mode]) return 0;
  const victim = t.slot >= 0 ? s.players[t.slot] : null;
  const attacker = slot >= 0 ? s.players[slot] : null;
  let d = amount;
  if (victim) d *= victim.mods.armor;
  else d *= 1 - (UNITS[t.unit]?.armor ?? 0);
  let crit = false;
  if (attacker && attacker.team === t.team) {
    if (attacker.slot === t.slot) d *= 0.75;
    else if (w.coop) d *= 0.35;
  } else if (attacker && kind !== 'fall') {
    if (attacker.mods.crit > 0 && w.chance(attacker.mods.crit)) { d *= 1.7; crit = true; }
  }
  if (!attacker && slot < 0 && victim && w.coop) d *= [0.75, 1, 1.3][s.cfg.hard ?? 1];
  if (w.has('double')) d *= 2;
  if (w.has('glass') && kind !== 'fall') d = 999;
  d = Math.max(1, Math.round(d));
  if (t.shield > 0) {
    const a = Math.min(t.shield, d);
    t.shield -= a;
    d -= a;
    w.emit('shieldHit', { id: t.id, dmg: a, x: t.x, y: t.y, left: t.shield });
    if (d <= 0) return 0;
  }
  d = Math.min(d, t.hp);
  t.hp -= d;
  t.hurt = 24;
  if (victim) {
    victim.stats.taken += d;
    victim.ult = Math.min(100, victim.ult + d * 0.55 * victim.mods.ultGain);
    if (attacker === victim) victim.stats.self += d;
  }
  const foe = !!attacker && attacker.team !== t.team;
  if (attacker && foe) {
    attacker.stats.dmg += d;
    attacker.money += d * 3;
    attacker.ult = Math.min(100, attacker.ult + d * 0.65 * attacker.mods.ultGain);
    attacker.used['#dmg'] = (attacker.used['#dmg'] ?? 0) + d;
    if (attacker.used['#dmg'] > attacker.stats.best) attacker.stats.best = attacker.used['#dmg'];
    if (attacker.mods.leech > 0) heal(w, slot, d * attacker.mods.leech);
  }
  w.emit('hurt', { id: t.id, dmg: d, x: t.x, y: t.y + t.r, kind, crit, slot, w: weapon });
  if (t.hp <= 0) {
    if (victim && victim.critter === 'cat' && !t.saved) { t.hp = 1; t.saved = 1; w.emit('saved', { id: t.id, x: t.x, y: t.y }); }
    else { t.hp = 0; w.emit('ko', { id: t.id, x: t.x, y: t.y, slot, w: weapon }); creditKo(w, t, weapon); }
  }
  MODES[s.cfg.mode].damaged?.(w, t, d, slot, weapon);
  return d;
}

/** Heals the active or first living tank of a slot. */
export function heal(w: World, slot: number, amount: number): void {
  const t = w.s.tanks.find(k => k.slot === slot && !k.dead && k.hp > 0 && w.s.actors.includes(k.id)) ?? w.s.tanks.find(k => k.slot === slot && !k.dead && k.hp > 0);
  if (t) healTank(w, t, amount);
}
export function healTank(w: World, t: Tank, amount: number): void {
  const h = Math.min(Math.round(amount), t.maxHp - t.hp);
  if (h <= 0 || t.dead) return;
  t.hp += h;
  if (t.slot >= 0) w.s.players[t.slot].stats.heal += h;
  w.emit('heal', { id: t.id, hp: h, x: t.x, y: t.y + t.r });
}

/** Books a knockout for whoever caused it. */
export function creditKo(w: World, t: Tank, how: string): void {
  const s = w.s;
  const killer = t.hitBy >= 0 ? s.players[t.hitBy] : null;
  if (killer && killer.team !== t.team) {
    killer.stats.kos++;
    killer.money += 100;
    w.emit('credit', { slot: killer.slot, id: t.id, how });
  }
  if (s.flags[`ko${t.id}`]) return;
  s.flags[`ko${t.id}`] = 1;
  MODES[s.cfg.mode].knockout?.(w, t, killer && killer.team !== t.team ? killer.slot : -1, how);
}

/** The final bang when a knocked-out tank goes up. */
export function die(w: World, t: Tank): void {
  t.dead = true;
  w.emit('die', { id: t.id, x: t.x, y: t.y });
  const boss = !!UNITS[t.unit]?.boss;
  explode(w, t.x, t.y, { r: boss ? 9 : 4.4, dmg: boss ? 20 : 10, kb: boss ? 26 : 16, fx: boss ? 'nuke' : 'tank' }, t.hitBy, 'wreck');
  MODES[w.s.cfg.mode].tankDied?.(w, t);
}

export function explode(w: World, x: number, y: number, b: Boom, slot: number, weapon: string, mul = 1, rad = 1, immune = -1): void {
  const s = w.s;
  if (w.has('giant')) rad *= 1.5;
  // On a football pitch craters stay shallow, or the ball would spend the match in a hole.
  const R = b.r * rad * (s.cfg.mode === 'boomball' ? 0.42 : 1);
  const DR = (b.dr ?? b.r * 1.35 + 1) * rad;
  const attacker = slot >= 0 ? s.players[slot] : null;
  if (!b.noDig && R > 0) {
    const n = w.t.carve(x, y, R);
    if (attacker) attacker.stats.dug += n;
  }
  w.emit('boom', { x, y, r: R, fx: b.fx ?? 'std', w: weapon });

  const shooter = attacker ? s.tanks.find(t => t.slot === slot && !t.dead && s.actors.includes(t.id)) : undefined;
  for (const t of s.tanks) {
    if (t.dead || t.id === immune || t.st === HELD) continue;
    const [gap, m] = gapTo(t, x, y);
    if (gap > DR) continue;
    const k = clamp(1 - Math.max(0, gap) / DR, 0, 1);
    const direct = gap <= 0.4;
    // Knockback first, so a hit off a ledge counts even when it does little damage.
    const res = clamp((t.slot >= 0 ? s.players[t.slot].mods.kbRes : UNITS[t.unit]?.kbRes ?? 0), 0, 1);
    let ux = t.x - x, uy = t.y - y + 1.3;
    if (b.pull && shooter && shooter !== t) { ux = shooter.x - t.x; uy = Math.abs(ux) * 0.55; }
    const l = hypot(ux, uy) || 1;
    const v = b.kb * KB * (0.3 + 0.7 * k) * (1 - res) * (attacker ? attacker.mods.kb : 1);
    if (v > 1.2) {
      t.vx = clamp(t.vx + (ux / l) * v, -80, 80);
      t.vy = clamp(t.vy + (uy / l) * v, -80, 80);
      if (!t.fly) { t.ground = false; t.air = 0; }
    }
    const dealt = hurt(w, t, b.dmg * mul * (direct ? 1 : 0.18 + 0.82 * k) * m, slot, weapon, b.fx ?? 'std');
    if (m > 1.1 && dealt > 0) w.emit('weak', { id: t.id, x, y });
    if (dealt > 0 && attacker && attacker.team !== t.team) {
      if (b.leech) heal(w, slot, dealt * b.leech);
      if (attacker.mods.frost > 0 && !b.freeze) chill(w, t);
      if (attacker.mods.poison > 0) t.poison = Math.max(t.poison, 2);
      if (attacker.mods.chain > 0 && w.chance(attacker.mods.chain)) zap(w, t.x, t.y, slot, 10, 1, [t.id]);
    }
    if (b.freeze && !t.fly && !PEACEFUL[s.cfg.mode]) { t.frozen = Math.max(t.frozen, 1 + (s.actors.includes(t.id) ? 1 : 0)); w.emit('freeze', { id: t.id }); }
    if (b.poison && !PEACEFUL[s.cfg.mode] && !UNITS[t.unit]?.boss) { t.poison = Math.max(t.poison, b.poison); w.emit('poison', { id: t.id }); }
  }
  hitProps(w, x, y, DR, b, slot, mul);
  if (b.fire) splashFire(w, x, y, b.fire, slot, 13);
  else if (attacker && attacker.mods.ember > 0 && b.dmg >= 10 && b.fx !== 'frost') splashFire(w, x, y, 2 + attacker.mods.ember, slot, 9);
  if (b.freeze) w.t.paint(x, y, R + 2.4, 3);
  if (b.zap) zap(w, x, y, slot, b.dmg * 1.3 * mul, b.zap, []);
}

/** Penguin passive: the target starts its next turn with half a tank of fuel. */
function chill(w: World, t: Tank): void {
  w.s.flags[`chill${t.id}`] = 1;
  w.emit('chill', { id: t.id });
}

/** Lightning: hits the nearest tank in range, then hops on. */
export function zap(w: World, x: number, y: number, slot: number, dmg: number, hops: number, hit: number[]): void {
  if (hops <= 0) return;
  let best: Tank | null = null, bd = 24;
  for (const t of w.s.tanks) {
    if (t.dead || t.hp <= 0 || hit.includes(t.id) || (slot >= 0 && t.slot === slot)) continue;
    const d = hypot(t.x - x, t.y - y);
    if (d < bd) { bd = d; best = t; }
  }
  if (!best) return;
  w.emit('zap', { x0: x, y0: y, x1: best.x, y1: best.y });
  hurt(w, best, dmg, slot, 'tesla', 'zap');
  w.s.queue.push({ t: w.s.tick + 9, k: 'zap', x: best.x, y: best.y, slot, w: 'tesla', dmg: dmg * 0.8, from: best.id, left: hops - 1, hit: [...hit, best.id] });
}

export function splashFire(w: World, x: number, y: number, n: number, slot: number, speed: number): void {
  for (let i = 0; i < n; i++) addFlame(w, x, y + 0.6, w.range(-1, 1) * speed, w.range(0.25, 1.15) * speed, 130 + w.int(0, 60), slot);
}
export function addFlame(w: World, x: number, y: number, vx: number, vy: number, t: number, slot: number): void {
  const s = w.s;
  if (s.flames.length > 80) s.flames.shift();
  s.flames.push({ id: w.id(), x, y, vx, vy, t, slot, st: 0 });
}

export function flamesStep(w: World): void {
  const s = w.s;
  if (!s.flames.length) return;
  for (const f of s.flames) {
    f.t--;
    if (f.st === 0) {
      f.vy -= w.g * 0.85 * DT;
      f.vx += s.wind * 0.2 * DT;
      f.x += f.vx * DT;
      f.y += f.vy * DT;
      if (w.t.solid(f.x, f.y)) {
        for (let k = 0; k < 8 && w.t.solid(f.x, f.y); k++) { f.x -= f.vx * DT * 0.4; f.y -= f.vy * DT * 0.4; }
        f.st = 1; f.vx = 0; f.vy = 0;
      }
    } else if (f.t % 8 === 0 && !w.t.solid(f.x, f.y - 0.7)) f.st = 0;
    if (f.y < s.waterY) f.t = 0;
  }
  if (s.tick % 20 === 0) {
    for (const t of s.tanks) {
      if (t.dead || t.hp <= 0) continue;
      let n = 0, slot = -1;
      for (const f of s.flames) {
        const dx = f.x - t.x, dy = f.y - t.y, r = t.r + 1.1;
        if (dx * dx + dy * dy < r * r) { n++; slot = f.slot; }
      }
      if (n > 0) hurt(w, t, Math.min(4, 1 + n * 0.45), slot, 'fire', 'fire');
    }
    for (const p of s.props) {
      if ((p.k === 'barrel' || p.k === 'oil') && s.flames.some(f => hypot(f.x - p.x, f.y - p.y) < p.r + 0.9)) p.hp -= 1;
    }
  }
  s.flames = s.flames.filter(f => f.t > 0);
}

/** Poison, gas clouds and similar effects that tick once per turn. */
export function turnDamage(w: World): void {
  const s = w.s;
  for (const id of s.actors) {
    const t = w.tank(id);
    if (!t || t.dead || t.hp <= 0 || t.poison <= 0) continue;
    t.poison--;
    // Poison weakens but never finishes anyone off.
    const d = Math.min(7, t.hp - 1);
    if (d > 0) { t.hp -= d; w.emit('hurt', { id, dmg: d, x: t.x, y: t.y + t.r, kind: 'poison', slot: -1 }); }
  }
  for (const c of s.clouds) {
    c.t--;
    for (const t of s.tanks) {
      if (t.dead || t.hp <= 0 || hypot(t.x - c.x, t.y - c.y) > c.r + t.r) continue;
      hurt(w, t, 7, c.slot, 'acid', 'poison');
    }
  }
  s.clouds = s.clouds.filter(c => c.t > 0);
}
