/** Plays the written music with software instruments and mixes it into three layers that the game fades in and out. */
import { RATE, render, type Layer, type Recipe } from './synth.ts';
import { SONGS, type Part, type Song } from './songs.ts';

export interface Mix { rate: number; bed: Float32Array<ArrayBuffer>[]; beat: Float32Array<ArrayBuffer>[]; tune: Float32Array<ArrayBuffer>[] }
type Buf = Float32Array<ArrayBuffer>;
const hz = (m: number): number => 440 * 2 ** ((m - 69) / 12);

// ---------------------------------------------------------------- instruments
/** A plucked string: a burst of noise going round a delay line, losing its brightness on the way. */
function string(m: number, d: number, o: { bright?: number; damp?: number; body?: number; trem?: number }): Buf {
  const f = hz(m), n = Math.round(d * RATE), P = RATE / f - 0.5, L = Math.ceil(P) + 2, line = new Float32Array(L), out = new Float32Array(n), k = o.bright ?? 0.5, keep = Math.pow(0.001, 1 / (f * (o.damp ?? 1.2)));
  let s = (0x1234567 + m * 7919) | 0, z = 0;
  for (let i = 0; i < L; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; z += (s / 2147483648 - z) * k; line[i] = z; }
  // Picking near the bridge takes out every fifth overtone.
  const tap = Math.round(P / 5), c = line.slice(); for (let i = 0; i < L; i++) line[i] = c[i] - 0.7 * c[(i + tap) % L];
  let w = 0, last = 0, b1 = 0, b2 = 0; const di = Math.floor(P), fr = P - di;
  for (let i = 0; i < n; i++) {
    const r0 = (w - di + L * 2) % L, r1 = (r0 - 1 + L) % L, v = line[r0] * (1 - fr) + line[r1] * fr, y = (v * 0.5 + last * 0.5) * keep; last = v;
    line[w] = y; if (++w >= L) w = 0;
    // A wooden body rings a little around 220 and 420 Hz.
    b1 += (y - b1) * 0.06; b2 += (y - b2) * 0.022;
    out[i] = (y + (b1 - b2) * (o.body ?? 1.4)) * (o.trem ? 1 - o.trem * (0.5 + 0.5 * Math.sin(i / RATE * 39)) : 1) * Math.min(1, (n - i) / 800);
  }
  let p = 0; for (const v of out) p = Math.max(p, Math.abs(v)); for (let i = 0; i < n; i++) out[i] *= 0.8 / (p || 1);
  return out;
}
const L = (l: Layer[], peak = 0.8): Buf => render({ l, peak } as Recipe, 0x6d2b79f5);
type Play = (m: number, d: number) => Buf;
/** m = note, d = how long it is held in seconds. */
export const INST: Record<string, Play> = {
  uke: (m, d) => string(m, Math.max(0.3, d + 0.25), { bright: 0.42, damp: 0.75 }),
  guitar: (m, d) => string(m, Math.max(0.16, Math.min(d, 0.3)), { bright: 0.6, damp: 1.1 }),
  twang: (m, d) => string(m, Math.max(0.35, d + 0.4), { bright: 0.8, damp: 1.7, body: 0.7, trem: 0.34 }),
  banjo: (m) => string(m, 0.42, { bright: 0.95, damp: 0.42, body: 0.5 }),
  upright: (m, d) => string(m, Math.max(0.25, d + 0.12), { bright: 0.2, damp: 1.6, body: 2 }),
  pizz: (m) => string(m, 0.34, { bright: 0.3, damp: 0.34, body: 2.2 }),
  whistle: (m, d) => L([{ w: 'sin', f: hz(m) * 0.975, f1: hz(m), k: 0.02 / (d + 0.1), a: 0.035, h: d, d: 0.09, v: [5.6, 0.007], x: 1.2 }, { w: 'sin', f: hz(m) * 2, a: 0.05, h: d, d: 0.06, g: 0.09 }, { w: 'n', a: 0.02, h: d, d: 0.08, g: 0.1, bp: hz(m), q: 9 }]),
  flute: (m, d) => L([{ w: 'sin', f: hz(m), a: 0.04, h: d, d: 0.1, v: [5, 0.006], g: 1 }, { w: 'tri', f: hz(m) * 2, a: 0.06, h: d, d: 0.08, g: 0.24 }, { w: 'sin', f: hz(m) * 3, a: 0.05, h: d, d: 0.06, g: 0.1 }, { w: 'n', a: 0.01, h: d * 0.9, d: 0.06, g: 0.2, bp: hz(m) * 1.5, q: 3 }]),
  reed: (m, d) => L([{ w: 'sq', f: hz(m), a: 0.028, h: d, d: 0.07, lp: 1500, lp1: 1900, v: [5.2, 0.005], g: 0.8 }, { w: 'sin', f: hz(m) * 3, a: 0.04, h: d, d: 0.05, g: 0.14 }, { w: 'n', d: 0.03, g: 0.12, bp: 1800 }]),
  accordion: (m, d) => L([{ w: 'saw', f: hz(m) * 0.9965, a: 0.03, h: d, d: 0.08, lp: 2300, g: 0.5 }, { w: 'saw', f: hz(m) * 1.0045, a: 0.03, h: d, d: 0.08, lp: 2300, g: 0.5 }, { w: 'sq', f: hz(m) * 2.002, a: 0.04, h: d, d: 0.06, lp: 2600, g: 0.16 }]),
  fiddle: (m, d) => L([{ w: 'saw', f: hz(m) * 0.985, f1: hz(m), k: 0.03 / (d + 0.1), a: 0.05, h: d, d: 0.1, bp: 1250, q: 0.55, v: [6, 0.008], g: 1 }, { w: 'saw', f: hz(m) * 1.003, a: 0.06, h: d, d: 0.1, lp: 3600, g: 0.3, v: [5.7, 0.007] }, { w: 'n', a: 0.01, h: d * 0.6, d: 0.08, g: 0.05, bp: 3600 }]),
  trumpet: (m, d) => L([{ w: 'saw', f: hz(m), a: 0.022, h: d, d: 0.08, lp: 1300, lp1: 3000, q: 1, v: [5.4, 0.006], g: 0.9 }, { w: 'sq', f: hz(m), a: 0.03, h: d, d: 0.06, lp: 1800, g: 0.3 }]),
  brass: (m, d) => L([{ w: 'saw', f: hz(m) * 0.996, a: 0.025, h: d, d: 0.1, lp: 800, lp1: 2300, q: 1, g: 0.6 }, { w: 'saw', f: hz(m) * 1.005, a: 0.03, h: d, d: 0.1, lp: 800, lp1: 2100, g: 0.6 }, { w: 'saw', f: hz(m - 12), a: 0.03, h: d, d: 0.1, lp: 600, lp1: 1500, g: 0.55 }]),
  pad: (m, d) => L([{ w: 'saw', f: hz(m) * 0.995, a: 0.22, h: d, d: 0.35, lp: 1100, g: 0.5 }, { w: 'saw', f: hz(m) * 1.006, a: 0.26, h: d, d: 0.35, lp: 1300, g: 0.5 }, { w: 'tri', f: hz(m), a: 0.2, h: d, d: 0.35, g: 0.4 }]),
  drone: (m, d) => L([{ w: 'saw', f: hz(m) * 0.998, a: 0.12, h: d, d: 0.2, bp: 900, q: 0.5, g: 0.7 }, { w: 'saw', f: hz(m) * 1.002, a: 0.12, h: d, d: 0.2, lp: 1600, g: 0.4 }]),
  choir: (m, d) => L([0.994, 1, 1.007].flatMap((k, i): Layer[] => [{ w: 'saw', f: hz(m) * k, a: 0.16, h: d, d: 0.3, bp: 720, q: 3.2, v: [4.6 + i * 0.5, 0.006], g: 0.8 }, { w: 'saw', f: hz(m) * k, a: 0.18, h: d, d: 0.3, bp: 1180, q: 4, v: [4.6 + i * 0.5, 0.006], g: 0.5 }]).concat([{ w: 'sin', f: hz(m), a: 0.16, h: d, d: 0.3, g: 0.25 }])),
  choirlead: (m, d) => L([0.995, 1.006].flatMap((k, i): Layer[] => [{ w: 'saw', f: hz(m) * k, a: 0.06, h: d, d: 0.18, bp: 760, q: 2.4, v: [5 + i * 0.4, 0.008], g: 0.9 }, { w: 'saw', f: hz(m) * k, a: 0.06, h: d, d: 0.18, bp: 1250, q: 3, v: [5 + i * 0.4, 0.008], g: 0.6 }]).concat([{ w: 'sin', f: hz(m), a: 0.05, h: d, d: 0.18, g: 0.3 }])),
  stab: (m, d) => L([{ w: 'saw', f: hz(m) * 0.997, a: 0.008, h: Math.min(d, 0.07), d: 0.09, lp: 2100, lp1: 900, g: 0.6 }, { w: 'saw', f: hz(m) * 1.004, a: 0.008, h: Math.min(d, 0.07), d: 0.09, lp: 2100, lp1: 900, g: 0.6 }]),
  musicbox: (m) => L([{ w: 'sin', f: hz(m), d: 1.1, x: 3.4, g: 0.7 }, { w: 'sin', f: hz(m) * 3.01, d: 0.5, x: 3, g: 0.22 }, { w: 'sin', f: hz(m) * 6.2, d: 0.16, g: 0.12 }, { w: 'n', d: 0.008, g: 0.14, hp: 2600 }]),
  marimba: (m) => L([{ w: 'sin', f: hz(m), d: 0.5, x: 3.2, g: 1 }, { w: 'sin', f: hz(m) * 3.93, d: 0.1, g: 0.35 }, { w: 'n', d: 0.012, g: 0.2, lp: 3600 }]),
  glass: (m) => L([{ w: 'sin', f: hz(m), fm: [2, 1.4, 0.05], d: 0.9, x: 3, g: 0.8 }, { w: 'sin', f: hz(m) * 2.005, d: 0.5, x: 3, g: 0.2 }]),
  glasslead: (m, d) => L([{ w: 'sin', f: hz(m), fm: [2, 1.6, 0.2], a: 0.006, h: d * 0.5, d: d * 0.5 + 0.5, x: 2, g: 0.8, v: [5, 0.004] }, { w: 'sin', f: hz(m) * 2.005, d: 0.6, g: 0.25 }]),
  theremin: (m, d) => L([{ w: 'sin', f: hz(m) * 0.95, f1: hz(m), k: 0.05 / (d + 0.1), a: 0.09, h: d, d: 0.16, v: [5.8, 0.014], g: 1 }, { w: 'tri', f: hz(m) * 0.95, f1: hz(m), k: 0.05 / (d + 0.1), a: 0.1, h: d, d: 0.14, v: [5.8, 0.014], g: 0.22 }]),
  synth: (m, d) => L([{ w: 'saw', f: hz(m) * 0.995, a: 0.012, h: d, d: 0.14, lp: 3200, lp1: 1700, q: 1.3, v: [5.5, 0.006], g: 0.5 }, { w: 'saw', f: hz(m) * 1.006, a: 0.012, h: d, d: 0.14, lp: 3200, lp1: 1700, q: 1.3, v: [5.2, 0.006], g: 0.5 }, { w: 'sq', f: hz(m - 12), a: 0.02, h: d, d: 0.12, lp: 1300, g: 0.3 }]),
  pluck: (m) => L([{ w: 'saw', f: hz(m), d: 0.2, h: 0.01, lp: 3600, lp1: 420, q: 1.6, g: 0.8 }, { w: 'sq', f: hz(m) * 1.004, d: 0.16, lp: 2200, lp1: 500, g: 0.3 }]),
  saw: (m, d) => L([{ w: 'saw', f: hz(m), h: Math.min(d, 0.1), d: 0.07, lp: 1300, lp1: 320, q: 1.7, g: 0.9 }, { w: 'sin', f: hz(m), h: Math.min(d, 0.11), d: 0.07, g: 0.6 }]),
  growl: (m, d) => L([{ w: 'saw', f: hz(m), h: Math.min(d, 0.12), d: 0.09, lp: 900, lp1: 300, q: 1.2, dr: 2, g: 0.8 }, { w: 'sq', f: hz(m) * 1.006, h: Math.min(d, 0.12), d: 0.08, lp: 520, g: 0.4 }, { w: 'sin', f: hz(m), h: Math.min(d, 0.12), d: 0.09, g: 0.6 }]),
  soft: (m, d) => L([{ w: 'tri', f: hz(m), a: 0.03, h: d, d: 0.25, g: 0.9 }, { w: 'sin', f: hz(m), a: 0.03, h: d, d: 0.25, g: 0.6 }]),
  tuba: (m, d) => L([{ w: 'saw', f: hz(m), a: 0.02, h: Math.min(d, 0.12), d: 0.12, lp: 420, g: 0.8 }, { w: 'sin', f: hz(m), a: 0.02, h: Math.min(d, 0.14), d: 0.14, g: 0.9 }]),
};
const DRUM: Record<string, [Recipe, number]> = {
  kick: [{ l: [{ w: 'sin', f: 150, f1: 46, k: 0.12, d: 0.24, g: 1, dr: 1.3 }, { w: 'n', d: 0.008, g: 0.3, lp: 3000 }] }, 0.8],
  stomp: [{ l: [{ w: 'sin', f: 120, f1: 50, d: 0.2, g: 1 }, { w: 'n', d: 0.06, g: 0.5, lp: 600 }] }, 0.6],
  taiko: [{ l: [{ w: 'sin', f: 118, f1: 62, k: 0.16, d: 0.42, g: 1, dr: 1.6 }, { w: 'n', d: 0.05, g: 0.5, lp: 1100 }], room: [0.5, 0.25] }, 0.9],
  tom: [{ l: [{ w: 'sin', f: 220, f1: 118, k: 0.2, d: 0.26, g: 1 }, { w: 'n', d: 0.03, g: 0.3, lp: 1800 }] }, 0.6],
  snare: [{ l: [{ w: 'n', d: 0.15, g: 0.8, bp: 2900, q: 0.5 }, { w: 'tri', f: 210, f1: 175, d: 0.09, g: 0.7 }] }, 0.5],
  gate: [{ l: [{ w: 'n', h: 0.11, d: 0.05, g: 0.8, bp: 2100, q: 0.5 }, { w: 'tri', f: 190, f1: 160, d: 0.12, g: 0.7 }, { w: 'n', d: 0.02, g: 0.5, hp: 4000 }] }, 0.52],
  brush: [{ l: [{ w: 'n', a: 0.012, d: 0.08, g: 1, bp: 3600, q: 0.5 }] }, 0.22],
  rim: [{ l: [{ w: 'sin', f: 1720, f1: 1500, d: 0.03, g: 0.8 }, { w: 'n', d: 0.012, g: 0.8, bp: 2300 }] }, 0.32],
  snap: [{ l: [{ w: 'n', d: 0.05, g: 1, bp: 2300, q: 1.8 }], room: [0.5, 0.5] }, 0.34],
  clap: [{ l: [{ w: 'n', d: 0.012, g: 0.8, bp: 1500, q: 0.9 }, { w: 'n', at: 0.014, d: 0.012, g: 0.7, bp: 1500, q: 0.9 }, { w: 'n', at: 0.028, d: 0.13, g: 1, bp: 1600, q: 0.8 }] }, 0.36],
  hat: [{ l: [{ w: 'n', d: 0.035, g: 1, hp: 7600 }] }, 0.2],
  shaker: [{ l: [{ w: 'n', a: 0.014, d: 0.045, g: 1, hp: 5600 }] }, 0.17],
  tamb: [{ l: [{ w: 'n', d: 0.1, g: 0.7, hp: 7000 }, { w: 'sin', f: 6100, fm: [1.41, 4, 1], d: 0.1, g: 0.3 }] }, 0.2],
  block: [{ l: [{ w: 'sin', f: 980, f1: 900, d: 0.045, g: 1 }, { w: 'n', d: 0.006, g: 0.4, bp: 2000 }] }, 0.24],
  tri: [{ l: [{ w: 'sin', f: 4200, fm: [1.51, 1.5, 0.3], d: 0.6, x: 3, g: 1 }] }, 0.09],
  crash: [{ l: [{ w: 'n', d: 1.3, g: 0.8, hp: 4200, x: 3 }, { w: 'sin', f: 5200, fm: [1.37, 6, 2], d: 0.9, g: 0.12, x: 3 }] }, 0.3],
};

