/** The scene behind the menus: both players' tanks on a hill. It is a normal World that nobody steps. */
import { makeConfig, slot } from '../game/config.ts';
import type { Profile } from '../game/progress.ts';
import type { ThemeId } from '../sim/types.ts';
import { World } from '../sim/world.ts';
import type { GameView } from './view.ts';

const MID = 95, G = 34;
export type StageShot = 'home' | 'garage' | 'back';

export class Stage {
  view: GameView;
  on = false;
  theme: ThemeId = 'meadow';
  private world: World | null = null;
  private shot: StageShot = 'home';
  private who = 0;
  private key = '';
  private idle = 3;
  /** The part of the screen the home menu leaves free for the tanks, as shares of its height from the top. */
  room: [number, number] = [0.14, 0.6];
  /** How far each tank stands from the middle. */
  sep = 9.4;
  constructor(view: GameView) { this.view = view; }

  /** Puts these two on the hill. A missing second player leaves the spot empty. */
  show(me: Profile, pal: Profile | null, theme: ThemeId = this.theme): void {
    const v = this.view, p = pal ?? { name: '', critter: 'penguin', paint: 'classic', hat: 'none', trail: 'smoke' };
    if (!this.on || theme !== this.theme || v.world !== this.world) {
      this.theme = theme;
      const cfg = makeConfig({ mode: 'duel', map: 'apple', rules: { crates: 0, props: 0, wind: 1 }, mutators: [], seed: 25, slots: [me, p].map((q, i) => ({ ...slot(q.name, i, q.critter), paint: q.paint, hat: q.hat, trail: q.trail })) });
      cfg.map = { type: 'flat', theme, w: MID * 2, h: 100, water: 10, stamps: [{ k: 'flat', x: MID, w: 168, y: G }] };
      const w = this.world = new World(cfg);
      w.s.tanks.forEach((t, i) => { t.face = i ? -1 : 1; t.aim = i ? 146 : 34; t.ground = true; });
      this.space(v.rig.aspect < 1 ? 6.4 : 9.4);
      w.s.tanks[1].dead = !pal; w.s.wind = 2; w.events = [];
      v.cam.off = true; v.tags = false;
      v.load(w, false);
      this.on = true; this.key = this.keyOf(me, pal);
      this.frame(true);
      return;
    }
    const key = this.keyOf(me, pal);
    if (key === this.key) return;
    const old = this.key.split('#'), now = key.split('#');
    this.key = key;
    this.world!.s.tanks[1].dead = !pal;
    [me, p].forEach((q, i) => { if (old[i] !== now[i]) { Object.assign(this.world!.s.players[i], { critter: q.critter, paint: q.paint, hat: q.hat, trail: q.trail, name: q.name }); v.refit(i); } });
  }
  private keyOf(a: Profile, b: Profile | null): string { return [a, b].map(p => (p ? [p.critter, p.paint, p.hat].join('/') : '-')).join('#'); }

  private space(sep: number): void { this.sep = sep; const w = this.world!; w.s.tanks.forEach((t, i) => { t.x = t.sx = MID + (i ? sep : -sep); t.y = t.sy = w.t.floor(t.x, 60) + t.r; }); }
  /** Where a tank's name goes on screen, 0..1. */
  foot(i: number): { u: number; v: number } { return this.view.rig.toScreen(MID + (i ? this.sep : -this.sep), G); }

  /** home: both tanks. garage: close to one of them. back: a calm, wider view behind a full-screen menu. */
  set(shot: StageShot, who = 0): void { this.shot = shot; this.who = who; }

  frame(snap = false): void {
    if (!this.on || !this.world) return;
    const R = this.view.rig, w = this.world, g = w.t.floor(MID, 60), tall = R.aspect < 1;
    if (this.sep !== (tall ? 6.4 : 9.4)) this.space(tall ? 6.4 : 9.4);
    let x = MID, wide = 0, up = 0.5;
    if (this.shot === 'garage') { const t = w.s.tanks[this.who]; wide = tall ? 22 : 17 * R.aspect; x = t.x + (tall ? 0 : wide * 0.25); up = tall ? 0.335 : 0.6; }
    else if (this.shot === 'back') { wide = tall ? 46 : Math.max(60, 36 * R.aspect); up = 0.62; }
    else { up = this.room[1]; wide = Math.max(this.sep * 2 + (tall ? 9 : 14), (tall ? 11 : 9.6) / Math.max(0.16, up - this.room[0]) * R.aspect); }
    // `up` is how far down the screen the ground line sits.
    const h = wide / R.aspect;
    R.look(x, g + h * (up - 0.5), wide, 5);
    R.ttilt = 7; R.tyaw = Math.sin(this.view.time * 0.25) * 2.2;
    R.free = true;
    if (snap) R.snap();
    this.idle -= 1 / 60;
    if (this.idle < 0) { this.idle = 5 + Math.random() * 6; const i = Math.random() < 0.5 ? 0 : 1; if (!w.s.tanks[i].dead) this.view.cheer(i, 0.9); }
  }
  leave(): void { this.on = false; this.world = null; this.view.rig.free = false; this.view.cam.off = false; this.view.tags = true; }
}
