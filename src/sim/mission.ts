/** Rules for campaign missions: objectives, reinforcements and star conditions. */
import { MISSION, type MissionDef } from '../data/missions.ts';
import { UNITS } from '../data/units.ts';
import { findFloors, makePad } from './mapgen.ts';
import type { End, ModeDef } from './modes.ts';
import { addProp, PROP_DEF, putProp } from './props.ts';
import { addHero, addUnit, pickSpots, revive, turnOrder } from './setup.ts';
import type { Prop, PropKind, Tank } from './types.ts';
import type { World } from './world.ts';

const def = (w: World): MissionDef => MISSION[w.s.cfg.mission ?? '1-1'];

/** Best standing spot near a wanted x. */
function spotNear(w: World, x: number, avoid = 7): { x: number; y: number } {
  const list = findFloors(w.t, w.s.waterY, 1.5, 8);
  let best = { x, y: w.t.floor(x, w.t.h - 1) }, bs = 1e9;
  for (const f of list) {
    let c = Math.abs(f.x - x) + f.slope * 5 - Math.min(f.head, 40) * 0.1;
    for (const t of w.s.tanks) if (!t.dead && Math.abs(t.x - f.x) < avoid && Math.abs(t.y - f.y) < 8) c += 30;
    if (c < bs) { bs = c; best = { x: f.x, y: f.y }; }
  }
  return best;
}

export function deploy(w: World, list: [string, number, number?][], drop = false): void {
  for (const [unit, fx, h] of list) {
    const x = fx * w.t.w, u = UNITS[unit];
    if (u.fly || u.boss === 'kraken') { addUnit(w, unit, x, (h ?? 60) + w.s.waterY * (u.boss === 'kraken' ? 1 : 0)); }
    else {
      const f = spotNear(w, x);
      if (u.boss || u.ai === 'turret') makePad(w.t, f.x, f.y);
      const t = addUnit(w, unit, f.x, f.y);
      if (drop) { t.y += 26; t.ground = false; t.chute = 1; }
    }
    if (drop) w.emit('summon', { x, y: (h ?? 40) + 10 });
  }
}

function setup(w: World): void {
  const s = w.s, d = def(w), W = w.t.w;
  s.order = [...turnOrder(w), -1];
  const heroes = s.players.length;
  const spots = pickSpots(w, Math.max(heroes, 2), W * d.spawn[0], W * d.spawn[1], 12);
  const squad = heroes === 1 ? 2 : 1;      // alone you command both tanks
  for (const p of s.players) {
    Object.assign(p.ammo, { pea: -1 });
    for (const [id, n] of Object.entries(d.kit)) p.ammo[id] = (p.ammo[id] ?? 0) + n * squad;
  }
  for (let i = 0; i < heroes * squad; i++) {
    const f = spots[i % spots.length], slot = i % heroes;
    makePad(w.t, f.x, f.y);
    const t = addHero(w, slot, f.x, f.y);
    if (squad > 1) t.name = `${s.players[slot].name} ${'I'.repeat(i + 1)}`;
    t.face = d.spawn[0] > 0.3 ? (i % 2 ? 1 : -1) : 1;
    t.aim = t.face > 0 ? 50 : 130;
  }
  for (const [k, fx, h, v] of d.props ?? []) {
    const kind = k as PropKind, f = spotNear(w, fx * W, 5);
    const p = h !== undefined ? addProp(w, kind, fx * W, h) : putProp(w, kind, kind === 'mine' ? fx * W : f.x);
    if (h === undefined && kind !== 'mine') p.y = f.y + PROP_DEF[kind].r * (kind === 'exit' ? 0.9 : 1) + 0.1;
    if (kind === 'spring') p.y = f.y + 0.4;
    if (kind === 'mine') p.t = 1;
    if (kind === 'core') p.team = 0; else if (kind === 'gen' || kind === 'shieldgen' || kind === 'cage') p.team = 1;
    if (v) p.v = v;
  }
  deploy(w, d.enemies);
  if (d.wind !== undefined) s.wind = Math.round(s.wind * (d.wind / 3) * 10) / 10;
  s.m = { ...s.m, got: 0, broke: 0, out: [], waves: 0, lost: 0, kos: 0, need: d.goal.n ?? 0, rounds: 0 };
}

const enemiesLeft = (w: World): number => w.s.tanks.filter(t => !t.dead && t.team === 1 && t.unit !== 'decoy').length;
const heroesLeft = (w: World): number => w.s.tanks.filter(t => !t.dead && t.team === 0 && t.slot >= 0).length;

/** Tanks a mission waits for. A bot is company: it never has to find the way out, and it cannot finish an errand alone. */
export function crew(w: World): Tank[] { const l = w.s.tanks.filter(t => !t.dead && t.slot >= 0), P = w.s.players; return P.some(p => !p.ai) ? l.filter(t => !P[t.slot].ai) : l; }

function done(w: World): End | null {
  const s = w.s, d = def(w), g = d.goal;
  const core = s.props.find(p => p.k === 'core');
  if (heroesLeft(w) === 0) return { winner: 1, reason: 'wiped' };
  if (!crew(w).length && (g.k === 'reach' || g.k === 'collect' || g.k === 'rescue' || g.k === 'destroy')) return { winner: 1, reason: 'wiped' };
  if (g.k === 'protect' && !core) return { winner: 1, reason: 'lostcore' };
  const wavesLeft = (d.waves?.length ?? 0) - s.m.waves;
  switch (g.k) {
    case 'kill': return enemiesLeft(w) === 0 && wavesLeft <= 0 ? win() : null;
    case 'boss': return s.tanks.some(t => !t.dead && UNITS[t.unit]?.boss) ? null : win();
    case 'survive': case 'protect': return s.m.rounds >= (g.n ?? 5) || (enemiesLeft(w) === 0 && wavesLeft <= 0) ? win() : null;
    case 'destroy': return s.m.broke >= (g.n ?? 1) ? win() : null;
    case 'rescue': case 'collect': return s.m.got >= (g.n ?? 1) ? win() : null;
    case 'reach': return crew(w).every(t => s.m.out.includes(t.id)) ? win() : null;
  }
}
const win = (): End => ({ winner: 0, reason: 'mission' });

