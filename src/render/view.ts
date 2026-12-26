/**
 * Draws a World. Keeps two copies of every position and blends between them, turns simulation events into
 * effects, and makes the critters react to what is going on. Nothing in here feeds back into the simulation.
 */
import * as THREE from 'three';
import { CRITTER } from '../data/critters.ts';
import { FOE_COLOR, TEAMS } from '../data/teams.ts';
import { UNITS } from '../data/units.ts';
import { WEAPONS } from '../data/weapons.ts';
import { generateTerrain } from '../sim/mapgen.ts';
import { Terrain } from '../sim/terrain.ts';
import type { Ev, Prop, Tank } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import { Rig } from './camera.ts';
import { bodyModel, eyeMesh, headModel, type Mood } from './critterModel.ts';
import { Decor } from './decor.ts';
import { Director } from './director.ts';
import { makeEnv } from './env.ts';
import { Fx, L, pick, WHITE, type C3 } from './fx.ts';
import { applyTheme, newLook, type Gfx, type Look } from './gfx.ts';
import { Goals } from './goals.ts';
import { Guide, type Aim } from './guide.ts';
import { Labels } from './labels.ts';
import { Beams, Debris, Particles, rnd, T } from './particles.ts';
import { propGeo, PropRig } from './propModels.ts';
import { RobotRig, robotScale } from './robotModel.ts';
import { Scenery } from './scenery.ts';
import { shellGeo } from './shellModels.ts';
import { BUBBLE_VS, END, ShellViews } from './shellView.ts';
import { TankRig } from './tankModel.ts';
import { TerrainView } from './terrainView.ts';
import { THEMES, type Theme } from './themes.ts';
import { setToyEnv, SHARED, toyMat, toyU } from './toy.ts';

const SHIELD_FS = `uniform vec3 uC; uniform float uTime,uHit; varying vec3 vN; varying vec3 vP; void main(){ float f=1.-abs(dot(normalize(vN),normalize(vP))); vec2 h=vP.xy*1.3; float g=max(abs(sin(h.x)),max(abs(sin(h.x*.5+h.y*.866)),abs(sin(h.x*.5-h.y*.866)))); float cell=smoothstep(.94,1.,g); float a=f*f*.85+cell*(.12+uHit*.5)+uHit*.3+.05; vec3 c=mix(uC,vec3(1.),f*f*f*.7+uHit*.4)*(1.+f+uHit); gl_FragColor=vec4(c,clamp(a,0.,1.));${END}}`;
const damp = (a: number, b: number, k: number, dt: number): number => a + (b - a) * (1 - Math.exp(-k * dt));
const DEG = Math.PI / 180;

interface TankView {
  rig: TankRig | RobotRig; hero: boolean; x: number; y: number; px: number; py: number; slope: number;
  hurtT: number; hurtK: number; happy: number; smug: number; fear: number; bored: number; dirt: number; tumble: number; tumbleV: number;
  shield: THREE.Mesh | null; shieldU: Record<string, THREE.IUniform> | null; chute: THREE.Mesh | null; drop: number; dropY: number; smoke: number; seen: boolean; wasHeld: boolean;
}
interface Eject { g: THREE.Object3D; rig: TankRig; chute: THREE.Mesh; vx: number; vy: number; t: number; spin: number; wet: boolean; ring: THREE.Mesh | null; w: number }
interface Pending { sum: number; t: number; age: number; x: number; y: number; kind: string; crit: boolean }

export interface ViewHooks {
  /** A critter says something. The sound layer gives it a voice. */
  say?(slot: number, text: string): void;
}

export class GameView {
  gfx: Gfx;
  rig = new Rig();
  cam: Director;
  look: Look = newLook();
  labels: Labels;
  scene = new THREE.Scene();
  world: World | null = null;
  theme!: Theme;
  fx!: Fx;
  guide!: Guide;
  /** Live aim per tank id, from this device's players or from the network. */
  aims = new Map<number, Aim>();
  /** Tank whose aim guide should be drawn, or -1. */
  guideFor = -1;
  guideSeconds = 0.7;
  hooks: ViewHooks = {};
  /** Names and health bars. Off on the title screen. */
  tags = true;
  /** 1 = full screen shake and flashes, 0.2 = calm. */
  calm = 1;
  time = 0;
  private slowK = 1; private slowT = 0;
  private tanks = new Map<number, TankView>();
  private props = new Map<number, { rig: PropRig; x: number; y: number; px: number; py: number; seen: boolean; guest: THREE.Object3D | null }>();
  private ejects: Eject[] = [];
  private pend = new Map<number, Pending>();
  private p!: Particles; private d!: Debris; private b!: Beams;
  private tv!: TerrainView; private sky!: Scenery; private decor!: Decor;
  private shells!: ShellViews;
  private goals: Goals | null = null;
  private sun!: THREE.DirectionalLight;
  private env: THREE.Texture | null = null;
  private plane: { m: THREE.Mesh; x: number; y: number; d: number; t: number } | null = null;
  private extraMat = toyMat(toyU());
  private span = 0;
  private wx = 0;
  private lampBoom = { x: 0, y: 0, t: 0 };
  private shotDmg = 0; private shooter = -1;
  private host: HTMLElement;

  constructor(gfx: Gfx, host: HTMLElement) {
    this.gfx = gfx;
    this.host = host;
    this.labels = new Labels(host);
    this.cam = new Director(this.rig);
  }

  slotColor(slot: number): string { const w = this.world!; const i = w.coop ? slot : w.s.players[slot]?.team ?? slot; return TEAMS[i % TEAMS.length].color; }
  colorOf(t: Tank): string { return t.slot >= 0 ? this.slotColor(t.slot) : FOE_COLOR; }

