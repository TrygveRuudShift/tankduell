/** Seeded map generation: builds a float distance field from simple shapes, then quantises it into a Terrain. */
import { clamp, lerp, smooth, sstep } from '../core/dmath.ts';
import { fbm1, fbm2, noise1, noise2, Rng } from '../core/rng.ts';
import { CELL, INV_CELL, ISO, MAT, SDF_SCALE, Terrain } from './terrain.ts';
import type { MapSpec } from './types.ts';

class Builder {
  t: Terrain;
  d: Float32Array;
  nx: number;
  ny: number;
  spec: MapSpec;
  seed: number;
  rng: Rng;
  constructor(spec: MapSpec, seed: number) {
    this.spec = spec;
    this.seed = seed;
    this.rng = new Rng(seed ^ 0x5bd1e995);
    this.t = new Terrain(spec.w, spec.h);
    this.nx = this.t.nx;
    this.ny = this.t.ny;
    this.d = new Float32Array(this.nx * this.ny).fill(-99);
  }
  each(fn: (x: number, y: number, i: number) => void, x0 = 0, y0 = 0, x1 = this.spec.w, y1 = this.spec.h): void {
    const ix0 = Math.max(0, Math.floor(x0 * INV_CELL)), ix1 = Math.min(this.nx - 1, Math.ceil(x1 * INV_CELL));
    const iy0 = Math.max(0, Math.floor(y0 * INV_CELL)), iy1 = Math.min(this.ny - 1, Math.ceil(y1 * INV_CELL));
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) fn(ix * CELL, iy * CELL, iy * this.nx + ix);
  }
  add(i: number, sd: number, mat = -1): void {
    if (sd > this.d[i]) { this.d[i] = sd; if (mat >= 0 && sd > -0.6) this.t.mat[i] = mat; }
  }
  sub(i: number, sd: number): void { if (-sd < this.d[i]) this.d[i] = -sd; }

  /** Ground under a height function. */
  heights(fn: (x: number) => number): void {
    const h: number[] = [];
    for (let ix = 0; ix < this.nx; ix++) h.push(fn(ix * CELL));
    for (let ix = 0; ix < this.nx; ix++) {
      const slope = (h[Math.min(this.nx - 1, ix + 1)] - h[Math.max(0, ix - 1)]) / (2 * CELL);
      const k = 1 / Math.sqrt(1 + slope * slope);
      for (let iy = 0; iy < this.ny; iy++) this.add(iy * this.nx + ix, (h[ix] - iy * CELL) * k);
    }
  }
  box(cx: number, cy: number, w: number, h: number, r = 0.6, mat = -1): void {
    const hw = w / 2 - r, hh = h / 2 - r;
    this.each((x, y, i) => {
      const qx = Math.abs(x - cx) - hw, qy = Math.abs(y - cy) - hh;
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
      this.add(i, r - (Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0)), mat);
    }, cx - w / 2 - 4, cy - h / 2 - 4, cx + w / 2 + 4, cy + h / 2 + 4);
  }
  cutBox(cx: number, cy: number, w: number, h: number, r = 0.8): void {
    const hw = w / 2 - r, hh = h / 2 - r;
    this.each((x, y, i) => {
      const qx = Math.abs(x - cx) - hw, qy = Math.abs(y - cy) - hh;
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
      this.sub(i, r - (Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0)));
    }, cx - w / 2 - 4, cy - h / 2 - 4, cx + w / 2 + 4, cy + h / 2 + 4);
  }
  disc(cx: number, cy: number, r: number, mat = -1): void {
    this.each((x, y, i) => this.add(i, r - Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)), mat), cx - r - 4, cy - r - 4, cx + r + 4, cy + r + 4);
  }
  cutDisc(cx: number, cy: number, r: number): void {
    this.each((x, y, i) => this.sub(i, r - Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy))), cx - r - 4, cy - r - 4, cx + r + 4, cy + r + 4);
  }
  beam(x0: number, y0: number, x1: number, y1: number, r: number, mat = -1): void {
    const ex = x1 - x0, ey = y1 - y0, ll = ex * ex + ey * ey || 1;
    this.each((x, y, i) => {
      const t = clamp(((x - x0) * ex + (y - y0) * ey) / ll, 0, 1);
      const dx = x - x0 - ex * t, dy = y - y0 - ey * t;
      this.add(i, r - Math.sqrt(dx * dx + dy * dy), mat);
    }, Math.min(x0, x1) - r - 4, Math.min(y0, y1) - r - 4, Math.max(x0, x1) + r + 4, Math.max(y0, y1) + r + 4);
  }
  /** Floating island: flat-ish top, ragged tapering underside. */
  island(cx: number, top: number, halfW: number, depth: number): void {
    const s = this.seed + Math.round(cx * 7);
    this.each((x, y, i) => {
      const u = (x - cx) / halfW;
      const edge = 1 - u * u;
      if (edge <= -0.6) return;
      const bump = (noise1(x / 9, s) - 0.5) * 5 + (noise1(x / 3.4, s + 9) - 0.5) * 1.6;
      const roof = top + bump * clamp(edge * 1.4, 0, 1);
      const under = top - depth * smooth(clamp(edge, 0, 1)) * (0.75 + 0.5 * noise1(x / 5, s + 5)) - 1.2;
      const side = edge * halfW * 0.5;
      this.add(i, Math.min((roof - y) * 0.9, (y - under) * 0.6, side));
    }, cx - halfW - 3, top - depth - 8, cx + halfW + 3, top + 8);
  }
  /** Winding tunnel. */
  worm(x: number, y: number, ang: number, len: number, r: number): void {
    let px = x, py = y, a = ang;
    const s = this.rng.int(0, 99999);
    for (let i = 0; i < len; i++) {
      this.cutDisc(px, py, r * (0.8 + 0.5 * noise1(i * 0.35, s)));
      a += (noise1(i * 0.4, s + 7) - 0.5) * 0.9;
      // Rational approximation keeps this free of trig: direction from the half-angle tangent.
      const t = clamp(a, -1.4, 1.4) * 0.5;
      const q = 1 + t * t;
      px += ((1 - t * t) / q) * r * 0.9 * (ang >= 0 && ang < 10 ? 1 : 1);
      py += ((2 * t) / q) * r * 0.9;
    }
  }
}

