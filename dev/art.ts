/**
 * Renders the static artwork for the menus with the game's own models: icon sheets, portraits, mode cards, map previews
 * and app icons. `node scripts/make-art.mjs` opens this page and writes the results to public/art.
 */
import * as THREE from 'three';
import '@fontsource/lilita-one';
import { CRITTER, CRITTERS } from '../src/data/critters.ts';
import { MAPS } from '../src/data/maps.ts';
import { UNIT_LIST } from '../src/data/units.ts';
import { WEAPON_LIST, WEAPONS } from '../src/data/weapons.ts';
import { makeConfig, slot } from '../src/game/config.ts';
import { hatModel, HEADS, type Mood } from '../src/render/critterModel.ts';
import { makeEnv } from '../src/render/env.ts';
import { applyTheme, Gfx, newLook } from '../src/render/gfx.ts';
import { HATS } from '../src/render/hats.ts';
import { Kit } from '../src/render/kit.ts';
import { PAINTS } from '../src/render/paints.ts';
import { propGeo, weaponModel } from '../src/render/propModels.ts';
import { RobotRig, robotScale } from '../src/render/robotModel.ts';
import { shellGeo } from '../src/render/shellModels.ts';
import { TankRig } from '../src/render/tankModel.ts';
import { THEMES } from '../src/render/themes.ts';
import { setToyEnv, toyMat } from '../src/render/toy.ts';
import { GameView } from '../src/render/view.ts';
import { fire } from '../src/sim/arms.ts';
import { addProp, stepProps } from '../src/sim/props.ts';
import { addUnit } from '../src/sim/setup.ts';
import { stepShells } from '../src/sim/shells.ts';
import type { Prop, PropKind, Tank, ThemeId } from '../src/sim/types.ts';
import { World } from '../src/sim/world.ts';

interface Out { file: string; url: string }
const INK = '#1d1830';

