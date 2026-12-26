/** Last Stand: endless waves of robots with an upgrade card between each one. */
import { BOSS_RUSH } from '../data/missions.ts';
import { PERK, PERKS } from '../data/perks.ts';
import { UNITS } from '../data/units.ts';
import { generateTerrain, makePad } from './mapgen.ts';
import { deploy } from './mission.ts';
import type { ModeDef } from './modes.ts';
import { healTank } from './combat.ts';
import { loadout, pickSpots, revive, scatterProps, spawnTeams, turnOrder } from './setup.ts';
import { place } from './tanks.ts';
import type { MapType, Mods, Player } from './types.ts';
import type { World } from './world.ts';

const COST: Record<string, number> = { grunt: 1, rusher: 0.8, drone: 1.2, mortar: 1.6, sniper: 1.5, pyro: 1.5, icer: 1.5, miner: 1.4, medic: 1.7, warden: 1.8, volley: 2.4, ufoling: 1.8 };
const UNLOCK: [string, number][] = [['grunt', 1], ['rusher', 2], ['drone', 3], ['mortar', 4], ['pyro', 5], ['sniper', 6], ['miner', 6], ['icer', 7], ['medic', 8], ['warden', 9], ['volley', 11], ['ufoling', 12]];
const BOSSES = ['b_digger', 'b_scorp', 'b_zepp', 'b_baron'];
const FIELDS: MapType[] = ['hills', 'mesa', 'arches', 'peak', 'towers', 'craters', 'islands', 'valley'];

const rush = (w: World): boolean => w.s.cfg.mission === 'bossrush';

function wave(w: World, n: number): void {
  const s = w.s, party = s.players.length;
  if (rush(w)) {
    const r = BOSS_RUSH[n - 1];
    s.m.scale = 0;
    deploy(w, [[r.boss, r.x, r.h], ...r.help], true);
    w.emit('wave', { n, boss: true });
    return;
  }
  s.m.scale = Math.max(0, n - 4) * 1.5;
  const list: [string, number, number?][] = [];
  const side = (): number => (w.chance(0.5) ? w.range(0.72, 0.95) : w.range(0.05, 0.28));
  let budget = 1.6 + n * 0.72 + (party - 1) * 0.8;
  if (n % 5 === 0) {
    const id = BOSSES[(n / 5 - 1) % BOSSES.length];
    list.push([id, w.chance(0.5) ? 0.84 : 0.16, UNITS[id].fly ? 64 : undefined]);
    budget *= 0.3;
  }
  const pool = UNLOCK.filter(u => u[1] <= n);
  while (budget > 0.7 && list.length < 7) {
    const [id] = w.pick(pool);
    if (COST[id] > budget + 0.4) continue;
    budget -= COST[id];
    list.push([id, side(), UNITS[id].fly ? w.range(56, 74) : undefined]);
  }
  deploy(w, list, true);
  w.emit('wave', { n, boss: n % 5 === 0 });
}

function offers(w: World, p: Player): string[] {
  const out: string[] = [];
  const have = (id: string) => p.perks.filter(k => k === id).length;
  for (let guard = 0; out.length < 3 && guard < 200; guard++) {
    const c = w.pick(PERKS);
    if (out.includes(c.id) || have(c.id) >= c.max) continue;
    if (c.tier === 3 && !w.chance(0.3)) continue;
    if (c.tier === 2 && !w.chance(0.65)) continue;
    if (c.id === 'patch' && !w.s.tanks.some(t => t.slot === p.slot && t.hp < t.maxHp * 0.6)) continue;
    out.push(c.id);
  }
  return out;
}

export function applyPerk(w: World, p: Player, id: string): void {
  const c = PERK[id];
  if (!c) return;
  p.perks.push(id);
  for (const k in c.mods) p.mods[k as keyof Mods] += c.mods[k as keyof Mods]!;
  for (const k in c.mul) p.mods[k as keyof Mods] *= c.mul[k as keyof Mods]!;
  const t = w.s.tanks.find(k => k.slot === p.slot);
  if (t && c.hp) { t.maxHp += c.hp; if (!t.dead) healTank(w, t, c.hp); }
  if (t && c.heal && !t.dead) healTank(w, t, c.heal);
  for (const a of c.ammo ?? []) w.give(p.slot, a === '?' ? w.drawWeapon(p) : a);
  w.emit('perk', { slot: p.slot, id });
}

