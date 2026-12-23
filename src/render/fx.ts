/** Turns simulation events into explosions, splashes, beams and comic-book noise. */
import * as THREE from 'three';
import type { Ev } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import type { Rig } from './camera.ts';
import type { Decor } from './decor.ts';
import type { Look, Wave } from './gfx.ts';
import type { Labels } from './labels.ts';
import { rnd, T, type Beams, type Debris, type Particles } from './particles.ts';
import type { Scenery } from './scenery.ts';
import type { TerrainView } from './terrainView.ts';
import type { Theme } from './themes.ts';

export type C3 = [number, number, number];
export const L = (h: string, k = 1): C3 => { const c = new THREE.Color(h); return [c.r * k, c.g * k, c.b * k]; };
const FIRE = [L('#fff3c4', 2.6), L('#ffc736', 1.9), L('#ff7419', 1.35), L('#5d3d38', 0.8)];
const SMOKE = [L('#a89c92'), L('#8d857f'), L('#7d7874')];
const WHITE = [L('#ffffff'), L('#e8eef5')];

interface Style { ball: C3[]; smoke: C3[] | null; spark: C3[]; light: string; hot: number; chunks: number; add: number }
const S = (ball: C3[], smoke: C3[] | null, spark: C3[], light: string, hot = 0.6, chunks = 1, add = 0.1): Style => ({ ball, smoke, spark, light, hot, chunks, add });
const STYLE: Record<string, Style> = {
  std: S(FIRE, SMOKE, [L('#ffe9a0', 2.4), L('#ff8a2a', 1.6)], '#ffb060'),
  frost: S([L('#ffffff', 1.8), L('#bdeaff', 1.3), L('#6fc4f5'), L('#dff4ff')], [L('#eaf7ff'), L('#cfe8f7')], [L('#e6faff', 2), L('#8fdcff', 1.4)], '#9fe0ff', 0, 0.5),
  acid: S([L('#f0ffb0', 1.9), L('#a8f53a', 1.4), L('#4fae1f'), L('#2c5a1c')], [L('#9adf5a'), L('#6f9f4a')], [L('#d8ff6a', 2), L('#6fdf2f', 1.4)], '#a0ff50', 0, 0.6),
  void: S([L('#ffffff', 2.2), L('#d98bff', 1.8), L('#7a2be0', 1.2), L('#1b0a3a')], [L('#5a3a8a'), L('#32204f')], [L('#f0c0ff', 2.4), L('#a04bff', 1.8)], '#b060ff', 0.3, 1, 0.3),
  zap: S([L('#ffffff', 2.6), L('#a8f0ff', 2), L('#3fa8ff', 1.4), L('#274a7a')], null, [L('#f4ffff', 3), L('#7fe4ff', 2)], '#8fe4ff', 0.3, 0.4, 0.5),
  spark: S([L('#ffffff', 2.6), L('#c9f4ff', 1.8), L('#6fb4e8', 1.1)], [L('#c4ccd6'), L('#9aa3b0')], [L('#ffffff', 3), L('#9fe4ff', 2)], '#cfeaff', 0.3, 0.6),
  blood: S([L('#ffd0d8', 1.9), L('#f0385a', 1.4), L('#9a1534'), L('#3d0f20')], [L('#8a3a50'), L('#5c2c3c')], [L('#ff8aa0', 2), L('#e02a50', 1.5)], '#ff5070', 0.2),
  ghost: S([L('#ffffff', 1.7), L('#cfe4ff', 1.4), L('#8fb0e8'), L('#55639a')], [L('#c4d2ee'), L('#93a2c9')], [L('#eaf4ff', 2)], '#bcd6ff', 0, 0.3, 0.4),
  party: S([L('#ffffff', 2.2), L('#ffb0e0', 1.6), L('#ff5fae', 1.1), L('#8a3a78')], [L('#ffd6ee'), L('#e3b8d6')], [L('#fff08a', 2.6), L('#7ff0ff', 2)], '#ff9fe0', 0.2, 0.4),
  honey: S([L('#fff2b0', 1.9), L('#ffc02e', 1.4), L('#c97a12')], [L('#e8b860'), L('#b98a40')], [L('#ffe07a', 2)], '#ffc850', 0, 0.5),
  feather: S(FIRE, WHITE, [L('#fff0b0', 2.4)], '#ffb060'),
  stone: S([L('#f0e4d0', 1.2), L('#bfae98'), L('#94887c')], [L('#b8aa98'), L('#9a8f84')], [L('#fff0c8', 1.6)], '#ffe0b0', 0, 1.7, 0),
};
STYLE.tank = S(FIRE, [L('#6a6066'), L('#4c464e'), L('#6a666c')], [L('#ffe9a0', 2.6), L('#ff8a2a', 1.8)], '#ffb060', 0.8, 1.2);
STYLE.big = STYLE.std; STYLE.fire = STYLE.std; STYLE.nuke = STYLE.std; STYLE.pop = STYLE.std; STYLE.candy = STYLE.party; STYLE.piano = STYLE.stone;
export const CONFETTI = ['#ff4f8b', '#ffd23e', '#5fd46a', '#3fb4ff', '#b06bff', '#ff8a2a'].map(c => [L(c, 1.1)]);
const pick = <X>(l: readonly X[]): X => l[Math.floor(Math.random() * l.length)];

