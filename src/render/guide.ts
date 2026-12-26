/** The aim guide: dotted flight path, sights for called-in weapons, range rings, girder ghosts and the last shot's trace. */
import { SHELLS, WEAPONS } from '../data/weapons.ts';
import { launchSpeed, muzzle, normAngle } from '../sim/arms.ts';
import { putt, trace } from '../sim/trace.ts';
import type { Tank } from '../sim/types.ts';
import { HZ, type World } from '../sim/world.ts';
import { L, type C3 } from './fx.ts';
import { T, type Beam, type Beams, type Particles } from './particles.ts';

export interface Aim {
  id: number; w: string; a: number; p: number; x: number; y: number;
  /** Showdown: where the tank will be when it fires, and how it gets there. */
  from?: { x: number; y: number; path: number[] } | null;
}
const WHITE: C3 = [1.15, 1.15, 1.15];

/** Where a targeted weapon really lands after its range limit. */
export function clampTarget(t: Tank, w: string, x: number, y: number): { x: number; y: number; far: boolean } {
  const r = WEAPONS[w]?.range;
  if (!r) return { x, y, far: false };
  const d = Math.hypot(x - t.x, y - t.y);
  return d > r ? { x: t.x + ((x - t.x) / d) * r, y: t.y + ((y - t.y) / d) * r, far: true } : { x, y, far: false };
}

export class Guide {
  private pts: number[] = [];
  private key = '';
  private end: { x: number; y: number; hit: boolean; full: boolean } = { x: 0, y: 0, hit: false, full: false };
  private ghost: Beam | null = null;
  private b: Beams;
  constructor(b: Beams) { this.b = b; }