// ---------------------------------------------------------------- icons on a transparent background
let R: THREE.WebGLRenderer | null = null;
const S = 384;
const stage = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 1, 300);
function studio(): THREE.WebGLRenderer {
  if (R) return R;
  R = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(S, S, false); R.setClearColor(0, 0);
  R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.06; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
  const th = THEMES.meadow; setToyEnv(makeEnv(R, th));
  const sun = new THREE.DirectionalLight('#fff4de', 3.3); sun.position.set(-9, 16, 17); sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0008;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 60 });
  stage.add(sun, sun.target, new THREE.HemisphereLight('#eaf4ff', '#a88f7a', 1.7));
  return R;
}
/** Renders one object so it fills the cell, then gives it a dark sticker outline. */
function shot(o: THREE.Object3D, px: number, fill = 0.86, line = 0.026, box?: THREE.Box3): HTMLCanvasElement {
  const r = studio();
  stage.add(o); o.updateMatrixWorld(true);
  const b = box ?? new THREE.Box3().setFromObject(o, true), c = b.getCenter(new THREE.Vector3());
  // Fit by projecting the corners rather than using a sphere, so long things fill the cell too.
  cam.position.set(c.x, c.y + 6, c.z + 40); cam.lookAt(c); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  let m = 0; const v = new THREE.Vector3(); const pts: THREE.Vector3[] = [];
  o.traverse(k => { const q = k as THREE.Mesh; if (!q.isMesh || !q.visible) return; const p = q.geometry.attributes.position; const step = Math.max(1, Math.floor(p.count / 500)); for (let i = 0; i < p.count; i += step) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(q.matrixWorld).clone()); });
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  if (box) { x0 = y0 = -1; x1 = y1 = 1; m = 0; for (const k of [box.min, box.max]) { v.copy(k).project(cam); x0 = Math.min(x0, v.x); } }
  for (const p of pts) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
  m = Math.max(x1 - x0, y1 - y0) / 2;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, k = fill / m;
  const P = cam.projectionMatrix.clone();
  cam.projectionMatrix.premultiply(new THREE.Matrix4().makeTranslation(-cx * k, -cy * k, 0).multiply(new THREE.Matrix4().makeScale(k, k, 1)));
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  r.render(stage, cam);
  cam.projectionMatrix.copy(P);
  o.removeFromParent();
  return outline(r.domElement, px, line);
}
function outline(src: HTMLCanvasElement, px: number, line: number, colour = INK): HTMLCanvasElement {
  const mk = (): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; return [c, g]; };
  const [ink, g] = mk(); g.drawImage(src, 0, 0, S, S); g.globalCompositeOperation = 'source-in'; g.fillStyle = colour; g.fillRect(0, 0, S, S);
  const [out, q] = mk(); const w = line * S;
  if (w > 0) for (let i = 0; i < 28; i++) q.drawImage(ink, Math.cos((i / 28) * 6.283) * w, Math.sin((i / 28) * 6.283) * w);
  // Behind glass there is pale sky, not the ink of the outline.
  const [pane, l] = mk(); l.drawImage(src, 0, 0, S, S); const im = l.getImageData(0, 0, S, S), A = new Uint8ClampedArray(im.data), n = Math.round(S * 0.014), at = (x: number, y: number): boolean => A[(y * S + x) * 4 + 3] > 8;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; if (A[i + 3] < 225 && at(x, y) && at(x - n, y) && at(x + n, y) && at(x, y - n) && at(x, y + n)) im.data.set([196, 230, 244, 255], i); else im.data[i + 3] = 0; }
  l.putImageData(im, 0, 0); q.drawImage(pane, 0, 0);
  q.drawImage(src, 0, 0, S, S);
  const c = document.createElement('canvas'); c.width = c.height = px; const h = c.getContext('2d')!; h.imageSmoothingQuality = 'high'; h.drawImage(out, 0, 0, px, px);
  return c;
}
const mesh = (g: THREE.BufferGeometry, rx = 0.18, ry = -0.5, rz = 0): THREE.Object3D => { const m = new THREE.Mesh(g, toyMat()); m.castShadow = m.receiveShadow = true; m.rotation.set(rx, ry, rz); const o = new THREE.Group(); o.add(m); return o; };
const kit = (fn: (k: Kit) => void): THREE.BufferGeometry => { const k = new Kit(1.4); fn(k); return k.bake(); };
const star = (r: number, n = 5, inner = 0.52): [number, number][] => Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / n, q = i % 2 ? r * inner : r; return [Math.cos(a) * q, Math.sin(a) * q] as [number, number]; });
/** Things that are not weapons but need an icon in the same style. */
const EXTRA: Record<string, () => THREE.Object3D> = {
  star: () => mesh(kit(k => k.ext(star(2), 1, 0.32, { c: '#ffc62e', r: 0.25 })), 0.1, -0.35),
  crown: () => mesh(hatModel('crown') ?? kit(k => k.ball(1, { c: '#ffc62e' })), 0.3, -0.4),
  moon: () => mesh(kit(k => { const p: [number, number][] = []; for (let i = 0; i <= 26; i++) { const a = 0.9 + (i / 26) * 4.5; p.push([Math.cos(a) * 2, Math.sin(a) * 2]); } for (let i = 26; i >= 0; i--) { const a = 1.25 + (i / 26) * 3.8; p.push([0.72 + Math.cos(a) * 1.66, Math.sin(a) * 1.7]); } k.ext(p, 0.9, 0.24, { c: '#ffe9a0', r: 0.5 }); }), 0.1, -0.3),
  feather: () => mesh(kit(k => { k.ext([[-0.1, -2.4], [0.5, -1.7], [0.9, -0.6], [0.95, 0.7], [0.5, 1.9], [0, 2.5], [-0.55, 1.8], [-0.9, 0.6], [-0.8, -0.7], [-0.4, -1.7]], 0.4, 0.16, { c: '#ffffff', r: 0.9 }); k.tube([[-0.1, -3.2, 0.2], [0, -1, 0.32], [0.05, 1.9, 0.24]], 0.1, { c: '#e0a33e' }); }), 0.1, -0.4, -0.6),
  acorn: () => mesh(propGeo('acorn'), 0.15, -0.5, -0.3), ball: () => mesh(propGeo('ball'), 0.2, -0.5), barrel: () => mesh(propGeo('barrel'), 0.35, -0.7, 0), target: () => mesh(propGeo('target'), 0.05, -0.55),
  trophy: () => mesh(kit(k => { k.lathe([[0, -2.1], [1.15, -2.1], [1.2, -1.75], [0.5, -1.55], [0.3, -1.1], [0.36, -0.7], [1.1, -0.2], [1.5, 0.7], [1.62, 1.9], [1.46, 1.9], [1.3, 0.8], [0, 0.1]], { c: '#ffc62e', r: 0.18, m: 0.5 }); k.both(s => k.torus(0.72, 0.17, { c: '#ffb01f', r: 0.2, m: 0.5, at: [1.65 * s, 0.85, 0] })); k.ext(star(0.62), 0.3, 0.1, { c: '#ffffff', r: 0.4, at: [0, 0.85, 1.36] }); k.drum(1.25, 0.6, { c: '#6b4630', r: 0.5, at: [0, -2.35, 0] }); }), 0.12, -0.35),
  lock: () => mesh(kit(k => { k.box(2.7, 2.2, 1.2, { c: '#8f97ab', r: 0.35, m: 0.3, at: [0, -0.7, 0], round: 0.4 }); k.torus(0.85, 0.26, { c: '#c9d0de', r: 0.25, m: 0.6, at: [0, 0.65, 0] }, 180); k.both(s => k.cyl(0.26, 0.26, 0.5, { c: '#c9d0de', r: 0.25, m: 0.6, at: [0.85 * s, 0.45, 0] })); k.drum(0.36, 0.2, { c: '#2b2740', at: [0, -0.55, 0.6], rot: [90, 0, 0] }); k.box(0.24, 0.7, 0.2, { c: '#2b2740', at: [0, -1, 0.6] }); }), 0.1, -0.35),
  heart: () => mesh(kit(k => { const p: [number, number][] = []; for (let i = 0; i < 36; i++) { const t = (i / 36) * 6.283; p.push([1.9 * Math.sin(t) ** 3, 1.5 * Math.cos(t) - 0.6 * Math.cos(2 * t) - 0.24 * Math.cos(3 * t) - 0.1 * Math.cos(4 * t)]); } k.ext(p, 1.1, 0.36, { c: '#ff4a5e', r: 0.2 }); }), 0.05, -0.35),
  dice: () => mesh(kit(k => { k.box(2.6, 2.6, 2.6, { c: '#fff6e8', r: 0.3, round: 0.45 }); const d = (x: number, y: number, z: number, rx: number, ry: number): void => { k.drum(0.27, 0.12, { c: '#ff5a3a', at: [x, y, z], rot: [rx, 0, ry] }); }; d(-0.65, 0.65, 1.3, 90, 0); d(0.65, -0.65, 1.3, 90, 0); d(0, 0, 1.3, 90, 0); for (const a of [-0.6, 0.6]) for (const b of [-0.6, 0.6]) { d(1.3, a, b, 0, 90); d(a, 1.3, b, 0, 0); } }), 0.5, -0.65),
  robot: () => { const r = new RobotRig('grunt', 1); settle(r); return r.root; },
};
const settle = (r: TankRig | RobotRig, o: Partial<{ face: number; aim: number; mood: Mood; look: { x: number; y: number } | null }> = {}): void => { r.snapAim(o.face ?? 1, o.aim ?? 24); for (let i = 0; i < 80; i++) r.update(1 / 60, { face: o.face ?? 1, aim: o.aim ?? 24, slope: 0, dx: 0, dy: 0, ground: true, look: o.look ?? { x: 8, y: 2 }, mood: o.mood ?? 'calm', wind: 2, frozen: false, dirt: 0, hold: false }); };

