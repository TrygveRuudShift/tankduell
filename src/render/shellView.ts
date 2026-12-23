/** Everything in flight: models, spin, trails, and the odd ones such as black holes, tornadoes and flying saucers. */
import * as THREE from 'three';
import { SHELLS } from '../data/weapons.ts';
import type { Shell } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import { headModel, hatModel } from './critterModel.ts';
import { L, type C3 } from './fx.ts';
import { NOISE } from './noise.glsl.ts';
import { rnd, T, type Beam, type Beams, type Particles } from './particles.ts';
import { flyScale, shellGeo } from './shellModels.ts';
import { SHARED, toyMat, toyU } from './toy.ts';

const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const TWIST_VS = /* glsl */`uniform float uTime; varying vec2 vU; varying float vF; void main(){ vU=uv; vec3 p=position; float h=uv.y; p.x+=sin(uTime*3.1+h*5.)*h*1.5; p.z+=cos(uTime*2.6+h*4.)*h*1.1; vec3 n=normalize(normalMatrix*normal); vF=abs(n.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`;
const TWIST_FS = /* glsl */`uniform float uTime,uK; uniform vec3 uC; varying vec2 vU; varying float vF; ${NOISE} void main(){ float a=vU.x*6.2832; vec2 q=vec2(cos(a),sin(a)); float h=vU.y; float n=vnoise(vec2(vU.x*9.-uTime*(5.-h*2.),h*7.-uTime*.8))*.6+vnoise(vec2(vU.x*20.-uTime*9.,h*16.))*.4; n+=vnoise(q*3.+h*4.)*.15; float al=smoothstep(.34,.74,n)*.85*smoothstep(0.,.05,h)*smoothstep(1.,.72,h)*smoothstep(0.,.4,vF); vec3 c=mix(uC*.72,vec3(1.),n*.6+(1.-vF)*.25); gl_FragColor=vec4(c,al*uK);${END}}`;
const HOLE_FS = /* glsl */`uniform float uTime,uK; varying vec2 vU; ${NOISE} void main(){ vec2 p=vU*2.-1.; float r=length(p); if(r>1.)discard; float a=r*7.-uTime*5.; mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a)); vec2 q=R*p; float n=vnoise(q*4.+9.)*.6+vnoise(q*11.)*.4; float core=smoothstep(.27,.23,r); float ring=exp(-pow((r-.3)*11.,2.)); float disk=smoothstep(1.,.3,r)*smoothstep(.25,.4,r)*n; vec3 c=vec3(1.,.82,1.)*ring*3.2+mix(vec3(.55,.12,1.),vec3(1.,.45,.85),n)*disk*2.6; float al=clamp(core+ring*1.1+disk*1.5,0.,1.); c*=1.-core; gl_FragColor=vec4(c,al*uK);${END}}`;
const FLAT_VS = 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const RAY_FS = /* glsl */`uniform float uTime,uK; uniform vec3 uC; varying vec2 vU; void main(){ float x=abs(vU.x*2.-1.); float b=.55+.45*sin(vU.y*34.+uTime*13.); float al=(1.-x*x)*(.22+.2*b)*smoothstep(0.,.12,vU.y); gl_FragColor=vec4(uC*(1.+b*.5),al*uK);${END}}`;
const BUBBLE_VS = 'varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(normalMatrix*normal); vec4 m=modelViewMatrix*vec4(position,1.); vP=m.xyz; gl_Position=projectionMatrix*m; }';
const BUBBLE_FS = `uniform vec3 uC; varying vec3 vN; varying vec3 vP; void main(){ float f=1.-abs(dot(normalize(vN),normalize(vP))); float h=pow(max(0.,dot(normalize(vN),normalize(vec3(-.4,.7,.6)))),40.); vec3 c=mix(uC,vec3(1.),f*f*.6)+h*1.6; gl_FragColor=vec4(c,clamp(.16+f*f*.75+h,0.,1.));${END}}`;

