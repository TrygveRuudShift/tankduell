/** Run-length + base64 packing for terrain snapshots sent over the network. */
export function rleEncode(src: Uint8Array): Uint8Array {
  const out: number[] = [];
  let i = 0;
  while (i < src.length) {
    const v = src[i];
    let n = 1;
    while (i + n < src.length && src[i + n] === v && n < 0x7fff) n++;
    if (n < 128) out.push(v, n); else out.push(v, 0x80 | (n >> 8), n & 0xff);
    i += n;
  }
  return Uint8Array.from(out);
}
export function rleDecode(src: Uint8Array, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let i = 0, o = 0;
  while (i < src.length && o < length) {
    const v = src[i++];
    let n = src[i++];
    if (n & 0x80) n = ((n & 0x7f) << 8) | src[i++];
    out.fill(v, o, o + n);
    o += n;
  }
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '=');
  }
  return s;
}
const REV = new Uint8Array(128);
for (let i = 0; i < 64; i++) REV[B64.charCodeAt(i)] = i;
export function fromBase64(s: string): Uint8Array {
  const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((s.length * 3) / 4 - pad);
  for (let i = 0, o = 0; i < s.length; i += 4) {
    const n = (REV[s.charCodeAt(i)] << 18) | (REV[s.charCodeAt(i + 1)] << 12) | (REV[s.charCodeAt(i + 2) & 127] << 6) | REV[s.charCodeAt(i + 3) & 127];
    out[o++] = n >> 16;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}
export const pack = (b: Uint8Array): string => toBase64(rleEncode(b));
export const unpack = (s: string, length: number): Uint8Array => rleDecode(fromBase64(s), length);