function sheet(cells: HTMLCanvasElement[], cols: number, px: number): HTMLCanvasElement { const c = document.createElement('canvas'); c.width = cols * px; c.height = Math.ceil(cells.length / cols) * px; const g = c.getContext('2d')!; cells.forEach((k, i) => g.drawImage(k, (i % cols) * px, Math.floor(i / cols) * px)); return c; }
const url = (c: HTMLCanvasElement, type = 'image/webp', q = 0.86): string => c.toDataURL(type, q);

// ---------------------------------------------------------------- pictures of the actual game
let view: GameView | null = null;
const canvas = document.getElementById('c') as HTMLCanvasElement;
function camera(): GameView { if (view) return view; const g = new Gfx(canvas); g.auto = false; g.setTier(2); view = new GameView(g, document.getElementById('host')!); view.tags = false; return view; }
/** Copies the canvas right after drawing, before the browser clears it. */
function grab(v: GameView, w: number, h: number, draw: () => void): HTMLCanvasElement { v.gfx.resize(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; draw(); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, w, h); return c; }
interface Pose { theme: ThemeId; seed: number; a: string; b: string; w: number; hatA?: string; hatB?: string; cx?: number; up?: number; run: number; set: (w: World, a: Tank, b: Tank, k: Kitbag) => void; after?: (w: World, a: Tank, b: Tank, k: Kitbag) => void }
interface Kitbag { v: GameView; g: number; put(t: Tank, x: number, face: number, aim: number, up?: number): void; prop(k: PropKind, x: number, up: number, v?: string): Prop; foe(id: string, x: number, up?: number, aim?: number): Tank; shoot(t: Tank, w: string, a: number, p: number): void; feel(t: Tank, m: 'happy' | 'smug' | 'fear' | 'hurtT', k?: number): void; tilt(t: Tank, a: number): void }
const C = 95;
const POSES: Record<string, Pose> = {
  duel: { theme: 'meadow', seed: 5, a: 'fox', b: 'penguin', w: 37, run: 11, set: (w, a, b, k) => { k.put(a, C - 11, 1, 38); k.put(b, C + 10, -1, 140); k.shoot(a, 'pea', 34, 60); }, after: (w, a, b, k) => { boom(w, C + 15, k.g + 2, 5.5, 'std'); k.feel(a, 'happy'); k.feel(b, 'hurtT', 1); } },
  showdown: { theme: 'canyon', seed: 9, a: 'cat', b: 'owl', w: 38, run: 17, set: (w, a, b, k) => { k.put(a, C - 12, 1, 40); k.put(b, C + 12, -1, 140); k.shoot(a, 'tri', 40, 44); k.shoot(b, 'firework', 142, 44); } },
  boomball: { theme: 'meadow', seed: 14, a: 'frog', b: 'moose', w: 38, run: 10, up: 1, set: (w, a, b, k) => { k.put(a, C - 11, 1, 30); k.put(b, C + 12, -1, 150); const q = k.prop('ball', C + 1, 10); q.vy = 14; q.vx = 5; }, after: (w, a, _b, k) => { boom(w, C - 2, k.g + 4, 4.5, 'std'); k.feel(a, 'happy'); } },
  king: { theme: 'autumn', seed: 7, a: 'bear', b: 'hare', w: 38, hatA: 'crown', run: 4, cx: 1, set: (w, a, b, k) => { w.t.fillCapsule(C - 7, k.g - 1, C + 3, k.g - 1, 5.4, 0); k.put(a, C - 2, 1, 24); k.put(b, C + 13, -1, 130); const z = k.prop('zone', C - 2, 7); z.r = 10; w.s.m.held = 0; }, after: (_w, a, b, k) => { k.feel(a, 'happy'); k.feel(b, 'fear'); } },
  rush: { theme: 'autumn', seed: 3, a: 'hamster', b: 'hare', w: 36, run: 5, set: (w, a, b, k) => { k.put(a, C - 9, 1, 30); k.put(b, C + 11, -1, 150); a.mv = 1; b.mv = -1; k.prop('acorn', C - 3, 2.4); k.prop('acorn', C + 3.4, 5.5); k.prop('acorn', C + 6.4, 2.2); }, after: (_w, a, b, k) => { k.feel(a, 'happy'); k.feel(b, 'happy'); } },
  brawl: { theme: 'candy', seed: 6, a: 'moose', b: 'cat', w: 34, run: 9, set: (w, a, b, k) => { k.put(a, C - 9, 1, 22); k.put(b, C + 9, 1, 40, 5.5); k.shoot(a, 'glove', 20, 60); }, after: (w, a, b, k) => { boom(w, C + 4.4, k.g + 5, 3.4, 'punch'); k.feel(a, 'happy'); k.feel(b, 'hurtT', 30); k.tilt(b, -0.55); } },
  arms: { theme: 'cinder', seed: 8, a: 'mole', b: 'fox', w: 37, run: 8, set: (w, a, b, k) => { k.put(a, C - 11, 1, 42); k.put(b, C + 10, -1, 140); for (const [id, x, y] of [['piano', 9.6, 12.5], ['chick', -2, 8], ['dart', 3, 13], ['meteor', -7.5, 13.5]] as const) shell(w, id, C + x, k.g + y, a.id); }, after: (_w, a, b, k) => { k.feel(b, 'fear'); k.feel(a, 'smug'); } },
  golf: { theme: 'fjord', seed: 12, a: 'penguin', b: 'hamster', w: 37, run: 12, set: (w, a, b, k) => { k.put(a, C - 11, 1, 50); k.put(b, C - 1, 1, 40); w.t.carve(C + 11, k.g + 1.8, 3.2); const h = k.prop('hole', C + 11, 0.6); h.y = k.g + 0.8; k.shoot(b, 'golf', 58, 30); }, after: (_w, a, _b, k) => k.feel(a, 'happy') },
  horde: { theme: 'neon', seed: 5, a: 'bear', b: 'fox', w: 40, run: 12, set: (w, a, b, k) => { k.put(a, C - 3, -1, 150); k.put(b, C + 3.4, 1, 30); k.foe('grunt', C - 13, 0, 30); k.foe('pyro', C - 18, 0, 30); k.foe('drone', C - 10, 11); k.foe('rusher', C + 12, 0); k.foe('mortar', C + 17.4, 0, 120); k.foe('drone', C + 13, 12); k.shoot(b, 'tri', 26, 54); k.shoot(a, 'pea', 154, 54); }, after: (w, _a, _b, k) => boom(w, C + 12, k.g + 2, 3.6, 'std') },
  mission: { theme: 'meadow', seed: 5, a: 'fox', b: 'penguin', w: 48, cx: 2, up: 2, run: 12, set: (w, a, b, k) => { k.put(a, C - 17, 1, 34); k.put(b, C - 9.6, 1, 42); k.foe('b_digger', C + 12, 0, 150); k.shoot(a, 'pea', 32, 62); k.shoot(b, 'pea', 44, 60); }, after: (w, _a, _b, k) => boom(w, C + 5, k.g + 9, 3.4, 'std') },
  tutorial: { theme: 'meadow', seed: 25, a: 'hare', b: 'owl', w: 36, hatA: 'helmet', run: 15, set: (w, a, b, k) => { k.put(a, C - 10, 1, 40); b.dead = true; k.prop('target', C + 6, 2.4); k.prop('target', C + 13, 2.4); k.shoot(a, 'pea', 42, 42); }, after: (_w, a, _b, k) => k.feel(a, 'happy') },
};
function shell(w: World, id: string, x: number, y: number, own: number): void { const t = w.tank(own)!; w.s.shells.push({ id: w.id(), k: WEAPONS[id].shell!, w: id, own, slot: t.slot, x, y, vx: id === 'meteor' ? 12 : 3, vy: id === 'dart' ? -14 : -9, age: 30, t: 0, st: 0, n: 0, d: 0, tgt: -1, mul: 1, rad: 1, sx: x, sy: y, hitIds: [], b: 0, pc: 0, eagle: false }); }
const boom = (w: World, x: number, y: number, r: number, fx: string): void => { w.events.push({ e: 'boom', x, y, r, fx, w: 'big' }); w.t.carve(x, y - 1, r * 0.55); };

