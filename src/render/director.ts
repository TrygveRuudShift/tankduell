/** Decides what the camera looks at: the tank whose turn it is, the shell in flight, the crater, the winner. */
import type { Ev, Shell, Tank } from '../sim/types.ts';
import { trace } from '../sim/trace.ts';
import { SHELLS } from '../data/weapons.ts';
import type { World } from '../sim/world.ts';
import type { Rig } from './camera.ts';

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
interface Shot { x: number; y: number; w: number; t: number; speed: number; tilt?: number; yaw?: number }

export class Director {
  rig: Rig;
  /** auto = direct everything, self = stay on the tank, all = whole map. */
  mode: 'auto' | 'self' | 'all' = 'auto';
  /** Leaves the camera to somebody else, such as a menu scene. */
  off = false;
  /** Tank to stay on while its player makes a secret plan, or -1. */
  focus = -1;
  private cine: Shot[] = [];
  private hit: { x: number; y: number; t: number; r: number } | null = null;
  private land: { x: number; y: number; t: number } | null = null;
  private landFor = -1; private age = 0; private quiet = 0; private last = -1;
  constructor(rig: Rig) { this.rig = rig; }

  /** A comfortable width for this screen shape: wide screens see more of the map, tall ones more sky. */
  get base(): number { return clamp(60 * this.rig.aspect, 66, 122); }
  reset(): void { this.cine = []; this.hit = null; this.land = null; this.landFor = -1; this.quiet = 0; this.last = -1; }
  queue(...s: Shot[]): void { this.cine.push(...s); }
  get busy(): boolean { return this.cine.length > 0; }
  skip(): void { this.cine = []; }

  /** Opening move: the whole battlefield, then each team, then the first tank. */
  intro(w: World): void {
    const W = w.t.w, all = Math.min(W * 1.05, this.base * 1.9);
    this.rig.look(W / 2, w.t.h * 0.42, all, 9); this.rig.ttilt = 13; this.rig.snap();
    const heroes = w.s.tanks.filter(t => t.slot >= 0 && !t.dead), foes = w.s.tanks.filter(t => t.slot < 0 && !t.dead);
    const mid = (l: Tank[]): { x: number; y: number } => ({ x: l.reduce((a, t) => a + t.x, 0) / l.length, y: l.reduce((a, t) => a + t.y, 0) / l.length });
    const n = this.base * 0.62;
    if (foes.length && heroes.length) { const f = mid(foes), h = mid(heroes); this.queue({ x: W / 2, y: w.t.h * 0.42, w: all * 0.94, t: 0.5, speed: 1.5, tilt: 12 }, { x: f.x, y: f.y + 5, w: n * 1.3, t: 0.95, speed: 3.6, tilt: 7, yaw: -5 }, { x: h.x, y: h.y + 5, w: n * 1.1, t: 0.6, speed: 3.6, tilt: 7, yaw: 5 }); }
    else this.queue({ x: W / 2, y: w.t.h * 0.42, w: all * 0.9, t: 1.75, speed: 1.2, tilt: 11 });
  }

  event(e: Ev, w: World): void {
    switch (e.e) {
      case 'boom': if (e.r > 1.6 && e.fx !== 'fizz') { const h = this.hit; this.hit = h && h.t > 0.75 && Math.hypot(h.x - e.x!, h.y - e.y!) < 40 ? { x: h.x + (e.x! - h.x) * 0.45, y: h.y + (e.y! - h.y) * 0.45, t: 1.15, r: Math.max(h.r, e.r) } : { x: e.x!, y: e.y!, t: 1.15, r: e.r }; } break;
      case 'ray': if (e.c === 'laser' || e.c === 'pellet') this.hit = { x: (e.x0 + e.x1) / 2, y: (e.y0 + e.y1) / 2, t: 0.9, r: Math.abs(e.x1 - e.x0) / 7 }; break;
      case 'warp': this.hit = { x: e.x1, y: e.y1, t: 0.7, r: 3 }; break;
      case 'turn': this.hit = null; this.rig.recenter(); break;
      case 'shot': if (e.w !== 'e_bombs') this.rig.recenter(); break;
      case 'goal': case 'holed': this.cine = [{ x: e.x!, y: e.y! + 4, w: this.base * 0.62, t: 1.5, speed: 4 }]; break;
      case 'summon': case 'bossTell': this.hit = { x: e.x!, y: e.y!, t: 0.9, r: 7 }; break;
      case 'zone': case 'acorn': if (w.s.turn > 0) this.queue({ x: e.x!, y: e.y! + 4, w: this.base * 0.85, t: 0.8, speed: 4 }); break;
      case 'crate': if (w.s.phase !== 'act' && w.s.turn > 1) this.hit = { x: e.x!, y: e.y! - 14, t: 0.65, r: 9 }; break;
    }
  }
  /** Close-up of a knockout. */
  ko(x: number, y: number): void { this.cine = [{ x, y: y + 2, w: this.base * 0.45, t: 0.85, speed: 7, tilt: 6 }]; }

