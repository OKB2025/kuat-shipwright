// 対戦部屋（2026-12-28、docs/online-rooms-2026-12-28.md）: the small server two friends' devices meet at to fight a fleet battle by turns.
// It keeps what the two sides hand in and passes it on; the battle itself is worked out on the players' devices (js/room.js).
// It never opens a fleet or a battle state: to it they are texts of a limited size. No account, name or mail address is asked for.
// Cloudflare Workers + Durable Objects (SQLite), within the free plan: one object a room, one more (Gate) that counts rooms.
import {DurableObject} from 'cloudflare:workers';

const LIMIT = {
 fleet: 8e6,            // characters of one side's fleet with its designs
 orders: 2e5,           // of one turn's orders
 state: 6e6,            // of the battle as it stands at the start of a turn
 rooms: 200,            // rooms kept at one time: 200 × (2 fleets + 2 states + orders) stays below the 5 GB of the free plan
 perDay: 300,           // rooms made in a day by everybody
 perPersonDay: 10,      // and by one address
 wrong: 30,             // wrong room words from one address in a day
 burst: 60, refill: 3,  // requests of one seat: 60 at once, then 3 a second
 idle: 14, done: 3, empty: 3, // days: a room is deleted this long after it was last used, after its battle ended, or with no second player
 turns: 400,
};
const TURN_S = [5, 10, 20, 40], WAIT_H = [0, 1, 24, 72];
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 signs, none that reads as another (no I, O, 0, 1)
const CHUNK = 5e5;

const word = (n = 12) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => LETTERS[b & 31]).join('');
const token = () => [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
// One household: an address of the newer kind stands for the whole of its network, which has more of them than anyone can count.
const house = ip => ip.includes(':') ? ip.split('::')[0].split(':').slice(0, 4).join(':') + '/64' : ip;
const json = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}});
const text = s => new Response(s, {headers: {'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store'}});
// Every refusal is a short word; the game says it in the player's language (js/app.js ROOM_WHY).
class No extends Error { constructor(status, why) { super(why); this.status = status; } }
const no = (status, why) => { throw new No(status, why); };
const answer = async f => { try { return await f(); } catch (e) { if (e instanceof No) return json({why: e.message}, e.status); console.error(e?.stack || e); return json({why: 'broken'}, 500); } };
// Reads a body, but never more than max characters' worth of it.
async function body(req, max) {
 if (+(req.headers.get('content-length') || 0) > max) no(413, 'large');
 const rd = req.body?.getReader(); if (!rd) return '';
 const dec = new TextDecoder('utf-8', {fatal: true}); let out = '', n = 0;
 try { for (;;) { const q = await rd.read(); if (q.done) break; n += q.value.length; if (n > max) { rd.cancel().catch(() => {}); no(413, 'large'); } out += dec.decode(q.value, {stream: true}); } return out + dec.decode(); }
 catch (e) { if (e instanceof No) throw e; no(400, 'bad'); }
}