  // ------------------------------------------------------------ building a battlefield
  load(w: World, intro: boolean | 'arrive' = true): void {
    this.unload();
    const g = this.gfx, cfg = w.s.cfg, th = THEMES[cfg.map.theme];
    this.world = w; this.theme = th;
    const scene = this.scene = new THREE.Scene();
    this.look = newLook(); applyTheme(this.look, th);
    this.look.night = w.has('night') ? 1 : 0;
    scene.fog = new THREE.Fog(th.fog.color, th.fog.near, th.fog.far);
    this.env = makeEnv(g.renderer, th); setToyEnv(this.env);
    this.extraMat.envMap = this.env; this.extraMat.needsUpdate = true;
    this.tv = new TerrainView(w.t, generateTerrain(cfg.map, cfg.seed), th, g.tier); scene.add(this.tv.group);
    this.sky = new Scenery(th, w.t.w, cfg.seed, cfg.map.water, this.tv.tex, this.tv.uniforms.uGrid.value as THREE.Vector2, g.tier); scene.add(this.sky.group);
    this.decor = new Decor(w.t, th, cfg.seed, cfg.map.water, g.tier, w.s.tanks); scene.add(this.decor.group);
    const sun = this.sun = new THREE.DirectionalLight(th.sun.color, th.sun.power);
    sun.castShadow = g.tier > 0; sun.shadow.intensity = 0.8; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; sun.shadow.mapSize.setScalar(g.tier === 2 ? 2048 : 1024);
    g.renderer.shadowMap.enabled = g.tier > 0;
    scene.add(sun, sun.target, new THREE.HemisphereLight(th.hemi.sky, th.hemi.ground, th.hemi.power * (g.tier ? 1 : 1.15)));
    this.p = new Particles([900, 1800, 3000][g.tier]); this.p.density = [0.38, 0.65, 1][g.tier];
    this.d = new Debris([50, 90, 150][g.tier]); this.b = new Beams(2600);
    scene.add(this.p.mesh, this.d.mesh, this.b.mesh);
    this.rig.bounds = { w: w.t.w, h: w.t.h, water: cfg.map.water };
    this.fx = new Fx({ world: w, theme: th, p: this.p, d: this.d, b: this.b, rig: this.rig, look: this.look, tv: this.tv, decor: this.decor, sky: this.sky, labels: this.labels, calm: this.calm, slow: (k, s) => this.slow(k, s) }, scene);
    this.guide = new Guide(this.b);
    this.shells = new ShellViews(scene as unknown as THREE.Group, this.p, this.b, s => this.slotColor(s));
    this.span = 0; this.fit(); this.cam.reset();
    for (const t of w.s.tanks) this.addTank(t);
    for (const p of w.s.props) this.addProp(p);
    if (cfg.mode === 'boomball') { this.goals = new Goals(w.t.w, cfg.map.water + 12, t => TEAMS[t].color); scene.add(this.goals.group); }
    const fresh = intro === 'arrive' || (w.s.phase === 'intro' && w.s.pt < 30);
    if (intro && fresh) { this.cam.intro(w); let i = 0; for (const v of this.tanks.values()) { v.drop = 0.25 + i++ * 0.16; v.dropY = 95; } }
    else { this.rig.look(w.t.w / 2, w.t.h * 0.42, Math.min(w.t.w, 180)); this.rig.snap(); }
    this.fit(); this.rig.update(0.016);
    this.aimSun(true);
    g.renderer.compile(scene, this.rig.cam);
  }

  private fit(): void { const a = this.gfx.w / Math.max(1, this.gfx.h); if (Math.abs(a - this.rig.aspect) > 0.001) this.rig.setAspect(a); }

  unload(): void {
    if (!this.world) return;
    for (const v of this.tanks.values()) this.dropTank(v);
    for (const v of this.props.values()) v.rig.dispose();
    for (const e of this.ejects) e.rig.dispose();
    this.tanks.clear(); this.props.clear(); this.ejects = []; this.pend.clear(); this.aims.clear(); this.plane = null;
    this.shells.dispose(); this.p.dispose(); this.d.dispose(); this.b.dispose(); this.tv.dispose(); this.sky.dispose(); this.decor.dispose();
    this.goals?.dispose(); this.goals = null;
    this.sun.shadow.map?.dispose(); this.env?.dispose(); this.labels.reset();
    this.world = null; this.guideFor = -1; this.slowT = 0; this.slowK = 1;
  }
  /** Swaps one tank for a new look, on the menu stage. */
  refit(slot: number): void {
    const w = this.world, t = w?.s.tanks.find(k => k.slot === slot), v = t && this.tanks.get(t.id);
    if (!w || !t) return;
    if (v) { this.dropTank(v); this.tanks.delete(t.id); }
    if (t.dead) { this.addTank(t); return; }
    const n = this.addTank(t);
    n.rig.thump(-7); n.happy = 1.6; (n.rig as TankRig).cheerFor?.(0.9);
    this.fx.puffs(t.x, t.y, 9, 2.4, WHITE, { size: 1.7, up: 2 });
  }
  /** Lets a critter on the menu stage react. */
  cheer(slot: number, seconds = 1.2): void { const t = this.world?.s.tanks.find(k => k.slot === slot), v = t && this.tanks.get(t.id); if (v) { v.happy = seconds; v.rig.cheerFor(seconds); } }
  /** Where a tank is on the screen, 0..1 from the top left. */
  spot(slot: number, up = 0): { u: number; v: number } | null { const t = this.world?.s.tanks.find(k => k.slot === slot && !k.dead); if (!t) return null; const s = this.rig.toScreen(t.x, t.y + up); return { u: s.u, v: s.v }; }
  /** Same battlefield, new quality. */
  rebuild(): void { const w = this.world; if (!w) return; const { x, y, w: ww } = this.rig; this.load(w, false); this.rig.x = x; this.rig.y = y; this.rig.w = ww; }

  private addTank(t: Tank): TankView {
    const hero = t.slot >= 0, s = this.world!.s;
    const pl = hero ? s.players[t.slot] : null;
    const rig = pl ? new TankRig(pl.critter, pl.paint, pl.hat, this.slotColor(t.slot), t.r / 2.2) : new RobotRig(t.unit, robotScale(t.unit) * (t.r / (UNITS[t.unit]?.r ?? t.r)));
    if (pl && this.world!.has('bighead')) { (rig as TankRig).head.scale.setScalar(1.8); }
    rig.snapAim(t.face, t.aim);
    rig.root.position.set(t.x, t.y, 0);
    rig.root.visible = !t.dead;
    this.scene.add(rig.root);
    const v: TankView = { rig, hero, x: t.x, y: t.y, px: t.x, py: t.y, slope: 0, hurtT: 0, hurtK: 0, happy: 0, smug: 0, fear: 0, bored: 0, dirt: 1 - t.hp / t.maxHp, tumble: 0, tumbleV: 0, shield: null, shieldU: null, chute: null, drop: 0, dropY: 0, smoke: rnd(0, 1), seen: true, wasHeld: false };
    this.tanks.set(t.id, v);
    return v;
  }
  private dropTank(v: TankView): void { v.rig.dispose(); if (v.shield) { v.shield.geometry.dispose(); (v.shield.material as THREE.Material).dispose(); v.shield.removeFromParent(); } v.chute?.removeFromParent(); }
  private addProp(p: Prop): void {
    const rig = new PropRig(p, t => TEAMS[t % TEAMS.length].color, this.theme.id);
    let guest: THREE.Object3D | null = null;
    if (p.k === 'cage') {
      // Somebody is waiting to be let out.
      const h = headModel(CRITTER[p.v] ? p.v : 'hamster'), id = CRITTER[p.v] ? p.v : 'hamster';
      guest = new THREE.Group();
      const m = (g: THREE.BufferGeometry, y: number): THREE.Mesh => { const q = new THREE.Mesh(g, this.extraMat); q.position.y = y; q.castShadow = true; guest!.add(q); return q; };
      m(bodyModel(id), 0); const hd = m(h.geo, 0.72); hd.rotation.y = -0.9; const e = eyeMesh(h); e.u.uTilt.value = -0.4; hd.add(e.mesh);
      guest.position.y = -1.5; guest.scale.setScalar(1.25);
      rig.root.add(guest);
    }
    this.scene.add(rig.root);
    this.props.set(p.id, { rig, x: p.x, y: p.y, px: p.x, py: p.y, seen: true, guest });
  }

  // ------------------------------------------------------------ slow motion
  slow(k: number, seconds: number): void { if (seconds > this.slowT || k < this.slowK) { this.slowK = k; this.slowT = Math.max(this.slowT, seconds); } }
  /** Multiply the simulation clock by this. */
  get timeScale(): number { return this.slowT > 0 ? this.slowK : 1; }

