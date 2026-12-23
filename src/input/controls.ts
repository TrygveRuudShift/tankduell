/** Mouse, touch, keyboard and gamepad. Turns all of them into calls on the running session and moves of the camera. */
import { WEAPONS } from '../data/weapons.ts';
import { CRITTER } from '../data/critters.ts';
import type { Options } from '../game/progress.ts';
import { isUlt, type Session } from '../game/session.ts';
import type { GameView } from '../render/view.ts';
import { normAngle } from '../sim/arms.ts';
import type { Dir } from '../sim/types.ts';

export type Action = 'arsenal' | 'pause' | 'mute' | 'camera' | 'emote' | 'confirm' | 'back' | 'lock';
export interface ControlHost {
  session: Session | null; view: GameView; readonly opt: Options;
  /** A menu, dialogue or other overlay has the player's attention. */
  readonly busy: boolean;
  act(a: Action): void;
  /** The player changed the aim or weapon. */
  aimed(): void;
  clicked(kind: 'aim' | 'fire' | 'jump' | 'weapon' | 'no'): void;
  /** Showdown: changes the planned move, or flips the planned jump. */
  planMove(d: number, jump: boolean): void;
}
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const DEG = Math.PI / 180;

export class Controls {
  private h: ControlHost;
  private el: HTMLElement;
  private ptr = new Map<number, { x: number; y: number; sx: number; sy: number }>();
  private mode: 'none' | 'aim' | 'pan' | 'pinch' = 'none';
  private before: { a: number; p: number; x: number; y: number } | null = null;
  private gap = 0;
  private held = new Set<string>();
  private pads: Record<number, Dir> = {};
  private padDrive: Dir = 0;
  private hold = 0;
  private jets = false;
  private gp: Record<number, boolean> = {};
  /** Hold-to-charge progress, 0..1, or -1 when idle. */
  charge = -1;
  /** Held fast-forward button. */
  ff = false;
  /** Last thing the player used, so hints can name the right control. */
  touch = matchMedia('(pointer: coarse)').matches;

