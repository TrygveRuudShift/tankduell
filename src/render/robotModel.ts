/** The Rust Legion: kitchen appliances with a grudge, and five bosses. Same interface as the hero tanks. */
import * as THREE from 'three';
import { UNITS } from '../data/units.ts';
import { cached, Kit, type V3 } from './kit.ts';
import { belt, join, Spring, type RigInput } from './tankModel.ts';
import { toyMat, toyU, type ToyU } from './toy.ts';

type Build = (k: Kit) => void;
const STEEL = '#76819a', MID = '#59637a', DARK = '#2e3340', RUST = '#b0623a', RED = '#c9342e', CREAM = '#f3e6cc', GOLD = '#f2b84a', EYE = '#ffd23a';

interface Part { on: 'body' | 'gun'; geo: Build; at: V3; anim?: (o: THREE.Object3D, c: Anim) => void; glow?: boolean }
interface Anim { t: number; dt: number; drive: number; s: RigInput; aim: number; fire: number; hurt: number; face: number; st: number }
interface Spec { body: Build; gun?: Build; at?: V3; parts?: Part[]; bob?: number; scale?: number; flat?: boolean; track?: [number, number, number][]; tw?: [number, number] }

const eyes = (k: Kit, x: number, y: number, z: number, s = 1, gap = 0.3, c = EYE): void => { k.both(q => { k.ball(0.2 * s, { c: DARK, r: 0.4, at: [x, y, z + gap * q * 0], s: [1, 1, 1] }); void q; }); k.both(q => k.ball(0.17 * s, { c, r: 0.2, e: 1, at: [x + 0.07 * s, y, z + gap * q] })); };
/** Angry brow over a glowing slot, the family face of the Legion. */
const glare = (k: Kit, x: number, y: number, z: number, w: number, tilt = 0): void => { k.box(w, 0.34, 0.16, { c: '#15171f', r: 0.5, at: [x, y, z], rot: [0, 0, tilt], round: 0.1 }); for (const d of [-0.24, 0.24]) k.ball(0.13, { c: EYE, r: 0.2, e: 1, at: [x + d * w, y, z + 0.08], s: [1.25, 0.9, 0.5] }); k.box(w * 0.46, 0.14, 0.22, { c: DARK, r: 0.5, at: [x - w * 0.26, y + 0.2, z + 0.05], rot: [0, 0, tilt - 17], round: 0.05 }); k.box(w * 0.46, 0.14, 0.22, { c: DARK, r: 0.5, at: [x + w * 0.26, y + 0.2, z + 0.05], rot: [0, 0, tilt + 17], round: 0.05 }); };
const wheels = (k: Kit, xs: number[], y: number, r: number, z: number, w = 0.5): void => { for (const x of xs) k.both(s => { k.drum(r, w, { c: '#262932', r: 0.85, at: [x, y, z * s], rot: [90, 0, 0], round: 0.14 }); k.drum(r * 0.52, w + 0.08, { c: RUST, r: 0.5, m: 0.3, at: [x, y, z * s], rot: [90, 0, 0] }); k.ball(r * 0.17, { c: GOLD, r: 0.3, m: 0.8, at: [x, y, (z + w * 0.55) * s] }); }); };
const rivets = (k: Kit, n: number, f: (i: number) => V3, r = 0.075): void => { for (let i = 0; i < n; i++) k.ball(r, { c: '#9aa5ba', r: 0.3, m: 0.8, at: f(i) }); };
const barrel = (L: number, r: number, c = STEEL): Build => k => { k.cyl(r, r * 0.86, L, { c, r: 0.35, m: 0.6, at: [L / 2, 0, 0], rot: [0, 0, -90] }); k.drum(r * 1.35, r * 1.4, { c: RED, r: 0.35, at: [L - r * 0.3, 0, 0], rot: [0, 0, -90], round: r * 0.3 }); k.drum(r * 0.85, 0.04, { c: '#0d0c10', r: 1, at: [L + r * 0.42, 0, 0], rot: [0, 0, -90], round: 0.01 }); };
const spinY = (v: number) => (o: THREE.Object3D, c: Anim): void => { o.rotation.y += v * c.dt; };
const ROT: Build = k => { k.box(3.1, 0.07, 0.3, { c: '#e6ebf5', r: 0.3, m: 0.5, round: 0.03 }); k.ball(0.17, { c: RED, r: 0.3 }); };

