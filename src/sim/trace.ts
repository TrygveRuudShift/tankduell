/** Predicts where a shell goes without touching the world. Used by the bots and by the aim guide. */
import { clamp, hypot } from '../core/dmath.ts';
import { SHELLS } from '../data/weapons.ts';
import { touches } from './combat.ts';
import { reflect } from './shells.ts';
import { HELD } from './tanks.ts';
import type { Hit } from './terrain.ts';
import type { Tank } from './types.ts';
import { DT, WIND_K, type World } from './world.ts';

export interface Trace { x: number; y: number; t: number; tank: Tank | null; wet: boolean; vx: number; vy: number }

export function trace(w: World, k: string, x: number, y: number, vx: number, vy: number, own: number, maxTicks: number, calm = false, pts?: number[]): Trace {
  const sp = SHELLS[k];
  const g = w.g * (sp.g ?? 1), wind = calm ? 0 : w.s.wind * WIND_K * (sp.wind ?? 1);
  const boomer = sp.brain === 'boomer' ? (vx < 0 ? -1 : 1) : 0;
  const ghost = sp.hit === 'pass';
  const ball = w.s.cfg.mode === 'boomball' ? w.s.props.find(p => p.k === 'ball') : undefined;
  for (let i = 1; i <= maxTicks; i++) {
    if (boomer && i > 10) vx -= boomer * 46 * DT * (0.6 + 0.4 * w.s.grav);
    vy -= g * DT;
    vx += wind * DT;
    const ox = x, oy = y;
    x += vx * DT;
    y += vy * DT;
    if (pts && i % 3 === 0) pts.push(x, y);
    if (y < w.s.waterY) return { x, y, t: i, tank: null, wet: true, vx, vy };
    if (x < -60 || x > w.t.w + 60) return { x, y, t: i, tank: null, wet: true, vx, vy };
    for (const t of w.s.tanks) {
      if (t.dead || t.st === HELD || (t.id === own && i < 14)) continue;
      if (touches(t, x, y, sp.r) || touches(t, (x + ox) / 2, (y + oy) / 2, sp.r)) return { x, y, t: i, tank: t, wet: false, vx, vy };
    }
    if (ball && hypot(ball.x - x, ball.y - y) < ball.r + sp.r) return { x, y, t: i, tank: null, wet: false, vx, vy };
    if (!ghost && y < w.t.h && (w.t.sample((x + ox) / 2, (y + oy) / 2) > 0 || w.t.sample(x, y) > 0)) return { x: (x + ox) / 2, y: (y + oy) / 2, t: i, tank: null, wet: false, vx, vy };
  }
  return { x, y, t: maxTicks, tank: null, wet: false, vx, vy };
}

const H: Hit = { pen: 0, nx: 0, ny: 0, mat: 0 };
export interface Putt { x: number; y: number; holed: boolean; wet: boolean; t: number }
/** Follows a golf shot through its bounces to where it stops. Mirrors the golf shell in shells.ts. */
export function putt(w: World, x: number, y: number, vx: number, vy: number, pts?: number[], maxTicks = 900): Putt {
  const sp = SHELLS.golf, hole = w.s.props.find(p => p.k === 'hole');
  const b = { x, y, vx, vy };
  let still = 0;
  for (let i = 1; i <= maxTicks; i++) {
    const v = hypot(b.vx, b.vy);
    if (hole && v <= 26 && hypot(b.x - hole.x, b.y - hole.y) <= hole.r + 0.7) return { x: b.x, y: b.y, holed: true, wet: false, t: i };
    if (v < 3 && i > 20 && w.t.circle(b.x, b.y - 0.15, sp.r, H)) { still++; b.vx *= 0.9; b.vy *= 0.9; if (still > 16) return { x: b.x, y: b.y, holed: false, wet: false, t: i }; }
    else if (still > 0) still--;
    b.vy -= w.g * DT;
    b.vx += w.s.wind * WIND_K * DT;
    const n = clamp(Math.ceil((hypot(b.vx, b.vy) * DT) / 0.45), 1, 14);
    for (let k = 0; k < n; k++) {
      b.x += (b.vx * DT) / n; b.y += (b.vy * DT) / n;
      if (b.y < w.s.waterY || b.x < -20 || b.x > w.t.w + 20) return { x: b.x, y: b.y, holed: false, wet: true, t: i };
      if (w.t.circle(b.x, b.y, sp.r, H)) reflect(w, b, sp.r, sp.e!, sp.f!);
    }
    if (pts && i % 3 === 0) pts.push(b.x, b.y);
  }
  return { x: b.x, y: b.y, holed: false, wet: false, t: maxTicks };
}
