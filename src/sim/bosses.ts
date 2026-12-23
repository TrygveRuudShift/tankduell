/** Boss behaviour. Each boss cycles through telegraphed attacks and changes tune when it gets hurt. */
import { clamp, cos, DEG, hypot } from '../core/dmath.ts';
import { UNITS } from '../data/units.ts';
import { fire } from './arms.ts';
import { drive, search, targets, wobble } from './ai.ts';
import { explode } from './combat.ts';
import { addProp } from './props.ts';
import { makeShell } from './shells.ts';
import { place } from './tanks.ts';
import type { Brain, Tank } from './types.ts';
import type { World } from './world.ts';

/** Phase 0 above 66% health, 1 above 33%, 2 below. */
const rage = (t: Tank): number => { const k = t.hp / t.maxHp; return k > 0.66 ? 0 : k > 0.33 ? 1 : 2; };

function minion(w: World, unit: string, x: number, y: number): void {
  if (w.s.tanks.filter(k => !k.dead && k.team === 1).length > 6) return;
  w.emit('summon', { x, y });
  const t = addUnit(w, unit, x, y);
  t.ground = false;
}
function lob(w: World, t: Tank, b: Brain, gun: string, x: number, y: number): void {
  // Direct ballistic solution to a point with a comfortable 60 degree arc.
  b.i = 0; b.best = -1e9;
  search(w, t, b, [gun], 200);
  if (b.best < -1e8) { b.w = gun; b.a = x > t.x ? 60 : 120; b.p = clamp(Math.abs(x - t.x) * 0.45 + 20, 20, 100); }
  const e = UNITS[t.unit].skill * [1.3, 1, 0.6][w.s.cfg.hard ?? 1];
  b.a += wobble(w) * e; b.p = clamp(b.p + wobble(w) * e, 8, 100); b.x = x; b.y = y;
}
function aimAndFire(w: World, t: Tank, b: Brain, wait: number): boolean {
  t.aim += clamp(b.a - t.aim, -6, 6);
  t.face = cos(t.aim * DEG) >= 0 ? 1 : -1;
  if (++b.t < wait || Math.abs(b.a - t.aim) > 0.6) return false;
  fire(w, t, b.w, b.a, b.p, b.x, b.y);
  return true;
}

export function bossThink(w: World, t: Tank, b: Brain, time: number): void {
  if (time < 0) return;
  const foes = targets(w, t);
  if (!foes.length || time > 60 * 13) { t.mv = 0; b.st = 9; return; }
  const near = foes[0];
  if (b.st === 0) {
    // The attack is chosen once per turn. stT counts the boss's turns, so patterns rotate predictably.
    t.stT++;
    b.phase = rage(t);
    b.st = 1; b.t = 0; b.n = 0;
  }
  switch (UNITS[t.unit].boss) {
    case 'digger': digger(w, t, b, near, foes); break;
    case 'scorp': scorp(w, t, b, near, foes); break;
    case 'kraken': kraken(w, t, b, near, foes); break;
    case 'zepp': zepp(w, t, b, near, foes); break;
    case 'baron': baron(w, t, b, near, foes); break;
    default: b.st = 9;
  }
}

/** Burrows under a player and bursts out, or throws boulders. */
function digger(w: World, t: Tank, b: Brain, near: Tank, foes: Tank[]): void {
  const burrow = t.stT % 3 === 0 || (b.phase === 2 && t.stT % 2 === 0);
  if (burrow) {
    if (b.t === 0) w.emit('bossTell', { id: t.id, k: 'burrow', x: t.x, y: t.y });
    b.t++;
    if (b.t < 50) { if (b.t % 6 === 0) { w.t.carve(t.x, t.y - 3, 4.4); w.emit('dig', { x: t.x, y: t.y - 3 }); } return; }
    if (b.t === 50) { const prey = w.pick(foes); b.x = clamp(prey.x + w.range(-5, 5), 10, w.t.w - 10); w.emit('rumble', { x: b.x, y: w.t.floor(b.x, w.t.h - 1) }); t.fly = 1; t.y = -40; t.sy = -40; return; }
    if (b.t < 104) { t.y = -40; t.vx = 0; t.vy = 0; if (b.t % 9 === 0) w.emit('rumble', { x: b.x, y: w.t.floor(b.x, w.t.h - 1) }); return; }
    if (b.t === 104) {
      t.fly = 0;
      const y = Math.max(w.t.floor(b.x, w.t.h - 1), w.s.waterY + 4);
      explode(w, b.x, y - 1, { r: 7.5, dmg: 24, kb: 32, fx: 'stone' }, -1, 'burrow', 1, 1, t.id);
      place(w, t, b.x, y + 4);
      t.vy = 16;
      return;
    }
    if (t.ground && b.t > 130) b.st = 9;
    return;
  }
  if (b.st === 1) {
    b.mv = near.x > t.x ? 1 : -1; b.until = 50; b.x = -99; b.st = 2;
    return;
  }
  if (b.st === 2) { if (drive(w, t, b)) { b.st = 3; b.t = 0; lob(w, t, b, b.phase > 0 && t.stT % 2 ? 'e_mortar' : 'e_rock', near.x, near.y); } return; }
  if (b.st === 3 && aimAndFire(w, t, b, 26)) {
    b.n++;
    if (b.n <= b.phase) { const f = foes[b.n % foes.length]; b.t = 0; lob(w, t, b, 'e_mortar', f.x, f.y); return; }
    b.st = 9;
  }
}

