/** The shared material for every model: vertex-driven colour and gloss, paint jobs, frost, scorch, hit flash and rim light. */
import * as THREE from 'three';
import { NOISE } from './noise.glsl.ts';

export interface PaintDef { id: string; name: string; pat: number; b: string; c: string; price: number; r?: number; m?: number }
/** b and c are the extra colours next to the team colour. */
export const PAINTS: PaintDef[] = [
  { id: 'classic', name: 'Factory Fresh', pat: 0, b: '#fff3df', c: '#2b2f3a', price: 0 },
  { id: 'stripes', name: 'Racing Stripes', pat: 1, b: '#ffffff', c: '#2b2f3a', price: 60 },
  { id: 'camo', name: 'Hide and Seek', pat: 2, b: '#6f8f4a', c: '#3c4a34', price: 80 },
  { id: 'dots', name: 'Polka Panzer', pat: 3, b: '#ffffff', c: '#ffffff', price: 80 },
  { id: 'checker', name: 'Checkmate', pat: 4, b: '#ffffff', c: '#23262f', price: 100 },
  { id: 'candy', name: 'Candy Cane', pat: 5, b: '#ffffff', c: '#ffd7e8', price: 100, r: 0.18 },
  { id: 'flames', name: 'Hot Rod', pat: 6, b: '#ffcf33', c: '#ff4b1f', price: 140, r: 0.2 },
  { id: 'tiger', name: 'Tiger Tiger', pat: 7, b: '#ffb347', c: '#241a16', price: 140 },
  { id: 'rust', name: 'Barn Find', pat: 8, b: '#9a5230', c: '#5b3524', price: 120, r: 0.8 },
  { id: 'wood', name: 'Flat Pack', pat: 9, b: '#c98f55', c: '#8e5c30', price: 160 },
  { id: 'circuit', name: 'Mainframe', pat: 10, b: '#7dffea', c: '#141a2c', price: 220 },
  { id: 'chrome', name: 'Mirror Mirror', pat: 11, b: '#ffffff', c: '#dfe8f5', price: 260, r: 0.08, m: 1 },
  { id: 'gold', name: 'Solid Gold', pat: 12, b: '#ffd35c', c: '#ffb020', price: 400, r: 0.16, m: 1 },
  { id: 'galaxy', name: 'Milky Way', pat: 13, b: '#a06bff', c: '#0d0b26', price: 400, r: 0.2 },
];
export const PAINT: Record<string, PaintDef> = Object.fromEntries(PAINTS.map(p => [p.id, p]));

/** Uniforms every toy shares. The view sets them once per frame. */
export const SHARED = { uTime: { value: 0 }, uRimC: { value: new THREE.Color('#cfe8ff') }, uRimK: { value: 0.5 } };

export interface ToyU {
  [k: string]: THREE.IUniform;
  uPat: { value: number }; uC1: { value: THREE.Color }; uC2: { value: THREE.Color }; uC3: { value: THREE.Color };
  uFlash: { value: number }; uFlashC: { value: THREE.Color }; uFrost: { value: number }; uDirt: { value: number }; uPR: { value: THREE.Vector2 }; uBelt: { value: number }; uGlow: { value: number };
}
export const toyU = (): ToyU => ({
  uPat: { value: 0 }, uC1: { value: new THREE.Color('#ff7a2f') }, uC2: { value: new THREE.Color('#fff3df') }, uC3: { value: new THREE.Color('#2b2f3a') },
  uFlash: { value: 0 }, uFlashC: { value: new THREE.Color('#ffffff') }, uFrost: { value: 0 }, uDirt: { value: 0 }, uPR: { value: new THREE.Vector2(0.3, 0) }, uBelt: { value: 0 }, uGlow: { value: 1 },
});
export function setPaint(u: ToyU, team: string, id: string): void {
  const p = PAINT[id] ?? PAINTS[0];
  u.uPat.value = p.pat; u.uC1.value.set(team); u.uC2.value.set(p.b); u.uC3.value.set(p.c); u.uPR.value.set(p.r ?? 0.3, p.m ?? 0);
}

