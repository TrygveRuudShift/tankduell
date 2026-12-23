/** Everything around the battlefield: sky, sun, the far shore, distant ridges, clouds and the sea. */
import * as THREE from 'three';
import { fbm1, fbm2, hash2, noise1, noise2, Rng } from '../core/rng.ts';
import { decorGeo } from './decorModels.ts';
import { Kit, type V3 } from './kit.ts';
import { NOISE } from './noise.glsl.ts';
import { FRONT } from './terrainView.ts';
import type { Theme } from './themes.ts';
import { toyMat } from './toy.ts';

const c3 = (hex: string): THREE.Color => new THREE.Color(hex);
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAIL = '\n  #include <tonemapping_fragment>\n  #include <colorspace_fragment>\n';

const SKY_FS = /* glsl */`
uniform vec3 uA,uB,uC,uSun; uniform vec3 uSunDir; uniform float uGlow,uStars,uTime,uFlash,uSharp; varying vec3 vD;
${NOISE}
void main(){ vec3 d=normalize(vD); float h=d.y+.012;
  vec3 c=mix(uC,uB,smoothstep(-.03,.062,h)); c=mix(c,uA,smoothstep(.045,.27,h)); c=mix(c,uC*.92,smoothstep(-.03,-.2,h));
  float s=max(0.,dot(d,uSunDir)); c+=uSun*(smoothstep(.9995,.99966,s)*7.+pow(s,420.)*.9+pow(s,26.)*.22)*uGlow;
  if(uStars>0.){ vec2 q=d.xy/(abs(d.z)+.35)*46.; vec2 ig=floor(q); vec2 r=hash22(ig); float tw=.6+.4*sin(uTime*(1.+r.x*3.)+r.y*40.);
    float st=smoothstep(.1,.02,length(fract(q)-.2-r*.6))*step(.6,r.x)*tw; c+=vec3(.9,.94,1.)*st*uStars*(.6+1.4*r.y)*smoothstep(-.06,.05,h);
    float neb=fbm(q*.055+4.); c+=mix(vec3(.2,.09,.42),vec3(.05,.24,.42),fbm(q*.04))*smoothstep(.42,.85,neb)*.6*uStars; }
  float wisp=fbm(vec2(d.x*7.+uTime*.004,h*40.)); c=mix(c,mix(c,vec3(1.),.4),smoothstep(.52,.86,wisp)*smoothstep(.02,.09,h)*smoothstep(.4,.15,h)*.7*(1.-min(1.,uStars)));
  c+=uFlash; gl_FragColor=vec4(c,uSharp);${TAIL}}`;
const SKY_VS = /* glsl */`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;

const RIDGE_VS = /* glsl */`attribute float top; varying vec3 vP; varying float vT; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; vT=top; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const RIDGE_FS = /* glsl */`
uniform vec3 uCol,uFog,uSunC; uniform float uSeed,uHaze,uTime,uNight; varying vec3 vP; varying float vT;
${NOISE}
void main(){ vec2 p=vP.xy*uScale+uSeed; float below=vT-vP.y;
  float n=fbm(p),nx=fbm(p+vec2(.35,0.)),ny=fbm(p+vec2(0.,.35)); float lit=clamp(.5+(n-nx)*2.6+(ny-n)*-2.2,0.,1.);
  vec3 c=uCol*(.86+.28*lit);
  #if SHAPE==0
  c=mix(c,uCol*1.2,smoothstep(3.,0.,below)); float cl=vnoise(vP.xy*uScale*9.); c*=.95+.1*cl;
  #elif SHAPE==1
  float b=vnoise(vec2(vP.x*.01,vP.y*.28+n*2.)); c*=.88+.24*smoothstep(.4,.6,b); c=mix(c,uCol*1.25,smoothstep(1.8,0.,below));
  #elif SHAPE==2
  float jag=fbm(vec2(vP.x*.09+uSeed,vP.y*.05))*18.; float snow=1.-smoothstep(5.+jag-1.5,5.+jag+1.5,below); c=mix(c,mix(vec3(.78,.86,.96),vec3(1.),lit),snow*.86);
  #elif SHAPE==3
  float seam=abs(fbm(vec2(vP.x*.05+uSeed,vP.y*.025))-.5); float flow=smoothstep(.035,.0,seam)*smoothstep(46.,6.,below); c+=vec3(2.4,.55,.08)*flow*(.7+.3*sin(uTime*1.4+vP.y*.2));
  #elif SHAPE==4
  c*=.85+.4*smoothstep(.45,.75,vnoise(vP.xy*uScale*3.4)); c=mix(c,uCol*1.6,smoothstep(1.3,0.,below)*.6);
  #elif SHAPE==5
  c=mix(c,uCol*1.12,.5); c=mix(c,vec3(1.,.97,.95),smoothstep(4.+3.*vnoise(vec2(vP.x*.2,1.)),2.4,below)*.75);
  #else
  vec2 w=vP.xy*vec2(.5,.42); vec2 id=floor(w),f=fract(w); vec2 h=hash22(id+uSeed); float on=step(.5,h.x)*step(.22,f.x)*step(f.x,.78)*step(.25,f.y)*step(f.y,.75)*step(1.2,below);
  vec3 wc=mix(vec3(1.,.78,.4),mix(vec3(.2,.9,1.),vec3(1.,.25,.7),step(.5,h.y)),step(.78,h.y)); c=uCol*(.7+.4*lit)+wc*on*1.05*(.75+.25*step(.02,fract(h.x*17.+uTime*.05*h.y))); c+=vec3(.9,.2,.7)*smoothstep(.7,.0,below)*.6;
  #endif
  c=mix(c,uFog,uHaze+(1.-uHaze)*.8*smoothstep(4.,44.,below)); gl_FragColor=vec4(c,uSharp);${TAIL}}`;
