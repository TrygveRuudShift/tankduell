/** The hero tank: tracks that roll, a turret with a critter in the hatch, and springs that make everything wobble. */
import * as THREE from 'three';
import { bodyModel, eyeMesh, hatModel, headModel, pawModel, type EyeU, type Mood } from './critterModel.ts';
import { Kit, type V3 } from './kit.ts';
import { setPaint, toyMat, toyU, type ToyU } from './toy.ts';

const cache = new Map<string, THREE.BufferGeometry>();
export function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry { let g = cache.get(key); if (!g) cache.set(key, (g = make())); return g; }

const STEEL = '#565d6e', DARK = '#30343f', CREAM = '#fff3df';

function hull2d(circles: [number, number, number][], grow: number): THREE.Vector2[] {
  const p: THREE.Vector2[] = [];
  for (const [x, y, r] of circles) for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; p.push(new THREE.Vector2(x + Math.cos(a) * (r + grow), y + Math.sin(a) * (r + grow))); }
  p.sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (l: THREE.Vector2[]): THREE.Vector2[] => { const h: THREE.Vector2[] = []; for (const q of l) { while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x) > 0) break; h.pop(); } h.push(q); } h.pop(); return h; };
  return [...half(p), ...half([...p].reverse())];
}
/** A closed track. `aU` runs along its length so the shader can move the treads. */
export function belt(circles: [number, number, number][], z0: number, z1: number, thick = 0.2, color = '#3b3a42'): THREE.BufferGeometry {
  const line = hull2d(circles, 0), n = 110;
  const len: number[] = [0];
  for (let i = 0; i < line.length; i++) len.push(len[i] + line[i].distanceTo(line[(i + 1) % line.length]));
  const total = len[line.length], P: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) { const d = (i / n) * total; let k = 0; while (len[k + 1] < d) k++; P.push(line[k].clone().lerp(line[(k + 1) % line.length], (d - len[k]) / Math.max(1e-6, len[k + 1] - len[k]))); }
  const pos: number[] = [], nor: number[] = [], col: number[] = [], mat: number[] = [], au: number[] = [], idx: number[] = [];
  const c = new THREE.Color(color), cyc = Math.round(total * 1.55) / 1.55 / total;
  const ring = (f: (p: THREE.Vector2, nx: number, ny: number) => [number, number, number, number, number, number], u: boolean): number => {
    const s = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const a = P[(i + n - 1) % n], b = P[(i + 1) % n], tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty);
      const v = f(P[i % n], ty / l, -tx / l);
      pos.push(v[0], v[1], v[2]); nor.push(v[3], v[4], v[5]); col.push(c.r, c.g, c.b); mat.push(200, 40, 0, 0); au.push(u ? 0.01 + (i / n) * total * cyc : 0);
    }
    return s;
  };
  const join = (a: number, b: number): void => { for (let i = 0; i < n; i++) idx.push(a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1); };
  const b = 0.07;
  const o0 = ring((p, x, y) => [p.x, p.y, z0 + b, x, y, 0], true), o1 = ring((p, x, y) => [p.x, p.y, z1 - b, x, y, 0], true);
  join(o1, o0);
  const e0 = ring((p, x, y) => [p.x, p.y, z1 - b, x * 0.7, y * 0.7, 0.7], true), e1 = ring((p, x, y) => [p.x - x * b, p.y - y * b, z1, 0, 0, 1], true), e2 = ring((p, x, y) => [p.x - x * thick, p.y - y * thick, z1, 0, 0, 1], true);
  join(e1, e0); join(e2, e1);
  const g0 = ring((p, x, y) => [p.x, p.y, z0 + b, x * 0.7, y * 0.7, -0.7], true), g1 = ring((p, x, y) => [p.x - x * b, p.y - y * b, z0, 0, 0, -1], true), g2 = ring((p, x, y) => [p.x - x * thick, p.y - y * thick, z0, 0, 0, -1], true);
  join(g0, g1); join(g1, g2);
  const i0 = ring((p, x, y) => [p.x - x * thick, p.y - y * thick, z0, -x, -y, 0], false), i1 = ring((p, x, y) => [p.x - x * thick, p.y - y * thick, z1, -x, -y, 0], false);
  join(i0, i1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(mat), 4, true)); g.setAttribute('aU', new THREE.Float32BufferAttribute(au, 1)); g.setIndex(idx);
  return g;
}
/** Joins two geometries that share the same attribute layout. */
export function join(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const k of Object.keys(a.attributes)) {
    const x = a.attributes[k] as THREE.BufferAttribute, y = b.attributes[k] as THREE.BufferAttribute, C = x.array.constructor as new (n: number) => Float32Array;
    const arr = new C(x.array.length + y.array.length); arr.set(x.array as Float32Array); arr.set(y.array as Float32Array, x.array.length);
    g.setAttribute(k, new THREE.BufferAttribute(arr, x.itemSize, x.normalized));
  }
  const i = [...(a.index!.array as Uint16Array)], n = a.attributes.position.count;
  for (const k of b.index!.array as Uint16Array) i.push(k + n);
  g.setIndex(i);
  return g;
}

