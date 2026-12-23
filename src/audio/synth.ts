/**
 * A small software synthesizer. Every sound in the game is a list of layers: an oscillator or noise with a pitch sweep,
 * an envelope, a filter and some drive. Nothing is downloaded, and everything can be tuned in one line.
 */
export const RATE = 32000;

export interface Layer {
  /** sine, triangle, saw, square, noise, crackle (f = clicks per second) */
  w: 'sin' | 'tri' | 'saw' | 'sq' | 'n' | 'crk';
  /** Start, attack, hold and decay in seconds, and the shape of the decay (higher = snappier). */
  at?: number; a?: number; h?: number; d: number; x?: number;
  g?: number;
  /** Pitch from f to f1. k = how quickly it gets there as a share of the length, 0 = in a straight line. */
  f?: number; f1?: number; k?: number;
  /** Low-pass, high-pass or band-pass cut-off, and where it ends. q = resonance. */
  lp?: number; lp1?: number; hp?: number; hp1?: number; bp?: number; bp1?: number; q?: number;
  /** Vibrato and tremolo: [rate, depth]. */
  v?: [number, number]; t?: [number, number];
  /** Frequency modulation: [ratio, depth at the start, depth at the end]. */
  fm?: [number, number, number];
  dr?: number;
}
export interface Recipe { l: Layer[]; peak?: number; /** Room: [length 0..1, amount] */ room?: [number, number]; /** Echo: [seconds, feedback, amount] */ echo?: [number, number, number]; /** Fades the ends into each other so it can loop. */ loop?: number }

const B = 16, TAU = Math.PI * 2;

function layer(out: Float32Array, l: Layer, seed: number): void {
  const at = Math.round((l.at ?? 0) * RATE), a = l.a ?? 0.002, h = Math.max(a, l.h ?? 0), n = Math.min(out.length - at, Math.round((h + l.d) * RATE)), g = l.g ?? 1, x = l.x ?? 2.4;
  const f0 = l.f ?? 440, f1 = l.f1 ?? f0, k = l.k ?? 0.22, len = h + l.d, dr = l.dr ?? 0;
  const kind = l.lp ? 1 : l.hp ? 2 : l.bp ? 3 : 0, c0 = l.lp ?? l.hp ?? l.bp ?? 0, c1 = l.lp1 ?? l.hp1 ?? l.bp1 ?? c0, R = 1 / (l.q ?? 0.7);
  let s = seed | 1, ph = 0, pm = 0, i1 = 0, i2 = 0, e0 = 0, crack = 0;
  const env = (t: number): number => { const e = t < a ? t / a : 1, u = t - h; return u <= 0 ? e : u >= l.d ? 0 : e * Math.pow(1 - u / l.d, x); };
  for (let i = 0; i < n; i += B) {
    const t = i / RATE, u = t / len, e1 = env((i + B) / RATE), de = (e1 - e0) / B;
    let f = k > 0 ? f1 + (f0 - f1) * Math.exp(-u / k) : f0 * Math.pow(f1 / f0, u);
    if (l.v) f *= 1 + l.v[1] * Math.sin(TAU * l.v[0] * t);
    const inc = f / RATE, am = l.t ? 1 - l.t[1] * (0.5 + 0.5 * Math.sin(TAU * l.t[0] * t)) : 1, idx = l.fm ? (l.fm[1] + (l.fm[2] - l.fm[1]) * Math.min(1, u * 2.2)) / TAU : 0, pinc = l.fm ? inc * l.fm[0] : 0;
    // State-variable filter, with new coefficients for every block of 16 samples.
    let a1 = 0, a2 = 0, a3 = 0;
    if (kind) { const c = Math.min(RATE * 0.46, c0 * Math.pow(c1 / c0, u)), G = Math.tan(Math.PI * c / RATE); a1 = 1 / (1 + G * (G + R)); a2 = G * a1; a3 = G * a2; }
    for (let j = 0, m = Math.min(B, n - i); j < m; j++) {
      let v = 0;
      switch (l.w) {
        case 'sin': v = Math.sin(TAU * (ph + (idx ? idx * Math.sin(TAU * pm) : 0))); break;
        case 'tri': v = 4 * Math.abs(ph - 0.5) - 1; break;
        case 'saw': { v = 2 * ph - 1; if (ph < inc) { const q = ph / inc; v -= q + q - q * q - 1; } else if (ph > 1 - inc) { const q = (ph - 1) / inc; v -= q * q + q + q + 1; } break; }
        case 'sq': { v = ph < 0.5 ? 1 : -1; if (ph < inc) { const q = ph / inc; v += q + q - q * q - 1; } else if (ph > 1 - inc) { const q = (ph - 1) / inc; v += q * q + q + q + 1; } const p2 = ph < 0.5 ? ph + 0.5 : ph - 0.5; if (p2 < inc) { const q = p2 / inc; v -= q + q - q * q - 1; } else if (p2 > 1 - inc) { const q = (p2 - 1) / inc; v -= q * q + q + q + 1; } break; }
        case 'n': s ^= s << 13; s ^= s >>> 17; s ^= s << 5; v = s / 2147483648; break;
        default: s ^= s << 13; s ^= s >>> 17; s ^= s << 5; if ((s >>> 0) / 4294967296 < inc) crack = (s & 1024 ? 1 : -1) * (0.35 + ((s >>> 12) & 1023) / 1500); v = crack; crack *= 0.86;
      }
      ph += inc; if (ph >= 1) ph -= Math.floor(ph);
      if (idx) { pm += pinc; if (pm >= 1) pm -= Math.floor(pm); }
      if (kind) { const v3 = v - i2, v1 = a1 * i1 + a2 * v3, v2 = i2 + a2 * i1 + a3 * v3; i1 = 2 * v1 - i1; i2 = 2 * v2 - i2; v = kind === 1 ? v2 : kind === 2 ? v - R * v1 - v2 : v1 * R; }
      if (dr) v = Math.tanh(v * dr);
      out[at + i + j] += v * (e0 + de * j) * am * g;
    }
    e0 = e1;
  }
}

