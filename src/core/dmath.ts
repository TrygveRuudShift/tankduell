/**
 * Deterministic maths for the simulation.
 *
 * Every client runs the same simulation, so results must match bit for bit between browsers.
 * + - * / and Math.sqrt are exact IEEE 754 operations everywhere, but Math.sin, cos, atan2 and
 * friends may differ between engines. Simulation code must use these versions instead.
 * The polynomials are the classic fdlibm kernels.
 */
export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
export const DEG = 0.017453292519943295;

const PIO2 = 1.5707963267948966;
const INV_PIO2 = 0.6366197723675814;
const PIO2_1 = 1.5707963267341256;
const PIO2_1T = 6.077100506506192e-11;

function ksin(x: number): number {
  const z = x * x;
  const r = 8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)));
  return x + z * x * (-1.66666666666666324348e-1 + z * r);
}
function kcos(x: number): number {
  const z = x * x;
  const r = z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11)))));
  return 1 - (0.5 * z - z * r);
}

export function sin(x: number): number {
  const n = Math.round(x * INV_PIO2);
  const y = x - n * PIO2_1 - n * PIO2_1T;
  switch (n & 3) {
    case 0: return ksin(y);
    case 1: return kcos(y);
    case 2: return -ksin(y);
    default: return -kcos(y);
  }
}
export function cos(x: number): number {
  const n = Math.round(x * INV_PIO2);
  const y = x - n * PIO2_1 - n * PIO2_1T;
  switch (n & 3) {
    case 0: return kcos(y);
    case 1: return -ksin(y);
    case 2: return -kcos(y);
    default: return ksin(y);
  }
}

const AT = [
  3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1,
  9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2,
  4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2,
];
export function atan(v: number): number {
  const neg = v < 0;
  let x = neg ? -v : v;
  let base = 0;
  let direct = false;
  if (x < 0.4375) direct = true;
  else if (x < 0.6875) { base = 4.63647609000806093515e-1; x = (2 * x - 1) / (2 + x); }
  else if (x < 1.1875) { base = 7.85398163397448278999e-1; x = (x - 1) / (x + 1); }
  else if (x < 2.4375) { base = 9.82793723247329054082e-1; x = (x - 1.5) / (1 + 1.5 * x); }
  else { base = PIO2; x = -1 / x; }
  const z = x * x;
  const w = z * z;
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
  const r = direct ? x - x * (s1 + s2) : base - (x * (s1 + s2) - x);
  return neg ? -r : r;
}
export function atan2(y: number, x: number): number {
  if (x === 0) return y > 0 ? PIO2 : y < 0 ? -PIO2 : 0;
  const a = atan(y / x);
  if (x > 0) return a;
  return y >= 0 ? a + PI : a - PI;
}
export function hypot(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (t: number): number => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
export const sstep = (a: number, b: number, v: number): number => smooth((v - a) / (b - a));
export const sign = (v: number): number => (v < 0 ? -1 : 1);

/** Shortest signed difference between two angles in radians. */
export function angDiff(a: number, b: number): number {
  let d = b - a;
  while (d > PI) d -= TAU;
  while (d < -PI) d += TAU;
  return d;
}
