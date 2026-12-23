import { makeConfig, slot, type MatchChoice } from '../src/game/config.ts';
import type { ModeId, SlotConfig } from '../src/sim/types.ts';
import { World } from '../src/sim/world.ts';

export const bots = (n = 2, level = 2): SlotConfig[] => {
  const c = ['fox', 'penguin', 'bear', 'hare', 'owl', 'mole', 'frog', 'hamster', 'cat', 'moose'];
  return Array.from({ length: n }, (_, i) => slot(`Bot ${i + 1}`, i % 2, c[i % c.length], { ai: level }));
};
export const choice = (mode: ModeId, over: Partial<MatchChoice> = {}): MatchChoice => ({ mode, map: 'random', rules: {}, mutators: [], slots: bots(), seed: 1234, ...over });
export const make = (mode: ModeId, over: Partial<MatchChoice> = {}): World => new World(makeConfig(choice(mode, over)));

/** Answers a barrier the way a sleepy human would. */
export function answer(w: World): void {
  const b = w.s.barrier!;
  const out: Record<number, any> = {};
  for (const s of b.need) out[s] = b.kind === 'perk' ? (b.data as any)[s][0] : b.kind === 'draft' ? w.s.m.draft.taken.indexOf(-1) : undefined;
  w.resolve(out);
}

export interface Run { ticks: number; events: Record<string, number>; stuck: string }
/** Steps until the match ends, checking invariants on the way. */
export function play(w: World, maxTicks: number, each?: (w: World) => void): Run {
  const events: Record<string, number> = {};
  let ticks = 0, lastTurn = 0, turnAt = 0;
  while (w.s.phase !== 'over' && ticks < maxTicks) {
    if (w.s.phase === 'barrier') answer(w);
    else w.step();
    ticks++;
    for (const e of w.events) events[e.e] = (events[e.e] ?? 0) + 1;
    w.events.length = 0;
    if (w.s.turn !== lastTurn) { lastTurn = w.s.turn; turnAt = ticks; }
    if (ticks - turnAt > 60 * 75) return { ticks, events, stuck: `turn ${lastTurn} phase ${w.s.phase} pt ${w.s.pt}` };
    if (ticks % 30 === 0) check(w);
    each?.(w);
  }
  check(w);
  return { ticks, events, stuck: '' };
}
export function check(w: World): void {
  for (const t of w.s.tanks) {
    if (![t.x, t.y, t.vx, t.vy, t.hp, t.aim, t.pow, t.fuel, t.shield].every(Number.isFinite)) throw new Error(`NaN in tank ${JSON.stringify(t)}`);
    if (t.hp < 0 || t.hp > t.maxHp) throw new Error(`hp out of range ${t.name} ${t.hp}/${t.maxHp}`);
  }
  for (const s of w.s.shells) if (![s.x, s.y, s.vx, s.vy].every(Number.isFinite)) throw new Error(`NaN in shell ${JSON.stringify(s)}`);
  for (const p of w.s.props) if (![p.x, p.y, p.vx, p.vy].every(Number.isFinite)) throw new Error(`NaN in prop ${JSON.stringify(p)}`);
}
