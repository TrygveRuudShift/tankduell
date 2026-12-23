/** Development page: shows models side by side. Open /dev/models.html?set=critters while `npm run dev` is running. */
import * as THREE from 'three';
import { CRITTERS } from '../src/data/critters.ts';
import type { Mood } from '../src/render/critterModel.ts';
import { HATS } from '../src/render/hats.ts';
import { PAINTS } from '../src/render/paints.ts';
import { applyTheme, Gfx, newLook, type Tier } from '../src/render/gfx.ts';
import { makeEnv } from '../src/render/env.ts';
import { TankRig } from '../src/render/tankModel.ts';
import { THEMES } from '../src/render/themes.ts';
import { setToyEnv, toyMat } from '../src/render/toy.ts';
import { SHELL_MODEL, shellGeo } from '../src/render/shellModels.ts';
import { PropRig } from '../src/render/propModels.ts';
import { RobotRig, robotScale } from '../src/render/robotModel.ts';
import { UNIT_LIST } from '../src/data/units.ts';
import { decorGeo, DECOR } from '../src/render/decorModels.ts';

const q = new URLSearchParams(location.search), set = q.get('set') ?? 'critters';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const gfx = new Gfx(canvas);
gfx.auto = false;
gfx.setTier(Number(q.get('tier') ?? 2) as Tier);
gfx.resize(innerWidth, innerHeight);
const scene = new THREE.Scene(), th = THEMES.meadow, look = newLook();
applyTheme(look, th);
look.blur = 0;
scene.background = new THREE.Color('#8fb9d6');
setToyEnv(makeEnv(gfx.renderer, th));
const sun = new THREE.DirectionalLight(th.sun.color, th.sun.power);
sun.position.set(-20, 34, 26); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 16, bottom: -16, near: 1, far: 90 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
scene.add(sun, new THREE.HemisphereLight(th.hemi.sky, th.hemi.ground, th.hemi.power));
const cam = new THREE.PerspectiveCamera(22, innerWidth / innerHeight, 1, 400);
const cols = Number(q.get('cols') ?? 5), gap = Number(q.get('gap') ?? 8.4), rows: THREE.Object3D[] = [];
type Any = { root: THREE.Object3D; update: (dt: number, i: any) => void };
const rigs: Any[] = [];
const moods: Mood[] = ['calm', 'angry', 'worry', 'happy', 'dizzy', 'ko', 'smug', 'shock', 'sleep'];
const still = (g: THREE.BufferGeometry, s = 1, y = 0): Any => { const m = new THREE.Mesh(g, toyMat()); m.scale.setScalar(s); m.position.y = y; m.castShadow = true; m.rotation.set(0.15, -0.45, 0); const r = new THREE.Group(); r.add(m); return { root: r, update: () => {} }; };
const PK = ['barrel', 'oil', 'crate', 'mine', 'portal', 'bumper', 'fan', 'sentry', 'acorn', 'ball', 'hole', 'gen', 'shieldgen', 'tnt', 'target', 'exit', 'spring', 'core', 'cage'];
const list: Any[] = set === 'paints' ? PAINTS.map((p, i) => new TankRig(CRITTERS[i % 10].id, p.id, 'none', i % 2 ? '#19b8c4' : '#ff7a2f'))
  : set === 'hats' ? HATS.slice(1).map((h, i) => new TankRig(CRITTERS[i % 10].id, 'classic', h.id, i % 2 ? '#19b8c4' : '#ff7a2f'))
  : set === 'moods' ? moods.map(() => new TankRig(q.get('c') ?? 'fox', 'classic', 'none', '#ff7a2f'))
  : set === 'shells' ? Object.keys(SHELL_MODEL).map(k => still(shellGeo(k)!, 2.4))
  : set === 'decor' ? Object.keys(DECOR).map(k => still(decorGeo(k), 0.8, -2))
  : set === 'units' ? UNIT_LIST.filter(u => !u.boss).map(u => new RobotRig(u.id, robotScale(u.id)))
  : set === 'bosses' ? UNIT_LIST.filter(u => u.boss).map(u => new RobotRig(u.id, robotScale(u.id)))
  : set === 'props' ? PK.map((k, i) => { const p: any = { k, x: 0, y: 0, r: 2.4, a: k === 'sentry' ? 30 : 0, st: 1, t: 400, v: k === 'crate' ? 'nuke' : i % 2 ? 'a' : 'b', team: i % 2, chute: q.has('chute'), ground: true, hp: 1, maxHp: 1 }; const r = new PropRig(p, t => (t ? '#19b8c4' : '#ff7a2f'), i % 2 ? 'meadow' : 'lunar'); return { root: r.root, update: (dt: number) => r.update(dt, p, 0, 0) }; })
  : CRITTERS.map((c, i) => new TankRig(c.id, 'classic', 'none', i % 2 ? '#19b8c4' : '#ff7a2f'));
const only = q.get('only'), from = Number(q.get('from') ?? 0), count = Number(q.get('n') ?? 99);
const shown = only ? [list[Number(only)]] : list.slice(from, from + count), vgap = Number(q.get('vgap') ?? 7.6), floor = Number(q.get('floor') ?? -2.5);
shown.forEach((r, i) => { const o = new THREE.Group(); o.add(r.root); o.position.set((i % cols) * gap, -Math.floor(i / cols) * vgap, 0); if (set !== 'shells') { const f = new THREE.Mesh(new THREE.BoxGeometry(gap, 0.6, 7), new THREE.MeshStandardMaterial({ color: '#7fae58' })); f.position.y = floor; f.receiveShadow = true; o.add(f); } scene.add(o); rows.push(o); rigs.push(r); });
const n = shown.length, w = (Math.min(cols, n) - 1) * gap, hgt = (Math.ceil(n / cols) - 1) * vgap;
const dist = Number(q.get('dist') ?? Math.max((w + gap * 1.2) / 2 / Math.tan(cam.fov * Math.PI / 360) / cam.aspect, (hgt + vgap * 1.18) / 2 / Math.tan(cam.fov * Math.PI / 360)));
const cy = Number(q.get('cy') ?? 0.9);
cam.position.set(w / 2, -hgt / 2 + dist * 0.16 + cy, dist); cam.lookAt(w / 2, -hgt / 2 + cy, 0);
const sp = Math.max(26, dist * 0.42); Object.assign(sun.shadow.camera, { left: -sp, right: sp, top: sp, bottom: -sp, far: 220 }); sun.shadow.camera.updateProjectionMatrix(); sun.position.set(w / 2 - 40, -hgt / 2 + 68, 52); sun.target.position.set(w / 2, -hgt / 2, 0); scene.add(sun.target);
const aim = q.get('aim'), left = q.get('left') === '1';
for (let k = 0; k < 90; k++) rigs.forEach((r, i) => r.update(1 / 60, { face: left ? -1 : 1, aim: aim ? Number(aim) : left ? 180 - (12 + (i % 7) * 11) : 12 + (i % 7) * 11, slope: 0, dx: 0, dy: 0, ground: true, look: null, mood: set === 'moods' ? moods[i] : 'calm', wind: 6, frozen: false, dirt: 0, hold: false }));
gfx.render(scene, cam, look, 0.016);
gfx.render(scene, cam, look, 0.016);
(window as any).ready = true;
