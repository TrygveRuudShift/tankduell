/**
 * Two devices inside a Claude page (an artifact). Such a page may not open connections of its own, but it can share a
 * small live state with everyone else who has it open. Each side keeps its unconfirmed messages in that state, so
 * nothing gets lost or reordered even though the platform only promises to deliver the latest version.
 */
import type { Room } from './link.ts';
import type { Msg, Peer } from './peer.ts';

type Me = { id: string; name: string; critter: string };
type Wire = { c: string; r: 'host' | 'guest'; id: string; seat: string; sid: string; e: number; again: number; f: number; m: string[]; a: number };
export interface Sharer { peer: string; sameTab: boolean; presence: Readonly<Record<string, unknown>> }
/** Everyone who has the page open shares one of these. Separate rooms per code exist too, but not for every page. */
export interface Lobby {
  presence(p: Record<string, unknown>): Promise<void>; peers(): readonly Sharer[];
  onPeers(f: (c: { peers: readonly Sharer[] }) => void, err?: (e: { code: string }) => void): () => void;
}
interface Platform { use(name: string): Promise<Lobby | null> }
/** Which game of ours may write to the shared state, so that an old one cannot wipe a new one. */
const owner = new WeakMap<Lobby, object>();

/** A page's whole state may be 4096 bytes. This is what messages get of it. */
const BUDGET = 3300;
const EVERY = 60;
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const enc = new TextEncoder(), size = (s: string): number => enc.encode(JSON.stringify(s)).length + 1;

/** Cuts a message into pieces that fit. The first letter says whether more follows. */
export function pieces(s: string, max = 1500): string[] {
  const out: string[] = [];
  while (s) { let n = Math.min(s.length, max); while (size(s.slice(0, n)) > max) n = Math.floor(n * 0.8); out.push((n < s.length ? '+' : '.') + s.slice(0, n)); s = s.slice(n); }
  return out;
}

class PageRoom implements Room {
  code: string; host: boolean; url: string;
  onpeer: Room['onpeer'] = null; onstatus: Room['onstatus'] = null;
  private me: Me; private room: Lobby; private off = (): void => {};
  private peer: Peer | null = null; private closed = false; private met = false;
  private seat = ''; private sid = ''; private epoch = 0; private again = 0;
  private out: string[] = []; private first = 1; private got = 0; private part = '';
  private timer = 0; private last = 0; private nobody = 0;

  constructor(room: Lobby, code: string, host: boolean, me: Me) {
    this.room = room; owner.set(room, this); this.code = code; this.host = host; this.me = me; this.url = `${import.meta.env?.VITE_PAGE ?? ''}#join-${code}`;
    // Give the caller a moment to attach its handlers.
    setTimeout(() => { if (!this.closed) this.listen(); }, 0);
    if (!host) this.nobody = setTimeout(() => { if (!this.met) this.fail('No room with that code. Check the letters, and that your friend still has the game open.'); }, 12000) as unknown as number;
  }
  private fail(why: string): void { if (!this.closed) this.onstatus?.('error', why); }
  private listen(): void {
    this.off = this.room.onPeers(c => this.see(c.peers), e => {
      if (this.closed) return;
      const was = this.met; this.lose(); console.warn('Tankduell: the page lost its connection', e.code);
      this.fail(was ? 'This page may not connect players any more. Reload it and try again.' : NO);
    });
    this.put();
  }

  private put(): void {
    if (this.timer || this.closed) return;
    this.timer = setTimeout(() => {
      this.timer = 0; this.last = performance.now();
      const m: string[] = []; let left = BUDGET;
      for (const s of this.out) { left -= size(s); if (left < 0) break; m.push(s); }
      const td: Wire = { c: this.code, r: this.host ? 'host' : 'guest', id: this.me.id, seat: this.seat, sid: this.sid, e: this.epoch, again: this.again, f: this.first, m, a: this.got };
      this.room.presence({ td }).catch(() => { if (!this.closed) setTimeout(() => this.put(), 500); });
    }, Math.max(0, this.last + EVERY - performance.now())) as unknown as number;
  }
  /** A fresh connection: both sides start counting again. */
  private start(epoch: number): void {
    this.lose(); this.epoch = epoch; this.out = []; this.first = 1; this.got = 0; this.part = ''; this.met = true; clearTimeout(this.nobody); this.put();
    const p: Peer = {
      kind: 'direct', rtt: 0, state: 'open', onmsg: null, onstate: null,
      send: m => { if (p.state !== 'open' || this.peer !== p) return; this.out.push(...pieces(JSON.stringify(m))); this.put(); },
      close: () => { p.state = 'closed'; },
    };
    this.peer = p; this.onpeer?.(p);
  }
  private lose(): void { const p = this.peer; this.peer = null; if (p && p.state === 'open') { p.state = 'lost'; p.onstate?.('lost'); this.onstatus?.('lost'); } }