  // ------------------------------------------------------------ after each simulation step
  tick(events: readonly Ev[]): void {
    const w = this.world;
    if (!w) return;
    for (const v of this.tanks.values()) v.seen = false;
    for (const t of w.s.tanks) {
      let v = this.tanks.get(t.id);
      if (!v) { v = this.addTank(t); if (w.s.tick > 10 && t.slot < 0) { v.drop = t.fly ? 0 : 0.01; v.dropY = t.fly ? 0 : 60; } }
      v.seen = true;
      const far = Math.hypot(t.x - v.x, t.y - v.y) > 7;
      v.px = far ? t.x : v.x; v.py = far ? t.y : v.y; v.x = t.x; v.y = t.y;
    }
    for (const [id, v] of this.tanks) if (!v.seen) { this.dropTank(v); this.tanks.delete(id); }
    for (const v of this.props.values()) v.seen = false;
    for (const p of w.s.props) {
      let v = this.props.get(p.id);
      if (!v) { this.addProp(p); v = this.props.get(p.id)!; }
      v.seen = true;
      const far = Math.hypot(p.x - v.x, p.y - v.y) > 9;
      v.px = far ? p.x : v.x; v.py = far ? p.y : v.y; v.x = p.x; v.y = p.y;
    }
    for (const [id, v] of this.props) if (!v.seen) { v.rig.dispose(); this.props.delete(id); }
    for (const e of events) this.event(e);
    this.shells.tick(w);
    this.flames();
  }

  private flames(): void {
    const w = this.world!, tick = w.s.tick;
    for (const f of w.s.flames) {
      if ((tick + f.id) % 4) continue;
      const big = Math.min(1, f.t / 40);
      this.p.add({ x: f.x + rnd(-0.4, 0.4), y: f.y + 0.2, z: rnd(-1.4, 2.2), vx: f.vx * 0.2 + rnd(-0.8, 0.8), vy: rnd(3, 7), drag: 0.8, wind: 0.25, life: rnd(0.3, 0.55), s: rnd(1.3, 2.3) * big, s1: 0.4, tile: Math.random() < 0.75 ? T.flame : T.puff, rot: rnd(-0.3, 0.3), c: [L('#fff2b0', 2.2), L('#ff9f2e', 1.7), L('#e8431f', 1.1)], a: 0.95, add: 0.55 });
      if ((tick + f.id) % 24 === 0) this.p.add({ x: f.x, y: f.y + 1.2, z: rnd(-1, 1), vy: rnd(3, 6), wind: 0.6, life: 1.1, s: 1, s1: 2.6, tile: T.puff, rot: rnd(0, 6), c: [L('#6a625e')], a: 0.35 });
    }
    for (const c of w.s.clouds) {
      if (tick % 5) continue;
      const a = rnd(0, 6.28), d = Math.sqrt(Math.random()) * c.r, acid = c.k === 'acid';
      this.p.add({ x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * 0.7, z: rnd(-3, 3), vx: rnd(-1, 1), vy: rnd(0, 1.4), life: rnd(1.4, 2.6), fadeIn: 0.5, s: rnd(2, 4), s1: rnd(4, 6.5), tile: T.puff, rot: rnd(0, 6), spin: rnd(-0.4, 0.4), c: [acid ? L('#a8e84a', 1.05) : L('#dff4ff')], a: 0.36 });
      if (tick % 15 === 0) this.p.add({ x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * 0.7, z: 2, vy: rnd(1, 3), life: 0.9, s: 0.4, s1: 1.2, tile: T.bubble, c: [acid ? L('#d8ff8a', 1.3) : WHITE[0]], a: 0.8 });
    }
  }

