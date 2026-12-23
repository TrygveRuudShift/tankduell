/** Critter heads, bodies, hats and the painted eyes that give them their expressions. */
import * as THREE from 'three';
import { CRITTER } from '../data/critters.ts';
import { Kit, on, type V3 } from './kit.ts';

export interface EyeSpec { at: V3; r: number; az: number; el: number; side: number }
export interface HeadModel { geo: THREE.BufferGeometry; eyes: EyeSpec[]; top: number; hat: number; hatX: number; mouth: V3; mouthR: number; iris: string; lid: string; pupil: number }

const PINK = '#f7a3ad', WHITE = '#ffffff', INK = '#1d1a22';
const mix = (a: string, b: string, k: number): string => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
const pair = (az: number, el: number, dist: number, r: number): EyeSpec[] => [1, -1].map(s => ({ at: on(az * s, el, dist), r, az: az * s * 0.72, el: el * 0.6, side: s }));

const HEADS: Record<string, (k: Kit, f: string, b: string, a: string) => Omit<HeadModel, 'geo' | 'lid'>> = {
  fox(k, f, b, a) {
    k.ball(1, { c: f, r: 0.75, s: [1.02, 0.94, 1.08] });
    k.both(s => {
      k.ball(0.52, { c: b, r: 0.8, at: on(48 * s, -22, 0.66), s: [0.95, 0.78, 0.9] });
      k.cone(0.34, 0.8, { c: b, r: 0.8, at: [0.12, -0.34, 1.02 * s], rot: [74 * s, 0, 0], s: [0.8, 1, 0.75] });
      k.cone(0.46, 1.05, { c: f, r: 0.75, at: [-0.12, 1.06, 0.58 * s], rot: [15 * s, 0, 8], s: [0.62, 1, 1] });
      k.cone(0.3, 0.72, { c: '#5a3a30', r: 0.8, at: [0.05, 1.0, 0.59 * s], rot: [15 * s, 0, 8], s: [0.5, 1, 0.95] });
      k.cone(0.2, 0.42, { c: a, r: 0.7, at: [-0.165, 1.41, 0.68 * s], rot: [15 * s, 0, 8], s: [0.66, 1, 1.02] });
    });
    k.ball(0.5, { c: b, r: 0.75, at: [0.84, -0.32, 0], s: [1.2, 0.62, 0.82] });
    k.ball(0.44, { c: f, r: 0.75, at: [0.74, -0.13, 0], s: [1.35, 0.52, 0.7] });
    k.ball(0.17, { c: INK, r: 0.15, at: [1.43, -0.17, 0], s: [0.9, 0.85, 1.15] });
    return { eyes: pair(34, 14, 1.0, 0.36), top: 0.86, hat: 1, hatX: -0.06, mouth: [1.08, -0.6, 0], mouthR: 0.24, iris: '#7a4a1e', pupil: 1 };
  },
  penguin(k, f, b, a) {
    k.ball(1.02, { c: f, r: 0.45, s: [1, 0.98, 1.04] });
    k.both(s => {
      k.ball(0.6, { c: b, r: 0.6, at: on(33 * s, 4, 0.53), s: [1, 1.08, 1] });
      k.ball(0.17, { c: '#ffb3b8', r: 0.8, at: on(50 * s, -17, 1.0), s: [0.7, 0.6, 1] });
      k.cone(0.11, 0.42, { c: f, r: 0.5, at: [-0.12 + 0.1 * s, 1.14, 0.03 * s], rot: [10 * s, 0, 26 * s] });
    });
    k.cone(0.13, 0.52, { c: f, r: 0.5, at: [-0.1, 1.18, 0] });
    k.ball(0.62, { c: b, r: 0.6, at: [0.42, -0.36, 0] });
    k.cone(0.34, 0.66, { c: a, r: 0.35, at: [1.2, -0.11, 0], rot: [0, 0, -92], s: [0.62, 1, 1.15] });
    k.cone(0.27, 0.42, { c: mix(a, '#c86010', 0.45), r: 0.4, at: [1.1, -0.25, 0], rot: [0, 0, -100], s: [0.5, 1, 1.1] });
    return { eyes: pair(30, 12, 1.09, 0.34), top: 0.94, hat: 1, hatX: -0.04, mouth: [1.02, -0.36, 0], mouthR: 0.2, iris: '#2b3a5a', pupil: 1.1 };
  },
  bear(k, f, b, a) {
    k.ball(1.08, { c: f, r: 0.85, s: [1, 0.94, 1.08] });
    k.both(s => {
      k.ball(0.38, { c: f, r: 0.85, at: [-0.08, 0.86, 0.72 * s], s: [0.62, 1, 1] });
      k.ball(0.24, { c: b, r: 0.85, at: [0.1, 0.87, 0.74 * s], s: [0.6, 1, 1] });
      k.ball(0.5, { c: f, r: 0.85, at: on(58 * s, -26, 0.66) });
    });
    k.ball(0.54, { c: b, r: 0.8, at: [0.8, -0.3, 0], s: [1, 0.8, 1.08] });
    k.ball(0.22, { c: INK, r: 0.18, at: [1.3, -0.1, 0], s: [0.7, 0.8, 1.35] });
    k.box(0.05, 0.26, 0.05, { c: a, r: 0.6, at: [1.31, -0.34, 0], rot: [0, 0, 8] });
    return { eyes: pair(32, 15, 1.02, 0.32), top: 0.94, hat: 1.06, hatX: -0.05, mouth: [1.12, -0.58, 0], mouthR: 0.24, iris: '#4a2e1c', pupil: 1.15 };
  },
  hare(k, f, b, a) {
    k.ball(0.98, { c: f, r: 0.85, s: [1, 0.96, 1.02] });
    k.both(s => {
      k.ball(0.46, { c: b, r: 0.85, at: on(48 * s, -24, 0.62), s: [1, 0.85, 1] });
      k.ball(0.28, { c: b, r: 0.85, at: [0.86, -0.3, 0.17 * s] });
    });
    // One ear up, one ear folded over.
    k.cap(0.25, 1.2, { c: f, r: 0.85, at: [-0.2, 1.62, -0.4], rot: [-10, 0, 10], s: [0.62, 1, 1] });
    k.cap(0.14, 1.0, { c: a, r: 0.85, at: [-0.08, 1.62, -0.39], rot: [-10, 0, 10], s: [0.5, 1, 1] });
    k.cap(0.25, 0.55, { c: f, r: 0.85, at: [-0.16, 1.28, 0.44], rot: [10, 0, 8], s: [0.62, 1, 1] });
    k.cap(0.14, 0.45, { c: a, r: 0.85, at: [-0.04, 1.28, 0.45], rot: [10, 0, 8], s: [0.5, 1, 1] });
    k.cap(0.25, 0.5, { c: f, r: 0.85, at: [0.14, 1.72, 0.56], rot: [10, 0, -76], s: [0.62, 1, 1] });
    k.ball(0.13, { c: '#e8707e', r: 0.3, at: [1.12, -0.14, 0], s: [0.8, 0.75, 1.15] });
    k.box(0.09, 0.26, 0.14, { c: WHITE, r: 0.3, at: [1.04, -0.58, 0.08] });
    k.box(0.09, 0.26, 0.14, { c: WHITE, r: 0.3, at: [1.04, -0.58, -0.08] });
    return { eyes: pair(36, 12, 0.95, 0.36), top: 0.84, hat: 0.94, hatX: 0.08, mouth: [0.92, -0.6, 0], mouthR: 0.2, iris: '#8a4a5a', pupil: 1.1 };
  },
  owl(k, f, b, a) {
    k.ball(1.06, { c: f, r: 0.9, s: [0.96, 0.96, 1.12] });
    k.both(s => {
      k.ball(0.66, { c: b, r: 0.9, at: on(34 * s, 5, 0.5), s: [1, 1.05, 1] });
      k.torus(0.5, 0.1, { c: mix(b, f, 0.5), r: 0.9, at: on(34 * s, 8, 1.1), rot: [0, 90 - 24 * s, 0] });
      k.cone(0.3, 0.86, { c: mix(f, INK, 0.25), r: 0.9, at: [0.0, 1.02, 0.74 * s], rot: [30 * s, 0, -10], s: [0.7, 1, 1] });
      k.ball(0.1, { c: b, r: 0.9, at: on(18 * s, 58, 1.0) });
      k.ball(0.08, { c: b, r: 0.9, at: on(52 * s, 50, 1.04) });
    });
    k.cone(0.2, 0.52, { c: a, r: 0.35, at: [1.1, -0.2, 0], rot: [0, 0, -142], s: [0.8, 1, 1.1] });
    return { eyes: pair(34, 8, 1.15, 0.45), top: 0.94, hat: 1.02, hatX: -0.06, mouth: [1.0, -0.5, 0], mouthR: 0.17, iris: '#ffc21a', pupil: 0.9 };
  },
  mole(k, f, b, a) {
    k.ball(1.02, { c: f, r: 0.95, s: [1.02, 0.92, 1.04] });
    k.ball(0.56, { c: b, r: 0.9, at: [0.82, -0.26, 0], s: [1.25, 0.7, 0.92] });
    k.ball(0.26, { c: a, r: 0.35, at: [1.5, -0.18, 0], s: [0.95, 0.9, 1.1] });
    k.both(s => {
      k.ball(0.09, { c: mix(a, '#c04060', 0.5), r: 0.4, at: [1.71, -0.16, 0.09 * s] });
      const at = on(35 * s, 15, 1.1);
      k.torus(0.38, 0.065, { c: '#ffd35c', r: 0.25, m: 0.9, at, rot: [0, 90 - 26 * s, 0] });
      k.cap(0.045, 0.6, { c: '#ffd35c', r: 0.25, m: 0.9, at: [0.3, 0.26, 0.98 * s], rot: [0, 0, 90] });
      k.cyl(0.02, 0.012, 0.6, { c: '#d8d0dc', r: 0.6, at: [1.15, -0.34, 0.5 * s], rot: [80 * s, 0, 0] });
      k.cyl(0.02, 0.012, 0.6, { c: '#d8d0dc', r: 0.6, at: [1.08, -0.22, 0.52 * s], rot: [96 * s, 0, 0] });
      k.ball(0.16, { c: b, r: 0.9, at: [-0.15, 0.62, 0.84 * s], s: [0.6, 1, 0.7] });
    });
    k.cap(0.05, 0.34, { c: '#ffd35c', r: 0.25, m: 0.9, at: [1.0, 0.33, 0], rot: [90, 0, 0] });
    return { eyes: pair(35, 15, 0.98, 0.31), top: 0.84, hat: 1, hatX: -0.06, mouth: [1.1, -0.6, 0], mouthR: 0.2, iris: '#2a2230', pupil: 1.25 };
  },
  frog(k, f, b, a) {
    k.ball(1.06, { c: f, r: 0.3, s: [1.02, 0.76, 1.14], at: [0, 0.02, 0] });
    k.ball(1.03, { c: b, r: 0.35, s: [1.05, 0.5, 1.13], at: [0.03, -0.3, 0] });
    k.torus(1.05, 0.035, { c: '#2f6a2a', r: 0.6, at: [0.05, -0.12, 0], rot: [90, 0, -90], s: [1.1, 1.0, 1] }, 180);
    k.both(s => {
      k.ball(0.46, { c: f, r: 0.3, at: [0.26, 0.68, 0.56 * s] });
      k.ball(0.05, { c: '#2f6a2a', r: 0.6, at: [1.02, 0.18, 0.13 * s] });
      k.ball(0.17, { c: mix(f, '#2f6a2a', 0.5), r: 0.35, at: [-0.46, 0.55, 0.36 * s], s: [1, 0.4, 1] });
      k.ball(0.17, { c: '#f7a3ad', r: 0.6, at: on(56 * s, -10, 1.08), s: [0.6, 0.6, 1] });
    });
    k.ball(0.13, { c: mix(f, '#2f6a2a', 0.5), r: 0.35, at: [-0.2, 0.78, 0.02], s: [1, 0.4, 1] });
    return { eyes: [1, -1].map(s => { const o = on(26 * s, 8, 0.4); return { at: [0.26 + o[0], 0.68 + o[1], 0.56 * s + o[2]] as V3, r: 0.37, az: 24 * s, el: 6, side: s }; }), top: 0.8, hat: 0.94, hatX: -0.32, mouth: [1.0, -0.22, 0], mouthR: 0.32, iris: a, pupil: 0.95 };
  },
  hamster(k, f, b, a) {
    k.ball(1.02, { c: f, r: 0.9, s: [1, 0.93, 1.08] });
    k.both(s => {
      k.ball(0.58, { c: b, r: 0.9, at: on(48 * s, -26, 0.68), s: [1, 0.92, 1] });
      k.ball(0.31, { c: f, r: 0.9, at: [-0.16, 0.86, 0.68 * s], s: [0.5, 1, 1] });
      k.ball(0.2, { c: PINK, r: 0.9, at: [-0.03, 0.87, 0.69 * s], s: [0.5, 1, 1] });
      k.ball(0.15, { c: '#ffb3a8', r: 0.8, at: on(58 * s, -16, 1.14), s: [0.6, 0.6, 1] });
    });
    k.ball(0.36, { c: b, r: 0.9, at: [0.82, -0.22, 0], s: [0.9, 0.85, 1.1] });
    k.ball(0.34, { c: a, r: 0.9, at: [0.42, 0.68, 0], s: [1.3, 0.7, 0.75] });
    k.ball(0.115, { c: '#e8707e', r: 0.3, at: [1.14, -0.1, 0], s: [0.8, 0.75, 1.2] });
    k.box(0.08, 0.2, 0.22, { c: WHITE, r: 0.3, at: [1.04, -0.5, 0] });
    return { eyes: pair(36, 13, 1.01, 0.34), top: 0.86, hat: 0.98, hatX: -0.06, mouth: [0.98, -0.55, 0], mouthR: 0.2, iris: '#3a2214', pupil: 1.3 };
  },
  cat(k, f, b, a) {
    k.ball(1, { c: f, r: 0.75, s: [1, 0.9, 1.1] });
    k.both(s => {
      k.cone(0.46, 0.92, { c: f, r: 0.75, at: [-0.04, 0.96, 0.62 * s], rot: [20 * s, 0, 4], s: [0.6, 1, 1] });
      k.cone(0.3, 0.62, { c: PINK, r: 0.8, at: [0.11, 0.9, 0.62 * s], rot: [20 * s, 0, 4], s: [0.5, 1, 0.95] });
      k.ball(0.29, { c: b, r: 0.75, at: [0.86, -0.3, 0.19 * s] });
      k.ball(0.42, { c: b, r: 0.75, at: on(52 * s, -30, 0.64) });
      for (let i = 0; i < 3; i++) k.cyl(0.018, 0.008, 0.95, { c: WHITE, r: 0.5, at: [0.78, -0.2 - i * 0.1, 0.78 * s], rot: [(76 + i * 12) * s, 0, -14] });
      k.box(0.34, 0.07, 0.1, { c: mix(f, INK, 0.5), r: 0.8, at: [0.62, 0.62, 0.2 * s], rot: [0, 0, -42] });
    });
    k.box(0.4, 0.07, 0.1, { c: mix(f, INK, 0.5), r: 0.8, at: [0.62, 0.68, 0], rot: [0, 0, -42] });
    k.ball(0.11, { c: '#f08a98', r: 0.3, at: [1.12, -0.13, 0], s: [0.8, 0.7, 1.2] });
    k.ball(0.22, { c: b, r: 0.75, at: [0.84, -0.52, 0] });
    return { eyes: pair(36, 12, 0.99, 0.37), top: 0.82, hat: 0.98, hatX: -0.05, mouth: [0.98, -0.55, 0], mouthR: 0.18, iris: a, pupil: 0.8 };
  },
  moose(k, f, b, a) {
    k.ball(0.94, { c: f, r: 0.85, s: [1, 0.96, 0.98] });
    k.cap(0.52, 0.7, { c: f, r: 0.85, at: [0.8, -0.3, 0], rot: [0, 0, 62] });
    k.ball(0.62, { c: b, r: 0.8, at: [1.26, -0.5, 0], s: [1, 0.86, 1.1] });
    k.both(s => {
      k.ball(0.1, { c: INK, r: 0.5, at: [1.78, -0.34, 0.24 * s], s: [0.7, 1.1, 0.8] });
      k.ball(0.32, { c: f, r: 0.85, at: [-0.2, 0.34, 1.06 * s], rot: [24 * s, 0, 0], s: [0.5, 0.62, 1.25] });
      k.ball(0.2, { c: b, r: 0.85, at: [-0.1, 0.32, 1.1 * s], rot: [24 * s, 0, 0], s: [0.5, 0.55, 1.3] });
      k.group([-0.12, 0.78, 0.4 * s], [0, -36 * s, 0], [1, 1, s], () => {
        k.cap(0.13, 0.4, { c: a, r: 0.7, at: [0, 0.14, 0.28], rot: [58, 0, 0] });
        k.group([0, 0.24, 0.5], [0, 90, 0], 1, () => {
          k.ext([[0, -0.05], [-0.35, -0.02], [-0.72, 0.18], [-1.1, 0.24], [-1.02, 0.42], [-1.28, 0.72], [-1.02, 0.7], [-1.02, 1.12], [-0.78, 0.86], [-0.62, 1.26], [-0.48, 0.84], [-0.22, 1.02], [-0.22, 0.62], [0.06, 0.38]], 0.2, 0.07, { c: a, r: 0.7 });
        });
      });
    });
    k.cone(0.16, 0.5, { c: mix(f, INK, 0.3), r: 0.9, at: [0.66, -0.98, 0], rot: [180, 0, 0] });
    k.ball(0.3, { c: mix(f, INK, 0.25), r: 0.9, at: [0.32, 0.78, 0], s: [1.1, 0.7, 0.8] });
    return { eyes: pair(40, 24, 0.9, 0.32), top: 0.84, hat: 0.9, hatX: 0.02, mouth: [1.22, -0.98, 0], mouthR: 0.24, iris: '#4a2e1c', pupil: 1.1 };
  },
};