const PAINT_FN = /* glsl */`
varying vec4 vM; varying vec3 vOP; varying vec3 vON; uniform float uTime,uRimK,uFlash,uFrost,uDirt,uBelt,uGlow; uniform vec3 uRimC,uC1,uC2,uC3,uFlashC; uniform vec2 uPR; uniform int uPat;
${NOISE}
vec3 paintJob(vec3 p,inout float ro,inout float me,inout vec3 em){
  vec3 a=uC1,b=uC2,c=uC3; vec2 q=p.xy; if(abs(vON.y)>.75)q=p.xz; ro=uPR.x; me=uPR.y; vec3 k=a;
  if(uPat==0){ k=mix(a,b,smoothstep(.02,.0,abs(p.y+.12)-.11)*step(abs(vON.y),.8)*.92); }
  else if(uPat==1){ float s=abs(p.z); k=abs(vON.y)>.5||p.y>.3?mix(a,b,step(.22,s)*step(s,.5)):mix(a,b,step(-.3,p.y)*step(p.y,.05)); }
  else if(uPat==2){ float n=fbm(q*1.15+3.); float n2=fbm(q*1.3+19.); k=mix(a,b,smoothstep(.5,.52,n)); k=mix(k,c,smoothstep(.57,.59,n2)); ro=.6; }
  else if(uPat==3){ vec2 g=q*1.5+vec2(mod(floor(q.y*1.5),2.)*.5,0.); k=mix(a,b,smoothstep(.31,.27,length(fract(g)-.5))); }
  else if(uPat==4){ vec2 g=floor(q*1.7); float s=mod(g.x+g.y,2.); k=p.y>.25?a:mix(b,c,s); }
  else if(uPat==5){ k=mix(a,b,smoothstep(.46,.5,abs(fract((q.x+q.y)*.62)-.5)*2.)); }
  else if(uPat==6){ float f=vnoise(vec2(q.y*3.2+7.,1.))*1.5+vnoise(vec2(q.y*7.,3.))*.5; float e=q.x+1.1-f*1.6; k=mix(a,c,smoothstep(.0,.08,e)); k=mix(k,b,smoothstep(.45,.55,e)); }
  else if(uPat==7){ float w=vnoise(vec2(q.x*.8,q.y*1.4))*1.7; float s=abs(fract(q.x*1.05+w)-.5); k=mix(c,mix(a,b,.25),smoothstep(.13,.17,s)); ro=.5; }
  else if(uPat==8){ float n=fbm(q*1.5); k=mix(a*.85,b,smoothstep(.46,.55,n)); k=mix(k,c,smoothstep(.6,.68,fbm(q*2.3+8.))); ro=mix(.55,1.,smoothstep(.45,.6,n)); }
  else if(uPat==9){ float pl=floor(q.y*1.7); float gr=vnoise(vec2(q.x*.7+pl*9.,q.y*16.)); k=mix(b,c,gr*.75); k*=.65+.35*smoothstep(.5,.42,abs(fract(q.y*1.7)-.5)); k=mix(k,a,step(p.y,-.35)+step(.95,p.y)*.0); ro=.65; }
  else if(uPat==10){ vec2 g=q*2.2,id=floor(g),f=fract(g)-.5; float h=hash12(id); float l=h<.5?abs(f.x):abs(f.y); float ln=smoothstep(.09,.05,l); float dt=smoothstep(.2,.15,length(f))*step(.72,hash12(id+7.)); float on=max(ln,dt); k=mix(c,a*.35,.35); vec3 g2=mix(a,b,.35); k=mix(k,g2,on); em+=g2*on*(1.1+.7*sin(uTime*3.+h*20.)); }
  else if(uPat==11){ k=mix(c,a,.24); ro=.09; me=1.; if(abs(p.y+.12)<.12&&abs(vON.y)<.8){k=a;me=.2;} }
  else if(uPat==12){ k=mix(b,c,vnoise(q*2.)*.5); if(abs(p.y+.12)<.12&&abs(vON.y)<.8){k=a;me=.1;} }
  else { float n=fbm(q*.8+uTime*.03),m=fbm(q*1.4-uTime*.02+9.); k=mix(c,b*.6,smoothstep(.45,.8,n)); k=mix(k,a*.9,smoothstep(.52,.85,m)); vec2 g=q*5.; vec2 h=hash22(floor(g)); float st=step(.78,h.x)*smoothstep(.2,.02,length(fract(g)-.5-.3*(h-.5))); em+=vec3(1.,.95,.9)*st*(1.+.8*sin(uTime*3.+h.y*30.)); em+=k*.35; if(abs(p.y+.12)<.1&&abs(vON.y)<.8)k=a; }
  return k; }
`;