function pose(name: string, W: number, H: number): HTMLCanvasElement {
  const p = POSES[name], v = camera();
  const cfg = makeConfig({ mode: 'duel', map: 'apple', rules: { crates: 0, props: 0, wind: 1 }, mutators: [], seed: p.seed, slots: [slot('A', 0, p.a, { hat: p.hatA ?? 'none', ai: 3 }), slot('B', 1, p.b, { hat: p.hatB ?? 'none', ai: 3 })] });
  // The plain map type has no floating islands that could end up in the shot.
  cfg.map = { type: 'flat', theme: p.theme, w: 190, h: 100, water: 10, stamps: [{ k: 'flat', x: C, w: 74, y: 36 }] };
  const w = new World(cfg), [a, b] = w.s.tanks, g = w.t.floor(C, 60);
  w.s.phase = 'act'; w.s.pt = 0; w.s.retreat = 999; w.s.actors = [a.id];
  const k: Kitbag = {
    v, g,
    put: (t, x, face, aim, up = 0) => { t.x = x; t.y = (up ? g : w.t.floor(x, 80)) + t.r + up; t.vx = t.vy = 0; t.face = face; t.aim = aim; t.ground = !up; },
    prop: (kind, x, up, val = '') => { const q = addProp(w, kind, x, g + up); if (val) q.v = val; q.fixed = kind === 'acorn' || q.fixed; return q; },
    foe: (id, x, up = 0, aim = 150) => { const t = addUnit(w, id, x, g + 0.1); t.y = g + t.r + up; if (up) t.fly = 1; t.face = x > C ? -1 : 1; t.aim = aim; t.brain = null; return t; },
    shoot: (t, id, ang, pow) => { const l = w.s.actors; w.s.actors = [t.id]; w.s.players[t.slot].ammo[id] = 9; t.aim = ang; fire(w, t, id, ang, pow, t.x + 20, g); w.s.actors = l; },
    feel: (t, m, q = 3) => { const z = (v as any).tanks.get(t.id); z[m] = 3; if (m === 'hurtT') { z.hurtK = q; } if (m === 'happy') z.rig.cheerFor(3); },
    tilt: (t, q) => { const z = (v as any).tanks.get(t.id); z.tumble = q; z.tumbleV = 0; },
  };
  p.set(w, a, b, k);
  w.events = [];
  v.gfx.resize(W, H); v.load(w, false);
  v.gfx.render = () => {}; v.cam.update = () => {};
  const R = v.rig, h = p.w / (W / H);
  R.look(C + (p.cx ?? 0), g + h * 0.27 + (p.up ?? 0), p.w, 99); R.snap();
  const tick = (n: number): void => { for (let i = 0; i < n; i++) { stepShells(w); stepProps(w); w.s.tick++; w.s.pt++; const e = w.events; w.events = []; v.tick(e); v.frame(1 / 60, 1); } };
  for (const t of w.s.tanks) (v as any).tanks.get(t.id).rig.snapAim(t.face, t.aim);
  tick(p.run);
  p.after?.(w, a, b, k);
  tick(9);
  (v.look as any).flash = 0;
  delete (v.gfx as any).render;
  return grab(v, W, H, () => { R.snap(); v.frame(1 / 240, 1); });
}