const headCache = new Map<string, HeadModel>();
export function headModel(id: string): HeadModel {
  let h = headCache.get(id);
  if (!h) {
    const c = CRITTER[id].colors, k = new Kit();
    const o = HEADS[id](k, c.fur, c.belly, c.accent);
    h = { ...o, geo: k.bake(), lid: mix(c.fur, id === 'penguin' ? '#ffffff' : INK, id === 'penguin' ? 0.08 : 0.14) };
    headCache.set(id, h);
  }
  return h;
}

const bodyCache = new Map<string, THREE.BufferGeometry>();
/** Shoulders, belly and a team-coloured bandana. Origin is the neck. */
export function bodyModel(id: string): THREE.BufferGeometry {
  let g = bodyCache.get(id);
  if (!g) {
    const c = CRITTER[id].colors, k = new Kit();
    const wide = id === 'bear' || id === 'moose' ? 1.12 : id === 'hare' ? 0.9 : 1;
    k.ball(0.86, { c: c.fur, r: 0.85, at: [-0.02, -0.72, 0], s: [0.92 * wide, 1, 1.02 * wide] });
    k.ball(0.72, { c: c.belly, r: 0.85, at: [0.2, -0.76, 0], s: [0.92 * wide, 0.95, 0.9 * wide] });
    k.torus(0.6 * wide, 0.19, { c: '#ffffff', r: 0.8, paint: 0.6, at: [0, -0.14, 0], rot: [90, 0, 0], s: [1, 1, 0.8] });
    k.group([-0.62 * wide, -0.16, 0.1], [0, 0, 0], 1, () => {
      k.ball(0.17, { c: '#ffffff', r: 0.8, paint: 0.6 });
      k.cone(0.2, 0.62, { c: '#ffffff', r: 0.8, paint: 0.6, at: [-0.28, -0.1, 0.12], rot: [20, 0, 62], s: [1, 1, 0.4] });
      k.cone(0.2, 0.6, { c: '#ffffff', r: 0.8, paint: 0.6, at: [-0.2, -0.28, -0.06], rot: [-16, 0, 30], s: [1, 1, 0.4] });
    });
    g = k.bake();
    bodyCache.set(id, g);
  }
  return g;
}
const pawCache = new Map<string, THREE.BufferGeometry>();
/** One paw. Origin is the paw itself. */
export function pawModel(id: string): THREE.BufferGeometry {
  let g = pawCache.get(id);
  if (!g) {
    const c = CRITTER[id].colors, k = new Kit(0.8);
    const col = id === 'mole' ? c.accent : id === 'penguin' ? c.fur : c.fur, big = id === 'mole' ? 1.35 : id === 'bear' ? 1.2 : 1;
    k.cap(0.2 * big, 0.3, { c: id === 'mole' ? c.fur : col, r: 0.85, at: [-0.16, -0.18, 0], rot: [0, 0, -42] });
    k.ball(0.27 * big, { c: col, r: 0.8, s: id === 'penguin' ? [1.2, 0.6, 1] : [1.05, 0.85, 1] });
    if (id === 'mole') for (const z of [-0.18, 0, 0.18]) k.cone(0.07, 0.24, { c: '#fff4e0', r: 0.4, at: [0.36, -0.04, z], rot: [0, 0, -100] });
    g = k.bake();
    pawCache.set(id, g);
  }
  return g;
}

