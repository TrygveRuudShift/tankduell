/** Owns the WebGL renderer, the quality tier and the post-processing chain. */
import * as THREE from 'three';
import { DETAIL } from './kit.ts';
import type { Theme } from './themes.ts';

export type Tier = 0 | 1 | 2;
export const TIER_NAMES = ['low', 'medium', 'high'] as const;

export interface Wave { x: number; y: number; r: number; k: number; w: number }
/** Per-frame look, filled in by the view. */
export interface Look {
  bloom: number; sat: number; contrast: number; tint: THREE.Color; vignette: number; flash: number; flashColor: THREE.Color;
  aberr: number; blur: number; fade: number; exposure: number; night: number; nightPos: THREE.Vector4[]; waves: Wave[];
}
export const newLook = (): Look => ({
  bloom: 0.6, sat: 1.08, contrast: 1.04, tint: new THREE.Color(1, 1, 1), vignette: 0.3, flash: 0, flashColor: new THREE.Color(1, 1, 1),
  aberr: 0, blur: 1, fade: 0, exposure: 1.14, night: 0, nightPos: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector4()), waves: [],
});
export function applyTheme(l: Look, t: Theme): void {
  l.bloom = t.grade.bloom; l.sat = t.grade.sat; l.contrast = t.grade.contrast; l.tint.set(t.grade.tint).convertLinearToSRGB(); l.vignette = t.grade.vignette;
}

const VS = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

/** 13-tap downsample. mode 1 keeps only bright light, mode 2 keeps only what is marked as background. */
const DOWN = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; uniform int uMode; varying vec2 vUv;
vec4 tap(vec2 o){ vec4 c=texture2D(tSrc,vUv+o*uTexel);
  if(uMode==1){ c.rgb=min(c.rgb,vec3(24.)); float b=max(c.r,max(c.g,c.b)); float s=clamp(b-.86,0.,.8); s=s*s/1.7; c.rgb*=max(s,b-1.26)/max(b,1e-4); c.rgb/=1.+.12*b; }
  else if(uMode==2){ float k=1.-c.a; c=vec4(c.rgb*k,k); }
  return c; }
void main(){
  vec4 a=tap(vec2(-2.,2.)),b=tap(vec2(0.,2.)),c=tap(vec2(2.,2.)),d=tap(vec2(-2.,0.)),e=tap(vec2(0.)),f=tap(vec2(2.,0.)),g=tap(vec2(-2.,-2.)),h=tap(vec2(0.,-2.)),i=tap(vec2(2.,-2.));
  vec4 j=tap(vec2(-1.,1.)),k=tap(vec2(1.,1.)),l=tap(vec2(-1.,-1.)),m=tap(vec2(1.,-1.));
  gl_FragColor=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125; }`;
const UP = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uK; varying vec2 vUv;
void main(){ vec2 t=uTexel; vec4 s=texture2D(tSrc,vUv)*4.;
  s+=(texture2D(tSrc,vUv+vec2(t.x,0.))+texture2D(tSrc,vUv-vec2(t.x,0.))+texture2D(tSrc,vUv+vec2(0.,t.y))+texture2D(tSrc,vUv-vec2(0.,t.y)))*2.;
  s+=texture2D(tSrc,vUv+t)+texture2D(tSrc,vUv-t)+texture2D(tSrc,vUv+vec2(t.x,-t.y))+texture2D(tSrc,vUv+vec2(-t.x,t.y)); gl_FragColor=s/16.*uK; }`;