/** How a model is oriented in flight. */
const UPRIGHT = new Set(['chick', 'piano', 'moose', 'ufo', 'volcano', 'twister', 'hive', 'ghost', 'bee', 'golf', 'hole', 'plasma']);
const W1: C3[] = [L('#ffffff'), L('#e6e1da')];
const RAINBOW = ['#ff4f6a', '#ff9a3a', '#ffe14d', '#5fd46a', '#3fb4ff', '#b06bff'].map(c => L(c, 1.15));
const HOT: C3[] = [L('#fff0b0', 2.4), L('#ff9a2e', 1.6), L('#e8431f', 1), L('#4a3a3a', 0.7)];

interface Rig { m: THREE.Object3D; mesh: THREE.Mesh | null; px: number; py: number; x: number; y: number; rot: number; seen: boolean; model: string; extra?: THREE.Mesh; line: Beam | null; r: number; u?: Record<string, THREE.IUniform>; st: number; spinV: number }

export class ShellViews {
  private group: THREE.Group;
  private rigs = new Map<number, Rig>();
  private mat = toyMat(toyU());
  private p: Particles; private b: Beams;
  private team: (slot: number) => string;
  /** Path of each player's last shot, for the ghost line in the aim guide. */
  paths = new Map<number, number[]>();
  private rec = new Map<number, number>();
  private beam: Beam | null = null;

  constructor(group: THREE.Group, p: Particles, b: Beams, team: (slot: number) => string) { this.group = group; this.p = p; this.b = b; this.team = team; }

  /** Called after every simulation step. */
  tick(w: World): void {
    for (const r of this.rigs.values()) r.seen = false;
    const many = w.s.shells.length;
    for (const s of w.s.shells) {
      let r = this.rigs.get(s.id);
      if (!r) { r = this.make(s, w); this.rigs.set(s.id, r); }
      r.seen = true;
      const far = Math.hypot(s.x - r.x, s.y - r.y) > 9;
      r.px = far ? s.x : r.x; r.py = far ? s.y : r.y; r.x = s.x; r.y = s.y;
      if (far && r.line) { r.line.keep = false; r.line.life = 0.3; r.line.t = 0; r.line = this.line(s, w); }
      if (r.line) { r.line.p.push(s.x, s.y); if (r.line.p.length > 44) r.line.p.splice(0, 2); }
      this.trail(s, r, w, many);
      // The first plain shell of a turn becomes the ghost line of the next one.
      if (s.slot >= 0 && this.rec.get(s.slot) === s.id && s.age % 2 === 0) { const l = this.paths.get(s.slot)!; if (l.length < 900) l.push(s.x, s.y); }
    }
    for (const [id, r] of this.rigs) if (!r.seen) { this.drop(r); this.rigs.delete(id); }
  }
  startPath(slot: number): void { this.paths.set(slot, []); this.rec.set(slot, -1); }