// ------------------------------------------------------------------ hats
export interface HatDef { id: string; name: string; price: number }
export const HATS: HatDef[] = [
  { id: 'none', name: 'Bare Headed', price: 0 }, { id: 'helmet', name: 'Tin Helmet', price: 0 }, { id: 'beanie', name: 'Granny Knit', price: 50 }, { id: 'party', name: 'Birthday Cone', price: 50 },
  { id: 'cone', name: 'Borrowed Cone', price: 70 }, { id: 'cowboy', name: 'High Noon', price: 90 }, { id: 'chef', name: 'Head Chef', price: 90 }, { id: 'phones', name: 'Loud Music', price: 100 },
  { id: 'propeller', name: 'Spin Cycle', price: 120 }, { id: 'tophat', name: 'Old Money', price: 140 }, { id: 'pirate', name: 'Arr Class', price: 150 }, { id: 'viking', name: 'Horned Help', price: 160 },
  { id: 'santa', name: 'Off Season', price: 160 }, { id: 'wizard', name: 'Grand Vizier', price: 200 }, { id: 'flower', name: 'Pot Plant', price: 120 }, { id: 'halo', name: 'Allegedly', price: 280 }, { id: 'crown', name: 'Heavy Head', price: 400 },
];
const HAT: Record<string, (k: Kit) => void> = {
  helmet(k) {
    k.dome(0.98, { c: '#6c7a4e', r: 0.55, m: 0.2, at: [0, -0.32, 0], s: [1, 0.86, 1.04] });
    k.torus(0.97, 0.075, { c: '#59663f', r: 0.55, m: 0.2, at: [0, -0.3, 0], rot: [90, 0, 0], s: [1, 1.04, 1] });
    k.drum(0.2, 0.06, { c: '#ffffff', r: 0.5, paint: 0.6, at: [0.68, 0.2, 0.42], rot: [40, 0, -44] });
    k.both(s => { k.ball(0.06, { c: '#c9c2a4', r: 0.3, m: 0.8, at: [0.2, -0.12, 0.98 * s] }); });
  },
  beanie(k) {
    k.dome(0.96, { c: '#ffffff', r: 1, paint: 0.6, at: [0, -0.3, 0], s: [1, 0.98, 1.06] });
    k.torus(0.93, 0.16, { c: '#fff3df', r: 1, at: [0, -0.24, 0], rot: [90, 0, 0], s: [1, 1.06, 1] });
    for (let i = 0; i < 9; i++) k.ball(0.17, { c: '#fff3df', r: 1, at: [Math.cos(i * 2.4) * 0.13, 0.72 + (i % 3) * 0.08, Math.sin(i * 2.4) * 0.13] });
  },
  party(k) {
    k.group([0, -0.06, 0], [0, 0, 8], 1, () => {
      k.cone(0.52, 1.25, { c: '#ffffff', r: 0.45, paint: 0.6, at: [0, 0.55, 0] });
      for (let i = 0; i < 9; i++) { const y = 0.12 + (i % 3) * 0.32, r = 0.52 * (1 - (y + 0.07) / 1.25) + 0.02, a = i * 2.1; k.ball(0.075, { c: ['#ffe14d', '#ffffff', '#43c6b8'][i % 3], r: 0.4, at: [Math.cos(a) * r, y, Math.sin(a) * r] }); }
      for (let i = 0; i < 7; i++) k.ball(0.12, { c: '#ffe14d', r: 0.9, at: [Math.cos(i * 0.9) * 0.1, 1.18 + (i % 2) * 0.09, Math.sin(i * 0.9) * 0.1] });
    });
  },
  cone(k) {
    k.box(1.15, 0.12, 1.15, { c: '#ff6a1f', r: 0.6, at: [0, 0.02, 0] });
    k.cyl(0.44, 0.12, 1.15, { c: '#ff6a1f', r: 0.55, at: [0, 0.62, 0] });
    k.cyl(0.36, 0.27, 0.26, { c: '#ffffff', r: 0.4, at: [0, 0.5, 0], s: 1.03 });
    k.cyl(0.24, 0.17, 0.2, { c: '#ffffff', r: 0.4, at: [0, 0.88, 0], s: 1.04 });
  },
  cowboy(k) {
    k.lathe([[0, 0.02], [0.62, 0], [1.0, 0.06], [1.24, 0.22], [1.26, 0.27], [1.0, 0.13], [0.6, 0.08]], { c: '#a8693a', r: 0.8, s: [1.12, 1, 0.92] });
    k.lathe([[0.6, 0.0], [0.6, 0.45], [0.5, 0.72], [0.3, 0.78], [0, 0.64]], { c: '#a8693a', r: 0.8, s: [1.1, 1, 0.86] });
    k.torus(0.605, 0.07, { c: '#5e3518', r: 0.6, at: [0, 0.14, 0], rot: [90, 0, 0], s: [1.1, 0.86, 1] });
    k.drum(0.12, 0.05, { c: '#ffd35c', r: 0.2, m: 1, at: [0.5, 0.18, 0.36], rot: [50, 0, -40] });
  },
  chef(k) {
    k.cyl(0.62, 0.66, 0.5, { c: '#ffffff', r: 0.9, at: [0, 0.18, 0] });
    for (let i = 0; i < 6; i++) k.ball(0.42, { c: '#ffffff', r: 0.95, at: [Math.cos(i * 1.047) * 0.42, 0.72 + (i % 2) * 0.08, Math.sin(i * 1.047) * 0.42] });
    k.ball(0.5, { c: '#ffffff', r: 0.95, at: [0, 0.95, 0] });
  },
  phones(k) {
    k.torus(1.06, 0.09, { c: '#2b2f3a', r: 0.35, at: [0, -0.76, 0], rot: [0, 90, 0] }, 180);
    k.both(s => {
      k.drum(0.36, 0.3, { c: '#2b2f3a', r: 0.35, at: [0, -0.76, 1.08 * s], rot: [90, 0, 0] });
      k.drum(0.26, 0.1, { c: '#ffffff', r: 0.3, paint: 0.6, at: [0, -0.76, 1.26 * s], rot: [90, 0, 0] });
      k.torus(0.27, 0.035, { c: '#9ff6ff', r: 0.3, e: 0.8, at: [0, -0.76, 1.24 * s] });
    });
  },
  propeller(k) {
    k.dome(0.93, { c: '#ffd23e', r: 0.7, at: [0, -0.3, 0], s: [1, 0.88, 1.06] });
    for (let i = 0; i < 3; i++) k.add(new THREE.SphereGeometry(0.945, 10, 10, i * 2.094, 1.047, 0, Math.PI / 2), { c: '#e8413a', r: 0.7, at: [0, -0.3, 0], s: [1, 0.88, 1.06] });
    k.box(0.8, 0.07, 0.9, { c: '#3b82f6', r: 0.6, at: [0.86, -0.28, 0], rot: [0, 0, -8] });
    k.cyl(0.045, 0.045, 0.32, { c: '#cfd6e2', r: 0.3, m: 0.8, at: [0, 0.6, 0] });
  },
  tophat(k) {
    k.drum(0.92, 0.09, { c: '#23222c', r: 0.35, at: [0, 0.04, 0], round: 0.04 });
    k.lathe([[0.58, 0.05], [0.55, 0.5], [0.62, 1.02], [0.58, 1.06], [0, 1.06]], { c: '#23222c', r: 0.35 });
    k.cyl(0.585, 0.57, 0.24, { c: '#ffffff', r: 0.5, paint: 0.6, at: [0, 0.22, 0], s: 1.01 });
  },
  pirate(k) {
    k.ext([[-1.15, 0.12], [-0.72, 0.52], [-0.3, 0.86], [0, 0.94], [0.3, 0.86], [0.72, 0.52], [1.15, 0.12], [0.6, -0.12], [0, -0.18], [-0.6, -0.12]], 0.34, 0.1, { c: '#262331', r: 0.7, at: [0.34, 0.06, 0], rot: [0, 90, 0] });
    k.ball(0.72, { c: '#262331', r: 0.7, at: [-0.08, 0.02, 0], s: [1, 0.72, 1.1] });
    k.ball(0.17, { c: '#ffffff', r: 0.5, at: [0.54, 0.4, 0], s: [0.5, 1, 1] });
    k.box(0.06, 0.08, 0.6, { c: '#ffffff', r: 0.5, at: [0.54, 0.14, 0], rot: [24, 0, 0] });
    k.box(0.06, 0.08, 0.6, { c: '#ffffff', r: 0.5, at: [0.54, 0.14, 0], rot: [-24, 0, 0] });
  },
  viking(k) {
    k.dome(0.96, { c: '#aeb6c4', r: 0.32, m: 0.85, at: [0, -0.3, 0], s: [1, 0.92, 1.05] });
    k.torus(0.95, 0.09, { c: '#c98f3c', r: 0.35, m: 0.8, at: [0, -0.26, 0], rot: [90, 0, 0], s: [1, 1.05, 1] });
    k.torus(0.95, 0.07, { c: '#c98f3c', r: 0.35, m: 0.8, at: [0, -0.26, 0], s: [1, 0.92, 1] }, 180);
    k.both(s => { k.tube([[0, 0.0, 0.92 * s], [0, 0.02, 1.32 * s], [0, 0.34, 1.62 * s], [0, 0.82, 1.6 * s]], 0.15, { c: '#fff1d6', r: 0.5 }); k.cone(0.15, 0.34, { c: '#e8d2a4', r: 0.5, at: [0, 0.96, 1.57 * s], rot: [-8 * s, 0, 0] }); });
  },
  santa(k) {
    k.dome(0.86, { c: '#e0322f', r: 0.9, at: [0, -0.16, 0], s: [1, 0.8, 1.04] });
    k.tube([[-0.1, 0.35, 0], [-0.35, 0.72, 0.1], [-0.86, 0.82, 0.22], [-1.22, 0.42, 0.34]], 0.3, { c: '#e0322f', r: 0.9 });
    k.torus(0.86, 0.18, { c: '#ffffff', r: 1, at: [0, -0.14, 0], rot: [90, 0, 0], s: [1, 1.05, 1] });
    k.ball(0.28, { c: '#ffffff', r: 1, at: [-1.26, 0.24, 0.36] });
  },
  wizard(k) {
    k.lathe([[0, 0.02], [0.7, 0], [1.2, 0.1], [1.22, 0.14], [0.7, 0.1]], { c: '#4a3aa8', r: 0.8 });
    k.tube([[0, 0, 0], [0.02, 0.5, 0], [-0.08, 0.95, 0], [-0.36, 1.34, 0]], 0.02, { c: '#4a3aa8', r: 0.8 });
    k.cyl(0.66, 0.36, 0.7, { c: '#4a3aa8', r: 0.8, at: [0, 0.36, 0] });
    k.cyl(0.37, 0.18, 0.5, { c: '#4a3aa8', r: 0.8, at: [-0.05, 0.9, 0], rot: [0, 0, 12] });
    k.cone(0.19, 0.5, { c: '#4a3aa8', r: 0.8, at: [-0.24, 1.26, 0], rot: [0, 0, 36] });
    k.torus(0.62, 0.075, { c: '#ffd35c', r: 0.3, m: 0.7, at: [0, 0.12, 0], rot: [90, 0, 0] });
    for (const [x, y, z] of [[0.5, 0.42, 0.28], [0.3, 0.75, 0.32], [0.42, 0.62, -0.2], [0.02, 1.02, 0.26]] as V3[]) k.ball(0.075, { c: '#ffe58a', r: 0.3, e: 0.5, at: [x, y, z] });
  },
  flower(k) {
    k.cyl(0.42, 0.55, 0.5, { c: '#c4643a', r: 0.8, at: [0, 0.22, 0] });
    k.torus(0.55, 0.08, { c: '#c4643a', r: 0.8, at: [0, 0.46, 0], rot: [90, 0, 0] });
    k.drum(0.5, 0.06, { c: '#4a2f20', r: 1, at: [0, 0.46, 0] });
    k.cyl(0.05, 0.05, 0.6, { c: '#4caf3f', r: 0.7, at: [0, 0.78, 0] });
    k.ball(0.18, { c: '#4caf3f', r: 0.7, at: [0.2, 0.7, 0.1], s: [1.2, 0.3, 0.7] });
    for (let i = 0; i < 7; i++) k.ball(0.17, { c: '#ff8fc0', r: 0.6, at: [0.03, 1.14 + Math.sin(i * 0.8976) * 0.25, Math.cos(i * 0.8976) * 0.25], s: [0.5, 1, 1] });
    k.ball(0.16, { c: '#ffd23e', r: 0.6, at: [0.08, 1.14, 0], s: [0.7, 1, 1] });
  },
  halo(k) { k.torus(0.66, 0.085, { c: '#ffe58a', r: 0.2, e: 0.95, at: [0, 0.6, 0], rot: [78, 0, 0] }); },
  crown(k) {
    k.cyl(0.6, 0.66, 0.3, { c: '#ffc933', r: 0.18, m: 1, at: [0, 0.12, 0] });
    for (let i = 0; i < 6; i++) { const a = i * 1.0472, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62; k.cone(0.2, 0.52, { c: '#ffc933', r: 0.18, m: 1, at: [x, 0.46, z] }); k.ball(0.09, { c: ['#ff4d6a', '#4db8ff', '#6be36b'][i % 3], r: 0.1, e: 0.15, at: [x * 1.02, 0.74, z * 1.02] }); k.ball(0.08, { c: ['#4db8ff', '#6be36b', '#ff4d6a'][i % 3], r: 0.1, e: 0.15, at: [Math.cos(a + 0.52) * 0.66, 0.12, Math.sin(a + 0.52) * 0.66] }); }
    k.ball(0.5, { c: '#b3202e', r: 0.9, at: [0, 0.16, 0], s: [1.05, 0.7, 1.05] });
  },
};
const hatCache = new Map<string, THREE.BufferGeometry>();
export function hatModel(id: string): THREE.BufferGeometry | null {
  if (!HAT[id]) return null;
  let g = hatCache.get(id);
  if (!g) { const k = new Kit(); HAT[id](k); g = k.bake(); hatCache.set(id, g); }
  return g;
}

