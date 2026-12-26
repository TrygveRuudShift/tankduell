/**
 * Draws the destructible ground. The front face is a single plane whose outline comes straight from the distance
 * field in a texture, so craters cost one texture upload. Only the rims (tops, walls, ceilings) are real geometry,
 * rebuilt in small chunks where the field changed.
 */
import * as THREE from 'three';
import { CELL, INV_CELL, ISO, SDF_SCALE, type Terrain } from '../sim/terrain.ts';
import { NOISE } from './noise.glsl.ts';
import type { Theme } from './themes.ts';

export const FRONT = 2.8, BACK = -8;
const N = 32;                 // cells per chunk side
const TURF_ID = { grass: 0, sand: 1, snow: 2, ash: 3, dust: 4, icing: 5, leaves: 6, grid: 7 } as const;
const c3 = (hex: string): THREE.Color => new THREE.Color(hex);

const FIELD = /* glsl */`
uniform sampler2D tData,tMat; uniform vec2 uGrid; uniform float uTime;
uniform vec3 cTop,cMid,cDeep,cStone,cRim,cRock,cTurf,cTip,cEdge; uniform vec4 uHeat[4]; uniform float uGlow;
varying vec3 vW; varying vec3 vNW;
vec4 fld(vec2 p){ return texture2D(tData,(p*2.+.5)/uGrid); }
vec4 mtl(vec2 p){ return texture2D(tMat,(p*2.+.5)/uGrid); }
float sdf(vec2 p){ return (fld(p).r*255.-128.)/48.; }
int matId(ivec2 q){ return int(texelFetch(tData,clamp(q,ivec2(0),ivec2(uGrid)-1),0).g*255.+.5)&15; }
${NOISE}
vec3 pebbles(vec2 p,float scale,float keep,out float mask){
  vec2 g=p*scale,ig=floor(g),fg=fract(g); float best=9.; vec2 bd=vec2(0.); float id=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y),h=hash22(ig+o); float r=.16+.36*h.y*h.y; vec2 d=o+h*.8+.1-fg; float a=h.x*40.; d=mat2(cos(a),-sin(a),sin(a),cos(a))*d; float q=length(d*vec2(1.,1.35))/r; if(h.x<keep&&q<best){best=q;bd=mat2(cos(a),sin(a),-sin(a),cos(a))*(d/r);id=h.y;} }
  mask=1.-smoothstep(.86,1.,best); return vec3(bd,id); }
// Natural ground in crisp, wavy layers, like cut felt.
vec3 strata(vec2 p,float d,float n,out float layer){
  float w1=(vnoise(vec2(p.x*.11,1.))-.5)*3.4,w2=(vnoise(vec2(p.x*.06,5.))-.5)*7.+(n-.5)*2.,w3=(vnoise(vec2(p.x*.045,9.))-.5)*10.+(n-.5)*3.;
  float a=smoothstep(3.55,3.75,d+w1),b=smoothstep(10.8,11.05,d+w2),e=smoothstep(22.,22.3,d+w3);
  vec3 c=mix(cTop,cMid,a); c=mix(c,mix(cMid,cDeep,.5),b); c=mix(c,cDeep,e);
  c*=1.-.16*(smoothstep(2.7,3.6,d+w1)*(1.-a)+smoothstep(9.6,10.9,d+w2)*(1.-b)+smoothstep(20.6,22.1,d+w3)*(1.-e));
  float st=vnoise(vec2(p.x*.07+n,p.y*.85+n*3.)); c*=.965+.07*smoothstep(.42,.58,st); c*=.95+.1*n; layer=a+b+e; return c; }
void rockCol(vec2 p,float n,inout vec3 c,inout float rough,inout vec2 bump){
  vec2 q=p*.42+vec2(n*1.2,0.); vec2 ig=floor(q),fg=fract(q); float d1=9.,d2=9.; float id=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y),h=hash22(ig+o+3.); vec2 r=o+h-fg; float d=dot(r,r); if(d<d1){d2=d1;d1=d;id=h.x;}else if(d<d2)d2=d; }
  float e=sqrt(d2)-sqrt(d1); c=cRock*(.86+.3*id)*(.72+.28*smoothstep(.0,.13,e)); bump+=(vec2(id,fract(id*7.))-.5)*.55; rough=.85; }
void iceCol(vec2 p,float n,inout vec3 c,inout float rough,inout vec3 em){
  vec2 q=p*.2+vec2(p.y*.06,n*.8); vec2 ig=floor(q),fg=fract(q); float d1=9.,d2=9.; float id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y),h=hash22(ig+o+11.); vec2 r=o+h-fg; float d=dot(r,r); if(d<d1){d2=d1;d1=d;id=h.x;}else if(d<d2)d2=d; }
  float e=sqrt(d2)-sqrt(d1); c=mix(vec3(.42,.76,.96),vec3(.8,.94,1.),id*.75+.25*vnoise(p*.4)); c+=.24*(1.-smoothstep(.0,.05,e)); rough=.1; em+=vec3(.03,.08,.12); }
void built(int m,vec2 p,float n,inout vec3 c,inout float rough,inout float metal,inout vec2 bump){
  if(m==2){ vec2 q=fract(p*.25)-.5; c=vec3(.24,.26,.32)*(.88+.24*vnoise(p*vec2(.4,6.))); float riv=1.-smoothstep(.05,.07,length(abs(q)-.38)); c=mix(c,vec3(.55),riv*.6); c*=.6+.4*smoothstep(.0,.03,.5-max(abs(q.x),abs(q.y))); rough=.4; metal=.6; }
  else if(m==4){ c=mix(vec3(.96,.8,.5),vec3(.9,.68,.38),vnoise(p*vec2(.3,1.8)+n)); rough=1.; }
  else if(m==5){ float pl=floor(p.y*.8+.3),gr=vnoise(vec2(p.x*.45+pl*7.,p.y*7.)); c=mix(vec3(.5,.3,.16),vec3(.74,.49,.27),gr); float seam=abs(fract(p.y*.8+.3)-.5); c*=.55+.45*smoothstep(.5,.44,seam); rough=.75; }
  else if(m==7){ float row=floor(p.y/1.5); vec2 q=vec2(fract(p.x/3.2+mod(row,2.)*.5),fract(p.y/1.5)); float h=hash12(vec2(floor(p.x/3.2+mod(row,2.)*.5),row)); vec2 e=min(q,1.-q)*vec2(3.2,1.5); float mortar=smoothstep(.07,.17,min(e.x,e.y)); c=mix(cStone*.62,mix(cRock,cStone,.3+.45*h)*(.92+.3*h),mortar); bump+=(vec2(h,fract(h*9.))-.5)*.25; rough=.9; }
  else if(m==9){ float s=step(.5,fract((p.x+p.y)*.28)); c=mix(vec3(1.,.74,.1),vec3(.14,.14,.17),s)*(.88+.22*vnoise(p*2.)); rough=.4; metal=.3; } }
void ground(vec2 p,float d,float n,out vec3 c,out float rough,out float metal,out vec3 em,out vec2 bump,out float soily,out float layer){
  c=strata(p,d,n,layer); rough=.95; metal=0.; em=vec3(0.); bump=(vec2(vnoise(p*.7+n),vnoise(p*.7+31.))-.5)*.2; soily=1.;
  vec4 m=mtl(p); float wob=(vnoise(p*.75)-.5)*.42+(vnoise(p*2.1+7.)-.5)*.16;
  float r=smoothstep(.47,.53,m.r+wob); if(r>0.){ vec3 rc=c; float rr=rough; vec2 rb=bump; rockCol(p,n,rc,rr,rb); c=mix(c,rc,r); rough=mix(rough,rr,r); bump=mix(bump,rb,r); layer=mix(layer,9.,r); }
  float s=(m.g-.502)*2.; float ic=smoothstep(.46,.54,-s+wob*.7),je=smoothstep(.46,.54,s+wob*.6);
  if(ic>0.){ vec3 rc=c; float rr=rough; vec3 e2=vec3(0.); iceCol(p,n,rc,rr,e2); c=mix(c,rc,ic); rough=mix(rough,rr,ic); em+=e2*ic; layer=mix(layer,9.,ic); }
  if(je>0.){ vec3 jc=mix(vec3(1.,.36,.64),vec3(1.,.66,.84),vnoise(p*.35)); c=mix(c,jc,je); em+=jc*.14*je; rough=mix(rough,.14,je); layer=mix(layer,9.,je); }
  float bm=(m.b-.502)*2.; float mu=smoothstep(.46,.54,-bm+wob*.6); if(mu>0.){ vec3 mc=mix(vec3(.34,.21,.12),vec3(.52,.34,.2),fbm(p*.6)); c=mix(c,mc,mu); bump+=(vec2(vnoise(p*1.1),vnoise(p*1.1+5.))-.5)*.7*mu; rough=mix(rough,.55,mu); layer=mix(layer,9.,mu); soily*=1.-mu; }
  float bu=smoothstep(.44,.5,bm); if(bu>0.){ ivec2 q=ivec2(floor(p*2.+.5)); int id=0; for(int k=0;k<9;k++){ ivec2 o=k==0?ivec2(0):ivec2((k-1)%3-1,(k-1)/3-1); int t=matId(q+o); if(t==2||t==4||t==5||t==7||t==9){id=t;break;} } if(id>0){ vec3 bc=c; float br=rough,bme=0.; vec2 bb=bump*.3; built(id,p,n,bc,br,bme,bb); c=mix(c,bc,bu); rough=mix(rough,br,bu); metal=bme*bu; bump=mix(bump,bb,bu); em*=1.-bu; soily*=1.-bu; layer=9.; } }
}
vec3 turfCol(vec2 p,float z,float n){ float k=vnoise(vec2(p.x*.55,z*.6+p.y*.3)); vec3 c=mix(cTurf,cTip,smoothstep(.38,.72,k)*.5+n*.12); return c*(.95+.1*vnoise(vec2(p.x*2.3,z*2.3))); }
float heat(vec2 p,float s){ float k=0.; for(int i=0;i<4;i++){ vec4 h=uHeat[i]; if(h.w>.01){ float d=length(p-h.xy)-h.z; k=max(k,h.w*(1.-smoothstep(0.,1.7,abs(d)))); } } return k; }
`;