  constructor(el: HTMLElement, host: ControlHost) {
    this.el = el; this.h = host;
    el.addEventListener('pointerdown', e => this.down(e)); el.addEventListener('pointermove', e => this.move(e));
    for (const k of ['pointerup', 'pointercancel'] as const) el.addEventListener(k, e => this.up(e));
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { e.preventDefault(); if (!this.h.session || this.h.busy) return; const R = this.h.view.rig; R.zoom = clamp(R.zoom * Math.exp(-clamp(e.deltaY, -120, 120) * 0.0016), 0.5, 2.6); }, { passive: false });
    addEventListener('keydown', e => this.key(e)); addEventListener('keyup', e => { this.held.delete(e.code); if (e.code === 'Space' || e.code === 'Enter') this.fireUp(); if (e.code === 'KeyW') this.jumpUp(); });
    addEventListener('blur', () => { this.held.clear(); this.pads = {}; this.fireUp(); this.jumpUp(); });
  }

  // ------------------------------------------------------------ pointer
  private down(e: PointerEvent): void {
    this.touch = e.pointerType !== 'mouse';
    if (this.h.busy || !this.h.session) return;
    this.el.setPointerCapture(e.pointerId);
    this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    if (this.ptr.size === 2) { this.cancelAim(); this.mode = 'pinch'; this.gap = this.span(); return; }
    if (this.ptr.size > 2) return;
    const s = this.h.session, a = s.cur;
    if (e.button === 0 && a && s.actor && (s.world.s.phase === 'aim' || s.planSlot >= 0) && WEAPONS[a.w]?.aim !== 'self') { this.mode = 'aim'; this.before = { a: a.a, p: a.p, x: a.x, y: a.y }; if (this.h.opt.aim !== 'sling' || WEAPONS[a.w].aim === 'target') this.aimAt(e.clientX, e.clientY); }
    else this.mode = 'pan';
  }
  private move(e: PointerEvent): void {
    const p = this.ptr.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (this.mode === 'aim') this.aimAt(e.clientX, e.clientY, p);
    else if (this.mode === 'pan') this.pan(dx, dy);
    else if (this.mode === 'pinch' && this.ptr.size >= 2) { const g = this.span(), R = this.h.view.rig; R.zoom = clamp(R.zoom * (g / Math.max(20, this.gap)), 0.5, 2.6); this.gap = g; this.pan(dx / 2, dy / 2); }
  }
  private up(e: PointerEvent): void {
    this.ptr.delete(e.pointerId);
    if (this.mode === 'pinch' && this.ptr.size) return;
    if (this.mode === 'aim') { this.h.clicked('aim'); this.h.aimed(); }
    this.mode = 'none'; this.before = null;
  }
  private span(): number { const [a, b] = [...this.ptr.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }
  private pan(dx: number, dy: number): void { const R = this.h.view.rig, k = R.w / this.el.clientWidth; R.panX = clamp(R.panX - dx * k, -160, 160); R.panY = clamp(R.panY + dy * k, -60, 90); }
  private cancelAim(): void { const a = this.h.session?.cur; if (this.mode === 'aim' && a && this.before) Object.assign(a, this.before); this.before = null; }

  /** Points the gun. Dragging out from the tank sets direction and power in one move. */
  private aimAt(px: number, py: number, from?: { sx: number; sy: number }): void {
    const s = this.h.session!, a = s.cur, t = s.actor;
    if (!a || !t) { this.mode = 'none'; return; }
    const r = this.el.getBoundingClientRect(), R = this.h.view.rig, def = WEAPONS[a.w], q = R.toWorld((px - r.left) / r.width, (py - r.top) / r.height);
    if (def.aim === 'target') { a.x = clamp(q.x, 0, s.world.t.w); a.y = clamp(q.y, s.world.s.waterY - 2, s.world.t.h + 20); this.h.aimed(); return; }
    let dx = q.x - t.x, dy = q.y - t.y - 0.7, full = clamp(R.w * 0.3, 24, 48);
    if (this.h.opt.aim === 'sling') {
      if (!from) return;
      const k = R.w / r.width; dx = (from.sx - px) * k; dy = -(from.sy - py) * k; full = Math.min(R.w, R.height) * 0.42;
    }
    const d = Math.hypot(dx, dy);
    if (d < 2.6) return;
    a.a = normAngle(Math.atan2(dy, dx) / DEG);
    if (def.aim === 'arc' && this.h.opt.fire !== 'hold') a.p = clamp((d / full) * 100, 6, 100);
    this.h.aimed();
  }

  // ------------------------------------------------------------ actions shared by buttons, keys and pads
  get dir(): Dir { const l = this.held.has('KeyA') || Object.values(this.pads).includes(-1), r = this.held.has('KeyD') || Object.values(this.pads).includes(1); return l === r ? this.padDrive : l ? -1 : 1; }
  /** On-screen drive buttons. 0 lets go. */
  press(id: number, d: Dir): void { if (d) this.pads[id] = d; else delete this.pads[id]; }
  jumpDown(): void {
    const s = this.h.session, t = s?.actor;
    if (s && s.planSlot >= 0) { this.h.planMove(0, true); return; }
    if (!s || !t || s.turnSlot < 0) return;
    if (t.jet > 0 && !t.ground) { this.jets = true; s.thrust(true); return; }
    this.h.clicked('jump');
    if (t.jet > 0) { this.jets = true; s.jump(this.dir); s.thrust(true); return; }
    s.jump(this.dir);
  }
  jumpUp(): void { if (this.jets) { this.jets = false; this.h.session?.thrust(false); } }
  fireDown(): void {
    const s = this.h.session;
    if (!s) return;
    if (s.planSlot >= 0) { this.h.act('lock'); return; }
    if (s.world.canTrigger() && s.turnSlot >= 0) { s.trigger(); this.h.clicked('fire'); return; }
    if (s.turnSlot < 0 || s.world.s.phase !== 'aim') return;
    if (this.h.opt.fire === 'hold' && s.cur && WEAPONS[s.cur.w].aim === 'arc') { if (this.charge < 0) this.charge = 0; return; }
    this.fire();
  }
  fireUp(): void { if (this.charge < 0) return; this.charge = -1; this.fire(); }
  private fire(): void { const s = this.h.session!; if (s.fire()) this.h.clicked('fire'); else this.h.clicked('no'); }
  /** Weapons in the order the cards show them. */
  static order(s: Session, slot: number): string[] { const p = s.world.s.players[slot]; return Object.keys(p.ammo).filter(k => p.ammo[k] !== 0 && WEAPONS[k]).sort((a, b) => (a === 'pea' ? -1 : b === 'pea' ? 1 : WEAPONS[a].tier - WEAPONS[b].tier || (a < b ? -1 : 1))); }
  cycle(d: number): void { const s = this.h.session, a = s?.cur, t = s?.actor; if (!s || !a || !t) return; const l = Controls.order(s, t.slot), i = l.indexOf(a.w); if (l.length && s.select(l[(Math.max(0, i) + d + l.length) % l.length])) { this.h.clicked('weapon'); this.h.aimed(); } }
  ult(): void { const s = this.h.session, t = s?.actor; if (!s || !t) return; const u = CRITTER[s.world.s.players[t.slot].critter].ult; if (s.cur && isUlt(s.cur.w)) s.select(Controls.order(s, t.slot)[0]); else if (!s.select(u)) { this.h.clicked('no'); return; } this.h.clicked('weapon'); this.h.aimed(); }
  /** Moves angle and power by hand, from the nudge buttons and arrow keys. */
  nudge(da: number, dp: number): void {
    const s = this.h.session, a = s?.cur, t = s?.actor;
    if (!s || !a || !t || (s.world.s.phase !== 'aim' && s.planSlot < 0)) return;
    const def = WEAPONS[a.w];
    if (def.aim === 'target' && a.w !== 'girder') { a.x = clamp(a.x - da * 0.7, 0, s.world.t.w); a.y = clamp(a.y + dp * 0.7, 0, s.world.t.h + 20); }
    else if (a.w === 'girder') { a.p = ((Math.round(a.p / 25) + Math.sign(da || dp)) * 25 + 100) % 100; }
    else { a.a = normAngle(a.a + da); a.p = clamp(a.p + dp, 6, 100); }
    this.h.aimed();
  }

  // ------------------------------------------------------------ keyboard
  private key(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return;
    this.touch = false;
    if (e.code === 'Escape') { this.h.act('back'); e.preventDefault(); return; }
    if (e.code === 'KeyM' && !e.repeat) { this.h.act('mute'); return; }
    if (this.h.busy || !this.h.session) { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && tag !== 'BUTTON') { this.h.act('confirm'); e.preventDefault(); } return; }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Enter'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    // A button that still has focus from a click must not swallow the fire key.
    if (tag === 'BUTTON') (e.target as HTMLElement).blur();
    this.held.add(e.code);
    switch (e.code) {
      case 'Space': case 'Enter': this.fireDown(); break;
      case 'KeyF': if (this.h.session.world.canTrigger()) this.fireDown(); break;
      case 'KeyW': this.jumpDown(); break;
      case 'KeyQ': this.cycle(-1); break;
      case 'KeyE': this.cycle(1); break;
      case 'KeyR': this.ult(); break;
      case 'Tab': case 'KeyX': this.h.act('arsenal'); break;
      case 'KeyC': this.h.act('camera'); break;
      case 'KeyV': this.h.act('emote'); break;
      case 'KeyP': this.h.act('pause'); break;
      default: if (/^Digit[1-9]$/.test(e.code)) { const s = this.h.session, t = s.actor; if (t && s.select(Controls.order(s, t.slot)[Number(e.code[5]) - 1])) { this.h.clicked('weapon'); this.h.aimed(); } }
    }
  }

  // ------------------------------------------------------------ every frame
  frame(dt: number): void {
    const s = this.h.session;
    this.gamepad(dt);
    if (!s) return;
    if (this.h.busy) { s.fast = false; if (s.turnSlot >= 0) s.drive(0); return; }
    s.drive(s.turnSlot >= 0 ? this.dir : 0);
    const k = this.held;
    s.fast = s.turnSlot < 0 && (this.ff || k.has('Space'));
    if (s.planSlot >= 0 && this.dir) this.h.planMove(this.dir * dt * 0.9, false);
    const ax = (k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0), py = (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0);
    if (ax || py) { this.hold += dt; const fine = k.has('ShiftLeft') || k.has('ShiftRight') ? 0.18 : 1, v = Math.min(1, 0.18 + this.hold * 1.1) * fine; if (s.cur?.w === 'girder') { if (this.hold === dt) this.nudge(ax, py); } else this.nudge(ax * 62 * v * dt, py * 58 * v * dt); } else this.hold = 0;
    if (this.charge >= 0 && s.cur) { this.charge = Math.min(1, this.charge + dt / 1.35); s.cur.p = 8 + this.charge * 92; this.h.aimed(); if (s.turnSlot < 0) this.charge = -1; }
  }

  private gamepad(dt: number): void {
    const g = navigator.getGamepads?.()?.find(q => q && q.connected);
    if (!g) return;
    const s = this.h.session, hit = (i: number): boolean => { const d = !!g.buttons[i]?.pressed, was = this.gp[i]; this.gp[i] = d; return d && !was; }, off = (i: number): boolean => { const was = this.gp[i]; return !!was && !g.buttons[i]?.pressed; };
    const x = g.axes[0] ?? 0, rx = g.axes[2] ?? 0, ry = -(g.axes[3] ?? 0);
    const upA = off(0), upB = off(1), start = hit(9), a = hit(0), b = hit(1), xb = hit(2), yb = hit(3), lb = hit(4), rb = hit(5), sel = hit(8);
    this.padDrive = Math.abs(x) > 0.45 ? (x > 0 ? 1 : -1) : 0;
    if (start) this.h.act('pause');
    if (this.h.busy || !s) { if (a) { const f = document.activeElement as HTMLElement | null; if (f?.tagName === 'BUTTON') f.click(); else this.h.act('confirm'); } if (b) this.h.act('back'); return; }
    if (a) this.fireDown(); if (upA) this.fireUp(); if (b) this.jumpDown(); if (upB) this.jumpUp(); if (xb) this.h.act('arsenal'); if (yb) this.ult(); if (lb) this.cycle(-1); if (rb) this.cycle(1); if (sel) this.h.act('camera');
    const c = s.cur, t = s.actor;
    if (!c || !t) return;
    const m = Math.hypot(rx, ry), dl = g.buttons[14]?.pressed ? 1 : g.buttons[15]?.pressed ? -1 : 0, dp = g.buttons[12]?.pressed ? 1 : g.buttons[13]?.pressed ? -1 : 0, tr = (g.buttons[7]?.value ?? 0) - (g.buttons[6]?.value ?? 0);
    if (m > 0.35) { if (WEAPONS[c.w].aim === 'target') this.nudge(-rx * 70 * dt, ry * 70 * dt); else { c.a = normAngle(Math.atan2(ry, rx) / DEG); this.h.aimed(); } }
    if (dl || dp || Math.abs(tr) > 0.1) this.nudge(dl * 22 * dt, (dp * 26 + tr * 50) * dt);
  }
}
