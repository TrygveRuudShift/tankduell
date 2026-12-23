/** Wi-Fi play. The game's own small server (`npm start`) introduces two devices and passes their messages along. */
import type { Room } from './link.ts';
import type { Msg, Peer } from './peer.ts';

export interface LanInfo { name: string; urls: string[]; rooms: { code: string; name: string; critter: string; open: boolean }[] }
/** Null when this page was not served by the Wi-Fi server. */
export async function lanInfo(): Promise<LanInfo | null> {
  try { const r = await fetch('/lan/info', { cache: 'no-store', signal: AbortSignal.timeout(2500) }); if (!r.ok || !r.headers.get('content-type')?.includes('json')) return null; const j = await r.json(); return Array.isArray(j?.urls) ? (j as LanInfo) : null; } catch { return null; }
}

type Ctl = { t: 'room'; code: string } | { t: 'peer' } | { t: 'gone' } | { t: 'err'; why: string } | { t: 'msg'; m: Msg };

/** Opens a room, or joins one by its code. `host` with a code takes back a room this player already hosts. */
export function lanRoom(o: { code?: string; host?: boolean; id: string; name: string; critter: string }): Promise<Room> {
  const host = o.host ?? !o.code;
  return new Promise((resolve, reject) => {
    let ws: WebSocket, peer: Peer | null = null, closed = false, tries = 0, done = false, timer = 0;
    const room: Room = { code: o.code ?? '', host, url: '', onpeer: null, onstatus: null, retry() { ws?.close(); }, close() { closed = true; clearTimeout(timer); ws?.close(); } };
    const drop = (): void => { if (peer) { peer.state = 'lost'; peer.onstate?.('lost'); peer = null; room.onstatus?.('lost'); } };
    const connect = (): void => {
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/lan/ws`);
      ws.onopen = () => { tries = 0; ws.send(JSON.stringify({ t: host ? 'host' : 'join', code: room.code, id: o.id, name: o.name, critter: o.critter })); };
      ws.onmessage = e => {
        const m = JSON.parse(e.data as string) as Ctl;
        if (m.t === 'msg') { peer?.onmsg?.(m.m); return; }
        if (m.t === 'room') { room.code = m.code; room.url = `${location.origin}/?join=${m.code}`; if (!done) { done = true; resolve(room); } room.onstatus?.('waiting'); return; }
        if (m.t === 'peer') {
          const sock = ws;
          peer = { kind: 'lan', rtt: 0, state: 'open', onmsg: null, onstate: null, send: q => { if (sock.readyState === 1) sock.send(JSON.stringify({ t: 'msg', m: q })); }, close: () => {} };
          // Give whoever asked for the room a moment to listen.
          queueMicrotask(() => peer && room.onpeer?.(peer));
          return;
        }
        if (m.t === 'gone') { drop(); return; }
        if (m.t === 'err') { closed = true; if (!done) { done = true; reject(new Error(m.why)); } else room.onstatus?.('error', m.why); ws.close(); }
      };
      ws.onclose = () => { drop(); if (closed) return; if (!done && tries > 2) { done = true; closed = true; reject(new Error('Could not reach the game server on this network.')); return; } tries++; timer = setTimeout(connect, Math.min(4000, 400 * tries)) as unknown as number; };
    };
    connect();
  });
}
