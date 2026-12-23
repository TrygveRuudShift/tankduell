/** Barrels, crates, mines and mission objects. The view owns one PropRig per prop in the simulation. */
import * as THREE from 'three';
import type { Prop } from '../sim/types.ts';
import { Kit, type V3 } from './kit.ts';
import { NOISE } from './noise.glsl.ts';
import { shellGeo } from './shellModels.ts';
import { cached } from './tankModel.ts';
import { SHARED, toyMat, toyU, type ToyU } from './toy.ts';

type Build = (k: Kit) => void;
const STEEL = '#6b7386', DARK = '#2b2e39', CREAM = '#fff3df', GOLD = '#ffcf4a', RED = '#e8412f';
const drum = (k: Kit, body: string, band: string, mark: (k: Kit) => void): void => {
  k.group([0, 0, 0], [90, 0, 0], 1, () => {
    k.lathe([[0, -1.55], [1.28, -1.55], [1.42, -1.45], [1.42, -0.62], [1.5, -0.5], [1.42, -0.38], [1.42, 0.38], [1.5, 0.5], [1.42, 0.62], [1.42, 1.45], [1.28, 1.55], [0, 1.55]], { c: body, r: 0.38, m: 0.15 });
    k.both(s => { k.torus(1.32, 0.12, { c: band, r: 0.35, m: 0.6, at: [0, 1.5 * s, 0], rot: [90, 0, 0] }); });
    k.drum(0.22, 0.12, { c: band, r: 0.35, m: 0.7, at: [0.7, 1.6, 0] });
  });
  k.group([0, 0, 1.58], [0, 0, 0], 1, () => mark(k));
};