export interface FxHost {
  world: World; theme: Theme; p: Particles; d: Debris; b: Beams; rig: Rig; look: Look; tv: TerrainView; decor: Decor; sky: Scenery; labels: Labels;
  /** Screen shake and flashes scale with this. */
  calm: number;
  slow(k: number, seconds: number): void;
}

export class Fx {
  private h: FxHost;
  private lights: { l: THREE.PointLight; t: number; d: number; k: number }[] = [];
  private waves: (Wave & { gx: number; gy: number; gr: number; t: number; d: number; k0: number })[] = [];
  private soil: string[]; private dust: C3[]; private grass: C3[];
  private words = 0;

  constructor(h: FxHost, scene: THREE.Scene) {
    this.h = h;
    for (let i = 0; i < 2; i++) { const l = new THREE.PointLight('#ffb060', 0, 70, 1.6); l.position.set(0, -999, 9); scene.add(l); this.lights.push({ l, t: 1, d: 1, k: 0 }); }
    const th = h.theme;
    this.soil = [th.soil.mid, th.soil.top, th.soil.deep, th.soil.stone, th.rock];
    this.dust = [L(th.soil.mid, 1.15), L(th.soil.stone, 0.9)];
    this.grass = [L(th.turf.color), L(th.turf.edge)];
  }
  setHost(h: Partial<FxHost>): void { Object.assign(this.h, h); }

  // ------------------------------------------------------------ building blocks
  light(x: number, y: number, c: string, k: number, d: number): void { const s = this.lights.reduce((a, b) => (a.t / a.d > b.t / b.d ? a : b)); s.l.color.set(c); s.l.position.set(x, y + 2, 9); s.t = 0; s.d = d; s.k = k; }
  wave(x: number, y: number, r: number, k = 1): void { if (this.waves.length > 5) this.waves.shift(); this.waves.push({ x: 0, y: 0, r: 0, k: 0, w: 0.05, gx: x, gy: y, gr: r, t: 0, d: 0.42, k0: k * 0.02 }); }
  shake(k: number): void { this.h.rig.shake(k * this.h.calm); }
  flash(c: string, k: number): void { this.h.look.flashColor.set(c); this.h.look.flash = Math.max(this.h.look.flash, k * (0.35 + 0.65 * this.h.calm)); }
  puffs(x: number, y: number, n: number, r: number, c: C3[], o: { up?: number; life?: number; a?: number; size?: number; delay?: number; add?: number; wind?: number; z?: number } = {}): void {
    this.h.p.many(n, () => { const a = rnd(0, 6.28), v = rnd(0.3, 1) * r; return { x: x + Math.cos(a) * r * 0.2, y: y + Math.sin(a) * r * 0.2, z: rnd(-2, 2.4) + (o.z ?? 0), vx: Math.cos(a) * v * 2.4, vy: Math.sin(a) * v * 2.4 + (o.up ?? 0), drag: 3.6, life: (o.life ?? 1) * rnd(0.7, 1.3), delay: rnd(0, o.delay ?? 0), s: (o.size ?? 1) * rnd(0.6, 1), s1: (o.size ?? 1) * rnd(1.2, 1.9), tile: T.puff, rot: rnd(0, 6), spin: rnd(-1, 1), c, a: o.a ?? 0.85, wind: o.wind ?? 0.3, add: o.add ?? 0 }; });
  }
  sparks(x: number, y: number, n: number, v: number, c: C3[], life = 0.45, g = 16): void { this.h.p.many(n, () => { const a = rnd(0, 6.28), k = rnd(0.3, 1) * v; return { x, y, z: rnd(-0.5, 2.5), vx: Math.cos(a) * k, vy: Math.sin(a) * k + v * 0.15, g, drag: 1.6, life: life * rnd(0.6, 1.3), s: rnd(0.35, 0.7), s1: 0.15, tile: T.spark, dir: 0.045, c, add: 1, a: 1, a1: 0.2 }; }); }
  glow(x: number, y: number, s: number, c: C3, life: number, s1 = s): void { this.h.p.add({ x, y, z: 2, life, s, s1, tile: T.glow, c: [c], add: 1 }); }
  ring(x: number, y: number, s: number, s1: number, c: C3, life = 0.4, a = 0.9): void { this.h.p.add({ x, y, z: 1.5, life, s, s1, tile: T.ring, c: [c], a, add: 0.7 }); }
  drops(x: number, y: number, n: number, v: number, c: C3[], s = 0.5): void { this.h.p.many(n, () => { const a = rnd(0.35, 2.8), k = rnd(0.4, 1) * v; return { x: x + rnd(-1, 1), y, z: rnd(-2, 3), vx: Math.cos(a) * k, vy: Math.sin(a) * k, g: 28, life: rnd(0.6, 1.2), s: s * rnd(0.5, 1.2), s1: s * 0.5, tile: T.drop, dir: 0.03, c, a: 0.95, a1: 0.5, hit: 1 }; }); }
  chunks(x: number, y: number, r: number, n: number, col: string[] = this.soil): void {
    const k = Math.round(n * (0.4 + 0.6 * this.h.p.density));
    for (let i = 0; i < k; i++) { const a = rnd(0.3, 2.84), v = rnd(6, 12) + r * rnd(1.4, 3.2); this.h.d.add(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.4, rnd(-3, 2), Math.cos(a) * v, Math.sin(a) * v, rnd(-3, 5), rnd(0.35, 0.95) * Math.min(1.5, 0.7 + r * 0.06), pick(col)); }
  }
  confetti(x: number, y: number, n: number, v = 22): void { this.h.p.many(n, () => { const a = rnd(0.2, 2.94), k = rnd(0.3, 1) * v; return { x, y, z: rnd(-2, 3), vx: Math.cos(a) * k, vy: Math.sin(a) * k + 5, g: 9, drag: 1.5, wind: 0.6, life: rnd(1.6, 3), s: rnd(0.55, 0.95), tile: T.paper, rot: rnd(0, 6), spin: rnd(-5, 5), flip: rnd(6, 14), c: pick(CONFETTI), a: 1, a1: 0.7 }; }); }
  word(x: number, y: number, t: string, c = '#ffd23e', size = 1): void { if (this.words > 3) return; this.words++; setTimeout(() => this.words--, 650); this.h.labels.word(x, y + 4, t, c, size); }

