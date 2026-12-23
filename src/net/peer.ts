/** What two connected games say to each other. Every transport (Wi-Fi server, WebRTC, Firestore relay) carries these as JSON. */
import type { MatchChoice } from '../game/config.ts';
import type { Profile, Upgrades } from '../game/progress.ts';
import type { Cmd } from '../sim/types.ts';

export type LinkKind = 'lan' | 'direct' | 'relay' | 'loop';
export type LinkState = 'open' | 'lost' | 'closed';

export type MatchMsg =
  /** Commands with their ticks, and how far the sender has simulated. */
  | { k: 's'; r: number; h: number; c?: [number, Cmd][] }
  | { k: 'aim'; r: number; id: number; w: string; a: number; p: number; x: number; y: number }
  | { k: 'bar'; r: number; n: number; s: number; v: unknown }
  | { k: 'hash'; r: number; n: number; h: number }
  | { k: 'need' }
  | { k: 'snap'; choice: MatchChoice; r: number; wins: number[]; first: number; snap: string }
  | { k: 'emote'; s: number; i: number }
  | { k: 'next'; r: number; s: number[]; buy: Record<number, Record<string, number>> };
export type LobbyMsg =
  | { k: 'hello'; v: string; id: string; p: Profile; up: Upgrades; playing: boolean }
  | { k: 'me'; p: Profile; up: Upgrades }
  /** The host's setup screen, so the guest sees what is being picked. */
  | { k: 'set'; screen: string; choice: Omit<MatchChoice, 'slots'> }
  | { k: 'idea'; mode: string; map?: string; mission?: string }
  | { k: 'go'; choice: MatchChoice }
  | { k: 'menu' }
  | { k: 'again' }
  | { k: 'full' }
  | { k: 'bye' };
export type NetMsg = { k: 'ping'; t: number } | { k: 'pong'; t: number };
/** Match messages carry the match's seed as `g`, so stragglers from the last match cannot leak into the next one. */
export type Tagged = MatchMsg & { g?: number };
export type Msg = Tagged | LobbyMsg | NetMsg;
export const isMatchMsg = (m: Msg): m is Tagged => m.k === 's' || m.k === 'aim' || m.k === 'bar' || m.k === 'hash' || m.k === 'need' || m.k === 'snap' || m.k === 'emote' || m.k === 'next';

export interface Peer {
  kind: LinkKind;
  /** Round trip in milliseconds, 0 = not measured yet. */
  rtt: number;
  state: LinkState;
  send(m: Msg): void;
  close(): void;
  onmsg: ((m: Msg) => void) | null;
  onstate: ((s: LinkState) => void) | null;
}

/** Two ends in the same page. Used by tests, with optional delay and jitter in milliseconds. */
export function loopback(delay = 0, jitter = 0, kind: LinkKind = 'loop'): [Peer, Peer] {
  const mk = (): Peer => ({ kind, rtt: delay * 2, state: 'open', send: () => {}, close: () => {}, onmsg: null, onstate: null });
  const a = mk(), b = mk();
  const wire = (from: Peer, to: Peer): void => {
    let last = 0;
    from.send = m => {
      if (from.state !== 'open') return;
      const s = JSON.stringify(m), at = Math.max(last, performance.now() + delay + Math.random() * jitter);
      last = at;                                  // stays in order, like every real transport here
      if (!delay && !jitter) { queueMicrotask(() => to.onmsg?.(JSON.parse(s))); return; }
      setTimeout(() => { if (to.state === 'open') to.onmsg?.(JSON.parse(s)); }, at - performance.now());
    };
    from.close = () => { from.state = to.state = 'closed'; from.onstate?.('closed'); to.onstate?.('closed'); };
  };
  wire(a, b); wire(b, a);
  return [a, b];
}