const SPLIT = {
  /** Plane at the front: outline, bevel, layers, stones and the icing-like turf edge. */
  front: /* glsl */`
  vec2 p=vW.xy; vec4 f=fld(p); float sd=(f.r*255.-128.)/48.; float px=max(length(vec2(dFdx(vW.x),dFdy(vW.y))),.004);
  float cover=clamp(sd/px+.5,0.,1.); if(cover<.004)discard;
  float n=fbm(p*.13+3.); float d=f.b*63.75; float metal,rough,soily,layer; vec3 col,em; vec2 bump; ground(p,d,n,col,rough,metal,em,bump,soily,layer);
  #ifdef STONES
  if(layer<3.1){ float m1; vec3 s=pebbles(p+n*2.,.2,.3,m1); m1*=smoothstep(.6,1.,layer); vec3 sc=mix(cStone,col*1.2,.25+fract(s.z*7.)*.45)*(1.02-.2*smoothstep(-.2,.95,-s.y*.8+s.x*.35)); col*=1.-.22*smoothstep(.0,.6,m1)*(1.-m1); col=mix(col,sc,m1); bump=mix(bump,s.xy*.5,m1*.9); rough=mix(rough,.8,m1);
    float m2; vec3 s2=pebbles(p*1.02+40.,.62,.16,m2); m2*=smoothstep(.2,.6,layer)*(1.-m1); col=mix(col,mix(cStone,col,.35),m2*.85); bump=mix(bump,s2.xy*.3,m2); }
  #endif
  vec2 e=vec2(.55,0.); vec2 g=vec2(sdf(p+e.xy)-sdf(p-e.xy),sdf(p+e.yx)-sdf(p-e.yx)); float gl=length(g); vec2 outw=gl>.001?-g/gl:vec2(0.);
  float bev=1.-smoothstep(0.,1.15,sd); vec3 nW=normalize(vec3(outw*bev*bev*1.25+bump*(1.-bev),1.));
  // Turf hangs over the edge like icing.
  float drip=vnoise(vec2(p.x*.85,1.))*.95+vnoise(vec2(p.x*2.6,7.))*.4; float th=TURF_DEPTH+drip*TURF_DRIP; float isT=(1.-smoothstep(th-.1,th+.06,d))*smoothstep(.3,.7,soily);
  float under=(1.-smoothstep(th,th+1.3,d))*(1.-isT); col*=1.-.34*under*soily;
  float lip=smoothstep(th-.75,th-.05,d)*isT; vec3 tc=mix(turfCol(p,FRONT_Z,n),cEdge,smoothstep(th-.55,th,d)*.85);
  #if TURF==7
  tc=mix(cEdge*.35,cTurf,step(.86,max(fract(p.x*.5),smoothstep(.55,.0,d)))); em+=tc*isT*.9;
  #endif
  col=mix(col,tc,isT); rough=mix(rough,TURF_ROUGH,isT); metal*=1.-isT; em*=1.-isT*(TURF==7?0.:1.); nW=normalize(nW+vec3(0.,-.5*lip,0.));
  // Freshly cut edges read lighter.
  float cut=(1.-smoothstep(.1,.62,sd))*(1.-isT)*soily; col=mix(col,min(col*1.22+.03,vec3(1.)),cut*.8);
  float sc=f.a*(1.-.35*isT); col*=mix(1.,.24,sc); rough=mix(rough,1.,sc*.6);
  float ht=heat(p,sd)*(.6+.4*vnoise(p*2.5+uTime)); em+=vec3(2.6,.62,.09)*ht*ht*(1.-smoothstep(.0,2.2,sd));
  diffuseColor=vec4(col,cover);`,
  /** Extruded tops, walls and ceilings. */
  rim: /* glsl */`
  vec3 nW=normalize(vNW); vec2 p=vW.xy-nW.xy*.32; vec4 f=fld(p); float n=fbm(vW.xy*.13+3.+vW.z*.06); float d=max(0.,f.b*63.75-.6); float metal,rough,soily,layer; vec3 col,em; vec2 bump;
  ground(vec2(p.x+vW.z*.35,p.y+vW.z*.12),d,n,col,rough,metal,em,bump,soily,layer);
  float z=(vW.z-(-8.))/10.8; float patchy=vnoise(vec2(vW.x*.8,vW.z*.8)); float isT=(1.-smoothstep(1.15,1.7,d+patchy*.5))*smoothstep(.12,.34,nW.y)*smoothstep(.3,.7,soily);
  vec3 tc=turfCol(vW.xy,vW.z,n);
  #if TURF==7
  { vec2 q=abs(fract(vec2(vW.x,vW.z)*.4)-.5); float ln=smoothstep(.44,.5,max(q.x,q.y)); tc=mix(cEdge*.3,cTurf,ln); em+=cTurf*ln*isT*.8; }
  #endif
  col=mix(col,tc,isT); rough=mix(rough,TURF_ROUGH,isT); metal*=1.-isT; em*=(TURF==7||isT<.5)?1.:1.-isT;
  // Cheap occlusion: solid ground close along the normal, and the far end of the slab.
  float near=clamp(sdf(vW.xy+nW.xy*1.4)+1.1,0.,1.)*.45+clamp(sdf(vW.xy+nW.xy*3.4)+1.6,0.,1.)*.24; float ao=1.-clamp(near,0.,.62);
  ao*=mix(.72,1.,smoothstep(-.1,.7,z));
  float sc=f.a*(1.-.3*isT); col*=mix(1.,.24,sc)*ao;
  float ht=heat(vW.xy,0.)*(.6+.4*vnoise(vec2(vW.x,vW.z)*2.+uTime)); em+=vec3(2.8,.66,.09)*ht*ht;
  nW=normalize(nW+vec3(bump.x,bump.y*.4,bump.y)*(1.-isT*.55)*.8);
  diffuseColor=vec4(col,1.);`,
  /** The far end of the slab, visible through anything that has been dug away. Craters taper, so it goes last. */
  back: /* glsl */`
  vec2 p=vW.xy; vec4 mt=mtl(p); float bd=(mt.a*255.-128.)/48.; float px=max(length(vec2(dFdx(vW.x),dFdy(vW.y))),.004); float cover=clamp(bd/px+.5,0.,1.); if(cover<.01)discard;
  vec4 f=fld(p); float d=f.b*63.75; float n=fbm(p*.13+3.); float lay; vec3 col=strata(p,d+1.,n,lay)*.62; float metal=0.,rough=1.; vec3 em=vec3(0.); vec2 bump=(vec2(vnoise(p*.7),vnoise(p*.7+9.))-.5)*.4; vec3 nW=normalize(vec3(bump,1.));
  float sd=(f.r*255.-128.)/48.; col*=mix(1.,.55,smoothstep(-2.6,.2,sd)); col=mix(col,uFogTint*.62,.3); float isT=(1.-smoothstep(1.,1.6,d))*smoothstep(.0,.4,bd); col=mix(col,cTurf*.6,isT*step(.1,d)); col+=.05*(1.-smoothstep(.0,.5,bd));
  diffuseColor=vec4(col,cover);`,
};

