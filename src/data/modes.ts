/** Names, blurbs, default rules and options for every mode and mutator. */
import type { ModeId, MutatorId, Rules } from '../sim/types.ts';

export interface ModeInfo {
  id: ModeId;
  name: string;
  tag: string;
  desc: string;
  how: string[];
  icon: string;
  color: string;
  rules: Partial<Rules>;
  /** Rule switches shown in the match setup, in order. */
  options: (keyof Rules)[];
  length?: { label: string; unit: string; values: number[] };
  noMutators?: MutatorId[];
}

/** Boom Ball, Arms Race, Critter Golf and Boot Camp hand out their own weapons, so they switch the usual rules off with `basic`. */
export const BASE_RULES: Rules = {
  squad: 1, hp: 100, turn: 30, rounds: 2, weapons: 'hand', wind: 2, crates: 2, sudden: 9, preview: 0.7, props: 1, length: 0,
};

export const MODE_LIST: ModeInfo[] = [
  { id: 'duel', name: 'Classic Duel', tag: 'Take turns. Leave craters.', icon: 'big', color: '#ef6a3a', desc: 'The real thing. Move, aim, fire, and be the last tank standing.', how: ['Take turns moving and firing', 'Pick up crates for better weapons', 'After a few rounds the water rises'], rules: {}, options: ['rounds', 'weapons', 'squad', 'hp', 'turn', 'wind', 'crates', 'props', 'sudden', 'preview'] },
  { id: 'showdown', name: 'Showdown', tag: 'Plan in secret. Fire together.', icon: 'clock', color: '#b0509a', desc: 'Both sides plan a move and a shot in secret. Then everything happens at once.', how: ['Pick a move, a weapon and a shot', 'Nobody sees the other plan', 'Both plans play out together'], rules: { turn: 45, weapons: 'hand' }, options: ['rounds', 'weapons', 'hp', 'turn', 'wind', 'crates', 'props', 'preview'] },
  { id: 'boomball', name: 'Boom Ball', tag: 'Football, but with explosives.', icon: 'ball', color: '#3aa655', desc: 'Blast a giant ball into the other goal. Tanks take no damage, just dignity.', how: ['Explosions push the ball', 'Drive into the ball to dribble it', 'First to the goal limit wins'], rules: { rounds: 1, length: 3, crates: 1, props: 0, sudden: 0, wind: 1, weapons: 'basic' }, options: ['length', 'turn', 'wind', 'crates', 'preview'], length: { label: 'Goals to win', unit: 'goals', values: [1, 3, 5] }, noMutators: ['glass', 'vampire', 'double', 'tide', 'barrels', 'mines'] },
  { id: 'king', name: 'King of the Hill', tag: 'Get in the ring. Stay in the ring.', icon: 'crown', color: '#e6a21c', desc: 'Hold the glowing zone at the end of a turn to score. Fallen tanks come back.', how: ['Stand in the zone alone to score', 'The zone moves every three rounds', 'Fallen tanks respawn'], rules: { rounds: 1, length: 6, sudden: 0 }, options: ['length', 'weapons', 'squad', 'hp', 'turn', 'wind', 'crates', 'props', 'preview'], length: { label: 'Points to win', unit: 'points', values: [4, 6, 10] } },
  { id: 'rush', name: 'Acorn Rush', tag: 'Grab the gold. Drop your friends.', icon: 'acorn', color: '#c98a1b', desc: 'Race for golden acorns. Knock someone out to steal one of theirs.', how: ['Drive into acorns to collect them', 'Everyone gets 70% more fuel', 'A knockout steals an acorn'], rules: { rounds: 1, length: 8, sudden: 0 }, options: ['length', 'weapons', 'squad', 'hp', 'turn', 'wind', 'crates', 'props', 'preview'], length: { label: 'Acorns to win', unit: 'acorns', values: [5, 8, 12] } },
  { id: 'brawl', name: 'Brawl', tag: 'Damage is points. Nobody stays down.', icon: 'glove', color: '#d8453c', desc: 'Every point of damage counts, knockouts are worth 40, and the last two rounds count double.', how: ['Damage and knockouts score points', 'Fallen tanks respawn', 'The last two rounds count double'], rules: { rounds: 1, length: 8, sudden: 0, crates: 3 }, options: ['length', 'weapons', 'squad', 'hp', 'turn', 'wind', 'crates', 'props', 'preview'], length: { label: 'Rounds', unit: 'rounds', values: [5, 8, 12] } },
  { id: 'arms', name: 'Arms Race', tag: 'Hit to level up.', icon: 'dart', color: '#4a7fd4', desc: 'Everyone climbs the same ladder of weapons. One good hit gets you the next one.', how: ['You only have one weapon', 'Deal 5 damage to earn the next', 'Finish with a Pocket Shell hit'], rules: { rounds: 1, sudden: 0, crates: 0, weapons: 'basic' }, options: ['hp', 'turn', 'wind', 'props', 'preview'] },
  { id: 'golf', name: 'Critter Golf', tag: 'You are the ball.', icon: 'golf', color: '#5aa9a0', desc: 'Fire yourself across the course. Fewest strokes wins.', how: ['Your tank is the golf ball', 'Land gently in the hole', 'Water costs a stroke'], rules: { rounds: 1, length: 3, sudden: 0, crates: 0, props: 0, wind: 1, preview: 0.9, weapons: 'basic' }, options: ['length', 'turn', 'wind', 'preview'], length: { label: 'Holes', unit: 'holes', values: [3, 6, 9] }, noMutators: ['glass', 'vampire', 'double', 'tide', 'barrels', 'mines', 'crates', 'meteor', 'swap', 'tiny'] },
  { id: 'horde', name: 'Last Stand', tag: 'Endless robots. Pick your upgrades.', icon: 'shield', color: '#7a5bd0', desc: 'Hold out against wave after wave. Choose an upgrade card after each one.', how: ['Clear a wave to pick an upgrade', 'A boss shows up every fifth wave', 'Fallen friends return next wave'], rules: { rounds: 1, sudden: 0, crates: 2, props: 1 }, options: ['weapons', 'turn', 'wind', 'preview'] },
  { id: 'mission', name: 'Campaign', tag: 'Five worlds. Twenty-five missions.', icon: 'star', color: '#ef6a3a', desc: 'Drive the Rust Legion off the Five Isles, together.', how: [], rules: { rounds: 1, sudden: 0, crates: 1, props: 0, weapons: 'hand' }, options: [] },
  { id: 'tutorial', name: 'Boot Camp', tag: 'Learn to drive. Learn to aim.', icon: 'target', color: '#5aa9a0', desc: 'Five minutes with Commander Quill.', how: [], rules: { rounds: 1, sudden: 0, crates: 0, props: 0, weapons: 'basic', turn: 0, wind: 0, preview: 1.2 }, options: [] },
];
export const MODE: Record<string, ModeInfo> = Object.fromEntries(MODE_LIST.map(m => [m.id, m]));
export const VERSUS: ModeId[] = ['duel', 'showdown', 'boomball', 'king', 'rush', 'brawl', 'arms', 'golf'];

