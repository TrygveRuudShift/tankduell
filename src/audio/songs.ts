/**
 * The music, written down. Tunes are scale steps in eighth notes: 1-7, ' = octave up, , = octave down, # and b = half
 * steps, . = rest, - = hold. Chords are scale steps too, one per bar, or two joined with /. Everything is original.
 */
export interface Part {
  chords: string; tune: string; lead: string;
  /** Second voice a third below the tune. */
  harm?: string;
  /** Chord instruments: [instrument, pattern, volume, low note]. d/u = strum down/up, x = short, X = accent, 0-5 = one chord note, h = hold the whole bar. */
  comp: [string, string, number, number][];
  /** [instrument, pattern]: r root, 5 fifth, 8 octave, 3 third, a = step towards the next root. */
  bass: [string, string];
  /** 16 steps to a bar (12 in a waltz). x = hit, X = accent, o = soft. */
  drums: Record<string, string>;
  /** Roll into the next part. */
  fill?: boolean;
  /** Half steps to move the tune, for instruments that sit higher. */
  lift?: number;
}
export interface Song { bpm: number; key: number; scale: number[]; per: 8 | 6; swing?: number; lift?: number; parts: Part[]; /** Loudness of chords and bass, drums, and tune. */ mix?: [number, number, number]; echo?: number }

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11];

