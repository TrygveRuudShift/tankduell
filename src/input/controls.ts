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
  clicked(kind: 'aim' | 'fire' | 'jump' | 'weapon' | 'no' | 'menu'): void;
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
  /** Seconds until a held direction moves the highlight again. */
  private again = 0;
  private way = '';
  /** Hold-to-charge progress, 0..1, or -1 when idle. */
  charge = -1;
  /** Held fast-forward button. */
  ff = false;
  /** Last thing the player used, so hints can name the right control. */
  touch = matchMedia('(pointer: coarse)').matches;
  pad = false;

  constructor(el: HTMLElement, host: ControlHost) {
    this.el = el; this.h = host;
    el.addEventListener('pointerdown', e => this.down(e)); el.addEventListener('pointermove', e => this.move(e));
    for (const k of ['pointerup', 'pointercancel'] as const) el.addEventListener(k, e => this.up(e));
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { e.preventDefault(); if (!this.h.session || this.h.busy) return; const R = this.h.view.rig; R.zoom = clamp(R.zoom * Math.exp(-clamp(e.deltaY, -120, 120) * 0.0016), 0.5, 2.6); }, { passive: false });
    addEventListener('keydown', e => this.key(e)); addEventListener('keyup', e => { this.held.delete(e.code); if (e.code === 'Space' || e.code === 'Enter') this.fireUp(); if (e.code === 'KeyW') this.jumpUp(); });
    addEventListener('pointerdown', () => document.body.classList.remove('hop'), { capture: true, passive: true });
    addEventListener('blur', () => { this.held.clear(); this.pads = {}; this.fireUp(); this.jumpUp(); });
  }

  // ------------------------------------------------------------ pointer
  private down(e: PointerEvent): void {
    this.touch = e.pointerType !== 'mouse'; this.pad = false;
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
    this.touch = this.pad = false;
    if (e.code === 'Escape') { this.h.act('back'); e.preventDefault(); return; }
    if (e.code === 'KeyM' && !e.repeat) { this.h.act('mute'); return; }
    const at = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.code);
    if (at >= 0 && (this.h.busy || !this.h.session)) { e.preventDefault(); this.hop([-1, 1, 0, 0][at], [0, 0, -1, 1][at]); return; }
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

  // ------------------------------------------------------------ menus without a pointer
  /** Moves the highlight to the nearest button in a direction. Only what can be seen counts, plus the rest of the same list. */
  hop(dx: number, dy: number): void {
    document.body.classList.add('hop');
    const now = document.activeElement as HTMLElement | null, here = now && now !== document.body && now.matches('button, input') && now.getClientRects().length ? now : null;
    if (dx && here instanceof HTMLInputElement && here.type === 'range') { if (dx > 0) here.stepUp(); else here.stepDown(); here.dispatchEvent(new Event('input', { bubbles: true })); return; }
    const list = here?.closest('.scroll'), seen = (e: HTMLElement): boolean => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!t && e.contains(t); };
    const all = [...document.querySelectorAll<HTMLElement>('#ui button:not(:disabled), #ui input')].filter(e => e !== here && e.getClientRects().length > 0 && (seen(e) || !!list?.contains(e)));
    let to: HTMLElement | undefined, best = Infinity;
    if (here && (seen(here) || list)) {
      const a = here.getBoundingClientRect(), mid = (r: DOMRect): [number, number] => [r.x + r.width / 2, r.y + r.height / 2], [ax, ay] = mid(a);
      for (const e of all) {
        const b = e.getBoundingClientRect(), [bx, by] = mid(b), ahead = (bx - ax) * dx + (by - ay) * dy;
        if (ahead < 5) continue;
        const gap = Math.max(0, dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom), side = Math.max(0, dx ? Math.max(b.top - a.bottom, a.top - b.bottom) : Math.max(b.left - a.right, a.left - b.right)), slip = Math.abs(dx ? by - ay : bx - ax), v = gap + side * 3 + slip * 0.35 + ahead * 0.1;
        if (v < best) { best = v; to = e; }
      }
      if (!to) return;
    } else to = all.find(e => e.matches('.btn.big, .tile, .perk')) ?? all[0];
    if (!to) return;
    to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest', inline: 'nearest' }); this.h.clicked('menu');
  }

  private gamepad(dt: number): void {
    // Two players on a sofa may each hold one. Whoever's turn it is, both work.
    const l = (navigator.getGamepads?.() ?? []).filter(q => q?.connected && q.buttons.length > 9) as Gamepad[];
    if (!l.length) return;
    const down = (i: number): boolean => l.some(q => q.buttons[i]?.pressed), val = (i: number): number => Math.max(...l.map(q => q.buttons[i]?.value ?? 0)), axis = (i: number): number => l.reduce((m, q) => (Math.abs(q.axes[i] ?? 0) > Math.abs(m) ? q.axes[i] : m), 0);
    const s = this.h.session, hit = (i: number): boolean => { const d = down(i), was = this.gp[i]; this.gp[i] = d; return d && !was; }, off = (i: number): boolean => !!this.gp[i] && !down(i);
    const x = axis(0), y = axis(1), rx = axis(2), ry = -axis(3);
    if (!this.pad && (Math.abs(x) > 0.5 || Math.hypot(rx, ry) > 0.5 || l.some(q => q.buttons.some(b => b.pressed)))) { this.pad = true; this.touch = false; }
    const upA = off(0), upB = off(1), start = hit(9), a = hit(0), b = hit(1), xb = hit(2), yb = hit(3), lb = hit(4), rb = hit(5), sel = hit(8);
    this.padDrive = Math.abs(x) > 0.45 ? (x > 0 ? 1 : -1) : 0;
    if (start) this.h.act('pause');
    if (this.h.busy || !s) {
      const h = down(15) || x > 0.6 ? 1 : down(14) || x < -0.6 ? -1 : 0, v = down(13) || y > 0.6 ? 1 : down(12) || y < -0.6 ? -1 : 0, w = h || v ? `${h},${v}` : '';
      const fresh = w !== this.way; this.way = w;
      if (w && (fresh || (this.again -= dt) <= 0)) { this.again = fresh ? 0.38 : 0.13; if (h) this.hop(h, 0); else this.hop(0, v); }
      if (a) { const f = document.activeElement as HTMLElement | null; if (f?.tagName === 'BUTTON' && f.closest('#ui')) f.click(); else this.h.act('confirm'); } if (b) this.h.act('back'); return;
    }
    if (a) this.fireDown(); if (upA) this.fireUp(); if (b) this.jumpDown(); if (upB) this.jumpUp(); if (xb) this.h.act('arsenal'); if (yb) this.ult(); if (lb) this.cycle(-1); if (rb) this.cycle(1); if (sel) this.h.act('camera');
    const c = s.cur, t = s.actor;
    if (!c || !t) return;
    const m = Math.hypot(rx, ry), dl = down(14) ? 1 : down(15) ? -1 : 0, dp = down(12) ? 1 : down(13) ? -1 : 0, tr = val(7) - val(6);
    if (m > 0.35) { if (WEAPONS[c.w].aim === 'target') this.nudge(-rx * 70 * dt, ry * 70 * dt); else { c.a = normAngle(Math.atan2(ry, rx) / DEG); this.h.aimed(); } }
    if (dl || dp || Math.abs(tr) > 0.1) this.nudge(dl * 22 * dt, (dp * 26 + tr * 50) * dt);
  }
}