  private event(e: Ev): void {
    const w = this.world!, v = e.id !== undefined ? this.tanks.get(e.id) : undefined, t = e.id !== undefined ? w.tank(e.id) : undefined;
    this.fx.on(e);
    this.cam.event(e, w);
    switch (e.e) {
      case 'turn': {
        const a = w.tank(e.id);
        this.shotDmg = 0; this.shooter = e.slot;
        if (a && a.slot >= 0) { this.tanks.get(a.id)?.rig.talk(0.5); this.guide.trace(this.shells.paths.get(a.slot), this.slotColor(a.slot)); }
        for (const k of this.tanks.values()) k.bored = 0;
        break;
      }
      case 'shot': if (v && t) { v.rig.shoot(e.w === 'nuke' ? 2 : e.w === 'e_bombs' ? 0.4 : 1); if (t.slot >= 0 && WEAPONS[e.w]?.aim === 'arc' && w.s.phase === 'aim') this.shells.startPath(t.slot); this.guide.hideTrace(); } break;
      case 'boom': {
        this.lampBoom = { x: e.x!, y: e.y!, t: 1 };
        for (const [id, k] of this.tanks) { const q = w.tank(id); if (!q || q.dead) continue; const d = Math.hypot(k.x - e.x!, k.y - e.y!); if (d < e.r * 3.2 + 9) { k.rig.jolt((k.x > e.x! ? -1 : 1) * (1 - d / (e.r * 3.2 + 9)) * 3); if (k.hero && d > e.r * 1.4 + 3) k.fear = Math.max(k.fear, 0.7); } }
        for (const [id, k] of this.props) { const q = w.s.props.find(p => p.id === id); if (q && Math.hypot(k.x - e.x!, k.y - e.y!) < e.r + 4) k.rig.hit(); }
        if (e.r > 6 && e.fx !== 'nuke') this.slow(0.1, 0.055);
        break;
      }
      case 'hurt': {
        if (v) { v.hurtT = Math.max(v.hurtT, e.dmg > 14 ? 1.5 : 0.7); v.hurtK = Math.max(v.hurtK, e.dmg); v.rig.flash(Math.min(1, 0.35 + e.dmg * 0.02), e.kind === 'poison' ? '#9dff5a' : e.kind === 'fire' ? '#ff8a3a' : '#ffffff'); v.rig.thump(Math.min(14, e.dmg * 0.4)); v.happy = 0; v.smug = 0; if (t && !t.ground && e.dmg > 8) v.tumbleV += -t.vx * 0.09 + rnd(-1, 1); }
        const q = this.pend.get(e.id), foe = t && e.slot >= 0 && w.s.players[e.slot]?.team !== t.team;
        if (foe) this.shotDmg += e.dmg;
        if (q) { q.sum += e.dmg; q.t = 0.16; q.x = e.x!; q.y = e.y!; q.crit ||= !!e.crit; if (e.kind !== q.kind) q.kind = 'std'; } else this.pend.set(e.id, { sum: e.dmg, t: 0.1, age: 0, x: e.x!, y: e.y!, kind: e.kind, crit: !!e.crit });
        if (foe) { const a = w.s.tanks.find(k => k.slot === e.slot && !k.dead && w.s.actors.includes(k.id)), av = a && this.tanks.get(a.id); if (av) { av.happy = Math.max(av.happy, 1.4); if (e.dmg >= 20) av.rig.cheerFor(1.1); } }
        break;
      }
      case 'heal': this.labels.number(e.x!, e.y!, `+${Math.round(e.hp)}`, 'heal', 1); if (v) v.happy = 1; break;
      case 'ko': {
        this.slow(0.28, 0.75);
        this.cam.ko(e.x!, e.y!);
        const k = e.slot >= 0 ? w.s.players[e.slot] : null, a = k && w.s.tanks.find(q => q.slot === e.slot && !q.dead && q.hp > 0);
        if (k && a && t && k.team !== t.team) { this.tanks.get(a.id)?.rig.cheerFor(2.4); const x = this.tanks.get(a.id); if (x) x.happy = 3; if (Math.random() < 0.7) this.say(a.id, pick(CRITTER[k.critter].taunts)); }
        break;
      }
      case 'die': if (v) this.blowUp(v, e.x!, e.y!, t); break;
      case 'drown': if (v) { this.cam.ko(e.x!, e.y! + 3); if (v.hero) this.eject(v, e.x!, e.y!, true); v.rig.root.visible = false; } break;
      case 'respawn': if (v && t) { this.dropTank(v); this.tanks.delete(t.id); const n = this.addTank(t); n.drop = 0.01; n.dropY = 70; } break;
      case 'land': case 'thud': if (v) { v.rig.thump(e.v ? Math.min(20, e.v * 0.55) : 5); if ((e.v ?? 0) > 22) v.hurtT = Math.max(v.hurtT, 0.7); } break;
      case 'jump': if (v) v.rig.thump(-5); break;
      case 'stomp': this.tanks.get(e.to)?.rig.thump(20); break;
      case 'shieldHit': if (v?.shieldU) v.shieldU.uHit.value = 1; this.labels.number(e.x!, e.y! + 2, `-${Math.round(e.dmg)}`, 'shield', 0.9); break;
      case 'saved': this.labels.word(e.x!, e.y! + 4, 'NINE LIVES!', '#9ef0c0', 1.3); this.slow(0.3, 0.5); break;
      case 'weak': this.labels.word(e.x!, e.y! + 2, 'WEAK SPOT!', '#ffd23e', 1.1); break;
      case 'crate': break;
      case 'pick': if (v) { v.happy = 1.6; v.rig.cheerFor(0.8); } if (e.label) this.labels.note(e.x!, e.y! + 2, e.label, '#fff2c0'); break;
      case 'gift': if (WEAPONS[e.w]) this.labels.note(e.x!, e.y! + 3, WEAPONS[e.w].name + '!', '#ffd23e'); break;
      case 'freeze': case 'chill': if (v && e.e === 'freeze') this.labels.word(v.x, v.y + 10, 'FROZEN!', '#bfeaff', 1.2); break;
      case 'poison': if (v) this.labels.word(v.x, v.y + 10, 'POISONED!', '#b8f56a', 1); break;
      case 'plane': this.startPlane(e.x!, e.y!, e.d); break;
      case 'buff': if (v) this.labels.word(v.x, v.y + 6, e.k === 'double' ? 'DOUBLE TIME!' : 'EAGLE EYE!', '#ffd23e', 1.3); break;
      case 'ult': if (v && t) { this.slow(0.35, 0.4); this.fx.flash(this.colorOf(t), 0.3); v.rig.talk(1); this.fx.ring(v.x, v.y, 3, 24, L(this.colorOf(t), 1.8), 0.5); } break;
      case 'mud': break;
      case 'timeout': if (v) this.labels.word(v.x, v.y + 6, "TIME'S UP!", '#ffffff', 1.1); break;
      case 'acornGot': { const a = w.active(); const q = a && this.tanks.get(a.id); if (q) { q.happy = 2; q.rig.cheerFor(1.2); } break; }
      case 'goal': case 'holed': for (const [id, k] of this.tanks) { const q = w.tank(id); if (q && k.hero && (e.e === 'goal' ? q.team === e.team : q.slot === e.slot)) { k.rig.cheerFor(2.6); k.happy = 3; } } if (e.e === 'goal') { this.slow(0.3, 0.8); this.goals?.score(1 - e.team); } break;
      case 'over': for (const [id, k] of this.tanks) { const q = w.tank(id); if (q && k.hero && !q.dead && (e.winner < 0 || q.team === e.winner)) { k.rig.cheerFor(6); k.happy = 9; } else if (k.hero) k.fear = 9; } break;
      case 'reveal': case 'freed': break;
      case 'newmap':
        // Boss Rush moves to another world altogether. Boom Ball just gets a fresh pitch.
        if (w.s.cfg.map.theme !== this.theme.id || w.t.w !== this.sky.width) this.load(w, 'arrive'); else this.newGround();
        break;
    }
    // The shot is done. Anyone who was not hit gets to be smug about it.
    if (e.e === 'boom' || e.e === 'fizzle' || e.e === 'splash') this.missT = 1.1;
  }
  private missT = 0;

  /** Boom Ball rebuilds the pitch after a goal. */
  private newGround(): void {
    const w = this.world!, cfg = w.s.cfg, th = this.theme, fresh = new Terrain(w.t.w, w.t.h);
    fresh.field.set(w.t.field); fresh.mat.set(w.t.mat);
    this.tv.group.removeFromParent(); this.tv.dispose(); this.decor.group.removeFromParent(); this.decor.dispose();
    this.tv = new TerrainView(w.t, fresh, th, this.gfx.tier); this.scene.add(this.tv.group);
    this.decor = new Decor(w.t, th, cfg.seed + w.s.turn, cfg.map.water, this.gfx.tier, w.s.tanks); this.scene.add(this.decor.group);
    this.fx.setHost({ tv: this.tv, decor: this.decor });
  }

  say(id: number, text: string): void {
    const v = this.tanks.get(id), t = this.world?.tank(id);
    if (!v || !t || t.dead) return;
    this.labels.say(v.x, v.y, text);
    v.rig.talk(1.1);
    this.hooks.say?.(t.slot, text);
  }
  /** An emote from a player: the critter reacts and says it out loud. */
  emote(slot: number, text: string): void { const t = this.world?.s.tanks.find(k => k.slot === slot && !k.dead); if (!t) return; this.say(t.id, text); const v = this.tanks.get(t.id)!; v.happy = 1.4; v.rig.cheerFor(0.7); }

