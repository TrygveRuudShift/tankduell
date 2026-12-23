/** Development page: bots play a match. /dev/battle.html?map=apple&seed=5&until=boom,2&w=big  Stops after the n-th event of a kind. */
import '@fontsource/lilita-one';
import { CRITTERS } from '../src/data/critters.ts';
import { makeConfig, slot } from '../src/game/config.ts';
import { Clock } from '../src/game/clock.ts';
import { World } from '../src/sim/world.ts';
import { Gfx, type Tier } from '../src/render/gfx.ts';
import { GameView } from '../src/render/view.ts';
import type { ModeId, MutatorId } from '../src/sim/types.ts';

const q = new URLSearchParams(location.search), N = (k: string, d: number): number => (q.has(k) ? Number(q.get(k)) : d);
const gfx = new Gfx(document.getElementById('c') as HTMLCanvasElement);
gfx.auto = false; gfx.setTier(N('tier', 2) as Tier); gfx.resize(innerWidth, innerHeight);
const view = new GameView(gfx, document.getElementById('host')!);
const mode = (q.get('mode') ?? 'duel') as ModeId, ai = N('ai', 3);
const cfg = makeConfig({ mode, map: q.get('map') ?? 'apple', rules: q.has('rules') ? JSON.parse(q.get('rules')!) : {}, mutators: (q.get('mut')?.split(',') ?? []) as MutatorId[], seed: N('seed', 5), mission: q.get('mission') ?? undefined, slots: [slot('Rev', 0, CRITTERS[N('a', 0)].id, { ai, trail: q.get('trail') ?? 'smoke', hat: q.get('hat') ?? 'none' }), slot('Pip', 1, CRITTERS[N('b', 1)].id, { ai })] });
const w = new World(cfg), clock = new Clock();
view.load(w, !q.has('nointro'));
if (q.has('aim')) view.guideSeconds = N('aim', 0.7);
const [untilE, untilN, extra] = (q.get('until') ?? ',0').split(','), maxT = N('t', 1e9), force = q.get('w');
let seen = 0, stopAt = Infinity, last = performance.now(), simMs = 0, drawMs = 0, frames = 0, ticks = 0;
const step = (): void => {
  if (w.s.phase === 'barrier') w.resolve({});
  if (force) { const a = w.active(); if (a?.brain && w.s.phase === 'aim' && a.slot >= 0) { w.s.players[a.slot].ammo[force] = 5; a.brain.w = force; } }
  const t0 = performance.now();
  w.step(); const ev = w.events; w.events = [];
  simMs += performance.now() - t0; ticks++;
  for (const e of ev) if (e.e === untilE && ++seen === Number(untilN)) stopAt = w.s.tick + Number(extra ?? 6);
  view.tick(ev);
  if (q.has('guide')) { const a = w.active(); view.guideFor = a ? a.id : -1; if (a) view.aims.set(a.id, { id: a.id, w: force ?? w.s.players[a.slot]?.sel ?? 'pea', a: a.aim, p: N('p', 62), x: a.x + a.face * 40, y: a.y + 5 }); }
};
const fast = q.has('fast');
const done = (): void => { gfx.renderer.getContext().finish(); (window as any).ready = true; console.log(`# phase ${w.s.phase} tick ${w.s.tick} calls ${gfx.renderer.info.render.calls} tris ${gfx.renderer.info.render.triangles} sim ${(simMs / ticks).toFixed(3)}ms draw ${(drawMs / frames).toFixed(1)}ms`); };
if (fast) {
  // Runs as fast as possible and only draws what is needed, for screenshots.
  let n = 0;
  const loop = (): void => {
    const t0 = performance.now();
    while (performance.now() - t0 < 60) {
      step(); n++;
      const end = w.s.tick >= stopAt || w.s.tick >= maxT;
      view.gfx.render = end ? Gfx.prototype.render : () => {};
      view.frame(1 / 60, 1);
      if (end) { drawMs = 1; frames = 1; done(); return; }
    }
    setTimeout(loop, 0);
  };
  loop();
} else {
  const loop = (now: number): void => {
    const dt = (now - last) / 1000; last = now;
    for (let i = clock.advance(dt, view.timeScale); i > 0; i--) step();
    const t0 = performance.now(); view.frame(dt, clock.k); drawMs += performance.now() - t0; frames++;
    if (w.s.tick >= stopAt || w.s.tick >= maxT) { done(); return; }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
(window as any).g = { w, view, gfx };