const SHAPE_ID = { rolling: 0, mesa: 1, alps: 2, volcano: 3, crater: 4, scoops: 5, city: 6 } as const;

const SEA_VS = /* glsl */`varying vec3 vP; uniform float uTime; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; vP.y+=sin(vP.x*.21+uTime*1.3)*.13+sin(vP.x*.083-uTime*.8+vP.z*.11)*.17; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const SEA_FS = /* glsl */`
uniform sampler2D tData; uniform vec2 uGrid; uniform vec3 uShallow,uDeep,uFoam,uFog,uSkyA,uSkyC,uSun,uSoil,uTurf; uniform vec3 uSunDir; uniform float uTime,uY,uFogN,uFogF; varying vec3 vP;
${NOISE}
float sdf(vec2 p){ vec2 q=(p*2.+.5)/uGrid; if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return -2.6; return (texture2D(tData,q).r*255.-128.)/48.; }
void main(){ vec3 V=normalize(cameraPosition-vP); vec2 p=vP.xz; float dist=length(cameraPosition-vP);
  vec2 q=p*vec2(.16,.3); float t=uTime*.32;
  float a=vnoise(q+vec2(t,t*.6)),b=vnoise(q*2.3-vec2(t*1.3,t*.4)); float e=.35;
  vec2 g=vec2(vnoise(q+vec2(e,0.)+vec2(t,t*.6))-a+.5*(vnoise(q*2.3+vec2(e,0.)-vec2(t*1.3,t*.4))-b),vnoise(q+vec2(0.,e)+vec2(t,t*.6))-a+.5*(vnoise(q*2.3+vec2(0.,e)-vec2(t*1.3,t*.4))-b));
  float calm=1./(1.+dist*.006); vec3 N=normalize(vec3(-g.x*1.15*calm,1.,-g.y*1.15*calm));
  // Distance to the shore: beside the slab use the field, in front of and behind it use z.
  float s=sdf(vec2(vP.x,uY-.4)); float dz=vP.z>${FRONT.toFixed(1)}?vP.z-${FRONT.toFixed(1)}:(vP.z<-8.?-8.-vP.z:0.); float dx=max(0.,-s); float shore=length(vec2(dz,dx)); if(dx>2.5)shore=99.;
  #if KIND==1
  // Lava: slow dark crust over a glowing melt.
  vec2 lp=p*vec2(.09,.16); float w1=fbm(lp+vec2(uTime*.03,-uTime*.02)); float w2=fbm(lp*2.1+w1*1.6-vec2(uTime*.05,0.)); float crack=smoothstep(.62,.36,w2); vec3 c=mix(uDeep*.2,uDeep,smoothstep(.1,.6,crack)); c=mix(c,uShallow,smoothstep(.55,1.,crack)); c+=uShallow*pow(crack,3.)*1.3; float hot=smoothstep(3.2,0.,shore+w1*1.4); c=mix(c,uFoam*1.7,hot*.8); float alpha=1.;
  #else
  float fr=pow(1.-max(0.,dot(N,V)),4.)*.85+.06; vec3 R=reflect(-V,N); vec3 sky=mix(uSkyC,uSkyA,smoothstep(.0,.5,R.y));
  // Mirror of the slab front, found by following the reflected ray to its plane.
  if(vP.z>${FRONT.toFixed(1)}&&R.z<-.02){ float k=(${FRONT.toFixed(1)}-vP.z)/R.z; vec3 h=vP+R*k; float m=smoothstep(-.4,.4,sdf(h.xy)); vec2 uq=(h.xy*2.+.5)/uGrid; float d=texture2D(tData,uq).b*63.; vec3 gc=mix(uTurf,uSoil,smoothstep(1.,2.4,d)); sky=mix(sky,gc*.7,m*.85*exp(-k*.02)); }
  float depth=smoothstep(0.,13.,shore); vec3 body=mix(uShallow,uDeep,depth*.9+.1*a); vec3 c=mix(body,sky,clamp(fr+.1,0.,1.));
  float sp=pow(max(0.,dot(N,normalize(V+uSunDir))),220.); c+=uSun*sp*1.6;
  float ring=sin(shore*2.6-uTime*1.7+vnoise(p*.7)*4.); float fo=smoothstep(1.15,.35,shore+vnoise(p*1.3+uTime*.3)*.9)+smoothstep(.72,1.,ring)*smoothstep(5.5,1.,shore)*.5*step(.42,vnoise(p*.9-uTime*.12)); c=mix(c,uFoam,clamp(fo,0.,1.)*.88);
  float alpha=mix(.82,.97,depth); alpha=max(alpha,fo);
  #if KIND==3
  c=mix(uDeep*.6,uShallow,pow(a,2.4))+uFoam*smoothstep(.72,.95,b)*.35+uShallow*smoothstep(3.,0.,shore)*.8; alpha=.96;
  #elif KIND==4
  vec2 gq=abs(fract(p*.14)-.5); float ln=smoothstep(.465,.5,max(gq.x,gq.y)); c=mix(c,uDeep,.35)+uShallow*ln*1.1*smoothstep(260.,20.,dist)+uShallow*smoothstep(2.5,0.,shore)*.8;
  #elif KIND==2
  c+=uFoam*smoothstep(.6,.9,a)*.18;
  #endif
  #endif
  float fog=smoothstep(uFogN,uFogF,dist); c=mix(c,uFog,fog); gl_FragColor=vec4(c,mix(alpha,1.,fog));${TAIL}}`;
const KIND_ID = { water: 0, lava: 1, syrup: 2, void: 3, neon: 4 } as const;

/** Skyline of the two distant layers. */
function profile(shape: Theme['ridgeShape'], x: number, layer: number, seed: number): number {
  const s = seed + layer * 71, far = layer === 1;
  switch (shape) {
    case 'rolling': return far ? 26 + fbm1(x / 90, s, 3) * 46 : 16 + fbm1(x / 60, s, 3) * 40;
    case 'mesa': { const v = fbm1(x / (far ? 80 : 56), s, 3) * 4.6, i = Math.floor(v), f = v - i; return (far ? 14 : 8) + (i + clamp((f - 0.74) / 0.1)) * (far ? 15 : 12); }
    case 'alps': { const a = 1 - Math.abs(noise1(x / (far ? 74 : 52), s) * 2 - 1), b = 1 - Math.abs(noise1(x / 21, s + 5) * 2 - 1); return (far ? 26 : 14) + a * a * (far ? 58 : 44) + b * 10 + noise1(x / 6, s + 9) * 3; }
    case 'volcano': {
      const base = (far ? 16 : 10) + fbm1(x / 44, s, 4) * (far ? 34 : 28);
      if (!far) return base;
      const u = Math.abs(x - 40 - hash2(s, 1, 5) * 120) / 104, cone = 96 * Math.pow(Math.max(0, 1 - u), 1.6);
      return Math.max(base, u < 0.1 ? 78 - (0.1 - u) * 50 : cone);
    }
    case 'crater': return (far ? 16 : 8) + fbm1(x / 50, s, 4) * (far ? 32 : 24);
    case 'scoops': { let y = 8; const w = far ? 52 : 38; for (let i = -1; i <= 1; i++) { const c = Math.floor(x / w) + i, cx = (c + 0.5 + (hash2(c, 2, s) - 0.5) * 0.5) * w, r = w * (0.5 + hash2(c, 3, s) * 0.3), d = x - cx; if (Math.abs(d) < r) y = Math.max(y, 6 + Math.sqrt(r * r - d * d) * (far ? 1.5 : 1.15)); } return y; }
    case 'city': { const w = far ? 11 : 8, c = Math.floor(x / w), h = hash2(c, 7, s); return (far ? 20 : 10) + h * h * (far ? 62 : 44) + (hash2(Math.floor(x / (w * 0.34)), c, s) > 0.7 ? 4 : 0); }
  }
}

const NEAR = -34, DEEP = -150;
/** Height of the far shore, a strip of real 3D land behind the battlefield. */
function landHeight(th: Theme, x: number, z: number, seed: number): number {
  const u = clamp((NEAR - z) / (NEAR - DEEP)), shoreline = noise1(x / 34, seed + 3) * 0.26 + noise1(x / 11, seed + 4) * 0.05;
  const v = clamp((u - shoreline) / (1 - shoreline)), rise = smooth(0, 0.14, v);
  const n = fbm2(x / 46, z / 34, seed + 9, 3);
  let h: number;
  switch (th.ridgeShape) {
    case 'mesa': { const k = noise2(x / 24, z / 26, seed + 12); h = 4 + n * 7 + smooth(0.6, 0.64, k) * 9 + smooth(0.74, 0.77, k) * 9; break; }
    case 'alps': { const r = 1 - Math.abs(n * 2 - 1); h = 3 + r * r * 15 + v * 12; break; }
    case 'crater': { h = 3 + n * 8 + v * 6; for (let i = 0; i < 9; i++) { const cx = (hash2(i, 4, seed) - 0.2) * 380, cz = NEAR - 14 - hash2(i, 5, seed) * 90, r = 6 + hash2(i, 6, seed) * 9, d = Math.hypot(x - cx, (z - cz) * 0.8) / r; if (d < 1.4) h += d < 1 ? (d * d - 1) * r * 0.32 + 1.6 : (1.4 - d) * 4; } break; }
    case 'city': h = 4 + v * 5; break;
    case 'scoops': { const k = noise2(x / 20, z / 18, seed + 12); h = 4 + smooth(0.3, 0.75, k) * 13 + v * 6; break; }
    default: h = 3 + n * 15 + v * 11;
  }
  return -2.5 + rise * (h + 2.5);
}
const LAND_FRAG = /* glsl */`
  { vec2 p=vL.xz; float h=vL.y-uWy; float n=fbm(p*.05); float slope=1.-vLN.y; vec3 c=mix(uL1,uL2,smoothstep(.35,.65,vnoise(p*.06)*.7+n*.3));
  #if LAND==0
  vec2 q=mat2(.92,.39,-.39,.92)*p*vec2(.03,.05)+n*.5; vec2 id=floor(q); float r=hash12(id); vec2 f=abs(fract(q)-.5); float hedge=smoothstep(.465,.49,max(f.x,f.y)); float row=.5+.5*sin((r<.5?q.x:q.y)*58.); vec3 fc=r<.3?uL2*vec3(1.12,1.06,.7):r<.5?mix(uL1,vec3(.93,.78,.36),.6):r<.7?uL1*.88:uL2; fc*=.94+.09*row; float fld=step(.36,hash12(id+9.))*smoothstep(3.,5.,h)*smoothstep(.22,.12,slope); c=mix(c,fc,fld); c=mix(c,uL1*.6,hedge*fld);
  #elif LAND==1
  c*=.9+.2*smoothstep(.4,.6,vnoise(vec2(p.x*.02,h*.9+n*2.))); c=mix(c,uL1*.72,smoothstep(.25,.5,slope));
  #elif LAND==2
  c=mix(c,uL1*.5,smoothstep(.2,.34,slope+(n-.5)*.2));
  #elif LAND==3
  float s=abs(fbm(p*vec2(.05,.07)+3.)-.5); em+=vec3(2.6,.55,.07)*smoothstep(.03,.0,s)*(.75+.25*sin(uT*1.3+p.x*.2));
  #elif LAND==4
  c*=.86+.26*vnoise(p*.3);
  #elif LAND==5
  c=mix(c,vec3(1.,.98,.97),smoothstep(6.,11.,h+n*3.)*.8); vec2 g=floor(p*.7); vec2 hh=hash22(g); float sp=step(.86,hh.x)*step(length((fract(p*.7)-.5)*vec2(1.,2.4)),.3); c=mix(c,.55+.45*cos(6.28*(hh.y+vec3(0.,.33,.67))),sp*.7);
  #else
  vec2 g=abs(fract(p*.12)-.5); float ln=smoothstep(.46,.5,max(g.x,g.y)); c*=.8; em+=uTurfC*ln*.7;
  #endif
  c=mix(uShoreC,c,smoothstep(.7,1.5,h+n*.6)); diffuseColor.rgb=c; }`;

export class Scenery {
  group = new THREE.Group();
  sky: THREE.Mesh;
  sea: THREE.Mesh;
  skyU: Record<string, THREE.IUniform>;
  seaU: Record<string, THREE.IUniform>;
  private ridgeU: Record<string, THREE.IUniform>[] = [];
  private landU: Record<string, THREE.IUniform> = {};
  private clouds: { m: THREE.Object3D; v: number; x0: number; x1: number }[] = [];
  private junk: { dispose(): void }[] = [];
  private movers: ((dt: number, t: number) => void)[] = [];

  /** Map width this backdrop was built for. */
  width: number;
  private fog: Theme['fog'];
  constructor(theme: Theme, W: number, seed: number, water: number, data: THREE.Texture, grid: THREE.Vector2, quality: number) {
    this.width = W; this.fog = theme.fog;
    const sunDir = new THREE.Vector3(-0.24, 0.085, -1).normalize();
    this.skyU = {
      uA: { value: c3(theme.sky[0]) }, uB: { value: c3(theme.sky[1]) }, uC: { value: c3(theme.sky[2]) }, uSun: { value: c3(theme.sun.color) }, uSunDir: { value: sunDir },
      uGlow: { value: theme.sun.glow }, uStars: { value: theme.id === 'lunar' ? 1.2 : theme.id === 'neon' ? 0.6 : theme.id === 'cinder' ? 0.12 : 0 }, uTime: { value: 0 }, uFlash: { value: 0 }, uSharp: { value: theme.night ? 1 : 0.35 },
    };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: false }));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -100;
    this.group.add(this.sky);
    this.junk.push(this.sky.geometry, this.sky.material as THREE.Material);

    const span = W + 800, x0 = W / 2 - span / 2;
    [theme.ridges[1], theme.ridges[2]].forEach((hex, layer) => {
      const z = [-190, -330][layer], n = 420, pos = new Float32Array((n + 1) * 6), top = new Float32Array((n + 1) * 2), idx: number[] = [];
      for (let i = 0; i <= n; i++) {
        const x = x0 + (span * i) / n, y = profile(theme.ridgeShape, x, layer, seed) + water * 0.4;
        pos.set([x, y, 0, x, -60, 0], i * 6); top[i * 2] = y; top[i * 2 + 1] = y;
        if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('top', new THREE.BufferAttribute(top, 1)); g.setIndex(idx);
      const u = { uCol: { value: c3(hex) }, uFog: { value: c3(theme.fog.color) }, uSunC: { value: c3(theme.sun.color) }, uSeed: { value: (seed % 97) + layer * 13 }, uHaze: { value: theme.night ? [0.1, 0.22][layer] : [0.3, 0.5][layer] }, uTime: { value: 0 }, uNight: { value: theme.night ? 1 : 0 } };
      this.ridgeU.push(u);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: RIDGE_VS, fragmentShader: RIDGE_FS, defines: { SHAPE: SHAPE_ID[theme.ridgeShape], uScale: [0.035, 0.022][layer].toFixed(3), uSharp: [0.12, 0.05][layer].toFixed(2) }, side: THREE.DoubleSide }));
      m.position.z = z;
      m.frustumCulled = false;
      m.renderOrder = -90 - layer;
      this.group.add(m);
      this.junk.push(g, m.material as THREE.Material);
    });
    this.makeLand(theme, W, seed, water, quality);

    this.seaU = {
      tData: { value: data }, uGrid: { value: grid }, uShallow: { value: c3(theme.liquid.shallow) }, uDeep: { value: c3(theme.liquid.deep) }, uFoam: { value: c3(theme.liquid.foam) }, uFog: { value: c3(theme.fog.color) },
      uSkyA: { value: c3(theme.sky[1]) }, uSkyC: { value: c3(theme.sky[2]) }, uSun: { value: c3(theme.sun.color) }, uSoil: { value: c3(theme.soil.mid) }, uTurf: { value: c3(theme.turf.color) },
      uSunDir: { value: new THREE.Vector3(-0.42, 0.34, -1).normalize() }, uTime: { value: 0 }, uY: { value: water }, uFogN: { value: theme.fog.near }, uFogF: { value: theme.fog.far },
    };
    const sg = new THREE.PlaneGeometry(span, 260, 150, 40);
    sg.rotateX(-Math.PI / 2);
    // Stretch the front rows far towards the viewer: tall screens look down over a lot of water.
    { const P = sg.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i); if (z > 60) P.setZ(i, 60 + (z - 60) * 7); } }
    this.sea = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: this.seaU, vertexShader: SEA_VS, fragmentShader: SEA_FS, defines: { KIND: KIND_ID[theme.liquid.kind] }, transparent: true }));
    this.sea.position.set(W / 2, water, -30);
    this.sea.renderOrder = 2;
    this.sea.frustumCulled = false;
    this.group.add(this.sea);
    this.junk.push(sg, this.sea.material as THREE.Material);
    this.makeClouds(theme, W, seed);
    if (theme.id === 'lunar') this.addPlanet(W);
  }

  private makeLand(th: Theme, W: number, seed: number, water: number, quality: number): void {
    const span = W + 330, x0 = W / 2 - span / 2, nx = quality > 0 ? 170 : 90, nz = quality > 0 ? 34 : 18;
    const g = new THREE.PlaneGeometry(span, NEAR - DEEP, nx, nz);
    g.rotateX(-Math.PI / 2);
    g.translate(W / 2, 0, (NEAR + DEEP) / 2);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) P.setY(i, water + landHeight(th, P.getX(i), P.getZ(i), seed));
    g.computeVertexNormals();
    const base = c3(th.ridges[0]), pale = c3(th.turf.tip);
    const l1 = base.clone().lerp(c3(th.turf.color), 0.42), l2 = base.clone().lerp(pale, 0.34);
    this.landU = { uL1: { value: l1 }, uL2: { value: l2 }, uShoreC: { value: c3(th.soil.stone) }, uTurfC: { value: c3(th.turf.color) }, uWy: { value: water }, uT: { value: 0 } };
    const m = new THREE.MeshLambertMaterial();
    m.defines = { LAND: SHAPE_ID[th.ridgeShape], BACKDROP: '118.0' };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.landU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying vec3 vLN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position; vLN=normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uL1,uL2,uShoreC,uTurfC; uniform float uWy,uT; varying vec3 vL; varying vec3 vLN;\n${NOISE}`)
        .replace('#include <color_fragment>', `vec3 em=vec3(0.);${LAND_FRAG}`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=em;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a=clamp(1.+(vL.z+26.)/BACKDROP,0.,1.);');
    };
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.junk.push(g, m);

    // Woods, cacti, crystals: whatever grows there, in clumps.
    const kinds: Record<string, [string, number, number][]> = {
      meadow: [['oak', 300, 0.5], ['bush', 160, 0.8]], autumn: [['maple', 340, 0.5], ['haybale', 40, 1]], canyon: [['cactus', 90, 0.8], ['rock', 120, 1.3]], fjord: [['pine2', 420, 0.75], ['cabin', 7, 1]],
      cinder: [['deadtree', 120, 0.9], ['obsidian', 130, 1.4]], lunar: [['moonrock', 140, 1.4], ['crystal', 70, 1.2]], candy: [['lollipop', 90, 0.9], ['gumdropA', 130, 1.3], ['candycane', 60, 1.1]], neon: [['palm', 60, 1], ['streetlamp', 50, 1.1]],
    };
    const mat = toyMat(undefined, { envMapIntensity: 0.4 }, 118);
    mat.userData.u.uFlash.value = 0;
    this.junk.push(mat);
    const rng = new Rng(seed ^ 0x51ab), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(), fog = c3(th.fog.color);
    kinds[th.id].forEach(([id, n, size], j) => {
      const count = Math.round(n * [0.35, 0.7, 1][quality]), inst = new THREE.InstancedMesh(decorGeo(id, 0.45), mat, count);
      let made = 0;
      for (let tries = 0; tries < count * 9 && made < count; tries++) {
        const x = x0 + rng.next() * span, z = NEAR - 4 - Math.pow(rng.next(), 1.3) * (NEAR - DEEP - 8), h = landHeight(th, x, z, seed);
        if (h < 1.6 || noise2(x / 15 + j * 9, z / 13, seed + 31) < (id === 'cabin' || id === 'haybale' ? 0.3 : 0.52)) continue;
        const s = size * rng.range(0.75, 1.3);
        M.compose(new THREE.Vector3(x, water + h - 0.2, z), q.setFromAxisAngle(up, rng.range(-0.6, 0.6)), new THREE.Vector3(s, s * rng.range(0.9, 1.15), s));
        inst.setMatrixAt(made, M);
        const k = (NEAR - z) / (NEAR - DEEP);
        inst.setColorAt(made++, col.setScalar(rng.range(0.86, 1.08)).lerp(fog, th.night ? 0 : k * 0.35));
      }
      inst.count = made;
      inst.frustumCulled = false;
      this.group.add(inst);
      this.junk.push(inst);
    });
    this.landmarks(th, W, seed, water, mat);
  }

  /** One or two bigger things on the far shore that give each world its own postcard view. */
  private landmarks(th: Theme, W: number, seed: number, water: number, mat: THREE.Material): void {
    const put = (g: THREE.BufferGeometry, x: number, z: number, s: number, lift = 0): THREE.Mesh => { const m = new THREE.Mesh(g, mat); m.position.set(x, water + Math.max(landHeight(th, x, z, seed), 0) + lift, z); m.scale.setScalar(s); this.group.add(m); this.junk.push(g); return m; };
    const make = (fn: (k: Kit) => void): THREE.BufferGeometry => { const k = new Kit(0.7); fn(k); return k.bake(); };
    const balloon = (cols: [string, string]): THREE.BufferGeometry => make(k => { for (let i = 0; i < 10; i++) k.add(new THREE.SphereGeometry(5, 6, 16, (i / 10) * Math.PI * 2, Math.PI / 5), { c: cols[i % 2], r: 0.7, s: [1, 1.12, 1] }); k.cone(3.0, 3.6, { c: cols[0], r: 0.7, at: [0, -4.9, 0], rot: [180, 0, 0] }); k.box(1.8, 1.4, 1.8, { c: '#a8693a', r: 0.9, at: [0, -8.6, 0] }); for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) k.cyl(0.05, 0.05, 2.6, { c: '#5a3a20', r: 0.9, at: [x * 0.8, -7, z * 0.8] }); });
    const float = (g: THREE.BufferGeometry, x: number, y: number, z: number, s: number, v: number): void => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.scale.setScalar(s); this.group.add(m); this.junk.push(g); this.movers.push((dt, t) => { m.position.x += v * dt; if (m.position.x > W + 130) m.position.x = -130; m.position.y = y + Math.sin(t * 0.4 + x) * 1.4; m.rotation.z = Math.sin(t * 0.5 + x) * 0.04; }); };
    const flip = hash2(seed, 5, 9) > 0.5 ? 1 : -1, cx = (u: number): number => W * (0.5 + (u - 0.5) * flip);
    switch (th.id) {
      case 'meadow': case 'autumn': {
        const mill = put(make(k => { k.cyl(2.5, 1.7, 8, { c: '#fff3df', r: 0.9, at: [0, 4, 0] }); k.cone(2.3, 2.6, { c: th.id === 'meadow' ? '#d9482f' : '#7a3b2c', r: 0.8, at: [0, 9.2, 0] }); k.box(1.1, 1.9, 0.3, { c: '#8a5c36', r: 0.9, at: [0, 1, 2.4] }); for (const y of [4, 6]) k.box(0.7, 0.9, 0.3, { c: '#7fc6e8', r: 0.3, at: [0, y, 2.05 - (y - 4) * 0.1] }); k.box(9, 4, 5, { c: th.id === 'meadow' ? '#c0452f' : '#8a4a30', r: 0.9, at: [9, 2, -2] }); k.ext([[-2.8, 0], [2.8, 0], [0, 2.8]], 9.6, 0.02, { c: '#6b5648', r: 0.9, at: [9, 4, -2], rot: [0, 90, 0] }); }), cx(0.78), -66, 1.25);
        const sails = put(make(k => { k.drum(0.5, 0.6, { c: '#5a3a20', r: 0.8, rot: [90, 0, 0] }); for (let i = 0; i < 4; i++) k.group([0, 0, 0], [0, 0, i * 90 + 20], 1, () => { k.box(0.2, 6, 0.16, { c: '#6b4a34', r: 0.8, at: [0, 3, 0] }); k.box(1.4, 4.6, 0.08, { c: '#fff8ea', r: 0.9, at: [0.75, 3.5, 0.02] }); }); }), mill.position.x, -66, 1.25);
        sails.position.set(mill.position.x, mill.position.y + 11, -62.6);
        this.movers.push(dt => { sails.rotation.z -= dt * 0.55; });
        float(balloon(th.id === 'meadow' ? ['#ff5a4a', '#fff3df'] : ['#f2b134', '#7a3b2c']), cx(0.2), water + 58, -92, 0.8, 1.1);
        break;
      }
      case 'canyon': float(balloon(['#2aa6b8', '#ffe2a0']), cx(0.24), water + 56, -90, 0.85, 1.2); float(balloon(['#ff7a3c', '#fff3df']), cx(0.72), water + 66, -135, 0.6, 0.8); break;
      case 'fjord': {
        const boat = make(k => { k.ext([[-3, 0.6], [-2.2, -0.5], [2, -0.5], [3.2, 0.7]], 2, 0.3, { c: '#c0392b', r: 0.6 }); k.box(1.8, 1.3, 1.4, { c: '#ffffff', r: 0.8, at: [-0.9, 1.3, 0] }); k.box(2.1, 0.2, 1.7, { c: '#27344f', r: 0.8, at: [-0.9, 2.05, 0] }); k.cyl(0.08, 0.06, 4.6, { c: '#8a5c36', r: 0.8, at: [0.8, 2.6, 0] }); k.ext([[0, 0], [2.3, 0], [0, 3.4]], 0.08, 0, { c: '#fff8ea', r: 0.9, at: [0.95, 1.3, 0] }); });
        const b = new THREE.Mesh(boat, mat); b.position.set(cx(0.3), water, -26); b.scale.setScalar(1.15); this.group.add(b); this.junk.push(boat);
        this.movers.push((dt, t) => { b.position.x += dt * 0.7; if (b.position.x > W + 90) b.position.x = -90; b.position.y = water + 0.3 + Math.sin(t * 1.3) * 0.16; b.rotation.z = Math.sin(t * 1.1) * 0.05; });
        break;
      }
      case 'candy': {
        const x = cx(0.76), base = put(make(k => { k.both(s => { k.box(0.6, 12, 0.6, { c: '#ffffff', r: 0.4, at: [-2.6, 5.4, 1.2 * s], rot: [0, 0, -24] }); k.box(0.6, 12, 0.6, { c: '#ffffff', r: 0.4, at: [2.6, 5.4, 1.2 * s], rot: [0, 0, 24] }); }); }), x, -74, 1.2);
        const wheel = put(make(k => { k.torus(8, 0.35, { c: '#ff6fa8', r: 0.3 }); k.torus(5, 0.22, { c: '#ffd23e', r: 0.3 }); for (let i = 0; i < 8; i++) { const a = i * 45; k.box(0.2, 8, 0.2, { c: '#ffffff', r: 0.4, at: [-Math.sin(a * Math.PI / 180) * 4, Math.cos(a * Math.PI / 180) * 4, 0], rot: [0, 0, a] }); k.ball(1.1, { c: ['#7be08a', '#6fc8ff', '#ffb84d', '#c58bff'][i % 4], r: 0.3, at: [-Math.sin(a * Math.PI / 180) * 8, Math.cos(a * Math.PI / 180) * 8, 0] }); } k.drum(0.9, 1.6, { c: '#ffd23e', r: 0.3, rot: [90, 0, 0] }); }), x, -74, 1.2);
        wheel.position.y = base.position.y + 13; this.movers.push(dt => { wheel.rotation.z += dt * 0.16; });
        float(balloon(['#ff8fc0', '#ffffff']), cx(0.22), water + 60, -96, 0.75, 1);
        break;
      }
      case 'lunar': {
        put(make(k => { for (const [x, r] of [[0, 4], [7, 2.8], [-6, 2.4]]) { k.dome(r, { c: '#dfe4f2', r: 0.35, at: [x, 0, 0] }); k.torus(r, 0.25, { c: '#ff7a2f', r: 0.4, at: [x, 0.2, 0], rot: [90, 0, 0] }); for (let i = 0; i < 4; i++) k.ball(r * 0.17, { c: '#bfeaff', r: 0.2, e: 0.7, at: [x + Math.cos(0.5 + i * 0.7) * r * 0.86, r * 0.42, Math.sin(0.5 + i * 0.7) * r * 0.86], s: [1, 1, 0.6] }); } k.cap(0.8, 6, { c: '#b9c0d4', r: 0.5, at: [3.4, 0.8, 0], rot: [0, 0, 90] }); }), cx(0.74), -64, 1.1);
        put(make(k => { k.lathe([[0, 0], [1.3, 0.4], [1.8, 3], [1.6, 7], [0.8, 10], [0, 11.5]], { c: '#f3f4fa', r: 0.35 }); k.lathe([[0.82, 9.95], [0.4, 11], [0, 11.6]], { c: '#e5402f', r: 0.35 }); for (let i = 0; i < 3; i++) k.group([0, 0, 0], [0, i * 120 + 20, 0], 1, () => { k.ext([[1.2, 0], [3.2, -1], [3.2, 1.2], [1.6, 4]], 0.4, 0.1, { c: '#e5402f', r: 0.35 }); }); k.ball(0.7, { c: '#6fd0ff', r: 0.1, e: 0.4, at: [0, 7.2, 1.35], s: [1, 1, 0.5] }); }), cx(0.24), -70, 1.2, 1);
        break;
      }
      case 'neon': {
        const rng = new Rng(seed ^ 991), n = 46, bg = make(k => { k.box(1, 1, 1, { c: '#3a2f78', r: 0.5, round: 0.03 }); k.box(1.02, 0.03, 1.02, { c: '#ff4fa0', r: 0.4, e: 1, at: [0, 0.49, 0], round: 0.005 }); for (let y = 0; y < 7; y++) for (let x = 0; x < 4; x++) if (hash2(x, y, 5) > 0.42) k.box(0.14, 0.055, 0.02, { c: hash2(x, y, 7) > 0.7 ? '#5ff2ff' : '#ffd98a', r: 0.4, e: 0.85, at: [-0.33 + x * 0.22, -0.36 + y * 0.12, 0.5], round: 0.004 }); });
        const inst = new THREE.InstancedMesh(bg, mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion();
        for (let i = 0; i < n; i++) { const x = -110 + (i / n) * (W + 220) + rng.range(-3, 3), z = -56 - rng.next() * 70, h = rng.range(9, 26) + (-z - 56) * 0.12; M.compose(new THREE.Vector3(x, water + h / 2 + 2, z), q, new THREE.Vector3(rng.range(6, 10), h, 7)); inst.setMatrixAt(i, M); }
        inst.frustumCulled = false; this.group.add(inst); this.junk.push(bg, inst);
        const car = make(k => { k.cap(0.5, 1.6, { c: '#c4c1ea', r: 0.3, m: 0.5, rot: [0, 0, 90] }); k.ball(0.3, { c: '#ffffff', r: 0.3, e: 1, at: [1.3, 0, 0] }); k.ball(0.26, { c: '#ff3f6a', r: 0.3, e: 1, at: [-1.3, 0, 0] }); });
        for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(car, mat), v = (i % 2 ? 1 : -1) * (9 + i * 1.7); m.rotation.y = v > 0 ? 0 : Math.PI; m.position.set(rng.range(-60, W + 60), water + 34 + (i % 4) * 7, -44 - i * 9); this.group.add(m); this.movers.push(dt => { m.position.x += v * dt; if (m.position.x > W + 120) m.position.x = -120; if (m.position.x < -120) m.position.x = W + 120; }); }
        this.junk.push(car);
        break;
      }
      case 'cinder': break;
    }
  }

  /** Cotton-ball clouds, like props in a shop window. */
  private makeClouds(theme: Theme, W: number, seed: number): void {
    if (!theme.clouds.count) return;
    const rng = new Rng(seed ^ 77), ball = new THREE.IcosahedronGeometry(1, 3);
    const mat = new THREE.MeshLambertMaterial({ color: c3(theme.clouds.color), emissive: c3(theme.clouds.color).lerp(c3(theme.clouds.shade), 0.55), emissiveIntensity: theme.night ? 0.25 : 0.5, fog: false });
    mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a=.3;'); };
    this.junk.push(ball, mat);
    for (let i = 0; i < theme.clouds.count; i++) {
      const parts = rng.int(5, 8), inst = new THREE.InstancedMesh(ball, mat, parts), M = new THREE.Matrix4(), q = new THREE.Quaternion();
      const size = rng.range(3, 6.4);
      for (let k = 0; k < parts; k++) {
        const u = k / (parts - 1) - 0.5, r = size * (1 - Math.abs(u) * 1.1) * rng.range(0.75, 1.1) + 1;
        M.compose(new THREE.Vector3(u * size * 4.6, r * 0.32 + rng.range(-0.5, 0.8), rng.range(-2, 2)), q, new THREE.Vector3(r, r * 0.8, r * 0.85));
        inst.setMatrixAt(k, M);
      }
      const z = rng.range(-165, -70);
      inst.position.set(rng.range(-80, W + 80), rng.range(58, 86) + (-z - 70) * 0.08, z);
      inst.frustumCulled = false;
      this.group.add(inst);
      this.junk.push(inst);
      this.clouds.push({ m: inst, v: rng.range(0.5, 1.2), x0: -170, x1: W + 170 });
    }
  }

  private addPlanet(W: number): void {
    const g = new THREE.SphereGeometry(26, 40, 28);
    const m = new THREE.ShaderMaterial({
      uniforms: {}, vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(mat3(modelMatrix)*normal); vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 vN; varying vec3 vP; ${NOISE} void main(){ vec3 n=normalize(vN); vec2 q=vP.xy*.07+vP.z*.04; float l=smoothstep(.5,.54,fbm(q+3.)); vec3 c=mix(vec3(.05,.24,.62),mix(vec3(.16,.46,.2),vec3(.5,.45,.24),fbm(q*2.)),l); c=mix(c,vec3(1.),smoothstep(.52,.72,fbm(q*1.7+vec2(9.,2.)))*.85); float d=max(0.,dot(n,normalize(vec3(-.7,.5,.55)))); c*=.04+1.25*d; float rim=pow(1.-max(0.,n.z),3.); c+=vec3(.25,.5,1.)*rim*(.25+d); gl_FragColor=vec4(c,1.);${TAIL}}`,
    });
    const p = new THREE.Mesh(g, m);
    p.position.set(W * 0.7, 88, -300);
    p.renderOrder = -95;
    this.group.add(p);
    this.movers.push(dt => { p.rotation.y += dt * 0.01; });
    this.junk.push(g, m);
  }

  /** Haze starts behind the battlefield, however far back the camera has to stand. */
  haze(fog: THREE.Fog, dist: number): void {
    const near = Math.max(this.fog.near, dist + 34);
    fog.near = this.seaU.uFogN.value = near; fog.far = this.seaU.uFogF.value = near + this.fog.far - this.fog.near;
  }
  update(dt: number, time: number, waterY: number, wind: number): void {
    this.skyU.uTime.value = time;
    this.skyU.uFlash.value = Math.max(0, this.skyU.uFlash.value - dt * 2.2);
    this.seaU.uTime.value = time;
    this.seaU.uY.value = waterY;
    this.sea.position.y = waterY;
    this.landU.uT.value = time;
    for (const u of this.ridgeU) u.uTime.value = time;
    for (const c of this.clouds) { c.m.position.x += (wind * 0.35 + 0.5) * c.v * dt; if (c.m.position.x > c.x1) c.m.position.x = c.x0; if (c.m.position.x < c.x0) c.m.position.x = c.x1; }
    for (const f of this.movers) f(dt, time);
  }
  dispose(): void { for (const j of this.junk) j.dispose(); }
}
export type { V3 };