const PROP: Record<string, Build> = {
  barrel: k => drum(k, '#e23b2b', '#8f959f', q => { q.drum(0.82, 0.06, { c: '#ffd23e', r: 0.5, rot: [90, 0, 0] }); q.ball(0.4, { c: DARK, r: 0.6, at: [0, 0.12, 0.05], s: [1, 0.95, 0.2] }); q.box(0.42, 0.24, 0.1, { c: DARK, r: 0.6, at: [0, -0.26, 0.05], round: 0.05 }); q.both(s => q.ball(0.12, { c: '#ffd23e', r: 0.5, at: [0.16 * s, 0.1, 0.12], s: [1, 1, 0.3] })); }),
  oil: k => drum(k, '#2f7fae', '#8f959f', q => { q.drum(0.82, 0.06, { c: CREAM, r: 0.5, rot: [90, 0, 0] }); q.ball(0.34, { c: '#ff7a1f', r: 0.5, e: 0.25, at: [0, -0.12, 0.05], s: [1, 1, 0.2] }); q.cone(0.31, 0.7, { c: '#ff7a1f', r: 0.5, e: 0.25, at: [0, 0.28, 0.05], s: [1, 1, 0.2] }); q.ball(0.17, { c: '#ffe14d', r: 0.5, e: 0.4, at: [0, -0.16, 0.12], s: [1, 1.2, 0.2] }); }),
  crate: k => {
    k.box(2.7, 2.7, 2.7, { c: '#d9a35f', r: 0.8, round: 0.16 });
    for (const [x, y] of [[0, 1.22], [0, -1.22]]) for (const z of [1.3, -1.3]) k.box(2.95, 0.46, 0.24, { c: '#b57c3e', r: 0.8, at: [x, y, z], round: 0.07 });
    for (const x of [1.22, -1.22]) for (const z of [1.3, -1.3]) k.box(0.46, 2.95, 0.24, { c: '#b57c3e', r: 0.8, at: [x, 0, z], round: 0.07 });
    k.both(s => { k.box(0.24, 0.46, 2.95, { c: '#b57c3e', r: 0.8, at: [1.34 * s, 1.22, 0], round: 0.07 }); k.box(0.24, 0.46, 2.95, { c: '#b57c3e', r: 0.8, at: [1.34 * s, -1.22, 0], round: 0.07 }); });
    k.box(2.95, 0.24, 0.5, { c: '#b57c3e', r: 0.8, at: [0, 1.36, 0], round: 0.07 });
    for (const [x, y] of [[1.22, 1.22], [-1.22, 1.22], [1.22, -1.22], [-1.22, -1.22]]) k.ball(0.13, { c: GOLD, r: 0.25, m: 0.9, at: [x, y, 1.42] });
  },
  chute: k => {
    for (let i = 0; i < 10; i++) k.add(new THREE.SphereGeometry(4.6, 5, 10, (i / 10) * Math.PI * 2, Math.PI / 5, 0, 1.15), { c: i % 2 ? '#fff3df' : '#ff7a2f', r: 0.8, at: [0, 0.8, 0], s: [1, 1.05, 1] });
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; k.tube([[Math.cos(a) * 4.15, 2.85, Math.sin(a) * 4.15], [Math.cos(a) * 2, 0.6, Math.sin(a) * 2], [Math.cos(a) * 0.7, -1.4, Math.sin(a) * 0.7]], 0.04, { c: '#f3ead8', r: 0.9 }, 4); }
  },
  mine: k => { k.lathe([[0, -0.6], [0.95, -0.6], [1.05, -0.4], [0.9, -0.05], [0.5, 0.18], [0, 0.22]], { c: '#4a5a48', r: 0.45, m: 0.3 }); for (let i = 0; i < 6; i++) k.cone(0.1, 0.3, { c: '#c9d0de', r: 0.3, m: 0.8, at: [Math.cos(i * 1.047) * 0.9, 0.02, Math.sin(i * 1.047) * 0.9], rot: [Math.sin(i * 1.047) * 40, 0, -Math.cos(i * 1.047) * 40] }); k.torus(0.42, 0.07, { c: '#ffd23e', r: 0.4, at: [0, 0.2, 0], rot: [90, 0, 0] }); },
  mineLamp: k => k.ball(0.32, { c: '#ff3b2a', r: 0.25, e: 1, at: [0, 0.3, 0] }),
  bumper: k => { k.torus(2.5, 0.52, { c: '#ff4f8b', r: 0.2 }); k.drum(2.4, 1.5, { c: '#fff3df', r: 0.3, rot: [90, 0, 0], round: 0.4 }); k.torus(1.7, 0.16, { c: '#ffd23e', r: 0.25, e: 0.5, at: [0, 0, 0.72] }); const p: [number, number][] = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.62 : 1.3; p.push([Math.cos(a) * r, Math.sin(a) * r]); } k.ext(p, 0.4, 0.12, { c: '#ff4f8b', r: 0.2, e: 0.2, at: [0, 0, 0.8] }); for (let i = 0; i < 8; i++) k.ball(0.17, { c: '#fff08a', r: 0.2, e: 0.9, at: [Math.cos(i * 0.785 + 0.4) * 2.5, Math.sin(i * 0.785 + 0.4) * 2.5, 0.5] }); },
  fan: k => { k.torus(2.6, 0.34, { c: '#3a7d8c', r: 0.35 }); for (const r of [0.9, 1.7]) k.torus(r, 0.06, { c: '#c9d2e6', r: 0.3, m: 0.8, at: [0, 0, 0.6] }); for (let i = 0; i < 8; i++) k.box(0.08, 2.4, 0.08, { c: '#c9d2e6', r: 0.3, m: 0.8, at: [Math.sin(i * 0.785) * 1.3, Math.cos(i * 0.785) * 1.3, 0.6], rot: [0, 0, -i * 45], round: 0.02 }); k.box(1.6, 0.5, 1.6, { c: '#2b5a66', r: 0.5, at: [0, -2.9, 0] }); },
  fanBlade: k => { for (let i = 0; i < 4; i++) k.box(0.85, 2.1, 0.14, { c: CREAM, r: 0.4, at: [-Math.sin(i * 1.571) * 1.15, Math.cos(i * 1.571) * 1.15, 0], rot: [0, 26, i * 90], round: 0.06 }); k.ball(0.46, { c: RED, r: 0.3 }); },
  sentryBase: k => { k.drum(1.15, 0.36, { c: '#3a4256', r: 0.5, m: 0.4, at: [0, -1.28, 0] }); k.cyl(0.44, 0.3, 1.1, { c: STEEL, r: 0.35, m: 0.7, at: [0, -0.6, 0] }); for (let i = 0; i < 3; i++) k.box(0.9, 0.2, 0.34, { c: STEEL, r: 0.4, m: 0.6, at: [Math.cos(i * 2.094 + 0.5) * 1.05, -1.38, Math.sin(i * 2.094 + 0.5) * 1.05], rot: [0, -(i * 120 + 28), 0] }); },
  sentryHead: k => { k.box(1.7, 1.3, 1.45, { c: CREAM, paint: 1, at: [-0.15, 0, 0], round: 0.4 }); k.cyl(0.22, 0.22, 1.6, { c: STEEL, r: 0.3, m: 0.7, at: [1.35, -0.05, 0], rot: [0, 0, 90] }); k.drum(0.33, 0.36, { c: '#ffffff', paint: 0.6, at: [2.05, -0.05, 0], rot: [0, 0, 90] }); k.ball(0.4, { c: '#15151c', r: 0.1, at: [0.38, 0.18, 0.6] }); k.ball(0.2, { c: '#7dffb8', r: 0.2, e: 1, at: [0.46, 0.2, 0.86] }); k.cyl(0.04, 0.04, 0.9, { c: STEEL, r: 0.3, m: 0.7, at: [-0.6, 1.0, 0] }); k.ball(0.15, { c: RED, r: 0.3, e: 0.8, at: [-0.6, 1.48, 0] }); },
  acorn: k => { k.ball(1.15, { c: '#ffcf4a', r: 0.18, m: 0.75, e: 0.06, at: [0, -0.25, 0], s: [0.95, 1.15, 0.95] }); k.cone(0.2, 0.5, { c: '#ffcf4a', r: 0.18, m: 0.75, at: [0, -1.62, 0], rot: [180, 0, 0] }); k.dome(1.28, { c: '#b9721f', r: 0.5, m: 0.3, at: [0, 0.18, 0], s: [1, 0.78, 1] }); k.torus(1.18, 0.16, { c: '#8f5516', r: 0.5, m: 0.3, at: [0, 0.2, 0], rot: [90, 0, 0] }); k.tube([[0, 1.0, 0], [0.08, 1.4, 0], [0.3, 1.7, 0]], 0.13, { c: '#8f5516', r: 0.7 }); },
  ball: k => { k.ball(2.95, { c: '#ffffff', r: 0.3 }); for (const [a, e] of [[0, 90], [0, -90], [0, 26], [72, 26], [144, 26], [216, 26], [288, 26], [36, -26], [108, -26], [180, -26], [252, -26], [324, -26]]) { const x = Math.cos(e * 0.01745) * Math.cos(a * 0.01745), y = Math.sin(e * 0.01745), z = Math.cos(e * 0.01745) * Math.sin(a * 0.01745); k.ball(1.05, { c: '#2b2e39', r: 0.35, at: [x * 2.05, y * 2.05, z * 2.05] }); } },
  gen: k => { k.box(5, 2.2, 3.4, { c: '#5d6676', r: 0.45, m: 0.4, at: [0, -1.9, 0], round: 0.3 }); k.both(s => { k.cyl(0.85, 0.85, 3.2, { c: '#c23b3b', r: 0.35, at: [1.35 * s, 0.4, 0] }); k.dome(0.85, { c: '#c23b3b', r: 0.35, at: [1.35 * s, 2.0, 0], s: [1, 0.6, 1] }); for (const y of [-0.4, 0.5, 1.4]) k.torus(0.87, 0.1, { c: '#ffd98a', r: 0.3, e: 0.5, at: [1.35 * s, y, 0], rot: [90, 0, 0] }); }); k.box(2.2, 1.1, 0.3, { c: DARK, r: 0.4, at: [0, -1.8, 1.7] }); for (const x of [-0.6, 0, 0.6]) k.ball(0.2, { c: ['#7dffb8', '#ffd23e', '#ff5a4a'][Math.round(x / 0.6) + 1], r: 0.2, e: 0.9, at: [x, -1.8, 1.86] }); k.tube([[-1.35, 2.3, 0], [-0.8, 3.0, 0], [0.8, 3.0, 0], [1.35, 2.3, 0]], 0.16, { c: STEEL, r: 0.35, m: 0.7 }); },
  shieldgen: k => { k.drum(2.4, 0.9, { c: '#5d6676', r: 0.45, m: 0.4, at: [0, -2.1, 0] }); k.lathe([[0, -1.7], [1.5, -1.7], [1.1, -0.7], [0.7, 0], [0, 0]], { c: '#7a8496', r: 0.4, m: 0.5 }); for (let i = 0; i < 3; i++) k.torus(1.25 - i * 0.25, 0.12, { c: '#5fe0ff', r: 0.25, e: 0.8, at: [0, -0.9 + i * 0.42, 0], rot: [90, 0, 0] }); k.ball(1.05, { c: '#8fefff', r: 0.1, e: 0.7, at: [0, 1.2, 0] }); for (let i = 0; i < 3; i++) k.tube([[Math.cos(i * 2.094) * 1.3, -0.9, Math.sin(i * 2.094) * 1.3], [Math.cos(i * 2.094) * 1.9, 0.6, Math.sin(i * 2.094) * 1.9], [Math.cos(i * 2.094) * 1.1, 2.0, Math.sin(i * 2.094) * 1.1]], 0.16, { c: STEEL, r: 0.35, m: 0.7 }); },
  target: k => { for (const [r, c, z] of [[2.3, RED, 0], [1.75, '#ffffff', 0.12], [1.2, RED, 0.24], [0.6, '#ffffff', 0.36]] as [number, string, number][]) k.drum(r, 0.36, { c, r: 0.5, at: [0, 0, z], rot: [90, 0, 0] }); k.ball(0.26, { c: '#ffd23e', r: 0.3, e: 0.3, at: [0, 0, 0.6] }); k.both(s => k.box(0.28, 2.6, 0.28, { c: '#a8693a', r: 0.8, at: [1.0 * s, -2.7, -0.4], rot: [0, 0, 12 * s] })); },
  exit: k => { k.both(s => { k.box(0.6, 6.2, 0.9, { c: '#4b5a78', r: 0.4, m: 0.3, at: [2.9 * s, -0.3, 0] }); k.ball(0.42, { c: '#7dffb8', r: 0.2, e: 0.9, at: [2.9 * s, 3.1, 0] }); }); k.box(6.6, 0.8, 1, { c: '#4b5a78', r: 0.4, m: 0.3, at: [0, 2.9, 0] }); k.box(4.6, 1.3, 0.5, { c: '#19d08a', r: 0.35, e: 0.5, at: [0, 4.1, 0.1] }); k.ext([[-0.9, -0.16], [0.3, -0.16], [0.3, -0.42], [1.0, 0], [0.3, 0.42], [0.3, 0.16], [-0.9, 0.16]], 0.2, 0.03, { c: '#ffffff', r: 0.4, e: 0.6, at: [0, 4.1, 0.42] }); },
  spring: k => { k.drum(1.75, 0.34, { c: '#3a4256', r: 0.5, m: 0.4, at: [0, -1.45, 0] }); },
  springTop: k => { k.drum(1.9, 0.42, { c: '#ff4f8b', r: 0.25 }); k.torus(1.88, 0.12, { c: '#ffffff', r: 0.3, rot: [90, 0, 0] }); k.ext([[0, 0.62], [-0.7, -0.1], [-0.28, -0.1], [-0.28, -0.6], [0.28, -0.6], [0.28, -0.1], [0.7, -0.1]], 0.1, 0.02, { c: '#ffffff', r: 0.4, e: 0.3, at: [0, 0.24, 0.2], rot: [-90, 0, 0] }); },
  coil: k => { const s: V3[] = []; for (let i = 0; i <= 40; i++) s.push([Math.cos(i * 0.78) * 1.05, i / 40, Math.sin(i * 0.78) * 1.05]); k.tube(s, 0.13, { c: '#c9d0de', r: 0.2, m: 0.9 }, 90); },
  cage: k => { k.drum(2.3, 0.3, { c: '#5d6676', r: 0.45, m: 0.5, at: [0, -2.2, 0] }); k.drum(2.3, 0.3, { c: '#5d6676', r: 0.45, m: 0.5, at: [0, 2.1, 0] }); for (let i = 0; i < 12; i++) k.cyl(0.11, 0.11, 4.3, { c: '#8b93a3', r: 0.3, m: 0.8, at: [Math.cos(i * 0.5236) * 2.1, 0, Math.sin(i * 0.5236) * 2.1] }); k.torus(0.42, 0.1, { c: '#8b93a3', r: 0.3, m: 0.8, at: [0, 2.6, 0] }); k.box(0.8, 0.7, 0.4, { c: GOLD, r: 0.3, m: 0.8, at: [0, 0.1, 2.2] }); k.torus(0.26, 0.09, { c: '#8b93a3', r: 0.3, m: 0.8, at: [0, 0.55, 2.2] }); },
  windmill: k => { k.cyl(2.3, 1.5, 7, { c: '#fff3df', r: 0.9, at: [0, 0, 0] }); k.cone(2.1, 2.3, { c: '#d9482f', r: 0.8, at: [0, 4.6, 0] }); k.box(1.1, 1.9, 0.3, { c: '#8a5c36', r: 0.9, at: [0, -2.6, 2.15] }); for (const y of [-0.4, 1.6]) k.box(0.7, 0.9, 0.3, { c: '#ffd98a', r: 0.3, e: 0.4, at: [0, y, 1.95 - (y + 0.4) * 0.12] }); k.torus(2.32, 0.2, { c: '#9aa0a8', r: 0.9, at: [0, -3.4, 0], rot: [90, 0, 0] }); },
  sails: k => { k.drum(0.5, 0.6, { c: '#5a3a20', r: 0.8, rot: [90, 0, 0] }); for (let i = 0; i < 4; i++) k.group([0, 0, 0], [0, 0, i * 90 + 20], 1, () => { k.box(0.2, 4.6, 0.16, { c: '#6b4a34', r: 0.8, at: [0, 2.4, 0] }); k.box(1.1, 3.6, 0.08, { c: '#fff8ea', r: 0.9, at: [0.6, 2.7, 0.02] }); }); },
  dish: k => { k.drum(2.6, 0.7, { c: '#8a8fa6', r: 0.5, m: 0.4, at: [0, -3.3, 0] }); k.cyl(1.2, 0.7, 3.6, { c: '#c9cfdb', r: 0.4, m: 0.5, at: [0, -1.4, 0] }); k.group([0, 1.0, 0], [0, 0, 32], 1, () => { k.lathe([[0, 0], [1.2, 0.14], [2.3, 0.7], [3, 1.6], [2.84, 1.66], [2.1, 0.85], [1.1, 0.32], [0, 0.2]], { c: '#eef0f8', r: 0.4 }); for (let i = 0; i < 3; i++) k.tube([[Math.cos(i * 2.094) * 2.5, 1.0, Math.sin(i * 2.094) * 2.5], [0, 2.7, 0]], 0.07, { c: '#c9cfdb', r: 0.3, m: 0.7 }); k.ball(0.36, { c: '#ff7a2f', r: 0.3, e: 0.7, at: [0, 2.7, 0] }); }); },
  // The hole's flag: pole and pennant.
  flagstick: k => { k.cyl(0.13, 0.11, 9, { c: '#ffffff', r: 0.35, at: [0, 4.5, 0] }); for (const y of [2, 5]) k.cyl(0.14, 0.14, 0.9, { c: RED, r: 0.35, at: [0, y, 0] }); k.ext([[0, 0], [3.4, -1.0], [0, -2.0]], 0.12, 0.02, { c: RED, r: 0.7, at: [0.1, 8.9, 0] }); k.ball(0.22, { c: GOLD, r: 0.2, m: 0.9, at: [0, 9.1, 0] }); },
};
export const propGeo = (id: string): THREE.BufferGeometry => cached(`prop:${id}`, () => { const k = new Kit(0.8); PROP[id](k); return k.bake(); });
const geo = propGeo;

