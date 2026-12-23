/**
 * The connection to the other player, whichever way it was made. Greets them, keeps their profile, answers pings, sorts
 * messages into lobby talk and match traffic, and survives the connection dropping and coming back.
 */
import { cleanProfile, cleanUp, type Profile, type Upgrades } from '../game/progress.ts';
import { isMatchMsg, type LobbyMsg, type Msg, type Peer, type Tagged } from './peer.ts';

export type LinkStatus = 'off' | 'opening' | 'waiting' | 'joining' | 'joined' | 'lost' | 'error';
/** One way of meeting: the Wi-Fi server or the internet. */
export interface Room {
  code: string; host: boolean;
  /** Address to open on the other device, if there is one. */
  url: string;
  onpeer: ((p: Peer) => void) | null;
  onstatus: ((s: 'waiting' | 'lost' | 'error', why?: string) => void) | null;
  /** The other side has gone quiet. Set up the connection again. */
  retry(): void;
  /** The guest has been gone for a while. Let them back in even if they come from another browser. */
  free?(): void;
  close(): void;
}
export interface Them { id: string; p: Profile; up: Upgrades; playing: boolean }
/** Both sides must run exactly the same rules, or their worlds would drift apart. */
export const PROTO = typeof __SIM_HASH__ === 'string' ? __SIM_HASH__ : 'dev';

export class Link {
  status: LinkStatus = 'off';
  via: 'lan' | 'online' | '' = '';
  room: Room | null = null;
  peer: Peer | null = null;
  them: Them | null = null;
  error = '';
  /** Milliseconds since we last heard anything. */
  quiet = 0;
  me: () => { id: string; p: Profile; up: Upgrades; playing: boolean };
  onchange: (() => void) | null = null;
  onlobby: ((m: LobbyMsg) => void) | null = null;
  onmatch: ((m: Tagged) => void) | null = null;
  /** First hello of a new partner, or the same one coming back. */
  onjoin: ((again: boolean) => void) | null = null;
  onlost: (() => void) | null = null;
  private pinged = 0;
  private lastId = '';
  /** Seconds since the connection dropped. */
  private away = 0;

  constructor(me: Link['me']) { this.me = me; }
  get joined(): boolean { return this.status === 'joined'; }
  /** In a party, even if the connection is down right now. */
  get paired(): boolean { return !!this.them && (this.status === 'joined' || this.status === 'lost'); }
  get host(): boolean { return this.room?.host ?? true; }

  async open(via: 'lan' | 'online', make: () => Promise<Room>, joining: boolean): Promise<void> {
    this.close();
    this.via = via; this.status = joining ? 'joining' : 'opening'; this.error = '';
    this.onchange?.();
    try {
      const r = await make();
      if (this.via !== via || (this.status as LinkStatus) === 'off') { r.close(); return; }
      this.room = r;
      r.onpeer = p => this.attach(p);
      r.onstatus = (s, why) => {
        if (s === 'waiting') { if (!this.them) this.status = joining ? 'joining' : 'waiting'; }
        else if (s === 'error') { this.status = 'error'; this.error = why ?? 'Something went wrong.'; }
        else this.lose();
        this.onchange?.();
      };
      if (!joining && this.status === 'opening') this.status = 'waiting';
    } catch (e) { this.status = 'error'; this.error = e instanceof Error ? e.message : String(e); }
    this.onchange?.();
  }

  attach(p: Peer): void {
    // A second connection means the other side started over, even if we had not noticed them leaving.
    if (this.peer && this.peer !== p) { this.peer.onmsg = this.peer.onstate = null; this.peer.close(); this.lose(); }
    this.peer = p; this.quiet = 0;
    p.onmsg = m => this.receive(m);
    p.onstate = s => { if (s !== 'open' && this.peer === p) this.lose(); };
    this.hello();
  }
  private hello(): void { const m = this.me(); this.peer?.send({ k: 'hello', v: PROTO, id: m.id, p: m.p, up: m.up, playing: m.playing }); }
  private lose(): void { if (this.status !== 'joined') return; this.status = 'lost'; this.away = 0; this.onlost?.(); this.onchange?.(); }

  private receive(m: Msg): void {
    this.quiet = 0;
    if (m.k === 'ping') { this.peer?.send({ k: 'pong', t: m.t }); return; }
    if (m.k === 'pong') { if (this.peer) { const r = performance.now() - m.t; this.peer.rtt = this.peer.rtt ? this.peer.rtt * 0.7 + r * 0.3 : r; } return; }
    if (isMatchMsg(m)) { this.onmatch?.(m); return; }
    if (m.k === 'hello') {
      if (m.v !== PROTO) { this.status = 'error'; this.error = 'You two have different versions of the game. Reload the page on both devices.'; this.room?.close(); this.room = null; this.peer = null; this.onchange?.(); return; }
      const again = this.lastId === m.id && !!this.them, first = this.status !== 'joined';
      this.them = { id: String(m.id).slice(0, 40), p: cleanProfile(m.p), up: cleanUp(m.up), playing: !!m.playing }; this.lastId = m.id;
      this.status = 'joined';
      if (first) { this.hello(); this.onjoin?.(again); }
      this.onchange?.();
      return;
    }
    if (m.k === 'me' && this.them) { this.them.p = cleanProfile(m.p); this.them.up = cleanUp(m.up); }
    if (m.k === 'full') { this.status = 'error'; this.error = 'That room already has two players.'; this.onchange?.(); return; }
    if (m.k === 'bye') { const n = this.them?.p.name; this.close(); this.onlobby?.(m); void n; return; }
    this.onlobby?.(m);
    this.onchange?.();
  }
  send(m: Msg): void { this.peer?.send(m); }
  /** Our look or name changed. */
  tellMe(): void { const m = this.me(); this.send({ k: 'me', p: m.p, up: m.up }); }

  /** Call about every frame. Pings, and notices when the other side has gone silent. */
  tick(dt: number): void {
    if (this.status === 'lost') { const was = this.away; this.away += dt; if (was < 25 && this.away >= 25) this.room?.free?.(); }
    if (!this.peer || this.status !== 'joined') return;
    this.quiet += dt * 1000; this.pinged += dt;
    const relay = this.peer.kind === 'relay';
    if (this.pinged > (relay ? 8 : 2)) { this.pinged = 0; this.peer.send({ k: 'ping', t: performance.now() }); }
    if (this.quiet > (relay ? 26000 : 7000)) { this.lose(); this.room?.retry(); }
  }
  close(): void {
    if (this.peer) { this.peer.send({ k: 'bye' }); this.peer.onmsg = this.peer.onstate = null; const p = this.peer; setTimeout(() => p.close(), 150); }
    const r = this.room; if (r) { r.onpeer = r.onstatus = null; setTimeout(() => r.close(), 200); }
    this.peer = null; this.room = null; this.them = null; this.status = 'off'; this.via = ''; this.error = ''; this.lastId = '';
    this.onchange?.();
  }
}
