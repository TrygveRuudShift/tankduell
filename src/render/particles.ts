/** Sprites, chunks of debris, beams and ribbons. All simulated on the CPU and drawn in three calls. */
import * as THREE from 'three';
import type { Terrain } from '../sim/terrain.ts';

/** Tiles in the sprite atlas. */
export const T = { glow: 0, puff: 1, spark: 2, star: 3, ring: 4, flame: 5, bubble: 6, flake: 7, leaf: 8, feather: 9, paper: 10, drop: 11, heart: 12, note: 13, dust: 14, bolt: 15, dot: 16, sight: 17, chevron: 18, zed: 19, skull: 20, bang: 21, dash: 22, swirl: 23, pixel: 24 } as const;
const G = 5, CELL = 204;

function atlas(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = G * CELL;
  const c = cv.getContext('2d')!;
  const at = (i: number, f: () => void): void => { c.save(); c.translate((i % G) * CELL + CELL / 2, Math.floor(i / G) * CELL + CELL / 2); c.scale(CELL / 256, CELL / 256); c.beginPath(); c.rect(-126, -126, 252, 252); c.clip(); f(); c.restore(); };
  const rad = (r: number, stops: [number, string][], x = 0, y = 0, r0 = 0): void => { const g = c.createRadialGradient(x, y, r0, x, y, r); for (const [k, v] of stops) g.addColorStop(k, v); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  at(T.glow, () => rad(124, [[0, 'rgba(255,255,255,1)'], [0.08, 'rgba(255,255,255,.7)'], [0.2, 'rgba(255,255,255,.34)'], [0.4, 'rgba(255,255,255,.12)'], [0.68, 'rgba(255,255,255,.03)'], [1, 'rgba(255,255,255,0)']]));
  // Cotton-ball puff: lit from the upper left, like everything else on the set.
  const puff = (lumps: [number, number, number][], soft: number): void => {
    for (const [x, y, r] of lumps) rad(r, [[0, 'rgba(255,255,255,1)'], [1 - soft, 'rgba(214,214,222,1)'], [1, 'rgba(200,200,212,0)']], x, y);
    for (const [x, y, r] of lumps) rad(r * 0.72, [[0, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']], x - r * 0.24, y - r * 0.3);
  };
  at(T.puff, () => puff([[34, 28, 62], [-40, 26, 60], [0, -34, 68], [46, -22, 48], [-48, -20, 46], [2, 34, 62], [0, 0, 74]], 0.16));
  at(T.dust, () => puff([[30, 10, 60], [-34, 14, 58], [0, -14, 66]], 0.55));
  at(T.spark, () => { const g = c.createLinearGradient(-118, 0, 118, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.75, 'rgba(255,255,255,.9)'); g.addColorStop(1, '#fff'); c.fillStyle = g; c.beginPath(); c.moveTo(-118, 0); c.quadraticCurveTo(60, -26, 104, -14); c.quadraticCurveTo(122, 0, 104, 14); c.quadraticCurveTo(60, 26, -118, 0); c.fill(); });
  const star = (n: number, R: number, r: number): void => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, k = i % 2 ? r : R; c.lineTo(Math.cos(a) * k, Math.sin(a) * k); } c.closePath(); };
  at(T.star, () => { c.lineJoin = 'round'; c.fillStyle = c.strokeStyle = '#fff'; c.lineWidth = 16; star(5, 98, 44); c.fill(); c.stroke(); });
  at(T.ring, () => { for (let i = 0; i < 26; i++) { c.strokeStyle = `rgba(255,255,255,${0.02 + 0.055 * (i / 26)})`; c.lineWidth = 30 - i; c.beginPath(); c.arc(0, 0, 100, 0, 7); c.stroke(); } });
  at(T.flame, () => { rad(100, [[0, '#fff'], [0.55, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']], 0, 24); c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.moveTo(-62, 30); c.quadraticCurveTo(-60, -40, 6, -118); c.quadraticCurveTo(8, -56, 62, 26); c.fill(); });
  at(T.bubble, () => { rad(104, [[0, 'rgba(255,255,255,.06)'], [0.78, 'rgba(255,255,255,.16)'], [0.93, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]); rad(26, [[0, '#fff'], [1, 'rgba(255,255,255,0)']], -40, -44); });
  at(T.flake, () => { c.strokeStyle = '#fff'; c.lineWidth = 15; c.lineCap = 'round'; for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -104); c.moveTo(0, -64); c.lineTo(30, -92); c.moveTo(0, -64); c.lineTo(-30, -92); c.stroke(); } });
  at(T.leaf, () => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-104, 40); c.quadraticCurveTo(-60, -80, 104, -52); c.quadraticCurveTo(60, 80, -104, 40); c.fill(); c.strokeStyle = 'rgba(120,120,120,.6)'; c.lineWidth = 8; c.beginPath(); c.moveTo(-100, 38); c.quadraticCurveTo(0, 0, 96, -48); c.stroke(); });
  at(T.feather, () => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-112, 34); c.quadraticCurveTo(-20, -76, 112, -40); c.quadraticCurveTo(60, 40, -80, 48); c.fill(); c.strokeStyle = 'rgba(150,150,160,.8)'; c.lineWidth = 7; c.beginPath(); c.moveTo(-118, 44); c.quadraticCurveTo(0, 10, 104, -38); c.stroke(); });
  at(T.paper, () => { c.fillStyle = '#fff'; c.fillRect(-84, -48, 168, 96); });
  at(T.drop, () => { rad(72, [[0, '#fff'], [0.85, '#fff'], [1, 'rgba(255,255,255,0)']], 28, 0); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-116, 0); c.lineTo(20, -66); c.lineTo(20, 66); c.fill(); });
  at(T.heart, () => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, 96); c.bezierCurveTo(-150, -10, -76, -118, 0, -48); c.bezierCurveTo(76, -118, 150, -10, 0, 96); c.fill(); });
  at(T.note, () => { c.fillStyle = c.strokeStyle = '#fff'; c.lineWidth = 17; c.beginPath(); c.ellipse(-46, 66, 36, 26, -0.4, 0, 7); c.fill(); c.beginPath(); c.ellipse(56, 44, 36, 26, -0.4, 0, 7); c.fill(); c.beginPath(); c.moveTo(-18, 62); c.lineTo(-18, -72); c.lineTo(84, -96); c.lineTo(84, 40); c.stroke(); c.lineWidth = 34; c.beginPath(); c.moveTo(-18, -62); c.lineTo(84, -86); c.stroke(); });
  at(T.bolt, () => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(24, -116); c.lineTo(-56, 14); c.lineTo(-6, 14); c.lineTo(-30, 116); c.lineTo(58, -26); c.lineTo(8, -26); c.closePath(); c.fill(); });
  // Crisp marks for the aim guide: light with a dark outline so they read on any background.
  const ink = 'rgba(24,20,34,.9)';
  at(T.dot, () => { c.fillStyle = ink; c.beginPath(); c.arc(0, 0, 112, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 80, 0, 7); c.fill(); });
  at(T.sight, () => { for (const [st, w] of [[ink, 34], ['#fff', 16]] as [string, number][]) { c.strokeStyle = st; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, 74, 0, 7); c.stroke(); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(0, -54); c.lineTo(0, -106); c.stroke(); } } c.fillStyle = ink; c.beginPath(); c.arc(0, 0, 20, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 11, 0, 7); c.fill(); });
  at(T.chevron, () => { c.lineJoin = c.lineCap = 'round'; for (const [st, w] of [[ink, 62], ['#fff', 34]] as [string, number][]) { c.strokeStyle = st; c.lineWidth = w; c.beginPath(); c.moveTo(-40, -72); c.lineTo(38, 0); c.lineTo(-40, 72); c.stroke(); } });
  at(T.zed, () => { c.lineJoin = c.lineCap = 'round'; for (const [st, w] of [[ink, 58], ['#fff', 32]] as [string, number][]) { c.strokeStyle = st; c.lineWidth = w; c.beginPath(); c.moveTo(-58, -66); c.lineTo(58, -66); c.lineTo(-58, 66); c.lineTo(58, 66); c.stroke(); } });
  at(T.skull, () => { c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -18, 78, 0, 7); c.fill(); c.fillRect(-44, 30, 88, 56); c.fillStyle = ink; for (const x of [-32, 32]) { c.beginPath(); c.arc(x, -12, 22, 0, 7); c.fill(); } c.fillRect(-20, 58, 8, 30); c.fillRect(12, 58, 8, 30); });
  at(T.bang, () => { c.lineCap = 'round'; for (const [st, w] of [[ink, 66], ['#fff', 38]] as [string, number][]) { c.strokeStyle = st; c.lineWidth = w; c.beginPath(); c.moveTo(0, -84); c.lineTo(0, 18); c.moveTo(0, 82); c.lineTo(0, 83); c.stroke(); } });
  at(T.dash, () => { c.lineCap = 'round'; for (const [st, w] of [[ink, 70], ['#fff', 40]] as [string, number][]) { c.strokeStyle = st; c.lineWidth = w; c.beginPath(); c.moveTo(-76, 0); c.lineTo(76, 0); c.stroke(); } });
  at(T.swirl, () => { c.lineCap = 'round'; for (let a = 0; a < 3; a++) { c.rotate((Math.PI * 2) / 3); for (let i = 0; i < 40; i++) { const u = i / 40, an = u * 3.6, r = 14 + u * 100; c.fillStyle = `rgba(255,255,255,${(1 - u) * 0.8})`; c.beginPath(); c.arc(Math.cos(an) * r, Math.sin(an) * r, 6 + (1 - u) * 15, 0, 7); c.fill(); } } });
  at(T.pixel, () => { c.fillStyle = '#fff'; c.fillRect(-76, -76, 152, 152); });
  const t = new THREE.CanvasTexture(cv);
  t.premultiplyAlpha = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2;
  return t;
}