export const hordeMode: ModeDef = {
  setup(w) {
    spawnTeams(w, 1);
    scatterProps(w);
    w.s.order = [...turnOrder(w), -1];
    loadout(w);
    w.s.m = { ...w.s.m, wave: 0, scale: 0, asked: 0 };
  },
  beforeTurn(w) {
    const s = w.s;
    if (s.tanks.some(t => !t.dead && t.team === 1)) return false;
    if (s.m.wave > 0 && s.m.asked < s.m.wave) {
      // Between waves: everyone picks a card.
      s.m.asked = s.m.wave;
      const data: Record<number, string[]> = {};
      for (const p of s.players) data[p.slot] = offers(w, p);
      w.emit('cleared', { n: s.m.wave });
      s.m.offers = data;
      const need = s.players.filter(p => !p.ai).map(p => p.slot);
      for (const p of s.players) if (p.ai) applyPerk(w, p, data[p.slot][0]);
      if (need.length) { w.hold({ kind: 'perk', need, data }); return true; }
    }
    next(w);
    return false;
  },
  resolve(w, b, answers) {
    const data = b.data as Record<number, string[]>;
    for (const slot of b.need) { const id = String(answers[slot]); applyPerk(w, w.s.players[slot], data[slot].includes(id) ? id : data[slot][0]); }
    w.nextTurn();
  },
  knockout(w, t) { if (t.slot < 0) { w.s.score[0] += UNITS[t.unit]?.score ?? 10; } },
  check(w) {
    const s = w.s;
    if (rush(w) && s.m.wave >= BOSS_RUSH.length && !s.tanks.some(t => !t.dead && t.team === 1)) return { winner: 0, reason: 'bosses' };
    return s.tanks.some(t => !t.dead && t.team === 0 && t.slot >= 0) ? null : { winner: 1, reason: 'overrun' };
  },
};

function next(w: World): void {
  const s = w.s, n = ++s.m.wave;
  s.score[1] = n;
  if (n > 1 && (rush(w) || n % 5 === 1)) {
    // Fresh battlefield after every boss.
    s.cfg.map = rush(w) ? { ...BOSS_RUSH[n - 1].map } : { ...s.cfg.map, type: FIELDS[Math.floor(n / 5) % FIELDS.length] };
    s.waterY = s.waterTo = s.cfg.map.water;
    s.grav = (s.cfg.map.theme === 'lunar' ? 0.5 : 1) * (w.has('lowgrav') ? 0.5 : 1);
    w.t = generateTerrain(s.cfg.map, s.cfg.seed + n * 77);
    s.props = []; s.clouds = []; s.flames = [];
    s.tanks = s.tanks.filter(t => t.slot >= 0);
    const [x0, x1] = rush(w) ? [0.08, 0.38] : [0.3, 0.7], spots = pickSpots(w, s.tanks.length, w.t.w * x0, w.t.w * x1, 16);
    s.tanks.forEach((t, i) => { makePad(w.t, spots[i].x, spots[i].y); place(w, t, spots[i].x, spots[i].y + t.r + 0.1); t.ground = true; });
    scatterProps(w);
    w.emit('newmap', {});
  }
  s.tanks = s.tanks.filter(t => t.slot >= 0 || !t.dead);
  for (const t of s.tanks) {
    if (t.slot < 0) continue;
    // Fallen friends return with half health.
    if (t.dead) { revive(w, t, rush(w) ? 0.08 : 0.3, rush(w) ? 0.4 : 0.7); t.hp = Math.round(t.maxHp / 2); }
    else if (n > 1) healTank(w, t, t.maxHp * (rush(w) ? 0.4 : 0.12));
    t.shield = Math.max(t.shield, s.players[t.slot].mods.shieldStart);
  }
  wave(w, n);
  s.ptr = -1;      // players always open a wave
}
