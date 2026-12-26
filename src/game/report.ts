/** What happened in a match, collected while it runs. Feeds the results screen, trophies and the rivalry record. */
import { MODE, VERSUS } from '../data/modes.ts';
import { WEAPONS } from '../data/weapons.ts';
import type { Ev, MatchConfig, ModeId, Stats } from '../sim/types.ts';
import type { World } from '../sim/world.ts';

export interface ReportPlayer { slot: number; name: string; team: number; critter: string; hat: string; ai: number; score: number; hp: number; stats: Stats; fav: string }
export interface Award { slot: number; title: string; desc: string; icon: string }
export interface Report {
  mode: ModeId; versus: boolean; coop: boolean; friend: boolean; bossRush: boolean;
  winner: number; reason: string; wins: number[]; score: number[]; round: number;
  players: ReportPlayer[]; stars: number; mission: string; wave: number; secs: number;
  /** Knockouts per slot and weapon, plus '#self' and '#water'. */
  koBy: Record<number, Record<string, number>>;
  flags: Record<string, number>;
  awards: Award[];
}

const SUM: (keyof Stats)[] = ['shots', 'hits', 'dmg', 'taken', 'self', 'kos', 'crates', 'dug', 'fell', 'combo', 'heal', 'stomps', 'ults'];
const MAX: (keyof Stats)[] = ['best', 'longest'];

export class Tally {
  koBy: Record<number, Record<string, number>> = {};
  flags: Record<string, number> = {};
  used: Record<number, Record<string, number>> = {};
  past: Stats[] = [];
  ticks = 0;
  /** Shots that hurt an enemy, per player. The simulation only counts shots. */
  hits: number[] = [];
  private seen: number[] = []; private open: boolean[] = [];

  /** Call for every event, right after the step that produced it. */
  event(e: Ev, w: World): void {
    if (e.e === 'shot') { const s = w.tank(e.id)?.slot ?? -1, n = s >= 0 ? w.s.players[s].stats.shots : 0; if (s >= 0 && n !== (this.seen[s] ?? 0)) { this.seen[s] = n; this.open[s] = true; } }
    if (e.e === 'hurt' && e.slot >= 0 && this.open[e.slot] && w.s.players[e.slot] && w.tank(e.id)?.team !== w.s.players[e.slot].team) { this.open[e.slot] = false; this.hits[e.slot] = (this.hits[e.slot] ?? 0) + 1; }
    if (e.e === 'shot') { const s = w.tank(e.id)?.slot ?? -1; if (s >= 0) (this.used[s] ??= {})[e.w] = (this.used[s]?.[e.w] ?? 0) + 1; }
    if (e.e === 'ko' || e.e === 'drown') {
      const t = w.tank(e.id), by = e.e === 'ko' ? e.slot : t?.hitBy ?? -1;
      if (t && by >= 0 && w.s.players[by]) {
        const k = (this.koBy[by] ??= {}), own = t.slot === by;
        if (own) k['#self'] = (k['#self'] ?? 0) + 1;
        else { const id = String(e.w ?? ''); if (id) k[id] = (k[id] ?? 0) + 1; if (e.e === 'drown' || e.how === 'water' || id === 'water') k['#water'] = (k['#water'] ?? 0) + 1; }
      }
    }
    if (e.e === 'holed' && e.strokes === 1) this.flags[`ace${e.slot}`] = 1;
  }
  /** Adds the stats of a finished round. */
  round(w: World): void {
    w.s.players.forEach((p, i) => { const a = this.past[i]; if (!a) { this.past[i] = { ...p.stats }; return; } for (const k of SUM) a[k] += p.stats[k]; for (const k of MAX) a[k] = Math.max(a[k], p.stats[k]); });
    this.ticks += w.s.tick;
    this.seen = []; this.open = [];
  }
}