  private blowUp(v: TankView, x: number, y: number, t?: Tank): void {
    const col = t ? this.colorOf(t) : FOE_COLOR;
    for (let i = 0; i < 9 * (0.5 + this.p.density * 0.5); i++) this.d.add(x + rnd(-1.5, 1.5), y + rnd(-1, 1.5), rnd(-1, 1), rnd(-20, 20), rnd(12, 34), rnd(-6, 6), rnd(0.6, 1.3), pick([col, '#565d6e', '#30343f', '#fff3df']), 3);
    this.labels.word(x, y + 5, pick(['KA-BLOOEY!', 'KABOOM!', 'KRA-KOW!']), '#ffb02e', 1.5);
    if (v.hero) this.eject(v, x, y, false); else { this.fx.confetti(x, y, 6, 16); this.fx.puffs(x, y, 8, 3, [L('#4c4650')], { size: 2.6, up: 5, life: 1.8, wind: 0.6 }); }
    v.rig.root.visible = false;
    if (t && UNITS[t.unit]?.boss) { this.slow(0.25, 1.4); for (let i = 1; i < 7; i++) setTimeout(() => { if (this.world) this.fx.boom(x + rnd(-6, 6), y + rnd(-4, 6), rnd(3, 6), 'std', 'wreck'); }, i * 170); }
  }
  /** The driver always gets out. Dignity not included. */
  private eject(v: TankView, x: number, y: number, wet: boolean): void {
    const rig = v.rig as TankRig, g = rig.critter;
    this.scene.add(g);
    g.position.set(x, y + 1.6, 1); g.rotation.set(0, -0.75, 0); g.scale.setScalar(1.35); rig.head.rotation.set(0, -0.35, 0);
    const chute = new THREE.Mesh(propGeo('chute'), this.extraMat); chute.castShadow = true; chute.position.set(0, 1.5, 0); chute.scale.setScalar(0.01); g.add(chute);
    let ring: THREE.Mesh | null = null;
    if (wet) { ring = new THREE.Mesh(ringGeo(), new THREE.MeshStandardMaterial({ color: '#ff5a4a', roughness: 0.35 })); ring.rotation.x = Math.PI / 2; ring.position.y = -0.1; g.add(ring); }
    rig.eye.uMode.value = wet ? 0 : 2;
    this.ejects.push({ g, rig, chute, vx: rnd(-5, 5), vy: wet ? 6 : 34, t: 0, spin: rnd(-9, 9), wet, ring, w: this.world!.s.waterY });
    // The rig is spent. A respawned tank gets a new one.
  }

  private startPlane(x: number, y: number, d: number): void {
    this.plane?.m.removeFromParent();
    const m = new THREE.Mesh(shellGeo('plane')!, this.extraMat); m.castShadow = true; m.scale.setScalar(4.2); m.rotation.y = d > 0 ? 0 : Math.PI; this.scene.add(m); this.plane = { m, x: x - d * 95, y, d, t: 0 };
  }

  // ------------------------------------------------------------ every displayed frame
  /** dt is real time. k is how far we are between the last two simulation steps, 0..1. */
  frame(dt: number, k: number): void {
    const w = this.world;
    if (!w) return;
    dt = Math.min(dt, 0.1);
    this.slowT = Math.max(0, this.slowT - dt); if (this.slowT <= 0) this.slowK = 1;
    const real = dt; dt *= 0.25 + 0.75 * this.timeScale;
    this.time += dt;
    const time = this.time, s = w.s;
    SHARED.uTime.value = time;
    if (w.t.dirty.length) { this.decor.touched(w.t.dirty as unknown as number[][]); this.tv.sync(); } else if (w.t.cuts.length) this.tv.sync();
    this.tv.update(dt, time);
    this.sky.update(dt, time, s.waterY, s.wind); this.sky.haze(this.scene.fog as THREE.Fog, this.rig.cam.position.z);
    this.decor.update(dt, s.wind, s.waterY, (x, y) => this.fx.splash(x, y, 0.8));
    this.goals?.update(real, time);
    this.cam.focus = s.phase === 'barrier' ? this.guideFor : -1;

    const lead = this.shells.lead(w);
    this.rig.shakeScale = this.calm;
    this.fit();
    this.cam.update(real, w, lead);
    this.rig.update(real);
    this.aimSun();

    for (const t of s.tanks) this.tankFrame(t, dt, k, lead);
    for (const p of s.props) {
      const v = this.props.get(p.id);
      if (!v) continue;
      v.rig.update(dt, p, v.px + (v.x - v.px) * k, v.py + (v.y - v.py) * k, p.k === 'zone' ? (s.m.held >= 0 ? TEAMS[s.m.held % TEAMS.length].color : '#ffd23e') : undefined);
      if (v.guest) { v.guest.position.y = -1.5 + Math.abs(Math.sin(time * 5)) * 0.18; v.guest.rotation.z = Math.sin(time * 5) * 0.05; }
      if (p.k === 'acorn' && Math.random() < dt * 6) this.p.add({ x: p.x + rnd(-2, 2), y: p.y + rnd(-1.4, 2), z: 2, life: 0.6, s: 0.1, s1: rnd(0.6, 1.2), tile: T.star, rot: rnd(0, 6), spin: 3, c: [L('#fff0b0', 2)], add: 1 });
      if (p.k === 'fan' && Math.random() < dt * 20) this.p.add({ x: p.x + rnd(-2, 2), y: p.y + 2, z: rnd(-1, 2), vy: rnd(24, 36), life: 0.8, s: 0.5, tile: T.spark, dir: 0.06, c: WHITE, a: 0.45 });
      if (this.gfx.tier === 0 && p.k !== 'zone' && p.k !== 'portal') this.blob(p.x, p.y, p.r * 2.6);
    }
    this.ejectFrame(dt);
    this.shells.frame(dt, k, w, this.rig.cam);
    if (this.plane) { const q = this.plane; q.t += dt; q.x += q.d * 62 * dt; q.m.position.set(q.x, q.y + Math.sin(q.t * 3), -5); q.m.rotation.x = Math.sin(q.t * 2) * 0.1; if (q.t > 4) { q.m.removeFromParent(); this.plane = null; } }

    // Aim guide of whoever is playing on this device.
    const a = this.guideFor >= 0 ? w.tank(this.guideFor) : undefined, aim = this.guideFor >= 0 ? this.aims.get(this.guideFor) : undefined;
    if (a && aim && (s.phase === 'aim' || s.phase === 'barrier') && !a.dead) this.guide.draw(w, a, aim, this.p, time, L(this.colorOf(a), 1.2), this.guideSeconds);
    this.weather(dt);
    this.missed(dt);
    for (const [id, q] of this.pend) { q.t -= real; q.age += real; if (q.t <= 0 || q.age > 0.5) { const n = Math.round(q.sum); if (n > 0) this.labels.number(q.x, q.y, `-${n}`, q.crit ? 'crit' : q.kind === 'poison' ? 'poison' : q.kind === 'fire' ? 'fire' : n >= 30 ? 'big' : 'std', Math.min(2.1, 0.95 + n * 0.018)); this.pend.delete(id); } }

    this.fx.update(dt, real);
    this.d.update(dt, w.t, s.waterY, 25 * s.grav, (x, y) => this.fx.splash(x, y, 0.4));
    this.b.update(dt);
    this.p.update(dt, s.wind, this.rig.cam, w.t, s.waterY);
    this.lamps(w, lead, dt);
    this.gfx.render(this.scene, this.rig.cam, this.look, real);
    this.labels.visible = this.tags;
    this.labels.update(real, this.rig, this.gfx.w, this.gfx.h);
  }

  private missed(dt: number): void {
    if (this.missT <= 0) return;
    this.missT -= dt;
    const w = this.world!;
    if (this.missT > 0 || w.s.shells.length || this.shotDmg > 0 || this.shooter < 0) return;
    const me = w.s.players[this.shooter];
    for (const [id, v] of this.tanks) { const t = w.tank(id); if (!t || t.dead || t.slot < 0 || w.s.players[t.slot].team === me.team) continue; v.smug = 2.4; if (Math.random() < 0.28) this.say(id, pick(MISS)); break; }
  }