export default {
 async fetch(req, env) {
  const origin = req.headers.get('origin') || '', ok = (env.ORIGINS || '').split(',').map(s => s.trim()).includes(origin), url = new URL(req.url);
  const out = r => { if (r.status === 101) return r; const h = new Headers(r.headers); if (ok) { h.set('access-control-allow-origin', origin); h.set('access-control-expose-headers', 'x-hash,x-build,x-by'); } h.set('vary', 'origin'); h.set('x-content-type-options', 'nosniff'); return new Response(r.body, {status: r.status, headers: h}); };
  if (req.method === 'OPTIONS') return out(new Response(null, {status: ok ? 204 : 403, headers: ok ? {'access-control-allow-methods': 'GET,POST,PUT,DELETE', 'access-control-allow-headers': 'authorization,content-type,x-hash,x-build,x-result', 'access-control-max-age': '86400'} : {}}));
  // Only the game's own page may use it. (This keeps other pages out, not a program made to pass as one: what holds then are the word, the seat's key and the limits.)
  if (!ok) return out(json({why: 'origin'}, 403));
  return out(await answer(async () => {
   const p = url.pathname.split('/').filter(Boolean), gate = env.GATE.get(env.GATE.idFromName('gate')), ip = await sha('ks:' + house(req.headers.get('cf-connecting-ip') || 'local'));
   if (p[0] !== 'rooms') no(404, 'path');
   if (p.length === 1 && req.method === 'POST') {
    let o; try { o = JSON.parse(await body(req, 400) || '{}'); } catch (e) { no(400, 'bad'); } if (!o || typeof o !== 'object') no(400, 'bad');
    const code = word(), r = await gate.open(ip, code), at = c => env.ROOM.get(env.ROOM.idFromName(c)); if (r.why) no(429, r.why); if (r.old) await at(r.old).end();
    try { return json(await at(code).open(code, {turn: TURN_S.includes(o.turn) ? o.turn : 10, wait: WAIT_H.includes(o.wait) ? o.wait : 24})); } catch (e) { await gate.closed(code); throw e; }
   }
   const code = p[1] || ''; if (!/^[A-HJ-NP-Z2-9]{12}$/.test(code)) no(404, 'room');
   // The word of a room is tried against the list of rooms first, and one address may be wrong only so often.
   if (p[2] === 'join' && req.method === 'POST') { const why = await gate.knock(ip, code); if (why) no(why === 'room' ? 404 : 429, why); }
   return env.ROOM.get(env.ROOM.idFromName(code)).fetch(req);
  }));
 },
};

// ---------- the list of rooms ----------
export class Gate extends DurableObject {
 constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql; this.dayMs = +env.DAY_MS || 864e5; this.sql.exec('CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, at INTEGER, two INTEGER); CREATE TABLE IF NOT EXISTS seen(who TEXT PRIMARY KEY, day INTEGER, made INTEGER, wrong INTEGER)'); }
 day() { return Math.floor(Date.now() / 864e5); }
 row(who) { const d = this.day(), r = this.sql.exec('SELECT * FROM seen WHERE who = ?', who).toArray()[0]; return r && r.day === d ? r : {who, day: d, made: 0, wrong: 0}; }
 put(r) { this.sql.exec('DELETE FROM seen WHERE day < ?', r.day); this.sql.exec('INSERT OR REPLACE INTO seen VALUES(?,?,?,?)', r.who, r.day, r.made, r.wrong); }
 // (the addresses are kept as hashes, until the next day)
 open(ip, code) {
  const me = this.row(ip), all = this.row('*'); if (me.made >= LIMIT.perPersonDay || all.made >= LIMIT.perDay) return {why: 'many'};
  // (a row whose room has not said for longer than any room lasts that it is there; and when all are taken, the oldest where nobody has come in for an hour gives way)
  this.sql.exec('DELETE FROM rooms WHERE at < ?', Date.now() - (LIMIT.idle + 2) * this.dayMs); let old = null;
  if (this.sql.exec('SELECT COUNT(*) AS n FROM rooms').one().n >= LIMIT.rooms) { old = this.sql.exec('SELECT code FROM rooms WHERE two = 0 AND at < ? ORDER BY at LIMIT 1', Date.now() - this.dayMs / 24).toArray()[0]?.code; if (!old) return {why: 'full'}; this.closed(old); }
  this.sql.exec('INSERT INTO rooms VALUES(?,?,0)', code, Date.now()); me.made++; all.made++; this.put(me); this.put(all); return {old};
 }
 knock(ip, code) { const me = this.row(ip); if (me.wrong >= LIMIT.wrong) return 'many'; if (this.sql.exec('SELECT 1 FROM rooms WHERE code = ?', code).toArray().length) return null; me.wrong++; this.put(me); return 'room'; }
 // The room is still there (two: with both players in it).
 seen(code, two) { this.sql.exec('UPDATE rooms SET at = ?, two = ? WHERE code = ?', Date.now(), two ? 1 : 0, code); }
 closed(code) { this.sql.exec('DELETE FROM rooms WHERE code = ?', code); }
}