const WHEELS: [number, number, number][] = [[-2.04, -1.2, 0.7], [-0.76, -1.52, 0.68], [0.76, -1.52, 0.68], [2.04, -1.2, 0.7]];
const trackGeo = () => cached('track', () => join(belt(WHEELS, 0.84, 1.9, 0.27), belt(WHEELS, -1.9, -0.84, 0.27)));
const wheelGeo = () => cached('wheel', () => {
  const k = new Kit(0.9);
  k.drum(0.47, 0.98, { c: '#4a4f5e', r: 0.55, m: 0.3, rot: [90, 0, 0] });
  k.both(s => { k.drum(0.36, 0.12, { c: CREAM, r: 0.45, at: [0, 0, 0.48 * s], rot: [90, 0, 0] }); k.ball(0.12, { c: '#ffffff', paint: 0.6, at: [0, 0, 0.55 * s] }); for (let i = 0; i < 5; i++) k.ball(0.062, { c: DARK, r: 0.6, at: [Math.cos(i * 1.257) * 0.235, Math.sin(i * 1.257) * 0.235, 0.54 * s] }); });
  return k.bake();
});
const hullGeo = () => cached('hull', () => {
  const k = new Kit();
  k.ext([[-2.1, -0.6], [-1.9, -1.45], [1.75, -1.45], [2.3, -0.75], [2.2, -0.5], [-2.1, -0.5]], 1.76, 0.08, { c: DARK, r: 0.6, m: 0.2 });
  k.ext([[-2.5, -0.66], [-2.56, -0.02], [-2.2, 0.32], [1.05, 0.32], [2.5, -0.26], [2.62, -0.66]], 3.5, 0.17, { c: CREAM, paint: 1 });
  k.both(s => { k.ext(hull2d(WHEELS, -0.16).map(p => [p.x, p.y] as [number, number]), 0.1, 0.02, { c: '#23252e', r: 0.8, at: [0, 0, 0.95 * s] }); });
  // Mudguards, engine deck and everything a tank picks up along the way.
  k.both(s => {
    k.box(0.62, 0.12, 0.98, { c: CREAM, paint: 1, at: [2.78, -0.78, 1.3 * s], rot: [0, 0, -38] });
    k.box(0.62, 0.12, 0.98, { c: CREAM, paint: 1, at: [-2.74, -0.78, 1.3 * s], rot: [0, 0, 38] });
    k.drum(0.24, 0.22, { c: STEEL, r: 0.35, m: 0.7, at: [2.2, 0.06, 1.12 * s], rot: [0, 0, -66] });
    k.drum(0.18, 0.06, { c: '#fff2c4', r: 0.2, e: 0.75, at: [2.31, 0.11, 1.12 * s], rot: [0, 0, -66] });
    k.tube([[-2.1, 0.1, 1.02 * s], [-2.55, 0.34, 1.02 * s], [-2.72, 0.86, 1.02 * s]], 0.14, { c: '#7b6a5c', r: 0.5, m: 0.7 });
    k.torus(0.14, 0.05, { c: '#4c423c', r: 0.6, m: 0.6, at: [-2.73, 0.9, 1.02 * s], rot: [96, 0, 0] });
    for (let i = 0; i < 6; i++) k.ball(0.065, { c: STEEL, r: 0.35, m: 0.8, at: [-2.1 + i * 0.8, -0.5, 1.75 * s], s: [1, 1, 0.6] });
    k.torus(0.13, 0.045, { c: STEEL, r: 0.4, m: 0.8, at: [2.66, -0.5, 0.55 * s], rot: [0, 90, 0] });
  });
  for (let i = 0; i < 4; i++) k.box(0.1, 0.09, 1.5, { c: DARK, r: 0.6, at: [-2.02 + i * 0.2, 0.33, 0], round: 0.03 });
  k.cap(0.23, 1.5, { c: '#d9c49a', r: 0.95, at: [-1.28, 0.5, 0], rot: [90, 0, 0] });
  k.both(s => { k.torus(0.235, 0.035, { c: '#7a4a2a', r: 0.7, at: [-1.28, 0.5, 0.5 * s] }); });
  return k.bake();
});
const turretGeo = () => cached('turret', () => {
  const k = new Kit();
  k.drum(1.46, 0.2, { c: STEEL, r: 0.4, m: 0.6, at: [0, 0.38, 0], round: 0.06 });
  k.lathe([[0, 0.42], [1.42, 0.42], [1.56, 0.52], [1.6, 0.7], [1.52, 0.95], [1.3, 1.17], [1.0, 1.28], [0, 1.32]], { c: CREAM, paint: 1, s: [1.04, 1, 0.98] });
  k.torus(0.84, 0.13, { c: STEEL, r: 0.35, m: 0.7, at: [-0.52, 1.32, 0], rot: [90, 0, 0] });
  k.drum(0.8, 0.05, { c: '#17161c', r: 1, at: [-0.52, 1.32, 0] });
  k.group([-1.42, 1.66, 0], [0, 0, 70], 1, () => { k.drum(0.8, 0.16, { c: CREAM, paint: 1, round: 0.07 }); k.torus(0.52, 0.05, { c: STEEL, r: 0.4, m: 0.7, at: [0, -0.09, 0], rot: [90, 0, 0] }); });
  k.both(s => { for (let i = 0; i < 3; i++) k.cyl(0.1, 0.12, 0.42, { c: STEEL, r: 0.4, m: 0.6, at: [0.5 + i * 0.25, 1.0 - i * 0.08, (1.32 - i * 0.1) * s], rot: [38 * s, 0, -34] }); });
  return k.bake();
});
const barrelGeo = () => cached('barrel', () => {
  const k = new Kit();
  k.ball(0.62, { c: CREAM, paint: 1, at: [1.12, 0, 0], s: [0.85, 0.95, 1.12] });
  k.cyl(0.42, 0.34, 1.7, { c: STEEL, r: 0.35, m: 0.65, at: [2.15, 0, 0], rot: [0, 0, -90] });
  k.cyl(0.41, 0.4, 0.3, { c: CREAM, r: 0.4, at: [2.3, 0, 0], rot: [0, 0, -90] });
  k.cyl(0.4, 0.39, 0.14, { c: '#ffffff', paint: 0.6, at: [2.62, 0, 0], rot: [0, 0, -90] });
  k.drum(0.52, 0.6, { c: STEEL, r: 0.32, m: 0.75, at: [3.2, 0, 0], rot: [0, 0, -90], round: 0.12 });
  k.drum(0.35, 0.04, { c: '#0d0c10', r: 1, at: [3.5, 0, 0], rot: [0, 0, -90], round: 0.01 });
  k.torus(0.35, 0.05, { c: '#2b2e38', r: 0.3, m: 0.8, at: [3.5, 0, 0], rot: [0, 90, 0] });
  return k.bake();
});
const poleGeo = () => cached('pole', () => { const k = new Kit(0.7); k.cyl(0.05, 0.03, 2.7, { c: '#c9cfdb', r: 0.3, m: 0.8, at: [0, 1.35, 0] }); k.ball(0.09, { c: '#ffd35c', r: 0.2, m: 1, at: [0, 2.72, 0] }); return k.bake(); });