function mapShot(id: string, W: number, H: number): HTMLCanvasElement {
  const v = camera(), m = MAPS.find(k => k.id === id)!;
  const w = new World(makeConfig({ mode: 'duel', map: id, rules: { crates: 0 }, mutators: [], seed: 5, slots: [slot('A', 0, 'fox'), slot('B', 1, 'penguin')] }));
  for (const t of w.s.tanks) t.dead = true;
  v.gfx.resize(W, H); v.load(w, false); v.cam.update = () => {};
  for (let i = 0; i < 50; i++) { v.gfx.render = () => {}; v.frame(1 / 30, 1); }
  delete (v.gfx as any).render;
  const R = v.rig, span = Math.min(m.spec.w * 0.86, m.spec.h * 1.05 * (W / H));
  R.look(m.spec.w / 2, m.spec.water + span / (W / H) / 2 - 6, span, 99); R.snap();
  return grab(v, W, H, () => { R.snap(); v.frame(1 / 240, 1); });
}

// ---------------------------------------------------------------- app icon and share picture
/** Fox in a tank on a sunburst. `full` paints to the edges for maskable icons. */
function appIcon(px: number): HTMLCanvasElement {
  const r = new TankRig('fox', 'classic', 'none', '#ff7a2f'); settle(r, { mood: 'happy', aim: 34, look: { x: 9, y: 3 } });
  const art = shot(r.root, 384, 0.9, 0.03), c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d')!, bg = g.createRadialGradient(256, 230, 20, 256, 256, 380);
  bg.addColorStop(0, '#4fe0ea'); bg.addColorStop(1, '#128a9c'); g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#ffffff24'; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832 + 0.12; g.beginPath(); g.moveTo(256, 268); g.arc(256, 268, 420, a, a + 0.26); g.fill(); }
  g.fillStyle = '#1d183040'; g.beginPath(); g.ellipse(250, 398, 158, 22, 0, 0, 7); g.fill();
  g.imageSmoothingQuality = 'high'; g.drawImage(art, 58, 44, 396, 396);
  const o = document.createElement('canvas'); o.width = o.height = px; const q = o.getContext('2d')!; q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, px, px);
  return o;
}
function sharePic(): HTMLCanvasElement {
  const c = pose('duel', 1200, 630), g = c.getContext('2d')!;
  g.textAlign = 'center'; g.lineJoin = 'round'; g.font = '176px "Lilita One"';
  const word = (t: string, x: number, y: number, fill: string, line: number): void => { g.lineWidth = line; g.strokeStyle = INK; g.strokeText(t, x, y + 7); g.strokeText(t, x, y); g.fillStyle = fill; g.fillText(t, x, y); };
  const a = g.measureText('TANK').width, b = g.measureText('DUELL').width, x0 = 600 - (a + b) / 2;
  g.lineWidth = 34; g.strokeStyle = INK; g.strokeText('DUELL', x0 + a + b / 2, 212);
  word('TANK', x0 + a / 2, 204, '#ff8a3c', 34); word('DUELL', x0 + a + b / 2, 204, '#2fd0dc', 34);
  g.font = '46px "Lilita One"'; word('Critters. Cannons. Craters.', 600, 272, '#ffe9b0', 14);
  return c;
}

