/**
 * Internet play. A small Firestore document introduces the two devices, after which they talk directly over WebRTC.
 * On the same Wi-Fi that traffic never leaves the house. If no direct path can be found, messages go through Firestore
 * instead: slower, but the game is turn-based and copes.
 *
 *   lobbies/{CODE}              who is here, the WebRTC offer and answer
 *   lobbies/{CODE}/wire/{side}  relayed messages from one side, only used without a direct path
 */
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { connectFirestoreEmulator, deleteDoc, doc, initializeFirestore, memoryLocalCache, onSnapshot, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc, type DocumentReference, type Firestore } from 'firebase/firestore';
import type { Room } from './link.ts';
import type { Msg, Peer } from './peer.ts';

export interface Me { id: string; name: string; critter: string }
interface Lobby {
  v: 2; host: string; hostName: string; guest: string | null; guestName: string; at: Timestamp | null; exp: Timestamp;
  /** Counts connection attempts. Offers, answers and relays belong to one of them. */
  epoch: number; offer: string; answer: string; answerFor: number; relay: number;
  /** The guest asks for attempt number `again`. */
  again: number;
}
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', HOURS = 12;
const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
/** How long a direct connection may take before we fall back to the relay. */
const DIRECT_MS = 9000;
const code5 = (): string => Array.from(crypto.getRandomValues(new Uint8Array(5)), n => ABC[n % 32]).join('');
const stale = (d: Lobby): boolean => !!d.at && Date.now() - d.at.toMillis() > HOURS * 3600_000;

let db: Promise<Firestore> | null = null;
/** Firebase Hosting serves this project's own settings, so none are kept in the repository. */
async function settings(): Promise<FirebaseOptions> {
  const built = import.meta.env.VITE_FIREBASE_CONFIG as string | undefined;
  if (built) return JSON.parse(built);
  try { const r = await fetch('/__/firebase/init.json', { cache: 'no-store' }); if (r.ok && r.headers.get('content-type')?.includes('json')) return await r.json(); } catch { /* handled below */ }
  throw new Error('Online play works on the hosted version of the game. Here, use Wi-Fi play instead.');
}
function store(): Promise<Firestore> {
  db ??= settings().then(c => {
    const fs = initializeFirestore(initializeApp(c), { localCache: memoryLocalCache() });
    if (c.projectId?.startsWith('demo-')) connectFirestoreEmulator(fs, location.hostname, 8080);
    return fs;
  });
  db.catch(() => { db = null; });
  return db;
}
/** Turns Firestore's errors into something a player can act on. */
async function friendly<T>(p: Promise<T>): Promise<T> {
  let t = 0;
  try { return await Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('No answer from the server. Check your connection and try again.')), 14000) as unknown as number; })]); }
  catch (e) {
    const c = (e as { code?: string }).code;
    if (c === 'permission-denied' || c === 'not-found' || c === 'failed-precondition') throw new Error('Online play is not switched on for this site yet. Whoever runs it needs to deploy the Firestore rules.');
    if (c === 'unavailable') throw new Error('Could not reach the server. Check your connection and try again.');
    if (c === 'resource-exhausted') throw new Error('The free online quota is used up for today. Wi-Fi play still works.');
    throw e;
  } finally { clearTimeout(t); }
}

// ---------------------------------------------------------------- peers
/** Data channels have a size limit that differs between browsers, so long messages travel in pieces. */
const PIECE = 48_000;
function direct(ch: RTCDataChannel): Peer {
  let n = 0; const parts = new Map<string, string[]>();
  const p: Peer = {
    kind: 'direct', rtt: 0, state: 'open', onmsg: null, onstate: null,
    send(m) { if (ch.readyState !== 'open') return; const s = JSON.stringify(m); try { if (s.length < PIECE) { ch.send(s); return; } const id = String(n++), c = Math.ceil(s.length / PIECE); for (let i = 0; i < c; i++) ch.send(`~${id},${i},${c},${s.slice(i * PIECE, (i + 1) * PIECE)}`); } catch { /* closing */ } },
    close() { p.state = 'closed'; ch.close(); },
  };
  ch.onmessage = e => {
    let s = String(e.data);
    if (s[0] === '~') { const [, id, i, c] = /^~(\d+),(\d+),(\d+),/.exec(s)!, l = parts.get(id) ?? []; l[Number(i)] = s.slice(s.indexOf(',', s.indexOf(',', s.indexOf(',') + 1) + 1) + 1); parts.set(id, l); if (l.filter(q => q !== undefined).length < Number(c)) return; parts.delete(id); s = l.join(''); }
    p.onmsg?.(JSON.parse(s) as Msg);
  };
  return p;
}

