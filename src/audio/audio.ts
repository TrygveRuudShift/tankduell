/**
 * Sound front desk. The rest of the game only talks to `audio`: buttons, events from the simulation, what a critter
 * says, and which song fits. Everything is made on the device; see synth.ts, sfx.ts and band.ts.
 */
import { CRITTER } from '../data/critters.ts';
import type { Options } from '../game/progress.ts';
import type { Ev, Tank } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import type { Mix } from './band.ts';
import type { FromWorker } from './worker.ts';

interface Loop { src: AudioBufferSourceNode | null; g: GainNode; pan: StereoPannerNode; idle: number }
interface Track { name: string; out: GainNode; stems: Record<'bed' | 'beat' | 'tune', GainNode>; src: AudioBufferSourceNode[] }
type Opt = { g?: number; pan?: number; rate?: number; vary?: number; at?: number };
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);

/** The sound of pulling the trigger. Weapons that are not listed use a plain cannon. */
const SHOT: Record<string, string> = {
  big: 'bigcannon', nuke: 'bigcannon', moose: 'mortar', roller: 'mortar', bounce: 'mortar', golf: 'mortar', tri: 'cannon', dart: 'dart', cluster: 'mortar', drill: 'drillgun', nade: 'toss', timebomb: 'toss', mines: 'toss', gift: 'toss', hive: 'toss', boomer: 'toss', snow: 'toss', mud: 'toss', pinata: 'toss',
  homing: 'launch', firework: 'whistleUp', ghost: 'ghost', glove: 'spring', plunger: 'thwup', napalm: 'firegun', frost: 'icegun', acid: 'acidgun', tesla: 'zapgun', leech: 'blood', volcano: 'mortar', shotgun: 'shotgun', laser: 'laser', saw: 'drillgun', strike: 'radio', meteor: 'radio', piano: 'whistleUp', orbital: 'radio', ufo: 'radio', hole: 'mortar', chick: 'chicken', twister: 'gust', disco: 'toss', quake: 'stamp',
  pineapple: 'mortar', flood: 'flood', shield: '', repair: '', jet: '', girder: '', warp: '', portal: '', gust: 'gust', sentry: 'toss', swap: 'portal', e_bolt: 'zapgun', e_mortar: 'mortar', e_fire: 'firegun', e_ice: 'icegun', e_rock: 'mortar', e_ink: 'acidgun', e_plasma: 'laser', e_volley: 'launch', e_bombs: 'toss',
};
const BOOM: Record<string, string> = { acid: 'acidboom', blood: 'blood', candy: 'candyboom', feather: 'feather', fire: 'fireboom', fizz: 'fizz', frost: 'iceboom', ghost: 'ghostboom', honey: 'honey', laser: 'laserboom', nuke: 'nuke', party: 'party', pellet: 'knock', piano: 'piano', plop: 'plop', pop: 'poof', punch: 'punch', spark: 'spark', stone: 'stone', tank: 'tank', void: 'voidboom', zap: 'zapboom' };
/** Events that map straight to one sound: [sound, volume]. */
const EV: Record<string, [string, number]> = {
  acorn: ['pop', 0.6], armed: ['armed', 0.8], beamWarn: ['siren', 0.7], boing: ['boing', 0.9], build: ['build', 0.9], buzz: ['bee', 0.8], cluck: ['cluck', 0.6], contested: ['no', 0.5], crateLost: ['splash', 0.6], crumble: ['crumble', 0.8], deploy: ['build', 0.7], dig: ['crumble', 0.7], drop: ['whiff', 0.5], erupt: ['erupt', 0.9], fizzle: ['fizz', 0.8], freed: ['fanfare', 0.6], hopc: ['cluck', 0.5], kickoff: ['jingleBell', 0.9], portalGone: ['fizz', 0.6], quake: ['quake', 0.9], rumble: ['quake', 0.5], shadow: ['incoming', 0.7], spit: ['acidgun', 0.6], sting: ['bee', 0.9], summon: ['portal', 0.8], tentacle: ['tentacle', 0.9], zone: ['jingleBell', 0.7],
  abduct: ['ufo', 0.9], beep: ['beep', 0.8], bumper: ['bumper', 0.9], disco: ['disco', 0.9], drown: ['splash', 1], escaped: ['pick', 0.8], holeOpen: ['hole', 0.9], jump: ['jump', 0.8], land: ['land', 0.6], lie: ['groan', 0.5], lock: ['armed', 0.8], respawn: ['warp', 0.7], saved: ['chute', 0.9], sentry: ['armed', 0.7], twist: ['twister', 0.8], weak: ['armed', 0.6], freeze: ['chill', 1], chill: ['chill', 0.8], hop: ['boing', 0.6], jetOn: ['launch', 0.6], penalty: ['groan', 0.8], poison: ['sizzle', 0.6], shield: ['shield', 1], skip: ['back', 0.7], timeout: ['no', 0.8],
  ring: ['slide', 0.6], warp: ['warp', 1], portal: ['portal', 0.6], portalOpen: ['portal', 0.9], mend: ['mend', 0.8], heal: ['heal', 0.7], shieldHit: ['shieldHit', 0.9], ult: ['ult', 1], buff: ['ultReady', 0.8], gift: ['gift', 0.9], propHurt: ['clank', 0.5], stomp: ['stomp', 1], shove: ['punch', 0.4], stamp: ['stamp', 1], broke: ['broke', 0.9], mud: ['mud', 0.9], gust: ['gust', 1], plane: ['plane', 0.9],
  acornGot: ['acorn', 1], acornStolen: ['no', 0.8], goal: ['horn', 1], hold: ['hold', 0.6], holed: ['holed', 1], promote: ['promote', 0.8], objective: ['star', 0.9], cleared: ['fanfare', 0.8], perk: ['perk', 0.8], drafted: ['lock', 0.7], flood: ['flood', 0.9], frenzy: ['ultReady', 1], meteors: ['siren', 0.7], newmap: ['warp', 0.5], overtime: ['wave', 0.8], reveal: ['ultReady', 0.7], shuffled: ['party', 0.7], sudden: ['wave', 0.9],
};
/** What you hear in the background of each world: sounds and how often, in seconds. */
const AMBIENT: Record<string, [string[], number]> = { meadow: [['bird1', 'bird2'], 6], autumn: [['bird2', 'bird1'], 9], canyon: [['hawk', 'cricket', 'cricket'], 8], fjord: [['gull'], 10], cinder: [['blub'], 3.5], lunar: [['radio'], 9], candy: [['twinkle'], 8], neon: [['honk', 'honk', 'cricket'], 11] };
/** How loud chords, drums and tune are in each situation. */
const MOOD = { menu: [1, 0.9, 1], calm: [1, 0.85, 0.8], fly: [0.75, 0.55, 0.12], hurry: [1, 1.15, 0.7], foe: [1, 0.8, 0.5], over: [0.7, 0.3, 0.3] } as const;
/** First and second formant of a, e, i, o, u. */
const VOWEL: Record<string, [number, number]> = { a: [820, 1250], e: [520, 1850], i: [320, 2350], o: [470, 860], u: [340, 720], y: [320, 2100], æ: [700, 1600], ø: [420, 1450], å: [500, 900] };

