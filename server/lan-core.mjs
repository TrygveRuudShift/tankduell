/**
 * Introduces two devices on the same network and passes their messages along. Knows nothing about the game itself.
 * Used by `npm start` and by the development server.
 */
import { randomInt } from 'node:crypto';
import { networkInterfaces, hostname } from 'node:os';
import { WebSocketServer } from 'ws';

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const KEEP = 10 * 60_000, MAX_ROOMS = 200, MAX_BYTES = 6_000_000;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').slice(0, n);

/** Addresses other devices can use, home networks first. */
export function lanUrls(port) {
  const out = [];
  for (const [name, list] of Object.entries(networkInterfaces())) for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push({ url: `http://${a.address}:${port}`, k: (/^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(a.address) ? 0 : 2) + (/docker|veth|br-|vmnet|vbox|utun|tun|tap|wsl/i.test(name) ? 1 : 0) });
  return out.sort((a, b) => a.k - b.k).map(o => o.url);
}

export class LanRooms {
  rooms = new Map();
  /** @type {WebSocketServer | null} */
  wss = null;
  constructor(port) { this.port = port; this.sweep = setInterval(() => this.clean(), 60_000); this.sweep.unref(); }
  clean() { const now = Date.now(); for (const [c, r] of this.rooms) if (!r.host.ws && !r.guest?.ws && now - r.seen > KEEP) this.rooms.delete(c); }
  code() { for (;;) { let c = ''; for (let i = 0; i < 4; i++) c += ABC[randomInt(ABC.length)]; if (!this.rooms.has(c)) return c; } }
  info() { return { name: hostname(), urls: lanUrls(this.port()), rooms: [...this.rooms.values()].filter(r => r.host.ws && !r.guest?.ws).map(r => ({ code: r.code, name: r.host.name, critter: r.host.critter, open: true })) }; }

  /** Adds the WebSocket endpoint to a running http server. */
  attach(http) {
    const wss = this.wss = new WebSocketServer({ noServer: true, maxPayload: MAX_BYTES });
    http.on('upgrade', (req, sock, head) => { if (String(req.url).split('?')[0] !== '/lan/ws') return; wss.handleUpgrade(req, sock, head, ws => this.client(ws)); });
    // Drop devices that vanished without saying goodbye.
    const beat = setInterval(() => { for (const ws of wss.clients) { if (ws.dead) { ws.terminate(); continue; } ws.dead = true; ws.ping(); } }, 8000); beat.unref();
    return this;
  }

  client(ws) {
    let room = null, side = '';
    const tell = (to, m) => { if (to?.readyState === 1) to.send(JSON.stringify(m)); };
    const err = (why, gone = false) => { tell(ws, { t: 'err', why, gone }); ws.close(); };
    const other = () => (side === 'host' ? room.guest : room.host);
    ws.on('pong', () => { ws.dead = false; });
    ws.on('error', () => {});
    ws.on('message', data => {
      ws.dead = false;
      let m; try { m = JSON.parse(String(data)); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'msg') { if (room) { room.seen = Date.now(); tell(other()?.ws, m); } return; }
      if (room || (m.t !== 'host' && m.t !== 'join')) return;
      const me = { id: text(m.id, 40), name: text(m.name, 16) || 'Player', critter: text(m.critter, 12), ws }, code = text(m.code, 8).toUpperCase();
      if (!me.id) return err('That did not work. Reload the page and try again.');
      if (m.t === 'host') {
        room = code ? this.rooms.get(code) : null;
        if (room && room.host.id !== me.id) return err('Somebody else is using that code.');
        if (!room) { if (this.rooms.size >= MAX_ROOMS) this.clean(); if (this.rooms.size >= MAX_ROOMS) return err('Too many rooms are open. Try again in a minute.'); const c = code || this.code(); room = { code: c, host: me, guest: null, seen: Date.now() }; this.rooms.set(c, room); }
        else { room.host.ws?.terminate(); room.host = me; }
        side = 'host';
      } else {
        room = this.rooms.get(code);
        if (!room) return err('No room with that code. Check the letters and try again.', true);
        if (room.host.id === me.id) { room = null; return err('That is your own room. Open the game on another device.'); }
        if (room.guest?.ws && room.guest.id !== me.id) { room = null; return err('That room already has two players.'); }
        room.guest?.ws?.terminate(); room.guest = me; side = 'guest';
      }
      room.seen = Date.now();
      tell(ws, { t: 'room', code: room.code });
      if (room.host.ws && room.guest?.ws) { tell(room.host.ws, { t: 'peer' }); tell(room.guest.ws, { t: 'peer' }); }
    });
    ws.on('close', () => {
      if (!room) return;
      const me = side === 'host' ? room.host : room.guest;
      if (me?.ws !== ws) return;
      me.ws = null; room.seen = Date.now();
      tell(other()?.ws, { t: 'gone' });
    });
  }
}