/** Messages through Firestore. Each side keeps its unconfirmed messages in one document, so nothing gets lost or reordered. */
function relay(ref: DocumentReference, host: boolean, epoch: number): Peer & { stop(): void } {
  const mine = doc(ref, 'wire', host ? 'host' : 'guest'), theirs = doc(ref, 'wire', host ? 'guest' : 'host');
  let out: { n: number; s: string }[] = [], n = 0, got = 0, told = 0, last = 0, timer = 0, open = true;
  const flush = (): void => { timer = 0; if (!open) return; last = performance.now(); told = got; setDoc(mine, { e: epoch, n, m: out.map(o => o.s), a: got }).catch(() => { if (open) soon(2000); }); };
  // Firestore is happiest with about one write a second per document.
  const soon = (extra = 0): void => { if (!timer && open) timer = setTimeout(flush, Math.max(extra, last + 950 - performance.now(), 0)) as unknown as number; };
  const un = onSnapshot(theirs, s => {
    const d = s.data() as { e: number; n: number; m: string[]; a: number } | undefined;
    if (!d || d.e !== epoch || !open) return;
    out = out.filter(o => o.n > d.a);
    const first = d.n - d.m.length + 1;
    d.m.forEach((q, i) => { if (first + i > got) { got = first + i; p.onmsg?.(JSON.parse(q) as Msg); } });
    if (got - told > 20 || d.m.some(q => q.length > 40_000)) soon();
  }, () => { if (open) { p.state = 'lost'; p.onstate?.('lost'); } });
  const stop = (): void => { open = false; clearTimeout(timer); un(); };
  const p: Peer & { stop(): void } = { kind: 'relay', rtt: 0, state: 'open', onmsg: null, onstate: null, send(m) { if (!open) return; out.push({ n: ++n, s: JSON.stringify(m) }); if (out.length > 300) out.splice(0, out.length - 300); soon(); }, close() { p.state = 'closed'; flush(); stop(); }, stop };
  return p;
}

// ---------------------------------------------------------------- the room
class OnlineRoom implements Room {
  code: string; host: boolean; url: string;
  onpeer: Room['onpeer'] = null; onstatus: Room['onstatus'] = null;
  private ref: DocumentReference; private me: Me;
  private un: () => void;
  private pc: RTCPeerConnection | null = null;
  private peer: (Peer & { stop?(): void }) | null = null;
  private epoch = 0; private timer = 0; private closed = false; private met = false; private wait = 0; private lastAgain = 0; private seat = ''; private gone = false;

  constructor(ref: DocumentReference, code: string, host: boolean, me: Me) {
    this.ref = ref; this.code = code; this.host = host; this.me = me; this.url = `${location.origin}/?join=${code}`;
    // Give the caller a moment to attach its handlers.
    this.un = () => {};
    setTimeout(() => { if (!this.closed) this.un = onSnapshot(ref, s => this.see(s.data() as Lobby | undefined), () => this.fail('The connection to the server was lost.')); }, 0);
  }
  private fail(why: string): void { if (!this.closed) this.onstatus?.('error', why); }