/** Fast tail bolts, leaps, and a mine-dropping scuttle. */
function scorp(w: World, t: Tank, b: Brain, near: Tank, foes: Tank[]): void {
  if (t.stT % 3 === 2) {
    if (b.t++ === 0) { w.emit('bossTell', { id: t.id, k: 'leap', x: near.x, y: near.y }); return; }
    if (b.t < 45) return;
    if (b.t === 45) { const dx = near.x - t.x, T = clamp(Math.abs(dx) / 42, 0.9, 1.9); t.vx = clamp(dx / T, -60, 60); t.vy = clamp((near.y - t.y) / T + (w.g * T) / 2, 10, 60); t.ground = false; t.air = 0; b.n = 0; return; }
    if (t.ground && b.t > 60) { if (b.n++ === 0) explode(w, t.x, t.y - 3, { r: 5, dmg: 24, dr: 10, kb: 34, fx: 'stone' }, -1, 'leap', 1, 1, t.id); b.st = 9; }
    return;
  }
  if (b.st === 1) { b.mv = near.x > t.x === Math.abs(near.x - t.x) > 60 ? 1 : -1; b.until = 60; b.x = -99; b.st = 2; return; }
  if (b.st === 2) {
    if (b.phase > 0 && b.until % 22 === 0 && b.until > 0) { const m = addProp(w, 'mine', t.x, t.y, -1, 1); m.t = 110; m.vy = 7; m.vx = -b.mv * 4; }
    if (drive(w, t, b)) { b.st = 3; b.t = 0; lob(w, t, b, t.stT % 3 === 0 ? 'e_volley' : 'e_bolt', near.x, near.y); }
    return;
  }
  if (b.st === 3 && aimAndFire(w, t, b, 22)) {
    b.n++;
    if (b.n < 2 + b.phase && b.w === 'e_bolt') { const f = foes[b.n % foes.length]; b.t = 0; lob(w, t, b, 'e_bolt', f.x, f.y); return; }
    b.st = 9;
  }
}

/** Lives in the water: dives, resurfaces elsewhere, spits ink and raises waves. */
function kraken(w: World, t: Tank, b: Brain, near: Tank, foes: Tank[]): void {
  t.fly = 6;
  if (b.st === 1) {
    if (b.t++ === 0) { w.emit('bossTell', { id: t.id, k: 'dive', x: t.x, y: t.y }); w.emit('splash', { x: t.x, y: w.s.waterY, v: 5 }); }
    t.sy = -14; t.vy = -14;
    if (b.t < 46) return;
    // Surface in whichever pool is closest to the prey.
    const prey = w.pick(foes);
    let best = -1, bd = 1e9;
    for (let x = -2; x <= w.t.w + 2; x += 3) {
      const deep = w.t.floor(x, w.s.waterY + 1) < w.s.waterY - 3 && w.t.floor(clamp(x + 4, 0, w.t.w), w.s.waterY + 1) < w.s.waterY - 2 && w.t.floor(clamp(x - 4, 0, w.t.w), w.s.waterY + 1) < w.s.waterY - 2;
      if (!deep) continue;
      const d = Math.abs(x - prey.x) + w.range(0, 30);
      if (d < bd) { bd = d; best = x; }
    }
    if (best > -2.5 && bd < 1e8) t.x = best;
    t.sy = w.s.waterY + 4; t.y = w.s.waterY - 6; t.vy = 10; t.vx = 0;
    w.emit('splash', { x: t.x, y: w.s.waterY, v: 6 });
    b.st = 2; b.t = 0;
    return;
  }
  t.sy = w.s.waterY + 4;
  if (b.st === 2) { if (++b.t > 40) { b.st = 3; b.t = 0; if (t.stT % 3 === 0) { b.st = 5; w.emit('bossTell', { id: t.id, k: 'slam', x: near.x, y: near.y }); } else lob(w, t, b, t.stT % 2 ? 'e_ink' : 'e_ice', near.x, near.y); } return; }
  if (b.st === 3 && aimAndFire(w, t, b, 22)) {
    b.n++;
    if (b.n < 2 + b.phase) { const f = foes[b.n % foes.length]; b.t = 0; lob(w, t, b, b.n % 2 ? 'e_ink' : 'e_ice', f.x, f.y); return; }
    b.st = 9;
    return;
  }
  if (b.st === 5) {
    // Tentacle slam: three hits marching through a player.
    b.t++;
    if (b.t === 40) b.x = near.x;
    if (b.t > 40 && (b.t - 41) % 16 === 0 && b.n < 3 + b.phase) {
      const x = clamp(b.x + (b.n - 1) * 8 * (near.x > t.x ? 1 : -1), 4, w.t.w - 4), y = Math.max(w.t.floor(x, w.t.h - 1), w.s.waterY);
      w.emit('tentacle', { x, y });
      explode(w, x, y, { r: 4.4, dmg: 17, kb: 26, fx: 'stone' }, -1, 'tentacle', 1, 1, t.id);
      b.n++;
    }
    if (b.t > 120) b.st = 9;
  }
}

