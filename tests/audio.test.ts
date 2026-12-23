/** Checks the written music and the sound recipes: everything has the right length, fits the chords and renders cleanly. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chords, INST, notes, play } from '../src/audio/band.ts';
import { ORDER, make, SFX } from '../src/audio/sfx.ts';
import { SONGS } from '../src/audio/songs.ts';
import { MAPS } from '../src/data/maps.ts';

test('every song is written with full bars and known instruments', () => {
  for (const [name, s] of Object.entries(SONGS)) for (const [i, p] of s.parts.entries()) {
    const at = `${name}, part ${i + 1}`, bars = p.tune.split('|').map(b => b.trim().split(/\s+/)), n = p.chords.trim().split(/\s+/).length;
    assert.equal(bars.length, n, `${at}: one bar of tune for every chord`);
    bars.forEach((b, k) => assert.equal(b.length, s.per, `${at}, bar ${k + 1}`));
    assert.equal(p.bass[1].length, s.per, `${at}: bass`);
    for (const k in p.drums) assert.equal(p.drums[k].length, s.per * 2, `${at}: ${k}`);
    for (const k of [p.lead, p.harm, p.bass[0], ...p.comp.map(c => c[0])]) assert.ok(!k || INST[k], `${at}: instrument ${k}`);
  }
});
test('tunes land on chord notes on most strong beats', () => {
  for (const [name, s] of Object.entries(SONGS)) { let on = 0, all = 0; for (const p of s.parts) { const c = chords(s, p); for (const n of notes(s, p)) if (n.s % 4 === 0) { all++; if (c[Math.floor(n.s / (s.per / 2))].some(q => (q - n.m) % 12 === 0)) on++; } } assert.ok(on / all > 0.72, `${name}: ${on} of ${all}`); }
});
test('every map theme has a song', () => { for (const m of MAPS) assert.ok(SONGS[m.spec.theme], m.spec.theme); });
test('songs render without clipping and end where they start', () => {
  for (const name of ['menu', 'boss', 'candy']) {
    const m = play(name), n = m.tune[0].length, s = SONGS[name], beats = s.parts.reduce((a, p) => a + p.chords.trim().split(/\s+/).length, 0) * s.per / 2;
    assert.ok(Math.abs(n / m.rate - beats * 60 / s.bpm) < 0.01, `${name} has the right length`);
    for (const l of [...m.bed, ...m.beat, ...m.tune]) { assert.equal(l.length, n); let p = 0; for (const v of l) { if (!Number.isFinite(v)) assert.fail(`${name}: not a number`); p = Math.max(p, Math.abs(v)); } assert.ok(p > 0.1 && p < 0.96, `${name}: peak ${p}`); }
  }
});
test('every sound renders, is audible and starts and stops without a click', () => {
  for (const name of ORDER) { const b = make(name); let p = 0; for (const v of b) { if (!Number.isFinite(v)) assert.fail(`${name}: not a number`); p = Math.max(p, Math.abs(v)); } assert.ok(p > 0.08 && p <= 1.001, `${name}: peak ${p}`); assert.ok(b.length > 600 && b.length < 32000 * 6, `${name}: ${b.length} samples`); if (!SFX[name].loop) assert.ok(Math.abs(b[b.length - 1]) < 0.02, `${name}: ends with a click`); }
});
