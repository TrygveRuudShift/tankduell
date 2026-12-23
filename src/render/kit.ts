/**
 * Builds toy models out of simple shapes. Every part carries its own colour, roughness, metalness, glow and paint
 * mask as vertex data, so a whole model bakes into one mesh with one shared material.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type V3 = readonly [number, number, number];
export interface Opt {
  /** Colour. */
  c: string;
  r?: number;
  m?: number;
  /** Glow. */
  e?: number;
  /** 1 = main paint, 0.6 = second paint colour. */
  paint?: number;
  at?: V3;
  /** Degrees. */
  rot?: V3;
  s?: V3 | number;
}
const D = Math.PI / 180;
/** Smoothness of all models. The quality tier sets it, see `Gfx.setTier`. */
export const DETAIL = { k: 1 };
const made = new Map<string, unknown>();
/** Builds a model once per level of detail. */
export function cached<T>(key: string, make: () => T): T { const k = `${DETAIL.k}|${key}`; let g = made.get(k) as T | undefined; if (!g) made.set(k, (g = make())); return g; }
const tmp = new THREE.Color();

export class Kit {
  /** Multiplier for curve smoothness. */
  q: number;
  private list: { g: THREE.BufferGeometry; o: Opt; m: THREE.Matrix4 }[] = [];
  private top = new THREE.Matrix4();
  constructor(q = 1) { this.q = q * DETAIL.k; }

  /** Segments around a curve of radius r: a rivet needs fewer than a dome. */
  private n(k: number, r = 0.7): number { return Math.max(6, Math.round(k * this.q * Math.min(1.2, Math.max(0.36, Math.sqrt(r / 0.7))))); }
  /** Steps in a rounded edge. */
  private edge(r: number): number { const v = r * this.q; return v > 0.13 ? 3 : v > 0.055 ? 2 : 1; }
  private matrix(at?: V3, rot?: V3, s?: V3 | number): THREE.Matrix4 {
    const sc = typeof s === 'number' ? [s, s, s] : s ?? [1, 1, 1];
    return new THREE.Matrix4().compose(
      new THREE.Vector3(...(at ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler((rot?.[0] ?? 0) * D, (rot?.[1] ?? 0) * D, (rot?.[2] ?? 0) * D)),
      new THREE.Vector3(sc[0], sc[1], sc[2]));
  }
  add(g: THREE.BufferGeometry, o: Opt): this { this.list.push({ g, o, m: this.top.clone().multiply(this.matrix(o.at, o.rot, o.s)) }); return this; }
  group(at: V3, rot: V3, s: V3 | number, fn: () => void): this { const old = this.top; this.top = old.clone().multiply(this.matrix(at, rot, s)); fn(); this.top = old; return this; }
  /** Runs once for each side, k is 1 then -1. */
  both(fn: (k: 1 | -1) => void): this { fn(1); fn(-1); return this; }

  box(w: number, h: number, d: number, o: Opt & { round?: number }): this { const r = Math.min(o.round ?? Math.min(w, h, d) * 0.22, Math.min(w, h, d) * 0.49); return this.add(new RoundedBoxGeometry(w, h, d, this.edge(r), r), o); }
  ball(r: number, o: Opt): this { return this.add(new THREE.SphereGeometry(r, this.n(22, r), this.n(15, r)), o); }
  dome(r: number, o: Opt, arc = 90): this { return this.add(new THREE.SphereGeometry(r, this.n(22, r), this.n(10, r), 0, Math.PI * 2, 0, arc * D), o); }
  cyl(r0: number, r1: number, h: number, o: Opt): this { return this.add(new THREE.CylinderGeometry(r1, r0, h, this.n(20, Math.max(r0, r1)), 1), o); }
  /** Cylinder with soft edges, standing on y. */
  drum(r: number, h: number, o: Opt & { round?: number }): this {
    const b = Math.min(o.round ?? 0.12, h / 2, r), p: [number, number][] = [[0, -h / 2]], n = this.edge(b) + 1;
    for (let i = 0; i <= n; i++) { const a = (i / n) * 90 * D; p.push([r - b + Math.sin(a) * b, -h / 2 + b - Math.cos(a) * b]); }
    for (let i = 0; i <= n; i++) { const a = (i / n) * 90 * D; p.push([r - b + Math.cos(a) * b, h / 2 - b + Math.sin(a) * b]); }
    p.push([0, h / 2]);
    return this.lathe(p, o);
  }
  cone(r: number, h: number, o: Opt): this { return this.add(new THREE.ConeGeometry(r, h, this.n(18, r), 1), o); }
  torus(R: number, r: number, o: Opt, arc = 360): this { return this.add(new THREE.TorusGeometry(R, r, this.n(10, r * 2), this.n(26, R), arc * D), o); }
  cap(r: number, len: number, o: Opt): this { return this.add(new THREE.CapsuleGeometry(r, len, Math.max(3, this.n(6, r)), this.n(14, r)), o); }
  lathe(p: [number, number][], o: Opt): this { return this.add(new THREE.LatheGeometry(p.map(k => new THREE.Vector2(k[0], k[1])), this.n(26, Math.max(...p.map(k => k[0])))), o); }
  /** Flat outline pulled along z and centred, with rounded edges. */
  ext(p: [number, number][], depth: number, bevel: number, o: Opt, holes: [number, number][][] = []): this {
    const s = new THREE.Shape(p.map(k => new THREE.Vector2(k[0], k[1])));
    for (const h of holes) s.holes.push(new THREE.Path(h.map(k => new THREE.Vector2(k[0], k[1]))));
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: this.edge(bevel), curveSegments: 8 });
    g.translate(0, 0, -Math.max(0.01, depth - bevel * 2) / 2);
    return this.add(smooth(g, 40), o);
  }
  tube(p: V3[], r: number, o: Opt, seg = 16): this { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(k => new THREE.Vector3(...k))), Math.max(6, Math.round(seg * Math.min(1, 0.4 + this.q * 0.6))), r, this.n(9, r * 2), false), o); }

  bake(): THREE.BufferGeometry {
    let nv = 0, ni = 0;
    for (const { g } of this.list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), mat = new Uint8Array(nv * 4);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0, i = 0;
    const p = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const { g, o, m } of this.list) {
      const P = g.attributes.position, N = g.attributes.normal;
      nm.getNormalMatrix(m);
      tmp.set(o.c);
      const flip = m.determinant() < 0;
      for (let k = 0; k < P.count; k++) {
        p.fromBufferAttribute(P, k).applyMatrix4(m).toArray(pos, (v + k) * 3);
        p.fromBufferAttribute(N, k).applyMatrix3(nm).normalize().toArray(nor, (v + k) * 3);
        col[(v + k) * 3] = tmp.r; col[(v + k) * 3 + 1] = tmp.g; col[(v + k) * 3 + 2] = tmp.b;
        mat[(v + k) * 4] = Math.round((o.r ?? 0.55) * 255); mat[(v + k) * 4 + 1] = Math.round((o.m ?? 0) * 255); mat[(v + k) * 4 + 2] = Math.round(Math.min(1, o.e ?? 0) * 255); mat[(v + k) * 4 + 3] = Math.round((o.paint ?? 0) * 255);
      }
      const n = g.index ? g.index.count : P.count;
      for (let k = 0; k < n; k += 3) {
        const a = g.index ? g.index.getX(k) : k, b = g.index ? g.index.getX(k + 1) : k + 1, c = g.index ? g.index.getX(k + 2) : k + 2;
        idx[i++] = v + a; idx[i++] = v + (flip ? c : b); idx[i++] = v + (flip ? b : c);
      }
      v += P.count;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setAttribute('aM', new THREE.BufferAttribute(mat, 4, true));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    this.list = [];
    return out;
  }
}