let env: THREE.Texture | null = null;
export const setToyEnv = (t: THREE.Texture | null): void => { env = t; };

/** Marks a material as scenery: distant things write how sharp they should look into alpha, and the final pass blurs the rest. */
export const SHARP = /* glsl */`
  #ifdef BACKDROP
  gl_FragColor.a=clamp(1.+(vWZ+26.)/BACKDROP,0.,1.);
  #endif`;
export function toyMat(u: ToyU = toyU(), extra: Partial<THREE.MeshStandardMaterialParameters> = {}, backdrop = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMap: env ?? null, envMapIntensity: 0.8, ...extra });
  m.userData.u = u;
  if (backdrop) m.defines = { ...m.defines, BACKDROP: backdrop.toFixed(1) };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, SHARED, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aM; attribute float aU; varying vec4 vM; varying vec3 vOP; varying vec3 vON; varying float vU; varying float vWZ;')
      .replace('#include <project_vertex>', `#include <project_vertex>
#ifdef BACKDROP
{ vec4 q=vec4(transformed,1.);
#ifdef USE_INSTANCING
q=instanceMatrix*q;
#endif
vWZ=(modelMatrix*q).z; }
#endif`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=aM; vOP=position; vON=normal; vU=aU;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vU; varying float vWZ;\n${PAINT_FN}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float ro=vM.x,me=vM.y; vec3 em=mix(diffuseColor.rgb,diffuseColor.rgb*diffuseColor.rgb*1.25,.55)*vM.z*1.75*uGlow; diffuseColor.rgb*=1.-vM.z*.45;
        if(vM.w>.8){ float pr,pm; vec3 pe=vec3(0.); diffuseColor.rgb=paintJob(vOP,pr,pm,pe); ro=pr; me=pm; em=pe; }
        else if(vM.w>.4){ diffuseColor.rgb=uC1; ro=.38; }
        if(vU>.001){ float k=abs(fract(vU*1.55-uBelt)-.5); diffuseColor.rgb*=.45+.75*smoothstep(.16,.24,k); }
        if(uDirt>0.){ float n=fbm(vOP.xy*1.3+vOP.z+5.); float d=smoothstep(1.-uDirt*.95,1.3-uDirt*.8,n+.25); diffuseColor.rgb*=mix(1.,.22,d); ro=mix(ro,1.,d); me*=1.-d; }
        if(uFrost>0.){ float f=uFrost*smoothstep(.1,.6,vON.y*.35+.45+.5*vnoise(vOP.xy*2.2)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.86,1.),f*.9); ro=mix(ro,.12,f); em+=vec3(.05,.12,.2)*f; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=ro;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=me;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=em;')
      .replace('#include <opaque_fragment>', /* glsl */`
        { float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.6); outgoingLight+=uRimC*rim*uRimK*(.35+.65*clamp(normal.y*.7+.5,0.,1.)); outgoingLight=mix(outgoingLight,uFlashC,uFlash); }
        #include <opaque_fragment>`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>${SHARP}`);
  };
  m.customProgramCacheKey = () => 'toy';
  return m;
}
