/** Wi-Fi rooms over real sockets: meeting, being refused, coming back, and a whole match with the server restarting halfway. */
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { slot, type MatchChoice } from '../src/game/config.ts';
import { Session, type SessionView } from '../src/game/session.ts';
import { lanRoom } from '../src/net/lan.ts';
import { Link } from '../src/net/link.ts';
import type { Tagged } from '../src/net/peer.ts';
import { LanRooms } from '../server/lan-core.mjs';

const nap = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));
async function until(what: string, f: () => boolean, ms = 6000): Promise<void> { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) assert.fail(`timed out: ${what}`); await nap(5); } }

let port = 0;
async function serve(at = 0): Promise<{ http: Server; rooms: LanRooms; stop(): Promise<void> }> {
  const http = createServer((_q, r) => r.end()), rooms = new LanRooms(() => port);
  rooms.attach(http);
  await new Promise<void>(ok => http.listen(at, '127.0.0.1', ok));
  port = (http.address() as AddressInfo).port;
  Object.assign(globalThis, { location: { protocol: 'http:', host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}` } });
  return { http, rooms, stop: async () => { for (const c of rooms.wss!.clients) c.terminate(); await new Promise(ok => { http.close(ok); http.closeAllConnections(); }); } };
}
const who = (id: string, name: string, critter = 'fox') => ({ id, p: { name, critter, paint: 'classic', hat: 'none', trail: 'smoke' }, up: { armor: 0, engine: 0, power: 0, shield: 0 }, playing: false });
function device(id: string, name: string, critter?: string): Link { const me = who(id, name, critter); return new Link(() => me); }
const open = (l: Link, code = '', host = !code): Promise<void> => { const m = l.me(); return l.open('lan', () => lanRoom({ code, host, id: m.id, name: m.p.name, critter: m.p.critter }), !host); };

test('two devices meet, and the room is listed until it is full', async () => {
  const s = await serve(), a = device('a1', 'Ada'), b = device('b1', 'Bo', 'penguin');
  await open(a); assert.equal(a.status, 'waiting'); assert.match(a.room!.code, /^[A-Z2-9]{4}$/);
  assert.deepEqual(s.rooms.info().rooms.map(r => r.name), ['Ada']);
  await open(b, a.room!.code); await until('both joined', () => a.joined && b.joined);
  assert.equal(a.them!.p.name, 'Bo'); assert.equal(b.them!.p.critter, 'fox'); assert.equal(s.rooms.info().rooms.length, 0);
  a.close(); await until('guest hears the goodbye', () => b.status === 'off');
  b.close(); await nap(260); await s.stop();
});
test('wrong codes, full rooms and strange profiles are handled', async () => {
  const s = await serve(), a = device('a2', 'Ada'), b = device('b2', 'Bo'), c = device('c2', 'Cy');
  await open(c, 'ZZZZ'); assert.equal(c.status, 'error'); assert.match(c.error, /No room/);
  await open(a);
  await open(b, a.room!.code); await until('joined', () => a.joined && b.joined);
  await open(c, a.room!.code); assert.equal(c.status, 'error'); assert.match(c.error, /two players/);
  b.send({ k: 'me', p: { name: '<b>Long name that never ends</b>', critter: 'dragon', paint: '"><script>', hat: 5, trail: null } as never, up: { armor: 99, power: -4 } as never });
  await until('profile arrives', () => a.them!.p.name !== 'Bo');
  assert.deepEqual(a.them!.p, { name: 'bLong name tha', critter: 'fox', paint: 'classic', hat: 'none', trail: 'smoke' });
  assert.deepEqual(a.them!.up, { armor: 4, engine: 0, power: 0, shield: 0 });
  a.close(); b.close(); c.close(); await nap(260); await s.stop();
});
test('a guest who reloads, or comes back in another browser, gets the seat again', async () => {
  const s = await serve(), a = device('a3', 'Ada'), b = device('b3', 'Bo'); let back = 0, lost = 0;
  a.onjoin = again => { if (again) back++; }; a.onlost = () => { lost++; };
  await open(a); const code = a.room!.code;
  await open(b, code); await until('joined', () => a.joined && b.joined);
  b.room!.close(); await until('host notices', () => a.status === 'lost');
  const b2 = device('b3', 'Bo'); await open(b2, code); await until('back again', () => a.joined && b2.joined); assert.equal(back, 1);
  b2.room!.close(); await until('host notices again', () => a.status === 'lost'); assert.equal(lost, 2);
  const other = device('b3-phone', 'Bo'); await open(other, code); await until('other browser joined', () => a.joined && other.joined);
  a.close(); other.close(); await nap(260); await s.stop();
});
test('odd requests do not bring the server down', async () => {
  const s = await serve();
  const ws = new WebSocket(`ws://127.0.0.1:${port}/lan/ws`); await new Promise(ok => { ws.onopen = ok; });
  for (const m of ['', '{', 'null', '5', '[]', '{"t":"host"}', '{"t":"msg"}', '{"t":"join","code":{"a":1}}']) ws.send(m);
  await nap(60);
  const a = device('a4', 'Ada'); await open(a); assert.equal(a.status, 'waiting');
  a.close(); ws.close(); await nap(260); await s.stop();
});

test('a whole match survives the server restarting', async () => {
  let s = await serve(); const at = port, view = (): SessionView => ({ aims: new Map(), guideFor: -1, guideSeconds: 1, timeScale: 1, load() {}, tick() {}, frame() {}, emote() {} });
  const choice: MatchChoice = { mode: 'duel', map: 'apple', rules: { rounds: 1, hp: 60 }, mutators: [], seed: 77, slots: [slot('Ada', 0, 'fox'), slot('Bo', 1, 'penguin')] };
  const links = [device('a5', 'Ada'), device('b5', 'Bo')], games: Session[] = [];
  await open(links[0]); await open(links[1], links[0].room!.code); await until('joined', () => links.every(l => l.joined));
  links.forEach((l, i) => {
    const g = new Session({ choice: structuredClone(choice), local: [i], host: i === 0, peer: l.peer, view: view(), friend: true }); games.push(g);
    l.onmatch = m => g.receive(m as Tagged); l.onlost = () => g.drop(); l.onjoin = () => { g.o.peer = l.peer; g.back(false); };
  });
  games.forEach(g => g.start());
  let n = 0, cut = false;
  while (games.some(g => g.stage !== 'over') && n < 60_000) {
    n++;
    for (const g of games) { const a = g.cur, t = g.actor; if (a && t && g.turnSlot >= 0 && g.world.s.phase === 'aim' && g.world.s.pt > 20) { const foe = g.world.s.tanks.find(q => q.team !== t.team)!, d = foe.x - t.x; a.a = d > 0 ? 55 : 125; a.p = Math.min(100, Math.sqrt(Math.abs(d) * 25 / 0.94) / 76 * 100 + ((n % 7) - 3)); g.fire(); } g.frame(1 / 60); }
    await new Promise(r => setImmediate(r));
    if (!cut && games[0].world.s.turn >= 3) { cut = true; await s.stop(); await until('both notice', () => links.every(l => l.status === 'lost')); s = await serve(at); await until('both are back', () => links.every(l => l.joined), 15_000); }
  }
  assert.ok(cut, 'the server was restarted'); assert.ok(games.every(g => g.stage === 'over'), `finished (${games.map(g => `${g.world.s.phase} turn ${g.world.s.turn}`)})`);
  assert.equal(games[0].report!.winner, games[1].report!.winner);
  const [x, y] = games.map(g => g.world); while (x.s.tick < y.s.tick) x.step(); while (y.s.tick < x.s.tick) y.step();
  assert.equal(x.hash(), y.hash(), 'both devices end in the same world');
  for (const l of links) l.close(); await nap(260); await s.stop();
});