  // ------------------------------------------------------------ explosions
  boom(x: number, y: number, r: number, fx: string, weapon: string): void {
    const h = this.h, p = h.p, st = STYLE[fx] ?? STYLE.std;
    if (fx === 'fizz') { this.puffs(x, y, 3, 1.4, [L('#b8f56a'), L('#6f9f4a')], { size: 1.2, life: 0.7, up: 2 }); return; }
    if (fx === 'laser' || fx === 'pellet') { this.sparks(x, y, 6, 14, [L(fx === 'laser' ? '#ff9a8a' : '#ffe9a0', 2.4)]); this.puffs(x, y, 3, 1.6, this.dust, { size: 1.1, life: 0.6 }); h.tv.scorch(x, y, Math.max(1.4, r * 1.2), 0.6, fx === 'laser' ? 1 : 0.2); if (r > 0.5) this.chunks(x, y, r, 3); return; }
    if (fx === 'nuke') { this.nuke(x, y, r); return; }
    const soft = fx === 'punch' || fx === 'plop';
    const n = Math.min(2.2, r / 6), k = soft ? 0.5 : 1;
    if (r > 0) h.tv.scorch(x, y, r, fx === 'frost' ? 0.12 : 0.85, st.hot);
    h.decor.blast(x, y, Math.max(2, r), k);
    // Core flash, then puffs that cool from white to smoke.
    this.glow(x, y, r * 4.2 * k + 3, L(st.light, 2.2), 0.12, r * 5.4 * k + 3);
    p.many((9 + r * 1.3) * k, () => { const a = rnd(0, 6.28), v = rnd(0.25, 1) * r * 3.4; return { x: x + Math.cos(a) * r * 0.22, y: y + Math.sin(a) * r * 0.22, z: rnd(-2, 2.6), vx: Math.cos(a) * v, vy: Math.sin(a) * v + r * 0.4, drag: 5, life: rnd(0.3, 0.62) * (0.8 + n * 0.25), s: r * rnd(0.35, 0.65), s1: r * rnd(0.7, 1.05), tile: T.puff, rot: rnd(0, 6), spin: rnd(-3, 3), c: st.ball, a: 1, a1: 0.05, add: st.add }; });
    if (st.smoke) p.many((5 + r * 0.95) * k, () => { const a = rnd(0, 6.28), v = rnd(0.2, 1) * r * 1.9; return { x: x + Math.cos(a) * r * 0.35, y: y + Math.sin(a) * r * 0.35, z: rnd(-3.5, 1.5), vx: Math.cos(a) * v, vy: Math.sin(a) * v + rnd(2, 6), drag: 2.6, wind: 0.5, delay: rnd(0.03, 0.16), life: rnd(0.8, 1.7), s: r * rnd(0.3, 0.55), s1: r * rnd(0.8, 1.25), tile: T.puff, rot: rnd(0, 6), spin: rnd(-0.9, 0.9), c: st.smoke!, a: 0.8, fadeIn: 0.08 }; });
    // Dirt fountain.
    if (r > 2 && st.chunks > 0.45) { p.many(r * 1.5 * k, () => { const a = rnd(0.5, 2.64), v = rnd(0.5, 1) * (10 + r * 2.6); return { x: x + Math.cos(a) * r * 0.5, y: y + r * 0.2, z: rnd(-4, 2.6), vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 30, drag: 0.7, life: rnd(0.5, 1), s: rnd(0.8, 1.7), s1: rnd(1.5, 2.8), tile: T.dust, rot: rnd(0, 6), c: Math.random() < 0.2 ? this.grass : this.dust, a: 0.9, hit: 1 }; }); this.chunks(x, y, r, Math.min(22, 3 + r * 1.5) * st.chunks * k); }
    this.sparks(x, y, (8 + r * 1.8) * k, 16 + r * 5, st.spark, 0.4 + r * 0.015);
    this.ring(x, y, r * 1.1, r * 5.2 * k + 2, L(st.light, 1.3), 0.34, 0.75);
    this.light(x, y, st.light, (46 + r * 20) * k, 0.3 + r * 0.02);
    if (r > 4.6) this.wave(x, y, r * 3.6, Math.min(1.8, r / 7));
    this.shake(soft ? 0.24 : Math.min(0.85, 0.1 + r * 0.052));
    switch (fx) {
      case 'frost': p.many(16, () => { const a = rnd(0, 6.28), v = rnd(4, 18); return { x, y, z: rnd(-2, 3), vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 5, drag: 1.8, life: rnd(0.9, 1.8), s: rnd(0.7, 1.5), tile: T.flake, rot: rnd(0, 6), spin: rnd(-3, 3), c: [L('#ffffff', 1.4)], a1: 0 }; }); this.chunks(x, y, r, 8, ['#bfeaff', '#e8f8ff', '#8fd0f0']); break;
      case 'fire': p.many(10, () => { const a = rnd(0.4, 2.7), v = rnd(6, 16); return { x, y, z: rnd(-1, 2.5), vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: -3, drag: 2.4, life: rnd(0.4, 0.9), s: rnd(1.4, 2.6), s1: 0.5, tile: T.flame, c: FIRE, add: 0.6 }; }); break;
      case 'zap': for (let i = 0; i < 6; i++) { const a = rnd(0, 6.28), l = r * rnd(1.2, 2.6); h.b.bolt(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.5, '#9fe8ff', rnd(0.12, 0.3)); } break;
      case 'party': case 'candy': this.confetti(x, y, fx === 'candy' ? 9 : 22, 14 + r * 2); break;
      case 'feather': p.many(22, () => { const a = rnd(0.2, 2.9), v = rnd(5, 22); return { x, y, z: rnd(-2, 3), vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 7, drag: 2.4, wind: 0.9, life: rnd(1.6, 3.2), s: rnd(1.1, 1.9), tile: T.feather, rot: rnd(0, 6), spin: rnd(-3, 3), flip: rnd(2, 5), c: WHITE, a1: 0 }; }); this.word(x, y + r, 'BA-GAWK!', '#ffffff', 1.1); break;
      case 'piano': p.many(18, () => { const a = rnd(0.3, 2.8), v = rnd(8, 24); return { x, y, z: rnd(-1, 3), vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 6, drag: 1.8, life: rnd(1.1, 2), s: rnd(1.4, 2.5), tile: T.note, rot: rnd(-0.4, 0.4), spin: rnd(-1, 1), c: pick([[L('#23212f')], [L('#ffd23e', 1.2)], [L('#ffffff', 1.2)]]), a1: 0 }; }); this.chunks(x, y, 5, 14, ['#17161f', '#2a2836', '#ffffff', '#ffcf4a']); this.word(x, y + r, 'DONGGG!', '#ffffff', 1.4); break;
      case 'void': h.b.list = h.b.list.filter(b => b.life !== 99); this.ring(x, y, 1, r * 7, L('#c070ff', 2), 0.6); break;
      case 'blood': p.many(9, () => ({ x: x + rnd(-2, 2), y: y + rnd(-1, 2), z: 2, vx: rnd(-5, 5), vy: rnd(5, 13), drag: 1.4, life: rnd(0.8, 1.4), s: rnd(0.9, 1.6), tile: T.heart, rot: rnd(-0.4, 0.4), c: [L('#ff4a6a', 1.4)], a1: 0 })); break;
      case 'honey': this.drops(x, y, 14, 18, [L('#ffc02e', 1.1)], 1); break;
      case 'acid': this.drops(x, y, 20, 22, [L('#a8f53a', 1.4)], 0.9); break;
      case 'stone': this.puffs(x, y, 12, r, this.dust, { size: r * 0.5, life: 1.3, up: 3 }); break;
      case 'punch': this.word(x, y + 2, pick(['POW!', 'BIFF!', 'WHAM!']), '#ff5a4a', 1.5); break;
      case 'plop': this.word(x, y + 2, 'SHLORP!', '#ffffff', 1.3); break;
      case 'ghost': this.word(x, y + r, 'BOO!', '#dfeaff', 1.3); break;
      case 'big': this.puffs(x, y, 8, r, SMOKE, { size: r * 0.55, life: 1.9, up: 5, delay: 0.2 }); if (r > 8) this.word(x, y + r, pick(['KABOOM!', 'KA-BLAM!', 'BOOOOM!']), '#ffd23e', 1.4); break;
    }
    void weapon;
  }

