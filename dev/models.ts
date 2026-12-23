/** Development page: shows models side by side. Open /dev/models.html?set=critters while `npm run dev` is running. */
import * as THREE from 'three';
import { CRITTERS } from '../src/data/critters.ts';
import { HATS, type Mood } from '../src/render/critterModel.ts';
import { applyTheme, Gfx, newLook, type Tier } from '../src/render/gfx.ts';
import { makeEnv } from '../src/render/env.ts';
import { TankRig } from '../src/render/tankModel.ts';
import { THEMES } from '../src/render/themes.ts';
import { PAINTS, setToyEnv } from '../src/render/toy.ts';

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
const rigs: TankRig[] = [];
const moods: Mood[] = ['calm', 'angry', 'worry', 'happy', 'dizzy', 'ko', 'smug', 'shock', 'sleep'];
const list = set === 'paints' ? PAINTS.map((p, i) => new TankRig(CRITTERS[i % 10].id, p.id, 'none', i % 2 ? '#19b8c4' : '#ff7a2f'))
  : set === 'hats' ? HATS.slice(1).map((h, i) => new TankRig(CRITTERS[i % 10].id, 'classic', h.id, i % 2 ? '#19b8c4' : '#ff7a2f'))
  : set === 'moods' ? moods.map(() => new TankRig(q.get('c') ?? 'fox', 'classic', 'none', '#ff7a2f'))
  : CRITTERS.map((c, i) => new TankRig(c.id, 'classic', 'none', i % 2 ? '#19b8c4' : '#ff7a2f'));
const only = q.get('only'); const shown = only ? [list[Number(only)]] : list;
shown.forEach((r, i) => { const o = new THREE.Group(); o.add(r.root); o.position.set((i % cols) * gap, -Math.floor(i / cols) * 7.6, 0); const f = new THREE.Mesh(new THREE.BoxGeometry(gap, 0.6, 7), new THREE.MeshStandardMaterial({ color: '#7fae58' })); f.position.y = -2.5; f.receiveShadow = true; o.add(f); scene.add(o); rows.push(o); rigs.push(r); });
const n = shown.length, w = (Math.min(cols, n) - 1) * gap, hgt = (Math.ceil(n / cols) - 1) * 7.6;
const dist = Number(q.get('dist') ?? Math.max((w + 10) / 2 / Math.tan(cam.fov * Math.PI / 360) / cam.aspect, (hgt + 9) / 2 / Math.tan(cam.fov * Math.PI / 360)));
cam.position.set(w / 2, -hgt / 2 + dist * 0.16 + 0.8, dist); cam.lookAt(w / 2, -hgt / 2 + 0.9, 0);
const aim = q.get('aim'), left = q.get('left') === '1';
for (let k = 0; k < 90; k++) rigs.forEach((r, i) => r.update(1 / 60, { face: left ? -1 : 1, aim: aim ? Number(aim) : left ? 180 - (12 + (i % 7) * 11) : 12 + (i % 7) * 11, slope: 0, dx: 0, dy: 0, ground: true, look: null, mood: set === 'moods' ? moods[i] : 'calm', wind: 6, frozen: false, dirt: 0, hold: false }));
gfx.render(scene, cam, look, 0.016);
gfx.render(scene, cam, look, 0.016);
(window as any).ready = true;