const FLAG_VS = /* glsl */`uniform float uT,uWind; varying vec2 vU; varying float vSh; void main(){ vU=uv; vec3 p=position; float k=uv.x; float w=clamp(abs(uWind)/8.,.12,1.); float a=sin(uT*(3.+6.*w)-k*5.)*k*(.1+.28*w); p.z+=a; p.y+=sin(uT*(2.4+4.*w)-k*4.)*k*.07-k*k*(1.-w)*.75; p.x*=mix(.62,1.,w); vSh=cos(uT*(3.+6.*w)-k*5.)*k*.35; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`;
const FLAG_FS = /* glsl */`uniform vec3 uC,uLit; varying vec2 vU; varying float vSh; void main(){ float cut=1.-abs(vU.y-.5)*2.; if(vU.x>.74+.26*(1.-cut)&&cut>0.&&vU.x>1.-cut*.0-.26*cut)discard; vec3 c=uC; float s=step(.36,abs(vU.y-.5)); c=mix(c,vec3(1.,.95,.86),s*.0+step(length((vU-vec2(.34,.5))*vec2(1.35,1.)),.2)); c*=(.92+vSh)*uLit; gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/** How big the critter is compared to its tank. */
const SIZE = 1.32;
const damp = (a: number, b: number, k: number, dt: number): number => a + (b - a) * (1 - Math.exp(-k * dt));
class Spring {
  v = 0; x: number; k: number; d: number;
  constructor(x = 0, k = 160, d = 14) { this.x = x; this.k = k; this.d = d; }
  to(t: number, dt: number): number { const n = Math.max(1, Math.ceil(dt / 0.012)); for (let i = 0; i < n; i++) { this.v += (this.k * (t - this.x) - this.d * this.v) * (dt / n); this.x += this.v * (dt / n); } return this.x; }
}

export interface RigInput {
  /** Direction the hull drives in and the aim angle in degrees (0 right, 90 up). */
  face: number; aim: number;
  /** Ground slope in radians and how far the tank moved this frame. */
  slope: number; dx: number; dy: number;
  ground: boolean;
  /** Point to look at, relative to the tank, or null for straight ahead. */
  look: { x: number; y: number } | null;
  mood: Mood; wind: number; frozen: boolean; dirt: number; hold: boolean;
}

export class TankRig {
  root = new THREE.Group();
  /** Tilts with the ground; the root only holds the position. */
  body = new THREE.Group();
  hullG = new THREE.Group();
  turretG = new THREE.Group();
  barrelG = new THREE.Group();
  critter = new THREE.Group();
  head = new THREE.Group();
  hatG = new THREE.Group();
  paws: THREE.Mesh[] = [];
  mat: THREE.MeshStandardMaterial;
  u: ToyU;
  eye: EyeU;
  flagU: Record<string, THREE.IUniform>;
  private wheels: THREE.InstancedMesh;
  private mouth: THREE.Mesh;
  private jaw: V3;
  private yaw = 0; private hullYaw = 0; private elev = 45;
  private tilt = new Spring(0, 130, 13); private bounce = new Spring(0, 230, 13); private recoil = new Spring(0, 260, 22); private nod = new Spring(0, 120, 9); private squash = new Spring(0, 300, 14);
  private spin = 0; private blink = 2; private t = Math.random() * 20;
  private duck = 0; private lean = 0; private cheer = 0; private yaw3 = 0; private hy = 0;
  private wasGround = true; private talkT = 0;
  readonly critterId: string;

  constructor(critter: string, paint: string, hat: string, team: string, scale = 1) {
    this.critterId = critter;
    this.u = toyU();
    setPaint(this.u, team, paint);
    this.mat = toyMat(this.u);
    const mesh = (g: THREE.BufferGeometry, p: THREE.Object3D): THREE.Mesh => { const m = new THREE.Mesh(g, this.mat); m.castShadow = true; m.receiveShadow = true; p.add(m); return m; };
    this.root.add(this.body);
    this.body.add(this.hullG, this.turretG);
    this.root.scale.setScalar(scale);
    mesh(trackGeo(), this.hullG); mesh(hullGeo(), this.hullG);
    this.wheels = new THREE.InstancedMesh(wheelGeo(), this.mat, 8);
    this.wheels.castShadow = true;
    this.hullG.add(this.wheels);
    mesh(turretGeo(), this.turretG);
    this.barrelG.position.set(0, 0.9, 0);
    this.turretG.add(this.barrelG);
    mesh(barrelGeo(), this.barrelG);

    // Pennant that doubles as a wind sock.
    const pole = mesh(poleGeo(), this.hullG);
    pole.position.set(-2.12, 0.3, -1.25);
    this.flagU = { uT: { value: 0 }, uWind: { value: 4 }, uC: { value: new THREE.Color(team) }, uLit: this.lit() };
    const fg = new THREE.PlaneGeometry(1.7, 0.95, 12, 3); fg.translate(0.85, 0, 0);
    const flag = new THREE.Mesh(fg, new THREE.ShaderMaterial({ uniforms: this.flagU, vertexShader: FLAG_VS, fragmentShader: FLAG_FS, side: THREE.DoubleSide }));
    flag.name = 'flag';
    this.body.add(flag);

    // The driver.
    this.turretG.add(this.critter);
    this.critter.position.set(-0.52, 1.52, 0);
    mesh(bodyModel(critter), this.critter);
    const h = headModel(critter);
    this.head.position.set(0.06, 0.72, 0);
    this.critter.add(this.head);
    mesh(h.geo, this.head);
    const e = eyeMesh(h);
    this.eye = e.u;
    this.head.add(e.mesh);
    this.jaw = h.mouth;
    this.mouth = new THREE.Mesh(cached('mouth', () => { const k = new Kit(0.8); k.ball(1, { c: '#5a1622', r: 0.5 }); k.ball(0.62, { c: '#f0707e', r: 0.5, at: [0.3, -0.5, 0], s: [1, 0.6, 1] }); return k.bake(); }), this.mat);
    this.mouth.position.set(...h.mouth);
    this.mouth.scale.setScalar(0.001);
    this.mouth.userData.r = h.mouthR;
    this.head.add(this.mouth);
    const hg = hatModel(hat);
    if (hg) { mesh(hg, this.hatG); this.hatG.position.set(h.hatX, h.top, 0); this.hatG.scale.setScalar(h.hat); this.head.add(this.hatG); }
    for (const s of [1, -1]) { const p = mesh(pawModel(critter), this.critter); p.userData.s = s; this.paws.push(p); }
    this.critter.scale.setScalar(SIZE);
    this.spinWheels(0);
  }
  private lit(): THREE.IUniform { return LIT_REF; }

  private spinWheels(a: number): void {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a)), one = new THREE.Vector3(1, 1, 1);
    let i = 0;
    for (const z of [1.36, -1.36]) for (const [x, y] of WHEELS) this.wheels.setMatrixAt(i++, M.compose(new THREE.Vector3(x, y, z), q, one));
    this.wheels.instanceMatrix.needsUpdate = true;
  }

  /** Reactions the view triggers. */
  shoot(power = 1): void { this.recoil.v -= 16 * power; this.tilt.v += 2.6 * power * (Math.cos(this.elev * Math.PI / 180) >= 0 ? 1 : -1); this.bounce.v -= 4 * power; this.nod.v -= 6 * power; }
  thump(v: number): void { this.bounce.v -= Math.min(16, v * 0.7); this.nod.v += Math.min(9, v * 0.35); this.squash.v -= Math.min(7, v * 0.3); }
  jolt(x: number): void { this.tilt.v += x; this.nod.v += x * 2; }
  cheerFor(s: number): void { this.cheer = Math.max(this.cheer, s); }
  duckFor(k: number): void { this.duck = Math.max(this.duck, k); }
  talk(s: number): void { this.talkT = Math.max(this.talkT, s); }
  snapAim(face: number, aim: number): void { this.elev = aim; this.yaw = Math.cos(aim * Math.PI / 180) >= 0 ? 0 : Math.PI; this.hullYaw = face >= 0 ? 0 : Math.PI; }

  update(dt: number, s: RigInput): void {
    this.t += dt;
    const t = this.t, frozen = s.frozen;
    // Hull: tilt with the ground, bob on its suspension, turn around when it reverses.
    const slope = this.tilt.to(s.slope, dt), b = this.bounce.to(0, dt), sq = this.squash.to(0, dt);
    this.body.rotation.z = slope;
    this.body.position.y = Math.max(-0.35, Math.min(0.5, b * 0.12));
    const dir = s.face >= 0 ? 0 : Math.PI;
    this.hullYaw = damp(this.hullYaw, dir, 11, dt);
    this.hullG.rotation.y = this.hullYaw;
    const face = Math.cos(this.hullYaw) >= 0 ? 1 : -1;
    if (s.ground && s.dx !== 0) {
      this.spin -= (s.dx * face) / 0.6; this.u.uBelt.value += s.dx * face * 1.55;
      this.spinWheels(this.spin);
      this.bounce.v += (Math.random() - 0.5) * Math.min(3, Math.abs(s.dx) * 14); this.nod.v += (Math.random() - 0.5) * 1.6;
    }
    this.hullG.scale.set(1 - sq * 0.05, 1 + sq * 0.09, 1);

    // Turret and barrel follow the aim, seen from the hull's tilted frame.
    this.elev = damp(this.elev, s.aim, 26, dt);
    const local = this.elev * Math.PI / 180 - slope, left = Math.cos(local) < 0;
    this.yaw = damp(this.yaw, left ? Math.PI : 0, 13, dt);
    this.turretG.rotation.y = this.yaw;
    this.barrelG.rotation.z = left ? Math.PI - local : local;
    const rc = this.recoil.to(0, dt);
    this.barrelG.children[0].position.x = Math.max(-1.1, Math.min(0.15, rc * 0.12));
    this.barrelG.children[0].scale.set(1, 1 - rc * 0.02, 1 - rc * 0.02);

    // Critter: breathe, sway, look around, duck and cheer.
    const side = Math.cos(this.yaw) >= 0 ? 1 : -1;
    const steep = Math.max(0, Math.min(1, (Math.sin(local) - 0.72) / 0.26));
    this.lean = damp(this.lean, steep, 8, dt);
    this.duck = Math.max(0, this.duck - dt * 1.6);
    this.cheer = Math.max(0, this.cheer - dt);
    this.hy = damp(this.hy, this.duck > 0 ? -0.72 : 0, 12, dt);
    const hop = this.cheer > 0 ? Math.abs(Math.sin(t * 11)) * 0.32 : 0, breath = frozen ? 0 : Math.sin(t * 2.4);
    const nod = this.nod.to(0, dt);
    this.critter.position.set(-0.52 - this.lean * 0.55, 1.5 + this.hy + hop + breath * 0.02, -this.lean * 0.25 * side);
    this.critter.rotation.z = this.lean * 0.28 + nod * 0.03;
    this.critter.scale.set(SIZE, SIZE * (1 + breath * 0.012 + hop * 0.12), SIZE);

    let lx = 0.35, ly = 0;
    if (s.look) { const l = Math.hypot(s.look.x, s.look.y) || 1; lx = (s.look.x / l) * side; ly = s.look.y / l; }
    // Three-quarter view towards the camera, more when talking to the player.
    const want = (s.mood === 'happy' || this.talkT > 0 ? 62 : lx < -0.2 ? 108 : 52) * Math.PI / 180;
    this.yaw3 = damp(this.yaw3, want, 7, dt);
    this.head.rotation.set(0, 0, 0);
    this.head.rotateY(-this.yaw3 * side);
    this.head.rotateZ(Math.max(-0.35, Math.min(0.75, ly * 0.6)) + nod * 0.05 + (frozen ? 0 : Math.sin(t * 1.7) * 0.02) - slope * side * 0.35);
    this.head.rotateX((frozen ? 0 : Math.sin(t * 1.1 + 2) * 0.03) + (this.cheer > 0 ? Math.sin(t * 11) * 0.12 : 0));
    this.hatG.rotation.z = nod * -0.04;
    this.hatG.position.y = headModel(this.critterId).top + Math.max(0, hop * 0.2 - nod * 0.015);

    const up = this.cheer > 0 ? 1 : 0;
    for (const p of this.paws) {
      const k = p.userData.s as number;
      const y = up ? 0.55 + Math.sin(t * 11 + k) * 0.18 : -0.06 - this.hy * 0.9;
      p.position.x = damp(p.position.x, up ? 0.25 : 0.72, 14, dt); p.position.y = damp(p.position.y, y, 16, dt); p.position.z = damp(p.position.z, (up ? 1.02 : 0.56) * k, 14, dt);
      p.rotation.z = up ? 0.9 : 0;
    }

    // Eyes and mouth.
    const e = this.eye;
    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 1.6 + Math.random() * 3.4;
    const shut = this.blink < 0 && !frozen ? 1 : 0;
    const M = MOODS[s.mood];
    const lookX = s.look ? (lx * Math.sin(this.yaw3) > 0 ? -1 : 1) * Math.min(1, Math.abs(lx)) * 0.55 : -0.25;
    e.uLook.value.x = damp(e.uLook.value.x, lookX * side * (side > 0 ? 1 : 1), 14, dt); e.uLook.value.y = damp(e.uLook.value.y, Math.max(-0.8, Math.min(0.9, ly * 0.9)), 14, dt);
    e.uLid.value = damp(e.uLid.value, Math.max(M.lid, shut), shut ? 40 : 18, dt); e.uLow.value = damp(e.uLow.value, M.low, 14, dt); e.uTilt.value = damp(e.uTilt.value, M.tilt * side, 14, dt);
    e.uPup.value = damp(e.uPup.value, headModel(this.critterId).pupil * M.pup, 14, dt); e.uMode.value = M.mode; e.uTime.value = t;
    this.talkT = Math.max(0, this.talkT - dt);
    const open = this.talkT > 0 ? 0.35 + 0.65 * Math.abs(Math.sin(t * 17) * Math.sin(t * 7.3)) : this.cheer > 0 ? 0.9 : M.mouth;
    const r = this.mouth.userData.r as number, sc = damp(this.mouth.scale.y / r, open, 22, dt);
    this.mouth.scale.set(r * (0.5 + 0.4 * Math.min(1, sc)), Math.max(0.001, r * sc), r * (0.75 + 0.35 * sc) * (sc < 0.04 ? 0.01 : 1));
    this.mouth.position.set(this.jaw[0], this.jaw[1] - sc * r * 0.25, this.jaw[2]);

    // Flag streams downwind whatever way the tank faces.
    const flag = this.body.getObjectByName('flag')!, ch = Math.cos(this.hullYaw), sh = Math.sin(this.hullYaw);
    flag.position.set(-2.12 * ch - 1.25 * sh * 0, 0.3 + 2.18, -1.25);
    flag.position.x = -2.12 * ch + -1.25 * sh; flag.position.z = 2.12 * sh - 1.25 * ch;
    flag.rotation.y = s.wind >= 0 ? 0 : Math.PI; flag.rotation.z = -slope * 0.6;
    this.flagU.uT.value = t; this.flagU.uWind.value = frozen ? 0 : s.wind;

    this.u.uFrost.value = damp(this.u.uFrost.value, frozen ? 1 : 0, 6, dt); this.u.uDirt.value = damp(this.u.uDirt.value, s.dirt, 3, dt); this.u.uFlash.value = Math.max(0, this.u.uFlash.value - dt * 6);
    if (s.ground && !this.wasGround) this.squash.v -= 2;
    this.wasGround = s.ground;
  }
  flash(k = 0.8, c = '#ffffff'): void { this.u.uFlash.value = k; this.u.uFlashC.value.set(c); }
  dispose(): void { this.mat.dispose(); this.wheels.dispose(); this.root.removeFromParent(); }
}
const MOODS: Record<Mood, { lid: number; low: number; tilt: number; pup: number; mode: number; mouth: number }> = {
  calm: { lid: 0.16, low: 0, tilt: 0.05, pup: 1, mode: 0, mouth: 0 }, angry: { lid: 0.36, low: 0.14, tilt: 0.52, pup: 0.95, mode: 0, mouth: 0 }, worry: { lid: 0.12, low: 0.05, tilt: -0.4, pup: 0.8, mode: 0, mouth: 0.25 },
  happy: { lid: 0, low: 0, tilt: 0, pup: 1, mode: 3, mouth: 0.7 }, dizzy: { lid: 0, low: 0, tilt: 0, pup: 1, mode: 2, mouth: 0.45 }, ko: { lid: 0, low: 0, tilt: 0, pup: 1, mode: 1, mouth: 0.6 },
  smug: { lid: 0.46, low: 0.3, tilt: 0.12, pup: 1, mode: 0, mouth: 0 }, shock: { lid: 0, low: 0, tilt: 0, pup: 0.55, mode: 0, mouth: 0.9 }, sleep: { lid: 1, low: 0, tilt: 0, pup: 1, mode: 0, mouth: 0.1 },
};
import { LIT as LIT_REF } from './critterModel.ts';