const FINAL = /* glsl */`
uniform sampler2D tScene,tBloom,tBack; uniform float uBloom,uSat,uCon,uVig,uFlash,uAspect,uTime,uAberr,uBlur,uFade,uExp,uNight; uniform vec3 uTint,uFlashC; uniform vec4 uWaves[6]; uniform vec2 uWaveW[6]; uniform vec4 uLamp[6]; varying vec2 vUv;
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 curve(vec3 c){ float x=min(c.r,min(c.g,c.b)); float o=x<.08?x-6.25*x*x:.04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<.76)return c; float d=.24; float n=1.-d*d/(p+d-.76); c*=n/p; float g=1.-1./(.15*(p-n)+1.); return mix(c,vec3(n),g); }
void main(){ vec2 uv=vUv; vec2 asp=vec2(uAspect,1.);
  for(int i=0;i<6;i++){ vec4 w=uWaves[i]; if(w.w<=0.)continue; vec2 d=(vUv-w.xy)*asp; float r=length(d); float k=(r-w.z)/uWaveW[i].x; k=exp(-k*k)*w.w; uv-=normalize(d+1e-5)/asp*k; }
  vec4 s=texture2D(tScene,uv); vec3 c=s.rgb;
  if(uAberr>0.){ vec2 o=(vUv-.5)*uAberr; c.r=texture2D(tScene,uv+o).r; c.b=texture2D(tScene,uv-o).b; }
  vec4 b=texture2D(tBack,uv); float sharp=mix(1.,clamp(s.a,0.,1.),uBlur*step(.004,b.a)); c=mix(b.rgb/max(b.a,.004),c,sharp);
  c+=texture2D(tBloom,uv).rgb*uBloom;
  if(uNight>0.){ float l=0.; for(int i=0;i<6;i++){ vec4 q=uLamp[i]; if(q.w>0.){ float d=length((vUv-q.xy)*asp)/q.z; l=max(l,q.w*(1.-smoothstep(.35,1.,d))); } } vec3 n=c*vec3(.05,.065,.13); c=mix(c,mix(n,c,l),uNight); }
  c=c*uExp+uFlashC*uFlash; c=curve(c); c=pow(max(c,0.),vec3(1./2.2));
  c=mix(c,c*c*(3.-2.*c),uCon); float g=dot(c,vec3(.299,.587,.114)); c=mix(vec3(g),c,uSat); c*=uTint;
  vec2 q=vUv-.5; float v=dot(q,q); c*=1.-uVig*smoothstep(.12,.72,v*1.9); c+=(h12(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.016; c*=1.-uFade; gl_FragColor=vec4(c,1.); }`;

/** Smoothness of the models per tier. */
const LOD = [0.7, 0.85, 1];

