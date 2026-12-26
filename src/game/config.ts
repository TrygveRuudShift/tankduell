/** Turns menu choices into the MatchConfig the simulation runs on. */
import { hash2 } from '../core/rng.ts';
import { MAPS, MAP } from '../data/maps.ts';
import { BOSS_RUSH, MISSION, WORLDS } from '../data/missions.ts';
import { BASE_RULES, MODE } from '../data/modes.ts';
import type { MapSpec, MatchConfig, ModeId, MutatorId, Rules, SlotConfig, Stamp, ThemeId } from '../sim/types.ts';

export interface MatchChoice {
  mode: ModeId;
  /** Map id, or 'random'. */
  map: string;
  rules: Partial<Rules>;
  mutators: MutatorId[];
  slots: SlotConfig[];
  seed: number;
  mission?: string;
  hard?: number;
  /** Last Stand variant. */
  bossRush?: boolean;
}

const THEMES: ThemeId[] = ['meadow', 'canyon', 'fjord', 'autumn', 'candy', 'cinder', 'lunar', 'neon'];
const pick = <T>(list: readonly T[], seed: number, k: number): T => list[Math.floor(hash2(k * 17 + 3, k * 5 + 1, seed) * list.length)];

export const rulesFor = (mode: ModeId, over: Partial<Rules> = {}): Rules => ({ ...BASE_RULES, ...MODE[mode].rules, ...over });

/** Arena for Boom Ball: a dish with a goal pocket at each end. */
function ballArena(seed: number, theme: ThemeId): MapSpec {
  const w = 176, h = 100, water = 9, floor = water + 12;
  const v = Math.floor(hash2(3, 9, seed) * 4);
  const stamps: Stamp[] = [
    { k: 'box', x: 8.5, y: floor + 24, w: 17, h: 48, mat: 1 }, { k: 'box', x: w - 8.5, y: floor + 24, w: 17, h: 48, mat: 1 },
    { k: 'cut', x: 11, y: floor + 7, w: 16, h: 14 }, { k: 'cut', x: w - 11, y: floor + 7, w: 16, h: 14 },
    { k: 'box', x: 1.5, y: floor + 7, w: 3, h: 16, mat: 2 }, { k: 'box', x: w - 1.5, y: floor + 7, w: 3, h: 16, mat: 2 },
  ];
  // A little scenery so no two pitches play the same.
  if (v === 1) stamps.push({ k: 'disc', x: w / 2, y: floor - 7, r: 13 });
  if (v === 2) stamps.push({ k: 'beam', x0: w / 2 - 15, y0: floor + 30, x1: w / 2 + 15, y1: floor + 30, r: 1.6, mat: 9 });
  if (v === 3) stamps.push({ k: 'disc', x: w * 0.36, y: floor - 9, r: 12 }, { k: 'disc', x: w * 0.64, y: floor - 9, r: 12 });
  return { type: 'flat', theme, w, h, water, stamps };
}

function golfHole(seed: number, n: number): MapSpec {
  return { type: 'golf', theme: THEMES[(n + Math.floor(hash2(1, 1, seed) * 8)) % 8], w: 170 + Math.round(hash2(n, 2, seed) * 90), h: 110, water: 9 };
}

export function resolveMap(choice: MatchChoice, round: number): MapSpec {
  const { mode, seed } = choice;
  if (mode === 'mission') return { ...MISSION[choice.mission!].map };
  if (mode === 'horde' && choice.bossRush) return { ...BOSS_RUSH[0].map };
  if (mode === 'tutorial') return { type: 'hills', theme: 'meadow', w: 170, h: 100, water: 9 };
  if (mode === 'golf') return golfHole(seed, round);
  const chosen = MAP[choice.map];
  if (mode === 'boomball') return ballArena(seed + round, chosen?.spec.theme ?? pick(THEMES, seed, round + 40));
  if (chosen) return { ...chosen.spec };
  return { ...pick(MAPS, seed, round + 7).spec };
}

export function makeConfig(choice: MatchChoice, round = 0, slots: SlotConfig[] = choice.slots, first?: number): MatchConfig {
  const mission = choice.mode === 'mission' ? MISSION[choice.mission!] : null;
  const rules = rulesFor(choice.mode, choice.rules);
  if (mission) { rules.crates = mission.crates ?? 1; rules.wind = 2; }
  const seed = mission ? mission.seed : (choice.seed + round * 7919) >>> 0;
  const map = resolveMap(choice, round);
  return {
    seed, mode: choice.mode, map, rules, slots: slots.map(s => ({ ...s, team: mission || choice.mode === 'horde' || choice.mode === 'tutorial' ? 0 : s.team })),
    mutators: [...choice.mutators], round,
    ...(choice.mission ? { mission: choice.mission } : choice.bossRush ? { mission: 'bossrush' } : {}),
    hard: choice.hard ?? 1,
    first: first ?? round % Math.max(1, slots.length),
  };
}

/** How many worlds (rounds or holes) this match needs at most. */
export const maxRounds = (mode: ModeId, r: Rules): number => (mode === 'golf' ? r.length || 3 : r.rounds * 2 - 1);

export function missionWorld(id: string): { name: string; theme: ThemeId } { const w = WORLDS[MISSION[id].world]; return { name: w.name, theme: w.theme }; }

/** The same battle for everyone on a given day: fixed map, seed and two mutators. */
export function dailyChoice(day: string): Omit<MatchChoice, 'slots'> {
  let h = 7;
  for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const list: MutatorId[] = ['lowgrav', 'giant', 'bouncy', 'vampire', 'night', 'barrels', 'gale', 'crates', 'ice', 'meteor', 'jumpy', 'tiny'], a = list[h % list.length], b = list[(h + 1 + (Math.floor(h / 13) % (list.length - 1))) % list.length];
  return { mode: 'horde', map: MAPS[Math.floor(h / 7) % MAPS.length].id, rules: {}, mutators: [a, b], seed: h, hard: 1 };
}

export const slot = (name: string, team: number, critter: string, extra: Partial<SlotConfig> = {}): SlotConfig =>
  ({ name, team, critter, paint: 'classic', hat: 'none', trail: 'smoke', ai: 0, ...extra });
