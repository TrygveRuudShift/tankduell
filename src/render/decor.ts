/**
 * Scenery standing on the battlefield. Purely cosmetic: it is placed from the map seed, sways in the wind,
 * and topples or flies off when an explosion takes the ground from under it.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng.ts';
import { INV_CELL, ISO, type Terrain } from '../sim/terrain.ts';
import { DECOR, decorGeo, VARIANTS } from './decorModels.ts';
import { NOISE } from './noise.glsl.ts';
import { BACK, FRONT } from './terrainView.ts';
import type { Theme } from './themes.ts';
import { SHARED, toyMat, toyU } from './toy.ts';

interface Item { kind: number; slot: number; x: number; y: number; z: number; ry: number; rz: number; s: number; vx: number; vy: number; w: number; live: boolean; still: boolean; r: number }
const FOOT: Record<string, number> = { cabin: 2.4, lander: 1.8, fence: 1.7, haybale: 1.1, vending: 0.9, oak: 0.6, maple: 0.6 };
const BIG = new Set(['oak', 'maple', 'pine', 'cabin', 'lander', 'palm', 'deadtree', 'lollipop', 'cactus', 'streetlamp', 'sign2', 'candycane', 'antenna', 'flag']);

export class Decor {
  group = new THREE.Group();
  private items: Item[] = [];
  private meshes: THREE.InstancedMesh[] = [];
  private awake = new Set<Item>();
  private t: Terrain;
  private tufts: THREE.InstancedMesh | null = null;
  private tuftAt: { x: number; y: number }[] = [];
  private tuftU = { uWind: { value: 0 }, uTime: SHARED.uTime, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } };
  private M = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  private junk: { dispose(): void }[] = [];

  constructor(t: Terrain, theme: Theme, seed: number, water: number, quality: number, avoid: { x: number; y: number }[]) {
    this.t = t;
    const rng = new Rng(seed ^ 0xdec0), mat = toyMat(toyU());
    this.junk.push(mat);
    const floors: { x: number; y: number; slope: number }[] = [];
    for (let x = 4; x < t.w - 4; x += 1) {
      let y = t.h - 1;
      for (let g = 0; g < 6 && y > water + 2; g++) {
        const f = t.floor(x, y);
        if (f < water + 1.6) break;
        const l = t.floor(x - 1.4, f + 3), r = t.floor(x + 1.4, f + 3);
        const slope = l < 0 || r < 0 ? 9 : (r - l) / 2.8;
        if (t.matAt(x, f - 0.5) < 2 || t.matAt(x, f - 0.5) === 3) floors.push({ x, y: f, slope });
        let yy = f - 0.5;
        while (yy > 0 && t.sample(x, yy) > 0) yy -= 0.5;
        y = yy - 0.5;
      }
    }
    const flat = floors.filter(f => Math.abs(f.slope) < 0.65), scale = t.w / 190;
    const kinds: string[] = [], per: Item[][] = [];
    for (const [name, n] of theme.decor) for (const id of VARIANTS[name] ?? [name]) if (DECOR[id]) { kinds.push(id); per.push([]); void n; }
    const taken: { x: number; y: number; r: number }[] = [];
    for (const [name, n] of theme.decor) {
      const ids = VARIANTS[name] ?? [name], count = Math.round(n * scale * (quality > 0 ? 1.25 : 0.8));
      for (let i = 0; i < count && flat.length; i++) for (let tries = 0; tries < 14; tries++) {
        const f = flat[Math.floor(rng.next() * flat.length)], id = ids[Math.floor(rng.next() * ids.length)], big = BIG.has(id), foot = FOOT[id] ?? 0.5;
        if (taken.some(k => Math.abs(k.x - f.x) < k.r + foot + (big ? 1.6 : 0.4) && Math.abs(k.y - f.y) < 8)) continue;
        if (Math.abs(f.slope) > (foot > 1 ? 0.25 : 0.65)) continue;
        if (big && avoid.some(a => Math.abs(a.x - f.x) < 5 && Math.abs(a.y - f.y) < 8)) continue;
        // Tall things stand at the back so they never hide a tank.
        const z = big || foot > 1 ? rng.range(BACK + 1.6, -4) : rng.chance(0.28) ? rng.range(1.3, FRONT - 0.7) : rng.range(BACK + 1, -3);
        const front = z > 0, k = kinds.indexOf(id);
        const it: Item = { kind: k, slot: per[k].length, x: f.x, y: f.y, z, ry: rng.range(-0.5, 0.5), rz: Math.atan(f.slope) * (big ? 0.25 : 0.8), s: rng.range(0.85, 1.2) * (front ? 0.7 : 1), vx: 0, vy: 0, w: 0, live: true, still: true, r: foot };
        per[k].push(it); this.items.push(it); taken.push({ x: f.x, y: f.y, r: foot });
        break;
      }
    }
    kinds.forEach((id, k) => {
      const m = new THREE.InstancedMesh(decorGeo(id, quality > 1 ? 0.8 : 0.55), mat, Math.max(1, per[k].length));
      m.count = per[k].length; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      this.meshes.push(m); this.group.add(m); this.junk.push(m);
    });
    for (const it of this.items) this.write(it);
    this.makeTufts(theme, floors, rng, quality);
  }

  private write(i: Item): void {
    this.e.set(0, i.ry, i.rz, 'ZYX');
    const s = i.live ? i.s : 0;
    this.meshes[i.kind].setMatrixAt(i.slot, this.M.compose(this.p.set(i.x, i.y - 0.12, i.z), this.q.setFromEuler(this.e), this.s.set(s, s, s)));
    this.meshes[i.kind].instanceMatrix.needsUpdate = true;
  }

  /** Blades of grass, snow lumps, leaves: one instanced draw, bent by the wind in the vertex shader. */
  private makeTufts(theme: Theme, floors: { x: number; y: number; slope: number }[], rng: Rng, quality: number): void {
    const kind = theme.turf.kind, dens = theme.turf.blades * [0.35, 0.8, 1][quality];
    if (dens <= 0) return;
    const leaf = kind === 'leaves';
    const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [], h: number[] = [];
    for (let b = 0; b < 5; b++) {
      const x = (b - 2) * 0.13, lean = (b - 2) * 0.12, z = (b % 2) * 0.08, H = [0.62, 0.86, 1, 0.8, 0.6][b], w = 0.075, n = pos.length / 3;
      pos.push(x - w, 0, z, x + w, 0, z, x + lean - w * 0.75, H * 0.55, z, x + lean + w * 0.75, H * 0.55, z, x + lean * 2.1, H, z);
      h.push(0, 0, 0.55, 0.55, 1);
      idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3, n + 2, n + 3, n + 4);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(h, 1)); g.setIndex(idx);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 0.8 : i % 3 === 2 ? 0.6 : 0)), 3));
    this.tuftU.uA.value.set(theme.turf.edge).lerp(new THREE.Color(theme.turf.color), 0.6); this.tuftU.uB.value.set(theme.turf.tip);
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.tuftU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float aH; varying float vH; varying float vR; uniform float uWind,uTime;\n${NOISE}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n vH=aH; vec3 o=vec3(instanceMatrix[3][0],instanceMatrix[3][1],instanceMatrix[3][2]); vR=fract(o.x*7.31+o.z*3.7); float g=vnoise(vec2(o.x*.09-uTime*(.5+abs(uWind)*.22)*sign(uWind+.01),o.z*.2)); transformed.x+=aH*aH*(uWind*.045*(.4+1.3*g)+sin(uTime*2.4+o.x*1.7+o.z)*.05);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; varying float vR; uniform vec3 uA,uB;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb=mix(uA,uB,vH*(.55+.45*vR));');
    };
    const list: { x: number; y: number; z: number; s: number; rz: number }[] = [];
    for (const f of floors) {
      if (Math.abs(f.slope) > 1.5) continue;
      const n = dens * 7;
      for (let k = 0; k < n; k++) {
        if (k > n - 1 && !rng.chance(n % 1)) break;
        const x = f.x + rng.range(-0.5, 0.5), y = f.y + (x - f.x) * f.slope;
        // Mostly the front lip and the far edge, thinner where tanks drive.
        const u = rng.next(), z = u < 0.4 ? FRONT - rng.next() * 0.7 : u < 0.62 ? BACK + rng.next() * 2.4 : rng.range(BACK, FRONT);
        const s = rng.range(0.5, 1.05) * (z > 1.5 ? 0.75 : z > -2.4 && z < 1.5 ? 0.55 : 1);
        list.push({ x, y, z, s, rz: Math.atan(f.slope) * 0.6 });
      }
    }
    const inst = new THREE.InstancedMesh(g, m, list.length);
    list.forEach((k, i) => { this.e.set(0, rng.range(-0.7, 0.7), k.rz); inst.setMatrixAt(i, this.M.compose(this.p.set(k.x, k.y - 0.1, k.z), this.q.setFromEuler(this.e), this.s.set(k.s * (leaf ? 1.2 : 1), k.s * (leaf ? 0.7 : 1), k.s))); this.tuftAt.push({ x: k.x, y: k.y }); });
    inst.frustumCulled = false; inst.receiveShadow = true;
    this.tufts = inst;
    this.group.add(inst);
    this.junk.push(g, m, inst);
  }

  /** Something blew up: throw what is close, and check everything whose footing may be gone. */
  blast(x: number, y: number, r: number, power = 1): void {
    for (const i of this.items) {
      if (!i.live) continue;
      const dx = i.x - x, dy = i.y + 1.2 - y, d = Math.hypot(dx, dy);
      if (d < r * 1.15 + 1) { const k = (1.4 - d / (r * 1.15 + 1)) * 22 * power; i.vx += (dx / (d || 1)) * k + (Math.random() - 0.5) * 6; i.vy += Math.abs(dy / (d || 1)) * k * 0.7 + 9; i.w = (Math.random() - 0.5) * 16; i.still = false; this.awake.add(i); }
    }
  }
  /** Ground changed inside these rectangles (grid units). */
  touched(rects: number[][]): void {
    const t = this.t, gone = (x: number, y: number): boolean => t.sample(x, y - 0.55) <= 0;
    for (const [x0, y0, x1, y1] of rects) {
      const a = x0 / INV_CELL - 1, b = x1 / INV_CELL + 1, c = y0 / INV_CELL - 2, d = y1 / INV_CELL + 2;
      for (const i of this.items) if (i.live && i.still && i.x > a && i.x < b && i.y > c && i.y < d && (gone(i.x, i.y) || t.sample(i.x, i.y + 1.5) > 0)) { i.still = false; if (Math.abs(i.w) < 0.1) i.w = (Math.random() - 0.5) * 3; this.awake.add(i); }
      if (!this.tufts) continue;
      let hit = false;
      this.tuftAt.forEach((k, i) => { if (k.y > -50 && k.x > a && k.x < b && k.y > c && k.y < d && (gone(k.x, k.y) || t.sample(k.x, k.y + 0.7) > 0)) { this.tufts!.setMatrixAt(i, this.M.makeScale(0, 0, 0)); k.y = -99; hit = true; } });
      if (hit) this.tufts.instanceMatrix.needsUpdate = true;
    }
  }

  update(dt: number, wind: number, water: number, splash: (x: number, y: number) => void): void {
    this.tuftU.uWind.value += (wind - this.tuftU.uWind.value) * Math.min(1, dt * 1.5);
    for (const i of this.awake) {
      i.vy -= 26 * dt; i.x += i.vx * dt; i.y += i.vy * dt; i.rz += i.w * dt; i.vx *= 1 - dt * 0.4;
      if (i.y < water - 1) { splash(i.x, water); i.live = false; this.awake.delete(i); }
      else if (i.vy < 0 && this.t.sample(i.x, i.y) > 0) {
        if (i.vy < -9) { i.vy *= -0.3; i.vx *= 0.5; i.w *= 0.5; i.y += 0.1; }
        else { i.still = true; i.vx = i.vy = i.w = 0; const f = this.t.floor(i.x, i.y + 1); if (f > 0) i.y = f; this.awake.delete(i); }
      } else if (i.x < -40 || i.x > this.t.w + 40) { i.live = false; this.awake.delete(i); }
      this.write(i);
    }
  }
  dispose(): void { for (const j of this.junk) j.dispose(); }
}
void ISO;