export type GroundPart = keyof typeof SPLIT;

class Chunk {
  mesh: THREE.Mesh;
  geo = new THREE.BufferGeometry();
  cap = 0;
  dirty = true;
  cx: number;
  cy: number;
  constructor(cx: number, cy: number, mat: THREE.Material) {
    this.cx = cx;
    this.cy = cy;
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = false;
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3((cx + 0.5) * N * CELL, (cy + 0.5) * N * CELL, (FRONT + BACK) / 2), N * CELL * 0.85 + 6);
  }
}

// Edge pairs per marching-squares case. Edges: 0 bottom, 1 right, 2 top, 3 left.
const SEGS: number[][] = [[], [3, 0], [0, 1], [3, 1], [1, 2], [3, 2, 1, 0], [0, 2], [3, 2], [2, 3], [2, 0], [0, 3, 2, 1], [2, 1], [1, 3], [1, 0], [0, 3], []];

/** Grid offsets within reach of the back wall margin: dx, dy, distance in world units. */
const RING: number[] = [];
for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= 17) RING.push(x, y, Math.hypot(x, y) * CELL);
const MARGIN = 1.35;

export class TerrainView {
  group = new THREE.Group();
  data: Uint8Array;
  tex: THREE.DataTexture;
  /** R rock, G ice (low) or jelly (high), B mud (low) or built (high), A density of the slab's far end. */
  mdata: Uint8Array;
  mtex: THREE.DataTexture;
  uniforms: Record<string, THREE.IUniform>;
  chunks: Chunk[] = [];
  cols: number;
  rows: number;
  heat: { v: THREE.Vector4; t: number }[] = [];
  private t: Terrain;
  private pos = new Float32Array(N * N * 2 * 4 * 3);
  private nor = new Float32Array(N * N * 2 * 4 * 3);
  private idx = new Uint16Array(N * N * 2 * 6);
  private texDirty = true;