const menuA: Part = {
  chords: '1 1 4 5 1 6 4/5 1', lead: 'whistle',
  tune: "1 . 1 2 3 . 5 . | 6 . 5 3 5 - - . | 4 . 4 3 2 . 4 . | 3 . 2 1 2 - - . | 1 . 1 2 3 . 5 . | 6 . 1' 6 5 - 3 . | 4 . 3 2 5 . 7, . | 1 - - . 5, . 5, .",
  comp: [['uke', 'd.du.udu', 0.5, 60]], bass: ['upright', 'r.-.5.-a'],
  drums: { kick: 'x.......x.......', rim: '....x.......x...', shaker: 'x.o.x.o.x.o.x.o.' },
};
const menuB: Part = {
  chords: '4 1 2/5 1 4 3/6 2/5 1', lead: 'whistle', fill: true,
  tune: "6 - 6 5 4 . 6 . | 5 - 5 3 1 . 3 . | 2 . 3 4 5 . 6 . | 5 - 3 - 1 - - . | 6 - 6 7 1' . 6 . | 5 - 3 5 6 - - . | 4 . 4 3 2 . 7, . | 1 - - - 1 . . .",
  comp: [['uke', 'd.du.udu', 0.5, 60], ['pad', 'h', 0.2, 55]], bass: ['upright', 'r.-.5.-a'],
  drums: { kick: 'x.......x.......', rim: '....x.......x...', shaker: 'x.o.x.o.x.o.x.o.', tamb: '........x.......' },
};
const meadowA: Part = {
  chords: '1 1 4 5 1 6 2 5', lead: 'reed',
  tune: "5, 1 2 3 5 . 3 . | 2 3 2 1 6, . 5, . | 4, 6, 1 4 3 . 1 . | 2 - . 3 2 1 7, 5, | 5, 1 2 3 5 . 6 . | 5 3 1 6, 1 . 3 . | 2 . 2 3 4 . 3 2 | 5 - - . 5 6 7 .",
  comp: [['banjo', '0.12.1310.12.131', 0.34, 62], ['guitar', '..x...x.', 0.42, 55]], bass: ['upright', 'r.-.5.-a'],
  drums: { kick: 'x.......x.......', brush: 'o.oxo.oxo.oxo.ox', shaker: '..o...o...o...o.' },
};
const meadowB: Part = {
  chords: '4 5 3 6 4 5 1 1', lead: 'fiddle', fill: true,
  tune: "6 . 6 5 6 . 1' . | 7 . 7 6 7 . 2' . | 5 . 5 4 5 . 7 . | 1' . 7 . 6 . 5 . | 4 . 4 5 6 . 1' . | 7 6 5 . 2' . 7 . | 1' - - 5 3 . 5 . | 1' - . 5, 5, . . .",
  comp: [['banjo', '0.12.1310.12.131', 0.3, 62], ['guitar', '..x...x.', 0.42, 55], ['pad', 'h', 0.17, 55]], bass: ['upright', 'r.5.8.5a'],
  drums: { kick: 'x...x...x...x...', brush: 'o.oxo.oxo.oxo.ox', clap: '....x.......x...', shaker: '..o...o...o...o.' },
};
const canyonA: Part = {
  chords: '1 1 6 7 1 1 5M 1', lead: 'whistle',
  tune: "1 . 5 . - - 4 3 | 4 . 1 . - - . . | 1 . 6 . - - 5 4 | 4 - - 2 7, - . . | 1 . 5 . - - 4 3 | 4 . 1 . - . 7, 1 | #7, . 2 . 5 . 4 . | 1 - - - - . . .",
  comp: [['twang', 'd..ud.du', 0.36, 52]], bass: ['upright', 'r..r5..5'],
  drums: { kick: 'x.......x.......', block: 'x..xx..xx..xx..x', tamb: '....x.......x...' },
};
const canyonB: Part = {
  chords: '3 7 6 5M 3 7 5M 1', lead: 'trumpet', fill: true,
  tune: "5 . 5 5 5 . 3 . | 4 . 4 4 4 . 2 . | 3 . 3 3 3 . 1 . | 2 - #7, - 5, - . . | 5 . 5 5 6 . 5 . | 7 . 5 . 4 . 2 . | 3 . 2 . #7, . 2 . | 1 - - - - . . .",
  comp: [['twang', 'd..ud.du', 0.36, 52], ['choir', 'h', 0.24, 55]], bass: ['upright', 'r..r5..5'],
  drums: { kick: 'x..x..x.x..x..x.', snare: '....x.......x..o', block: 'x..xx..xx..xx..x', tamb: '..x...x...x...x.' },
};
const fjordA: Part = {
  chords: '1 7 1 5 1 4 7 1', lead: 'fiddle',
  tune: "1 2 3 4 5 . 5 . | 4 5 4 3 2 . 7, . | 1 2 3 4 5 . 6 7 | 5 - - 4 5 - . . | 1' . 7 6 5 . 3 . | 4 5 6 4 1 . 4 . | 2 3 4 2 7, . 2 . | 1 - - . 1 - . .",
  comp: [['accordion', 'X.x.X.x.', 0.24, 57], ['drone', 'h', 0.22, 50]], bass: ['upright', 'r...5.r.'],
  drums: { kick: 'x.......x.......', clap: '....o.......o...', tamb: '..o...o...o...o.' },
};
const fjordB: Part = {
  chords: '3 7 1 5 3 7 5 1', lead: 'flute', lift: 12, fill: true,
  tune: "3 . 5 . 1' . 7 . | 2 . 4 . 7 . 6 . | 1 . 3 . 5 . 6 . | 5 - 4 3 2 - . . | 3 4 5 6 1' . 7 6 | 7 6 5 4 2 . 4 . | 5 . 4 . 3 . 2 . | 1 - - - 1 . . .",
  comp: [['accordion', 'X.x.X.x.', 0.24, 57], ['drone', 'h', 0.2, 50]], bass: ['upright', 'r.5.8.5.'],
  drums: { kick: 'x.....x.x.......', stomp: 'x.......x.......', clap: '....x.......x...', tamb: 'x.o.x.o.x.o.x.o.' },
};
const cinderA: Part = {
  chords: '1 1 6 5M 1 1 4 5M', lead: 'brass',
  tune: "1 . 1 . 3 . 2 1 | 5 - . . 4 . 3 . | 6 . 5 . 4 . 3 . | #7, . 2 . 5 . . . | 1 . 1 . 3 . 4 5 | 1' - . . 7 . 5 . | 6 . 4 . 1 . 4 . | 5 . #7 . 5 - . .",
  comp: [['stab', 'x.xxx.xx', 0.3, 52]], bass: ['growl', 'r.rrr.rr'],
  drums: { taiko: 'X..x..X.x.X.x...', snare: '....o.......o...', hat: 'x.x.x.x.x.x.x.x.' },
};
const cinderB: Part = {
  chords: '6 7 1 1 6 7 5M 5M', lead: 'brass', fill: true,
  tune: "1 . 3 . 6 . 5 3 | 2 . 4 . 7 . 5 4 | 5 - - 3 1 . 3 . | 5 - - - . . 5 5 | 6 . 5 6 1' . 6 . | 7 . 6 7 2' . 7 . | #7 - - - 5 . 2 . | 5 - - - - . . .",
  comp: [['stab', 'x.xxx.xx', 0.28, 52], ['choir', 'h', 0.34, 57]], bass: ['growl', 'r.rrr.rr'],
  drums: { taiko: 'X..x..X.x.X.x.x.', kick: 'x.......x.......', snare: '....x.......x.oo', hat: 'x.x.x.x.x.x.x.x.' },
};
const lunarA: Part = {
  chords: '1 1 2 2 6 5 2 1', lead: 'theremin',
  tune: "5 - - - 3 - 5 - | 7 - - 6 5 - - . | 6 - - - 4 - 6 - | 2' - - 1' 6 - - . | 1' - 7 - 6 - 3 - | 5 - - 7 2' - - . | 4' - 2' - 6 - 4 - | 5 - - - - - . .",
  comp: [['glass', '0.2.1.3.2.4.3.1.', 0.3, 64], ['pad', 'h', 0.3, 52]], bass: ['soft', 'r---5---'],
  drums: { kick: 'x.........x.....', snap: '........x.......', hat: '..o...o...o...oo' },
};
const lunarB: Part = {
  chords: '3 6 2 5 1 2 1 1', lead: 'theremin',
  tune: "7 - 5 - 3 - - . | 6 - 3 - 1 - - . | 4 - 6 - 2' - 1' - | 7 - - - 5 - . . | 3 - 5 - 7 - - . | 4 - 6 - 1' - 2' - | 1' - 7 - 5 - 3 - | 1 - - - - - . .",
  comp: [['glass', '4.2.3.1.2.0.1.3.', 0.3, 64], ['pad', 'h', 0.3, 52]], bass: ['soft', 'r---8---'],
  drums: { kick: 'x.........x.....', snap: '........x.......', hat: '..o.o.o...o.o.oo', shaker: 'o.o.o.o.o.o.o.o.' },
};
const candyA: Part = {
  chords: '1 1 4 1 6 2 5 5 1 1 4 4 2 5 1 1', lead: 'musicbox', lift: 12,
  tune: "3 . 5 . 1' . | 7 . 5 . 3 . | 6 . 1' . 6 . | 5 - - - . . | 6 . 5 . 3 . | 4 . 3 . 2 . | 5 . 7, . 2 . | 5 - - - . . | 3 . 5 . 1' . | 7 . 5 . 3 . | 6 . 1' . 2' . | 1' - - - 6 . | 2' . 1' . 6 . | 7 . 5 . 2 . | 1 . 3 . 5 . | 1' - - - . .",
  comp: [['pizz', '..x.x.', 0.42, 60]], bass: ['tuba', 'r.....'],
  drums: { tri: 'x...........', brush: '....o...o...' },
};
const candyB: Part = {
  chords: '4 4 1 1 2 5 1 1 4 4 3 6 2 5 1 1', lead: 'reed', fill: false,
  tune: "6 7 1' 7 6 . | 4 . 6 . 4 . | 5 6 7 6 5 . | 3 . 5 . 3 . | 4 5 6 5 4 . | 2 . 4 . 7, . | 1 2 3 4 5 . | 3 - - - . . | 6 7 1' 7 6 . | 1' . 6 . 4 . | 7 . 5 . 3 . | 1' . 6 . 3 . | 2' . 1' . 6 . | 7 . 5 . 7 . | 1' - - - 5 . | 1' - - - . .",
  comp: [['pizz', '..x.x.', 0.42, 60], ['glass', '0.1.2.3.2.1.', 0.16, 72]], bass: ['tuba', 'r.....'],
  drums: { kick: 'x...........', tamb: '....x...x...', brush: '....o...o...' },
};
const neonA: Part = {
  chords: '1 1 6 6 3 3 7 7', lead: 'synth',
  tune: "5 - - 3 - - 4 5 | - - - . . . . . | 6 - - 5 - - 3 1 | - - - . . . 1 2 | 3 - - 5 - - 7 5 | - - - . . . . . | 4 - - 2 - - 7, 2 | - - - . . . . .",
  comp: [['pluck', '0213021302130213', 0.24, 66], ['pad', 'h', 0.3, 54]], bass: ['saw', 'rr8rrr8r'],
  drums: { kick: 'x...x...x...x...', gate: '....x.......x...', hat: '..x...x...x...x.' },
};
const neonB: Part = {
  chords: '6 7 1 3 6 7 5M 1', lead: 'synth', fill: true,
  tune: "1' - - 7 - - 5 3 | 2' - - 7 - - 4 . | 3' - 2' - 1' - 5 - | 7 - - - 5 - - . | 1' - - 7 - - 5 6 | 7 - - 2' - - 4' - | 3' - 2' - #7 - 2' - | 1' - - - - - . .",
  comp: [['pluck', '0213021302130213', 0.24, 66], ['pad', 'h', 0.32, 54]], bass: ['saw', 'rr8rrr8r'],
  drums: { kick: 'x...x...x...x...', gate: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', clap: '....x.......x...' },
};
const bossA: Part = {
  chords: '1 1 6 6 4 4 5M 5M', lead: 'brass',
  tune: "1 . . 1 . . 3 . | 2 . 1 . 5, . . . | 1 . . 1 . . 3 . | 4 . 3 . 6, . . . | 4 . . 4 . . 6 . | 5 . 4 . 1 . . . | 5 - - - #7 - - - | 2' - - - 5 . 5 .",
  comp: [['stab', '0011221100112211', 0.32, 57]], bass: ['growl', 'rrrrrrrr'],
  drums: { taiko: 'X...x.x.X.x.x.xx', snare: '....x..o....x.oo', hat: 'x.x.x.x.x.x.x.x.' },
};
const bossB: Part = {
  chords: '1 7 6 5M 1 7 6/5M 1', lead: 'brass', fill: true,
  tune: "1' - - 5 - - 1' . | 7 - - 4 - - 7 . | 6 - - 3 - - 6 . | 5 - - - #7 - - . | 1' - - 3' - - 2' 1' | 2' - - 7 - - 4 . | 6 . 3 . #7 . 2' . | 1' - - - 1' . . .",
  comp: [['stab', '0011221100112211', 0.28, 57], ['choir', 'h', 0.4, 60]], bass: ['growl', 'rrrrrrrr'],
  drums: { taiko: 'X...x.x.X.x.x.xx', kick: 'x.......x.......', snare: '....x..o....x.oo', hat: 'x.x.x.x.x.x.x.x.' },
};

export const SONGS: Record<string, Song> = {
  menu: { bpm: 112, key: 60, scale: MAJOR, per: 8, mix: [0.088, 0.055, 0.1], swing: 0.14, lift: 12, parts: [menuA, menuB, { ...menuA, lead: 'marimba', harm: 'whistle', comp: [...menuA.comp, ['pad', 'h', 0.16, 55]] }, { ...menuB, lead: 'reed', harm: 'whistle' }] },
  meadow: { bpm: 126, key: 67, scale: MAJOR, per: 8, swing: 0.06, parts: [meadowA, meadowB, { ...meadowA, lead: 'whistle', harm: 'reed' }, { ...meadowB, harm: 'reed' }] },
  autumn: { bpm: 106, key: 65, scale: MAJOR, per: 8, swing: 0.12, mix: [0.088, 0.065, 0.098], parts: [{ ...meadowA, lead: 'accordion' }, { ...meadowB, lead: 'flute' }, { ...meadowA, lead: 'fiddle', harm: 'accordion' }, { ...meadowB, lead: 'accordion', harm: 'flute' }] },
  canyon: { bpm: 114, key: 69, scale: MINOR, per: 8, parts: [canyonA, canyonB, { ...canyonA, lead: 'twang', comp: [...canyonA.comp, ['choir', 'h', 0.2, 55]] }, { ...canyonB, harm: 'trumpet' }] },
  fjord: { bpm: 118, key: 62, scale: DORIAN, per: 8, swing: 0.05, lift: 0, parts: [fjordA, fjordB, { ...fjordA, lead: 'flute', lift: 12, harm: 'fiddle', drums: fjordB.drums }, { ...fjordB, lead: 'fiddle', lift: 0, harm: 'flute' }] },
  cinder: { bpm: 134, key: 64, scale: MINOR, per: 8, mix: [0.09, 0.1, 0.092], parts: [cinderA, cinderB, { ...cinderA, harm: 'brass', comp: [...cinderA.comp, ['choir', 'h', 0.26, 57]] }, { ...cinderB, lead: 'choirlead', harm: 'brass' }] },
  lunar: { bpm: 94, key: 57, scale: LYDIAN, per: 8, lift: 12, echo: 0.42, mix: [0.1, 0.045, 0.085], parts: [lunarA, lunarB, { ...lunarA, lead: 'glasslead', drums: lunarB.drums }, lunarB] },
  candy: { bpm: 164, key: 65, scale: MAJOR, per: 6, mix: [0.085, 0.045, 0.1], parts: [candyA, candyB] },
  neon: { bpm: 112, key: 66, scale: MINOR, per: 8, echo: 0.3, mix: [0.09, 0.095, 0.085], parts: [neonA, neonB, { ...neonA, harm: 'synth', drums: neonB.drums }, neonB] },
  boss: { bpm: 150, key: 62, scale: MINOR, per: 8, mix: [0.09, 0.105, 0.095], parts: [bossA, bossB, { ...bossA, harm: 'brass', comp: [...bossA.comp, ['choir', 'h', 0.34, 57]] }, { ...bossB, lead: 'choirlead', harm: 'brass' }] },
};
