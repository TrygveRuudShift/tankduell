/** Development page: one still frame of a battlefield. /dev/scene.html?map=apple&w=110&x=60&y=40 */
import * as THREE from 'three';
import { MAP } from '../src/data/maps.ts';
import { CRITTERS } from '../src/data/critters.ts';
import { makeConfig, slot } from '../src/game/config.ts';
import { World } from '../src/sim/world.ts';
import { generateTerrain } from '../src/sim/mapgen.ts';
import { applyTheme, Gfx, newLook, type Tier } from '../src/render/gfx.ts';
import { Rig } from '../src/render/camera.ts';
import { makeEnv } from '../src/render/env.ts';
import { Decor } from '../src/render/decor.ts';
import { Scenery } from '../src/render/scenery.ts';
import { TankRig } from '../src/render/tankModel.ts';
import { TerrainView } from '../src/render/terrainView.ts';
import { THEMES } from '../src/render/themes.ts';
import { setToyEnv } from '../src/render/toy.ts';

const q = new URLSearchParams(location.search), N = (k: string, d: number): number => (q.has(k) ? Number(q.get(k)) : d);
const gfx = new Gfx(document.getElementById('c') as HTMLCanvasElement);
gfx.auto = false; gfx.setTier(N('tier', 2) as Tier); gfx.resize(innerWidth, innerHeight);
const cfg = makeConfig({ mode: 'duel', map: q.get('map') ?? 'apple', rules: {}, mutators: [], seed: N('seed', 5), slots: [slot('Rev', 0, CRITTERS[N('a', 0)].id), slot('Pip', 1, CRITTERS[N('b', 1)].id)] });
const w = new World(cfg), th = THEMES[cfg.map.theme], look = newLook();
// Try other colours without touching the theme: &sky=3d9bee,8fd3f8,f2f9e6&fog=cdeaf0&ridges=8cc766,9ccfb0,b4dadb
const hex = (k: string): string[] => q.get(k)!.split(',').map(c => '#' + c);
if (q.has('sky')) th.sky = hex('sky') as typeof th.sky; if (q.has('ridges')) th.ridges = hex('ridges') as typeof th.ridges; if (q.has('fog')) th.fog.color = hex('fog')[0];
const orig = generateTerrain(cfg.map, cfg.seed);
applyTheme(look, th);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(th.fog.color, th.fog.near, th.fog.far);
Object.assign(window, { scene, gfx });
setToyEnv(makeEnv(gfx.renderer, th));
const tv = new TerrainView(w.t, orig, th, gfx.tier);
scene.add(tv.group);
const sc = new Scenery(th, w.t.w, cfg.seed, cfg.map.water, tv.tex, tv.uniforms.uGrid.value, gfx.tier);
scene.add(sc.group);
const decor = new Decor(w.t, th, cfg.seed, cfg.map.water, gfx.tier, w.s.tanks);
scene.add(decor.group);
const sun = new THREE.DirectionalLight(th.sun.color, th.sun.power);
sun.castShadow = true; sun.shadow.intensity = 0.8; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target, new THREE.HemisphereLight(th.hemi.sky, th.hemi.ground, th.hemi.power));
const rig = new Rig();
rig.setAspect(innerWidth / innerHeight); rig.bounds = { w: w.t.w, h: w.t.h, water: cfg.map.water };
const boom = (x: number, r: number, dy = 0): void => { const y = w.t.floor(x, w.t.h - 1) + dy; w.t.carve(x, y, r); tv.scorch(x, y, r, 0.8, q.has('hot') ? 1 : 0); };
if (!q.has('clean')) { boom(w.t.w * 0.42, 7); boom(w.t.w * 0.46, 5, -3); boom(w.t.w * 0.55, 6, -6); }
const x = N('x', w.t.w / 2), y = N('y', 40);
rig.look(x, y, N('w', 120)); rig.snap(); rig.update(0.016);
const span = rig.w * 0.62;
Object.assign(sun.shadow.camera, { left: -span, right: span, top: span * 0.8, bottom: -span * 0.8, near: 10, far: 420 }); sun.shadow.camera.updateProjectionMatrix();
sun.target.position.set(rig.x, rig.y, -2); sun.position.copy(sun.target.position).add(new THREE.Vector3(...th.sun.dir).multiplyScalar(180));
decor.touched(w.t.dirty);
tv.sync();
for (let k = 0; k < 60; k++) decor.update(1 / 60, 5, cfg.map.water, () => {});
w.s.tanks.forEach((t, i) => {
  if (q.has('near')) { t.x = x + (i ? 14 : -14); }
  const r = new TankRig(w.s.players[t.slot].critter, 'classic', 'none', i ? '#19b8c4' : '#ff7a2f');
  t.y = w.t.floor(t.x, w.t.h - 1) + 2.2;
  r.root.position.set(t.x, t.y, 0);
  const sl = Math.atan2(w.t.floor(t.x + 1.6, t.y + 2) - w.t.floor(t.x - 1.6, t.y + 2), 3.2);
  scene.add(r.root);
  for (let k = 0; k < 60; k++) r.update(1 / 60, { face: i ? -1 : 1, aim: i ? 140 : 42, slope: sl, dx: 0, dy: 0, ground: true, look: null, mood: 'calm', wind: 5, frozen: false, dirt: 0, hold: false });
});
sc.update(0.016, 3, cfg.map.water, 4); sc.haze(scene.fog as THREE.Fog, rig.cam.position.z); tv.update(0.001, 3);
gfx.render(scene, rig.cam, look, 0.016); gfx.render(scene, rig.cam, look, 0.016);
console.log(`# calls ${gfx.renderer.info.render.calls} tris ${gfx.renderer.info.render.triangles}`);
Object.assign(window, { ready: true, dbg: { gfx, scene, rig, look } });
