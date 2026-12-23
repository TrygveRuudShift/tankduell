/** Boot Camp: Commander Quill walks one player through driving, aiming, wind, weapons and the special. */
import type { Line } from '../data/missions.ts';
import type { Ev } from '../sim/types.ts';
import type { Session } from './session.ts';

export interface TutorHost { session: Session | null; controls: { touch: boolean; pad: boolean }; toast(t: string, icon?: string): void; bump(): void; speak(l: Line[], hold: boolean, done?: () => void): void }
interface Step { say: string | ((touch: boolean, pad: boolean) => string); tap?: boolean; mark?: string; enter?: (t: Tutor) => void; done?: (t: Tutor) => boolean }

const STEPS: Step[] = [
  { say: 'Recruit! Commander Quill here. I will have you driving, aiming and mostly surviving in five minutes.', tap: true },
  { say: (t, p) => `${t ? 'Hold the arrows in the bottom corner' : p ? 'Push the left stick' : 'Hold A or D'} to drive. Go on, stretch the tracks.`, mark: 'pad', done: t => t.drove > 9 },
  { say: (t, p) => `${t ? 'The arrow above them' : p ? 'B' : 'W'} jumps. Hold a direction to jump that way.`, mark: 'jump', done: t => t.count('jump') > 0 },
  { say: 'The yellow bar is fuel. Every turn starts with a full tank, so spend it.', tap: true, mark: 'fuel' },
  { say: (t, p) => (t ? 'Now drag from your tank towards the sky. Further away means more power.' : p ? 'Now point the right stick at the sky to aim. The triggers set the power.' : 'Now click and drag away from your tank. Further away means more power. Arrow keys work too.'), done: t => t.aims > 6 },
  { say: (t, p) => `Bend the dotted line onto that wooden decoy, then press ${t ? 'FIRE' : p ? 'A' : 'FIRE or Space'}.`, mark: 'fire', done: t => t.count('hurt') > 0 },
  { say: 'Splinters! Lovely. Direct hits do the most damage, but a near miss still stings.', tap: true },
  { say: 'Now I have turned on the wind. The arrow at the top shows where it blows. Your shell will drift that way, so aim into it. Hit another decoy.', mark: 'wind', enter: t => { t.s.world.s.flags.tutWind = 1; t.mark0 = t.count('hurt'); }, done: t => t.count('hurt') > t.mark0 },
  { say: 'Good eye. Here is a Bowling Bomb. It rolls downhill until it meets somebody. Pick it from your cards and fire.', mark: 'hand', enter: t => { t.give('roller'); t.give('roller'); t.give('big'); }, done: t => t.used.has('roller') || t.used.has('big') },
  { say: 'Every critter has a special. It charges when you deal damage or take it. I filled yours up. Press the glowing button, then fire.', mark: 'ult', enter: t => { t.s.world.s.players[0].ult = 100; t.host.bump(); }, done: t => t.count('ult') > 0 },
  { say: 'Magnificent. Three last things: crates are good, water is bad, and you can still drive for a moment after you fire.', tap: true },
  { say: 'You are ready. Go and find a friend to shoot at. Dismissed!', tap: true },
];

export class Tutor {
  host: TutorHost;
  i = -1;
  mark0 = 0; drove = 0; aims = 0;
  used = new Set<string>();
  private n: Record<string, number> = {};
  private lastX = NaN;
  private wait = 0;
  constructor(host: TutorHost) { this.host = host; }
  get s(): Session { return this.host.session!; }
  get step(): Step | undefined { return STEPS[this.i]; }
  get text(): string { const s = this.step?.say; return typeof s === 'function' ? s(this.host.controls.touch, this.host.controls.pad) : s ?? ''; }
  get steps(): number { return STEPS.length; }
  count(e: string): number { return this.n[e] ?? 0; }
  give(w: string): void { this.s.world.give(0, w); this.host.bump(); }
  begin(): void { this.wait = 2.4; }
  next(): void { this.i++; const st = this.step; if (!st) { this.s.concede(0, 'camp'); this.host.bump(); return; } st.enter?.(this); this.host.bump(); }
  /** The player tapped "continue". */
  tap(): void { if (this.step?.tap) this.next(); }
  did(_k: string): void {}
  aimed(): void { this.aims++; }
  event(e: Ev): void { this.n[e.e] = this.count(e.e) + (e.e === 'hurt' && this.s.world.tank(e.id)?.slot === 0 ? 0 : 1); if (e.e === 'shot') this.used.add(e.w); }
  frame(dt: number): void {
    const t = this.s.world.s.tanks.find(k => k.slot === 0);
    if (t) { if (Number.isFinite(this.lastX) && t.ground && t.mv) this.drove += Math.abs(t.x - this.lastX); this.lastX = t.x; }
    if (this.i < 0) { if ((this.wait -= dt) <= 0) this.next(); return; }
    // A short pause after each success, so it does not feel rushed.
    if (this.step?.done?.(this)) { if ((this.wait -= dt) <= 0) { this.wait = 0.9; this.next(); } } else this.wait = 0.9;
  }
}