const SPEC: Record<string, Spec> = {
  grunt: {
    body: k => { wheels(k, [-0.95, 0.95], -1.45, 0.66, 1.0); k.box(2.9, 0.5, 1.6, { c: MID, r: 0.45, m: 0.4, at: [0, -1.0, 0] }); k.cyl(1.35, 1.35, 2.5, { c: '#c4ccda', r: 0.25, m: 0.75, at: [0, 0.3, 0] }); for (const y of [-0.9, 1.5]) k.torus(1.36, 0.11, { c: STEEL, r: 0.3, m: 0.8, at: [0, y, 0], rot: [90, 0, 0] }); k.cyl(1.38, 1.38, 1.15, { c: RED, r: 0.55, at: [0, 0.0, 0] }); k.cyl(1.39, 1.39, 0.22, { c: CREAM, r: 0.55, at: [0, -0.28, 0] }); k.drum(1.3, 0.1, { c: STEEL, r: 0.3, m: 0.8, at: [0, 1.56, 0] }); k.group([-0.75, 1.9, 0], [0, 0, 48], 1, () => { k.drum(1.2, 0.08, { c: '#c4ccda', r: 0.25, m: 0.8 }); }); glare(k, 0.35, 0.98, 1.24, 1.5, -4); },
    gun: barrel(2.4, 0.3), at: [0.5, 0.25, 0.55],
  },
  mortar: {
    body: k => { k.both(s => { k.cyl(0.2, 0.3, 0.9, { c: DARK, r: 0.5, m: 0.4, at: [1.1, -1.7, 0.8 * s], rot: [0, 0, -12] }); k.cyl(0.2, 0.3, 0.9, { c: DARK, r: 0.5, m: 0.4, at: [-1.1, -1.7, 0.8 * s], rot: [0, 0, 12] }); k.ball(0.36, { c: RUST, r: 0.6, at: [1.2, -2.05, 0.8 * s], s: [1.3, 0.7, 1] }); k.ball(0.36, { c: RUST, r: 0.6, at: [-1.2, -2.05, 0.8 * s], s: [1.3, 0.7, 1] }); }); k.lathe([[0, -1.4], [1.35, -1.35], [1.8, -0.7], [1.75, 0.2], [1.3, 0.9], [0.9, 1.1], [0, 1.15]], { c: '#3d4252', r: 0.45, m: 0.5 }); k.torus(1.8, 0.12, { c: GOLD, r: 0.3, m: 0.8, at: [0, -0.62, 0], rot: [90, 0, 0] }); k.box(1.5, 0.9, 0.3, { c: '#23262f', r: 0.5, m: 0.4, at: [0.15, -0.55, 1.68] }); for (let i = 0; i < 4; i++) k.box(0.2, 0.66, 0.12, { c: '#ff7a1f', r: 0.5, e: 1, at: [-0.35 + i * 0.34, -0.55, 1.84], round: 0.04 }); glare(k, 0.2, 0.42, 1.5, 1.4, -4); },
    gun: k => { k.cyl(0.62, 0.62, 2.2, { c: '#4b5164', r: 0.4, m: 0.55, at: [1.1, 0, 0], rot: [0, 0, -90] }); for (const x of [0.6, 1.5]) k.torus(0.64, 0.08, { c: GOLD, r: 0.3, m: 0.8, at: [x, 0, 0], rot: [0, 90, 0] }); k.cyl(0.62, 0.95, 0.5, { c: '#4b5164', r: 0.4, m: 0.55, at: [2.35, 0, 0], rot: [0, 0, -90] }); k.drum(0.78, 0.05, { c: '#0d0c10', r: 1, at: [2.6, 0, 0], rot: [0, 0, -90] }); }, at: [0, 0.75, 0],
  },
  sniper: {
    body: k => { for (const [x, z, a] of [[1.0, 0.5, -26], [-1.0, 0.6, 26], [0, -0.9, 0]]) { k.cyl(0.13, 0.2, 2.0, { c: STEEL, r: 0.35, m: 0.7, at: [x * 0.8, -1.15, z], rot: [z < 0 ? 22 : -10, 0, a * -1] }); k.ball(0.26, { c: DARK, r: 0.6, at: [x * 1.35, -1.98, z * 1.25], s: [1.3, 0.5, 1.2] }); } k.ball(0.62, { c: MID, r: 0.4, m: 0.5, at: [0, -0.35, 0] }); k.box(1.9, 1.15, 1.3, { c: RED, r: 0.4, at: [-0.15, 0.45, 0], round: 0.4 }); k.box(1.5, 0.3, 1.36, { c: DARK, r: 0.5, at: [-0.2, 0.95, 0] }); rivets(k, 5, i => [-0.9 + i * 0.4, 0.02, 0.64]); k.cyl(0.04, 0.03, 1.1, { c: STEEL, r: 0.3, m: 0.7, at: [-0.85, 1.5, 0], rot: [0, 0, 14] }); k.ball(0.13, { c: '#ff4d3a', r: 0.3, e: 1, at: [-0.98, 2.05, 0] }); },
    gun: k => { k.cyl(0.66, 0.6, 0.7, { c: STEEL, r: 0.3, m: 0.7, at: [0.35, 0.35, 0.3], rot: [0, 0, -90] }); k.drum(0.52, 0.1, { c: '#ff5a3a', r: 0.1, e: 0.9, at: [0.74, 0.35, 0.3], rot: [0, 0, -90] }); k.ball(0.17, { c: '#ffffff', r: 0.1, e: 1, at: [0.8, 0.52, 0.42] }); k.cyl(0.17, 0.1, 3.9, { c: '#c4ccda', r: 0.2, m: 0.9, at: [1.9, -0.25, 0], rot: [0, 0, -90] }); for (const x of [1.0, 1.9, 2.8]) k.torus(0.2, 0.06, { c: GOLD, r: 0.3, m: 0.8, at: [x, -0.25, 0], rot: [0, 90, 0] }); k.ball(0.2, { c: '#ffb0a0', r: 0.2, e: 1, at: [3.9, -0.25, 0] }); }, at: [0.1, 0.4, 0.1],
  },
  rusher: {
    body: k => { k.drum(1.85, 0.95, { c: '#3a4154', r: 0.3, m: 0.3, at: [0, -1.15, 0], round: 0.36 }); k.torus(1.86, 0.13, { c: RED, r: 0.35, at: [0, -1.2, 0], rot: [90, 0, 0] }); k.drum(1.25, 0.24, { c: '#4c556c', r: 0.3, m: 0.4, at: [0, -0.62, 0] }); for (let i = -1; i <= 1; i++) k.cyl(0.27, 0.27, 1.35, { c: RED, r: 0.5, at: [-0.15 + i * 0.5, 0.05, 0.05] }); for (let i = -1; i <= 1; i++) k.cyl(0.275, 0.275, 0.12, { c: CREAM, r: 0.6, at: [-0.15 + i * 0.5, 0.74, 0.05] }); k.box(1.7, 0.2, 0.72, { c: DARK, r: 0.6, at: [-0.15, 0.1, 0.05] }); k.tube([[-0.15, 0.8, 0], [0, 1.2, 0], [0.4, 1.4, 0]], 0.05, { c: '#e8dcc0', r: 0.9 }); glare(k, 0.7, -1.05, 1.68, 1.5, 0); },
    parts: [{ on: 'body', at: [0.42, 1.45, 0], geo: k => { k.ball(0.2, { c: '#fff08a', r: 0.3, e: 1 }); for (let i = 0; i < 5; i++) k.cone(0.07, 0.5, { c: '#ffb52e', r: 0.3, e: 1, at: [Math.cos(i * 1.257) * 0.3, Math.sin(i * 1.257) * 0.3, 0], rot: [0, 0, i * 72 - 90] }); }, anim: (o, c) => { o.rotation.z = c.t * 9; o.scale.setScalar(0.7 + Math.abs(Math.sin(c.t * 21)) * 0.6); } }, { on: 'body', at: [1.5, -1.62, 0], geo: k => { for (let i = 0; i < 6; i++) k.box(0.09, 0.09, 1.1, { c: GOLD, r: 0.8, at: [Math.cos(i * 1.047) * 0.5, 0, Math.sin(i * 1.047) * 0.5], rot: [0, i * 60, 0] }); }, anim: spinY(14) }],
  },
  drone: {
    body: k => { k.ball(1.15, { c: GOLD, r: 0.4, s: [1.2, 0.95, 1] }); for (const x of [-0.6, 0.05]) k.torus(1.0, 0.17, { c: DARK, r: 0.5, at: [x, 0, 0], rot: [0, 90, 0], s: [1, 1, 1] }); k.ball(0.5, { c: '#15171f', r: 0.1, at: [0.95, 0.12, 0.42] }); k.ball(0.26, { c: '#ff4d3a', r: 0.2, e: 1, at: [1.22, 0.16, 0.66] }); k.both(s => { k.box(2.1, 0.18, 0.26, { c: MID, r: 0.4, m: 0.5, at: [0, 0.75, 1.0 * s], rot: [0, 90, 0] }); }); k.cyl(0.12, 0.12, 0.7, { c: STEEL, r: 0.3, m: 0.7, at: [0.0, 1.2, 0] }); k.both(s => { k.tube([[0.3 * s, -0.9, 0.3], [0.5 * s, -1.3, 0.3], [0.32 * s, -1.65, 0.3]], 0.09, { c: DARK, r: 0.5 }); }); k.ball(0.52, { c: '#465068', r: 0.35, at: [0, -1.5, 0.2] }); k.cone(0.2, 0.5, { c: '#ff4d3a', r: 0.3, e: 0.5, at: [-1.55, 0.05, 0], rot: [0, 0, 90] }); },
    parts: [{ on: 'body', at: [0, 1.6, 0], geo: k => { k.group([0, 0, 0], [0, 0, 0], 1.3, () => ROT(k)); }, anim: spinY(34) }], bob: 0.35,
  },
  pyro: {
    body: k => { wheels(k, [-1.05, 1.05], -1.5, 0.64, 1.1); k.box(3.1, 0.5, 1.8, { c: MID, r: 0.45, m: 0.4, at: [0, -1.05, 0] }); k.cyl(1.15, 1.15, 2.1, { c: RUST, r: 0.5, m: 0.3, at: [-0.2, 0.0, 0] }); k.dome(1.15, { c: RUST, r: 0.5, m: 0.3, at: [-0.2, 1.05, 0], s: [1, 0.55, 1] }); for (const y of [-0.7, 0.8]) k.torus(1.17, 0.1, { c: GOLD, r: 0.3, m: 0.8, at: [-0.2, y, 0], rot: [90, 0, 0] }); k.box(1.15, 0.7, 0.24, { c: '#23262f', r: 0.5, at: [0.0, -0.3, 1.1] }); for (let i = 0; i < 3; i++) k.box(0.2, 0.52, 0.12, { c: '#ff8a1f', r: 0.5, e: 1, at: [-0.3 + i * 0.32, -0.3, 1.22], round: 0.04 }); glare(k, 0.05, 0.42, 1.12, 1.3, -4); k.cyl(0.5, 0.42, 0.5, { c: DARK, r: 0.5, m: 0.5, at: [-0.2, 1.75, 0] }); },
    gun: k => { barrel(2.1, 0.34, '#8a4a2c')(k); k.ball(0.24, { c: '#ff9d2e', r: 0.4, e: 1, at: [2.3, 0, 0] }); }, at: [0.4, 0.1, 0.5],
    parts: [{ on: 'body', at: [-0.2, 2.0, 0], geo: k => { for (const [x, y, r, c] of [[0, 0.25, 0.5, '#ff6a1f'], [0.05, 0.75, 0.38, '#ff9d2e'], [-0.05, 1.2, 0.25, '#ffd23e'], [0, 1.55, 0.13, '#fff08a']] as [number, number, number, string][]) k.ball(r, { c, r: 0.5, e: 0.95, at: [x, y, 0], s: [1, 1.2, 1] }); }, anim: (o, c) => { o.scale.set(1 + Math.sin(c.t * 13) * 0.1, 1 + Math.sin(c.t * 17 + 1) * 0.18, 1); o.rotation.z = Math.sin(c.t * 7) * 0.12 - c.drive * 0.12; } }],
  },
  icer: {
    body: k => { k.both(s => k.box(0.8, 0.44, 0.8, { c: DARK, r: 0.6, at: [0.7 * s, -1.95, 0] })); k.box(2.5, 3.9, 2.0, { c: '#e6eef8', r: 0.25, m: 0.15, at: [0, 0.1, 0], round: 0.36 }); k.box(2.56, 0.1, 2.06, { c: '#9fb2c9', r: 0.4, at: [0, 0.85, 0] }); k.box(0.16, 0.9, 0.2, { c: STEEL, r: 0.25, m: 0.8, at: [-0.88, 0.1, 1.06] }); k.box(0.16, 0.5, 0.2, { c: STEEL, r: 0.25, m: 0.8, at: [-0.88, 1.35, 1.06] }); glare(k, 0.25, 1.4, 1.04, 1.4, -4); for (let i = 0; i < 6; i++) k.ball(0.44, { c: '#ffffff', r: 0.8, at: [-1.0 + i * 0.4, 2.05, (i % 2) * 0.4 - 0.1], s: [1.1, 0.7, 1.5] }); for (let i = 0; i < 6; i++) k.cone(0.12, 0.55 + (i % 3) * 0.2, { c: '#c6ecff', r: 0.1, e: 0.15, at: [-0.95 + i * 0.38, 1.62 - (i % 3) * 0.1, 1.05], rot: [180, 0, 0] }); k.box(0.5, 0.4, 0.06, { c: '#ff7ab0', r: 0.6, at: [0.5, 0.3, 1.02], rot: [0, 0, 8] }); k.box(0.4, 0.3, 0.06, { c: '#ffd23e', r: 0.6, at: [0.75, -0.6, 1.02], rot: [0, 0, -8] }); },
    gun: barrel(2.2, 0.36, '#8fb6d9'), at: [0.6, -0.35, 0.7],
  },
  medic: {
    body: k => { wheels(k, [-0.85, 0.85], -1.4, 0.58, 0.9); k.box(2.5, 0.42, 1.5, { c: MID, r: 0.45, m: 0.4, at: [0, -1.0, 0] }); k.lathe([[0, -0.8], [1.25, -0.8], [1.3, -0.65], [1.3, 0.4], [0.5, 1.2], [0.3, 1.45], [0, 1.45]], { c: '#4aa86a', r: 0.35, m: 0.2 }); k.torus(1.3, 0.1, { c: GOLD, r: 0.3, m: 0.8, at: [0, -0.55, 0], rot: [90, 0, 0] }); k.box(0.24, 0.8, 0.12, { c: '#ffffff', r: 0.4, at: [0.0, -0.1, 1.3] }); k.box(0.8, 0.24, 0.12, { c: '#ffffff', r: 0.4, at: [0.0, -0.1, 1.3] }); k.tube([[-1.15, 0.2, 0], [-1.8, 0.5, 0], [-1.7, -0.4, 0], [-1.2, -0.5, 0]], 0.14, { c: '#2f7a4a', r: 0.4 }); eyes(k, 0.72, 0.62, 0.62, 1.1, 0.0); eyes(k, 0.35, 0.72, 0.72, 1.1, 0.0); },
    gun: k => { k.cyl(0.3, 0.1, 2.5, { c: GOLD, r: 0.3, m: 0.8, at: [1.2, 0, 0], rot: [0, 0, -90] }); k.ball(0.17, { c: '#7dffb8', r: 0.2, e: 0.9, at: [2.5, 0, 0] }); }, at: [0.15, 1.2, 0],
  },
  warden: {
    body: k => { k.drum(1.6, 0.4, { c: '#7a5236', r: 0.5, at: [0, -2.1, 0] }); k.lathe([[0, -1.9], [0.5, -1.85], [0.3, -1.4], [0.75, -0.8], [0.8, -0.3], [0.35, 0.1], [0.25, 0.7], [0, 0.7]], { c: '#c98f55', r: 0.35, m: 0.2 }); k.torus(0.78, 0.09, { c: GOLD, r: 0.3, m: 0.8, at: [0, -0.55, 0], rot: [90, 0, 0] }); glare(k, 0.12, -0.5, 0.78, 1.0, 0); },
    gun: barrel(1.7, 0.24), at: [0.4, -0.75, 0.3],
    parts: [{ on: 'body', at: [0, 1.0, 0], geo: k => { k.lathe([[1.75, -0.7], [1.0, 1.35], [0.92, 1.35], [1.65, -0.7]], { c: '#fff0c4', r: 0.8, e: 0.32 }); k.torus(1.72, 0.09, { c: RED, r: 0.6, at: [0, -0.7, 0], rot: [90, 0, 0] }); k.torus(0.97, 0.08, { c: RED, r: 0.6, at: [0, 1.35, 0], rot: [90, 0, 0] }); k.ball(0.6, { c: '#8fefff', r: 0.2, e: 1, at: [0, -0.1, 0] }); for (let i = 0; i < 12; i++) k.ball(0.11, { c: GOLD, r: 0.3, m: 0.6, at: [Math.cos(i * 0.5236) * 1.72, -0.88, Math.sin(i * 0.5236) * 1.72] }); }, anim: (o, c) => { o.rotation.z = Math.sin(c.t * 2.1) * 0.08 + c.hurt * 0.2; o.position.y = 1.0 + Math.sin(c.t * 3) * 0.05; } }],
  },
  miner: {
    body: k => { wheels(k, [-1.25, 0.95], -1.4, 0.78, 1.05, 0.6); k.box(3.6, 0.5, 1.7, { c: DARK, r: 0.5, m: 0.4, at: [0, -0.9, 0] }); k.box(1.35, 1.7, 1.8, { c: '#e0a02e', r: 0.4, at: [1.05, 0.15, 0], round: 0.26 }); glare(k, 1.05, 0.45, 0.92, 1.1, 0); k.box(1.4, 0.2, 1.9, { c: DARK, r: 0.5, at: [1.05, 1.05, 0] }); k.ext([[-2.2, 0.75], [-1.9, -0.65], [0.15, -0.65], [0.3, 0.75], [0.12, 0.75], [0.0, -0.45], [-1.75, -0.45], [-2.0, 0.75]], 1.9, 0.05, { c: '#b9771f', r: 0.5 }); k.box(2.3, 1.2, 0.12, { c: '#b9771f', r: 0.5, at: [-0.95, 0.1, 0.92] }); for (const [x, z] of [[-1.5, 0.3], [-0.8, -0.2], [-0.3, 0.35], [-1.1, 0.5]]) { k.drum(0.44, 0.34, { c: '#4a5a48', r: 0.45, m: 0.3, at: [x, 0.75, z] }); k.ball(0.15, { c: '#ff3b2a', r: 0.25, e: 1, at: [x, 0.98, z] }); } k.ball(0.2, { c: '#fff2c4', r: 0.2, e: 0.9, at: [1.8, -0.3, 0.6] }); },
    gun: barrel(1.6, 0.24), at: [0.95, 1.15, 0],
  },
  turret: {
    body: k => { k.lathe([[0, -2.5], [2.7, -2.5], [2.65, -1.3], [2.1, 0.0], [1.4, 0.75], [0, 1.0]], { c: '#a6a9b2', r: 0.95 }); for (let j = 0; j < 2; j++) for (let i = 0; i < 11 - j; i++) { const a = (8 + j * 8 + i * 16.4) * Math.PI / 180; k.box(0.98, 0.52, 0.66, { c: (i + j) % 2 ? '#c9b58c' : '#bba57a', r: 1, at: [Math.cos(a) * (2.95 - j * 0.1), -2.2 + j * 0.46, Math.sin(a) * (2.75 - j * 0.1)], rot: [0, 90 - a * 57.3, (i % 3) * 3 - 3], round: 0.24 }); } k.box(2.3, 0.6, 0.6, { c: '#15171f', r: 0.7, at: [0.25, -0.4, 2.0], rot: [-20, 0, 0] }); for (const x of [-0.2, 0.7]) k.ball(0.2, { c: EYE, r: 0.2, e: 1, at: [x, -0.4, 2.32], s: [1.2, 0.85, 0.5] }); k.torus(0.7, 0.12, { c: MID, r: 0.4, m: 0.6, at: [0, 0.95, 0], rot: [90, 0, 0] }); },
    gun: barrel(2.6, 0.4), at: [0, 0.85, 0],
  },
  volley: {
    body: k => { wheels(k, [-1.3, 0, 1.3], -1.75, 0.62, 1.2); k.box(3.7, 1.0, 2.2, { c: '#7a3f28', r: 0.4, at: [0, -1.0, 0], round: 0.2 }); k.box(2.6, 0.2, 0.7, { c: '#ffffff', r: 0.3, at: [0.3, -0.55, 1.2] }); for (let i = 0; i < 7; i++) k.box(0.15, 0.14, 0.4, { c: DARK, r: 0.3, at: [-0.7 + i * 0.34, -0.42, 1.12], round: 0.03 }); k.both(s => { k.lathe([[0, 0], [0.34, 0.05], [0.24, 0.9], [0.36, 1.5], [0, 1.6]], { c: '#8f4d30', r: 0.4, at: [1.6 * s, -0.5, 0.75] }); k.ball(0.26, { c: GOLD, r: 0.3, m: 0.8, at: [1.6 * s, 1.25, 0.75] }); }); glare(k, 0.2, -1.1, 1.16, 1.8, 0); },
    gun: k => { for (let i = 0; i < 5; i++) { const L = 2.1 - Math.abs(i - 2) * 0.32; k.cyl(0.29, 0.29, L, { c: GOLD, r: 0.25, m: 0.85, at: [L / 2 + 0.1, 0.95 - i * 0.48, 0.1], rot: [0, 0, -90] }); k.drum(0.22, 0.06, { c: '#15120c', r: 1, at: [L + 0.12, 0.95 - i * 0.48, 0.1], rot: [0, 0, -90] }); k.torus(0.3, 0.05, { c: '#c98a2a', r: 0.3, m: 0.8, at: [L, 0.95 - i * 0.48, 0.1], rot: [0, 90, 0] }); } k.box(0.7, 2.7, 1.1, { c: '#8f4d30', r: 0.4, at: [0, 0, 0] }); }, at: [-0.3, 1.05, 0],
  },
  ufoling: {
    body: k => { k.lathe([[0, -0.65], [0.9, -0.62], [2.0, -0.12], [2.1, 0.08], [1.5, 0.36], [0.95, 0.5], [0, 0.5]], { c: '#8f6bd6', r: 0.25, m: 0.55 }); k.dome(1.0, { c: '#ffb0c4', r: 0.08, e: 0.18, at: [0, 0.44, 0], s: [1, 1.05, 1] }); for (let i = 0; i < 10; i++) k.ball(0.17, { c: i % 2 ? '#ff4d8a' : EYE, r: 0.2, e: 1, at: [Math.cos(i * 0.628) * 1.8, -0.04, Math.sin(i * 0.628) * 1.8] }); k.ball(0.5, { c: '#4a3a7a', r: 0.5, at: [0.05, 0.75, 0.1] }); k.both(s => k.ball(0.15, { c: '#ff4d3a', r: 0.2, e: 1, at: [0.12 + 0.18 * s, 0.86, 0.54] })); k.drum(0.6, 0.16, { c: '#e0a8ff', r: 0.2, e: 0.9, at: [0, -0.68, 0] }); }, bob: 0.45,
  },
  decoy: {
    body: k => { k.ext([[-2.3, -1.9], [-2.5, -1.0], [-2.1, -0.3], [-1.5, -0.2], [-1.4, 0.8], [-0.7, 1.5], [0.7, 1.5], [1.3, 0.9], [3.1, 1.6], [3.3, 1.1], [1.5, 0.3], [1.5, -0.2], [2.2, -0.4], [2.5, -1.1], [2.2, -1.9]], 0.34, 0.05, { c: '#d9a865', r: 0.85 }); for (const x of [-1.5, -0.5, 0.5, 1.5]) { k.drum(0.42, 0.1, { c: '#6b4a34', r: 0.85, at: [x, -1.4, 0.2], rot: [90, 0, 0] }); } k.both(s => k.ball(0.17, { c: DARK, r: 0.7, at: [0.36 * s - 0.1, 0.72, 0.2], s: [1, 1.3, 0.4] })); k.torus(0.42, 0.07, { c: DARK, r: 0.7, at: [-0.1, 0.42, 0.2], rot: [0, 0, 200] }, 140); k.torus(0.6, 0.09, { c: RED, r: 0.7, at: [-1.0, -0.75, 0.2] }); k.ball(0.17, { c: RED, r: 0.7, at: [-1.0, -0.75, 0.2], s: [1, 1, 0.4] }); k.both(s => k.box(0.24, 1.9, 0.2, { c: '#a8693a', r: 0.85, at: [0.9 * s, -1.4, -0.5], rot: [26, 0, 0] })); k.box(0.9, 0.12, 0.08, { c: '#a8693a', r: 0.85, at: [0.6, -0.55, 0.22], rot: [0, 0, 12] }); },
  },

  // ---------------------------------------------------------------- bosses
  b_digger: {
    track: [[-2.9, -3.2, 1.3], [2.5, -3.2, 1.3]], tw: [1.5, 3.2],
    body: k => {
      for (const x of [-2.6, -0.9, 0.8, 2.3]) k.both(s => { k.drum(0.85, 1.3, { c: '#4a4f5e', r: 0.55, m: 0.3, at: [x, -3.25, 2.35 * s], rot: [90, 0, 0] }); k.drum(0.4, 1.45, { c: GOLD, r: 0.4, m: 0.5, at: [x, -3.25, 2.35 * s], rot: [90, 0, 0] }); });
      k.box(6.6, 1.2, 3.4, { c: DARK, r: 0.5, m: 0.4, at: [-0.2, -2.0, 0] }); k.ext([[-3.4, -1.5], [-3.2, 1.0], [-0.6, 1.6], [2.9, 0.6], [3.5, -0.4], [3.3, -1.5]], 4.2, 0.24, { c: '#e0a02e', r: 0.45, m: 0.1 });
      for (let i = 0; i < 6; i++) k.box(0.42, 1.0, 0.1, { c: DARK, r: 0.5, at: [-2.4 + i * 0.9, -1.0, 2.1], rot: [0, 0, -32], round: 0.03 });
      // Cab with a furious windscreen.
      k.box(2.3, 2.3, 2.8, { c: '#e0a02e', r: 0.45, m: 0.1, at: [0.5, 2.4, 0], round: 0.3 }); k.box(2.6, 0.34, 3.1, { c: DARK, r: 0.5, at: [0.5, 3.6, 0] }); k.box(1.7, 1.15, 0.2, { c: '#15171f', r: 0.2, at: [0.7, 2.5, 1.38] }); for (const x of [0.32, 1.12]) k.ball(0.3, { c: '#ff4d3a', r: 0.2, e: 1, at: [x, 2.5, 1.48], s: [1.1, 0.8, 0.5] }); k.box(0.85, 0.2, 0.3, { c: DARK, r: 0.5, at: [0.26, 2.95, 1.5], rot: [0, 0, -18] }); k.box(0.85, 0.2, 0.3, { c: DARK, r: 0.5, at: [1.16, 2.95, 1.5], rot: [0, 0, 18] });
      k.both(s => { k.box(4.2, 0.7, 0.6, { c: '#b9771f', r: 0.45, at: [3.6, 0.1, 1.5 * s], rot: [0, 0, 10] }); }); for (let i = 0; i < 5; i++) k.ball(0.2, { c: '#fff2c4', r: 0.2, e: 1, at: [-0.4 + i * 0.5, 3.95, 1.0] });
      k.cyl(0.42, 0.5, 2.2, { c: DARK, r: 0.5, m: 0.5, at: [-1.6, 2.7, -0.9] }); k.torus(0.5, 0.1, { c: GOLD, r: 0.3, m: 0.8, at: [-1.6, 3.8, -0.9], rot: [90, 0, 0] });
    },
    gun: barrel(3.6, 0.5), at: [-0.8, 1.7, 0.8],
    parts: [
      { on: 'body', at: [5.6, 0.5, 0], geo: k => { k.drum(2.3, 1.8, { c: '#8b93a3', r: 0.35, m: 0.7, rot: [90, 0, 0], round: 0.2 }); k.drum(1.0, 2.1, { c: RED, r: 0.4, rot: [90, 0, 0] }); for (let i = 0; i < 9; i++) k.group([Math.cos(i * 0.698) * 2.3, Math.sin(i * 0.698) * 2.3, 0], [0, 0, i * 40], 1, () => { k.box(0.85, 0.9, 1.9, { c: '#c9ced9', r: 0.3, m: 0.8, at: [0.2, 0, 0] }); k.both(s => k.cone(0.2, 0.8, { c: '#eef1f6', r: 0.25, m: 0.8, at: [0.75, 0.3, 0.55 * s], rot: [0, 0, -60] })); }); }, anim: (o, c) => { o.rotation.z -= c.dt * (1.2 + c.drive * 5 + c.fire * 9); } },
      // The boiler is the weak spot, so it glows and shakes.
      { on: 'body', at: [-4.2, 1.4, 0], glow: true, geo: k => { k.ball(2.15, { c: '#d9623a', r: 0.35, m: 0.4, e: 0.12, s: [1, 1.05, 0.95] }); for (const a of [-40, 0, 40]) k.torus(2.12, 0.14, { c: GOLD, r: 0.3, m: 0.8, rot: [0, a, 0], s: [1, 1.05, 0.95] }); k.drum(0.8, 0.24, { c: CREAM, r: 0.4, at: [-0.2, 0.3, 2.05], rot: [90, 0, 0] }); k.box(0.1, 0.55, 0.06, { c: RED, r: 0.5, at: [-0.02, 0.44, 2.2], rot: [0, 0, -38], round: 0.02 }); k.cyl(0.3, 0.24, 0.8, { c: DARK, r: 0.5, m: 0.5, at: [0, 2.4, 0] }); k.drum(0.9, 0.2, { c: '#ff8a2a', r: 0.3, e: 1, at: [0.3, -1.2, 1.5], rot: [62, 0, 0] }); }, anim: (o, c) => { const k = 1 + Math.sin(c.t * 5) * 0.025 + c.hurt * 0.1; o.scale.setScalar(k); o.position.x = -4.2 + Math.sin(c.t * 41) * 0.03; } },
    ],
  },
  b_scorp: {
    body: k => {
      k.ball(2.4, { c: '#a83a4a', r: 0.35, m: 0.35, at: [0.2, -0.6, 0], s: [1.25, 0.72, 0.95] }); for (let i = 0; i < 4; i++) k.torus(1.9 - i * 0.2, 0.26, { c: '#7a2536', r: 0.4, m: 0.4, at: [-0.4 - i * 0.95, -0.4 + i * 0.16, 0], rot: [0, 90, 0], s: [1, 0.75, 1] });
      k.ball(1.5, { c: '#c04a55', r: 0.35, m: 0.35, at: [2.6, -0.5, 0], s: [1.1, 0.8, 1.1] }); 
      // Eyes on stalks: the front legs would hide them anywhere lower.
      for (const [x, z, y] of [[2.5, 0.75, 1.75], [3.75, 0.55, 1.45]] as V3[]) { k.cyl(0.2, 0.3, 1.7, { c: '#8a2d3e', r: 0.4, m: 0.4, at: [x - 0.05, y - 1.0, z * 0.8] }); k.ball(0.68, { c: '#c04a55', r: 0.35, m: 0.35, at: [x, y, z - 0.12] }); k.ball(0.56, { c: '#15171f', r: 0.3, at: [x + 0.08, y - 0.02, z + 0.18] }); k.ball(0.36, { c: '#7dff6a', r: 0.2, e: 1, at: [x + 0.14, y - 0.04, z + 0.5] }); }
      k.box(1.15, 0.28, 0.62, { c: '#5a1a28', r: 0.4, at: [2.6, 2.22, 1.0], rot: [0, 0, -24], round: 0.1 }); k.box(1.05, 0.28, 0.62, { c: '#5a1a28', r: 0.4, at: [3.7, 1.92, 0.8], rot: [0, 0, 22], round: 0.1 }); k.both(s => { k.cone(0.24, 0.9, { c: CREAM, r: 0.4, at: [4.1, -1.2, 0.45 * s], rot: [0, 0, 200] }); });
      // Tail: segments that curl up and over.
      const T: V3[] = [[-2.8, 0.2, 0], [-4.4, 1.5, 0], [-4.9, 3.6, 0], [-3.9, 5.6, 0], [-1.8, 6.9, 0], [0.8, 7.2, 0], [2.6, 6.6, 0]]; T.forEach((p, i) => { k.ball(1.12 - i * 0.09, { c: i % 2 ? '#a83a4a' : '#8a2d3e', r: 0.35, m: 0.35, at: p }); const n = T[Math.min(T.length - 1, i + 1)], b = T[Math.max(0, i - 1)]; k.group(p, [0, 0, Math.atan2(n[1] - b[1], n[0] - b[0]) * 180 / Math.PI], 1, () => { k.torus(1.12 - i * 0.09, 0.15, { c: GOLD, r: 0.3, m: 0.8, rot: [0, 90, 0] }); }); });
      k.tube(T, 0.55, { c: '#7a2536', r: 0.4, m: 0.4 }, 30); k.cone(0.5, 1.9, { c: '#c9ced9', r: 0.2, m: 0.9, at: [4.4, 4.2, 0], rot: [0, 0, 200] });
    },
    parts: [
      { on: 'body', at: [3.4, 5.6, 0], glow: true, geo: k => { k.ball(1.45, { c: '#7dff6a', r: 0.12, e: 0.75 }); k.torus(1.5, 0.17, { c: '#7a2536', r: 0.4, m: 0.5 }); k.torus(1.5, 0.17, { c: '#7a2536', r: 0.4, m: 0.5, rot: [0, 90, 0] }); }, anim: (o, c) => { o.scale.setScalar(1 + Math.sin(c.t * 4) * 0.05 + c.fire * 0.3 + c.hurt * 0.15); } },
      ...([0, 1, 2, 3, 4, 5].map(i => ({ on: 'body' as const, at: [1.6 - (i % 3) * 1.6, -1.2, i < 3 ? 1.6 : -1.6] as V3, geo: ((k: Kit) => { const s = i < 3 ? 1 : -1; const f = (1 - (i % 3)) * 1.7; k.tube([[0, 0, 0], [f * 0.6, 1.5, 0.9 * s], [f * 1.2, 0.7, 1.6 * s], [f * 1.5, -2.9, 1.9 * s]], 0.27, { c: '#7a2536', r: 0.4, m: 0.5 }, 12); k.ball(0.4, { c: GOLD, r: 0.3, m: 0.8, at: [f * 0.6, 1.45, 0.9 * s] }); k.cone(0.26, 0.9, { c: DARK, r: 0.5, at: [f * 1.5, -2.95, 1.9 * s], rot: [180, 0, 0] }); }) as Build, anim: ((o, c) => { const p = c.t * 13 + i * 2.1; o.rotation.z = Math.sin(p) * 0.34 * c.drive; o.position.y = -1.2 + Math.max(0, Math.cos(p)) * 0.5 * c.drive; }) as Part['anim'] }))),
      ...([1, -1].map(s => ({ on: 'body' as const, at: [3.3, -1.0, 1.7 * s] as V3, geo: ((k: Kit) => { k.tube([[0, 0, 0], [1.4, 0.8, 0.8 * s], [2.6, 0.4, 0.7 * s]], 0.36, { c: '#8a2d3e', r: 0.4, m: 0.4 }, 10); k.ball(0.85, { c: '#c04a55', r: 0.35, m: 0.35, at: [3.1, 0.4, 0.7 * s], s: [1.3, 1, 0.8] }); k.ext([[0, 0.3], [1.3, 0.95], [2.1, 0.4], [1.2, 0.35], [0.2, -0.05]], 0.5, 0.12, { c: '#c9ced9', r: 0.25, m: 0.8, at: [3.5, 0.45, 0.7 * s] }); k.ext([[0, 0.1], [1.1, -0.5], [1.8, -0.1], [1.0, 0.0], [0.2, 0.3]], 0.5, 0.12, { c: '#c9ced9', r: 0.25, m: 0.8, at: [3.5, 0.0, 0.7 * s] }); }) as Build, anim: ((o, c) => { o.rotation.z = 0.12 + Math.sin(c.t * 2.2 + s) * 0.16 + c.fire * 0.4; }) as Part['anim'] }))),
    ],
  },
  b_kraken: {
    flat: true,
    body: k => {
      k.lathe([[0, -4.5], [2.4, -4.2], [3.4, -2.2], [3.9, 0], [4.1, 2.2], [3.7, 4.6], [2.6, 6.3], [1.2, 7.1], [0, 7.2]], { c: '#2f8f8a', r: 0.35, m: 0.3 }); for (const [y, r] of [[0.4, 4.02], [2.6, 4.12]]) k.torus(r, 0.22, { c: '#1f5f66', r: 0.4, m: 0.6, at: [0, y, 0], rot: [90, 0, 0] }); rivets(k, 22, i => [Math.cos(i * 0.2856) * 4.05, 1.5, Math.sin(i * 0.2856) * 4.05], 0.16);
      k.both(s => { k.ball(1.25, { c: '#f3e6cc', r: 0.2, at: [0.7 + 1.45 * s, 1.6, 3.45] }); k.ball(0.66, { c: '#ff4d3a', r: 0.15, e: 0.75, at: [0.85 + 1.4 * s, 1.55, 4.35] }); k.ball(0.3, { c: '#15171f', r: 0.1, at: [0.95 + 1.36 * s, 1.55, 4.88] }); k.box(2.0, 0.42, 0.8, { c: '#1f5f66', r: 0.4, m: 0.5, at: [0.7 + 1.45 * s, 2.72, 3.9], rot: [0, 0, 20 * s] }); });
      k.torus(0.95, 0.3, { c: '#1f5f66', r: 0.4, m: 0.5, at: [0.7, -0.6, 3.6] }); k.drum(0.9, 0.2, { c: '#0c1a1c', r: 1, at: [0.7, -0.6, 3.6], rot: [90, 0, 0] });
    },
    parts: [{ on: 'body', at: [0, 5.4, 0], glow: true, geo: k => { k.ball(1.9, { c: '#ffd98a', r: 0.12, e: 0.5, at: [0, 0.6, 0.9] }); k.torus(1.95, 0.24, { c: GOLD, r: 0.3, m: 0.8, at: [0, 0.6, 1.0] }); k.box(0.24, 3.7, 0.3, { c: GOLD, r: 0.3, m: 0.8, at: [0, 0.6, 2.7] }); k.box(3.7, 0.24, 0.3, { c: GOLD, r: 0.3, m: 0.8, at: [0, 0.6, 2.7] }); }, anim: (o, c) => { o.scale.setScalar(1 + Math.sin(c.t * 3) * 0.02 + c.hurt * 0.12); } }], bob: 0.5,
  },
  b_zepp: {
    flat: true,
    body: k => {
      const p: [number, number][] = []; for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI; p.push([Math.sin(a) * 3.9 * (1 - 0.1 * Math.cos(a)), -Math.cos(a) * 9]); }
      k.lathe(p, { c: '#b0453a', r: 0.55, at: [0, 0.6, 0], rot: [0, 0, -90] }); for (const x of [-5.6, -2.8, 0, 2.8, 5.6]) { const r = Math.sqrt(1 - (x / 9) ** 2) * 3.9 * (1 + 0.1 * x / 9) + 0.02; k.torus(r, 0.16, { c: GOLD, r: 0.35, m: 0.7, at: [x, 0.6, 0], rot: [0, 90, 0] }); }
      k.ball(1.3, { c: STEEL, r: 0.3, m: 0.7, at: [8.4, 0.6, 0] }); k.cone(0.5, 1.6, { c: GOLD, r: 0.3, m: 0.8, at: [9.9, 0.6, 0], rot: [0, 0, -90] });
      for (const r of [0, 90, 180, 270]) k.group([-7.4, 0.6, 0], [r, 0, 0], 1, () => { k.ext([[0.8, 1.0], [-2.4, 3.9], [-3.2, 3.7], [-1.8, 0.8]], 0.3, 0.08, { c: '#7a2c26', r: 0.5 }); });
      // Shark grin on the nose.
      k.ball(0.75, { c: '#ffffff', r: 0.4, at: [5.6, 1.9, 2.5], s: [1.2, 1, 0.5] }); k.ball(0.34, { c: '#15171f', r: 0.2, at: [5.85, 1.85, 2.86], s: [1, 1, 0.5] }); k.box(1.9, 0.3, 0.34, { c: '#5a1f1a', r: 0.5, at: [5.6, 2.62, 2.45], rot: [0, 0, -16] }); const skin = (x: number, y: number): number => Math.sqrt(Math.max(0.01, (1 - (x / 9) ** 2) * 15.2 - (y - 0.6) ** 2)); for (let i = 0; i < 8; i++) { const x = 3.7 + i * 0.52, y = -0.15 + i * 0.05; k.ball(0.36, { c: '#3a1512', r: 0.8, at: [x, y, skin(x, y) - 0.02], s: [1.1, 0.75, 0.4] }); k.cone(0.22, 0.6, { c: '#ffffff', r: 0.4, at: [x, y - 0.02, skin(x, y) + 0.14], rot: [180, 0, 0], s: [1, 1, 0.5] }); }
      k.both(s => { k.cyl(0.07, 0.07, 2.2, { c: DARK, r: 0.5, m: 0.5, at: [1.1 * s, -3.6, 0.4] }); k.box(1.9, 0.9, 0.9, { c: DARK, r: 0.45, m: 0.5, at: [3.6 * s, -2.7, 1.9] }); });
    },
    parts: [
      { on: 'body', at: [0, -4.8, 0], glow: true, geo: k => { k.box(4.2, 2.0, 2.4, { c: '#7a5236', r: 0.5, round: 0.5 }); k.box(4.3, 0.3, 2.5, { c: GOLD, r: 0.35, m: 0.7, at: [0, -0.55, 0] }); for (const x of [-1.3, 0, 1.3]) k.box(0.9, 0.75, 0.2, { c: '#fff0b8', r: 0.3, e: 0.95, at: [x, 0.25, 1.18] }); k.drum(0.62, 0.3, { c: '#23262f', r: 0.6, at: [0, -1.1, 0] }); }, anim: (o, c) => { o.position.y = -4.8 + Math.sin(c.t * 1.7) * 0.1; o.rotation.z = Math.sin(c.t * 1.3) * 0.03 + c.hurt * 0.06; } },
      ...([1, -1].map(s => ({ on: 'body' as const, at: [3.6 * s - 1.15, -2.7, 1.9] as V3, geo: ((k: Kit) => { for (let i = 0; i < 3; i++) k.box(0.1, 2.1, 0.32, { c: CREAM, r: 0.4, rot: [i * 60, 0, 0], round: 0.04 }); k.ball(0.26, { c: RED, r: 0.3 }); }) as Build, anim: ((o, c) => { o.rotation.x += c.dt * 24; }) as Part['anim'] }))),
    ], bob: 0.6,
  },
  b_baron: {
    body: k => {
      k.drum(2.9, 1.0, { c: DARK, r: 0.45, m: 0.5, at: [0, -1.2, 0] }); k.lathe([[0, -0.9], [2.7, -0.8], [3.5, 0.6], [3.4, 2.0], [2.7, 3.0], [2.2, 3.3], [0, 3.3]], { c: '#4b3a78', r: 0.3, m: 0.35 }); k.torus(3.42, 0.24, { c: GOLD, r: 0.25, m: 0.9, at: [0, 1.0, 0], rot: [90, 0, 0] }); k.torus(2.4, 0.3, { c: GOLD, r: 0.25, m: 0.9, at: [0, 3.3, 0], rot: [90, 0, 0] }); rivets(k, 18, i => [Math.cos(i * 0.349) * 3.5, 1.7, Math.sin(i * 0.349) * 3.5], 0.15);
      // Medals, because he awards them to himself.
      k.ext([[-1, 0.55], [1, 0.55], [0.8, -0.4], [0, -0.75], [-0.8, -0.4]], 0.34, 0.1, { c: RED, r: 0.3, at: [0.5, 0.15, 3.35] }); k.ext([[0.1, 0.42], [-0.32, -0.06], [-0.04, -0.06], [-0.16, -0.5], [0.32, 0.1], [0.04, 0.1]], 0.2, 0.03, { c: '#ffe14d', r: 0.3, e: 0.6, at: [0.5, 0.2, 3.56] }); for (const [x, c] of [[-1.4, GOLD], [-1.9, '#c9ced9']] as [number, string][]) { k.box(0.3, 0.5, 0.1, { c: RED, r: 0.7, at: [x, 1.75, 3.05] }); k.drum(0.26, 0.1, { c, r: 0.2, m: 0.9, at: [x, 1.3, 3.2], rot: [90, 0, 0] }); }
    },
    gun: k => { k.ball(1.25, { c: '#6a55a5', r: 0.3, m: 0.4 }); k.cyl(0.8, 0.7, 2.6, { c: STEEL, r: 0.3, m: 0.7, at: [1.7, 0, 0], rot: [0, 0, -90] }); for (let i = 0; i < 5; i++) k.cyl(0.24, 0.24, 1.7, { c: '#c4ccda', r: 0.25, m: 0.85, at: [3.5, Math.cos(i * 1.257) * 0.5, Math.sin(i * 1.257) * 0.5], rot: [0, 0, -90] }); k.torus(0.72, 0.17, { c: GOLD, r: 0.25, m: 0.9, at: [3.7, 0, 0], rot: [0, 90, 0] }); k.torus(0.84, 0.14, { c: RED, r: 0.3, at: [2.2, 0, 0], rot: [0, 90, 0] }); }, at: [1.6, 1.4, 2.4],
    parts: [
      { on: 'body', at: [0, 4.75, 0], glow: true, geo: k => { k.ball(1.15, { c: '#8b93a3', r: 0.3, m: 0.7, at: [0, -0.1, 0] }); k.add(new THREE.CylinderGeometry(1.0, 1.0, 0.6, 6), { c: '#c4ccda', r: 0.25, m: 0.85, at: [0, 0.95, 0] }); k.torus(0.42, 0.1, { c: GOLD, r: 0.2, m: 0.95, at: [0.62, 0.1, 1.0] }); k.drum(0.36, 0.08, { c: '#8fefff', r: 0.1, e: 0.7, at: [0.62, 0.1, 1.0], rot: [90, 0, 0] }); k.ball(0.26, { c: '#ff4d3a', r: 0.2, e: 1, at: [-0.3, 0.1, 1.08] }); k.box(0.7, 0.17, 0.3, { c: DARK, r: 0.6, at: [-0.3, 0.5, 1.02], rot: [0, 0, -20] }); k.both(s => k.tube([[0.15, -0.35, 1.12], [0.15 + 0.5 * s, -0.28, 1.12], [0.15 + 0.95 * s, -0.12, 0.95], [0.15 + 1.12 * s, 0.14, 0.85]], 0.13, { c: DARK, r: 0.6 }, 10)); }, anim: (o, c) => { o.rotation.y = Math.sin(c.t * 0.9) * 0.3; o.scale.setScalar(1.42); o.position.y = 4.75 + Math.abs(Math.sin(c.t * (c.fire > 0.1 ? 14 : 2))) * 0.12; } },
      // Two stout legs in big boots, one forward and one back so both show from the side.
      ...([1, -1].map(s => ({ on: 'body' as const, at: [1.15 * s, -1.9, 1.75 * s] as V3, geo: ((k: Kit) => { k.drum(1.2, 1.4, { c: GOLD, r: 0.3, m: 0.8, at: [0, 0.15, 0], rot: [90, 0, 0] }); k.tube([[0, 0.1, 0], [-0.7, -0.6, 0.1 * s], [-0.85, -1.3, 0.15 * s]], 0.86, { c: '#5d4a94', r: 0.35, m: 0.35 }, 10); k.ball(0.95, { c: GOLD, r: 0.3, m: 0.8, at: [-0.8, -1.3, 0.15 * s] }); k.cyl(0.74, 0.98, 1.5, { c: STEEL, r: 0.3, m: 0.7, at: [-0.35, -1.9, 0.15 * s], rot: [0, 0, 36] }); k.box(3.5, 1.05, 2.3, { c: '#4b3a78', r: 0.35, m: 0.3, at: [0.3, -2.5, 0.15 * s], round: 0.44 }); k.box(3.75, 0.32, 2.5, { c: DARK, r: 0.7, at: [0.3, -2.95, 0.15 * s], round: 0.12 }); for (const z of [-0.72, 0, 0.72]) k.ball(0.44, { c: GOLD, r: 0.3, m: 0.8, at: [1.9, -2.5, z + 0.15 * s] }); }) as Build, anim: ((o, c) => { const p = c.t * 8 + (s > 0 ? 0 : Math.PI); o.rotation.z = Math.sin(p) * 0.3 * c.drive; o.position.y = -1.9 + Math.max(0, Math.cos(p)) * 0.6 * c.drive; }) as Part['anim'] }))),
    ],
  },
};