const DISC_VS = 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const PORTAL_FS = `varying vec2 vU; uniform vec3 uC; uniform float uTime,uK; ${NOISE} void main(){ float r=length(vU); float an=r*4.6-uTime*1.9; mat2 R=mat2(cos(an),-sin(an),sin(an),cos(an)); float sw=vnoise(R*vU*2.6+7.)*.62+vnoise(R*vU*6.2+3.)*.38; float ring=smoothstep(.22,.0,abs(r-.8)); float in1=smoothstep(.86,.7,r); vec3 c=mix(vec3(.02,.01,.05),uC*1.3,sw*sw*1.3+pow(r,3.))*in1+uC*ring*2.6+vec3(1.)*smoothstep(.07,.0,abs(r-.79))*1.6; float al=max(in1,ring)*uK; if(al<.01)discard; gl_FragColor=vec4(c,al);${END}}`;
const ZONE_FS = `varying vec2 vU; uniform vec3 uC; uniform float uTime,uK; void main(){ float r=length(vU); if(r>1.)discard; float e=smoothstep(.93,.985,r)*smoothstep(1.,.985,r); float a=atan(vU.y,vU.x); float dash=step(.5,fract(a*5.73+uTime*.25)); float rings=smoothstep(.94,1.,sin(r*26.-uTime*2.6))*.22*smoothstep(.2,1.,r); float f=.07+.13*r*r+rings+e*(.55+.45*dash); gl_FragColor=vec4(uC*(1.+e),f*uK);${END}}`;
const SHAFT_FS = `varying vec2 vU; uniform vec3 uC; uniform float uTime,uK; void main(){ float x=1.-abs(vU.x); float y=vU.y*.5+.5; float f=x*x*(1.-y)*(.5+.18*sin(y*22.-uTime*4.)); gl_FragColor=vec4(uC,f*uK);${END}}`;
const glow = (fs: string, c: string, w: number, h: number): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(c) }, uTime: SHARED.uTime, uK: { value: 1 } }, vertexShader: DISC_VS, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 6;
  return m;
};

