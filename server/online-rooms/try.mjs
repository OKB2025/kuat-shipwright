// Runs the room server on this machine alone (nothing is put on Cloudflare). KS_TOOLS: a folder where `npm i miniflare@4` was run.
//   KS_TOOLS=/path node server/online-rooms/try.mjs            tests it as two players
//   KS_TOOLS=/path node server/online-rooms/try.mjs serve 8787 keeps it running for a page on http://127.0.0.1:8765
import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';import path from 'node:path';import fs from 'node:fs';import assert from 'node:assert/strict';
const here = path.dirname(fileURLToPath(import.meta.url)), need = createRequire(path.join(process.env.KS_TOOLS || here, 'x.js')), {Miniflare} = need('miniflare');
const serve = process.argv[2] === 'serve', port = +(process.argv[3] || 0) || undefined, ORIGIN = 'https://okb2025.github.io';
export const start = (o = {}) => new Miniflare({port, modules: [{type: 'ESModule', path: path.join(here, 'worker.js')}], modulesRoot: here, compatibilityDate: '2026-07-30', bindings: {ORIGINS: ORIGIN + ',http://127.0.0.1:8765', ...o}, durableObjects: {ROOM: {className: 'Room', useSQLite: true}, GATE: {className: 'Gate', useSQLite: true}}});
let mf = start();
if (serve) { console.log('ready', String(await mf.ready)); } else {
 await mf.ready; let ip = '10.0.0.1';
 const ask = async (method, p, key, body, h = {}) => { const r = await mf.dispatchFetch('http://rooms/' + p, {method, body, headers: {origin: ORIGIN, 'cf-connecting-ip': ip, ...(key ? {authorization: 'Bearer ' + key} : {}), ...h}}), t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) { /* text */ } return {status: r.status, t, j, h: r.headers}; };
 const test = async (name, f) => { try { await f(); console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n' + e.stack); process.exitCode = 1; } };
 const why = (r, status, w) => { assert.equal(r.status, status, r.t); assert.equal(r.j?.why, w); };
 const hash = 'a'.repeat(16), done = (n, key, code, h = {}) => ask('PUT', `rooms/${code}/state/${n}`, key, '{"s":' + n + '}', {'x-hash': hash, 'x-build': 'b1', ...h});
 const room = async (cfg = {}) => { const a = (await ask('POST', 'rooms', null, JSON.stringify(cfg))).j, b = (await ask('POST', `rooms/${a.code}/join`)).j; return {code: a.code, a: a.key, b: b.key}; };
 const begun = async cfg => { const r = await room(cfg); await ask('PUT', `rooms/${r.code}/fleet`, r.a, '{"a":1}'); await ask('PUT', `rooms/${r.code}/fleet`, r.b, '{"b":1}'); return r; };

 await test('two players: a room, its word, two fleets, orders that stay hidden until both are in, a turn worked out twice', async () => {
  const c = await ask('POST', 'rooms', null, '{"turn":40,"wait":24}'); assert.equal(c.status, 200, c.t); const {code, key: A} = c.j; assert.match(code, /^[A-HJ-NP-Z2-9]{12}$/); assert.equal(c.j.room.cfg.turn, 40); assert.equal(c.h.get('access-control-allow-origin'), ORIGIN);
  const B = (await ask('POST', `rooms/${code}/join`)).j.key; why(await ask('POST', `rooms/${code}/join`), 409, 'taken');
  assert.equal((await ask('PUT', `rooms/${code}/fleet`, A, '{"a":1}')).status, 200); why(await ask('GET', `rooms/${code}/fleet/0`, B), 409, 'wait'); why(await ask('PUT', `rooms/${code}/orders/0`, A, '[]'), 409, 'over');
  await ask('PUT', `rooms/${code}/fleet`, B, '{"b":1}'); assert.equal((await ask('GET', `rooms/${code}/fleet/0`, B)).t, '{"a":1}'); why(await ask('PUT', `rooms/${code}/fleet`, B, '{"b":2}'), 409, 'begun');
  let r = await ask('PUT', `rooms/${code}/orders/0`, A, '[["x"]]'); assert.equal(r.j.mine, true); r = await ask('GET', `rooms/${code}`, B); assert.equal(r.j.theirs, true); assert.ok(!r.t.includes('"x"')); why(await ask('GET', `rooms/${code}/orders/0`, B), 409, 'wait');
  assert.equal((await ask('DELETE', `rooms/${code}/orders/0`, A)).j.mine, false); await ask('PUT', `rooms/${code}/orders/0`, A, '[["y"]]'); why(await done(1, A, code), 409, 'turn');
  r = await ask('PUT', `rooms/${code}/orders/0`, B, '[]'); assert.equal(r.j.ready, true); why(await ask('DELETE', `rooms/${code}/orders/0`, A), 409, 'begun'); why(await ask('PUT', `rooms/${code}/orders/0`, A, '[]'), 409, 'begun'); assert.equal((await ask('GET', `rooms/${code}/orders/0`, B)).t, '[[["y"]],[]]');
  assert.deepEqual([(await done(1, B, code)).j.first, (await done(1, A, code)).j.same, (await done(1, A, code, {'x-hash': 'b'.repeat(16)})).j.same], [true, true, false]);
  r = await ask('GET', `rooms/${code}`, A); assert.equal(r.j.t, 1); assert.equal(r.j.mine, false); assert.equal(r.j.last.by, 1); assert.equal((await ask('GET', `rooms/${code}/state/1`, A)).t, '{"s":1}'); assert.equal((await ask('GET', `rooms/${code}/orders/0`, A)).status, 200, 'the turn just played can still be watched');
  for (let n = 1; n < 4; n++) { for (const k of [A, B]) await ask('PUT', `rooms/${code}/orders/${n}`, k, '[]'); assert.equal((await done(n + 1, A, code, n === 3 ? {'x-result': '1'} : {})).j.first, true); }
  r = await ask('GET', `rooms/${code}`, A); assert.deepEqual(r.j.has, [3, 4]); assert.deepEqual(r.j.result, {winner: 1, why: 'battle'}); why(await ask('GET', `rooms/${code}/state/2`, A), 404, 'none'); why(await ask('GET', `rooms/${code}/orders/1`, A), 404, 'none'); why(await ask('PUT', `rooms/${code}/orders/4`, A, '[]'), 409, 'over');
  assert.deepEqual((await ask('POST', `rooms/${code}/leave`, B)).j, {gone: true}); why(await ask('GET', `rooms/${code}`, A), 404, 'room'); why(await ask('POST', `rooms/${code}/join`), 404, 'room');
 });
 await test('no key, a wrong key, another room\'s key, another page: refused', async () => {
  const r = await room(), q = await room(); why(await ask('GET', `rooms/${r.code}`), 401, 'key'); why(await ask('GET', `rooms/${r.code}`, 'f'.repeat(48)), 401, 'key'); why(await ask('GET', `rooms/${r.code}`, q.a), 401, 'key'); why(await ask('GET', `rooms/${r.code}`, r.a, undefined, {origin: 'https://example.com'}), 403, 'origin'); why(await ask('GET', 'rooms/abc', r.a), 404, 'room');
  assert.equal((await ask('OPTIONS', 'rooms', null, undefined, {origin: 'https://example.com'})).status, 403); assert.equal((await ask('OPTIONS', 'rooms')).status, 204);
 });
 await test('what is too large, of another kind or out of turn is refused and changes nothing', async () => {
  ip = '10.0.0.2'; const r = await begun(); why(await ask('PUT', `rooms/${r.code}/orders/0`, r.a, '[' + 'x'.repeat(2e5)), 413, 'large'); why(await ask('PUT', `rooms/${r.code}/orders/0`, r.a, 'hello'), 400, 'bad'); why(await ask('PUT', `rooms/${r.code}/orders/7`, r.a, '[]'), 409, 'turn'); why(await ask('PUT', `rooms/${r.code}/orders/-1`, r.a, '[]'), 409, 'turn');
  why(await ask('PUT', `rooms/${r.code}/orders/0`, r.a, Buffer.from([0x5b, 0xff, 0xfe])), 400, 'bad'); assert.equal((await ask('GET', `rooms/${r.code}`, r.a)).j.mine, false); for (const k of [r.a, r.b]) await ask('PUT', `rooms/${r.code}/orders/0`, k, '[]'); why(await done(1, r.a, r.code, {'x-hash': 'zz'}), 400, 'bad'); why(await done(1, r.a, r.code, {'x-result': '9'}), 400, 'bad'); why(await ask('PUT', `rooms/${r.code}/state/1`, r.a, 'x'.repeat(6e6 + 1), {'x-hash': hash}), 413, 'large');
  const e = await room(); why(await ask('PUT', `rooms/${e.code}/fleet`, e.a, 'x'.repeat(8e6 + 1)), 413, 'large'); const big = '{' + 'あ'.repeat(2e6) + '}'; assert.equal((await ask('PUT', `rooms/${e.code}/fleet`, e.a, big)).status, 200); assert.equal((await ask('GET', `rooms/${e.code}/fleet/0`, e.a)).t, big, 'cut into pieces and put together again');
 });
 await test('skip: only after his own orders, only once the agreed time is over, never where none was agreed', async () => {
  const r = await begun({wait: 1}), now = Date.now(); why(await ask('POST', `rooms/${r.code}/skip`, r.a), 409, 'turn'); const v = (await ask('PUT', `rooms/${r.code}/orders/0`, r.a, '[]')).j; assert.ok(Math.abs(v.skipAt - now - 36e5) < 6e4); why(await ask('POST', `rooms/${r.code}/skip`, r.a), 409, 'early');
  const q = await begun({wait: 0}); assert.equal((await ask('PUT', `rooms/${q.code}/orders/0`, q.a, '[]')).j.skipAt, null); why(await ask('POST', `rooms/${q.code}/skip`, q.a), 409, 'turn');
 });
 await test('leaving: a guest before the battle frees his place, in the battle it is lost', async () => {
  const r = await room(); assert.deepEqual((await ask('POST', `rooms/${r.code}/leave`, r.b)).j, {gone: true}); assert.equal((await ask('GET', `rooms/${r.code}`, r.a)).j.friend, false); assert.equal((await ask('POST', `rooms/${r.code}/join`)).status, 200);
  const q = await begun(); assert.deepEqual((await ask('POST', `rooms/${q.code}/leave`, q.a)).j.result, {winner: 1, why: 'left'});
 });
 await test('the live line tells of every change, and never of the orders themselves', async () => {
  ip = '10.0.0.3'; const r = await begun(), said = [], open = await mf.dispatchFetch(`http://rooms/rooms/${r.code}/live`, {headers: {origin: ORIGIN, upgrade: 'websocket', 'sec-websocket-protocol': 'ks-room, ' + r.b}}); assert.equal(open.status, 101); assert.equal(open.headers.get('sec-websocket-protocol'), 'ks-room'); const s = open.webSocket; s.addEventListener('message', e => said.push(e.data)); s.accept(); s.send('ping');
  await ask('PUT', `rooms/${r.code}/orders/0`, r.a, '[["secret"]]'); await new Promise(f => setTimeout(f, 200)); assert.ok(said.includes('pong')); assert.equal(JSON.parse(said.filter(x => x !== 'pong').at(-1)).theirs, true); assert.ok(!said.join().includes('secret')); s.close();
  const bad = await mf.dispatchFetch(`http://rooms/rooms/${r.code}/live`, {headers: {origin: ORIGIN, upgrade: 'websocket', 'sec-websocket-protocol': 'ks-room, nope'}}); assert.equal(bad.status, 401);
 });
 await test('limits: ten rooms a day from one address, thirty wrong words, a loop that asks without end', async () => {
  ip = '10.0.0.9'; let last; for (let i = 0; i < 10; i++) { last = await ask('POST', 'rooms', null, '{}'); assert.equal(last.status, 200, last.t); } why(await ask('POST', 'rooms', null, '{}'), 429, 'many');
  for (let i = 0; i < 30; i++) why(await ask('POST', 'rooms/ABCDEFGHJKLM/join'), 404, 'room'); why(await ask('POST', `rooms/${last.j.code}/join`), 429, 'many');
  let n = 0; for (let i = 0; i < 90; i++) if ((await ask('GET', `rooms/${last.j.code}`, last.j.key)).status === 429) n++; assert.ok(n > 5 && n < 40, String(n));
 });
 await test('a request that is none makes no room; one household counts as one, whatever its address of the newer kind', async () => {
  ip = '10.0.0.11'; for (const b of ['null', '7', '{', '[']) assert.ok((await ask('POST', 'rooms', null, b)).status === 400, b);
  for (let i = 0; i < 10; i++) { ip = '2001:db8:1:2::' + (i + 1); assert.equal((await ask('POST', 'rooms', null, '{}')).status, 200); } ip = '2001:db8:1:2:9::1'; why(await ask('POST', 'rooms', null, '{}'), 429, 'many');
 });
 await test('given up with both orders in: the battle is over, and nothing more is taken', async () => {
  ip = '10.0.0.12'; const r = await begun(); for (const k of [r.a, r.b]) await ask('PUT', `rooms/${r.code}/orders/0`, k, '[]'); assert.deepEqual((await ask('POST', `rooms/${r.code}/leave`, r.b)).j.result, {winner: 0, why: 'left'}); why(await done(1, r.a, r.code), 409, 'turn');
 });
 await test('all rooms taken: the oldest where nobody has come in gives way, one with two players never', async () => {
  await mf.dispose(); mf = start({DAY_MS: '24000'}); await mf.ready; ip = '10.0.1.0'; const two = await begun(), first = await room(); await ask('POST', `rooms/${first.code}/leave`, first.b);
  for (let i = 1; i < 20; i++) { ip = '10.0.1.' + i; await Promise.all(Array.from({length: 10}, () => ask('POST', 'rooms', null, '{}'))); } ip = '10.0.1.77'; await Promise.all(Array.from({length: 8}, () => ask('POST', 'rooms', null, '{}')));
  await new Promise(f => setTimeout(f, 1200)); ip = '10.0.1.99'; const n = await ask('POST', 'rooms', null, '{}'); assert.equal(n.status, 200, n.t); why(await ask('GET', `rooms/${first.code}`, first.a), 404, 'room'); assert.equal((await ask('GET', `rooms/${two.code}`, two.a)).status, 200);
 });
 await test('with a day of 300 ms: a room nobody uses is deleted after fourteen, one alone after three; the wait runs out and the turn goes on', async () => {
  await mf.dispose(); mf = start({DAY_MS: '300'}); await mf.ready; ip = '10.0.0.4'; const r = await begun({wait: 24}), e = await room(), rest = ms => new Promise(f => setTimeout(f, ms)); await ask('POST', `rooms/${e.code}/leave`, e.b);
  await ask('PUT', `rooms/${r.code}/orders/0`, r.a, '[["go"]]'); await rest(350); const v = (await ask('POST', `rooms/${r.code}/skip`, r.a)).j; assert.equal(v.ready, true); assert.deepEqual(v.miss, [0, 1]); assert.equal((await ask('GET', `rooms/${r.code}/orders/0`, r.b)).t, '[[["go"]],[]]');
  await rest(1500); why(await ask('GET', `rooms/${e.code}`, e.a), 404, 'room'); assert.equal((await ask('GET', `rooms/${r.code}`, r.a)).status, 200); await rest(4600); why(await ask('GET', `rooms/${r.code}`, r.a), 404, 'room');
 });
 await mf.dispose();
}
