/** Trophies. Each one pays out a few coins. `test` gets the finished match, the save file and who it is for. */
import type { Report } from '../game/report.ts';
import type { Save } from '../game/progress.ts';

export interface AchCtx { r: Report; s: Save; slot: number; won: boolean }
export interface Achievement { id: string; name: string; desc: string; icon: string; coins: number; test?: (c: AchCtx) => boolean }

const st = (c: AchCtx) => c.r.players[c.slot].stats;
const koWith = (c: AchCtx, ...w: string[]): boolean => w.some(k => (c.r.koBy[c.slot]?.[k] ?? 0) > 0);
const world = (c: AchCtx, n: number): boolean => [1, 2, 3, 4, 5].every(i => (c.s.stars[`${n}-${i}`] ?? 0) > 0);

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'camp', name: 'Fit for Duty', desc: 'Finish Boot Camp.', icon: 'target', coins: 30, test: c => c.r.mode === 'tutorial' && c.won },
  { id: 'win', name: 'First of Many', desc: 'Win a versus match.', icon: 'trophy', coins: 20, test: c => c.r.versus && c.won },
  { id: 'friend', name: 'Better Together', desc: 'Play a match with a friend.', icon: 'heart', coins: 40, test: c => c.r.friend },
  { id: 'big50', name: 'That Left a Mark', desc: 'Deal 50 damage with one shot.', icon: 'big', coins: 20, test: c => st(c).best >= 50 },
  { id: 'big90', name: 'Overkill', desc: 'Deal 90 damage with one shot.', icon: 'nuke', coins: 50, test: c => st(c).best >= 90 },
  { id: 'far', name: 'Postal Service', desc: 'Hit someone from 120 metres away.', icon: 'dart', coins: 30, test: c => st(c).longest >= 120 },
  { id: 'clean', name: 'Not a Scratch', desc: 'Win a versus match without taking damage.', icon: 'shield', coins: 50, test: c => c.r.versus && c.won && st(c).taken === 0 && st(c).dmg > 40 },
  { id: 'close', name: 'Paint Job Only', desc: 'Win a duel with 10 HP or less.', icon: 'repair', coins: 30, test: c => c.r.mode === 'duel' && c.won && c.r.players[c.slot].hp > 0 && c.r.players[c.slot].hp <= 10 },
  { id: 'self', name: 'Own Goal', desc: 'Knock yourself out.', icon: 'boomer', coins: 10, test: c => (c.r.koBy[c.slot]?.['#self'] ?? 0) > 0 },
  { id: 'swim', name: 'Swimming Lesson', desc: 'Send an enemy into the water.', icon: 'flood', coins: 20, test: c => (c.r.koBy[c.slot]?.['#water'] ?? 0) > 0 },
  { id: 'piano', name: 'Moving Day', desc: 'Finish someone with the Grand Piano.', icon: 'piano', coins: 30, test: c => koWith(c, 'piano') },
  { id: 'chick', name: 'Fowl Play', desc: 'Finish someone with a chicken.', icon: 'chick', coins: 30, test: c => koWith(c, 'chick') },
  { id: 'glove', name: 'Low Blow', desc: 'Finish someone with the boxing glove.', icon: 'glove', coins: 30, test: c => koWith(c, 'glove') },
  { id: 'stomp', name: 'Look Out Below', desc: 'Land on an enemy.', icon: 'moose', coins: 20, test: c => st(c).stomps > 0 },
  { id: 'dig', name: 'Groundskeeper', desc: 'Dig out half a hillside in one match.', icon: 'drill', coins: 30, test: c => st(c).dug >= 6000 },
  { id: 'ball', name: 'Hat Trick', desc: 'Win Boom Ball with three goals or more.', icon: 'ball', coins: 30, test: c => c.r.mode === 'boomball' && c.won && c.r.score[c.r.players[c.slot].team] >= 3 },
  { id: 'king', name: 'Good View', desc: 'Win King of the Hill.', icon: 'crown', coins: 20, test: c => c.r.mode === 'king' && c.won },
  { id: 'nuts', name: 'Nut Case', desc: 'Win Acorn Rush.', icon: 'acorn', coins: 20, test: c => c.r.mode === 'rush' && c.won },
  { id: 'arms', name: 'Climbed the Ladder', desc: 'Win Arms Race.', icon: 'golden', coins: 30, test: c => c.r.mode === 'arms' && c.won },
  { id: 'ace', name: 'Hole in One', desc: 'Sink a golf hole with a single stroke.', icon: 'golf', coins: 80, test: c => (c.r.flags[`ace${c.slot}`] ?? 0) > 0 },
  { id: 'wave5', name: 'Still Standing', desc: 'Clear wave 5 in Last Stand.', icon: 'robot', coins: 30, test: c => c.r.mode === 'horde' && c.r.wave > 5 },
  { id: 'wave10', name: 'Immovable', desc: 'Clear wave 10 in Last Stand.', icon: 'robot', coins: 60, test: c => c.r.mode === 'horde' && c.r.wave > 10 },
  { id: 'wave20', name: 'The Wall', desc: 'Clear wave 20 in Last Stand.', icon: 'crown', coins: 150, test: c => c.r.mode === 'horde' && c.r.wave > 20 },
  { id: 'rush', name: 'Hostile Takeover', desc: 'Beat all five bosses in Boss Rush.', icon: 'crown', coins: 120, test: c => c.r.bossRush && c.won },
  { id: 'w1', name: 'Hills Are Alive', desc: 'Clear Mossy Hills.', icon: 'star', coins: 40, test: c => world(c, 1) },
  { id: 'w2', name: 'Dust Settled', desc: 'Clear Dust Gulch.', icon: 'star', coins: 50, test: c => world(c, 2) },
  { id: 'w3', name: 'Ice Broken', desc: 'Clear Frostfjord.', icon: 'star', coins: 60, test: c => world(c, 3) },
  { id: 'w4', name: 'Out of the Fire', desc: 'Clear Cinder Peak.', icon: 'star', coins: 70, test: c => world(c, 4) },
  { id: 'w5', name: 'Legion Disbanded', desc: 'Finish the campaign.', icon: 'moon', coins: 150, test: c => world(c, 5) },
  { id: 'stars', name: 'Full Marks', desc: 'Earn all 75 campaign stars.', icon: 'star', coins: 300, test: c => Object.values(c.s.stars).reduce((a, b) => a + b, 0) >= 75 },
  { id: 'hats', name: 'Hat Person', desc: 'Own six hats.', icon: 'gift', coins: 30, test: c => c.s.own.hats.length >= 6 },
  { id: 'vet', name: 'Regulars', desc: 'Play 50 matches.', icon: 'clock', coins: 100, test: c => c.s.stats.played >= 50 },
];