export interface Spec {
  x: number; y: number; z?: number; vx?: number; vy?: number; vz?: number;
  life: number; delay?: number;
  /** Size now and at the end of its life. */
  s: number; s1?: number;
  tile: number; rot?: number; spin?: number;
  /** Up to three colours it moves through. */
  c: readonly (readonly [number, number, number])[];
  a?: number; a1?: number; fadeIn?: number;
  g?: number; drag?: number; wind?: number;
  /** 1 = pure light, 0 = paint. */
  add?: number; glow?: number;
  /** Points along its velocity and stretches with speed. */
  dir?: number; flip?: number;
  /** Dies when it hits the ground, or lies there. */
  hit?: 0 | 1 | 2;
}
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; s1: number; tile: number; rot: number; spin: number; c: Spec['c']; a: number; a1: number; fi: number; g: number; drag: number; wind: number; add: number; glow: number; dir: number; flip: number; hit: number }

const VS = /* glsl */`
attribute vec4 iPos,iCol,iMisc; varying vec2 vU; varying vec4 vC; varying float vAdd; uniform vec3 uRight,uUp;
void main(){ float c=cos(iMisc.x),s=sin(iMisc.x); vec2 q=position.xy*vec2(iMisc.w,1.); q=vec2(c*q.x-s*q.y,s*q.x+c*q.y)*iPos.w; vec3 p=iPos.xyz+uRight*q.x+uUp*q.y;
 float t=floor(iMisc.y+.5); vec2 cell=vec2(mod(t,5.),4.-floor(t/5.)); vU=(cell+uv*.985+.0075)*.2; vC=iCol; vAdd=iMisc.z; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; vec4 b=projectionMatrix*vec4(v.xy,v.z+iPos.w*.11+step(6.,iPos.w)*vAdd*4.,1.); gl_Position.z=b.z/b.w*gl_Position.w; }`;
