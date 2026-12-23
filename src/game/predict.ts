/** Works out where a planned Showdown move ends, by playing it on a copy of the world. */
import { World } from '../sim/world.ts';

export interface Spot { x: number; y: number; path: number[] }
export function predictMove(w: World, slot: number, mv: number, jump: number): Spot | null {
  const t0 = w.s.tanks.find(t => t.slot === slot && !t.dead);
  if (!t0 || w.s.barrier?.kind !== 'plan') return null;
  if (!mv && !jump) return { x: t0.x, y: t0.y, path: [] };
  const c = World.restore(w.snapshot()), still = { mv: 0, jump: 0, w: 'pea', a: 90, p: 5, x: 0, y: 0 };
  // Bots would think about their own plan here, which the player must not learn anything from.
  for (const p of c.s.players) p.ai = 0;
  c.resolve(Object.fromEntries(c.s.players.map(p => [p.slot, p.slot === slot ? { ...still, mv, jump } : still])));
  const t = c.tank(t0.id)!, path: number[] = [];
  // Shots go off on tick 118 of the volley.
  for (let i = 0; i < 116; i++) { c.step(); c.events = []; if (i % 5 === 0) path.push(t.x, t.y); if (t.dead) break; }
  return { x: t.x, y: t.y, path };
}
