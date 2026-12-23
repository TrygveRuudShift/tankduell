/** The two goals in Boom Ball: steel frame in the owner's colour, a net you can see through and a light that celebrates. */
import * as THREE from 'three';
import { Kit } from './kit.ts';
import { toyMat, toyU } from './toy.ts';

export const GOAL_W = 17, GOAL_H = 14;

function net(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); for (const k of [-64, 0, 64]) { g.moveTo(k, 0); g.lineTo(k + 64, 64); g.moveTo(k + 64, 0); g.lineTo(k, 64); } g.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

export class Goals {
  group = new THREE.Group();
  private nets: THREE.MeshBasicMaterial[] = [];
  private cheer = [0, 0];
  private tex = net();
  private geo: THREE.BufferGeometry[] = [];

  constructor(W: number, floor: number, color: (team: number) => string) {
    for (const side of [0, 1]) {
      const dir = side ? 1 : -1, g = new THREE.Group(), u = toyU();
      u.uC1.value.set(color(side));
      // Built around the mouth of the pocket, opening towards the middle of the pitch.
      const k = new Kit(1.6), D = 5.4, back = dir * 10.5, H = GOAL_H, pole = { c: '#ffffff', r: 0.3, m: 0.2, paint: 0.6 }, bar = { c: '#f2f4f8', r: 0.35, m: 0.3 };
      k.tube([[0, -1.5, D], [0, H / 2, D], [0, H, D]], 0.62, pole).tube([[0, -1.5, -D], [0, H / 2, -D], [0, H, -D]], 0.62, pole).tube([[0, H, -D], [0, H, 0], [0, H, D]], 0.62, pole);
      k.ball(0.72, { ...pole, at: [0, H, D] }).ball(0.72, { ...pole, at: [0, H, -D] });
      for (const z of [D, -D]) { k.tube([[0, H, z], [back * 0.42, H * 0.97, z], [back * 0.86, H * 0.5, z], [back, -1, z]], 0.26, bar); }
      k.tube([[back * 0.42, H * 0.97, -D], [back * 0.42, H * 0.97, 0], [back * 0.42, H * 0.97, D]], 0.22, bar);
      const geo = k.bake(), frame = new THREE.Mesh(geo, toyMat(u)); frame.castShadow = true; frame.receiveShadow = true; g.add(frame);
      const sh = new THREE.Shape([[0, 0], [0, H], [back * 0.42, H * 0.97], [back * 0.86, H * 0.5], [back, 0]].map(p => new THREE.Vector2(...(p as [number, number])))), sg = new THREE.ShapeGeometry(sh);
      const uv = sg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, sg.attributes.position.getX(i) / 2.4, sg.attributes.position.getY(i) / 2.4);
      const m = new THREE.MeshBasicMaterial({ map: this.tex, color: color(side), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
      for (const z of [D, -D]) { const q = new THREE.Mesh(sg, m); q.position.z = z; q.renderOrder = z > 0 ? 9 : 2; g.add(q); }
      this.geo.push(geo, sg); this.nets.push(m);
      g.position.set(side ? W - GOAL_W : GOAL_W, floor, 0);
      this.group.add(g);
    }
  }
  /** `side` is the goal the ball went into. */
  score(side: number): void { this.cheer[side] = 2; }
  update(dt: number, time: number): void { this.nets.forEach((m, i) => { this.cheer[i] = Math.max(0, this.cheer[i] - dt); m.opacity = this.cheer[i] > 0 ? 0.65 + 0.35 * Math.sin(time * 26) : 0.5; }); }
  dispose(): void { for (const g of this.geo) g.dispose(); for (const m of this.nets) m.dispose(); this.tex.dispose(); this.group.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; m?.dispose?.(); }); this.group.removeFromParent(); }
}