export class PropRig {
  root = new THREE.Group();
  k: string;
  private u: ToyU;
  private mat: THREE.MeshStandardMaterial;
  private part: Record<string, THREE.Object3D> = {};
  private fx: THREE.Mesh[] = [];
  private t = Math.random() * 9;
  private grow = 0;
  private sway = 0;
  private pop = 0;
  private aim = 0;

  constructor(p: Prop, team: (t: number) => string, theme: string) {
    this.k = p.k;
    this.u = toyU();
    if (p.team >= 0) this.u.uC1.value.set(team(p.team));
    this.mat = toyMat(this.u);
    const add = (id: string, name = id, parent: THREE.Object3D = this.root): THREE.Mesh => { const m = new THREE.Mesh(geo(id), this.mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); this.part[name] = m; return m; };
    const light = (m: THREE.Mesh, z = 0): THREE.Mesh => { m.position.z = z; this.root.add(m); this.fx.push(m); return m; };
    switch (p.k) {
      case 'barrel': case 'oil': case 'bumper': case 'gen': case 'shieldgen': case 'target': case 'cage': case 'acorn': add(p.k); break;
      case 'ball': add('ball'); break;
      case 'crate': {
        add('crate');
        // The contents show on the front, so players know what they are racing for.
        const g = shellGeo(crateIcon(p.v));
        if (g) { const m = new THREE.Mesh(g, this.mat); m.scale.setScalar(0.72); m.position.z = 1.45; m.rotation.set(0.12, -0.3, 0); this.part.crate.add(m); this.part.icon = m; }
        add('chute').position.y = 2.6;
        this.part.shaft = light(glow(SHAFT_FS, p.v === 'hp' ? '#7dffb0' : p.v === 'ult' ? '#ffe14d' : p.v === 'coin' ? '#ffcf4a' : '#8fd8ff', 3.4, 16), -1.6);
        this.part.shaft.position.y = 8;
        break;
      }
      case 'mine': add('mine'); add('mineLamp'); break;
      case 'fan': add('fan'); add('fanBlade'); break;
      case 'sentry': { add('sentryBase'); add('sentryHead'); this.part.sentryHead.position.y = 0.55; break; }
      case 'portal': light(glow(PORTAL_FS, p.v === 'a' ? '#ff8a3c' : '#38a8ff', 6.6, 6.6), 0.2); break;
      case 'zone': light(glow(ZONE_FS, '#ffd23e', p.r * 2, p.r * 2), 1.2); break;
      case 'hole': add('flagstick').position.set(0, -p.r, -1.6); light(glow(PORTAL_FS, '#ffd23e', p.r * 2.4, p.r * 2.4), 0.4); break;
      case 'tnt': { const m = new THREE.Mesh(shellGeo('timebomb')!, this.mat); m.castShadow = true; m.scale.setScalar(1.35); this.root.add(m); this.part.tnt = m; break; }
      case 'exit': add('exit'); light(glow(PORTAL_FS, '#38e0a0', 5.4, 5.6), -0.1); break;
      case 'spring': { add('spring'); add('coil').position.y = -1.3; add('springTop'); break; }
      case 'core': if (theme === 'meadow' || theme === 'autumn') { add('windmill'); add('sails').position.set(0, 3.2, 2.1); } else add('dish'); break;
    }
    this.root.position.set(p.x, p.y, 0);
  }