  private see(d: Lobby | undefined): void {
    if (this.closed) return;
    // A direct connection carries on without the document. Its last words arrive that way too.
    if (!d) { this.gone = true; if (this.peer?.kind !== 'direct' || this.peer.state !== 'open') this.fail('That room was closed.'); return; }
    if (this.host) {
      if (d.guest && (this.epoch === 0 || d.again > this.epoch || d.guest !== this.seat)) { this.seat = d.guest; void this.offer(Math.max(d.epoch, this.epoch, d.again - 1) + 1); return; }
      if (d.answerFor === this.epoch && d.answer && this.pc?.signalingState === 'have-local-offer') void this.pc.setRemoteDescription(JSON.parse(d.answer)).catch(() => {});
      return;
    }
    if (!d.guest && this.met) { void updateDoc(this.ref, { guest: this.me.id, guestName: this.me.name, again: d.epoch + 1 }).catch(() => {}); return; }
    if (d.guest !== this.me.id) { this.fail('That room already has two players.'); return; }
    if (d.epoch > this.epoch) {
      // We were away while the host gave up on a direct connection. Ask for a new attempt.
      if (d.relay === d.epoch && d.offer && this.lastAgain <= d.epoch) { this.lastAgain = d.epoch + 1; void updateDoc(this.ref, { again: d.epoch + 1 }).catch(() => {}); }
      else if (d.relay !== d.epoch && d.offer) void this.answer(d);
      else if (d.relay === d.epoch && !d.offer) { this.epoch = d.epoch; this.useRelay(); }
      return;
    }
    if (d.relay === this.epoch && this.epoch > 0 && this.peer?.state !== 'open') this.useRelay();
  }

  private reset(epoch: number): RTCPeerConnection | null {
    this.epoch = epoch; clearTimeout(this.timer); clearTimeout(this.wait);
    this.drop();
    if (typeof RTCPeerConnection === 'undefined') return null;
    const pc = this.pc = new RTCPeerConnection({ iceServers: ICE });
    pc.onconnectionstatechange = () => { if (this.pc === pc && (pc.connectionState === 'failed' || pc.connectionState === 'closed')) this.lost(epoch); };
    return pc;
  }
  private drop(): void { const p = this.peer, c = this.pc; this.peer = null; this.pc = null; if (p) { p.onstate = null; p.onmsg = null; p.stop?.(); } if (c) { c.onconnectionstatechange = null; c.ondatachannel = null; c.close(); } }
  private wire(ch: RTCDataChannel, epoch: number): void {
    // Closing a connection we have given up on also closes its channel. That must not touch whatever replaced it.
    const pc = this.pc, live = (): boolean => this.pc === pc && this.epoch === epoch;
    const up = (): void => { if (!live() || this.peer) return; clearTimeout(this.timer); this.met = true; this.peer = direct(ch); this.onpeer?.(this.peer); };
    ch.onopen = up; ch.onclose = () => { if (live()) this.lost(epoch); };
    if (ch.readyState === 'open') up();
  }
  /** All candidates travel with the offer or answer, which keeps this to one write each way. */
  private gathered(pc: RTCPeerConnection): Promise<void> { return new Promise(ok => { if (pc.iceGatheringState === 'complete') { ok(); return; } const t = setTimeout(ok, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); }); }

  private async offer(epoch: number): Promise<void> {
    const pc = this.reset(epoch);
    try {
      if (!pc) { await updateDoc(this.ref, { epoch, offer: '', answer: '', answerFor: 0, relay: epoch }); this.useRelay(); return; }
      this.wire(pc.createDataChannel('game', { ordered: true }), epoch);
      await pc.setLocalDescription(await pc.createOffer());
      await this.gathered(pc);
      if (this.epoch !== epoch || this.closed) return;
      await updateDoc(this.ref, { epoch, offer: JSON.stringify(pc.localDescription), answer: '', answerFor: 0, relay: 0 });
      if (this.epoch !== epoch || this.closed || this.peer) return;
      this.timer = setTimeout(() => { if (this.epoch === epoch && !this.peer && !this.closed) void updateDoc(this.ref, { relay: epoch }).then(() => { if (this.epoch === epoch && !this.peer) this.useRelay(); }).catch(() => {}); }, DIRECT_MS) as unknown as number;
    } catch { if (this.epoch === epoch) this.lost(epoch); }
  }
  private async answer(d: Lobby): Promise<void> {
    const epoch = d.epoch, pc = this.reset(epoch);
    if (!pc) return;                       // the host switches to the relay when no answer comes
    try {
      pc.ondatachannel = e => this.wire(e.channel, epoch);
      await pc.setRemoteDescription(JSON.parse(d.offer));
      await pc.setLocalDescription(await pc.createAnswer());
      await this.gathered(pc);
      if (this.epoch === epoch && !this.closed) await updateDoc(this.ref, { answer: JSON.stringify(pc.localDescription), answerFor: epoch });
    } catch { /* same: the relay takes over */ }
  }
  private useRelay(): void { if (this.closed || this.peer?.state === 'open') return; const e = this.epoch; this.drop(); clearTimeout(this.timer); this.met = true; this.peer = relay(this.ref, this.host, e); this.onpeer?.(this.peer); }

