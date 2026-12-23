/** The scene behind the menus: both players' tanks on a hill. It is a normal World that nobody steps. */
import { makeConfig, slot } from '../game/config.ts';
import type { Profile } from '../game/progress.ts';
import type { ThemeId } from '../sim/types.ts';
import { World } from '../sim/world.ts';
import type { GameView } from './view.ts';

const MID = 95;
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
  constructor(view: GameView) { this.view = view; }

  /** Puts these two on the hill. A missing second player leaves the spot empty. */
  show(me: Profile, pal: Profile | null, theme: ThemeId = this.theme): void {
    const v = this.view, p = pal ?? { name: '', critter: 'penguin', paint: 'classic', hat: 'none', trail: 'smoke' };
    if (!this.on || theme !== this.theme || v.world !== this.world) {
      this.theme = theme;
      const cfg = makeConfig({ mode: 'duel', map: 'apple', rules: { crates: 0, props: 0, wind: 1 }, mutators: [], seed: 25, slots: [me, p].map((q, i) => ({ ...slot(q.name, i, q.critter), paint: q.paint, hat: q.hat, trail: q.trail })) });
      cfg.map = { type: 'flat', theme, w: MID * 2, h: 100, water: 10, stamps: [{ k: 'flat', x: MID, w: 60, y: 34 }] };
      const w = this.world = new World(cfg);
      w.s.tanks.forEach((t, i) => { t.x = MID + (i ? 9.4 : -9.4); t.y = w.t.floor(t.x, 60) + t.r; t.sx = t.x; t.sy = t.y; t.face = i ? -1 : 1; t.aim = i ? 146 : 34; t.ground = true; });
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

  /** home: both tanks. garage: close to one of them. back: a calm, wider view behind a full-screen menu. */
  set(shot: StageShot, who = 0): void { this.shot = shot; this.who = who; }

  frame(snap = false): void {
    if (!this.on || !this.world) return;
    const R = this.view.rig, w = this.world, g = w.t.floor(MID, 60), tall = R.aspect < 1;
    let x = MID, wide = tall ? 34 : Math.max(44, 26 * R.aspect), up = 0.5;
    if (this.shot === 'garage') { const t = w.s.tanks[this.who]; wide = tall ? 21 : 17 * R.aspect; x = t.x + (tall ? 0 : wide * 0.25); up = tall ? 0.29 : 0.6; }
    else if (this.shot === 'back') { wide = tall ? 46 : Math.max(60, 36 * R.aspect); up = 0.62; }
    else up = tall ? 0.44 : 0.56;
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