  hit(): void { this.u.uFlash.value = 0.7; this.pop = 1; }
  /** Where a critter is locked up, so the view can put one inside. */
  get cage(): THREE.Object3D | null { return this.k === 'cage' ? this.root : null; }

  update(dt: number, p: Prop, x: number, y: number, zone?: string): void {
    this.t += dt;
    const t = this.t, P = this.part;
    this.grow += (1 - this.grow) * Math.min(1, dt * 9);
    this.pop = Math.max(0, this.pop - dt * 4);
    this.u.uFlash.value = Math.max(0, this.u.uFlash.value - dt * 5);
    this.root.position.set(x, y, this.root.position.z);
    const s = this.grow * (1 + Math.sin(this.pop * 9) * this.pop * 0.12);
    this.root.scale.setScalar(Math.max(0.001, s));
    switch (p.k) {
      case 'barrel': case 'oil': case 'ball': P[p.k].rotation.z = p.a; break;
      case 'crate': {
        const want = p.chute ? 1 : 0;
        this.sway += ((p.chute ? Math.sin(t * 1.7) * 0.16 : 0) - this.sway) * Math.min(1, dt * 5);
        P.crate.rotation.z = this.sway; P.chute.rotation.z = this.sway;
        const c = P.chute.scale.x + (want - P.chute.scale.x) * Math.min(1, dt * 7);
        P.chute.scale.set(c, c, c); P.chute.visible = c > 0.03;
        if (P.icon) P.icon.rotation.y = -0.3 + Math.sin(t * 1.3) * 0.35;
        (this.fx[0].material as THREE.ShaderMaterial).uniforms.uK.value = p.chute ? 0 : Math.min(1, 1 - c) * 0.8;
        break;
      }
      case 'mine': { const beat = p.st === 2 ? Math.sin(t * 38) > 0 : p.st === 1 ? t % 1.6 < 0.12 : false; P.mineLamp.scale.setScalar(beat ? 1.25 : 0.6); break; }
      case 'fan': P.fanBlade.rotation.z += dt * 16; break;
      case 'bumper': { const k = p.st > 0 ? p.st / 14 : 0; P.bumper.scale.setScalar(1 + Math.min(1, k) * 0.24); this.u.uGlow.value = 1 + Math.min(1, k) * 2.5; P.bumper.rotation.z = Math.sin(t * 0.8) * 0.1; break; }
      case 'sentry': { const left = Math.cos(p.a * Math.PI / 180) < 0; this.aim += (p.a - this.aim) * Math.min(1, dt * 8); const a = this.aim * Math.PI / 180; P.sentryHead.rotation.set(0, left ? Math.PI : 0, left ? Math.PI - a : a); P.sentryHead.position.y = 0.55 + Math.sin(t * 2) * 0.05; break; }
      case 'acorn': P.acorn.rotation.y = t * 1.6; P.acorn.position.y = p.ground ? Math.sin(t * 2.6) * 0.3 + 0.3 : 0; break;
      case 'tnt': { P.tnt.rotation.z = p.ground ? 0 : t * 3; const beat = Math.sin(t * (p.t < 120 ? 24 : 7)); this.u.uFlashC.value.set('#ff5a3a'); this.u.uFlash.value = Math.max(this.u.uFlash.value, beat > 0.5 ? 0.35 : 0); P.tnt.scale.setScalar(1.35 * (1 + Math.max(0, beat) * 0.05)); break; }
      case 'spring': { const d = Math.max(0, this.pop); P.springTop.position.y = -0.15 + d * 1.6; P.coil.scale.y = 1.1 + d * 1.6; break; }
      case 'shieldgen': this.u.uGlow.value = 1 + Math.sin(t * 3) * 0.35; break;
      case 'gen': P.gen.position.x = Math.sin(t * 47) * 0.03; break;
      case 'core': if (P.sails) P.sails.rotation.z -= dt * 0.9; else if (P.dish) P.dish.rotation.y = Math.sin(t * 0.3) * 0.6; break;
      case 'zone': if (zone) (this.fx[0].material as THREE.ShaderMaterial).uniforms.uC.value.lerp(new THREE.Color(zone), Math.min(1, dt * 5)); break;
      case 'target': P.target.rotation.z = Math.sin(t * 1.4) * 0.06; break;
    }
  }
  dispose(): void { this.mat.dispose(); for (const f of this.fx) { f.geometry.dispose(); (f.material as THREE.Material).dispose(); } this.root.removeFromParent(); }
}

import { SHELLS, WEAPONS } from '../data/weapons.ts';
/** Model that stands for a weapon id or crate content. */
export function weaponModel(id: string): string {
  const w = WEAPONS[id];
  if (!w) return id;
  return w.icon ?? (w.shell ? SHELLS[w.shell]?.model ?? 'pea' : 'pea');
}
export const crateIcon = (v: string): string => (v === 'hp' || v === 'coin' || v === 'ult' ? v : weaponModel(v));
