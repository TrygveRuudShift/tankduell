/** Builds sounds and songs away from the main thread, so loading them never makes the game stutter. */
import { play, type Mix } from './band.ts';
import { make, ORDER } from './sfx.ts';

export type FromWorker = { k: 'sfx'; name: string; data: Float32Array<ArrayBuffer> } | { k: 'song'; name: string; mix: Mix };
const post = self.postMessage.bind(self) as (m: FromWorker, t: Transferable[]) => void;
const todo = [...ORDER], songs: string[] = [];
let n = 0, busy = false;
function next(): void {
  // Buttons first, then whatever song is waiting, then the rest.
  if (songs.length && n >= 12) { const name = songs.shift()!, mix = play(name); post({ k: 'song', name, mix }, [...mix.bed, ...mix.beat, ...mix.tune].map(b => b.buffer)); }
  else { const name = todo.shift(); if (!name) { busy = false; return; } n++; const data = make(name); post({ k: 'sfx', name, data }, [data.buffer]); }
  setTimeout(next, 0);
}
self.onmessage = (e: MessageEvent<string>) => { if (e.data) songs.push(e.data); if (!busy) { busy = true; next(); } };