  constructor(t: Terrain, original: Terrain, theme: Theme, quality: number) {
    this.t = t;
    this.data = new Uint8Array(t.nx * t.ny * 4);
    this.tex = new THREE.DataTexture(this.data, t.nx, t.ny, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.generateMipmaps = false;
    this.mdata = new Uint8Array(t.nx * t.ny * 4);
    this.mtex = new THREE.DataTexture(this.mdata, t.nx, t.ny, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.mtex.magFilter = THREE.LinearFilter;
    this.mtex.minFilter = THREE.LinearFilter;
    this.mtex.generateMipmaps = false;
    const heat = [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0));
    this.heat = heat.map(v => ({ v, t: 0 }));
    const s = theme.soil, tf = theme.turf;
    this.uniforms = {
      tData: { value: this.tex }, tMat: { value: this.mtex }, uGrid: { value: new THREE.Vector2(t.nx, t.ny) }, uTime: { value: 0 }, uHeat: { value: heat }, uGlow: { value: 0 },
      cTop: { value: c3(s.top) }, cMid: { value: c3(s.mid) }, cDeep: { value: c3(s.deep) }, cStone: { value: c3(s.stone) }, cRim: { value: c3(s.rim) }, cRock: { value: c3(theme.rock) },
      cTurf: { value: c3(tf.color) }, cTip: { value: c3(tf.tip) }, cEdge: { value: c3(tf.edge) }, uFogTint: { value: c3(theme.fog.color) },
    };
    this.bakeOriginal(original);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(t.w, t.h), this.material('front', theme, quality));
    front.position.set(t.w / 2, t.h / 2, FRONT);
    front.renderOrder = 1;
    front.receiveShadow = false;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(t.w, t.h), this.material('back', theme, quality));
    back.position.set(t.w / 2, t.h / 2, BACK - 0.05);
    back.renderOrder = 0;
    back.receiveShadow = true;
    this.group.add(back, front);