export function buildReport(cfg: MatchConfig, w: World, tally: Tally, o: { wins: number[]; winner: number; friend: boolean; stars: number; round: number }): Report {
  const s = w.s, mode = cfg.mode;
  const players = s.players.map((p, i): ReportPlayer => {
    const used = Object.entries(tally.used[i] ?? {}).filter(([k]) => WEAPONS[k]).sort((a, b) => b[1] - a[1]);
    return { slot: i, name: p.name, team: p.team, critter: p.critter, hat: p.hat, ai: p.ai, score: p.score, hp: Math.max(0, ...s.tanks.filter(t => t.slot === i && !t.dead).map(t => Math.ceil(t.hp))), stats: { ...(tally.past[i] ?? p.stats), hits: tally.hits[i] ?? 0 }, fav: used[0]?.[0] ?? 'pea' };
  });
  const r: Report = {
    mode, versus: VERSUS.includes(mode), coop: w.coop, friend: o.friend, bossRush: cfg.mission === 'bossrush', winner: o.winner, reason: s.reason, wins: o.wins, score: s.score.slice(0, 2), round: o.round,
    players, stars: o.stars, mission: cfg.mission ?? '', wave: cfg.mission === 'bossrush' ? (o.winner === 0 ? 5 : (s.m.wave ?? 1) - 1) : s.m.wave ?? 0, secs: Math.round(tally.ticks / 60), koBy: tally.koBy, flags: tally.flags, awards: [],
  };
  r.awards = awards(r, tally);
  return r;
}

/** One small medal for each player, picked from whatever stands out most. */
function awards(r: Report, t: Tally): Award[] {
  const n = r.players.length, all: { slot: number; k: number; title: string; desc: string; icon: string }[] = [];
  r.players.forEach((p, i) => {
    const s = p.stats, acc = s.shots ? s.hits / s.shots : 0, other = r.players.filter((_, j) => j !== i).map(q => q.stats), beats = (f: (x: Stats) => number): number => { const o = Math.max(0, ...other.map(f)), v = f(s); return v > 0 && v >= o ? 1 : 0.35; };
    const add = (k: number, title: string, desc: string, icon: string): void => { if (k > 0.15) all.push({ slot: i, k, title, desc, icon }); };
    if (s.shots >= 3) add(acc * 1.1 * beats(x => (x.shots ? x.hits / x.shots : 0)), 'Deadeye', `${Math.round(acc * 100)}% of shots hit`, 'eye');
    add((s.best / 75) * beats(x => x.best), 'Heavy Hitter', `${Math.round(s.best)} damage in one shot`, 'big');
    add((s.longest / 150) * beats(x => x.longest), 'Long Distance', `Hit from ${Math.round(s.longest)} m`, 'dart');
    add((s.dug / 9000) * beats(x => x.dug), 'Landscaper', 'Moved the most earth', 'drill');
    add((s.crates / 5) * beats(x => x.crates), 'Collector', `${s.crates} crates picked up`, 'gift');
    add((s.kos / 5) * beats(x => x.kos), 'Finisher', `${s.kos} knockout${s.kos === 1 ? '' : 's'}`, 'glove');
    add((s.self / 45) * 0.9, 'Own Worst Enemy', `${Math.round(s.self)} damage to self`, 'boomer');
    add((s.fell / 40) * 0.7, 'Gravity Tester', `${Math.round(s.fell)} fall damage`, 'feather');
    add((s.stomps / 2) * 0.9, 'Heavy Landing', 'Landed on somebody', 'moose');
    add((s.taken / 130) * 0.8, 'Punching Bag', `Took ${Math.round(s.taken)} damage and kept going`, 'shield');
    if (s.shots >= 3 && s.hits === 0) add(0.95, 'Warning Shots', 'Every shot was a warning', 'gust');
    if (Object.keys(t.used[i] ?? {}).length >= 5) add(0.55, 'Try Everything', `${Object.keys(t.used[i]).length} different weapons`, 'dice');
    add(0.2, 'Good Sport', 'Turned up and had fun', 'star');
  });
  const out: Award[] = [], taken = new Set<string>();
  for (let i = 0; i < n; i++) { const b = all.filter(a => a.slot === i && !taken.has(a.title)).sort((x, y) => y.k - x.k)[0]; if (b) { taken.add(b.title); out.push({ slot: i, title: b.title, desc: b.desc, icon: b.icon }); } }
  void MODE;
  return out;
}