export interface OptionInfo { key: keyof Rules; label: string; values: { v: number | string; label: string }[] }
const O = (key: keyof Rules, label: string, values: [number | string, string][]): OptionInfo => ({ key, label, values: values.map(([v, l]) => ({ v, label: l })) });
export const OPTIONS: Record<string, OptionInfo> = Object.fromEntries([
  O('rounds', 'Match length', [[1, 'One round'], [2, 'Best of 3'], [3, 'Best of 5']]),
  O('weapons', 'Weapons', [['hand', 'Toybox'], ['draft', 'Draft'], ['shop', 'Shop'], ['arsenal', 'Everything'], ['basic', 'Basics']]),
  O('squad', 'Tanks each', [[1, '1'], [2, '2'], [3, '3']]),
  O('hp', 'Health', [[60, 'Low'], [100, 'Normal'], [150, 'High']]),
  O('turn', 'Turn timer', [[15, '15 s'], [30, '30 s'], [45, '45 s'], [0, 'Off']]),
  O('wind', 'Wind', [[0, 'Off'], [1, 'Light'], [2, 'Normal'], [3, 'Strong']]),
  O('crates', 'Crates', [[0, 'Off'], [1, 'Few'], [2, 'Normal'], [3, 'Lots']]),
  O('props', 'Barrels and mines', [[0, 'Off'], [1, 'Few'], [2, 'Some'], [3, 'Lots']]),
  O('sudden', 'Rising water', [[0, 'Off'], [6, 'Early'], [9, 'Normal'], [14, 'Late']]),
  O('preview', 'Aim guide', [[0.25, 'Short'], [0.7, 'Normal'], [6, 'Full path']]),
].map(o => [o.key, o]));
export const WEAPON_RULE_DESC: Record<string, string> = {
  hand: 'Start with four random weapons and draw one more each turn.',
  draft: 'Take turns picking weapons from a shared pool.',
  shop: 'Earn coins from damage and spend them between rounds.',
  arsenal: 'Every weapon from the start.',
  basic: 'A small, fair set. Skill decides.',
};