/** Fades the land into the sea at both ends. */
function shore(x: number, w: number, beach: number): number {
  return sstep(0, beach, x) * sstep(0, beach, w - x);
}

function shape(b: Builder): void {
  const { spec, seed, rng } = b;
  const W = spec.w, H = spec.h, sea = spec.water;
  const n = (x: number, scale: number, k: number, oct = 4) => clamp((fbm1(x / scale, seed + k, oct) - 0.24) / 0.52, 0, 1);
  const land = (fn: (x: number) => number, beach = 12) => b.heights(x => lerp(-8, fn(x), shore(x, W, beach)));

  switch (spec.type) {
    case 'hills':
      land(x => sea + 7 + n(x, 46, 1) * H * 0.36 + (noise1(x / 7, seed + 2) - 0.5) * 2.4);
      if (rng.chance(0.55)) b.island(W * rng.range(0.38, 0.62), sea + H * rng.range(0.5, 0.58), rng.range(12, 20), 9);
      break;
    case 'valley':
      land(x => {
        const u = Math.abs(x / W - 0.5) * 2;
        return sea + lerp(4, H * 0.42, smooth(clamp((u - 0.18) / 0.6, 0, 1))) + n(x, 34, 3) * H * 0.16;
      });
      b.island(W * 0.5, sea + H * rng.range(0.3, 0.42), rng.range(14, 22), 10);
      break;
    case 'peak':
      land(x => {
        const u = Math.abs(x / W - 0.5) * 2;
        return sea + 8 + n(x, 30, 5) * H * 0.2 + H * 0.46 * smooth(clamp(1 - u * 1.9, 0, 1)) + (noise1(x / 5, seed) - 0.5) * 3 * (1 - u);
      });
      break;
    case 'mesa':
      land(x => {
        const v = n(x, 38, 7, 3) * 4.2;
        const i = Math.floor(v), f = v - i;
        return sea + 6 + (i + smooth(clamp((f - 0.78) / 0.2, 0, 1))) * H * 0.105 + (noise1(x / 6, seed + 3) - 0.5) * 1.4;
      }, 7);
      break;
    case 'arches': {
      land(x => sea + 6 + n(x, 44, 9) * H * 0.22);
      const count = Math.max(2, Math.round(W / 85));
      for (let i = 0; i < count; i++) {
        const cx = W * ((i + 0.5 + rng.range(-0.12, 0.12)) / count), y = sea + H * rng.range(0.3, 0.42), hw = rng.range(15, 22);
        b.beam(cx - hw, y - 12, cx - hw * 0.55, y + 3, rng.range(4, 5.5));
        b.beam(cx + hw, y - 12, cx + hw * 0.55, y + 3, rng.range(4, 5.5));
        b.beam(cx - hw * 0.65, y + 4, cx + hw * 0.65, y + 4, rng.range(4.4, 5.6));
      }
      break;
    }
    case 'islands': {
      const count = clamp(Math.round(W / 62), 3, 5);
      for (let i = 0; i < count; i++) {
        const cx = W * ((i + 0.5) / count) + rng.range(-3, 3);
        const hw = (W / count) * rng.range(0.36, 0.44);
        const top = sea + rng.range(10, H * 0.3);
        b.each((x, y, k) => {
          const u = (x - cx) / hw;
          const e = 1 - u * u;
          const roof = top + (n(x, 22, 20 + i) - 0.5) * 12 * clamp(e * 1.5, 0, 1);
          b.add(k, Math.min((roof - y) * 0.85, e * hw * 0.42 + (y < sea ? 2 : 0)));
        }, cx - hw - 4, 0, cx + hw + 4, H);
      }
      if (rng.chance(0.7)) b.island(W * rng.range(0.42, 0.58), sea + H * 0.52, rng.range(11, 16), 8);
      break;
    }
    case 'sky': {
      const rows = 3;
      for (let r = 0; r < rows; r++) {
        const count = 3 + (r & 1);
        for (let i = 0; i < count; i++) {
          const cx = W * ((i + 0.5 + (r & 1 ? 0 : rng.range(-0.1, 0.1))) / count) + rng.range(-5, 5);
          b.island(cx, sea + 14 + r * H * 0.2 + rng.range(-3, 3), rng.range(14, 23) - r * 1.5, rng.range(9, 15));
        }
      }
      break;
    }
    case 'cavern': {
      b.heights(x => lerp(-8, H * 0.84 + (n(x, 30, 31) - 0.5) * 12, shore(x, W, 9)));
      b.each((x, y, i) => {
        const v = fbm2(x / 30, y / 22, seed + 41, 3);
        const band = 1 - Math.abs(y - (sea + H * 0.36)) / (H * 0.42);
        b.sub(i, (v - 0.6 + band * 0.22) * 46);
      });
      for (let i = 0; i < 4; i++) {
        const cx = W * ((i + 0.5) / 4) + rng.range(-9, 9);
        b.cutBox(cx, H * 0.78, rng.range(15, 22), H * 0.55, 6);
      }
      b.each((x, y, i) => { if (y < sea + 5 + noise1(x / 8, seed) * 5) b.add(i, (sea + 5 + noise1(x / 8, seed) * 5 - y) * 0.9 * (shore(x, W, 9) > 0.7 ? 1 : -1)); });
      break;
    }
    case 'arena':
      land(x => {
        const u = Math.abs(x / W - 0.5) * 2;
        return sea + 12 + smooth(clamp((u - 0.72) / 0.2, 0, 1)) * H * 0.2 + (noise1(x / 14, seed) - 0.5) * 1.6;
      }, 7);
      break;
    case 'flat':
      land(x => sea + 12 + (n(x, 60, 77) - 0.5) * 7, 7);
      break;
    case 'towers': {
      land(x => sea + 3 + n(x, 26, 13) * 7, 8);
      let x = 13;
      while (x < W - 11) {
        const hw = rng.range(6, 10), top = sea + rng.range(H * 0.16, H * 0.52);
        b.box(x + hw * 0.5, top / 2, hw * 2, top, 1.6);
        if (rng.chance(0.4)) b.box(x + hw * 0.5, top - 2, hw * 2 + 5, 4, 1.4);
        x += hw * 2 + rng.range(6, 13);
      }
      break;
    }
    case 'bridge': {
      land(x => {
        const u = Math.abs(x / W - 0.5) * 2;
        return u < 0.3 ? -6 : sea + H * 0.27 * smooth((u - 0.3) / 0.07) + 4 + (n(x, 28, 15) - 0.4) * 15 * smooth((u - 0.38) / 0.3);
      });
      const y = sea + H * 0.27 + 2.6;
      b.beam(W * 0.33, y, W * 0.67, y, 1.5, MAT.WOOD);
      for (let i = 1; i < 6; i++) { const x = W * lerp(0.35, 0.65, i / 6); b.beam(x, 0, x, y, 1.1, MAT.WOOD); }
      break;
    }
    case 'fortress':
      land(x => sea + 8 + n(x, 48, 17) * H * 0.15);
      for (const side of [0.2, 0.8]) {
        const cx = W * side, y = sea + 8 + n(cx, 48, 17) * H * 0.15;
        b.box(cx, y + 5, 34, 14, 1, MAT.BRICK);
        b.cutBox(cx, y + 6.5, 22, 8, 1);
        b.box(cx - 13, y + 13, 9, 18, 0.8, MAT.BRICK);
        b.box(cx + 13, y + 13, 9, 18, 0.8, MAT.BRICK);
        for (const k of [-15.8, -10.2, 10.2, 15.8]) b.box(cx + k, y + 23, 2.8, 3.6, 0.4, MAT.BRICK);
      }
      break;
    case 'craters':
      land(x => sea + 10 + n(x, 52, 19) * H * 0.24, 9);
      for (let i = 0; i < 9; i++) {
        const cx = W * rng.range(0.08, 0.92), r = rng.range(5, 13);
        const y = sea + 10 + n(cx, 52, 19) * H * 0.24;
        b.disc(cx - r * 0.96, y - 1.4, r * 0.24);
        b.disc(cx + r * 0.96, y - 1.4, r * 0.24);
        b.cutDisc(cx, y + r * 0.62, r);
      }
      break;
    case 'tiers': {
      land(x => sea + 5 + (noise1(x / 12, seed) - 0.5) * 2, 8);
      const cakes = Math.max(2, Math.round(W / 88));
      for (let i = 0; i < cakes; i++) {
        const cx = W * ((i + 0.5) / cakes) + rng.range(-6, 6);
        let hw = rng.range(24, 31), y = sea + 3;
        const layers = rng.int(2, 4);
        for (let k = 0; k < layers; k++) { const hh = rng.range(8, 11.5); b.box(cx, y + hh / 2, hw * 2, hh, 2.2); y += hh; hw *= rng.range(0.58, 0.72); }
      }
      break;
    }
    case 'golf':
      land(x => sea + 8 + n(x, 40, 23, 5) * H * 0.34 + (noise1(x / 9, seed + 1) - 0.5) * 3);
      if (rng.chance(0.6)) b.beam(W * rng.range(0.4, 0.6), sea, W * rng.range(0.42, 0.6), sea + H * 0.4, 3, MAT.BRICK);
      break;
  }
}