const DOME_FS = 'varying vec3 vN; varying vec3 vV; uniform vec3 uC; void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2); vec3 h=normalize(vec3(-.45,.75,.5)); float s=pow(max(0.,dot(normalize(vN),h)),60.); gl_FragColor=vec4(uC*(.25+f*1.2)+s*1.6,.12+f*.55+s);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const DOME_VS = 'varying vec3 vN; varying vec3 vV; void main(){ vN=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(position,1.); vV=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
const damp = (a: number, b: number, k: number, dt: number): number => a + (b - a) * (1 - Math.exp(-k * dt));

/** Tentacles are chains of beads, bent anew each frame. */
class Tentacles {
  mesh: THREE.InstancedMesh; private M = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  static N = 13;
  constructor(mat: THREE.Material) { this.mesh = new THREE.InstancedMesh(cached('tentacle', () => { const k = new Kit(0.6); k.ball(1, { c: '#2f8f8a', r: 0.35, m: 0.3 }); k.torus(0.92, 0.16, { c: '#1f5f66', r: 0.4, m: 0.6, rot: [90, 0, 0] }); k.ball(0.42, { c: '#f3b0a0', r: 0.5, at: [0, 0, 0.8], s: [1, 1, 0.5] }); return k.bake(); }), mat, 6 * Tentacles.N); this.mesh.castShadow = true; this.mesh.frustumCulled = false; }
  update(t: number, fire: number): void {
    let i = 0;
    for (let a = 0; a < 6; a++) {
      const side = a % 2 ? 1 : -1, out = 4 + Math.floor(a / 2) * 2.6, z = [2.2, -1.5, 0.4][Math.floor(a / 2)];
      for (let k = 0; k < Tentacles.N; k++) {
        const u = k / (Tentacles.N - 1), w = Math.sin(t * 1.6 + a * 1.7 - u * 3.4), up = (3.4 + Math.floor(a / 2) * 1.5 + fire * 2.5) * Math.sin(u * 2.3) - 3.4 + w * u * 1.1;
        this.p.set(side * (out * Math.sin(u * 1.9) + 1.6 + Math.sin(u * 5 + t * 1.3 + a) * u * 0.9), up, z + Math.cos(u * 4 + a) * u);
        const r = 1.05 * (1 - u * 0.72); this.s.set(r, r * 1.05, r);
        this.mesh.setMatrixAt(i++, this.M.compose(this.p, this.q, this.s));
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class RobotRig {
  root = new THREE.Group();
  body = new THREE.Group();
  yawG = new THREE.Group();
  gunG = new THREE.Group();
  head = new THREE.Group();
  mat: THREE.MeshStandardMaterial;
  u: ToyU;
  private weak: ToyU | null = null;
  private parts: { o: THREE.Object3D; p: Part }[] = [];
  private spec: Spec;
  private arms: Tentacles | null = null;
  /** Things that hover lean into their speed and swing back when they stop. */
  private sway = new Spring(0, 34, 6);
  private t = Math.random() * 20; private aim = 45; private yaw = 0; private gy = 0; private tilt = 0; private drive = 0; private fire = 0; private hurt = 0; private squash = 0; private kick = 0;
  readonly unit: string;

  constructor(unit: string, scale = 1) {
    this.unit = unit;
    this.spec = SPEC[unit] ?? SPEC.grunt;
    this.u = toyU();
    this.mat = toyMat(this.u);
    const mesh = (key: string, b: Build, p: THREE.Object3D, mat: THREE.Material = this.mat): THREE.Mesh => { const m = new THREE.Mesh(cached(`robot:${key}`, () => { const k = new Kit(0.8); b(k); return k.bake(); }), mat); m.castShadow = true; m.receiveShadow = true; p.add(m); return m; };
    this.root.add(this.body);
    this.body.add(this.yawG, this.gunG);
    this.root.scale.setScalar(scale);
    mesh(unit, this.spec.body, this.yawG);
    if (this.spec.track) { const [a, b] = this.spec.tw!; const g = cached(`robot:${unit}:track`, () => join(belt(this.spec.track!, a, b, 0.4), belt(this.spec.track!, -b, -a, 0.4))); const m = new THREE.Mesh(g, this.mat); m.castShadow = true; this.yawG.add(m); }
    if (this.spec.gun) mesh(`${unit}:gun`, this.spec.gun, this.gunG);
    (this.spec.parts ?? []).forEach((p, i) => {
      let mat: THREE.Material = this.mat;
      if (p.glow) { this.weak = toyU(); mat = toyMat(this.weak); }
      const m = mesh(`${unit}:p${i}`, p.geo, p.on === 'gun' ? this.gunG : this.yawG, mat);
      m.position.set(...p.at);
      this.parts.push({ o: m, p });
    });
    if (unit === 'b_kraken') { this.arms = new Tentacles(this.mat); this.yawG.add(this.arms.mesh); }
    if (unit === 'b_baron') { const d = new THREE.Mesh(new THREE.SphereGeometry(2.35, 30, 20), new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color('#9fe8ff') } }, vertexShader: DOME_VS, fragmentShader: DOME_FS, transparent: true, depthWrite: false })); d.position.set(0, 4.9, 0); d.renderOrder = 5; this.yawG.add(d); }
  }
  get boss(): boolean { return this.unit.startsWith('b_'); }
  shoot(power = 1): void { this.fire = 1; this.kick = 0.5 * power; this.squash = 0.35; }
  thump(v: number): void { this.squash = Math.min(0.8, this.squash + v * 0.03); }
  jolt(x: number): void { this.tilt += x * 0.03; this.hurt = 1; }
  cheerFor(_s: number): void { this.fire = 1; }
  duckFor(_k: number): void {}
  talk(_s: number): void {}
  snapAim(face: number, aim: number): void { this.aim = aim; this.yaw = face >= 0 ? 0 : Math.PI; this.gy = this.yaw; }
  flash(k = 0.8, c = '#ffffff'): void { this.u.uFlash.value = k; this.u.uFlashC.value.set(c); this.hurt = 1; if (this.weak) { this.weak.uFlash.value = k; this.weak.uFlashC.value.set(c); } }

  update(dt: number, s: RigInput): void {
    this.t += dt;
    const t = this.t, still = s.frozen, dec = (k: number, v: number): number => Math.max(0, v - dt * k);
    const moving = !still && Math.abs(s.dx) > 0.002 ? 1 : 0;
    this.drive = damp(this.drive, moving, 8, dt); this.fire = dec(1.6, this.fire); this.hurt = dec(3, this.hurt); this.squash = dec(2.4, this.squash); this.kick = damp(this.kick, 0, 9, dt);
    this.tilt = damp(this.tilt, this.spec.flat ? 0 : s.slope, 9, dt);
    this.yaw = damp(this.yaw, s.face >= 0 ? 0 : Math.PI, 8, dt);
    // Faces, medals and dials sit on the side towards the camera. So halfway through a turn the model is mirrored
    // instead of showing its back; from behind, nobody notices the switch.
    const flip = this.yaw > Math.PI / 2;
    this.yawG.rotation.y = flip ? this.yaw - Math.PI : this.yaw;
    this.yawG.scale.x = flip ? -1 : 1;
    const hover = this.spec.bob ?? 0;
    this.body.position.y = hover ? Math.sin(t * 1.9) * hover : this.drive * Math.abs(Math.sin(t * 16)) * 0.09;
    const speed = dt > 0 ? s.dx / dt : 0;
    this.body.rotation.z = this.tilt + (hover ? this.sway.to(-Math.max(-0.3, Math.min(0.3, speed * 0.02)), dt) : 0) + Math.sin(t * 31) * this.hurt * 0.07 + (this.boss ? Math.sin(t * 1.2) * 0.012 : 0);
    const q = Math.sin(this.squash * 11) * this.squash * 0.28;
    this.body.scale.set(1 + q * 0.6, 1 - q, 1);
    this.aim = damp(this.aim, s.aim, 16, dt);
    if (this.spec.gun) {
      const a = this.aim * Math.PI / 180 - this.tilt, left = Math.cos(a) < 0, at = this.spec.at ?? [0, 0, 0], side = Math.cos(this.yaw) >= 0 ? 1 : -1;
      this.gy = damp(this.gy, left ? Math.PI : 0, 12, dt);
      this.gunG.position.set(at[0] * side - Math.cos(a) * this.kick, at[1] - Math.sin(a) * this.kick, at[2]);
      this.gunG.rotation.set(0, this.gy, left ? Math.PI - a : a);
    }
    const c: Anim = { t, dt: still ? 0 : dt, drive: this.drive, s, aim: this.aim, fire: this.fire, hurt: this.hurt, face: s.face, st: 0 };
    for (const { o, p } of this.parts) p.anim?.(o, c);
    this.arms?.update(t, this.fire);
    if (this.weak) this.weak.uGlow.value = 1 + (0.5 + 0.5 * Math.sin(t * 4)) * 0.9;
    for (const u of this.weak ? [this.u, this.weak] : [this.u]) { u.uFlash.value = Math.max(0, u.uFlash.value - dt * 6); u.uFrost.value = damp(u.uFrost.value, s.frozen ? 1 : 0, 6, dt); u.uDirt.value = damp(u.uDirt.value, s.dirt, 3, dt); }
    this.u.uBelt.value += s.dx * (Math.cos(this.yaw) >= 0 ? 1 : -1) * 1.55;
  }
  dispose(): void { this.mat.dispose(); this.arms?.mesh.dispose(); this.root.removeFromParent(); }
}
/** How large to draw a unit: models are built for the reference radius below. */
const REF: Record<string, number> = { drone: 1.6, ufoling: 2.0, rusher: 1.85, b_digger: 4.5, b_scorp: 4.4, b_kraken: 5.2, b_zepp: 5.4, b_baron: 5 };
export const robotScale = (unit: string): number => (UNITS[unit]?.r ?? 2.2) / (REF[unit] ?? 2.15);