  /** Draws the guide for this frame. `full` shows the whole flight, for golf bots, Eagle Eye and the tutorial. */
  draw(w: World, t: Tank, aim: Aim, p: Particles, time: number, color: C3, seconds: number): void {
    const def = WEAPONS[aim.w];
    if (!def) return;
    const a = normAngle(aim.a);
    const eagle = t.eagle;
    if (aim.from) {
      // Everything below is drawn from the spot the tank is going to.
      const f = aim.from;
      t = { ...t, x: f.x, y: f.y };
      for (let i = 0; i < f.path.length; i += 2) p.draw(f.path[i], f.path[i + 1] - 1.6, 2.8, 1.1, T.dash, color, 0.85, 0, i + 3 < f.path.length ? Math.atan2(f.path[i + 3] - f.path[i + 1], f.path[i + 2] - f.path[i]) : 0);
      if (f.path.length) { p.draw(f.x, f.y, 2.9, 6.2 + Math.sin(time * 6) * 0.3, T.ring, color, 0.95, 0.3); }
    }
    if (eagle) seconds = 9;
    switch (def.aim) {
      case 'arc': {
        const golf = def.id === 'golf', key = `${def.id}|${a.toFixed(2)}|${aim.p.toFixed(1)}|${t.x.toFixed(2)}|${t.y.toFixed(2)}|${w.s.wind}|${seconds.toFixed(1)}|${w.s.tick % 30 === 0 ? w.s.tick : 0}`;
        if (key !== this.key) {
          this.key = key; this.pts = [];
          const rad = (a * Math.PI) / 180, v = launchSpeed(w, aim.p, golf ? 1 : def.spd ?? 1), n = Math.round(seconds * HZ);
          if (golf) { const r = putt(w, t.x, t.y + 0.4, Math.cos(rad) * v, Math.sin(rad) * v, this.pts, n); this.end = { x: r.x, y: r.y, hit: r.t < n, full: r.t < n }; }
          else {
            const m = muzzle(t, a), k = def.shell ?? 'pea', sh = SHELLS[k].model === 'none' ? 'pea' : k;
            const r = trace(w, sh, m.x, m.y, Math.cos(rad) * v, Math.sin(rad) * v, t.id, n, eagle, this.pts);
            this.end = { x: r.x, y: r.y, hit: r.tank !== null, full: r.t < n && !r.wet };
          }
        }
        const n = this.pts.length / 2, flow = (time * 9) % 1;
        for (let i = 0; i < n - 1; i++) {
          const f = i + flow, k = Math.floor(f), q = f - k;
          if (k >= n - 1) break;
          const x = this.pts[k * 2] + (this.pts[k * 2 + 2] - this.pts[k * 2]) * q, y = this.pts[k * 2 + 1] + (this.pts[k * 2 + 3] - this.pts[k * 2 + 1]) * q, u = f / n;
          p.draw(x, y, 2.9, 1.5 - u * 0.6, T.dot, WHITE, this.end.full ? 1 : 1 - u * u * 0.85);
        }
        if (this.end.full) p.draw(this.end.x, this.end.y, 3.2, 4.4 + Math.sin(time * 8) * 0.3, T.sight, this.end.hit ? [1.7, 0.42, 0.34] : color, 1);
        break;
      }
      case 'line': {
        const m = muzzle(t, a), r = Math.min(def.range ?? 60, def.id === 'laser' ? 150 : 60), c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180), n = Math.round(r / 2.6), wide = def.id === 'shotgun' ? 7 : def.id === 'flame' ? 5 : 0;
        for (let i = 0; i < n; i++) {
          const d = (i + (time * 5) % 1) * 2.6, u = d / r;
          if (def.id === 'laser') { if (d > r * seconds) break; p.draw(m.x + c * d, m.y + s * d, 2.9, 1.5, T.dash, [1.7, 0.4, 0.34], 1 - u * 0.6, 0, (a * Math.PI) / 180); continue; }
          for (const k of [-1, 1]) { const b = ((a + k * wide) * Math.PI) / 180; p.draw(m.x + Math.cos(b) * d, m.y + Math.sin(b) * d, 2.9, 1 - u * 0.3, T.dot, WHITE, 1 - u * 0.75); }
        }
        break;
      }
      case 'target': {
        const { x, y, far } = clampTarget(t, def.id, aim.x, aim.y), warn: C3 = [1.7, 0.42, 0.34];
        if (def.range) { const n = 44; for (let i = 0; i < n; i++) { const q = (i / n) * Math.PI * 2 + time * 0.12; p.draw(t.x + Math.cos(q) * def.range, t.y + Math.sin(q) * def.range, 2.6, 1.1, T.dash, WHITE, 0.55, 0, q + Math.PI / 2); } }
        if (def.id === 'girder') {
          const an = Math.round(aim.p / 25) * 45 * Math.PI / 180;
          for (let i = -6; i <= 6; i++) for (const k of [-0.75, 0.75]) p.draw(x + Math.cos(an) * i * 1.08 - Math.sin(an) * k, y + Math.sin(an) * i * 1.08 + Math.cos(an) * k, 3.1, 1.1, T.dash, [1.5, 0.95, 0.3], 0.95, 0, an);
          p.draw(x, y, 3.2, 2.2, T.dot, [1.5, 0.95, 0.3], 0.9);
          break;
        }
        const pulse = 1 + Math.sin(time * 7) * 0.05, col = far ? WHITE : warn;
        if (def.id === 'warp' || def.id === 'u_mole') { p.draw(x, y, 3.2, 7 * pulse, T.ring, L('#7fe4ff', 1.5), 0.95, 0.4); p.draw(x, y, 3.2, 4, T.sight, L('#9feaff', 1.3), 1); break; }
        if (def.id === 'portal') { const m = { x: t.x + Math.cos((a * Math.PI) / 180) * 8.5, y: t.y + 0.9 + Math.sin((a * Math.PI) / 180) * 8.5 }; p.draw(m.x, m.y, 3.2, 7 * pulse, T.ring, L('#ff9a4a', 1.7), 1, 0.3); p.draw(x, y, 3.2, 7 * pulse, T.ring, L('#4ab4ff', 1.7), 1, 0.3); break; }
        p.draw(x, y, 3.3, 7.5 * pulse, T.sight, col, 1, 0, time * 0.5);
        const wide = def.id === 'strike' ? 13 : def.id === 'meteor' ? 13 : def.id.startsWith('u_') && def.id !== 'u_moose' && def.id !== 'u_bear' && def.id !== 'u_cat' ? 9.5 : def.id === 'orbital' ? 7.5 : 0;
        if (wide) for (const k of [-1, 1]) { p.draw(x + k * wide, y, 3.2, 3, T.chevron, col, 0.9, 0, k > 0 ? Math.PI : 0); }
        // Arrows that fall towards the spot show it comes from above.
        if (def.id !== 'u_cat' && def.id !== 'u_bear') for (let i = 0; i < 3; i++) { const q = (time * 0.9 + i / 3) % 1; p.draw(x, y + 6 + (1 - q) * 13, 3.2, 2.4, T.chevron, col, Math.sin(q * Math.PI), 0, -Math.PI / 2); }
        if (def.id === 'u_bear') {
          const d = Math.hypot(x - t.x, y - t.y), tt = Math.max(0.85, Math.min(1.7, d / 38)), g = w.g, vx = (x - t.x) / tt, vy = (y - t.y) / tt + (g * tt) / 2;
          for (let i = 1; i < 16; i++) { const q = (i / 16) * tt; p.draw(t.x + vx * q, t.y + vy * q - (g * q * q) / 2, 3, 1.1, T.dot, WHITE, 0.9); }
        }
        break;
      }
      case 'self': {
        const q = (time * 0.9) % 1;
        p.draw(t.x, t.y, 3, 6 + q * 9, T.ring, color, (1 - q) * 0.9, 0.3);
        break;
      }
    }
  }
  /** Faint line along the previous shot, so players can correct from it. */
  trace(path: number[] | undefined, color: string): void {
    if (!path || path.length < 6) { this.hideTrace(); return; }
    if (this.ghost && this.ghost.p === path) return;
    this.hideTrace();
    this.ghost = this.b.add(path, 0.55, color, 99, { keep: true, core: 0, a: 0.34, z: -0.6, add: 0.1 });
  }
  hideTrace(): void { if (this.ghost) { this.ghost.keep = false; this.ghost.life = 0.4; this.ghost.t = 0; this.ghost = null; } }
}