  private see(peers: readonly Sharer[]): void {
    if (this.closed) return;
    const all = peers.filter(p => !p.sameTab && p.presence.td && (p.presence.td as Wire).c === this.code).map(p => ({ at: p.peer, w: p.presence.td as Wire }));
    if (this.host) {
      const guests = all.filter(q => q.w.r === 'guest'), old = guests.find(q => q.at === this.seat), next = guests.find(q => q.at !== this.seat && (!this.sid || q.w.id === this.sid));
      // The same player under a new label has reloaded the page.
      const g = next && (!old || this.sid === next.w.id) ? next : old;
      if (!g) { if (this.seat) { this.seat = ''; this.lose(); this.put(); } return; }
      if (g.at !== this.seat || g.w.again > this.epoch) { this.seat = g.at; this.sid = g.w.id; this.start(Math.max(Date.now(), this.epoch + 1, g.w.again)); return; }
      this.read(g.w);
      return;
    }
    const mine = peers.find(p => p.sameTab)?.peer, h = all.find(q => q.w.r === 'host');
    if (!h) { this.lose(); return; }
    if (h.w.seat !== mine) { if (h.w.sid && h.w.sid !== this.me.id && all.some(q => q.at === h.w.seat)) this.fail('That room already has two players.'); else if (h.w.seat && this.met) this.lose(); return; }
    if (h.w.e !== this.epoch) { this.start(h.w.e); }
    this.read(h.w);
  }
  private read(w: Wire): void {
    if (w.e !== this.epoch || !this.peer || !Array.isArray(w.m)) return;
    const done = w.a - this.first + 1;
    if (done > 0) { this.out.splice(0, done); this.first += done; if (this.out.length) this.put(); }
    const p = this.peer, had = this.got;
    for (let i = 0; i < w.m.length; i++) {
      if (w.f + i !== this.got + 1) continue;
      this.got++; this.part += String(w.m[i]).slice(1);
      if (w.m[i][0] !== '.') continue;
      const s = this.part; this.part = '';
      p.onmsg?.(JSON.parse(s) as Msg);
      if (this.peer !== p) return;
    }
    if (this.got !== had) this.put();
  }
  retry(): void { if (this.closed) return; if (this.host) { if (this.seat) this.start(Math.max(Date.now(), this.epoch + 1)); } else { this.again = this.epoch + 1; this.put(); } }
  free(): void { if (this.host) { this.sid = ''; this.put(); this.see(this.room.peers()); } }
  close(): void {
    if (this.closed) return;
    // The goodbye may still be on its way out.
    this.closed = true; clearTimeout(this.nobody); this.off(); const r = this.room; setTimeout(() => { if (owner.get(r) === this) void r.presence({ td: null }).catch(() => {}); }, 700);
  }
}

const NO = 'This page cannot connect players right now. Both of you must be signed in to Claude, and your friend must be invited by name. A public link is not enough.';
const platform = (): Platform | undefined => (globalThis as { claude?: Platform }).claude;
async function enter(): Promise<Lobby> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const api = await Promise.race([platform()?.use('room') ?? null, new Promise<null>(ok => { t = setTimeout(() => ok(null), 20000); })]); clearTimeout(t);
  if (!api) throw new Error(NO);
  return api;
}
export async function hostOnline(me: Me, code = ''): Promise<Room> {
  const c = code || Array.from(crypto.getRandomValues(new Uint8Array(5)), n => ABC[n % 32]).join('');
  return new PageRoom(await enter(), c, true, me);
}
export async function joinOnline(code: string, me: Me): Promise<Room> {
  if (!/^[A-Z2-9]{5}$/.test(code)) throw new Error('A code has five letters or digits.');
  return new PageRoom(await enter(), code, false, me);
}