  private line(s: Shell, w: World): Beam | null {
    const sp = SHELLS[s.k], tr = sp.trail;
    if (s.k === 'bee' || sp.model === 'none' || s.k === 'ufo' || s.k === 'moose' || s.k === 'piano') return null;
    const own = s.slot >= 0 ? this.team(s.slot) : '#ff5a4a';
    const col = tr === 'fire' || tr === 'jet' ? '#ffb04a' : tr === 'zap' ? '#8fe4ff' : tr === 'void' || tr === 'warp' ? '#b070ff' : tr === 'acid' ? '#a8f53a' : tr === 'rail' ? '#d8f6ff' : tr === 'ghost' ? '#cfe0ff' : tr === 'blood' ? '#ff5a78' : tr === 'snow' ? '#e8f8ff' : own;
    void w;
    return this.b.add([s.x, s.y], (tr === 'rail' ? 1.4 : 0.9) * Math.max(0.6, sp.r * 1.4), col, 99, { keep: true, taper: 1, core: tr === 'rail' ? 1 : 0, a: tr ? 0.6 : 0.42, z: 0, add: tr === 'rail' || tr === 'zap' || tr === 'fire' || tr === 'jet' ? 0.8 : 0.15 });
  }
  private make(s: Shell, w: World): Rig {
    const sp = SHELLS[s.k], model = sp.model ?? 'pea', g = s.k === 'golf' ? null : shellGeo(model);
    const o = new THREE.Group();
    let mesh: THREE.Mesh | null = null, extra: THREE.Mesh | undefined, u: Record<string, THREE.IUniform> | undefined;
    if (g) { mesh = new THREE.Mesh(g, this.mat); mesh.castShadow = true; mesh.scale.setScalar(flyScale(model, sp.r)); o.add(mesh); }
    const glass = (geo: THREE.BufferGeometry, vs: string, fs: string, c: string): THREE.Mesh => { u = { uC: { value: new THREE.Color(c) }, uTime: SHARED.uTime, uK: { value: 0 } }; const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 7; o.add(m); return m; };
    if (s.k === 'golf' && s.slot >= 0) {
      // The player themself, tucked into a hamster ball.
      const pl = w.s.players[s.slot], h = headModel(pl.critter), hd = new THREE.Mesh(h.geo, this.mat), hg = hatModel(pl.hat);
      const inner = new THREE.Group(); hd.castShadow = true; inner.add(hd);
      if (hg) { const hm = new THREE.Mesh(hg, this.mat); hm.position.set(h.hatX, h.top, 0); hm.scale.setScalar(h.hat); inner.add(hm); }
      inner.rotation.y = -0.9; inner.scale.setScalar(0.92); inner.position.y = -0.4; o.add(inner);
      mesh = inner as unknown as THREE.Mesh;
      extra = glass(new THREE.SphereGeometry(1.7, 26, 18), BUBBLE_VS, BUBBLE_FS, this.team(s.slot));
    } else if (s.k === 'twister') extra = glass(twistGeo(), TWIST_VS, TWIST_FS, '#c9d3dd');
    else if (s.k === 'hole') extra = glass(new THREE.PlaneGeometry(1, 1), FLAT_VS, HOLE_FS, '#a050ff');
    else if (s.k === 'ufo') extra = glass(coneGeo(), FLAT_VS, RAY_FS, '#9dffb0');
    if (extra && s.k !== 'golf') extra.visible = false;
    o.position.set(s.x, s.y, 0.4);
    this.group.add(o);
    if (s.slot >= 0 && this.rec.get(s.slot) === -1) { this.rec.set(s.slot, s.id); this.paths.get(s.slot)!.push(s.x, s.y); }
    return { m: o, mesh, px: s.x, py: s.y, x: s.x, y: s.y, rot: Math.atan2(s.vy, s.vx), seen: true, model, extra, line: this.line(s, w), r: sp.r, u, st: 0, spinV: 0 };
  }
  private drop(r: Rig): void {
    r.m.removeFromParent();
    if (r.extra) { r.extra.geometry.dispose(); (r.extra.material as THREE.Material).dispose(); }
    if (r.line) { r.line.keep = false; r.line.life = 0.35; r.line.t = 0; }
  }