  private nuke(x: number, y: number, r: number): void {
    const h = this.h, p = h.p;
    this.flash('#fff6d8', 1.1); this.shake(1); h.slow(0.4, 0.5);
    h.tv.scorch(x, y, r * 1.1, 1, 1); h.decor.blast(x, y, r * 1.6, 1.4);
    this.glow(x, y, r * 6, L('#ffd890', 2.2), 0.3, r * 7); this.light(x, y, '#ffc070', 900, 1.5); this.wave(x, y, r * 6, 2.6); this.wave(x, y, r * 3, 1.6);
    this.ring(x, y, r, r * 8, L('#fff0c0', 1.3), 0.6, 0.7); this.ring(x, y + r * 1.3, r * 0.5, r * 4, L('#ffd080', 1.4), 1.1, 0.6);
    p.many(46, () => { const a = rnd(0, 6.28), v = rnd(0.2, 1) * r * 3.2; return { x, y, z: rnd(-4, 4), vx: Math.cos(a) * v, vy: Math.sin(a) * v + r * 0.5, drag: 3.6, life: rnd(0.7, 1.4), s: r * rnd(0.3, 0.6), s1: r * rnd(0.7, 1.1), tile: T.puff, rot: rnd(0, 6), spin: rnd(-1.5, 1.5), c: FIRE, a: 1, a1: 0.05, add: 0.15 }; });
    // Stem and cap of the mushroom.
    p.many(26, (i, n) => { const u = i / n; return { x: x + rnd(-1.6, 1.6), y: y + u * r * 1.2, z: rnd(-2.5, 2.5), vx: rnd(-1.5, 1.5), vy: r * (0.9 + u * 0.6), drag: 0.6, delay: 0.1 + u * 0.3, life: rnd(1.5, 2.6), s: r * 0.28, s1: r * 0.55, tile: T.puff, rot: rnd(0, 6), spin: rnd(-0.8, 0.8), c: [L('#ffd070', 1.8), L('#ff8a3a', 1.2), L('#9a7a6a'), L('#7a6c66')], a: 0.95 }; });
    p.many(40, () => { const a = rnd(0, 6.28); return { x: x + Math.cos(a) * r * 0.3, y: y + r * 1.25 + Math.sin(a) * r * 0.1, z: Math.sin(a) * 4, vx: Math.cos(a) * r * rnd(1.4, 2.2), vy: r * rnd(0.55, 0.95), drag: 1.5, delay: rnd(0.25, 0.55), life: rnd(1.8, 3), s: r * 0.34, s1: r * rnd(0.6, 0.85), tile: T.puff, rot: rnd(0, 6), spin: rnd(-1, 1), c: [L('#fff0c0', 2.2), L('#ffa040', 1.5), L('#b5705a', 1), L('#8a7a74')], a: 1 }; });
    this.sparks(x, y, 60, 110, [L('#fff0c0', 3), L('#ff9a3a', 2)], 0.9); this.chunks(x, y, r, 40);
    this.word(x, y + r * 1.8, 'KA-BOOOOM!', '#ffd23e', 2.3);
  }