/** Averages normals between faces that meet at less than `deg`, so extruded shapes get soft edges and crisp corners. */
export function smooth(g: THREE.BufferGeometry, deg: number): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g;
  const P = src.attributes.position, n = P.count, face = new Float32Array(n), F: THREE.Vector3[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const map = new Map<string, number[]>();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
    const N = b.clone().sub(a).cross(c.clone().sub(a));
    F.push(N);
    for (let k = 0; k < 3; k++) {
      face[i + k] = i / 3;
      const key = `${Math.round(P.getX(i + k) * 1e3)},${Math.round(P.getY(i + k) * 1e3)},${Math.round(P.getZ(i + k) * 1e3)}`;
      const l = map.get(key); if (l) l.push(i / 3); else map.set(key, [i / 3]);
    }
  }
  const U = F.map(f => f.clone().normalize()), lim = Math.cos(deg * D), nor = new Float32Array(n * 3), s = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const me = U[face[i]];
    s.set(0, 0, 0);
    for (const f of map.get(`${Math.round(P.getX(i) * 1e3)},${Math.round(P.getY(i) * 1e3)},${Math.round(P.getZ(i) * 1e3)}`)!) if (U[f].dot(me) > lim) s.add(F[f]);
    (s.lengthSq() > 0 ? s.normalize() : s.copy(me)).toArray(nor, i * 3);
  }
  src.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return src;
}

/** Point on a ball: azimuth from the front (+x) towards the viewer (+z), elevation upwards, in degrees. */
export function on(az: number, el: number, r: number): V3 {
  const a = az * D, e = el * D;
  return [Math.cos(e) * Math.cos(a) * r, Math.sin(e) * r, Math.cos(e) * Math.sin(a) * r];
}