/** Builds the terrain for a map spec. The same seed always gives the same map on every device. */
export function generateTerrain(spec: MapSpec, seed: number): Terrain {
  const b = new Builder(spec, seed);
  shape(b);

  const caves = spec.caves ?? 0;
  if (caves > 0) {
    const count = Math.round(caves * (spec.w / 60));
    for (let i = 0; i < count; i++) {
      b.worm(b.rng.range(0.12, 0.8) * spec.w, spec.water + b.rng.range(8, spec.h * 0.28), b.rng.range(-0.5, 0.5), b.rng.int(5, 11), b.rng.range(3.4, 5));
    }
  }

  for (const s of spec.stamps ?? []) {
    switch (s.k) {
      case 'box': b.box(s.x, s.y, s.w, s.h, s.r ?? 0.6, s.mat ?? -1); break;
      case 'disc': b.disc(s.x, s.y, s.r, s.mat ?? -1); break;
      case 'cut': b.cutBox(s.x, s.y, s.w, s.h); break;
      case 'hole': b.cutDisc(s.x, s.y, s.r); break;
      case 'beam': b.beam(s.x0, s.y0, s.x1, s.y1, s.r, s.mat ?? -1); break;
      case 'flat': {
        let y = s.y ?? -1;
        if (y < 0) for (let iy = b.ny - 1; iy > 0; iy--) if (b.d[iy * b.nx + Math.round(s.x * INV_CELL)] > 0) { y = iy * CELL; break; }
        if (y < spec.water + 3) y = spec.water + 3;
        b.box(s.x, y / 2, s.w, y, 1.2);
        b.cutBox(s.x, y + 10, s.w + 1, 20, 1.2);
        break;
      }
    }
  }

  // Quantise, close the borders and lay out natural material variation.
  const { t, d, nx, ny } = b;
  const icy = spec.theme === 'fjord', sweet = spec.theme === 'candy';
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      const i = iy * nx + ix;
      const border = ix === 0 || iy === 0 || ix === nx - 1 || iy === ny - 1;
      const v = border ? 0 : clamp(Math.round(ISO + d[i] * SDF_SCALE), 0, 255);
      t.field[i] = v;
      if (v > 90 && t.mat[i] === 0) {
        const x = ix * CELL, y = iy * CELL;
        const rock = noise2(x / 11, y / 7, seed + 61) * 0.65 + noise2(x / 4.2, y / 3.6, seed + 62) * 0.35;
        if (rock > 0.735 || y < spec.water + 1.5 + noise1(x / 6, seed + 63) * 4) t.mat[i] = MAT.ROCK;
        else if (icy && noise2(x / 13, y / 9, seed + 64) > 0.77) t.mat[i] = MAT.ICE;
        else if (sweet && noise2(x / 12, y / 8, seed + 65) > 0.72) t.mat[i] = MAT.JELLY;
      }
    }
  }
  return t;
}