// ---------------------------------------------------------------- reading the notation
interface Note { s: number; n: number; m: number }
const step = (s: Song, d: number, acc = 0): number => s.key + s.scale[((d - 1) % 7 + 7) % 7] + 12 * Math.floor((d - 1) / 7) + acc;
export function notes(song: Song, part: Part): Note[] {
  const out: Note[] = []; let at = 0, cur: Note | null = null;
  for (const bar of part.tune.split('|')) for (const k of bar.trim().split(/\s+/)) {
    const q = /^([#b]?)([1-7])([',]*)$/.exec(k);
    if (q) { let o = 0; for (const c of q[3]) o += c === "'" ? 7 : -7; cur = { s: at, n: 1, m: step(song, +q[2] + o, q[1] === '#' ? 1 : q[1] === 'b' ? -1 : 0) + (part.lift ?? song.lift ?? 0) }; out.push(cur); }
    else if (k === '-') { if (cur) cur.n++; } else cur = null;
    at++;
  }
  return out;
}
/** Chord notes for every half bar. */
export function chords(song: Song, part: Part): number[][] {
  return part.chords.trim().split(/\s+/).flatMap(c => { const p = c.split('/').map(q => { const d = parseInt(q, 10), r = step(song, d); return q.endsWith('M') ? [r, r + 4, r + 7] : [r, step(song, d + 2), step(song, d + 4)]; }); return p.length > 1 ? p : [p[0], p[0]]; });
}
/** The same chord with its notes moved into one octave from `lo` upwards, plus the next ones above. */
const voice = (c: number[], lo: number): number[] => { const v = c.map(m => lo + (((m - lo) % 12) + 12) % 12).sort((a, b) => a - b); return [...v, ...v.map(m => m + 12)]; };

const GAIN: Record<string, number> = { whistle: 0.34, flute: 0.32, reed: 0.3, accordion: 0.3, fiddle: 0.36, trumpet: 0.32, brass: 0.36, marimba: 0.5, musicbox: 0.46, theremin: 0.32, glasslead: 0.4, synth: 0.32, choirlead: 0.5, twang: 0.5 };
const BASS: Record<string, number> = { upright: 0.62, tuba: 0.42, growl: 0.36, soft: 0.42, saw: 0.42 };

export function play(name: string): Mix {
  const song = SONGS[name], e = 60 / song.bpm / 2, bars = song.parts.map(p => p.chords.trim().split(/\s+/).length), total = bars.reduce((a, b) => a + b, 0), N = Math.round(total * song.per * e * RATE), T = N + RATE * 3;
  const mk = (): Buf => new Float32Array(T), bed = [mk(), mk()], beat = mk(), tune = mk(), wet = mk(), cache = new Map<string, Buf>();
  let seed = 0x9e3779b9; const rnd = (): number => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
  const get = (inst: string, m: number, d: number): Buf => { const k = `${inst}${m}/${Math.round(d * 100)}`; let b = cache.get(k); if (!b) cache.set(k, b = INST[inst](m, d)); return b; };
  const drum = new Map<string, Buf>(); const hit = (k: string): Buf => { let b = drum.get(k); if (!b) drum.set(k, b = render({ ...DRUM[k][0], peak: 1 })); return b; };
  const add = (to: Buf, b: Buf, t: number, g: number): void => { let i = Math.max(0, Math.round(t * RATE)); const n = Math.min(b.length, T - i); for (let j = 0; j < n; j++, i++) to[i] += b[j] * g; };
  // Off-beats come a little late when a song swings.
  const time = (x: number): number => { const f = Math.floor(x), odd = f % 2; return (x + (odd ? (song.swing ?? 0) * (1 - (x - f)) : (song.swing ?? 0) * (x - f))) * e; };
  let bar0 = 0;
  song.parts.forEach((part, pi) => {
    const nb = bars[pi], ch = chords(song, part), S = bar0 * song.per, next = song.parts[(pi + 1) % song.parts.length];
    // tune
    for (const n of notes(song, part)) {
      const d = n.n * e * 0.92, t = time(S + n.s) + (rnd() - 0.5) * 0.006, g = (GAIN[part.lead] ?? 0.35) * (n.s % 4 === 0 ? 1 : 0.86) * (0.94 + rnd() * 0.1);
      add(tune, get(part.lead, n.m, d), t, g);
      if (part.harm) { const c = ch[Math.min(ch.length - 1, Math.floor(n.s / (song.per / 2)))]; let m = n.m - 3; while (m > n.m - 9 && !c.some(q => (q - m) % 12 === 0)) m--; add(tune, get(part.harm, m, d), t + 0.012, g * 0.5 * (GAIN[part.harm] ?? 0.35) / (GAIN[part.lead] ?? 0.35)); }
    }
    for (let b = 0; b < nb; b++) {
      const at = S + b * song.per, half = (x: number): number[] => ch[b * 2 + (x >= song.per / 2 ? 1 : 0)];
      // chords
      part.comp.forEach(([inst, pat, vol, lo], ci) => {
        const pan = [0.34, -0.42, 0.1][ci % 3], gl = vol * (1 - Math.max(0, pan)), gr = vol * (1 + Math.min(0, pan)), put = (m: number, d: number, t: number, g: number): void => { const n = get(inst, m, d); add(bed[0], n, t, g * gl); add(bed[1], n, t + 0.0006 * (pan > 0 ? -1 : 1), g * gr); };
        if (pat === 'h') { const two = ch[b * 2] !== ch[b * 2 + 1]; for (const h of two ? [0, song.per / 2] : [0]) for (const m of inst === 'drone' ? [song.key - 12, song.key - 5] : voice(half(h), lo).slice(0, 3)) put(m, (two ? song.per / 2 : song.per) * e - 0.05, time(at + h), 0.42); return; }
        const q = song.per / pat.length;
        for (let i = 0; i < pat.length; i++) {
          const c = pat[i], x = i * q, v = voice(half(x), lo), t = time(at + x), g = (i % 4 === 0 ? 1 : 0.8) * (0.9 + rnd() * 0.16);
          if (c === 'd' || c === 'u') { const s = v.slice(0, 4), o = c === 'd' ? s : s.reverse().slice(0, 3); o.forEach((m, k) => put(m, 0.2, t + k * 0.011, 0.42 * g * (c === 'u' ? 0.66 : 1))); }
          else if (c === 'x' || c === 'X') for (const m of v.slice(0, 3)) put(m, q * e * 0.6, t, 0.42 * g * (c === 'X' ? 1.25 : 0.9));
          else if (c >= '0' && c <= '5') put(v[+c], q * e, t, 0.6 * g);
        }
      });
      // bass
      const [bi, bp] = part.bass;
      for (let i = 0; i < bp.length; i++) {
        const c = bp[i]; if (c === '.' || c === '-') continue;
        let len = 1; while (i + len < bp.length && bp[i + len] === '-') len++; if (bp[i + 1] === '.' && bi !== 'tuba') len++;
        const h = half(i), root = h[0], low = 40 + ((root - 40) % 12 + 12) % 12 - (bi === 'growl' || bi === 'saw' ? 12 : 0), nx = (ch[b * 2 + 2] ?? chords(song, next)[0])[0], nlow = 40 + ((nx - 40) % 12 + 12) % 12;
        const m = c === 'r' ? low : c === '5' ? low + 7 : c === '8' ? low + 12 : c === '3' ? low + (h[1] - h[0]) : nlow > low ? nlow - 2 : nlow + 2;
        const n = get(bi, m, len * e * 0.9), g = (BASS[bi] ?? 0.45) * (i === 0 ? 1 : 0.86); add(bed[0], n, time(at + i), g); add(bed[1], n, time(at + i), g);
      }
      // drums
      const roll = part.fill && b === nb - 1;
      for (const k in part.drums) { const pat = part.drums[k], q = song.per / pat.length; for (let i = 0; i < pat.length; i++) { const c = pat[i]; if (c === '.' || (roll && i >= pat.length / 2 && k !== 'kick')) continue; add(beat, hit(k), time(at + i * q) + (rnd() - 0.5) * 0.004, DRUM[k][1] * (c === 'X' ? 1.2 : c === 'o' ? 0.5 : 0.9) * (0.88 + rnd() * 0.2)); } }
      if (roll) 'x.xxx.xxxxxx'.split('').slice(song.per === 6 ? 6 : 4).forEach((c, i) => { if (c === 'x') add(beat, hit(i > 4 ? 'tom' : 'snare'), time(at + song.per / 2 + i / 2), (i > 4 ? 0.5 : 0.36) * (0.6 + i * 0.06)); });
      if (b === 0 && song.parts[(pi + song.parts.length - 1) % song.parts.length].fill) add(beat, hit('crash'), time(at), DRUM.crash[1]);
    }
    bar0 += nb;
  });
  // A bit of space behind everything, and an echo on the tune where a song asks for it.
  if (song.echo) { const d = Math.round(song.echo * 60 / song.bpm * 2 * RATE); for (let i = d; i < T; i++) tune[i] += tune[i - d] * 0.32; }
  for (let i = 0; i < T; i++) wet[i] = tune[i] * 0.5 + (bed[0][i] + bed[1][i]) * 0.2 + beat[i] * 0.12;
  space(wet);
  for (let i = 0; i < T; i++) { tune[i] += wet[i] * 0.34; bed[0][i] += wet[i] * 0.2; bed[1][i] += wet[(i + T - 311) % T] * 0.2; }
  const wrap = (b: Buf): Buf => { const o = b.slice(0, N); for (let i = N; i < T; i++) o[i - N] += b[i]; return o; }, out = { rate: RATE, bed: bed.map(wrap), beat: [wrap(beat)], tune: [wrap(tune)] };
  // The same balance and loudness for every song, with soft peaks.
  const want = song.mix ?? [0.082, 0.084, 0.098];
  [out.bed, out.beat, out.tune].forEach((stem, k) => {
    let p = 0; for (const v of stem[0]) p += v * v;
    const g = want[k] / Math.sqrt(p / N || 1);
    for (const l of stem) for (let i = 0; i < N; i++) { const v = l[i] * g; l[i] = Math.abs(v) < 0.6 ? v : Math.sign(v) * (0.6 + 0.35 * Math.tanh((Math.abs(v) - 0.6) / 0.35)); }
  });
  return out;
}
/** A soft hall: longer than the room used for explosions. */
function space(x: Buf): void {
  const comb = [1557, 1617, 1491, 1422, 1277].map(d => ({ b: new Float32Array(Math.round(d * 1.05)), i: 0, z: 0 })), all = [225, 556, 441].map(d => ({ b: new Float32Array(d), i: 0 }));
  for (let i = 0; i < x.length; i++) { const d = x[i]; let w = 0; for (const c of comb) { const y = c.b[c.i]; c.z = y * 0.6 + c.z * 0.4; c.b[c.i] = d * 0.22 + c.z * 0.84; if (++c.i >= c.b.length) c.i = 0; w += y; } for (const c of all) { const y = c.b[c.i], v = w + y * 0.5; c.b[c.i] = v; if (++c.i >= c.b.length) c.i = 0; w = y - v * 0.5; } x[i] = w; }
}
