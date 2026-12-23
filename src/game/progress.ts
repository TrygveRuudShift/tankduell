/** Everything a player keeps between sessions: profile, coins, unlocks, campaign stars, records and settings. Lives in localStorage. */
import { ACHIEVEMENTS, type Achievement } from '../data/achievements.ts';
import { CRITTERS } from '../data/critters.ts';
import type { SlotConfig } from '../sim/types.ts';
import type { Report } from './report.ts';

export interface Profile { name: string; critter: string; paint: string; hat: string; trail: string }
export interface Options {
  sfx: number; music: number; voice: number;
  quality: 'auto' | 0 | 1 | 2;
  /** Screen shake and flashes, 0..1. */
  shake: number;
  /** drag: point where you want to shoot. sling: pull back like a slingshot. */
  aim: 'drag' | 'sling';
  fire: 'tap' | 'hold';
  lefty: boolean; vibrate: boolean; hints: boolean;
}
export interface Rival { name: string; critter: string; w: number; l: number; d: number; coop: number; last: number }
export interface Upgrades { armor: number; engine: number; power: number; shield: number }
export interface Save {
  v: number; id: string; me: Profile; pal: Profile;
  xp: number; coins: number;
  own: { hats: string[]; paints: string[]; trails: string[] };
  stars: Record<string, number>;
  up: Upgrades;
  best: { wave: number; bossRush: number; daily: string; dailyWave: number };
  rivals: Record<string, Rival>;
  stats: { played: number; won: number; dmg: number; kos: number; shots: number; secs: number };
  ach: Record<string, number>;
  seen: Record<string, number>;
  opt: Options;
}

const KEY = 'tankduell.save';
const rid = (): string => { const a = new Uint8Array(9); crypto.getRandomValues(a); return Array.from(a, b => b.toString(36).padStart(2, '0')).join('').slice(0, 14); };
export const freshSave = (): Save => ({
  v: 1, id: rid(),
  me: { name: 'Player 1', critter: 'fox', paint: 'classic', hat: 'none', trail: 'smoke' },
  pal: { name: 'Player 2', critter: 'penguin', paint: 'classic', hat: 'none', trail: 'smoke' },
  xp: 0, coins: 60, own: { hats: ['none', 'helmet'], paints: ['classic'], trails: ['smoke'] },
  stars: {}, up: { armor: 0, engine: 0, power: 0, shield: 0 },
  best: { wave: 0, bossRush: 0, daily: '', dailyWave: 0 }, rivals: {},
  stats: { played: 0, won: 0, dmg: 0, kos: 0, shots: 0, secs: 0 }, ach: {}, seen: {},
  opt: { sfx: 0.8, music: 0.55, voice: 0.7, quality: 'auto', shake: 1, aim: 'drag', fire: 'tap', lefty: false, vibrate: true, hints: true },
});
/** Fills in anything an older or damaged save lacks, one level deep. */
export function mend(raw: unknown): Save {
  const base = freshSave();
  if (!raw || typeof raw !== 'object') return base;
  const o = raw as Record<string, unknown>;
  for (const k of Object.keys(base) as (keyof Save)[]) {
    const b = base[k] as unknown, v = o[k];
    if (v === undefined || v === null || typeof v !== typeof b) continue;
    (base as unknown as Record<string, unknown>)[k] = typeof b === 'object' ? { ...(b as object), ...(v as object) } : v;
  }
  if (!CRITTERS.some(c => c.id === base.me.critter)) base.me.critter = 'fox';
  if (!CRITTERS.some(c => c.id === base.pal.critter)) base.pal.critter = 'penguin';
  base.me.name = cleanName(base.me.name, 'Player 1'); base.pal.name = cleanName(base.pal.name, 'Player 2');
  return base;
}
export const cleanName = (s: unknown, or = 'Player'): string => { const t = String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14); return t || or; };

/** A profile that arrived from another device, made safe to show. */
export function cleanProfile(p: Partial<Profile> | null | undefined, or = 'Player'): Profile {
  const id = (v: unknown, d: string): string => (typeof v === 'string' && /^[a-z0-9_-]{1,16}$/i.test(v) ? v : d);
  return { name: cleanName(p?.name, or), critter: CRITTERS.some(c => c.id === p?.critter) ? p!.critter! : 'fox', paint: id(p?.paint, 'classic'), hat: id(p?.hat, 'none'), trail: id(p?.trail, 'smoke') };
}
export function cleanUp(u: Partial<Upgrades> | null | undefined): Upgrades { const n = (k: keyof Upgrades): number => Math.max(0, Math.min(UPGRADES.find(q => q.id === k)!.max, Math.floor(Number(u?.[k]) || 0))); return { armor: n('armor'), engine: n('engine'), power: n('power'), shield: n('shield') }; }

export let save: Save = freshSave();
const store = (): Storage | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };
export function loadSave(): Save { try { save = mend(JSON.parse(store()?.getItem(KEY) ?? 'null')); } catch { save = freshSave(); } return save; }
let timer = 0;
/** Writes soon, not immediately, so sliders do not hammer storage. */
export function keep(now = false): void { clearTimeout(timer); const w = (): void => { try { store()?.setItem(KEY, JSON.stringify(save)); } catch { /* private mode or full: play on without saving */ } }; if (now) w(); else timer = setTimeout(w, 250) as unknown as number; }
export function wipe(): void { const { id, opt } = save; save = freshSave(); save.id = id; save.opt = opt; keep(true); }