// ---------- one room ----------
// m: {code, cfg: {turn, wait}, made, at, seats: [{key, at}], fleets: [bool, bool], t: the turn being ordered (0 = the first), orders: [time | null, time | null], has: the states kept, last: {t, by, hash, build}, result, miss: [n, n]}
// The state of turn t is the battle before its orders. Both sides' orders of t are given out once both are in; whoever has worked the turn out first hands in the state of t + 1, and that opens turn t + 1.
// Orders go out again side by side in one list: what is no list would spoil the other player's too.
const isList = s => { try { return Array.isArray(JSON.parse(s)); } catch (e) { return false; } };
export class Room extends DurableObject {
 constructor(ctx, env) {
  super(ctx, env); this.sql = ctx.storage.sql; this.pool = [null, null]; this.dayMs = +env.DAY_MS || 864e5; /* (DAY_MS: a short day, for the tests alone) */
// (a word that is no room's leaves nothing behind: the tables are made with the room)
  this.m = this.sql.exec("SELECT 1 FROM sqlite_master WHERE name = 'meta'").toArray().length ? JSON.parse(this.sql.exec('SELECT v FROM meta WHERE k = 1').toArray()[0]?.v || 'null') : null;
  ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
 }
 keep() { this.m.at = Date.now(); this.sql.exec('INSERT OR REPLACE INTO meta VALUES(1, ?)', JSON.stringify(this.m)); }
 store(name, s) { this.drop(name); for (let i = 0; i * CHUNK < s.length || !i; i++) this.sql.exec('INSERT INTO big VALUES(?,?,?)', name, i, s.slice(i * CHUNK, (i + 1) * CHUNK)); }
 read(name) { const r = this.sql.exec('SELECT data FROM big WHERE name = ? ORDER BY i', name).toArray(); return r.length ? r.map(x => x.data).join('') : null; }
 drop(name) { this.sql.exec('DELETE FROM big WHERE name = ?', name); }
 async open(code, cfg) {
  this.sql.exec('CREATE TABLE IF NOT EXISTS big(name TEXT, i INTEGER, data TEXT, PRIMARY KEY(name, i)) WITHOUT ROWID; CREATE TABLE IF NOT EXISTS meta(k INTEGER PRIMARY KEY, v TEXT)');
  const key = token(), now = Date.now(); this.m = {code, cfg, made: now, at: now, seats: [{key: await sha(key)}], fleets: [false, false], t: 0, orders: [null, null], has: [], last: null, result: null, miss: [0, 0]};
  this.keep(); await this.ctx.storage.setAlarm(now + this.dayMs); return {code, seat: 0, key, room: this.view(0)};
 }
 // Once a day: is the room still used?
 async alarm() {
  const m = this.m; if (!m) return; const old = Date.now() - m.at;
  if (old < ((m.result ? LIMIT.done : m.seats.length < 2 ? LIMIT.empty : LIMIT.idle) - .01) * this.dayMs) { await this.ctx.storage.setAlarm(Date.now() + this.dayMs); await this.gate().seen(m.code, m.seats.length > 1); return; }
  await this.end();
 }
 gate() { return this.env.GATE.get(this.env.GATE.idFromName('gate')); }
 async end() { const code = this.m?.code; this.tell('gone'); for (const s of this.ctx.getWebSockets()) try { s.close(1000, 'gone'); } catch (e) { /* closed already */ } this.m = null; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); if (code) await this.gate().closed(code); }
 // What one seat may know of the room: never the other's fleet or orders, only that they are in.
 view(seat) {
  const m = this.m, o = 1 - seat, both = m.fleets[0] && m.fleets[1];
  return {seat, cfg: m.cfg, friend: m.seats.length > 1, fleets: [m.fleets[seat], m.fleets[o]], t: m.t, mine: m.orders[seat] != null, theirs: m.orders[o] != null, ready: both && m.orders[0] != null && m.orders[1] != null, has: m.has, last: m.last, result: m.result, miss: m.miss,
   skipAt: both && !m.result && m.cfg.wait && m.orders[seat] != null && m.orders[o] == null ? m.orders[seat] + m.cfg.wait * this.dayMs / 24 : null, now: Date.now()};
 }
 tell(what) { for (const s of this.ctx.getWebSockets()) try { s.send(what === 'gone' ? '{"gone":true}' : JSON.stringify(this.view(s.deserializeAttachment().seat))); } catch (e) { /* closed */ } }
 async seat(key) { if (!/^[0-9a-f]{48}$/.test(key || '')) no(401, 'key'); const h = await sha(key), i = this.m.seats.findIndex(s => s.key === h); if (i < 0) no(401, 'key'); return i; }
 // One seat's requests in a while: more than a player ever needs, less than a loop gone wrong makes.
 pace(i) { const now = Date.now(), p = this.pool[i] || (this.pool[i] = {n: LIMIT.burst, at: now}); p.n = Math.min(LIMIT.burst, p.n + (now - p.at) / 1000 * LIMIT.refill); p.at = now; if (p.n < 1) no(429, 'fast'); p.n--; }
 async fetch(req) {
  return answer(async () => {
   const p = new URL(req.url).pathname.split('/').filter(Boolean).slice(2), q = p[0] || '', how = req.method + ' ' + q; if (!this.m) no(404, 'room');
   if (how === 'POST join') { if (this.m.seats.length > 1) no(409, 'taken'); const key = token(), h = await sha(key); if (this.m.seats.length > 1) no(409, 'taken'); this.m.seats.push({key: h}); this.keep(); this.tell(); await this.gate().seen(this.m.code, true); return json({code: this.m.code, seat: 1, key, room: this.view(1)}); }
   // A browser cannot put a header on a socket: the key comes as its second protocol, never in the address.
   if (how === 'GET live') {
    if (req.headers.get('upgrade') !== 'websocket') no(400, 'bad'); const i = await this.seat((req.headers.get('sec-websocket-protocol') || '').split(',')[1]?.trim()); this.pace(i);
    const mine = this.ctx.getWebSockets('s' + i); if (mine.length > 3) mine[0].close(1000, 'old'); const [a, b] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(b, ['s' + i]); b.serializeAttachment({seat: i}); b.send(JSON.stringify(this.view(i)));
    return new Response(null, {status: 101, webSocket: a, headers: {'sec-websocket-protocol': 'ks-room'}});
   }
   const i = await this.seat((req.headers.get('authorization') || '').replace(/^Bearer /, '')); this.pace(i);
   const o = 1 - i, n = /^\d{1,3}$/.test(p[1] || '') ? +p[1] : -1, both = () => this.m.fleets[0] && this.m.fleets[1];
   if (how === 'GET ') return json(this.view(i));
   if (how === 'PUT fleet') { const s = await body(req, LIMIT.fleet), m = this.m; if (!m) no(404, 'room'); if (both()) no(409, 'begun'); if (!s.startsWith('{')) no(400, 'bad'); this.store('fleet' + i, s); m.fleets[i] = true; this.keep(); this.tell(); return json(this.view(i)); }
   if (how === 'GET fleet') { if (n !== 0 && n !== 1) no(404, 'path'); if (!both() && n !== i) no(409, 'wait'); return text(this.read('fleet' + n) ?? no(404, 'none')); }
   if (how === 'PUT orders') {
    const s = await body(req, LIMIT.orders), m = this.m; if (!m) no(404, 'room'); if (!both() || m.result) no(409, 'over'); if (n !== m.t) no(409, 'turn'); if (m.orders[0] != null && m.orders[1] != null) no(409, 'begun'); if (!isList(s)) no(400, 'bad');
    this.store('orders' + n + ':' + i, s); m.orders[i] = Date.now(); m.miss[i] = 0; this.keep(); this.tell(); return json(this.view(i));
   }
   // Taken back, while the other has not handed in his.
   if (how === 'DELETE orders') { const m = this.m; if (n !== m.t || m.orders[i] == null) no(409, 'turn'); if (m.orders[o] != null) no(409, 'begun'); m.orders[i] = null; this.drop('orders' + n + ':' + i); this.keep(); this.tell(); return json(this.view(i)); }
   if (how === 'GET orders') { const m = this.m; if (!(n >= 0) || n > m.t || n === m.t && (m.orders[0] == null || m.orders[1] == null)) no(409, 'wait'); const a = this.read('orders' + n + ':0'), b = this.read('orders' + n + ':1'); if (a == null || b == null) no(404, 'none'); return text(`[${a},${b}]`); }
   if (how === 'GET state') { const s = n >= 0 ? this.read('state' + n) : null; if (s == null) no(404, 'none'); return new Response(s, {headers: {'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store'}}); }
   // The turn worked out: the first of the two devices to hand it in settles it; the second learns whether it came to the same.
   if (how === 'PUT state') {
    const hash = req.headers.get('x-hash') || '', build = (req.headers.get('x-build') || '').slice(0, 64), won = req.headers.get('x-result') || ''; if (!/^[0-9a-f]{16}$/.test(hash) || !/^[\w.-]*$/.test(build) || !/^(|-1|0|1)$/.test(won)) no(400, 'bad');
    const s = await body(req, LIMIT.state), m = this.m; if (!m) no(404, 'room'); if (m.last && n === m.last.t) return json({first: false, same: m.last.hash === hash, room: this.view(i)});
    if (n !== m.t + 1 || !both() || m.orders[0] == null || m.orders[1] == null || m.result) no(409, 'turn'); if (!/^(\{|z1:|j1:)/.test(s)) no(400, 'bad');/* (packed by the game) */
    this.store('state' + n, s); m.has.push(n); while (m.has.length > 2) this.drop('state' + m.has.shift()); for (const k of [0, 1]) this.drop('orders' + (n - 2) + ':' + k);
    m.last = {t: n, by: i, hash, build}; m.t = n; m.orders = [null, null]; if (won !== '') m.result = {winner: +won, why: 'battle'}; else if (n >= LIMIT.turns) m.result = {winner: -1, why: 'turns'};
    this.keep(); this.tell(); return json({first: true, same: true, room: this.view(i)});
   }
   // The other has let the agreed time pass: his ships go on under the orders they have.
   if (how === 'POST skip') { const m = this.m, v = this.view(i); if (!v.skipAt) no(409, 'turn'); if (Date.now() < v.skipAt) no(409, 'early'); this.store('orders' + m.t + ':' + o, '[]'); m.orders[o] = Date.now(); m.miss[o]++; this.keep(); this.tell(); return json(this.view(i)); }
   // Gives the battle up; before it has begun, or once it is over, the room is deleted.
   if (how === 'POST leave') { const m = this.m; if (both() && !m.result) { m.result = {winner: o, why: 'left'}; this.keep(); this.tell(); return json(this.view(i)); } if (!both() && i === 1) { m.seats.length = 1; m.fleets[1] = false; this.drop('fleet1'); this.pool[1] = null; this.keep(); this.tell(); await this.gate().seen(m.code, false); return json({gone: true}); } await this.end(); return json({gone: true}); }
   no(404, 'path');
  });
 }
 webSocketMessage() { /* the page only listens; 'ping' is answered without waking the room */ }
 webSocketClose(s, code) { try { s.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch (e) { /* closed */ } }
 webSocketError() { /* the page opens another */ }
}