export interface Floor { x: number; y: number; slope: number; head: number }

/** Lists every place a tank could stand: dry, fairly level and with headroom. */
export function findFloors(t: Terrain, water: number, step = 2, minHead = 9): Floor[] {
  const out: Floor[] = [];
  for (let x = 6; x <= t.w - 6; x += step) {
    let y = t.h - 1;
    let ceiling = t.h + 60;
    let guard = 0;
    while (y > water + 3.5 && guard++ < 8) {
      const f = t.floor(x, y);
      if (f < 0 || f < water + 3.5) break;
      const head = ceiling - f;
      const l = t.floor(x - 2.2, f + 3), r = t.floor(x + 2.2, f + 3);
      const slope = l < 0 || r < 0 ? 9 : Math.abs(l - r) / 4.4;
      if (head >= minHead && slope < 1.1) out.push({ x, y: f, slope, head });
      // Skip down through this solid span to look for a floor below it.
      let yy = f - 0.5;
      while (yy > 0 && t.sample(x, yy) > 0) yy -= 0.5;
      ceiling = yy;
      y = yy - 0.5;
    }
  }
  return out;
}

/** Levels a small pad so a tank starts upright and unobstructed. */
export function makePad(t: Terrain, x: number, y: number): void {
  t.fillCapsule(x - 2, y - 1.7, x + 2, y - 1.7, 1.7, t.matAt(x, y - 1));
  t.carve(x - 1.6, y + 3.4, 3.3);
  t.carve(x + 1.6, y + 3.4, 3.3);
  t.fillCapsule(x - 2, y - 1.7, x + 2, y - 1.7, 1.7, t.matAt(x, y - 1));
}