// ---------------------------------------------------------------- levels
const RANKS = ['Recruit', 'Cadet', 'Gunner', 'Corporal', 'Sergeant', 'Tank Driver', 'Lieutenant', 'Captain', 'Major', 'Colonel', 'General', 'Field Marshal', 'Living Legend'];
export const levelAt = (xp: number): number => Math.floor(Math.sqrt(xp / 60)) + 1;
export const xpFor = (level: number): number => (level - 1) * (level - 1) * 60;
export const rankName = (level: number): string => RANKS[Math.min(RANKS.length - 1, Math.floor((level - 1) / 3))];
export const totalStars = (): number => Object.values(save.stars).reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- shop
export type Kind = 'hats' | 'paints' | 'trails';
export const owns = (k: Kind, id: string): boolean => save.own[k].includes(id);
export function buy(k: Kind, id: string, price: number): boolean { if (owns(k, id)) return true; if (save.coins < price) return false; save.coins -= price; save.own[k].push(id); keep(); return true; }
export const UPGRADES: { id: keyof Upgrades; name: string; desc: string; icon: string; max: number; cost: number }[] = [
  { id: 'armor', name: 'Thicker Plates', desc: '8% less damage taken', icon: 'girder', max: 4, cost: 60 },
  { id: 'engine', name: 'Bigger Engine', desc: '20% more fuel', icon: 'jet', max: 3, cost: 50 },
  { id: 'power', name: 'Better Powder', desc: '7% more damage', icon: 'big', max: 4, cost: 70 },
  { id: 'shield', name: 'Starter Bubble', desc: '12 point shield at the start', icon: 'shield', max: 3, cost: 60 },
];
export const upCost = (u: (typeof UPGRADES)[number]): number => u.cost * (save.up[u.id] + 1);
export function buyUp(u: (typeof UPGRADES)[number]): boolean { const c = upCost(u); if (save.up[u.id] >= u.max || save.coins < c) return false; save.coins -= c; save.up[u.id]++; keep(); return true; }

// ---------------------------------------------------------------- after a match
export interface Payout { xp: number; coins: number; lines: { label: string; xp: number; coins: number }[]; level: [number, number]; ach: Achievement[]; record: string }
export function settle(r: Report, slot: number, rival?: { id: string; name: string; critter: string }): Payout {
  const me = r.players[slot], won = r.winner === me.team, before = levelAt(save.xp), out: Payout = { xp: 0, coins: 0, lines: [], level: [before, before], ach: [], record: '' };
  const line = (label: string, xp: number, coins: number): void => { xp = Math.round(xp); coins = Math.round(coins); if (xp || coins) out.lines.push({ label, xp, coins }); out.xp += xp; out.coins += coins; };
  line('Took part', 25, 6);
  if (won) line(r.coop ? 'Mission complete' : 'Victory', 50, 14);
  line('Damage', Math.min(70, me.stats.dmg / 5), Math.min(12, me.stats.dmg / 40));
  if (me.stats.kos) line('Knockouts', Math.min(60, me.stats.kos * 10), Math.min(12, me.stats.kos * 2));
  if (r.friend) line('Playing together', 20, 6);
  if (r.mission && r.stars > 0) {
    const old = save.stars[r.mission] ?? 0, gain = Math.max(0, r.stars - old);
    if (gain) { line(`${gain} new star${gain > 1 ? 's' : ''}`, gain * 25, gain * 15); save.stars[r.mission] = r.stars; }
  }
  if (r.mode === 'horde') {
    const k = r.bossRush ? 'bossRush' : 'wave', best = save.best[k];
    line(r.bossRush ? 'Bosses beaten' : `Reached wave ${r.wave}`, r.wave * 9, r.wave * 3);
    if (r.wave > best) { save.best[k] = r.wave; if (best) out.record = r.bossRush ? 'New Boss Rush record!' : `New record: wave ${r.wave}!`; }
  }
  const s = save.stats;
  s.played++; if (won) s.won++; s.dmg += Math.round(me.stats.dmg); s.kos += me.stats.kos; s.shots += me.stats.shots; s.secs += r.secs;
  if (rival) {
    const q = (save.rivals[rival.id] ??= { name: rival.name, critter: rival.critter, w: 0, l: 0, d: 0, coop: 0, last: 0 });
    q.name = rival.name; q.critter = rival.critter; q.last = Date.now();
    if (r.coop) q.coop++; else if (r.winner < 0) q.d++; else if (won) q.w++; else q.l++;
  }
  for (const a of ACHIEVEMENTS) if (!save.ach[a.id] && a.test?.({ r, s: save, slot, won })) { save.ach[a.id] = Date.now(); out.ach.push(a); out.coins += a.coins; }
  save.xp += out.xp; save.coins += out.coins;
  out.level[1] = levelAt(save.xp);
  if (out.level[1] > before) { const c = 25 * (out.level[1] - before); save.coins += c; out.coins += c; out.lines.push({ label: `Level ${out.level[1]}`, xp: 0, coins: c }); }
  keep(true);
  return out;
}

export const slotFor = (p: Profile, team: number, ai = 0): SlotConfig => ({ name: p.name, team, critter: p.critter, paint: p.paint, hat: p.hat, trail: p.trail, ai });