  private lost(epoch: number): void {
    if (this.epoch !== epoch || this.closed) return;
    const p = this.peer; this.peer = null;
    if (p) { p.state = 'lost'; p.onstate?.('lost'); p.stop?.(); this.onstatus?.('lost'); }
    if (this.gone) { this.fail('That room was closed.'); return; }
    clearTimeout(this.wait);
    this.wait = setTimeout(() => this.retry(), 1200) as unknown as number;
  }
  /** Starts a new attempt. Also called when the other side has gone quiet. */
  retry(): void {
    if (this.closed) return;
    if (this.host) { if (this.epoch) void this.offer(this.epoch + 1); return; }
    if (this.lastAgain <= this.epoch) { this.lastAgain = this.epoch + 1; void updateDoc(this.ref, { again: this.epoch + 1 }).catch(() => { this.lastAgain = 0; }); }
  }
  free(): void { if (this.host && !this.closed) { this.seat = ''; void updateDoc(this.ref, { guest: null, guestName: '' }).catch(() => {}); } }
  close(): void {
    if (this.closed) return;
    this.closed = true; clearTimeout(this.timer); clearTimeout(this.wait); this.un();
    this.peer?.close(); this.pc?.close(); this.peer = null; this.pc = null;
    // Tidy up after ourselves. The host owns the room; a guest who never got in frees the seat.
    if (this.host) { for (const s of ['host', 'guest']) void deleteDoc(doc(this.ref, 'wire', s)).catch(() => {}); void deleteDoc(this.ref).catch(() => {}); }
    else if (!this.met) void updateDoc(this.ref, { guest: null, guestName: '' }).catch(() => {});
  }
}

// ---------------------------------------------------------------- opening and joining
/** Opens a room. With a code, takes back a room this player already hosts. */
export async function hostOnline(me: Me, code = ''): Promise<Room> {
  const fs = await store();
  const fresh = (): Omit<Lobby, 'at'> & { at: unknown } => ({ v: 2, host: me.id, hostName: me.name, guest: null, guestName: '', at: serverTimestamp(), exp: Timestamp.fromMillis(Date.now() + 24 * 3600_000), epoch: 0, offer: '', answer: '', answerFor: 0, relay: 0, again: 0 });
  for (let i = 0; i < 6; i++) {
    const c = code || code5(), ref = doc(fs, 'lobbies', c);
    const r = await friendly(runTransaction(fs, async tx => {
      const s = await tx.get(ref), d = s.data() as Lobby | undefined;
      if (d && code && d.host === me.id) { tx.update(ref, { again: d.epoch + 1 }); return true; }
      if (d && !stale(d)) return false;
      tx.set(ref, fresh());
      return true;
    }));
    if (r) return new OnlineRoom(ref, c, true, me);
    if (code) throw new Error('Somebody else is using that code.');
  }
  throw new Error('Could not find a free code. Try again.');
}
export async function joinOnline(code: string, me: Me): Promise<Room> {
  if (!/^[A-Z2-9]{5}$/.test(code)) throw new Error('A code has five letters or digits.');
  const fs = await store(), ref = doc(fs, 'lobbies', code);
  const r = await friendly(runTransaction(fs, async tx => {
    const s = await tx.get(ref), d = s.data() as Lobby | undefined;
    if (!d || stale(d)) return 'No room with that code. Check the letters and try again.';
    if (d.host === me.id) return 'That is your own room. Open the game on another device.';
    if (d.guest && d.guest !== me.id) return 'That room already has two players.';
    tx.update(ref, { guest: me.id, guestName: me.name, ...(d.guest ? { again: d.epoch + 1 } : {}) });
    return '';
  }));
  if (r) throw new Error(r);
  return new OnlineRoom(ref, code, false, me);
}
