/** Camera rig. It frames what matters, follows shells and shakes when things go boom. */
import * as THREE from 'three';

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const FOV = 30;
const TAN = Math.tan((FOV / 2) * Math.PI / 180);

export class Rig {
  cam = new THREE.PerspectiveCamera(FOV, 1.6, 4, 1600);
  /** Smoothed state: centre and visible width at the gameplay plane. */
  x = 0; y = 30; w = 120;
  tx = 0; ty = 30; tw = 120;
  private vx = 0; private vy = 0; private vw = 0;
  /** How quickly the view catches up, higher is snappier. */
  speed = 3.4;
  tilt = 9; yaw = 0; roll = 0;
  ttilt = 9; tyaw = 0;
  trauma = 0;
  shakeScale = 1;
  private seed = 0;
  aspect = 1.6;
  /** Playfield limits, in world units. */
  bounds = { w: 200, h: 110, water: 9 };
  /** Player offset from pan and zoom. Fades when recentred. */
  panX = 0; panY = 0; zoom = 1;
  /** Share of the screen height taken by controls at the top and the bottom. What we look at is centred in between. */
  safe = { t: 0, b: 0 };
  get room(): number { return Math.max(0.3, 1 - this.safe.t - this.safe.b); }
  private v = new THREE.Vector3();
  free = false;

  setAspect(a: number): void { this.aspect = a; this.cam.aspect = a; this.cam.updateProjectionMatrix(); }
  get height(): number { return this.w / this.aspect; }

  /** Asks for a framing. `w` is the width that must be visible; tall screens get more height for free. */
  look(x: number, y: number, w: number, speed = 3.4): void { this.tx = x; this.ty = y; this.tw = w; this.speed = speed; }
  /** Frames a set of points with some air around them. */
  frame(pts: { x: number; y: number }[], pad: number, minW: number, maxW: number, speed = 3.4): void {
    if (!pts.length) return;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const w = clamp(Math.max(x1 - x0 + pad * 2, ((y1 - y0 + pad * 1.2) * this.aspect) / this.room), minW, maxW);
    this.look((x0 + x1) / 2, (y0 + y1) / 2 + 2, w, speed);
  }
  snap(): void { [this.x, this.y, this.w] = this.goal(); this.vx = this.vy = this.vw = 0; this.tilt = this.ttilt; this.yaw = this.tyaw; }
  shake(k: number): void { this.trauma = Math.min(1, this.trauma + k); }
  recenter(): void { this.panX = 0; this.panY = 0; this.zoom = 1; }

  /** Where the camera should end up: centre and width, inside the limits of the map. */
  private goal(): [number, number, number] {
    const b = this.bounds, S = this.safe;
    let w = clamp(this.tw / this.zoom, 26, Math.max(b.w * 1.25, 200));
    const maxH = b.h * 1.75;
    if (w / this.aspect > maxH) w = maxH * this.aspect;
    const h = w / this.aspect;
    let x = this.tx + this.panX, y = this.ty + this.panY + (S.t - S.b) / 2 * h;
    if (!this.free) {
      const hw = w / 2, m = 26;
      x = w > b.w + m * 2 ? b.w / 2 : clamp(x, hw - m, b.w - hw + m);
      y = Math.max(y, b.water - 7 + h / 2 - (S.b + (this.aspect < 1 ? 0.07 : 0)) * h);
    }
    return [x, y, w];
  }

  update(dt: number): void {
    dt = Math.min(dt, 0.05);
    const [x, y, w] = this.goal();
    // Critically damped springs feel calm but never lag behind for long.
    const k = this.speed;
    const f = (p: number, v: number, t: number): [number, number] => { const a = k * k * (t - p) - 2 * k * v; v += a * dt; return [p + v * dt, v]; };
    [this.x, this.vx] = f(this.x, this.vx, x); [this.y, this.vy] = f(this.y, this.vy, y); [this.w, this.vw] = f(this.w, this.vw, w);
    this.tilt += (this.ttilt - this.tilt) * Math.min(1, dt * 2.6); this.yaw += (this.tyaw - this.yaw) * Math.min(1, dt * 2.6);
    this.trauma = Math.max(0, this.trauma - dt * 1.25);
    this.place();
  }

  place(): void {
    const s = this.trauma * this.trauma * this.shakeScale, t = (this.seed += 1);
    const n = (q: number): number => Math.sin(t * 0.9 + q * 12.7) * 0.6 + Math.sin(t * 2.3 + q * 4.1) * 0.4;
    const amp = s * Math.min(3.2, this.w * 0.022);
    const dist = this.height / 2 / TAN;
    const ti = this.tilt * Math.PI / 180, ya = this.yaw * Math.PI / 180;
    const cx = this.x + n(1) * amp, cy = this.y + n(2) * amp;
    this.cam.position.set(cx + Math.sin(ya) * Math.cos(ti) * dist, cy + Math.sin(ti) * dist, Math.cos(ya) * Math.cos(ti) * dist);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(cx, cy, 0);
    this.cam.rotateZ((this.roll + n(3) * s * 1.6) * Math.PI / 180);
    this.cam.updateMatrixWorld();
  }

  /** Screen position (0..1 from the top left) to a point on the gameplay plane. */
  toWorld(u: number, v: number): { x: number; y: number } {
    this.v.set(u * 2 - 1, 1 - v * 2, 0.5).unproject(this.cam);
    const p = this.cam.position, k = -p.z / (this.v.z - p.z);
    return { x: p.x + (this.v.x - p.x) * k, y: p.y + (this.v.y - p.y) * k };
  }
  /** World point to screen (0..1 from the top left). */
  toScreen(x: number, y: number, z = 0): { u: number; v: number; ok: boolean } {
    this.v.set(x, y, z).project(this.cam);
    return { u: this.v.x / 2 + 0.5, v: 0.5 - this.v.y / 2, ok: this.v.z < 1 };
  }
}