  private slopeAt(x: number, y: number, r: number): number {
    const t = this.world!.t, d = r * 0.75, a = t.floor(x - d, y + r * 0.6), b = t.floor(x + d, y + r * 0.6);
    return Math.max(-0.62, Math.min(0.62, Math.atan2(b - a, d * 2)));
  }
  private blob(x: number, y: number, s: number): void { const w = this.world!, f = w.t.floor(x, y); if (f > w.s.waterY && y - f < 30) this.p.draw(x, f + 0.25, 1.4, s * (1 + (y - f) * 0.03), T.glow, [0, 0, 0], 0.55 * Math.max(0, 1 - (y - f) / 30), 0, 0, 1.6); }

  private tankFrame(t: Tank, dt: number, k: number, lead: ReturnType<ShellViews['lead']>): void {
    const v = this.tanks.get(t.id), w = this.world!, s = w.s;
    if (!v) return;
    const x = v.px + (v.x - v.px) * k, y0 = v.py + (v.y - v.py) * k, R = t.r / 2.2;
    for (const q of ['hurtT', 'happy', 'smug', 'fear'] as const) v[q] = Math.max(0, v[q] - dt);
    if (v.hurtT <= 0) v.hurtK = 0;
    // Arrivals float down on a parachute, purely for show.
    let y = y0, air = false;
    if (v.drop > 0 || v.dropY > 0) {
      v.drop -= dt;
      if (v.drop <= 0) { v.drop = 0; v.dropY = Math.max(0, v.dropY - (v.dropY > 22 ? 78 : 34) * dt); if (v.dropY === 0) { v.rig.thump(18); this.fx.on({ e: 'thud', x, y: y0 - t.r, v: 24 }); } }
      y += v.dropY; air = v.dropY > 0.4;
    }
    const golf = t.st === 7 && s.shells.some(q => q.k === 'golf' && q.own === t.id), hidden = t.dead || golf || t.y < -20;
    v.rig.root.visible = !hidden;
    const need = !hidden && (air || (t.chute > 0 && !t.ground));
    if (need && !v.chute) { v.chute = new THREE.Mesh(propGeo('chute'), this.extraMat); v.chute.castShadow = true; v.chute.scale.setScalar(0.01); this.scene.add(v.chute); }
    if (v.chute) { const c = v.chute, u = damp(c.scale.x, need && (v.dropY < 60 || t.chute > 0) ? 1.15 * R : 0, 9, dt); c.scale.setScalar(Math.max(0.001, u)); c.position.set(x, y + 3.6 * R, 0); c.rotation.z = Math.sin(this.time * 2.2 + t.id) * 0.12; if (!need && u < 0.03) { c.removeFromParent(); v.chute = null; } }
    if (hidden) { this.shieldFrame(v, t, x, y, dt, false); this.tag(t, v, x, y, dt, true); return; }

    // Knocked about: tumble in the air, then land on the tracks as if nothing happened.
    const sp = Math.hypot(t.vx, t.vy), held = t.st === 7;
    if (held) { v.tumble += dt * (v.x > v.px ? -7 : 7); v.tumbleV = 0; } else if (!t.ground && !t.fly && (Math.abs(v.tumbleV) > 0.4 || Math.abs(v.tumble) > 0.01)) { v.tumble += v.tumbleV * dt; v.tumbleV *= 1 - dt * 0.35; }
    if ((t.ground || t.fly) && !held) { v.tumble = Math.atan2(Math.sin(v.tumble), Math.cos(v.tumble)); v.tumble = damp(v.tumble, 0, 12, dt); v.tumbleV = 0; }
    v.rig.root.position.set(x, y, 0);
    v.rig.root.rotation.z = v.tumble;
    const want = t.ground && !t.fly && !air ? this.slopeAt(x, y0, t.r) : 0;
    v.slope = damp(v.slope, want, 16, dt);
    v.dirt = damp(v.dirt, Math.min(1, (1 - t.hp / t.maxHp) * 0.95), 3, dt);

    // Whose gun points where: live input beats the last simulated value.
    const live = this.aims.get(t.id), acting = s.actors.includes(t.id), a = live && acting && (s.phase === 'aim' || (s.phase === 'barrier' && this.guideFor === t.id)) ? live : null, def = a ? WEAPONS[a.w] : null;
    let aim = t.aim, face = t.face;
    if (a && def) { if (def.aim === 'target') { const dx = a.x - t.x, dy = a.y - t.y; aim = Math.max(20, Math.min(160, Math.atan2(Math.max(4, dy + Math.abs(dx) * 0.6), dx) / DEG)); face = dx >= 0 ? 1 : -1; } else if (def.aim !== 'self') { aim = a.a; face = Math.cos(a.a * DEG) >= 0 ? 1 : -1; } if (t.mv) face = t.mv; }
    if (v.rig instanceof TankRig) v.rig.low = [2.5, 3.1, 3.7].some(k => w.t.sample(x, y + k * R) > 0);
    v.rig.update(dt, { face, aim, slope: v.slope, dx: (v.x - v.px) * (dt * 60), dy: 0, ground: t.ground && !air && t.mv !== 0 || (t.ground && Math.abs(v.x - v.px) > 0.001), look: this.gaze(t, v, lead, a), mood: this.mood(t, v, lead, acting, dt, air), wind: s.wind, frozen: t.frozen > 0, dirt: v.dirt, hold: held });

    this.shieldFrame(v, t, x, y, dt, true);
    if (this.gfx.tier === 0) this.blob(x, y0, t.r * 3.1);
    // Smoke, fumes and other signs of wear.
    v.smoke -= dt;
    if (v.smoke <= 0) {
      v.smoke = 0.09;
      const low = t.hp / t.maxHp, ex = x - (v.x > v.px ? 1 : -1) * 2.4 * R;
      if (t.mv && t.ground) { if (Math.random() < 0.7) this.p.add({ x: ex, y: y - 1.2 * R, z: rnd(0, 2.2), vx: -t.mv * rnd(1, 5), vy: rnd(1, 3), drag: 2, life: rnd(0.4, 0.7), s: 0.8, s1: 2, tile: T.dust, rot: rnd(0, 6), c: [L(this.theme.soil.stone), L(this.theme.soil.mid)], a: 0.55 }); }
      if (low < 0.35 && t.hp > 0 && Math.random() < 0.6) this.p.add({ x: x + rnd(-1, 1), y: y + 0.8, z: -1, vx: rnd(-0.6, 0.6), vy: rnd(3, 5.5), wind: 0.5, life: rnd(0.9, 1.6), s: 0.9, s1: rnd(2.4, 3.4), tile: T.puff, rot: rnd(0, 6), spin: rnd(-1, 1), c: [L('#5a5258'), L('#8a8488')], a: 0.6 });
      if (t.hp <= 0) { this.p.add({ x: x + rnd(-1.4, 1.4), y: y + rnd(0, 1.4), z: 1.6, vy: rnd(4, 8), life: 0.5, s: 2, s1: 0.5, tile: T.flame, c: [L('#fff0b0', 2), L('#ff8a2a', 1.5)], add: 0.5 }); this.p.add({ x: x + rnd(-1, 1), y: y + 2, z: -1, vy: rnd(5, 8), wind: 0.5, life: 1.4, s: 1.4, s1: 4, tile: T.puff, rot: rnd(0, 6), c: [L('#3a343c')], a: 0.7 }); }
      if (t.poison > 0 && Math.random() < 0.35) this.p.add({ x: x + rnd(-1.8, 1.8), y: y + rnd(0, 2), z: 2.4, vy: rnd(1.5, 3), life: 0.9, s: 0.4, s1: 1, tile: T.bubble, c: [L('#b8f56a', 1.3)], a: 0.9 });
      if (t.thr && t.jet > 0) for (let i = 0; i < 2; i++) this.p.add({ x: x + rnd(-1.2, 1.2), y: y - 1.8, z: rnd(-1, 1), vx: rnd(-2, 2), vy: rnd(-26, -16), drag: 2, life: 0.4, s: 1.6, s1: 2.6, tile: T.flame, rot: Math.PI, c: [L('#fff0b0', 2.4), L('#ff8a2a', 1.7), L('#8a8488')], add: 0.6 });
    }
    if (acting && t.eagle) this.p.draw(x, y + 0.6, -1, 9 + Math.sin(this.time * 5), T.glow, L('#ffd23e', 0.9), 0.6, 1);
    void sp;
    this.tag(t, v, x, y, dt, air);
  }