  splash(x: number, y: number, v: number): void {
    const th = this.h.theme.liquid, c = [L(th.foam, 1.15), L(th.shallow, 1.1)], lava = th.kind === 'lava';
    this.drops(x, y, 6 + v * 6, 10 + v * 4.5, c, 0.55 + v * 0.09);
    this.h.p.many(3 + v * 2, () => ({ x: x + rnd(-v, v) * 0.5, y: y + 0.3, z: rnd(-3, 3), vx: rnd(-1, 1) * (3 + v * 2), vy: rnd(3, 8) + v * 2, g: 18, drag: 1.4, life: rnd(0.4, 0.9), s: 0.6 + v * 0.3, s1: 1 + v * 0.8, tile: T.puff, rot: rnd(0, 6), c, a: 0.8, add: lava ? 0.5 : 0 }));
    this.h.p.add({ x, y: y + 0.2, z: 3, life: 0.8, s: v, s1: v * 5 + 3, tile: T.ring, c: [L(th.foam)], a: 0.55, add: 0.2 });
    if (v > 1.8) this.shake(0.12);
  }

  // ------------------------------------------------------------ events
  on(e: Ev): void {
    const h = this.h, p = h.p, x = e.x ?? 0, y = e.y ?? 0;
    switch (e.e) {
      case 'boom': this.boom(x, y, e.r, e.fx, e.w); break;
      case 'splash': this.splash(x, y, e.v ?? 1); break;
      case 'shot': {
        const a = (e.a * Math.PI) / 180, cx = Math.cos(a), cy = Math.sin(a), big = e.w === 'nuke' || e.w === 'big' ? 1.6 : 1;
        if (e.w === 'e_bombs') { this.puffs(x, y, 2, 1, SMOKE, { size: 0.9, life: 0.5 }); break; }
        this.glow(x, y, 7 * big, L('#ffd890', 2.4), 0.09); this.light(x, y, '#ffc070', 60 * big, 0.14);
        p.many(7 * big, () => ({ x: x + cx * rnd(0, 1.6), y: y + cy * rnd(0, 1.6), z: rnd(-0.6, 1), vx: cx * rnd(4, 24) + rnd(-3, 3), vy: cy * rnd(4, 24) + rnd(-3, 3), drag: 5, wind: 0.4, life: rnd(0.35, 0.8), s: rnd(0.8, 1.3) * big, s1: rnd(1.7, 2.6) * big, tile: T.puff, rot: rnd(0, 6), c: [L('#fff0c8', 1.6), L('#e8e2da'), L('#c9c4be')], a: 0.9 }));
        this.sparks(x + cx, y + cy, 5, 22, [L('#ffe9a0', 2.4)], 0.2, 4); this.shake(0.13 * big);
        break;
      }
      case 'hurt': if (e.kind !== 'poison' && e.kind !== 'burn') this.sparks(x, y - 1.5, Math.min(12, 3 + e.dmg * 0.25), 15, [L('#ffffff', 2), L('#ffd070', 1.6)], 0.3); break;
      case 'land': case 'jump': if (h.world.t.sample(x, y - 0.6) > 0 || e.e === 'jump') p.many(5, () => ({ x: x + rnd(-1.8, 1.8), y: y + 0.2, z: rnd(0, 2.4), vx: rnd(-6, 6), vy: rnd(0.5, 2.5), drag: 4, life: rnd(0.3, 0.6), s: 0.7, s1: rnd(1.4, 2.1), tile: T.dust, rot: rnd(0, 6), c: this.dust, a: 0.7 })); break;
      case 'thud': { const k = Math.min(1, (e.v ?? 10) / 40); p.many(5 + k * 12, () => { const s = rnd(-1, 1); return { x: x + s * 2, y: y + 0.3, z: rnd(-2, 2.6), vx: s * (6 + k * 16), vy: rnd(1, 4 + k * 5), drag: 3.6, life: rnd(0.4, 0.9), s: 0.9, s1: 1.8 + k * 2, tile: T.dust, rot: rnd(0, 6), c: this.dust, a: 0.85 }; }); if (k > 0.35) { this.chunks(x, y, 2, 4 + k * 6); this.shake(k * 0.3); } break; }
      case 'heal': case 'mend': { if (e.e === 'mend') h.b.add([e.x0, e.y0 + 1, (e.x0 + e.x1) / 2, Math.max(e.y0, e.y1) + 6, e.x1, e.y1 + 1], 0.6, '#5fffa0', 0.7); const X = e.e === 'mend' ? e.x1 : x, Y = e.e === 'mend' ? e.y1 : y; p.many(9, () => ({ x: X + rnd(-2.4, 2.4), y: Y + rnd(-2, 1), z: 2.4, vy: rnd(3, 7), drag: 0.6, life: rnd(0.7, 1.3), s: rnd(0.5, 1), tile: T.star, rot: rnd(0, 6), spin: 2, c: [L('#a8ffcf', 1.6), L('#3fe08a', 1.2)], add: 0.5 })); break; }
      case 'shield': break;
      case 'shieldHit': this.ring(x, y, 5, 9, L('#8fe4ff', 1.6), 0.25); this.sparks(x, y, 8, 18, [L('#c9f4ff', 2.2)], 0.3); break;
      case 'freeze': p.many(14, () => ({ x: x + rnd(-3, 3), y: y + rnd(-2, 3), z: 2.5, vy: rnd(-1, 2), life: rnd(0.6, 1.2), s: rnd(0.5, 1.1), tile: T.flake, rot: rnd(0, 6), spin: rnd(-2, 2), c: [L('#ffffff', 1.4)] })); break;
      case 'pick': this.confetti(x, y, 8, 12); this.ring(x, y, 2, 9, L('#ffe9a0', 1.6), 0.4); this.sparks(x, y, 10, 16, [L('#ffe07a', 2.2)], 0.5, 8); break;
      case 'crateLost': this.chunks(x, y, 2, 9, ['#d9a35f', '#b57c3e', '#8a5c36']); break;
      case 'broke': this.chunks(x, y, 3, 12, ['#d9a35f', '#b57c3e', '#e8412f', '#ffffff']); this.puffs(x, y, 6, 3, SMOKE, { size: 1.8 }); break;
      case 'propHurt': this.sparks(x, y - 1, 8, 14, [L('#ffd890', 2)], 0.35); break;
      case 'portal': case 'warp': for (const [X, Y] of [[x, y], [e.x1, e.y1]] as [number, number][]) { this.ring(X, Y, 1.5, 9, L('#7fe8ff', 1.8), 0.45); this.glow(X, Y, 9, L('#6fd8ff', 1.8), 0.22); p.many(10, () => { const a = rnd(0, 6.28); return { x: X + Math.cos(a) * 3, y: Y + Math.sin(a) * 3, z: 2, vx: -Math.cos(a) * 5, vy: -Math.sin(a) * 5 + 3, life: rnd(0.4, 0.8), s: rnd(0.4, 0.9), s1: 0.1, tile: T.star, rot: rnd(0, 6), spin: 4, c: [L('#dffaff', 2), L('#4fb4ff', 1.6)], add: 0.8 }; }); } if (e.e === 'warp') this.light(e.x1, e.y1, '#7fe0ff', 84, 0.35); break;
      case 'portalOpen': for (const [X, Y, c] of [[x, y, '#ff9a4a'], [e.x1, e.y1, '#4ab4ff']] as [number, number, string][]) { this.ring(X, Y, 1, 12, L(c, 2), 0.5); this.sparks(X, Y, 12, 18, [L(c, 2.4)], 0.5, 0); } break;
      case 'portalGone': this.ring(x, y, 6, 1, L('#8fc8ff', 1.6), 0.4); break;
      case 'ray': {
        const las = e.c === 'laser', pel = e.c === 'pellet', c = las ? '#ff4a3a' : pel ? '#ffe9a0' : ['#ff5fae', '#5fe8ff', '#ffe14d', '#8bff7a'][e.c % 4];
        h.b.add([e.x0, e.y0, e.x1, e.y1], las ? 2.2 : pel ? 0.28 : 1, c, las ? 0.55 : pel ? 0.1 : 0.22);
        if (las) { this.glow(e.x0, e.y0, 9, L('#ff8a7a', 2.6), 0.3); this.light((e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2, '#ff5a4a', 180, 0.45); this.shake(0.3); }
        if (!pel) this.sparks(e.x1, e.y1, 6, 16, [L(c, 2.6)], 0.3);
        break;
      }
      case 'zap': h.b.bolt(e.x0, e.y0, e.x1, e.y1, 0.9, '#a8f0ff', 0.32); h.b.bolt(e.x0, e.y0, e.x1, e.y1, 0.5, '#6fb8ff', 0.22); this.glow(e.x1, e.y1, 8, L('#a8f0ff', 2.4), 0.2); this.light(e.x1, e.y1, '#a0e8ff', 100, 0.25); break;
      case 'flamePuff': { const a = (e.a * Math.PI) / 180; p.many(5, () => { const q = a + rnd(-0.16, 0.16), v = rnd(24, 44); return { x, y, z: rnd(-0.5, 1.5), vx: Math.cos(q) * v, vy: Math.sin(q) * v, g: -8, drag: 1.7, life: rnd(0.4, 0.7), s: 0.9, s1: rnd(2.6, 4.2), tile: Math.random() < 0.5 ? T.flame : T.puff, rot: rnd(0, 6), spin: rnd(-3, 3), c: FIRE, a: 0.95, add: 0.45 }; }); break; }
      case 'dig': this.chunks(x, y, 1.4, 4); this.puffs(x, y, 3, 1.6, this.dust, { size: 1.3, life: 0.6 }); this.shake(0.05); break;
      case 'crumble': case 'rumble': this.puffs(x, y, e.e === 'rumble' ? 7 : 4, 2.4, this.dust, { size: 1.7, life: 0.9, up: 4 }); this.chunks(x, y, 2, e.e === 'rumble' ? 7 : 3); this.shake(e.e === 'rumble' ? 0.24 : 0.05); break;
      case 'quake': this.shake(0.75); this.wave(x, y, 40, 1.2); this.ring(x, y, 3, 60, L('#ffe0a8', 0.9), 0.6, 0.4); break;
      case 'mud': p.many(22, () => { const a = rnd(0, 6.28), v = rnd(4, 20); return { x, y, z: rnd(-2, 3), vx: Math.cos(a) * v, vy: Math.sin(a) * v + 5, g: 30, life: rnd(0.5, 1), s: rnd(0.8, 2), tile: T.drop, dir: 0.02, c: [L('#6a452a'), L('#8a5c3a')], hit: 1 }; }); this.word(x, y + 6, 'SPLAT!', '#d9a066', 1.3); this.shake(0.2); break;
      case 'bounce': case 'boing': case 'bumper': { const k = e.e === 'bounce' ? 1 : 1.6; p.many(4 * k, () => ({ x: x + rnd(-0.6, 0.6), y: y - 0.4, z: 1, vx: rnd(-7, 7), vy: rnd(1, 5), drag: 4, life: rnd(0.25, 0.5), s: 0.5, s1: 1.4, tile: T.dust, c: this.dust, a: 0.7 })); if (e.e !== 'bounce') { this.ring(x, y, 2, 10, L('#ff9fd0', 1.5), 0.3); this.word(x, y + 3, 'BOING!', '#ff8ac0', 1.1); } break; }
      case 'burst': this.glow(x, y, 9, L('#fff0b0', 2.4), 0.14); this.sparks(x, y, 14, 24, [L('#ffe07a', 2.4), L('#ff8a3a', 1.6)], 0.4); if (e.k === 'firework') { this.confetti(x, y, 16, 24); this.ring(x, y, 2, 24, L('#ff9fe0', 1.6), 0.5); this.light(x, y, '#ff9fe0', 140, 0.4); } break;
      case 'holeOpen': this.ring(x, y, 34, 2, L('#a050ff', 1.4), 0.6); this.light(x, y, '#8a3aff', 120, 1.2); this.shake(0.2); break;
      case 'beamWarn': this.ring(x, y, 20, 3, L('#ff5a4a', 1.6), 0.8); break;
      case 'beamOn': this.flash('#bfe8ff', 0.25); this.shake(0.5); break;
      case 'erupt': this.shake(0.45); this.puffs(x, y, 14, 4, SMOKE, { size: 2.4, up: 12, life: 1.4 }); this.word(x, y + 5, 'FWOOM!', '#ff8a3a', 1.3); break;
      case 'spit': this.sparks(x, y + 1, 8, 26, [L('#ffd070', 2.4), L('#ff6a1f', 1.8)], 0.5); this.light(x, y, '#ff8a3a', 52, 0.2); break;
      case 'sawdust': this.sparks(x, y, 4, 20, [L('#fff0c0', 2.4)], 0.28); this.chunks(x, y, 0.6, 1); break;
      case 'sting': this.sparks(x, y, 4, 10, [L('#ffe14d', 2)], 0.25); break;
      case 'cluck': if (Math.random() < 0.6) this.word(x, y + 2.4, pick(['CLUCK!', 'BWAK!', 'COOO-CLUCK!']), '#ffffff', 0.75); break;
      case 'stamp': this.shake(0.8); this.wave(x, y, 26, 1.6); p.many(18, () => { const s = Math.random() < 0.5 ? -1 : 1; return { x: x + s * 3, y, z: rnd(-3, 3), vx: s * rnd(10, 34), vy: rnd(1, 7), drag: 3, life: rnd(0.6, 1.2), s: 1.4, s1: rnd(3, 5), tile: T.dust, rot: rnd(0, 6), c: this.dust, a: 0.9 }; }); this.word(x, y + 6, pick(['BONK!', 'THUD!', 'MØØØ!']), '#ffffff', 1.6); break;
      case 'warpFail': case 'fizzle': this.puffs(x, y, 5, 1.6, WHITE, { size: 1.3 }); break;
      case 'stomp': this.word(x, y + 1, 'BONK!', '#ffd23e', 1.3); this.ring(x, y, 2, 8, L('#ffe9a0', 1.5), 0.3); this.shake(0.3); break;
      case 'shove': this.word(x, y + 3, 'OOF!', '#ffffff', 1); this.sparks(x, y, 7, 16, [L('#ffffff', 2)], 0.3); this.shake(0.2); break;
      case 'summon': this.ring(x, y, 1, 12, L('#ff6a5a', 1.8), 0.5); this.puffs(x, y, 10, 3, [L('#8a7a9a'), L('#5c5270')], { size: 2, life: 1 }); this.light(x, y, '#ff5a4a', 80, 0.4); break;
      case 'tentacle': this.splash(x, h.world.s.waterY, 5); this.chunks(x, y, 3, 8); break;
      case 'build': this.puffs(x, y, 8, 3, WHITE, { size: 1.6, life: 0.6 }); this.sparks(x, y, 12, 16, [L('#ffd070', 2.2)], 0.4); this.shake(0.12); break;
      case 'deploy': this.puffs(x, y, 5, 2, WHITE, { size: 1.3, life: 0.5 }); this.sparks(x, y, 6, 12, [L('#a8ffcf', 2)], 0.4); break;
      case 'gust': p.many(26, () => ({ x: x - e.d * rnd(0, 26), y: y + rnd(-6, 14), z: rnd(-5, 4), vx: e.d * rnd(40, 80), life: rnd(0.4, 0.8), s: rnd(0.3, 0.6), tile: T.spark, dir: 0.06, c: [L('#ffffff', 1.1)], a: 0.7, delay: rnd(0, 0.35) })); this.word(x, y + 5, 'WHOOSH!', '#dff4ff', 1.2); break;
      case 'poison': break;
      case 'acornGot': this.confetti(x, y, 12, 14); this.sparks(x, y, 16, 20, [L('#ffe07a', 2.6)], 0.6, 6); this.ring(x, y, 2, 12, L('#ffd23e', 2), 0.45); break;
      case 'goal': for (let i = 0; i < 4; i++) this.confetti(x + rnd(-8, 8), y + rnd(0, 8), 30, 34); this.flash(e.team ? '#7fe8f0' : '#ffb080', 0.5); this.shake(0.7); this.wave(x, y, 40, 2); this.light(x, y, '#ffe0a0', 300, 0.9); break;
      case 'holed': for (let i = 0; i < 3; i++) this.confetti(x + rnd(-3, 3), y + 2, 26, 30); this.ring(x, y, 2, 22, L('#ffe07a', 2), 0.6); this.light(x, y, '#ffe0a0', 180, 0.7); break;
      case 'ring': this.splash(x, y, 2.5); h.b.add([x, y, (x + e.x1) / 2, Math.max(y, e.y1) + 12, e.x1, e.y1], 0.8, '#ff8a5a', 0.8, { core: 0.4 }); this.word(x, y + 4, 'SAVED!', '#ffb070', 1.2); break;
      case 'respawn': this.ring(x, y, 1, 11, L('#fff0c0', 1.7), 0.5); this.puffs(x, y, 6, 2, WHITE, { size: 1.6, life: 0.7 }); break;
      case 'ult': break;
      case 'plane': break;
      case 'lock': this.ring(x, y, 7, 1.5, L('#ff5a4a', 2), 0.35); break;
      case 'freed': this.confetti(x, y, 22, 20); this.ring(x, y, 2, 14, L('#a8ffcf', 1.8), 0.5); break;
      case 'over': break;
    }
  }

  /** Effects follow slow motion (dt); the screen flash always fades in real time. */
  update(dt: number, real = dt): void {
    for (const s of this.lights) { s.t += dt; const u = Math.min(1, s.t / s.d); s.l.intensity = s.k * (1 - u) * (1 - u); if (u >= 1) s.l.position.y = -999; }
    const h = this.h;
    this.waves = this.waves.filter(w => (w.t += dt) < w.d);
    h.look.waves = this.waves.map(w => { const u = w.t / w.d, s = h.rig.toScreen(w.gx, w.gy), k = w.k0 * (1 - u) * (1 - u); return { x: s.u, y: 1 - s.v, r: ((w.gr * (0.1 + 0.9 * u)) / h.rig.height), k, w: 0.05 + u * 0.05 }; });
    h.look.flash = Math.max(0, h.look.flash - real * (h.look.flash > 0.6 ? 1.9 : 2.6));
  }
}
export { STYLE, SMOKE, FIRE, WHITE, pick };