export class Gfx {
  renderer: THREE.WebGLRenderer;
  tier: Tier = 2;
  w = 1;
  h = 1;
  dpr = 1;
  /** Multiplier the frame-rate governor lowers when a device cannot keep up. */
  scale = 1;
  auto = true;
  hdr: boolean;
  onTier: ((t: Tier) => void) | null = null;
  private scene: THREE.WebGLRenderTarget | null = null;
  private mips: THREE.WebGLRenderTarget[] = [];
  private back: THREE.WebGLRenderTarget[] = [];
  private quad: THREE.Mesh;
  private qs = new THREE.Scene();
  private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private down: THREE.ShaderMaterial;
  private up: THREE.ShaderMaterial;
  private final: THREE.ShaderMaterial;
  private slow = 0;
  private fast = 0;
  private frames = 0;
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false });
    const gl = this.renderer.getContext();
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.renderer.setClearColor(0x000000, 1);
    const mat = (fs: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
      new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    this.down = mat(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uMode: { value: 0 } });
    this.up = mat(UP, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uK: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.final = mat(FINAL, {
      tScene: { value: null }, tBloom: { value: null }, tBack: { value: null }, uBloom: { value: 1 }, uSat: { value: 1 }, uCon: { value: 0 }, uVig: { value: 0 }, uFlash: { value: 0 }, uAspect: { value: 1 }, uTime: { value: 0 },
      uAberr: { value: 0 }, uBlur: { value: 1 }, uFade: { value: 0 }, uExp: { value: 1 }, uNight: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uFlashC: { value: new THREE.Color(1, 1, 1) },
      uWaves: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector4()) }, uWaveW: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector2(0.1, 0)) }, uLamp: { value: [] },
    });
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(tri, this.final);
    this.quad.frustumCulled = false;
    this.qs.add(this.quad);
    this.tier = this.guess(); DETAIL.k = LOD[this.tier];
  }

  /** A starting guess. The governor corrects it once real frames have been measured. */
  guess(): Tier {
    if (!this.hdr) return 0;
    const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
    const cores = navigator.hardwareConcurrency || 4;
    if (touch) return cores >= 6 ? 1 : 0;
    return cores >= 4 ? 2 : 1;
  }

  get post(): boolean { return this.tier > 0 && this.hdr; }

  setTier(t: Tier, keepScale = false): void {
    if (!this.hdr) t = 0;
    const changed = t !== this.tier;
    this.tier = t; DETAIL.k = LOD[t];
    if (!keepScale) this.scale = 1;
    this.resize(this.w, this.h, true);
    if (changed) this.onTier?.(t);
  }

  resize(w: number, h: number, force = false): void {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const cap = [1.25, 1.5, 2][this.tier];
    const dpr = Math.max(0.6, Math.min(globalThis.devicePixelRatio || 1, cap) * this.scale);
    if (!force && w === this.w && h === this.h && Math.abs(dpr - this.dpr) < 0.01) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = this.post ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    this.free();
    if (!this.post) return;
    const pw = Math.max(2, Math.floor(w * dpr)), ph = Math.max(2, Math.floor(h * dpr));
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false } as const;
    this.scene = new THREE.WebGLRenderTarget(pw, ph, { ...opt, samples: 4, depthBuffer: true });
    let mw = pw, mh = ph;
    for (let i = 0; i < (this.tier === 2 ? 5 : 4); i++) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { ...opt, depthBuffer: false })); }
    for (let i = 0; i < 2; i++) this.back.push(new THREE.WebGLRenderTarget(Math.max(2, pw >> (i + 1)), Math.max(2, ph >> (i + 1)), { ...opt, depthBuffer: false }));
  }

  private free(): void { this.scene?.dispose(); this.scene = null; for (const m of [...this.mips, ...this.back]) m.dispose(); this.mips = []; this.back = []; }

  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, clear = true): void {
    this.quad.material = m;
    this.renderer.setRenderTarget(to);
    this.renderer.autoClear = clear;
    this.renderer.render(this.qs, this.qc);
  }

  render(scene: THREE.Scene, cam: THREE.Camera, look: Look, dt: number): void {
    const r = this.renderer;
    r.info.reset();
    this.time += dt;
    r.autoClear = true;
    if (!this.post || !this.scene) {
      r.toneMappingExposure = look.exposure;
      r.setRenderTarget(null);
      r.render(scene, cam);
      // The scenery keeps its sharpness in the alpha channel. Make the canvas solid again, or the page shines through.
      const gl = r.getContext(); r.state.buffers.color.setClear(0, 0, 0, 1, false); gl.colorMask(false, false, false, true); gl.clear(gl.COLOR_BUFFER_BIT); gl.colorMask(true, true, true, true);
      return;
    }
    r.setRenderTarget(this.scene);
    r.render(scene, cam);

    // Bloom: walk down the mip chain, then add the levels back up.
    const D = this.down.uniforms, U = this.up.uniforms, F = this.final.uniforms;
    let src: THREE.WebGLRenderTarget = this.scene;
    this.mips.forEach((m, i) => { D.tSrc.value = src.texture; D.uTexel.value.set(1 / src.width, 1 / src.height); D.uMode.value = i === 0 ? 1 : 0; this.pass(this.down, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { const a = this.mips[i]; U.tSrc.value = a.texture; U.uTexel.value.set(1 / a.width, 1 / a.height); U.uK.value = 0.85; this.pass(this.up, this.mips[i - 1], false); }
    src = this.scene;
    this.back.forEach((m, i) => { D.tSrc.value = src.texture; D.uTexel.value.set(1.6 / src.width, 1.6 / src.height); D.uMode.value = i === 0 ? 2 : 0; this.pass(this.down, m); src = m; });

    F.tScene.value = this.scene.texture; F.tBloom.value = this.mips[0].texture; F.tBack.value = this.back[1].texture;
    F.uBloom.value = look.bloom * 0.42; F.uSat.value = look.sat; F.uCon.value = Math.max(0, look.contrast - 1) * 4; F.uVig.value = look.vignette; F.uFlash.value = look.flash; F.uAspect.value = this.w / this.h;
    F.uTime.value = this.time % 10; F.uAberr.value = look.aberr; F.uBlur.value = look.blur; F.uFade.value = look.fade; F.uExp.value = look.exposure; F.uTint.value.copy(look.tint); F.uFlashC.value.copy(look.flashColor);
    F.uNight.value = look.night; F.uLamp.value = look.nightPos;
    for (let i = 0; i < 6; i++) { const w = look.waves[i], v = F.uWaves.value[i] as THREE.Vector4; if (w) { v.set(w.x, w.y, w.r, w.k); F.uWaveW.value[i].x = w.w; } else v.w = 0; }
    this.pass(this.final, null);
    r.autoClear = true;
  }

  /** Call once per displayed frame with the real frame time. Lowers resolution, then the tier, until it is smooth. */
  govern(ms: number): void {
    if (!this.auto || ms > 250) return;
    this.frames++;
    if (this.frames < 40) return;
    if (ms > 23) { this.slow++; this.fast = 0; } else { this.slow = Math.max(0, this.slow - 0.6); this.fast++; }
    if (this.slow < 45) return;
    this.slow = 0;
    this.frames = 0;
    if (this.scale > 0.8) { this.scale *= 0.82; this.resize(this.w, this.h); }
    else if (this.tier > 0) { this.scale = 1; this.setTier((this.tier - 1) as Tier, true); }
    else if (this.scale > 0.6) { this.scale *= 0.85; this.resize(this.w, this.h); }
  }
  dispose(): void { this.free(); this.renderer.dispose(); }
}
