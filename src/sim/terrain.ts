/**
 * Destructible terrain. The ground is a signed distance field sampled on a grid: values above ISO are solid,
 * and near the surface each unit of value is 1 / SDF_SCALE world units. That gives sub-cell collision,
 * smooth normals and clean marching-squares contours from one byte per vertex.
 */
import { cos, sin, TAU } from '../core/dmath.ts';

export const CELL = 0.5;
export const INV_CELL = 2;
export const ISO = 128;
export const SDF_SCALE = 48;

export const MAT = { SOIL: 0, ROCK: 1, METAL: 2, ICE: 3, SAND: 4, WOOD: 5, MUD: 6, BRICK: 7, JELLY: 8, STEEL: 9 } as const;
/** Multiplier on crater radius per material. 0 = indestructible. */
export const HARDNESS = [1, 0.66, 0, 1.05, 1.2, 1.12, 1.25, 0.8, 1, 0.85];

const RING = 16;
const RC: number[] = [];
const RS: number[] = [];
for (let i = 0; i < RING; i++) { RC.push(cos((i / RING) * TAU)); RS.push(sin((i / RING) * TAU)); }

export interface Hit { pen: number; nx: number; ny: number; mat: number }

export class Terrain {
  readonly w: number;
  readonly h: number;
  readonly nx: number;
  readonly ny: number;
  field: Uint8Array;
  mat: Uint8Array;
  /** Changed vertex rectangles since the view last looked: x0, y0, x1, y1. */
  dirty: number[][] = [];
  /** Discs removed since the view last looked: x, y, radius. View-only, like `dirty`. */
  cuts: number[][] = [];

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.nx = Math.round(w * INV_CELL) + 1;
    this.ny = Math.round(h * INV_CELL) + 1;
    this.field = new Uint8Array(this.nx * this.ny);
    this.mat = new Uint8Array(this.nx * this.ny);
  }

  /** Bilinear field value minus ISO: positive inside the ground, negative in air. */
  sample(x: number, y: number): number {
    const gx = x * INV_CELL, gy = y * INV_CELL;
    if (!(gx >= 0 && gy >= 0 && gx < this.nx - 1 && gy < this.ny - 1)) return -ISO;
    const ix = gx | 0, iy = gy | 0;
    const fx = gx - ix, fy = gy - iy;
    const i = iy * this.nx + ix;
    const f = this.field;
    const a = f[i], b = f[i + 1], c = f[i + this.nx], d = f[i + this.nx + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy - ISO;
  }

  solid(x: number, y: number): boolean { return this.sample(x, y) > 0; }

  matAt(x: number, y: number): number {
    const ix = Math.round(x * INV_CELL), iy = Math.round(y * INV_CELL);
    if (ix < 0 || iy < 0 || ix >= this.nx || iy >= this.ny) return 0;
    return this.mat[iy * this.nx + ix];
  }

  /** Outward surface normal near a point. */
  normal(x: number, y: number, out: { x: number; y: number }): void {
    const e = 0.7;
    let nx = this.sample(x - e, y) - this.sample(x + e, y);
    let ny = this.sample(x, y - e) - this.sample(x, y + e);
    const l = Math.sqrt(nx * nx + ny * ny);
    if (l < 1e-6) { nx = 0; ny = 1; } else { nx /= l; ny /= l; }
    out.x = nx; out.y = ny;
  }

  /** Tests a circle against the ground. Returns true when touching and fills `hit`. */
  circle(x: number, y: number, r: number, hit: Hit): boolean {
    let pen = 0, nx = 0, ny = 0, mx = 0, my = 0;
    for (let i = 0; i < RING; i++) {
      const px = x + RC[i] * r, py = y + RS[i] * r;
      const s = this.sample(px, py);
      if (s > 0) {
        if (s > pen) { pen = s; mx = px; my = py; }
        nx -= RC[i] * s; ny -= RS[i] * s;
      }
    }
    if (pen <= 0) { hit.pen = 0; return false; }
    const l = Math.sqrt(nx * nx + ny * ny);
    if (l < 1e-3) { nx = 0; ny = 1; } else { nx /= l; ny /= l; }
    hit.pen = pen / SDF_SCALE;
    hit.nx = nx; hit.ny = ny;
    hit.mat = this.matAt(mx, my);
    return true;
  }

  /** First solid point straight down from (x, y). Returns -1 when there is none. */
  floor(x: number, y: number): number {
    let yy = Math.min(y, this.h - 0.01);
    if (this.sample(x, yy) > 0) {
      while (yy < this.h && this.sample(x, yy) > 0) yy += 0.25;
      return yy;
    }
    while (yy > 0) {
      const s = this.sample(x, yy - 0.25);
      if (s > 0) {
        const a = this.sample(x, yy);
        return yy - 0.25 * (-a / (s - a));
      }
      yy -= 0.25;
    }
    return -1;
  }

  private mark(x0: number, y0: number, x1: number, y1: number): void { this.dirty.push([x0, y0, x1, y1]); }

  /** Removes a disc. Returns how many solid vertices were cleared. */
  carve(cx: number, cy: number, r: number): number {
    const R = r * 1.25 + 3;
    const x0 = Math.max(1, Math.floor((cx - R) * INV_CELL)), x1 = Math.min(this.nx - 2, Math.ceil((cx + R) * INV_CELL));
    const y0 = Math.max(1, Math.floor((cy - R) * INV_CELL)), y1 = Math.min(this.ny - 2, Math.ceil((cy + R) * INV_CELL));
    if (x1 < x0 || y1 < y0) return 0;
    if (this.cuts.length < 400) this.cuts.push([cx, cy, r]);
    let cleared = 0;
    for (let iy = y0; iy <= y1; iy++) {
      const dy = iy * CELL - cy;
      for (let ix = x0; ix <= x1; ix++) {
        const i = iy * this.nx + ix;
        const old = this.field[i];
        if (old === 0) continue;
        const hard = HARDNESS[this.mat[i]];
        if (hard === 0) continue;
        const dx = ix * CELL - cx;
        const v = ISO + (Math.sqrt(dx * dx + dy * dy) - r * hard) * SDF_SCALE;
        if (v < old) {
          const nv = v < 0 ? 0 : Math.round(v);
          this.field[i] = nv;
          if (old > ISO && nv <= ISO) cleared++;
        }
      }
    }
    this.mark(x0, y0, x1, y1);
    return cleared;
  }

  /** Adds a disc of material. */
  fill(cx: number, cy: number, r: number, mat: number): void {
    this.fillCapsule(cx, cy, cx, cy, r, mat);
  }

  /** Adds a capsule-shaped bar of material (girders, bridges). */
  fillCapsule(ax: number, ay: number, bx: number, by: number, r: number, mat: number): void {
    const R = r + 3;
    const x0 = Math.max(1, Math.floor((Math.min(ax, bx) - R) * INV_CELL)), x1 = Math.min(this.nx - 2, Math.ceil((Math.max(ax, bx) + R) * INV_CELL));
    const y0 = Math.max(1, Math.floor((Math.min(ay, by) - R) * INV_CELL)), y1 = Math.min(this.ny - 2, Math.ceil((Math.max(ay, by) + R) * INV_CELL));
    const ex = bx - ax, ey = by - ay, ll = ex * ex + ey * ey;
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) {
        const px = ix * CELL - ax, py = iy * CELL - ay;
        let t = ll > 0 ? (px * ex + py * ey) / ll : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = px - ex * t, dy = py - ey * t;
        const sd = r - Math.sqrt(dx * dx + dy * dy);
        const v = ISO + sd * SDF_SCALE;
        const i = iy * this.nx + ix;
        if (v > this.field[i]) {
          if (v > ISO && this.field[i] <= ISO) this.mat[i] = mat;
          this.field[i] = v > 255 ? 255 : Math.round(v);
        }
      }
    }
    this.mark(x0, y0, x1, y1);
  }

  /** Repaints material in a disc without changing the shape (ice, scorched rock). */
  paint(cx: number, cy: number, r: number, mat: number): void {
    const x0 = Math.max(0, Math.floor((cx - r) * INV_CELL)), x1 = Math.min(this.nx - 1, Math.ceil((cx + r) * INV_CELL));
    const y0 = Math.max(0, Math.floor((cy - r) * INV_CELL)), y1 = Math.min(this.ny - 1, Math.ceil((cy + r) * INV_CELL));
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) {
        const dx = ix * CELL - cx, dy = iy * CELL - cy;
        const i = iy * this.nx + ix;
        if (dx * dx + dy * dy <= r * r && HARDNESS[this.mat[i]] !== 0) this.mat[i] = mat;
      }
    }
    this.mark(x0, y0, x1, y1);
  }

  /** Straight line test. Returns the distance to the first solid point, or -1. */
  ray(x: number, y: number, dx: number, dy: number, max: number): number {
    for (let t = 0; t < max; t += 0.3) if (this.sample(x + dx * t, y + dy * t) > 0) return t;
    return -1;
  }
}
