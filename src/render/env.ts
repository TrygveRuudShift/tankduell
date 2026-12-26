/** A small studio around the models: sky colour above, ground bounce below and a few soft boxes for crisp highlights. */
import * as THREE from 'three';
import type { Theme } from './themes.ts';

export function makeEnv(r: THREE.WebGLRenderer, th: Theme): THREE.Texture {
  const s = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { a: { value: new THREE.Color(th.sky[0]) }, b: { value: new THREE.Color(th.sky[2]) }, g: { value: new THREE.Color(th.hemi.ground) } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 a,b,g; varying vec3 d; void main(){ float h=normalize(d).y; vec3 c=mix(b,a,smoothstep(0.,.7,h)); c=mix(c,g*.55,smoothstep(.02,-.12,h)); gl_FragColor=vec4(c*.9,1.); }',
  }));
  s.add(dome);
  const box = (x: number, y: number, z: number, w: number, h: number, k: number, c: string): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  box(-18, 26, 20, 16, 12, 7, th.sun.color); box(22, 12, 18, 6, 18, 2.6, '#ffffff'); box(0, 34, -8, 26, 7, 2.4, '#ffffff'); box(-30, 4, -6, 5, 16, 1.6, th.sky[2]);
  const p = new THREE.PMREMGenerator(r), t = p.fromScene(s, 0.02).texture;
  p.dispose();
  s.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  return t;
}