  update(dt: number, w: World, lead: Shell | null): void {
    const s = w.s, R = this.rig, B = this.base;
    if (this.off) return;
    this.age += dt;
    if (this.hit && (this.hit.t -= dt) <= 0) this.hit = null;
    if (this.cine.length) {
      const c = this.cine[0];
      R.look(c.x, c.y, c.w, c.speed); R.ttilt = c.tilt ?? 9; R.tyaw = c.yaw ?? 0;
      if ((c.t -= dt) <= 0) this.cine.shift();
      return;
    }
    R.tyaw = 0; R.ttilt = 9;
    const wide = Math.min(w.t.w * 1.04, B * 1.9);
    if (s.phase === 'over') {
      const win = s.tanks.filter(t => !t.dead && (s.winner < 0 || t.team === s.winner));
      if (win.length) { R.frame(win, 15, B * 0.42, B * 1.2, 2); R.tyaw = Math.sin(this.age * 0.4) * 8; R.ttilt = 6; } else R.look(w.t.w / 2, w.t.h * 0.4, wide, 1.6);
      return;
    }
    if (this.mode === 'all') { R.look(w.t.w / 2, w.t.h * 0.42, wide, 3); return; }
    const f = this.focus >= 0 ? w.tank(this.focus) : undefined;
    if (f && !f.dead) { this.home(w, f); return; }
    const a = w.active();
    if (lead && s.phase !== 'ready') { this.follow(w, lead); return; }
    this.landFor = -1;
    if (this.hit) { R.look(this.hit.x, this.hit.y + 3, clamp(B * 0.72 + this.hit.r * 3, B * 0.72, B * 1.35), 3.2); this.quiet = 0; return; }
    // Anyone still tumbling is worth watching.
    const loose = s.tanks.filter(t => !t.dead && !t.ground && !t.fly && Math.hypot(t.vx, t.vy) > 6 && t !== a);
    if (loose.length && s.phase !== 'aim') { R.frame(loose, 26, B * 0.72, B * 1.3, 4); return; }
    if (s.phase === 'intro') { R.look(w.t.w / 2, w.t.h * 0.42, wide, 2); return; }
    if (s.actors.length > 1 || (!a && s.phase !== 'barrier')) {
      // The robots' turn: keep on whichever is doing something.
      const busy = s.actors.map(id => w.tank(id)).filter((t): t is Tank => !!t && !t.dead && !!t.brain && t.brain.st < 9 && t.brain.st > 0);
      const list = busy.length ? busy.slice(0, 2) : s.actors.map(id => w.tank(id)).filter((t): t is Tank => !!t && !t.dead);
      if (list.length) R.frame(list, 30, B * 0.8, B * 1.4, 2.8);
      return;
    }
    if (!a) { R.look(w.t.w / 2, w.t.h * 0.42, wide, 2); return; }
    if (this.last !== a.id) { this.last = a.id; this.quiet = 0; }
    this.home(w, a);
  }