/** Stars: finished, fast enough, and the bonus condition. */
export function missionStars(w: World): boolean[] {
  const s = w.s, d = def(w);
  if (s.winner !== 0) return [false, false, false];
  let bonus = false;
  if (d.bonus.k === 'nodeath') bonus = s.m.lost === 0;
  else if (d.bonus.k === 'hp') { const c = s.props.find(p => p.k === 'core'); bonus = !!c && (c.hp / c.maxHp) * 100 >= (d.bonus.n ?? 50); }
  else bonus = true;
  return [true, s.m.rounds < d.par + (d.goal.k === 'survive' || d.goal.k === 'protect' ? 1 : 0), bonus];
}

export const missionMode: ModeDef = {
  setup,
  turnEnd(w) {
    const s = w.s, d = def(w);
    if (!w.lastOfRound()) return;
    // End of a full round.
    s.m.rounds++;
    if (d.rise) s.waterTo += d.rise;
    // Shield generators keep nearby robots bubbled up.
    for (const p of s.props) if (p.k === 'shieldgen') for (const t of s.tanks) if (!t.dead && t.team === 1 && Math.abs(t.x - p.x) < 34 && t.shield < 14) { t.shield = 14; w.emit('shield', { id: t.id }); }
  },
  beforeTurn(w) {
    const s = w.s, d = def(w);
    const list = d.waves ?? [];
    let next = list[s.m.waves];
    // Reinforcements arrive on schedule, or early when the field is empty and the goal is to clear it.
    if (next && w.lastOfRound() && (s.m.rounds >= next.at || (enemiesLeft(w) === 0 && (d.goal.k === 'kill' || d.goal.k === 'survive' || d.goal.k === 'protect')))) {
      s.m.waves++;
      // They have only just landed, so the players get to go first.
      s.ptr = s.order.length - 1;
      deploy(w, next.list, true);
      w.emit('wave', { n: s.m.waves, say: next.say });
      next = list[s.m.waves];
    }
    return false;
  },
  knockout(w, t) { if (t.slot >= 0) w.s.m.lost++; else w.s.m.kos++; },
  skip: (w, slot) => def(w).goal.k === 'reach' && w.s.tanks.filter(t => t.slot === slot && !t.dead).every(t => w.s.m.out.includes(t.id)),
  picked(w, p, t) {
    const s = w.s;
    if (p.k === 'acorn') { s.m.got++; w.emit('objective', { n: s.m.got, of: s.m.need, x: p.x, y: p.y }); }
    if (p.k === 'exit' && !s.m.out.includes(t.id)) { s.m.out.push(t.id); w.emit('escaped', { id: t.id, x: t.x, y: t.y }); }
  },
  propBroken(w, p: Prop) {
    const s = w.s, g = def(w).goal.k;
    if ((g === 'destroy' && (p.k === 'gen' || p.k === 'shieldgen')) || p.k === 'target') { s.m.broke++; w.emit('objective', { n: s.m.broke, of: s.m.need, x: p.x, y: p.y }); }
    if (p.k === 'cage') { s.m.got++; w.emit('freed', { x: p.x, y: p.y }); w.emit('objective', { n: s.m.got, of: s.m.need, x: p.x, y: p.y }); }
  },
  propLost(w, p) {
    // Objectives never soft-lock: a prop that falls in the drink counts as dealt with, or comes back.
    if (p.k === 'gen' || p.k === 'shieldgen' || p.k === 'cage') { p.hp = 0; missionMode.propBroken!(w, p); p.hp = -1; return true; }
    if (p.k === 'acorn') { const f = pickSpots(w, 1, w.t.w * 0.1, w.t.w * 0.9, 20)[0]; p.x = f.x; p.y = f.y + 3; p.vx = 0; p.vy = 0; p.rest = 0; return true; }
    return false;
  },
  check: done,
};

/** Boot camp: a flat range with dummies and no pressure. The lesson script lives in the UI. */
export const tutorialMode: ModeDef = {
  setup(w) {
    const s = w.s, W = w.t.w;
    s.order = [0];
    s.wind = 0;
    s.players[0].ammo = { pea: -1 };
    const f = spotNear(w, W * 0.18);
    makePad(w.t, f.x, f.y);
    addHero(w, 0, f.x, f.y);
    for (const x of [0.5, 0.72]) { const q = spotNear(w, W * x); makePad(w.t, q.x, q.y); addUnit(w, 'decoy', q.x, q.y); }
    s.m = { ...s.m, got: 0 };
  },
  turnStart(w) {
    const s = w.s;
    s.wind = s.flags.tutWind ? 6 : 0;
    // Dummies pop back up so the range never runs dry.
    for (const t of s.tanks) if (t.dead && t.slot < 0) { t.dead = false; t.hp = t.maxHp; delete s.flags[`ko${t.id}`]; const q = spotNear(w, w.t.w * w.range(0.4, 0.85)); makePad(w.t, q.x, q.y); t.x = q.x; t.y = q.y + t.r + 0.1; t.ground = true; w.emit('respawn', { id: t.id, x: t.x, y: t.y }); }
    for (const t of s.tanks) if (t.dead && t.slot >= 0) revive(w, t, 0.1, 0.3);
  },
  check: () => null,
};