const FS = /* glsl */`uniform sampler2D tA; varying vec2 vU; varying vec4 vC; varying float vAdd;
void main(){ vec4 t=texture2D(tA,vU); float a=t.a*vC.a; if(a<.004)discard; vec3 c=t.rgb/max(t.a,.004)*vC.rgb; gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-vAdd*.86)); }`;
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

export class Particles {
  mesh: THREE.Mesh;
  /** Scales how many are spawned, set from the quality tier. */
  density = 1;
  private max: number;
  private list: P[] = [];
  private free: P[] = [];
  private ip: THREE.InstancedBufferAttribute; private ic: THREE.InstancedBufferAttribute; private im: THREE.InstancedBufferAttribute;
  private geo = new THREE.InstancedBufferGeometry();
  private U: Record<string, THREE.IUniform>;
  constructor(max: number) {
    this.max = max;
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    this.geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (): THREE.InstancedBufferAttribute => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.ip = at(); this.ic = at(); this.im = at();
    this.geo.setAttribute('iPos', this.ip); this.geo.setAttribute('iCol', this.ic); this.geo.setAttribute('iMisc', this.im);
    this.U = { tA: { value: atlas() }, uRight: { value: new THREE.Vector3(1, 0, 0) }, uUp: { value: new THREE.Vector3(0, 1, 0) } };
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }
  add(o: Spec): void {
    if (this.list.length >= this.max - 420) return;
    const p = this.free.pop() ?? ({} as P);
    p.x = o.x; p.y = o.y; p.z = o.z ?? 0.5; p.vx = o.vx ?? 0; p.vy = o.vy ?? 0; p.vz = o.vz ?? 0; p.t = -(o.delay ?? 0); p.life = o.life; p.s = o.s; p.s1 = o.s1 ?? o.s; p.tile = o.tile;
    p.rot = o.rot ?? 0; p.spin = o.spin ?? 0; p.c = o.c; p.a = o.a ?? 1; p.a1 = o.a1 ?? 0; p.fi = o.fadeIn ?? 0; p.g = o.g ?? 0; p.drag = o.drag ?? 0; p.wind = o.wind ?? 0; p.add = o.add ?? 0; p.glow = o.glow ?? 1; p.dir = o.dir ?? 0; p.flip = o.flip ?? 0; p.hit = o.hit ?? 0;
    this.list.push(p);
  }
  /** Spawns n of them, thinned out on slower machines but never to nothing. */
  many(n: number, f: (i: number, n: number) => Spec): void { const k = Math.max(1, Math.round(n * this.density)); for (let i = 0; i < k; i++) this.add(f(i, k)); }
  clear(): void { this.free.push(...this.list); this.list.length = 0; this.now.length = 0; }
  /** Draws one sprite for this frame only: x, y, z, size, rotation, tile, r, g, b, alpha, additive, stretch. */
  draw(x: number, y: number, z: number, s: number, tile: number, c: readonly [number, number, number], a = 1, add = 0, rot = 0, sx = 1): void { if (this.now.length < 12 * 420) this.now.push(x, y, z, s, rot, tile, c[0], c[1], c[2], a, add, sx); }
  private now: number[] = [];