/** Four combs and two all-passes: a small room for the tail of an explosion. */
function room(x: Float32Array, size: number, mix: number): void {
  const comb = [1116, 1188, 1277, 1356].map(d => ({ b: new Float32Array(Math.round(d * 0.73 * (0.6 + size))), i: 0, z: 0 })), all = [556, 341].map(d => ({ b: new Float32Array(Math.round(d * 0.73)), i: 0 })), fb = 0.72 + size * 0.2;
  for (let i = 0; i < x.length; i++) {
    const dry = x[i]; let w = 0;
    for (const c of comb) { const y = c.b[c.i]; c.z = y * 0.68 + c.z * 0.32; c.b[c.i] = dry * 0.25 + c.z * fb; if (++c.i >= c.b.length) c.i = 0; w += y; }
    for (const c of all) { const y = c.b[c.i], v = w + y * 0.5; c.b[c.i] = v; if (++c.i >= c.b.length) c.i = 0; w = y - v * 0.5; }
    x[i] = dry + w * mix;
  }
}

export function render(r: Recipe, seed = 0x2545f491): Float32Array<ArrayBuffer> {
  let len = 0; for (const l of r.l) len = Math.max(len, (l.at ?? 0) + Math.max(l.a ?? 0, l.h ?? 0) + l.d);
  const tail = (r.room ? 0.35 + r.room[0] * 1.1 : 0) + (r.echo ? r.echo[0] * 3.2 : 0);
  let out = new Float32Array(Math.ceil((len + tail) * RATE) + 32);
  r.l.forEach((l, i) => layer(out, l, (seed + i * 0x9e3779b1) | 0));
  if (r.echo) { const d = Math.round(r.echo[0] * RATE), fb = r.echo[1], m = r.echo[2]; const wet = new Float32Array(out.length); for (let i = d; i < out.length; i++) wet[i] = out[i - d] + wet[i - d] * fb; for (let i = 0; i < out.length; i++) out[i] += wet[i] * m; }
  if (r.room) room(out, r.room[0], r.room[1]);
  if (r.loop) { const n = Math.round(r.loop * RATE), m = out.length - n, q = new Float32Array(m); for (let i = 0; i < m; i++) q[i] = i < n ? out[i] * Math.sqrt(i / n) + out[m + i] * Math.sqrt(1 - i / n) : out[i]; out = q; }
  let p = 0; for (let i = 0; i < out.length; i++) { const v = Math.abs(out[i]); if (v > p) p = v; }
  const g = p > 0 ? (r.peak ?? 0.8) / p : 0;
  // Cut the part of the tail nobody can hear.
  if (!r.loop) { let e = out.length - 1; while (e > 400 && Math.abs(out[e]) < p * 0.0016) e--; out = out.slice(0, e + 1); }
  // Never start or stop on a click.
  const fade = r.loop ? 0 : Math.min(240, out.length >> 2);
  for (let i = 0; i < out.length; i++) { out[i] *= g; const e = out.length - 1 - i; if (e < fade) out[i] *= e / fade; }
  return out;
}
