/** Turns display frames into 60 Hz simulation steps. On 60 Hz screens it locks to one step per frame so motion is perfectly even. */
import { DT } from '../sim/world.ts';

export class Clock {
  private acc = 0;
  private avg = DT;
  /** How far the picture is between the last two steps, 0..1. */
  k = 1;
  /** Number of steps to run for a frame that took dt seconds. */
  advance(dt: number, scale = 1, max = 6): number {
    dt = Math.min(dt, 0.25);
    this.avg += (Math.min(dt, 0.05) - this.avg) * 0.05;
    if (scale === 1 && Math.abs(this.avg / DT - 1) < 0.05) {
      this.acc = 0; this.k = 1;
      return Math.min(max, Math.max(1, Math.round(dt / DT)));
    }
    this.acc += dt * scale;
    let n = 0;
    while (this.acc >= DT && n < max) { this.acc -= DT; n++; }
    if (n === max) this.acc = Math.min(this.acc, DT);
    this.k = Math.min(1, this.acc / DT);
    return n;
  }
  reset(): void { this.acc = 0; this.k = 1; }
}