  private trail(s: Shell, r: Rig, w: World, many: number): void {
    const sp = SHELLS[s.k], p = this.p, x = (r.px + r.x) / 2, y = (r.py + r.y) / 2, a = s.age;
    if (sp.model === 'none' && s.k !== 'slam') return;
    const thin = many > 9 ? 3 : many > 4 ? 2 : 1, z = 0;
    if (s.st === 1) {
      switch (s.k) {
        case 'hole': { const an = rnd(0, 6.28), d = rnd(8, 20); p.add({ x: s.x + Math.cos(an) * d, y: s.y + Math.sin(an) * d, z: rnd(-3, 3), vx: -Math.cos(an) * d * 1.9 - Math.sin(an) * 12, vy: -Math.sin(an) * d * 1.9 + Math.cos(an) * 12, life: 0.55, s: rnd(0.5, 1.3), s1: 0.1, tile: a % 2 ? T.spark : T.dust, dir: 0.03, c: a % 2 ? [L('#f0c0ff', 2), L('#8a3aff', 1.6)] : [L('#8d6146')], add: a % 2 ? 1 : 0, a: 0.9, a1: 0.9 }); return; }
        case 'twister': if (a % 2 === 0) { const h = rnd(0, 20), rr = 1.4 + h * 0.24, an = rnd(0, 6.28); p.add({ x: s.x + Math.cos(an) * rr, y: s.y + h * 0.4, z: Math.sin(an) * rr, vx: -Math.sin(an) * 16 + s.d * 12, vy: rnd(8, 20), vz: Math.cos(an) * 12, life: rnd(0.4, 0.9), s: rnd(0.6, 1.6), s1: rnd(1.4, 2.6), tile: a % 6 ? T.dust : T.leaf, rot: rnd(0, 6), spin: 6, c: [L('#d9cdbb'), L('#a89c90')], a: 0.8 }); } return;
        case 'volcano': if (a % 2 === 0) p.add({ x: s.x + rnd(-0.6, 0.6), y: s.y + 1.4, z: 0.5, vx: rnd(-3, 3), vy: rnd(8, 18), g: 8, life: rnd(0.4, 0.8), s: rnd(0.9, 1.7), s1: 2.4, tile: T.puff, rot: rnd(0, 6), c: HOT, a: 0.9, add: 0.4 }); return;
        case 'disco': if (a % 5 === 0) p.add({ x: s.x + rnd(-3, 3), y: s.y + rnd(-3, 3), z: 2, life: 0.5, s: rnd(0.6, 1.5), s1: 0, tile: T.star, rot: rnd(0, 6), spin: 5, c: [RAINBOW[Math.floor(rnd(0, 6))]], add: 0.7 }); return;
        case 'snow': if (a % 3 === 0) p.add({ x: s.x, y: s.y - s.rad, z: rnd(-1, 2), vx: rnd(-4, 4), vy: rnd(1, 6), g: 14, life: 0.5, s: rnd(0.5, 1.1), s1: 1.4, tile: T.puff, c: W1, a: 0.8 }); return;
        case 'roller': if (a % 4 === 0) p.add({ x: s.x, y: s.y - 1, z: rnd(-1, 2), vx: rnd(-2, 2), vy: rnd(1, 3), life: 0.5, s: 0.6, s1: 1.7, tile: T.dust, c: [L('#c9b79c')], a: 0.6 }); return;
        case 'chick': if (a % 12 === 0) p.add({ x: s.x - s.d, y: s.y, z: 1, vx: -s.d * 4, vy: 5, g: 6, drag: 1, life: 1.2, s: 0.9, tile: T.feather, rot: rnd(0, 6), spin: 3, flip: 4, c: W1 }); return;
        case 'saw': return;
      }
    }
    switch (sp.trail) {
      case 'fire': case 'jet': if (a % thin === 0) p.many(sp.trail === 'jet' ? 1 : 2, () => ({ x: x + rnd(-0.3, 0.3), y: y + rnd(-0.3, 0.3), z, vx: s.vx * 0.12 + rnd(-2, 2), vy: s.vy * 0.12 + rnd(-1, 4), drag: 2, life: rnd(0.3, 0.7), s: sp.r * 2, s1: sp.r * rnd(2.4, 3.8), tile: T.puff, rot: rnd(0, 6), spin: rnd(-2, 2), c: HOT, a: 0.9, add: 0.35 })); return;
      case 'snow': if (a % (2 * thin) === 0) p.add({ x: x + rnd(-0.6, 0.6), y: y + rnd(-0.6, 0.6), z, vx: rnd(-1.5, 1.5), vy: rnd(-2, 1), g: 2, life: rnd(0.6, 1.1), s: rnd(0.4, 0.9), tile: T.flake, rot: rnd(0, 6), spin: rnd(-3, 3), c: [L('#ffffff', 1.4)], a: 0.9 }); return;
      case 'acid': case 'drip': case 'blood': if (a % (2 * thin) === 0) { const c = sp.trail === 'acid' ? L('#a8f53a', 1.4) : sp.trail === 'blood' ? L('#f0385a', 1.2) : s.k === 'mud' ? L('#7a5232') : L('#2b2a4a'); p.add({ x, y, z, vx: s.vx * 0.2 + rnd(-2, 2), vy: s.vy * 0.2, g: 22, life: 0.6, s: rnd(0.5, 1), s1: 0.3, tile: T.drop, dir: 0.03, c: [c], a: 0.95 }); } return;
      case 'void': case 'warp': if (a % thin === 0) p.add({ x: x + rnd(-0.8, 0.8), y: y + rnd(-0.8, 0.8), z, vx: rnd(-3, 3), vy: rnd(-3, 3), drag: 2, life: rnd(0.4, 0.7), s: rnd(0.8, 1.6), s1: 0.1, tile: a % 3 ? T.glow : T.star, rot: rnd(0, 6), spin: 4, c: sp.trail === 'void' ? [L('#e0a0ff', 2), L('#6a1fd0', 1.4)] : [L('#c9f6ff', 2), L('#3fa8ff', 1.4)], add: 1 }); return;
      case 'zap': if (a % 3 === 0) this.b.bolt(x, y, x + rnd(-3, 3), y + rnd(-3, 3), 0.35, '#a8f0ff', 0.12); if (a % 2 === 0) p.add({ x, y, z, life: 0.35, s: 2.6, s1: 0.4, tile: T.glow, c: [L('#7fe4ff', 1.6)], add: 1 }); return;
      case 'ghost': if (a % 2 === 0) p.add({ x, y, z, vx: rnd(-1, 1), vy: rnd(-1, 1), life: 0.8, s: sp.r * 2.4, s1: sp.r * 1.2, tile: T.puff, rot: rnd(0, 6), c: [L('#e4eeff', 1.2), L('#8fa8e0')], a: 0.5, add: 0.4 }); return;
      case 'heavy': p.many(2, () => ({ x: x + rnd(-0.5, 0.5), y: y + rnd(-0.5, 0.5), z, vx: rnd(-1.5, 1.5), vy: rnd(-1, 2), drag: 1, wind: 0.4, life: rnd(0.9, 1.7), s: 1.8, s1: rnd(3, 4.4), tile: T.puff, rot: rnd(0, 6), spin: rnd(-1, 1), c: [L('#ffd070', 1.8), L('#d9d2ca'), L('#a8a29c')], a: 0.85 })); return;
      case 'party': if (a % thin === 0) p.add({ x, y, z, vx: rnd(-3, 3), vy: rnd(-3, 3), drag: 1.4, g: 3, life: rnd(0.4, 0.9), s: rnd(0.5, 1), s1: 0.1, tile: T.star, rot: rnd(0, 6), spin: 6, c: [RAINBOW[(a >> 1) % 6]], add: 0.6 }); return;
      case 'rail': if (a % 3 === 0) p.add({ x, y, z, life: 0.4, s: 0.6, s1: 3.4, tile: T.ring, c: [L('#cfeaff', 1.2)], a: 0.6, add: 0.6 }); return;
    }
    if (s.k === 'bee' || s.k === 'golf' && a % 2) return;
    // Plain shells carry the owner's trail.
    const id = s.slot >= 0 ? w.s.players[s.slot].trail : 'smoke';
    this.cosmetic(id, x, y, s, a, thin, sp.r);
  }
  cosmetic(id: string, x: number, y: number, s: { vx: number; vy: number }, a: number, thin: number, r: number): void {
    const p = this.p, j = (): number => rnd(-0.35, 0.35);
    const one = (tile: number, c: C3[], sz: number, o: object = {}): void => p.add({ x: x + j(), y: y + j(), z: -0.2, vx: s.vx * 0.06 + rnd(-1.2, 1.2), vy: s.vy * 0.06 + rnd(-1.2, 1.2), drag: 1.4, life: rnd(0.6, 1.1), s: sz, s1: sz * 0.4, tile, rot: rnd(-0.5, 0.5), spin: rnd(-1.5, 1.5), c, a: 1, a1: 0, ...o });
    if (a % thin) return;
    switch (id) {
      case 'sparks': one(T.star, [L('#fff6c0', 2), L('#ffb52e', 1.6)], rnd(0.5, 1.1), { add: 0.8, g: 5 }); break;
      case 'bubbles': if (a % 2 === 0) one(T.bubble, [L('#d8f6ff', 1.2)], rnd(0.8, 1.7), { vy: rnd(0.5, 3), life: 1.3, s1: 1.8 }); break;
      case 'hearts': if (a % 3 === 0) one(T.heart, [L('#ff5a86', 1.2)], rnd(1, 1.6), { vy: rnd(0.5, 2.5), life: 1.2 }); break;
      case 'notes': if (a % 4 === 0) one(T.note, [RAINBOW[(a >> 2) % 6]], rnd(1.3, 1.9), { vy: rnd(1, 3), life: 1.3, s1: 1.5 }); break;
      case 'leaves': if (a % 2 === 0) one(T.leaf, [[L('#e8862a'), L('#c9412f'), L('#f0b83a')][(a >> 1) % 3]], rnd(0.8, 1.4), { g: 4, flip: 5, wind: 0.6, life: 1.4, s1: 1 }); break;
      case 'fire': one(T.flame, HOT, r * 2.6, { add: 0.5, life: 0.5, vy: rnd(1, 5) }); break;
      case 'rainbow': { const l = Math.hypot(s.vx, s.vy) || 1, nx = -s.vy / l, ny = s.vx / l; for (let i = 0; i < 6; i++) p.add({ x: x + nx * (i - 2.5) * 0.36, y: y + ny * (i - 2.5) * 0.36, z: -0.3, life: 0.95, s: 0.62, s1: 0.5, tile: T.glow, c: [RAINBOW[i]], a: 0.95, add: 0.2 }); break; }
      case 'pixels': one(T.pixel, [RAINBOW[Math.floor(rnd(0, 6))]], rnd(0.5, 1), { rot: 0, spin: 0, g: 3 }); break;
      case 'spooky': if (a % 4 === 0) one(T.skull, [L('#e6dcff', 1.2)], rnd(1.1, 1.7), { vy: rnd(0, 2), life: 1.2, s1: 1.9, a: 0.85 }); break;
      default: p.add({ x: x + j(), y: y + j(), z: -0.3, vx: rnd(-0.8, 0.8), vy: rnd(-0.6, 1), drag: 1, wind: 0.35, life: rnd(0.45, 0.95), s: r * 1.5, s1: r * rnd(2.2, 3.4), tile: T.puff, rot: rnd(0, 6), spin: rnd(-1, 1), c: W1, a: 0.62 });
    }
  }