class Audio {
  private c: AudioContext | null = null;
  private worker: Worker | null = null;
  private main!: GainNode; private sfx!: GainNode; private mus!: GainNode; private duckG!: GainNode; private vox!: GainNode; private soft!: BiquadFilterNode;
  private bank = new Map<string, AudioBuffer>();
  private songs = new Map<string, Record<'bed' | 'beat' | 'tune', AudioBuffer>>();
  private asked = new Set<string>();
  private want: string | null = null;
  private track: Track | null = null;
  private vol = { sfx: 0.8, music: 0.55, voice: 0.7 };
  private lastAt = new Map<string, number>();
  private live = 0;
  private loops = new Map<string, Loop>();
  private whistles: { o: OscillatorNode; g: GainNode; p: StereoPannerNode; id: number }[] = [];
  private hum: { o: OscillatorNode; g: GainNode } | null = null;
  /** Who sits in which slot, for the voices. */
  private critters: string[] = [];
  private x = 0; private wide = 100; private amb = 4; private mood: keyof typeof MOOD = 'menu'; private dull = false; private ready = -1;

  /** Browsers only allow sound after a tap or a key press. Safe to call every time. */
  unlock(): void {
    if (this.c) { if (this.c.state !== 'running' && !document.hidden) void this.c.resume().catch(() => {}); return; }
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    let c: AudioContext; try { c = new C({ latencyHint: 'interactive' }); } catch { return; }
    this.c = c;
    const g = (to: AudioNode, v = 1): GainNode => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -13; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2; comp.connect(c.destination);
    this.main = g(comp, 0.95); this.sfx = g(this.main); this.vox = g(this.main);
    this.soft = c.createBiquadFilter(); this.soft.type = 'lowpass'; this.soft.frequency.value = 18000; this.soft.Q.value = 0.3;
    this.duckG = g(this.main); this.soft.connect(this.duckG); this.mus = g(this.soft);
    this.apply(0.01);
    void c.resume().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.hidden) void c.suspend().catch(() => {}); else void c.resume().catch(() => {}); });
    // Everything is computed in a worker. Where workers are not allowed, small pieces run between frames instead.
    try { this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); this.worker.onmessage = (e: MessageEvent<FromWorker>) => this.take(e.data); this.worker.onerror = e => { e.preventDefault?.(); this.worker = null; void this.inline(); }; this.worker.postMessage(''); } catch { this.worker = null; void this.inline(); }
    const w = this.want; this.want = null; this.music(w);
  }
  private async inline(): Promise<void> {
    const [{ ORDER, make }, band] = await Promise.all([import('./sfx.ts'), import('./band.ts')]), idle = (): Promise<void> => new Promise(r => setTimeout(r, 24));
    this.compose = n => { void idle().then(() => this.take({ k: 'song', name: n, mix: band.play(n) })); };
    for (const n of ORDER) { if (!this.bank.has(n)) this.take({ k: 'sfx', name: n, data: make(n) }); await idle(); }
    for (const n of this.asked) if (!this.songs.has(n)) this.compose(n);
  }
  private compose: (name: string) => void = n => this.worker?.postMessage(n);
  private take(m: FromWorker): void {
    const c = this.c!, buf = (d: Float32Array<ArrayBuffer>[], rate: number): AudioBuffer => { const b = c.createBuffer(d.length, d[0].length, rate); d.forEach((x, i) => b.copyToChannel(x, i)); return b; };
    if (m.k === 'sfx') { this.bank.set(m.name, buf([m.data], 32000)); return; }
    const x: Mix = m.mix; this.songs.set(m.name, { bed: buf(x.bed, x.rate), beat: buf(x.beat, x.rate), tune: buf(x.tune, x.rate) });
    if (this.want === m.name) this.begin(m.name);
  }
  private apply(t = 0.12): void {
    if (!this.c) return; const now = this.c.currentTime, v = this.vol;
    this.sfx.gain.setTargetAtTime(v.sfx * v.sfx * 1.25, now, t); this.mus.gain.setTargetAtTime(v.music * v.music * 1.7, now, t); this.vox.gain.setTargetAtTime(v.voice * v.voice * 1.2, now, t);
  }
  levels(o: Options): void { this.vol = { sfx: o.sfx, music: o.music, voice: o.voice }; this.apply(); }

  // ------------------------------------------------------------ one-shots
  private play(name: string, o: Opt = {}): void {
    const c = this.c, b = this.bank.get(name); if (!c || !b || c.state !== 'running' || this.live > 30) return;
    const now = c.currentTime, last = this.lastAt.get(name) ?? -1; if (now - last < 0.028) return;
    const g = (o.g ?? 1) * (now - last < 0.12 ? 0.62 : 1); if (g < 0.012) return;
    this.lastAt.set(name, now);
    const s = c.createBufferSource(), n = c.createGain(), v = o.vary ?? 0.05; s.buffer = b; s.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * v); n.gain.value = g; s.connect(n);
    if (o.pan) { const p = c.createStereoPanner(); p.pan.value = clamp(o.pan, -0.85, 0.85); n.connect(p); p.connect(this.sfx); } else n.connect(this.sfx);
    this.live++; s.onended = () => { this.live--; n.disconnect(); };
    s.start(now + (o.at ?? 0));
  }
  ui(name: string): void { this.unlock(); if (['win', 'lose', 'draw', 'fanfare'].includes(name)) this.duck(0.15, name === 'draw' ? 1.2 : 2.4); this.play(name, { vary: name === 'tick' || name === 'tap' ? 0.06 : 0 }); }
  /** Where something is on the screen, as left-right and distance. */
  private place(x: number): { pan: number; far: number } { const u = (x - this.x) / (this.wide / 2 || 1), over = Math.max(0, Math.abs(u) - 1); return { pan: clamp(u * 0.62, -0.8, 0.8), far: 1 / (1 + over * over * 0.5) }; }
  private at(name: string, x: number, o: Opt = {}): void { const p = this.place(x); this.play(name, { ...o, pan: (o.pan ?? 0) + p.pan, g: (o.g ?? 1) * p.far }); }
  /** Music steps back for a moment. */
  private duck(to: number, sec: number): void { if (!this.c) return; const g = this.duckG.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.03); g.setTargetAtTime(1, t + sec, 0.45); }

  events(ev: readonly Ev[], w: World, x: number, width: number): void {
    this.x = x; this.wide = width; this.critters = w.s.players.map(p => p.critter);
    if (!this.c) return;
    for (const e of ev) {
      const E = e as Ev & Record<string, any>, t: Tank | undefined = E.id !== undefined ? w.tank(E.id) : undefined, ex: number = E.x ?? t?.x ?? x;
      switch (e.e) {
        case 'boom': {
          const r = Math.max(1, E.r), n = E.fx === 'std' || E.fx === 'big' || !BOOM[E.fx] ? (r < 4.6 ? 'boomS' : r < 8.5 ? 'boomM' : 'boomL') : BOOM[E.fx], g = clamp(0.45 + r * 0.07, 0.4, 1.05);
          this.at(n, ex, { g: E.fx === 'pellet' ? 0.35 : g, rate: clamp(1.14 - r * 0.018, 0.82, 1.2), vary: 0.07 });
          if (r > 8.5 && n !== 'boomL' && n !== 'nuke') this.at('boomM', ex, { g: 0.6 });
          if (r > 5) this.duck(r > 9 ? 0.35 : 0.6, r > 9 ? 0.7 : 0.3);
          break;
        }
        case 'shot': { const n = SHOT[E.w] ?? (E.w.startsWith('u_') ? '' : 'cannon'); if (n) this.at(n, ex, { g: 0.55 + clamp((E.p ?? 60) / 100) * 0.4, vary: 0.05 }); break; }
        case 'ray': this.at(E.c === 'laser' ? 'laser' : E.c === 'pellet' ? '' : 'tick', E.x0, { g: 0.7 }); break;
        case 'zap': this.at('zapboom', E.x1, { g: 0.7, vary: 0.12 }); break;
        case 'bounce': this.at(/snow|chick|pinata|mud/.test(E.k) ? 'thud' : /nade|mine|roller|timebomb/.test(E.k) ? 'clank' : 'bounce', ex, { g: clamp(E.v / 26, 0.12, 0.8), vary: 0.12 }); break;
        case 'knock': this.at(E.k === 'ball' ? 'bounce' : /barrel|gen|oil|sentry/.test(E.k) ? 'clank' : 'knock', ex, { g: clamp(E.v / 26, 0.12, 0.8), vary: 0.12, rate: E.k === 'ball' ? 0.7 : 1 }); break;
        case 'thud': this.at('thud', ex, { g: clamp(E.v / 30, 0.15, 1) }); break;
        case 'burst': this.at(E.k === 'pinata' ? 'party' : 'pop', ex, { g: 0.7 }); break;
        case 'splash': this.at('splash', ex, { g: clamp(E.v / 22, 0.2, 1), rate: clamp(1.25 - E.v / 60, 0.8, 1.2) }); break;
        case 'incoming': this.at(E.k === 'meteor' ? 'meteor' : 'incoming', ex, { g: 0.7, vary: 0.1 }); break;
        case 'crate': this.at('crate', ex, { g: 0.5 }); break;
        case 'pick': this.at(E.v === 'coin' ? 'coin' : E.v === 'hp' ? 'heal' : 'pick', ex, { g: 0.85, vary: 0.02 }); break;
        case 'hurt': { if (E.crit) this.at('crit', ex, { g: 0.8 }); if (E.kind === 'burn') this.at('sizzle', ex, { g: 0.35 }); if (t && E.dmg >= 4 && !t.dead) this.yelp(t, clamp(E.dmg / 40), false); break; }
        case 'ko': { this.at('slide', ex, { g: 0.7, vary: 0 }); if (t) this.yelp(t, 1, true); this.duck(0.4, 0.9); break; }
        case 'die': if (t && t.slot < 0) this.at('tank', ex, { g: 0.6 }); break;
        case 'turn': { const mine = e.slot >= 0 && !w.s.players[e.slot]?.ai; this.play(mine ? 'turn' : 'turnFoe', { g: 0.8, vary: 0 }); break; }
        case 'wave': if (!E.say) this.play('wave', { g: 0.8, vary: 0 }); break;
        case 'bossTell': this.at(E.k === 'burrow' || E.k === 'slam' ? 'quake' : E.k === 'summon' ? 'portal' : 'siren', ex, { g: 0.7 }); break;
        case 'over': if (!w.coop) { this.play(e.winner >= 0 ? 'crowd' : 'groan', { at: 0.5, g: 0.7, vary: 0 }); } break;
        case 'goal': this.play('horn', { g: 0.9, vary: 0 }); this.play('crowd', { at: 0.25, vary: 0 }); break;
        case 'holed': this.at('holed', ex, { vary: 0 }); if (E.strokes < E.par) this.play('crowd', { at: 0.5, g: 0.7 }); break;
        default: { const q = EV[e.e]; if (q) this.at(q[0], ex, { g: q[1] }); }
      }
    }
  }

  // ------------------------------------------------------------ music
  music(name: string | null): void {
    if (this.want === name) return;
    this.want = name;
    if (!this.c) return;
    if (!name) { this.end(0.7); return; }
    if (this.songs.has(name)) this.begin(name); else { this.end(1.2); if (!this.asked.has(name)) { this.asked.add(name); this.compose(name); } }
  }
  private end(sec: number): void { const t = this.track, c = this.c!; if (!t) return; this.track = null; t.out.gain.setTargetAtTime(0, c.currentTime, sec / 3); for (const s of t.src) s.stop(c.currentTime + sec * 1.6); t.src[0].onended = () => { t.out.disconnect(); if (this.songs.size > 2) for (const k of this.songs.keys()) if (k !== this.want && k !== 'menu') { this.songs.delete(k); this.asked.delete(k); break; } }; }
  private begin(name: string): void {
    if (this.track?.name === name) return;
    this.end(1);
    const c = this.c!, song = this.songs.get(name)!, out = c.createGain(), t = c.currentTime + 0.05; out.gain.value = 0; out.gain.setTargetAtTime(1, t, 0.25); out.connect(this.mus);
    const stems = {} as Track['stems'], src: AudioBufferSourceNode[] = [], m = MOOD[this.mood];
    (['bed', 'beat', 'tune'] as const).forEach((k, i) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = song[k]; s.loop = true; g.gain.value = m[i]; s.connect(g); g.connect(out); s.start(t); stems[k] = g; src.push(s); });
    this.track = { name, out, stems, src };
  }

  // ------------------------------------------------------------ things that go on for a while
  private loop(key: string, name: string, vol: number, rate = 1, pan = 0): void {
    const c = this.c!, b = this.bank.get(name); if (!b) return;
    let l = this.loops.get(key);
    if (!l) { if (vol <= 0) return; const g = c.createGain(), p = c.createStereoPanner(); g.gain.value = 0; g.connect(p); p.connect(this.sfx); this.loops.set(key, l = { src: null, g, pan: p, idle: 0 }); }
    const t = c.currentTime;
    if (vol > 0 && !l.src) { l.src = c.createBufferSource(); l.src.buffer = b; l.src.loop = true; l.src.connect(l.g); l.src.start(t, Math.random() * b.duration); }
    if (vol > 0) l.idle = t; else if (l.src && t - l.idle > 0.8) { l.src.stop(); l.src.disconnect(); l.src = null; }
    if (!l.src) return;
    l.g.gain.setTargetAtTime(vol, t, 0.05); l.src.playbackRate.setTargetAtTime(rate, t, 0.08); l.pan.pan.setTargetAtTime(pan, t, 0.08);
  }
  /** A rising tone while the fire button is held. */
  charge(v: number): void {
    const c = this.c; if (!c) return; const t = c.currentTime;
    if (v > 0 && !this.hum) { const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 1100; g.gain.value = 0; o.connect(f); f.connect(g); g.connect(this.sfx); o.start(); this.hum = { o, g }; }
    if (!this.hum) return;
    if (v > 0) { this.hum.o.frequency.setTargetAtTime(110 + v * v * 330, t, 0.02); this.hum.g.gain.setTargetAtTime(0.05 + v * 0.07, t, 0.02); }
    else { this.hum.g.gain.setTargetAtTime(0, t, 0.02); this.hum.o.stop(t + 0.15); this.hum = null; }
  }

  frame(dt: number, w: World | null): void {
    const c = this.c; if (!c || c.state !== 'running') return;
    const t = c.currentTime, s = w?.s;
    // Which mood fits right now?
    let mood: keyof typeof MOOD = 'menu';
    if (s) { const flying = s.phase === 'act' && (s.shells.length > 0 || s.queue.length > 0), who = w!.controller(); mood = s.phase === 'over' ? 'over' : flying || s.phase === 'settle' ? 'fly' : s.phase === 'aim' && s.timer >= 0 && s.timer < 480 ? 'hurry' : who < 0 ? 'foe' : 'calm'; }
    if (mood !== this.mood) { this.mood = mood; const m = MOOD[mood], k = this.track?.stems; if (k) { k.bed.gain.setTargetAtTime(m[0], t, 0.35); k.beat.gain.setTargetAtTime(m[1], t, 0.35); k.tune.gain.setTargetAtTime(m[2], t, mood === 'fly' ? 0.18 : 0.5); } }
    const fast = s && (s.flags.sudden || s.m.frenzy) && this.want !== 'menu' ? 1.055 : 1; for (const q of this.track?.src ?? []) if (Math.abs(q.playbackRate.value - fast) > 0.001) q.playbackRate.setTargetAtTime(fast, t, 0.6);
    // Engines, jets, saws, fire and wind.
    const drive = s?.tanks.find(k => !k.dead && k.mv !== 0 && k.fuel > 0 && k.y > -20), jet = s?.tanks.find(k => !k.dead && k.jet > 0 && k.thr), sh = s?.shells ?? [], by = (k: string): (typeof sh)[number] | undefined => sh.find(q => q.k === k), pan = (o?: { x: number }): number => (o ? this.place(o.x).pan : 0), far = (o?: { x: number }): number => (o ? this.place(o.x).far : 0);
    this.loop('engine', 'engine', drive ? 0.3 * far(drive) : 0, drive ? 0.9 + Math.min(1, Math.hypot(drive.vx, drive.vy) / 14) * 0.7 : 0.8, pan(drive));
    this.loop('jet', 'jet', jet ? 0.55 : 0, 1, pan(jet));
    for (const [k, n, v] of [['saw', 'saw', 0.4], ['drill', 'drill', 0.4], ['hive', 'bees', 0.4], ['bee', 'bees', 0.35], ['roller', 'roll', 0.5], ['snow', 'roll', 0.5], ['orbital', 'beam', 0.5]] as const) { const q = by(k); this.loop(k, n, q ? v * far(q) : 0, 1, pan(q)); }
    const fl = s?.flames ?? []; this.loop('fire', 'fire', fl.length ? Math.min(0.5, 0.1 + fl.length * 0.03) : 0, 1, pan(fl[0]));
    this.loop('wind', 'wind', s ? 0.05 + Math.min(1, Math.abs(s.wind) / 12) * 0.2 : 0, 0.9 + Math.min(1, Math.abs(s?.wind ?? 0) / 12) * 0.4);
    // Shells whistle: high on the way up, falling on the way down.
    const fly = sh.filter(q => q.age > 6 && q.st === 0 && Math.hypot(q.vx, q.vy) > 12 && !/ghost|chick|saw|drill|roller|snow|orbital|hole|ufo/.test(q.k)).slice(0, 3);
    for (const q of fly) { let v = this.whistles.find(k => k.id === q.id); if (!v) { const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); g.gain.value = 0; o.connect(g); g.connect(p); p.connect(this.sfx); o.frequency.value = 900; o.start(); this.whistles.push(v = { o, g, p, id: q.id }); } v.o.frequency.setTargetAtTime(clamp(980 + q.vy * 15, 260, 2100), t, 0.05); v.g.gain.setTargetAtTime((q.vy < 0 ? 0.035 + clamp(-q.vy / 60) * 0.05 : 0.016) * far(q), t, 0.06); v.p.pan.setTargetAtTime(pan(q), t, 0.06); }
    this.whistles = this.whistles.filter(v => { if (fly.some(q => q.id === v.id)) return true; v.g.gain.setTargetAtTime(0, t, 0.012); v.o.stop(t + 0.1); return false; });
    // A special move that has just filled up.
    if (s) { const n = s.players.filter(p => !p.ai && p.ult >= 100).length; if (n > this.ready && this.ready >= 0) this.play('ultReady', { g: 0.8, vary: 0 }); this.ready = n; } else this.ready = -1;
    // Birds, gulls and passing cars.
    if (s && (this.amb -= dt) < 0) { const a = AMBIENT[s.cfg.map.theme]; if (a) { this.amb = a[1] * (0.5 + Math.random()); if (this.mood !== 'fly') this.play(a[0][Math.floor(Math.random() * a[0].length)], { pan: Math.random() * 1.6 - 0.8, vary: 0.12, g: 0.5 + Math.random() * 0.5 }); } }
  }
  /** Muffles the music while a menu is open on top of a match. */
  muffle(on: boolean): void { if (on === this.dull || !this.c) return; this.dull = on; this.soft.frequency.setTargetAtTime(on ? 620 : 18000, this.c.currentTime, on ? 0.08 : 0.2); }

  // ------------------------------------------------------------ voices
  /** One stretch of critter babble. Each syllable is [vowel, pitch, length, gap]. */
  private speak(hz: number, size: number, syl: [string, number, number, number][], o: { g?: number; pan?: number; rough?: number; wave?: OscillatorType } = {}): void {
    const c = this.c; if (!c || c.state !== 'running' || !syl.length) return;
    const osc = c.createOscillator(), env = c.createGain(), f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(), lo = c.createBiquadFilter(), g2 = c.createGain(), g3 = c.createGain(), out = c.createGain(), pan = c.createStereoPanner();
    osc.type = o.wave ?? 'sawtooth'; f1.type = f2.type = 'bandpass'; f1.Q.value = 5; f2.Q.value = 7; lo.type = 'lowpass'; lo.frequency.value = hz * 1.6; g2.gain.value = 0.7; g3.gain.value = 0.35; env.gain.value = 0; out.gain.value = (o.g ?? 1) * 1.1; pan.pan.value = o.pan ?? 0;
    osc.connect(f1); osc.connect(f2); osc.connect(lo); f1.connect(env); f2.connect(g2); g2.connect(env); lo.connect(g3); g3.connect(env); env.connect(out); out.connect(pan); pan.connect(this.vox);
    let mod: OscillatorNode | null = null; if (o.rough) { mod = c.createOscillator(); const d = c.createGain(), am = c.createGain(); mod.type = 'square'; mod.frequency.value = o.rough; d.gain.value = 0.4; am.gain.value = 0.6; mod.connect(d); d.connect(am.gain); env.disconnect(); env.connect(am); am.connect(out); mod.start(); }
    let t = c.currentTime + 0.02;
    for (const [v, p, d, gap] of syl) { const F = VOWEL[v] ?? VOWEL.a, h = hz * p; osc.frequency.setValueAtTime(h * 0.94, t); osc.frequency.linearRampToValueAtTime(h * 1.05, t + d * 0.35); osc.frequency.linearRampToValueAtTime(h * 0.92, t + d); f1.frequency.setTargetAtTime(F[0] * size, t, 0.014); f2.frequency.setTargetAtTime(F[1] * size, t, 0.018); env.gain.setTargetAtTime(1, t, 0.007); env.gain.setTargetAtTime(0, t + d * 0.72, 0.016); t += d + gap; }
    osc.start(); osc.stop(t + 0.12); mod?.stop(t + 0.12); osc.onended = () => { pan.disconnect(); };
  }
  private who(id: string): [number, number, number] { const v = id === 'baron' ? 132 : id === 'quill' ? 246 : CRITTER[id]?.voice ?? 300; return [v, clamp(0.8 + (v - 150) / 760, 0.78, 1.42), clamp(0.125 - v / 9000, 0.062, 0.115)]; }
  /** A critter says something. The vowels of the text become the syllables. */
  voice(id: string, text: string): void {
    const [hz, size, len] = this.who(id), v = (text.toLowerCase().match(/[aeiouyæøå]+|[,.!?]+/g) ?? []).slice(0, 18), end = text.trim().slice(-1), syl: [string, number, number, number][] = [];
    let n = 0; const total = v.filter(k => !/[,.!?]/.test(k)).length;
    for (const k of v) { if (/[,.!?]/.test(k)) { const l = syl[syl.length - 1]; if (l) l[3] += 0.09; continue; } const u = total > 1 ? n / (total - 1) : 0; n++; syl.push([k[0], (1.12 - u * 0.2) * (0.92 + Math.random() * 0.18) * (end === '?' && n === total ? 1.35 : end === '!' && n === 1 ? 1.16 : 1), len * (0.8 + Math.random() * 0.4) * (k.length > 1 ? 1.25 : 1), 0.012 + Math.random() * 0.02]); }
    this.speak(hz, size, syl, id === 'baron' ? { g: 1.5, rough: 47 } : id === 'quill' ? { g: 1.1, wave: 'square' } : { g: 0.6 });
  }
  /** Ow. Robots only clank. */
  private yelp(t: Tank, k: number, last: boolean): void {
    const p = this.place(t.x);
    if (t.slot < 0) { this.at('clank', t.x, { g: 0.6 + k * 0.4 }); return; }
    const id = this.critters[t.slot] ?? 'fox', [hz, size] = this.who(id);
    this.speak(hz, size, last ? [['a', 1.9, 0.12, 0], ['a', 1.6, 0.14, 0], ['o', 1.25, 0.16, 0], ['u', 0.85, 0.34, 0]] : [['a', 1.35 + k * 0.5, 0.09, 0], [k > 0.5 ? 'a' : 'u', 1.05 + k * 0.2, 0.1 + k * 0.1, 0]], { g: (0.3 + k * 0.4) * p.far, pan: p.pan });
  }
}
export const audio = new Audio();