  /** Resting view on a turn: the active tank and, when they fit, whoever it is most likely to shoot at. */
  private home(w: World, a: Tank): void {
    const R = this.rig, B = this.base, max = Math.min(w.t.w * 1.02, B * (R.aspect > 1.3 ? 1.55 : 1.4));
    if (this.mode === 'self') { R.look(a.x + a.face * 8, a.y + 6, B * 0.6, 4); return; }
    const goal = w.s.cfg.mode === 'golf' ? w.s.props.find(p => p.k === 'hole') : w.s.cfg.mode === 'boomball' ? w.s.props.find(p => p.k === 'ball') : undefined;
    let t: { x: number; y: number } | null = goal ?? null, d = 1e9;
    if (!t) for (const k of w.s.tanks) { if (k.dead || k.team === a.team || k.y < -20) continue; const q = Math.hypot(k.x - a.x, k.y - a.y); if (q < d) { d = q; t = k; } }
    const pad = R.aspect > 1.9 ? 13 : 17;
    if (t) { const need = Math.max(Math.abs(t.x - a.x) + pad * 2, (Math.abs(t.y - a.y) + 19) * R.aspect / R.room); if (need < max) { R.look((t.x + a.x) / 2, (t.y + a.y) / 2 + 4, Math.max(B * 0.92, need), 2.9); return; } }
    const dir = t ? Math.sign(t.x - a.x) : a.face, ww = Math.min(max, B * 1.15);
    R.look(a.x + dir * ww * 0.3, a.y + 6, ww, 2.9);
  }

  /** Follows a shot and drifts ahead to where it will come down. */
  private follow(w: World, s: Shell): void {
    const R = this.rig, B = this.base, sp = SHELLS[s.k];
    if (s.k === 'orbital' || s.k === 'quake') { R.look(s.x, s.y + 8, B, 3); return; }
    if (s.st === 1 && (s.k === 'hole' || s.k === 'volcano' || s.k === 'disco' || s.k === 'twister')) { R.look(s.x, s.y + 6, B * 0.95, 3.4); return; }
    if (s.k === 'ufo') { R.look(s.x, s.y - 9, B * 0.8, 4); return; }
    const free = s.st === 0 && s.k !== 'homing' && s.k !== 'bee';
    if (free && (this.landFor !== s.id || w.s.tick % 6 === 0)) { const r = trace(w, s.k, s.x, s.y, s.vx, s.vy, s.own, 420); this.land = { x: r.x, y: Math.max(r.y, w.s.waterY), t: r.t / 60 }; this.landFor = s.id; }
    if (!free) this.land = null;
    const v = Math.hypot(s.vx, s.vy), lead = Math.min(0.32, 14 / (v + 1));
    let x = s.x + s.vx * lead, y = s.y + s.vy * lead * 0.6, ww = B * 0.95;
    const L = this.land;
    if (L) {
      const dx = Math.abs(L.x - s.x), dy = Math.abs(L.y - s.y), need = Math.max(dx + 40, (dy + 36) * R.aspect), k = clamp((1.5 - L.t) / 0.9, 0, 1);
      if (need < B * 1.6) { x = (L.x + s.x) / 2; y = (L.y + s.y) / 2 + 3; ww = Math.max(B * 0.9, need); }
      else { x += (L.x - x) * k * 0.62; y += (L.y - y) * k * 0.62; ww = B * (1 + k * 0.25); }
    }
    // Several shells at once: open up enough to keep the group in view.
    const pack = w.s.shells.filter(k => k.w === s.w && k.k !== 'bee');
    if (pack.length > 1 && pack.length < 16) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const k of pack) { x0 = Math.min(x0, k.x); x1 = Math.max(x1, k.x); y0 = Math.min(y0, k.y); y1 = Math.max(y1, k.y); } if (x1 - x0 < B * 1.4) { x = x * 0.4 + ((x0 + x1) / 2) * 0.6; y = y * 0.4 + ((y0 + y1) / 2) * 0.6; ww = Math.max(ww, Math.min(B * 1.6, Math.max(x1 - x0 + 36, (y1 - y0 + 30) * R.aspect))); } }
    R.look(x, y, ww, sp.r > 2 || v > 60 ? 5.4 : 4.4);
  }
}