  /** Places everything between the last two simulation steps. */
  frame(dt: number, k: number, w: World, cam: THREE.Camera): void {
    let beam = false;
    const time = SHARED.uTime.value;
    for (const s of w.s.shells) {
      const r = this.rigs.get(s.id);
      if (!r) continue;
      const sp = SHELLS[s.k], x = r.px + (r.x - r.px) * k, y = r.py + (r.y - r.py) * k;
      r.m.position.set(x, y, r.m.position.z);
      if (r.line && r.line.p.length > 2) { const l = r.line.p.length; r.line.p[l - 2] = x; r.line.p[l - 1] = y; }
      if (r.u) r.u.uK.value += (1 - r.u.uK.value) * Math.min(1, dt * 6);
      if (r.mesh) {
        const v = Math.hypot(s.vx, s.vy);
        if (s.k === 'golf') { r.rot -= (s.vx * dt) / 1.4; r.m.rotation.z = r.rot; }
        else if (UPRIGHT.has(r.model)) this.pose(s, r, dt, time);
        else if (sp.spin) { const roll = s.st === 1 && (s.k === 'roller' || s.k === 'snow'); r.rot -= roll ? (s.vx * dt) / (sp.r * (s.k === 'snow' ? s.rad : 1)) : sp.spin * dt * (s.vx < 0 ? -1 : 1) * Math.min(1, 0.25 + v / 30); r.mesh.rotation.z = r.rot; }
        else if (v > 1 || s.k === 'drill') { const a = Math.atan2(s.vy, s.vx); r.mesh.rotation.set(r.model === 'drill' ? time * 22 : 0, 0, a, 'ZYX'); }
        if (s.k === 'snow') r.mesh.scale.setScalar(flyScale('snow', sp.r) * s.rad);
      }
      switch (s.k) {
        case 'hole':
          if (s.st === 1 && r.extra) { r.extra.visible = true; r.mesh!.visible = false; const q = Math.min(1, s.n / 18) * (s.t < 12 ? 1.4 - s.t / 30 : 1); r.extra.scale.setScalar(19 * q * (1 + Math.sin(time * 9) * 0.03)); r.extra.quaternion.copy(cam.quaternion); r.extra.position.z = 3; }
          break;
        case 'twister': if (s.st === 1 && r.extra) { r.extra.visible = true; r.mesh!.visible = false; r.u!.uK.value = Math.min(1, s.n / 20) * Math.min(1, (300 - s.n) / 30); } break;
        case 'ufo': if (r.extra) { r.extra.visible = s.st === 1 || s.st === 2; } break;
        case 'orbital': {
          if (s.age >= 55) {
            beam = true;
            if (!this.beam) this.beam = this.b.add([0, 0, 0, 0], 5.5, '#8fe0ff', 99, { keep: true, core: 1, z: 1.5, add: 1 });
            const top = w.t.h + 90;
            this.beam.p = [s.vx, s.vy, s.vx, (s.vy + top) / 2, s.vx, top]; this.beam.w = 5 + Math.sin(time * 40) * 0.8;
            this.p.draw(s.vx, s.vy + 0.5, 2.5, 13 + Math.sin(time * 33) * 2, T.glow, L('#bff0ff', 2.6), 1, 1);
            if (Math.random() < 0.8) this.p.many(2, () => ({ x: s.vx, y: s.vy + 0.5, z: rnd(0, 3), vx: rnd(-20, 20), vy: rnd(6, 30), g: 30, life: rnd(0.3, 0.7), s: 0.6, tile: T.spark, dir: 0.04, c: [L('#e8fbff', 2.6), L('#5fc0ff', 1.8)], add: 1 }));
          } else {
            const q = s.age / 55, xx = s.x + -7.5 * s.d;
            for (let i = 0; i < 9; i++) this.p.draw(s.x + (i - 4) * 1.9, w.t.floor(s.x + (i - 4) * 1.9, w.t.h - 1) + 1, 3, 1.1, T.dot, [1.6, 0.35, 0.3], 0.4 + 0.6 * Math.max(0, Math.sin(time * 12 - i * 0.7 * s.d)));
            this.p.draw(xx, s.y, 2, 6 * (1 - q) + 2, T.ring, L('#ff6a5a', 1.6), 0.8, 0.8);
          }
          break;
        }
        case 'plasma': break;
      }
      if (s.k === 'e_plasma' || s.k === 'tesla' || s.k === 'warp' || s.k === 'swap' || s.k === 'hole' && s.st !== 1) this.p.draw(x, y, 0.2, sp.r * 7 * (1 + Math.sin(time * 14 + s.id) * 0.12), T.glow, s.k === 'tesla' ? L('#7fe4ff', 1.5) : s.k === 'e_plasma' || s.k === 'hole' ? L('#b060ff', 1.5) : L('#5fc8ff', 1.4), 0.8, 1);
      if (s.k === 'nuke' || s.k === 'meteor' || s.k === 'firestorm' || s.k === 'lava') this.p.draw(x, y, -0.4, sp.r * (s.k === 'nuke' ? 7 : 6), T.glow, L('#ffb04a', 1.5), 0.85, 1);
      if (s.k === 'homing' && s.st === 1 && s.tgt >= 0) { const t = w.tank(s.tgt); if (t && !t.dead) this.p.draw(t.x, t.y + 0.4, 3.5, 8.5 + Math.sin(time * 12) * 0.7, T.sight, [1.6, 0.36, 0.3], 0.95, 0, time * 2); }
      if ((s.k === 'nade' || s.k === 'pineapple') && s.t > 0) { const on = Math.sin(time * (s.t < 60 ? 36 : 16)) > 0; if (on) this.p.draw(x + 0.4, y + 1.2, 1.4, 2.4, T.glow, L('#ff7a3a', 2), 0.9, 1); }
      if (s.k === 'slam' && s.age % 2 === 0) this.p.add({ x: x + rnd(-2, 2), y: y + rnd(-2, 2), z: -1.5, life: 0.4, s: 2, s1: 0.4, tile: T.puff, rot: rnd(0, 6), c: W1, a: 0.5 });
    }
    if (!beam && this.beam) { this.beam.keep = false; this.beam.life = 0.25; this.beam.t = 0; this.beam = null; }
  }
  private pose(s: Shell, r: Rig, dt: number, t: number): void {
    const m = r.mesh!;
    switch (r.model) {
      case 'chick': m.rotation.set(0, s.d < 0 ? Math.PI : 0, s.st === 1 ? Math.sin(t * 30) * 0.16 : r.rot -= dt * 9 * s.d); if (s.st === 1) m.position.y = Math.abs(Math.sin(t * 24)) * 0.35; break;
      case 'ghost': m.rotation.set(0, s.vx < 0 ? Math.PI - 0.5 : 0.5, Math.sin(t * 6) * 0.2); m.position.y = Math.sin(t * 9) * 0.25; break;
      case 'bee': m.rotation.set(0, s.vx < 0 ? Math.PI : 0, Math.sin(t * 40 + s.id) * 0.2); break;
      case 'ufo': m.rotation.set(0.12, t * 1.4, Math.sin(t * 2.3) * 0.1); break;
      case 'moose': m.rotation.set(0, -0.35, 0); m.scale.set(flyScale('moose', r.r), flyScale('moose', r.r) * (1 + Math.min(0.12, Math.max(0, -s.vy) * 0.002)), flyScale('moose', r.r)); break;
      case 'piano': m.rotation.set(0.1, -0.5 + Math.sin(t * 2) * 0.1, Math.sin(t * 3.1) * 0.12); break;
      case 'hive': m.rotation.z = r.rot -= dt * 5 * s.d; break;
      case 'volcano': m.rotation.set(0, t * (s.st ? 0 : 6), 0); if (s.st === 1) m.scale.setScalar(flyScale('volcano', r.r) * (1.5 + Math.sin(t * 34) * 0.05)); break;
      case 'plasma': m.rotation.set(t * 2, t * 3, 0); m.scale.setScalar(flyScale('plasma', r.r) * (1 + Math.sin(t * 12) * 0.08)); break;
      default: m.rotation.set(0, t * 3, 0);
    }
  }
  /** The most important thing in the air right now, for the camera and for critters to stare at. */
  lead(w: World): Shell | null {
    let best: Shell | null = null, bs = -1;
    for (const s of w.s.shells) { const k = s.k === 'bee' || s.k === 'candy' || s.k === 'lava' ? 0.2 : s.k === 'slam' || s.k === 'golf' ? 3 : 1 + SHELLS[s.k].r * 0.1; const v = k - s.age * 0.0001; if (v > bs) { bs = v; best = s; } }
    return best;
  }
  clear(): void { for (const r of this.rigs.values()) this.drop(r); this.rigs.clear(); this.paths.clear(); this.rec.clear(); }
  dispose(): void { this.clear(); this.mat.dispose(); }
}
let TG: THREE.BufferGeometry | null = null, CG: THREE.BufferGeometry | null = null;
const twistGeo = (): THREE.BufferGeometry => { if (!TG) { const pts: THREE.Vector2[] = []; for (let i = 0; i <= 18; i++) { const u = i / 18; pts.push(new THREE.Vector2(1.1 + u * u * 4.6 + u * 1.2, u * 26)); } TG = new THREE.LatheGeometry(pts, 26); } return TG.clone(); };
const coneGeo = (): THREE.BufferGeometry => { if (!CG) { CG = new THREE.CylinderGeometry(1.7, 5.2, 15, 28, 1, true); CG.translate(0, -7.5, 0); } return CG.clone(); };
export { BUBBLE_VS, END };