export interface MutatorInfo { id: MutatorId; name: string; desc: string; icon: string }
export const MUTATORS: MutatorInfo[] = [
  { id: 'lowgrav', name: 'Low Gravity', desc: 'Everything flies further and falls slower.', icon: 'feather' },
  { id: 'giant', name: 'Giant Booms', desc: 'Every explosion is 50% bigger.', icon: 'nuke' },
  { id: 'bouncy', name: 'Rubber Shells', desc: 'All shells bounce once.', icon: 'bounce' },
  { id: 'glass', name: 'One Hit', desc: 'Any hit is a knockout.', icon: 'dart' },
  { id: 'vampire', name: 'Vampires', desc: 'Dealing damage heals you.', icon: 'leech' },
  { id: 'night', name: 'Lights Out', desc: 'Pitch dark. Headlights and explosions only.', icon: 'moon' },
  { id: 'barrels', name: 'Barrel Party', desc: 'Explosive barrels. Everywhere.', icon: 'barrel' },
  { id: 'mines', name: 'Minefield', desc: 'Watch where you drive.', icon: 'mines' },
  { id: 'tide', name: 'High Tide', desc: 'The water rises every round.', icon: 'flood' },
  { id: 'swap', name: 'Musical Chairs', desc: 'Everyone swaps places every fourth turn.', icon: 'swap' },
  { id: 'double', name: 'Double Damage', desc: 'Exactly what it sounds like.', icon: 'big' },
  { id: 'gale', name: 'Gale Warning', desc: 'Strong wind that changes every turn.', icon: 'gust' },
  { id: 'crates', name: 'Christmas', desc: 'Crates rain from the sky every turn.', icon: 'gift' },
  { id: 'ice', name: 'Ice Rink', desc: 'The whole map is slippery.', icon: 'frost' },
  { id: 'meteor', name: 'Meteor Season', desc: 'Random meteors. Nobody is to blame.', icon: 'meteor' },
  { id: 'jumpy', name: 'Moon Boots', desc: 'Higher jumps and more fuel.', icon: 'jet' },
  { id: 'tiny', name: 'Tiny Tanks', desc: 'Smaller and harder to hit.', icon: 'pea' },
  { id: 'bighead', name: 'Big Heads', desc: 'No effect on the game. Very important anyway.', icon: 'eye' },
];
export const MUTATOR: Record<string, MutatorInfo> = Object.fromEntries(MUTATORS.map(m => [m.id, m]));