// ------------------------------------------------------------------ eyes
export type Mood = 'calm' | 'angry' | 'worry' | 'happy' | 'dizzy' | 'ko' | 'smug' | 'shock' | 'sleep';
export interface EyeU { [k: string]: THREE.IUniform; uLook: { value: THREE.Vector2 }; uLid: { value: number }; uLow: { value: number }; uTilt: { value: number }; uPup: { value: number }; uMode: { value: number }; uIris: { value: THREE.Color }; uFur: { value: THREE.Color }; uTime: { value: number }; uLit: { value: THREE.Color } }

const EYE_FS = /* glsl */`
uniform vec2 uLook; uniform float uLid,uLow,uTilt,uPup,uTime; uniform int uMode; uniform vec3 uIris,uFur,uLit; varying vec2 vE; varying float vS; varying vec3 vN;
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
void main(){ vec2 p=vE; vec3 c=vec3(.98); float aa=fwidth(p.x)*1.2+.01; vec3 ink=vec3(.012,.01,.018);
  if(uMode==1){ float d=min(seg(p,vec2(-.5),vec2(.5)),seg(p,vec2(-.5,.5),vec2(.5,-.5))); c=mix(c,ink,smoothstep(.17+aa,.17-aa,d)); }
  else if(uMode==2){ float r=length(p),a=atan(p.y,p.x); float s=abs(fract(r*2.1-a/6.283+uTime*1.6)-.5); c=mix(ink,c,smoothstep(.17-aa,.17+aa,s)); }
  else if(uMode==3){ float d=abs(length(p-vec2(0.,-.42))-.62); d=p.y<-.1?9.:d; c=mix(uFur,ink,smoothstep(.13+aa,.13-aa,d)); }
  else {
    vec2 q=p-uLook*vec2(.36,.34); float d=length(q); float ir=.64*uPup,pu=.42*uPup;
    vec3 ic=uIris*(.75+.6*smoothstep(-ir,ir,-q.y)); c=mix(c,ic,smoothstep(ir+aa,ir-aa,d)); c=mix(c,uIris*.25,smoothstep(ir+aa,ir-aa,d)*smoothstep(ir-.13,ir-.02,d));
    c=mix(c,ink,smoothstep(pu+aa,pu-aa,d)); c=mix(c,vec3(1.35),smoothstep(.17+aa,.17-aa,length(q-vec2(-.17,.22)*uPup))); c=mix(c,vec3(1.1),smoothstep(.085+aa,.085-aa,length(q-vec2(.17,-.18)*uPup)));
    float up=mix(1.25,-.12,uLid)+p.x*vS*uTilt-.18*p.x*p.x; float lo=-1.25+uLow*.95+.2*p.x*p.x;
    c=mix(c,c*.55,smoothstep(.26,.0,up-p.y)*.55); float l=smoothstep(-aa,aa,p.y-up); c=mix(c,ink,smoothstep(.1+aa,.1-aa,abs(p.y-up))*step(.02,uLid)); c=mix(c,uFur,l*(1.-smoothstep(.1+aa,.1-aa,abs(p.y-up)))); c=mix(c,uFur,smoothstep(aa,-aa,p.y-lo));
  }
  c*=uLit*(.8+.26*clamp(vN.y*.6+.6,0.,1.)); gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const EYE_VS = /* glsl */`attribute vec3 aE; varying vec2 vE; varying float vS; varying vec3 vN; void main(){ vE=aE.xy; vS=aE.z; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

export const LIT = { value: new THREE.Color(1, 1, 1) };
export function eyeMesh(h: Pick<HeadModel, 'eyes' | 'iris' | 'lid' | 'pupil'>): { mesh: THREE.Mesh; u: EyeU } {
  const pos: number[] = [], nor: number[] = [], ae: number[] = [], idx: number[] = [];
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), n = new THREE.Vector3();
  for (const e of h.eyes) {
    const g = new THREE.SphereGeometry(e.r, 20, 14), P = g.attributes.position, N = g.attributes.normal, base = pos.length / 3;
    // Build facing +z, then turn towards azimuth and elevation. +x on the eye runs towards the viewer's side.
    q.setFromEuler(new THREE.Euler(-e.el * Math.PI / 180, (90 - e.az) * Math.PI / 180, 0, 'YXZ'));
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
      const front = v.z > -0.02 * e.r;
      ae.push(front ? -v.x / e.r : 9, v.y / e.r, e.side);
      v.z *= 0.62; n.z /= 0.62; n.normalize();
      v.applyQuaternion(q).add(new THREE.Vector3(...e.at)); n.applyQuaternion(q);
      pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z);
    }
    for (let i = 0; i < g.index!.count; i++) idx.push(base + g.index!.getX(i));
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(ae, 3)); g.setIndex(idx);
  const u: EyeU = { uLook: { value: new THREE.Vector2() }, uLid: { value: 0.1 }, uLow: { value: 0 }, uTilt: { value: 0 }, uPup: { value: h.pupil }, uMode: { value: 0 }, uIris: { value: new THREE.Color(h.iris) }, uFur: { value: new THREE.Color(h.lid) }, uTime: { value: 0 }, uLit: LIT };
  return { mesh: new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: EYE_VS, fragmentShader: EYE_FS })), u };
}