// ---------------------------------------------------------------- jobs
const JOBS: Record<string, () => Out[]> = {
  weapons: () => {
    const ids = [...new Set([...WEAPON_LIST.map(w => w.id), 'hp', 'coin', 'ult', 'clock', 'eye', 'golden', ...Object.keys(EXTRA)])];
    const cells = ids.map(id => {
      if (EXTRA[id]) return shot(EXTRA[id](), 128);
      const m = weaponModel(id), g = shellGeo(m) ?? shellGeo('pea')!;
      // Long things look best on a diagonal.
      g.computeBoundingBox(); const s = g.boundingBox!.getSize(new THREE.Vector3()), long = s.x > s.y * 1.55 && s.x > s.z * 1.3;
      return shot(mesh(g, 0.22, long ? -0.42 : -0.55, long ? 0.5 : 0), 128);
    });
    return [{ file: 'icons.webp', url: url(sheet(cells, 12, 128), 'image/webp', 0.82) }, { file: 'icons.json', url: JSON.stringify(ids) }];
  },
  critters: () => {
    const moods: Mood[] = ['calm', 'happy', 'worry', 'ko'], cells: HTMLCanvasElement[] = [];
    for (const m of moods) for (const c of CRITTERS) { const r = new TankRig(c.id, 'classic', 'none', '#ff7a2f'); settle(r, { mood: m, look: { x: 7, y: 1 } }); const o = r.critter; o.removeFromParent(); o.rotation.set(0, 0, 0); o.position.set(0, 0, 0); const g = new THREE.Group(); g.add(r.head); r.head.position.set(0, 0, 0); r.head.rotation.set(0.06, -0.98, 0); cells.push(shot(g, 176, 0.88)); r.dispose(); }
    return [{ file: 'critters.webp', url: url(sheet(cells, CRITTERS.length, 176), 'image/webp', 0.84) }];
  },
  /** Commander Quill, who leads Boot Camp: a snowy owl with a tin helmet. Only ever seen as a portrait. */
  quill: () => {
    HEADS.quill = HEADS.owl; CRITTER.quill = { ...CRITTER.owl, id: 'quill', colors: { fur: '#8ea2c6', belly: '#fbfcff', accent: '#ffa726' } };
    const r = new TankRig('quill', 'classic', 'helmet', '#d8402f'); settle(r, { mood: 'smug', look: { x: 7, y: 2 } }); const o = r.critter; o.removeFromParent(); o.position.set(0, 0, 0); o.rotation.set(0.04, -0.86, 0);
    for (const p of r.paws) p.visible = false;
    const body = o.children.find(q => (q as THREE.Mesh).isMesh && q !== r.head)!; body.scale.set(1.12, 0.62, 1.16); body.position.y -= 0.02;
    const c = shot(o, 288, 0.94); r.dispose();
    return [{ file: 'quill.webp', url: url(c, 'image/webp', 0.86) }];
  },
  /** Baron von Bolt without the legs, for the dialogue. */
  baron: () => {
    const r = new RobotRig('b_baron', robotScale('b_baron')); settle(r, { face: 1, aim: 74 });
    r.body.traverse(o => { if ((o as THREE.Mesh).isMesh && o.position.y < -1) o.visible = false; });
    const c = shot(r.root, 288, 0.94);
    return [{ file: 'baron.webp', url: url(c, 'image/webp', 0.86) }];
  },
  units: () => [{ file: 'units.webp', url: url(sheet(UNIT_LIST.map(u => { const r = new RobotRig(u.id, robotScale(u.id)); settle(r, { face: -1, aim: 155 }); const c = shot(r.root, 176); return c; }), 7, 176), 'image/webp', 0.84) }],
  hats: () => [{ file: 'hats.webp', url: url(sheet(HATS.filter(h => h.id !== 'none').map(h => shot(mesh(hatModel(h.id)!, 0.22, -0.55), 112)), 8, 112), 'image/webp', 0.84) }],
  paints: () => [{ file: 'paints.webp', url: url(sheet(PAINTS.map(p => { const r = new TankRig('fox', p.id, 'none', '#ff7a2f'); settle(r); r.critter.visible = false; return shot(r.root, 144); }), 7, 144), 'image/webp', 0.84) }],
};
JOBS.appicon = () => [512, 192, 180, 64].map(n => ({ file: `icon-${n}.png`, url: url(appIcon(n), 'image/png') }));
JOBS.share = () => [{ file: 'share.jpg', url: url(sharePic(), 'image/jpeg', 0.86) }];
for (const m of Object.keys(POSES)) JOBS[`mode-${m}`] = () => [{ file: `mode-${m}.webp`, url: url(pose(m, 640, 400), 'image/webp', 0.84) }];
for (const m of MAPS) JOBS[`map-${m.id}`] = () => [{ file: `map-${m.id}.webp`, url: url(mapShot(m.id, 480, 270), 'image/webp', 0.8) }];

(window as any).art = { list: Object.keys(JOBS), run: async (n: string) => { await document.fonts.load('40px "Lilita One"'); return JOBS[n](); } };
const show = new URLSearchParams(location.search).get('show');
if (show) for (const o of JOBS[show]()) if (o.url.startsWith('data:image')) { const i = new Image(); i.src = o.url; i.style.cssText = 'position:relative;z-index:9;display:block;background:#dfe8d0'; document.body.append(i); }
(window as any).ready = true;
