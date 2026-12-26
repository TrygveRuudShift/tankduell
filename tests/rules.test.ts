/**
 * What the Firestore rules let strangers do. Needs the emulator, so it is skipped in a normal test run:
 *   npm run test:rules
 */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, initializeFirestore, memoryLocalCache, serverTimestamp, setDoc, setLogLevel, terminate, Timestamp, updateDoc } from 'firebase/firestore';

const at = process.env.FIRESTORE_EMULATOR_HOST, project = 'demo-tankduell', skip = at ? false : 'no emulator';
setLogLevel('silent');
const app = initializeApp({ projectId: project, apiKey: 'x' }), db = initializeFirestore(app, { localCache: memoryLocalCache() });
if (at) connectFirestoreEmulator(db, at.split(':')[0], Number(at.split(':')[1]));
after(async () => { await terminate(db); await deleteApp(app); });

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code = (n = 5): string => Array.from({ length: n }, () => ABC[Math.floor(Math.random() * 32)]).join('');
const yes = async (p: Promise<unknown>, what: string): Promise<void> => { try { await p; } catch (e) { assert.fail(`${what} should be allowed: ${(e as Error).message}`); } };
const no = async (p: Promise<unknown>, what: string): Promise<void> => { try { await p; } catch (e) { assert.equal((e as { code: string }).code, 'permission-denied', what); return; } assert.fail(`${what} should be refused`); };
/** Exactly what src/net/online.ts writes for a new room. */
const lobby = (host: string, over: object = {}): object => ({ v: 2, host, hostName: 'Ada', guest: null, guestName: '', at: serverTimestamp(), exp: Timestamp.fromMillis(Date.now() + 864e5), epoch: 0, offer: '', answer: '', answerFor: 0, relay: 0, again: 0, ...over });
/** Writes past the rules, for setting up a situation. */
async function force(path: string, fields: object): Promise<void> { const r = await fetch(`http://${at}/v1/projects/${project}/databases/(default)/documents/${path}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) }); assert.ok(r.ok, await r.text()); }

test('a new room has to look the way the game makes it', { skip }, async () => {
  await yes(setDoc(doc(db, 'lobbies', code()), lobby('a')), 'a fresh room');
  for (const [what, over] of Object.entries({ 'an extra field': { secret: 1 }, 'another version': { v: 3 }, 'a guest nobody invited': { guest: 'b' }, 'an old date': { at: Timestamp.fromMillis(0) }, 'a very long name': { hostName: 'x'.repeat(41) }, 'a ready-made offer': { offer: 'x' }, 'no host': { host: '' }, 'text for a number': { epoch: '1' } })) await no(setDoc(doc(db, 'lobbies', code()), lobby('a', over)), what);
  for (const c of ['abcde', code(4), code(6), 'ABCD1', 'ABC-D']) await no(setDoc(doc(db, 'lobbies', c), lobby('a')), `the code ${c}`);
});
test('rooms cannot be listed or searched', { skip }, async () => { await no(getDocs(collection(db, 'lobbies')), 'listing rooms'); await no(getDocs(collection(db, 'rooms')), 'listing old rooms'); });
test('a taken seat stays taken, until the host frees it', { skip }, async () => {
  const r = doc(db, 'lobbies', code()); await setDoc(r, lobby('a'));
  await yes(updateDoc(r, { guest: 'b', guestName: 'Bo' }), 'sitting down');
  await no(updateDoc(r, { guest: 'c', guestName: 'Cy' }), 'taking the seat of somebody else');
  await yes(updateDoc(r, { guest: 'b', guestName: 'Bo', again: 1 }), 'the same guest coming back');
  await yes(updateDoc(r, { guest: null, guestName: '' }), 'freeing the seat'); await yes(updateDoc(r, { guest: 'c', guestName: 'Cy' }), 'the next guest');
});
test('a room keeps its host and its age', { skip }, async () => {
  const c = code(), r = doc(db, 'lobbies', c); await setDoc(r, lobby('a'));
  await no(updateDoc(r, { host: 'z' }), 'replacing the host'); await no(updateDoc(r, { at: serverTimestamp() }), 'making a room look new'); await no(setDoc(r, lobby('z')), 'taking over a room in use');
  await yes(updateDoc(r, { epoch: 1, offer: 'x'.repeat(29_000), answer: '', answerFor: 0, relay: 0 }), 'an offer'); await no(updateDoc(r, { offer: 'x'.repeat(30_001) }), 'a huge offer'); await yes(updateDoc(r, { answer: '{}', answerFor: 1 }), 'an answer'); await yes(updateDoc(r, { relay: 1 }), 'switching to the relay');
  const old = new Date(Date.now() - 13 * 36e5).toISOString();
  await force(`lobbies/${c}`, { v: { integerValue: '2' }, host: { stringValue: 'a' }, at: { timestampValue: old } });
  await yes(setDoc(r, lobby('z')), 'reusing a room that was left behind');
});
test('relayed messages have a fixed shape', { skip }, async () => {
  const c = code(), w = (s: string): ReturnType<typeof doc> => doc(db, 'lobbies', c, 'wire', s), m = { e: 1, n: 1, m: ['{}'], a: 0 }; await setDoc(doc(db, 'lobbies', c), lobby('a'));
  await yes(setDoc(w('host'), m), 'host messages'); await yes(setDoc(w('guest'), m), 'guest messages'); await yes(getDoc(w('host')), 'reading them');
  await no(setDoc(w('spy'), m), 'a third side'); await no(setDoc(w('host'), { ...m, x: 1 }), 'an extra field'); await no(setDoc(w('host'), { ...m, m: Array(301).fill('') }), 'too many messages'); await no(setDoc(w('host'), { ...m, m: 'text' }), 'text for a list'); await no(getDocs(collection(db, 'lobbies', c, 'wire')), 'listing messages');
  await yes(deleteDoc(w('host')), 'tidying up'); await yes(deleteDoc(doc(db, 'lobbies', c)), 'closing the room');
});
test('the first version of the game keeps working', { skip }, async () => {
  const c = code(), r = doc(db, 'rooms', c), g = { v: 1, gid: 'g', theme: 0, terrain: Array(251).fill(10), spawn: [1, 2], status: 'lobby', players: [{ uid: 'a', name: 'Ada' }, null], turn: 0, wind: 0, seq: 0, last: null, winner: null, wins: [0, 0], round: 1, goal: 3, shop: null };
  await yes(setDoc(r, g), 'a room'); await no(setDoc(doc(db, 'rooms', code()), { ...g, terrain: [1] }), 'half a landscape'); await no(updateDoc(r, { players: [{ uid: 'z' }, null] }), 'taking a seat'); await yes(updateDoc(r, { players: [{ uid: 'a', name: 'Ada' }, { uid: 'b', name: 'Bo' }], status: 'playing' }), 'joining'); await no(deleteDoc(r), 'deleting it');
});
test('everything else is closed', { skip }, async () => { await no(getDoc(doc(db, 'users', 'a')), 'reading elsewhere'); await no(setDoc(doc(db, 'users', 'a'), { x: 1 }), 'writing elsewhere'); await no(setDoc(doc(db, 'lobbies', code(), 'more', 'x'), { x: 1 }), 'hiding data under a room'); });