/** Sails overhead dropping bombs, fire and drones. */
function zepp(w: World, t: Tank, b: Brain, near: Tank, foes: Tank[]): void {
  if (b.st === 1) {
    if (t.stT % 3 === 0 && b.t === 0) { minion(w, 'drone', t.x - 7, t.y - 6); if (b.phase > 0) minion(w, 'drone', t.x + 7, t.y - 6); }
    b.t++;
    const goal = clamp(near.x + (t.stT % 2 ? 14 : -14), 10, w.t.w - 10);
    t.mv = Math.abs(goal - t.x) < 2 ? 0 : goal > t.x ? 1 : -1;
    if (t.mv === 0 || b.t > 170) { t.mv = 0; b.st = 2; b.t = 0; w.emit('bossTell', { id: t.id, k: 'bombs', x: near.x, y: near.y }); }
    return;
  }
  if (b.st === 2) {
    b.t++;
    const n = 5 + b.phase * 2;
    if (b.t > 30 && (b.t - 31) % 13 === 0 && b.n < n) {
      const f = foes[b.n % foes.length];
      const k = b.phase > 0 && b.n % 3 === 2 ? 'e_fire' : 'e_bomb';
      const T = Math.sqrt((2 * Math.max(8, t.y - f.y)) / w.g);
      const s = makeShell(w, k, k === 'e_fire' ? 'e_fire' : 'e_bombs', t.id, -1, t.x + w.range(-5, 5), t.y - 7, (f.x + w.range(-9, 9) - t.x) / T, 0);
      w.s.shells.push(s);
      w.emit('shot', { id: t.id, w: 'e_bombs', a: -90, p: 20, x: s.x, y: s.y, tx: f.x, ty: f.y });
      b.n++;
    }
    if (b.n >= n && b.t > 31 + n * 13 + 20) b.st = 9;
  }
}

/** The finale: rotates through everything, summons help and calls down a sky laser when angry. */
function baron(w: World, t: Tank, b: Brain, near: Tank, foes: Tank[]): void {
  const move = t.stT % 4;
  if (move === 0) {
    b.t++;
    if (b.t === 1) w.emit('bossTell', { id: t.id, k: 'summon', x: t.x, y: t.y + 8 });
    if (b.t === 30) { minion(w, b.phase > 1 ? 'ufoling' : 'drone', t.x - 9, t.y + 12); minion(w, b.phase > 0 ? 'rusher' : 'grunt', t.x + 9, t.y + 8); }
    if (b.t === 60) { t.shield = Math.max(t.shield, 20 + b.phase * 12); w.emit('shield', { id: t.id }); }
    if (b.t > 80) b.st = 9;
    return;
  }
  if (move === 2 && b.phase > 0) {
    b.t++;
    if (b.t === 1) { b.x = near.x; b.y = near.y; w.emit('bossTell', { id: t.id, k: 'laser', x: near.x, y: near.y }); }
    if (b.t === 20) { const s = makeShell(w, 'orbital', 'orbital', t.id, -1, b.x, b.y, 0, 0, 0.8); s.d = t.x > b.x ? 1 : -1; w.s.shells.push(s); }
    if (b.t > 60) b.st = 9;
    return;
  }
  if (b.st === 1) { b.mv = near.x > t.x === Math.abs(near.x - t.x) > 70 ? 1 : -1; b.until = 55; b.x = -99; b.st = 2; return; }
  if (b.st === 2) { if (drive(w, t, b)) { b.st = 3; b.t = 0; lob(w, t, b, ['e_volley', 'e_volley', 'e_rock', 'e_bolt'][move], near.x, near.y); } return; }
  if (b.st === 3 && aimAndFire(w, t, b, 24)) {
    b.n++;
    if (b.n <= b.phase) { const f = foes[b.n % foes.length]; b.t = 0; lob(w, t, b, b.n % 2 ? 'e_rock' : 'e_bolt', f.x, f.y); return; }
    if (b.phase === 2) fire(w, t, 'e_plasma', near.x > t.x ? 40 : 140, 70, near.x, near.y);
    b.st = 9;
  }
}
export { hypot };
import { addUnit } from './setup.ts';