  update(dt: number, wind: number, cam: THREE.Camera, ter: Terrain | null, water: number): void {
    const L = this.list, ip = this.ip.array as Float32Array, ic = this.ic.array as Float32Array, im = this.im.array as Float32Array;
    let n = 0, w = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.t += dt;
      if (p.t >= p.life) { this.free.push(p); continue; }
      L[w++] = p;
      if (p.t < 0) continue;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx = p.vx * d + p.wind * wind * dt; p.vy = p.vy * d - p.g * dt; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      if (p.hit && ter && p.t > 0.08 && (p.y < water || ter.sample(p.x, p.y) > 0)) { if (p.hit === 1) { p.t = p.life; continue; } p.vx = p.vy = p.vz = p.spin = 0; p.g = 0; p.wind = 0; p.hit = 0; }
      const u = p.t / p.life, e = 1 - (1 - u) * (1 - u), s = p.s + (p.s1 - p.s) * e;
      let a = p.a + (p.a1 - p.a) * u * u;
      if (p.fi > 0 && p.t < p.fi) a *= p.t / p.fi;
      const m = p.c.length - 1, f = u * m, k = Math.min(m, Math.floor(f)), c0 = p.c[k], c1 = p.c[Math.min(m, k + 1)], q = f - k, o = n * 4;
      ip[o] = p.x; ip[o + 1] = p.y; ip[o + 2] = p.z; ip[o + 3] = s;
      ic[o] = (c0[0] + (c1[0] - c0[0]) * q) * p.glow; ic[o + 1] = (c0[1] + (c1[1] - c0[1]) * q) * p.glow; ic[o + 2] = (c0[2] + (c1[2] - c0[2]) * q) * p.glow; ic[o + 3] = a;
      im[o] = p.dir ? Math.atan2(p.vy, p.vx) : p.rot; im[o + 1] = p.tile; im[o + 2] = p.add;
      im[o + 3] = p.dir ? 1 + Math.hypot(p.vx, p.vy) * p.dir : p.flip ? Math.cos(p.t * p.flip + p.rot * 3) : 1;
      n++;
    }
    L.length = w;
    const N = this.now;
    for (let i = 0; i < N.length && n < this.max; i += 12, n++) {
      const o = n * 4;
      ip[o] = N[i]; ip[o + 1] = N[i + 1]; ip[o + 2] = N[i + 2]; ip[o + 3] = N[i + 3];
      im[o] = N[i + 4]; im[o + 1] = N[i + 5]; im[o + 2] = N[i + 10]; im[o + 3] = N[i + 11];
      ic[o] = N[i + 6]; ic[o + 1] = N[i + 7]; ic[o + 2] = N[i + 8]; ic[o + 3] = N[i + 9];
    }
    N.length = 0;
    this.geo.instanceCount = n;
    this.mesh.visible = n > 0;
    if (!n) return;
    for (const a of [this.ip, this.ic, this.im]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
    const e = cam.matrixWorld.elements;
    (this.U.uRight.value as THREE.Vector3).set(e[0], e[1], e[2]); (this.U.uUp.value as THREE.Vector3).set(e[4], e[5], e[6]);
  }
  get count(): number { return this.list.length; }
  dispose(): void { this.geo.dispose(); (this.mesh.material as THREE.ShaderMaterial).dispose(); (this.U.tA.value as THREE.Texture).dispose(); }
}

