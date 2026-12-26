/** Two devices inside a Claude page: a small shared state that only promises the latest version, and labels that change on reload. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostOnline, joinOnline, pieces, type Lobby, type Sharer } from '../src/net/page.ts';
import type { Msg, Peer } from '../src/net/peer.ts';
import type { Room } from '../src/net/link.ts';

type Seat = { peer: string; presence: Record<string, unknown>; fns: Set<(c: { peers: readonly Sharer[] }) => void> };
let n = 0, biggest = 0; const all = new Set<Seat>();
const wait = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));
/** Like the platform: only the newest state arrives, some of the ones between are skipped. */
Object.assign(globalThis, { claude: { use: async (): Promise<Lobby> => {
  const me: Seat = { peer: `p${++n}`, presence: {}, fns: new Set() }; all.add(me);
  const view = (s: Seat): Sharer[] => [...all].map(q => ({ peer: q.peer, sameTab: q === s, presence: q.presence }));
  let due = 0; const tell = (): void => { if (due) return; due = setTimeout(() => { due = 0; for (const s of all) s.fns.forEach(f => f({ peers: view(s) })); }, 10 + Math.random() * 90) as unknown as number; };
  tell();
  return { presence: async p => { const s = JSON.stringify({ ...me.presence, ...p }), b = new TextEncoder().encode(s).length; biggest = Math.max(biggest, b); if (b > 4096) throw new Error('too big'); me.presence = JSON.parse(s); tell(); }, peers: () => view(me), onPeers: f => { me.fns.add(f); tell(); return () => { me.fns.delete(f); }; }, };
} } });
const who = (id: string) => ({ id, name: id, critter: 'fox' });
const got = (r: Room): { peers: Peer[]; msgs: Msg[]; status: string[] } => { const o = { peers: [] as Peer[], msgs: [] as Msg[], status: [] as string[] }; r.onpeer = p => { o.peers.push(p); p.onmsg = m => o.msgs.push(m); }; r.onstatus = (s, w) => o.status.push(w ?? s); return o; };
const until = async (f: () => unknown, what: string): Promise<void> => { for (let i = 0; i < 400; i++) { if (f()) return; await wait(20); } assert.fail(`waited too long for ${what}`); };

test('messages arrive once, in order and whole, also long ones', async () => {
  const h = await hostOnline(who('ada')), a = got(h), g = await joinOnline(h.code, who('bo')), b = got(g);
  await until(() => a.peers.length && b.peers.length, 'both sides');
  const big = 'æ"\\🦊'.repeat(4000);
  for (let i = 0; i < 40; i++) { a.peers[0].send({ k: 'emote', s: 0, i }); b.peers[0].send({ k: 'emote', s: 1, i }); }
  a.peers[0].send({ k: 'idea', mode: big }); a.peers[0].send({ k: 'menu' });
  await until(() => b.msgs.at(-1)?.k === 'menu' && a.msgs.length === 40, 'everything');
  assert.deepEqual(b.msgs.slice(0, 40).map(m => (m as { i: number }).i), [...Array(40).keys()]); assert.equal((b.msgs[40] as { mode: string }).mode, big); assert.equal(b.msgs.length, 42);
  assert.ok(biggest <= 4096, `${biggest} bytes`);
  const c = got(await joinOnline(h.code, who('eve'))); await until(() => c.status.length, 'the refusal'); assert.match(c.status[0], /two players/);
  h.close(); g.close();
});
test('a reloaded guest gets back in, and so does a new one once the seat is free', async () => {
  const h = await hostOnline(who('ada')), a = got(h), g = await joinOnline(h.code, who('bo')); got(g); await until(() => a.peers.length === 1, 'the guest');
  g.close(); await until(() => a.status.includes('lost'), 'the loss');
  const g2 = await joinOnline(h.code, who('bo')), b = got(g2); await until(() => b.peers.length, 'the way back'); b.peers.at(-1)!.send({ k: 'menu' }); await until(() => a.msgs.at(-1)?.k === 'menu', 'a message');
  g2.close(); await wait(900); const c = got(await joinOnline(h.code, who('cy'))); await wait(300); assert.equal(c.peers.length, 0); h.free!(); await until(() => c.peers.length, 'the freed seat'); h.close();
});
test('a new attempt can start from either side', async () => {
  const h = await hostOnline(who('ada')), a = got(h), g = await joinOnline(h.code, who('bo')), b = got(g); await until(() => a.peers.length && b.peers.length, 'both');
  g.retry(); await until(() => a.peers.length === 2 && b.peers.length === 2, 'the guest asking'); h.retry(); await until(() => a.peers.length === 3 && b.peers.length === 3, 'the host asking'); a.peers[2].send({ k: 'menu' }); await until(() => b.msgs.length === 1, 'a message'); h.close(); g.close();
});
test('pieces fit their limit', () => { const s = '"\\ø'.repeat(3000), p = pieces(s); assert.equal(p.map(q => q.slice(1)).join(''), s); assert.ok(p.every((q, i) => (q[0] === '.') === (i === p.length - 1))); });