  private shieldFrame(v: TankView, t: Tank, x: number, y: number, dt: number, show: boolean): void {
    const on = show && t.shield > 0;
    if (on && !v.shield) {
      v.shieldU = { uC: { value: new THREE.Color('#58c8ff') }, uTime: SHARED.uTime, uHit: { value: 1 } };
      v.shield = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 20), new THREE.ShaderMaterial({ uniforms: v.shieldU, vertexShader: BUBBLE_VS, fragmentShader: SHIELD_FS, transparent: true, depthWrite: false }));
      v.shield.renderOrder = 8; v.shield.scale.setScalar(0.01); this.scene.add(v.shield);
    }
    if (!v.shield) return;
    const q = damp(v.shield.scale.x, on ? t.r * 1.95 : 0, 12, dt);
    v.shield.scale.setScalar(Math.max(0.001, q)); v.shield.position.set(x, y + 0.7 * t.r / 2.2, 0); v.shield.visible = q > 0.05;
    v.shieldU!.uHit.value = Math.max(0, v.shieldU!.uHit.value - dt * 3.2);
  }

  private gaze(t: Tank, v: TankView, lead: ReturnType<ShellViews['lead']>, a: Aim | null): { x: number; y: number } | null {
    const w = this.world!;
    if (lead && lead.own !== t.id || lead && w.s.phase === 'act') return { x: lead.x - v.x, y: lead.y - v.y - 3 };
    if (a) { const d = WEAPONS[a.w]?.aim; return d === 'target' ? { x: a.x - v.x, y: a.y - v.y } : { x: Math.cos(a.a * DEG) * 20, y: Math.sin(a.a * DEG) * 14 }; }
    const c = w.active();
    if (c && c.id !== t.id) return { x: c.x - v.x, y: c.y - v.y + 2 };
    let n: Tank | null = null, d = 1e9;
    for (const q of w.s.tanks) if (!q.dead && q.team !== t.team) { const r = Math.hypot(q.x - t.x, q.y - t.y); if (r < d) { d = r; n = q; } }
    return n ? { x: n.x - v.x, y: n.y - v.y } : null;
  }

  private mood(t: Tank, v: TankView, lead: ReturnType<ShellViews['lead']>, acting: boolean, dt: number, air: boolean): Mood {
    const s = this.world!.s;
    if (t.hp <= 0) return 'ko';
    if (v.hurtT > 0) return v.hurtK > 18 ? 'dizzy' : 'shock';
    if (t.frozen > 0) return 'shock';
    if (lead && lead.st === 0) {
      // A shell on its way here: worry first, then duck.
      const dx = t.x - lead.x, dy = t.y - lead.y, d = Math.hypot(dx, dy), closing = (dx * lead.vx + dy * lead.vy) / (d || 1);
      if (d < 46 && closing > 6 && (lead.own !== t.id || lead.age > 40)) { if (d < 19) v.rig.duckFor(0.5); return d < 26 ? 'shock' : 'worry'; }
    }
    if (air) return 'happy';
    if (v.happy > 0) return 'happy';
    if (v.fear > 0) return 'worry';
    if (v.smug > 0) return 'smug';
    if (acting && s.phase === 'aim') return 'angry';
    if (!t.ground && !t.fly) return 'shock';
    if (t.hp / t.maxHp < 0.3) return 'worry';
    if (!acting && s.phase === 'aim') { v.bored += dt; if (v.bored > 16) { if (Math.random() < dt * 0.9) this.p.add({ x: v.x + 1, y: v.y + 4.4, z: 2, vx: rnd(0.8, 1.6), vy: rnd(1.5, 2.4), life: 1.7, s: 0.6, s1: 1.7, tile: T.zed, rot: rnd(-0.3, 0.3), c: [[1.05, 1.05, 1.15] as C3], a: 1 }); return 'sleep'; } }
    return 'calm';
  }

  private tag(t: Tank, v: TankView, x: number, y: number, dt: number, hide: boolean): void {
    if (!this.tags) return;
    const boss = !!UNITS[t.unit]?.boss, s = this.world!.s;
    this.labels.tag({ id: t.id, name: t.name, color: this.colorOf(t), hp: t.hp, max: t.maxHp, shield: t.shield, x, y: y + (v.hero ? 5.2 : t.r + 2) * (v.hero ? t.r / 2.2 : 1), active: s.actors.length === 1 && s.actors[0] === t.id && (s.phase === 'aim' || s.phase === 'ready'), poison: t.poison, frozen: t.frozen, burn: t.burn, boss, hide, foe: !v.hero }, dt);
  }

  private ejectFrame(dt: number): void {
    const w = this.world!;
    this.ejects = this.ejects.filter(e => {
      e.t += dt;
      const g = e.g, wind = w.s.wind;
      if (e.wet) {
        // Bobbing in a life ring, waving at the winner.
        e.vy -= 20 * dt; g.position.y += e.vy * dt; const sea = w.s.waterY + 0.4 + Math.sin(e.t * 2.4) * 0.25;
        if (g.position.y < sea) { g.position.y = damp(g.position.y, sea, 7, dt); e.vy *= 0.8; }
        g.position.x += (wind * 0.25 + e.vx * 0.2) * dt; g.position.z = damp(g.position.z, 5, 1, dt); g.rotation.z = Math.sin(e.t * 1.8) * 0.14;
        e.rig.eye.uMode.value = e.t > 1 ? 0 : 2; e.rig.eye.uTilt.value = -0.5;
      } else {
        const open = e.t > 0.85;
        e.vy -= (open ? 22 : 34) * dt;
        if (open) { if (e.spin) g.rotation.z = Math.atan2(Math.sin(g.rotation.z), Math.cos(g.rotation.z)); e.vy = Math.max(e.vy, -4.2); e.vx = damp(e.vx, wind * 1.3, 1.2, dt); e.spin = 0; g.rotation.z = damp(g.rotation.z, Math.sin(e.t * 2.1) * 0.22, 9, dt); }
        g.rotation.z += e.spin * dt; g.position.x += e.vx * dt; g.position.y += e.vy * dt; g.position.z = damp(g.position.z, 4.5, 1, dt);
        e.chute.scale.setScalar(Math.max(0.01, damp(e.chute.scale.x, open ? 0.95 : 0.01, 8, dt)));
        const f = w.t.floor(g.position.x, g.position.y) + 0.9;
        if (open && e.vy < 0 && g.position.y < Math.max(f, w.s.waterY)) { g.position.y = Math.max(f, w.s.waterY); e.vy = 0; e.vx *= 0.9; if (e.t < 90) e.t = Math.max(e.t, 5.2); }
      }
      e.rig.eye.uTime.value = this.time;
      const gone = e.t > (e.wet ? 6 : 7);
      if (gone) { g.scale.multiplyScalar(1 - Math.min(1, dt * 7)); if (g.scale.x < 0.05) { this.fx.puffs(g.position.x, g.position.y, 5, 1.4, WHITE, { size: 1.2 }); g.removeFromParent(); return false; } }
      return true;
    });
  }

  private aimSun(force = false): void {
    if (!this.sun) return;
    const r = this.rig, th = this.theme, want = Math.ceil((r.w * 0.6 + 6) / 8) * 8;
    if (force || want > this.span || want < this.span - 20) { this.span = want; const c = this.sun.shadow.camera; Object.assign(c, { left: -want, right: want, top: want * 0.85, bottom: -want * 0.85, near: 10, far: 420 }); c.updateProjectionMatrix(); }
    // Move in whole texels so shadow edges do not crawl.
    const q = (this.span * 2) / this.sun.shadow.mapSize.x * 4, x = Math.round(r.x / q) * q, y = Math.round(r.y / q) * q;
    this.sun.target.position.set(x, y, -2); this.sun.position.set(x + th.sun.dir[0] * 180, y + th.sun.dir[1] * 180, -2 + th.sun.dir[2] * 180);
  }

  private lamps(w: World, lead: ReturnType<ShellViews['lead']>, dt: number): void {
    this.lampBoom.t = Math.max(0, this.lampBoom.t - dt * 0.9);
    if (this.look.night <= 0) return;
    const P = this.look.nightPos, h = this.rig.height; let i = 0;
    const put = (x: number, y: number, r: number, k: number): void => { if (i > 5) return; const s = this.rig.toScreen(x, y); P[i++].set(s.u, 1 - s.v, r / h, k); };
    const a = w.active();
    if (a) put(a.x + a.face * 7, a.y + 4, 30, 1);
    if (lead) put(lead.x, lead.y, 20, 0.95);
    if (this.lampBoom.t > 0) put(this.lampBoom.x, this.lampBoom.y, 48, Math.min(1, this.lampBoom.t * 1.6));
    for (const t of w.s.tanks) if (!t.dead && t !== a) put(t.x, t.y + 1, 13, 0.75);
    while (i < 6) P[i++].set(0, 0, 0, 0);
  }

  private weather(dt: number): void {
    const th = this.theme, R = this.rig, w = this.world!, wind = w.s.wind, d = this.p.density, W = R.w * 0.62, H = R.height * 0.6;
    const rate = { pollen: 9, dust: 26, snow: 46, embers: 24, stars: 0, sprinkles: 16, leaves: 12, rain: 90 }[th.weather] * d * Math.min(1.5, R.w / 110);
    this.wx += rate * dt;
    while (this.wx > 1) {
      this.wx--;
      const x = R.x + rnd(-W, W), y = R.y + rnd(-H, H), top = R.y + H + 3, z = rnd(-26, 9);
      switch (th.weather) {
        case 'pollen': this.p.add({ x, y, z, vx: rnd(-0.6, 0.6), vy: rnd(-0.3, 0.7), wind: 0.12, drag: 0.2, life: rnd(3, 6), fadeIn: 1, s: rnd(0.25, 0.55), tile: T.glow, c: [L('#fff8c8', 1.5)], a: 0.7, add: 0.8 }); break;
        case 'dust': this.p.add({ x: x - Math.sign(wind || 1) * 14, y: w.s.waterY + rnd(4, 62), z, vx: wind * 3.4 + Math.sign(wind || 1) * 5, vy: rnd(-0.8, 0.8), life: rnd(1.4, 2.6), fadeIn: 0.4, s: rnd(0.22, 0.5), tile: T.spark, dir: 0.09, c: [L('#ffe6bc', 1.1)], a: 0.5 }); break;
        case 'snow': this.p.add({ x: x - wind * 2, y: top, z, vx: rnd(-1, 1) + wind * 0.8, vy: rnd(-11, -6), life: 9, s: rnd(0.35, 0.85), tile: Math.random() < 0.3 ? T.flake : T.glow, rot: rnd(0, 6), spin: rnd(-1, 1), c: [L('#ffffff', 1.15)], a: 0.9, a1: 0.9, hit: z > -8 && z < 3 ? 1 : 0 }); break;
        case 'embers': this.p.add({ x, y: w.s.waterY + rnd(-2, 34), z, vx: rnd(-1.5, 1.5), vy: rnd(3, 10), wind: 0.3, life: rnd(1.6, 3.6), fadeIn: 0.3, s: rnd(0.25, 0.6), s1: 0.1, tile: T.glow, c: [L('#ffd070', 2.6), L('#ff5a1f', 2)], a: 1, add: 1 }); break;
        case 'sprinkles': this.p.add({ x, y: top, z, vx: rnd(-1, 1) + wind * 0.4, vy: rnd(-6, -3), life: 12, s: rnd(0.5, 0.8), tile: T.dash, rot: rnd(0, 6), spin: rnd(-2, 2), c: [pick([L('#ff8ac4'), L('#8ae4ff'), L('#ffe27a'), L('#b8f58a')])], a: 0.8, a1: 0.8, hit: z > -8 && z < 3 ? 2 : 0 }); break;
        case 'leaves': this.p.add({ x: x - wind * 3, y: top, z, vx: rnd(-2, 2) + wind * 0.8, vy: rnd(-5, -2.4), life: 14, s: rnd(0.7, 1.3), tile: T.leaf, rot: rnd(0, 6), spin: rnd(-1.6, 1.6), flip: rnd(1.5, 4), c: [pick([L('#e8862a'), L('#c9512f'), L('#f0b83a'), L('#a8622a')])], a: 1, a1: 0.9, hit: z > -8 && z < 3 ? 2 : 0 }); break;
        case 'rain': this.p.add({ x: x - wind * 1.6, y: top + 6, z, vx: wind * 1.6, vy: rnd(-78, -60), life: 2.4, s: 0.5, tile: T.spark, dir: 0.055, c: [L('#a8c8ff', 1.1)], a: 0.4, a1: 0.4, hit: z > -8 && z < 3 ? 1 : 0 }); break;
      }
    }
  }

  /** Living tank under a world position, for tapping on things. */
  pick(x: number, y: number): Tank | null { for (const t of this.world?.s.tanks ?? []) if (!t.dead && Math.hypot(t.x - x, t.y - y) < t.r + 2) return t; return null; }
  dispose(): void { this.unload(); this.labels.dispose(); void this.host; }
}
const MISS = ['Missed me!', 'Not even close!', 'Is that all?', 'Over here!', 'Nice crater.', 'My turn!', 'Whoosh!'];
let RG: THREE.BufferGeometry | null = null;
const ringGeo = (): THREE.BufferGeometry => (RG ??= new THREE.TorusGeometry(0.95, 0.32, 14, 30));