    const rim = this.material('rim', theme, quality);
    this.cols = Math.ceil((t.nx - 1) / N);
    this.rows = Math.ceil((t.ny - 1) / N);
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) { const c = new Chunk(x, y, rim); this.chunks.push(c); this.group.add(c.mesh); }
    this.sync(true);
  }

  private material(part: GroundPart, theme: Theme, quality: number): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ transparent: part !== 'rim', side: THREE.FrontSide, envMapIntensity: 0.35 });
    if (part === 'rim') m.shadowSide = THREE.DoubleSide;
    const kind = theme.turf.kind;
    m.defines = {
      ...m.defines, TURF: TURF_ID[kind], FRONT_Z: FRONT.toFixed(2),
      TURF_DEPTH: ({ grass: '.75', sand: '.7', snow: '1.5', ash: '.6', dust: '.8', icing: '1.6', leaves: '.8', grid: '.5' })[kind],
      TURF_DRIP: ({ grass: '.9', sand: '.7', snow: '1.1', ash: '.8', dust: '.7', icing: '2.4', leaves: '.9', grid: '.0' })[kind],
      TURF_ROUGH: ({ grass: '.9', sand: '.95', snow: '.62', ash: '.95', dust: '.95', icing: '.32', leaves: '.9', grid: '.3' })[kind],
    };
    if (quality > 0) m.defines.STONES = 1;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vNW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz; vNW=normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uFogTint;\n${FIELD}`)
        .replace('#include <color_fragment>', SPLIT[part])
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
        .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(nW,0.)).xyz);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=em;');
    };
    m.customProgramCacheKey = () => `ground-${part}-${quality > 0}`;
    return m;
  }

  /** Works out how deep each point was before the match started, which decides turf, layers and the back wall. */
  private bakeOriginal(o: Terrain): void {
    const { nx, ny } = o, d = this.data, f = o.field;
    const depth = new Float32Array(nx * ny).fill(-1);
    for (let ix = 0; ix < nx; ix++) {
      let run = -1;
      for (let iy = ny - 1; iy >= 0; iy--) {
        const i = iy * nx + ix, v = f[i];
        if (v > ISO) {
          if (run < 0) run = Math.min(CELL, (v - ISO) / SDF_SCALE); else run += CELL;
          depth[i] = run;
        } else run = -1;
      }
    }
    // Let air next to walls and ceilings borrow the depth of the rock beside it, so filtering does not paint grass on cliffs.
    let cur = depth;
    for (let pass = 0; pass < 3; pass++) {
      const next = cur.slice();
      for (let iy = 1; iy < ny - 1; iy++) for (let ix = 1; ix < nx - 1; ix++) {
        const i = iy * nx + ix;
        if (cur[i] >= 0) continue;
        if (cur[i - nx] >= 0) { next[i] = 0; continue; }
        let s = 0, n = 0;
        for (const k of [i - 1, i + 1, i + nx]) if (cur[k] >= 0) { s += cur[k]; n++; }
        if (n) next[i] = s / n;
      }
      cur = next;
    }
    for (let i = 0; i < nx * ny; i++) {
      d[i * 4 + 2] = Math.min(255, Math.max(0, cur[i]) * 4);
      d[i * 4 + 3] = 0;
      this.mdata[i * 4 + 3] = f[i];
    }
  }

  /** Blurs material ids into smooth coverage, counting solid ground only. */
  private bakeMat(x0: number, y0: number, x1: number, y1: number): void {
    const { nx, ny, field: f, mat } = this.t, m = this.mdata;
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(nx - 1, x1 + 2); y1 = Math.min(ny - 1, y1 + 2);
    for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
      let n = 0, rock = 0, s = 0, b = 0;
      for (let ky = Math.max(0, iy - 2); ky <= iy + 2 && ky < ny; ky++) for (let kx = Math.max(0, ix - 2); kx <= ix + 2 && kx < nx; kx++) {
        const i = ky * nx + kx;
        if (f[i] < 100) continue;
        n++;
        switch (mat[i]) { case 1: rock++; break; case 3: s--; break; case 8: s++; break; case 6: b--; break; case 2: case 4: case 5: case 7: case 9: b++; break; }
      }
      const k = (iy * nx + ix) * 4;
      if (n) { m[k] = (rock / n) * 255; m[k + 1] = 128 + (s / n) * 127; m[k + 2] = 128 + (b / n) * 127; } else { m[k] = 0; m[k + 1] = m[k + 2] = 128; }
    }
  }
  /**
   * Opens the far end of the slab behind a hole. The opening is the whole hole, however many shots it took, pulled in
   * by a fixed margin, so there is always a clean rim of crater wall around it.
   */
  private cutBack(x0: number, y0: number, x1: number, y1: number): void {
    const { nx, ny, field: f } = this.t, m = this.mdata, R = 4;
    x0 = Math.max(0, x0 - R); y0 = Math.max(0, y0 - R); x1 = Math.min(nx - 1, x1 + R); y1 = Math.min(ny - 1, y1 + R);
    for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
      const i = iy * nx + ix, k = i * 4 + 3;
      if (f[i] >= ISO || m[k] < 90) continue;
      let d = 2.2;
      for (let q = 0; q < RING.length; q += 3) {
        const jx = ix + RING[q], jy = iy + RING[q + 1];
        if (jx < 0 || jy < 0 || jx >= nx || jy >= ny) continue;
        const v = f[jy * nx + jx];
        if (v > ISO) { const e = RING[q + 2] - (v - ISO) / SDF_SCALE; if (e < d) d = e; }
      }
      const v = ISO + (MARGIN - d) * SDF_SCALE;
      if (v < m[k]) m[k] = Math.max(0, v);
    }
  }

  /** Burns the ground around an explosion. */
  scorch(x: number, y: number, r: number, amount: number, hot: number): void {
    const { nx, ny } = this.t, d = this.data, R = r * 1.45 + 1.4;
    const x0 = Math.max(0, Math.floor((x - R) * INV_CELL)), x1 = Math.min(nx - 1, Math.ceil((x + R) * INV_CELL));
    const y0 = Math.max(0, Math.floor((y - R) * INV_CELL)), y1 = Math.min(ny - 1, Math.ceil((y + R) * INV_CELL));
    for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
      const dx = ix * CELL - x, dy = iy * CELL - y, k = 1 - Math.max(0, Math.hypot(dx, dy) - r) / (R - r);
      if (k <= 0) continue;
      const i = (iy * nx + ix) * 4 + 3;
      d[i] = Math.min(235, Math.max(d[i], k * amount * 255));
    }
    this.texDirty = true;
    if (hot > 0) {
      let slot = this.heat[0];
      for (const h of this.heat) if (h.v.w < slot.v.w) slot = h;
      slot.v.set(x, y, r, hot);
    }
  }

  /** Switches to a completely new battlefield of the same size is not assumed: callers build a new view instead. */
  sync(all = false): void {
    const t = this.t;
    const rects = all ? [[0, 0, t.nx - 1, t.ny - 1]] : t.dirty.slice();
    if (rects.length) {
      for (const [x0, y0, x1, y1] of rects) {
        for (let iy = y0; iy <= y1; iy++) {
          let i = iy * t.nx + x0, k = i * 4;
          for (let ix = x0; ix <= x1; ix++, i++, k += 4) { this.data[k] = t.field[i]; this.data[k + 1] = t.mat[i]; }
        }
        this.bakeMat(x0, y0, x1, y1);
        const a = Math.max(0, Math.floor((x0 - 1) / N)), b = Math.min(this.cols - 1, Math.floor((x1 + 1) / N));
        const c = Math.max(0, Math.floor((y0 - 1) / N)), e = Math.min(this.rows - 1, Math.floor((y1 + 1) / N));
        for (let y = c; y <= e; y++) for (let x = a; x <= b; x++) this.chunks[y * this.cols + x].dirty = true;
      }
      t.dirty.length = 0;
      this.texDirty = true;
    }
    if (!all) for (const [x0, y0, x1, y1] of rects) this.cutBack(x0, y0, x1, y1);
    t.cuts.length = 0;
    // Girders and dirt fill the back in again where they land.
    for (const [x0, y0, x1, y1] of all ? [] : rects) for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) { const i = iy * t.nx + ix; if (t.field[i] > this.mdata[i * 4 + 3] && t.mat[i] === 6) this.mdata[i * 4 + 3] = t.field[i]; }
    for (const c of this.chunks) if (c.dirty) this.rebuild(c);
    if (this.texDirty) { this.tex.needsUpdate = true; this.mtex.needsUpdate = true; this.texDirty = false; }
  }

  update(dt: number, time: number): void {
    this.uniforms.uTime.value = time;
    for (const h of this.heat) if (h.v.w > 0) h.v.w = Math.max(0, h.v.w - dt * 0.42);
  }

  private rebuild(c: Chunk): void {
    c.dirty = false;
    const t = this.t, f = t.field, nx = t.nx, P = this.pos, Q = this.nor, I = this.idx;
    let v = 0, n = 0;
    const x0 = c.cx * N, y0 = c.cy * N, x1 = Math.min(x0 + N, t.nx - 1), y1 = Math.min(y0 + N, t.ny - 1);
    const g = { x: 0, y: 0 };
    const ex = [0, 0], ey = [0, 0];
    for (let iy = y0; iy < y1; iy++) for (let ix = x0; ix < x1; ix++) {
      const i = iy * nx + ix, a = f[i], b = f[i + 1], d = f[i + nx], e = f[i + nx + 1];
      const code = (a > ISO ? 1 : 0) | (b > ISO ? 2 : 0) | (e > ISO ? 4 : 0) | (d > ISO ? 8 : 0);
      if (code === 0 || code === 15) continue;
      let segs = SEGS[code];
      if ((code === 5 || code === 10) && (a + b + d + e) / 4 <= ISO) segs = code === 5 ? [3, 0, 1, 2] : [0, 1, 2, 3];
      for (let s = 0; s < segs.length; s += 2) {
        for (let q = 0; q < 2; q++) {
          const edge = segs[s + q];
          let px: number, py: number;
          if (edge === 0) { px = ix + (ISO - a) / (b - a); py = iy; }
          else if (edge === 1) { px = ix + 1; py = iy + (ISO - b) / (e - b); }
          else if (edge === 2) { px = ix + (ISO - d) / (e - d); py = iy + 1; }
          else { px = ix; py = iy + (ISO - a) / (d - a); }
          ex[q] = px * CELL; ey[q] = py * CELL;
        }
        const base = v;
        for (let q = 0; q < 2; q++) {
          t.normal(ex[q], ey[q], g);
          for (let z = 0; z < 2; z++) {
            const k = v * 3;
            P[k] = ex[q]; P[k + 1] = ey[q]; P[k + 2] = z ? BACK : FRONT;
            Q[k] = g.x; Q[k + 1] = g.y; Q[k + 2] = 0;
            v++;
          }
        }
        // Wind so that the outside of the ground is the front of the face.
        const dx = ex[1] - ex[0], dy = ey[1] - ey[0];
        const out = dy * Q[base * 3] - dx * Q[base * 3 + 1];
        if (out < 0) { I[n++] = base; I[n++] = base + 2; I[n++] = base + 1; I[n++] = base + 2; I[n++] = base + 3; I[n++] = base + 1; }
        else { I[n++] = base; I[n++] = base + 1; I[n++] = base + 2; I[n++] = base + 2; I[n++] = base + 1; I[n++] = base + 3; }
      }
    }
    c.mesh.visible = n > 0;
    if (n === 0) return;
    if (v > c.cap || !c.geo.index) {
      c.geo.dispose();
      c.cap = Math.ceil(v * 1.3) + 32;
      c.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.cap * 3), 3));
      c.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(c.cap * 3), 3));
      c.geo.setIndex(new THREE.BufferAttribute(new Uint16Array(c.cap * 2), 1));
    }
    const p = c.geo.attributes.position as THREE.BufferAttribute, q = c.geo.attributes.normal as THREE.BufferAttribute, ix = c.geo.index!;
    (p.array as Float32Array).set(P.subarray(0, v * 3)); (q.array as Float32Array).set(Q.subarray(0, v * 3)); (ix.array as Uint16Array).set(I.subarray(0, n));
    p.needsUpdate = q.needsUpdate = ix.needsUpdate = true;
    c.geo.setDrawRange(0, n);
  }

  dispose(): void {
    this.tex.dispose();
    this.mtex.dispose();
    this.group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  }
}