/** Solid bits that bounce on the ground: dirt, rock, planks, bolts. */
interface Chunk { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; wx: number; wy: number; s: number; t: number; life: number; live: boolean }
export class Debris {
  mesh: THREE.InstancedMesh;
  private list: Chunk[] = [];
  private next = 0;
  private M = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color();
  private any = false;
  constructor(max: number) {
    const g = new THREE.IcosahedronGeometry(0.5, 0), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const k = 0.8 + 0.4 * Math.abs(Math.sin(P.getX(i) * 9.1 + P.getY(i) * 5.3 + P.getZ(i) * 7.7)); P.setXYZ(i, P.getX(i) * k, P.getY(i) * k * 0.85, P.getZ(i) * k); }
    g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ flatShading: true }), max);
    this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false;
    for (let i = 0; i < max; i++) { this.list.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, wx: 0, wy: 0, s: 0, t: 0, life: 0, live: false }); this.mesh.setMatrixAt(i, this.M.makeScale(0, 0, 0)); this.mesh.setColorAt(i, this.c.set('#fff')); }
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, color: THREE.ColorRepresentation, life = rnd(1.4, 2.6)): void {
    const i = this.next; this.next = (this.next + 1) % this.list.length;
    Object.assign(this.list[i], { x, y, z, vx, vy, vz, s, t: 0, life, rx: rnd(0, 6), ry: rnd(0, 6), wx: rnd(-9, 9), wy: rnd(-9, 9), live: true });
    this.mesh.setColorAt(i, this.c.set(color)); this.mesh.instanceColor!.needsUpdate = true;
    this.any = true; this.mesh.visible = true;
  }
  update(dt: number, t: Terrain, water: number, grav: number, splash: (x: number, y: number) => void): void {
    if (!this.any) return;
    let any = false;
    this.list.forEach((c, i) => {
      if (!c.live) return;
      any = true;
      c.t += dt; c.vy -= grav * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      if (c.z > 2.6 || c.z < -7.6) { c.vz *= -0.5; c.z = Math.max(-7.6, Math.min(2.6, c.z)); }
      if (c.y < water) { splash(c.x, water); c.live = false; }
      else if (t.sample(c.x, c.y - c.s * 0.35) > 0 && c.vy < 4) { c.vy = Math.abs(c.vy) * 0.34; c.vx *= 0.62; c.vz *= 0.62; c.wx *= 0.6; c.wy *= 0.6; if (c.vy < 1.4) { c.vy = 0; c.vx *= 0.7; c.wx = c.wy = 0; } let g = 0; while (t.sample(c.x, c.y - c.s * 0.35) > 0 && g++ < 12) c.y += 0.12; }
      c.rx += c.wx * dt; c.ry += c.wy * dt;
      if (c.t > c.life) c.live = false;
      const s = c.live ? c.s * Math.min(1, (c.life - c.t) * 3.5) : 0;
      this.mesh.setMatrixAt(i, this.M.compose(this.p.set(c.x, c.y, c.z), this.q.setFromEuler(this.e.set(c.rx, c.ry, 0)), this.s.setScalar(s)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.any = any; this.mesh.visible = any;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

/** Glowing lines: lasers, lightning, contrails. Each line is a strip that always faces the camera. */
export interface Beam { p: number[]; w: number; c: THREE.Color; life: number; t: number; a: number; taper: number; core: number; z: number; keep: boolean; add: number }
export class Beams {
  mesh: THREE.Mesh;
  list: Beam[] = [];
  private g = new THREE.BufferGeometry();
  private pos: THREE.BufferAttribute; private col: THREE.BufferAttribute; private uv: THREE.BufferAttribute;
  private max: number;
  constructor(max = 900) {
    this.max = max;
    const dyn = (k: number): THREE.BufferAttribute => { const a = new THREE.BufferAttribute(new Float32Array(max * 2 * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.pos = dyn(3); this.col = dyn(4); this.uv = dyn(3);
    this.g.setAttribute('position', this.pos); this.g.setAttribute('color', this.col); this.g.setAttribute('uvw', this.uv);
    const idx: number[] = []; for (let i = 0; i < max - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    this.g.setIndex(idx);
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 color; attribute vec3 uvw; varying vec4 vC; varying vec3 vU; void main(){ vC=color; vU=uvw; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec4 vC; varying vec3 vU; void main(){ float x=abs(vU.x); float a=smoothstep(1.,.25,x)*vC.a; float k=smoothstep(.42,.12,x)*vU.y; vec3 c=mix(vC.rgb,vec3(1.8),k); gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor=vec4(gl_FragColor.rgb*a,a*(.14+.86*vU.z)); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 11; this.mesh.visible = false;
  }
  add(p: number[], w: number, c: string, life: number, o: Partial<Beam> = {}): Beam { const b: Beam = { p, w, c: new THREE.Color(c), life, t: 0, a: 1, taper: 0, core: 1, z: 0.8, keep: false, add: 1, ...o }; this.list.push(b); return b; }
  /** Jagged line between two points. */
  bolt(x0: number, y0: number, x1: number, y1: number, w: number, c: string, life: number): void {
    const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 2)), p: number[] = [];
    const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1;
    for (let i = 0; i <= n; i++) { const u = i / n, j = i && i < n ? rnd(-1.5, 1.5) : 0; p.push(x0 + (x1 - x0) * u + (nx / l) * j, y0 + (y1 - y0) * u + (ny / l) * j); }
    this.add(p, w, c, life);
  }
  update(dt: number): void {
    let v = 0;
    const P = this.pos.array as Float32Array, C = this.col.array as Float32Array, U = this.uv.array as Float32Array;
    const put = (x: number, y: number, z: number, b: Beam, a: number, side: number): void => { P.set([x, y, z], v * 3); C.set([b.c.r * 1.7, b.c.g * 1.7, b.c.b * 1.7, a], v * 4); U.set([side, b.core, 1 - b.add], v * 3); v++; };
    this.list = this.list.filter(b => { b.t += dt; return b.keep || b.t < b.life; });
    for (const b of this.list) {
      const n = b.p.length / 2;
      if (n < 2 || v / 2 + n + 2 > this.max) continue;
      const fade = b.keep ? 1 : Math.max(0, 1 - b.t / b.life), w = b.w * (b.keep ? 1 : 0.4 + 0.6 * fade) / 2;
      for (let i = 0; i < n; i++) {
        const x = b.p[i * 2], y = b.p[i * 2 + 1], i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
        let tx = b.p[i1 * 2] - b.p[i0 * 2], ty = b.p[i1 * 2 + 1] - b.p[i0 * 2 + 1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        const u = i / (n - 1), k = w * (b.taper ? Math.pow(u, 0.7) : 1), a = b.a * fade * (b.taper ? u : 1);
        // Strips are joined by zero-width steps so everything fits in one draw.
        if (i === 0) { put(x, y, b.z, b, 0, 1); put(x, y, b.z, b, 0, 1); }
        put(x - ty * k, y + tx * k, b.z, b, a, 1); put(x + ty * k, y - tx * k, b.z, b, a, -1);
        if (i === n - 1) { put(x, y, b.z, b, 0, 1); put(x, y, b.z, b, 0, 1); }
      }
    }
    this.mesh.visible = v > 0;
    this.g.setDrawRange(0, Math.max(0, (v / 2 - 1) * 6));
    for (const a of [this.pos, this.col, this.uv]) { a.clearUpdateRanges(); a.addUpdateRange(0, v * a.itemSize); a.needsUpdate = true; }
  }
  dispose(): void { this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
export { rnd };
