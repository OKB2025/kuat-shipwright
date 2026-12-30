// room.js — 対戦部屋（2026-12-28、docs/online-rooms-2026-12-28.md）: a fleet battle fought by two people in turns.
// Both devices work out the same battle (Rts, js/core.js) from the same state and the same two lists of orders. This file knows no screen and no network:
//   save / load / put     the whole battle as plain text, back into a battle, or back into the very objects it was taken from;
//   flip                  the battle as its other side sees it (the screens hold side 0 for the player's own);
//   Battle                one battle by turns: orders are written down while it stands still, then both sides' are carried out and the time runs.
// Loaded after core.js; tests load it the same way (tests/online-rooms-2026-12-28.cjs).
const RoomPlay = (() => {
'use strict';
const FORMAT = 1, TICK = Rts.TICK;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), kindOf = o => Object.prototype.toString.call(o).slice(8, -1);
// The battle's chance: the same numbers as Rts.rng, and it can say where it stands.
function chance(seed) { let t = seed | 0; const f = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ t >>> 15, t | 1); x ^= x + Math.imul(x ^ x >>> 7, x | 61); return ((x ^ x >>> 14) >>> 0) / 4294967296; }; f.at = () => t; return f; }

// ---------- the battle as text ----------
// Every object is written once, in the order it is met: [kind, contents, hidden fields, frozen]. A value is a number, a text, true, false or null as it stands, and else a list:
// [] nothing · [i, 2] object i · [i, 3] what the battle shares with the game (xs: the way to it) · [0, 'NaN'] a number JSON has no sign for · [t, 'rand', 0] the chance.
// What is the game's own on every device (designs and their figures, craft and vehicle types, factions, the map) is not written, only the way to it.
const TYPED = {Float64Array, Float32Array, Int32Array, Uint32Array, Uint16Array, Int16Array, Uint8Array, Int8Array};
const MEMORY = ['_airShown', '_airSeen', '_stowSeen', '_scene'];   // the battle's own notes, by side or by the moment
const SCREEN = new Set(['_lab', '_parked']);   // what a screen writes on a ship for itself
const roots = w => [['designs', w.designs], ['craft', Rts.CRAFT], ['vehicles', Rts.VEHICLES], ['factions', Rts.FACTIONS], ['sector', w.sector]];
function shared(w) {
 const at = new Map();
 for (const [name, root] of roots(w)) {
  if (at.has(root)) continue;at.set(root, [null, name]);const q = [root];
  while (q.length) {
   const o = q.pop(), into = (v, k) => { if (v && typeof v === 'object' && !at.has(v)) { at.set(v, [o, k]); q.push(v); } };
   if (ArrayBuffer.isView(o)) continue;
   if (o instanceof Map) { for (const [k, v] of o) if (typeof k === 'string' || typeof k === 'number') into(v, [k]); }
   else if (Array.isArray(o)) { if (o.length && typeof o[0] === 'number' && typeof o[o.length - 1] === 'number' && !o.some(v => v && typeof v === 'object')) continue;for (let i = 0; i < o.length; i++) into(o[i], i); }
   else if (!(o instanceof Set)) for (const k of Object.keys(o)) into(o[k], k);
  }
 }
 return at;
}
const wayTo = (at, o) => { const p = []; for (let x = o; x;) { const [up, k] = at.get(x); p.push(k); x = up; } return p.reverse(); };
function save(w, at = shared(w)) {
 const ids = new Map(), objs = [], nodes = [], xs = [], xi = new Map(), lost = [];
 const num = x => Object.is(x, -0) ? [0, '-0'] : Number.isFinite(x) ? x : [0, String(x)];
 const val = (v, where) => {
  switch (typeof v) { case 'number': return num(v); case 'string': case 'boolean': return v; case 'undefined': return []; case 'object': break; case 'function': if (v.at) return [v.at(), 'rand', 0];default: lost.push(where);return []; }
  if (v === null) return null;let i = ids.get(v);if (i !== undefined) return [i, 2];
  if (at.has(v)) { i = xi.get(v);if (i === undefined) { xi.set(v, i = xs.length); xs.push(wayTo(at, v)); } return [i, 3]; }
  ids.set(v, i = objs.length);objs.push(v);return [i, 2];
 };
 val(w, 'w');
 for (let i = 0; i < objs.length; i++) {
  const o = objs[i], kind = kindOf(o);let n;
  if (ArrayBuffer.isView(o)) n = [4, kind, Array.from(o, num)];
  else if (o instanceof Map) { const l = []; for (const [k, v] of o) l.push(val(k, 'key'), val(v, 'map')); n = [2, l]; }
  else if (o instanceof Set) n = [3, [...o].map(v => val(v, 'set'))];
  else if (Array.isArray(o)) { const l = new Array(o.length);for (let j = 0; j < o.length; j++) l[j] = j in o ? val(o[j], j) : [0, 'hole'];n = [1, l];const more = Object.keys(o).slice(l.length - l.filter(v => Array.isArray(v) && v[1] === 'hole').length);if (more.length) n[2] = more.flatMap(k => [k, val(o[k], k)]); }
  else { const e = {}, hid = [], names = Object.getOwnPropertyNames(o);if (!i) names.sort();/* (what the battle itself holds comes to it in any order: a screen may ask for a thing first) */for (const k of names) { if (SCREEN.has(k) || k === '__proto__') continue;const d = Object.getOwnPropertyDescriptor(o, k);if (d.get) { lost.push(k); continue; } if (typeof d.value === 'function' && !d.value.at) { if (i) lost.push(k); continue; } if (d.enumerable) e[k] = val(d.value, k); else hid.push(k, d.value); } for (let j = 1; j < hid.length; j += 2) hid[j] = val(hid[j], hid[j - 1]);/* (after the others, wherever they stood) */n = hid.length ? [0, e, hid] : [0, e];if (Object.isFrozen(o)) { n[2] = n[2] || 0; n[3] = 1; } }
  nodes.push(n);
 }
 const text = JSON.stringify({v: FORMAT, xs, nodes});return {text, hash: hash(text), objs, lost};
}
function hash(s) { let a = 0x811c9dc5 | 0, b = 0x1234567 | 0;for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i);a = Math.imul(a ^ c, 16777619);b = Math.imul(b ^ c, 0x5bd1e995);b ^= b >>> 13; } const h = x => (x >>> 0).toString(16).padStart(8, '0');return h(a) + h(b); }
// The text back into a battle. base: a battle made from the same two fleets, for what is shared. into: the objects it was taken from (put), else new ones.
// The text may come from the other player's device: only plain data is made of it, and a way that leads nowhere is an error.
const LIMIT = {text: 4e7, nodes: 6e5};
function load(text, base, into = null) {
 if (typeof text !== 'string' || text.length > LIMIT.text) throw new Error('large');
 const s = JSON.parse(text);if (!s || s.v !== FORMAT || !Array.isArray(s.xs) || !Array.isArray(s.nodes) || !s.nodes.length || s.nodes.length > LIMIT.nodes) throw new Error('format');
 const top = new Map(roots(base)), bad = () => { throw new Error('broken'); };
 const xs = s.xs.map(p => { if (!Array.isArray(p)) bad();let o = top.get(p[0]);for (let i = 1; i < p.length; i++) { const k = p[i];o = Array.isArray(k) ? o instanceof Map ? o.get(k[0]) : null : o && typeof o === 'object' && own(o, k) ? o[k] : null; } if (!o || typeof o !== 'object') throw new Error('version');return o; });
 const objs = into || s.nodes.map(n => { if (!Array.isArray(n)) bad();if (n[0] === 0) return {};if (n[0] === 1) return [];if (n[0] === 2) return new Map();if (n[0] === 3) return new Set();if (n[0] === 4 && own(TYPED, n[1]) && Array.isArray(n[2])) return new TYPED[n[1]](n[2].length);return bad(); });
 const odd = {NaN, Infinity, '-Infinity': -Infinity, '-0': -0};
 const val = (v, k) => { if (typeof v === 'string') return /[<"]/.test(v) ? v.replace(/[<"]/g, c => c === '<' ? '＜' : /Key$/.test(k) ? c : '”') : v;/* no text of it reaches a page as markup (the game's own have neither sign, but for the keys of its caches) */if (!Array.isArray(v)) { if (v && typeof v === 'object') bad();return v; } if (!v.length) return undefined;if (v[1] === 2) return objs[v[0]] ?? bad();if (v[1] === 3) return xs[v[0]] ?? bad();if (v[1] === 'rand') return chance(v[0]);return own(odd, v[1]) ? odd[v[1]] : bad(); };
 s.nodes.forEach((n, i) => {
  const o = objs[i];
  if (n[0] === 0) {
   if (Object.isFrozen(o)) return;const ks = Object.keys(n[1]);
   if (into) { const now = Object.getOwnPropertyNames(o).filter(k => typeof o[k] !== 'function' || o[k].at), hid = n[2] ? n[2].filter((_, j) => !(j % 2)) : [], want = ks.concat(hid);if (now.length !== want.length || now.some((k, j) => k !== want[j])) for (const k of now) delete o[k]; }
   for (const k of ks) if (k !== '__proto__') o[k] = val(n[1][k], k);
   if (n[2]) for (let j = 0; j < n[2].length; j += 2) Object.defineProperty(o, String(n[2][j]), {value: val(n[2][j + 1]), enumerable: false, configurable: true, writable: true});
  } else if (n[0] === 1) { if (Object.isFrozen(o)) return;o.length = 0;n[1].forEach((v, j) => { if (Array.isArray(v) && v[1] === 'hole') o.length = j + 1; else o[j] = val(v); });if (n[2]) for (let j = 0; j < n[2].length; j += 2) if (n[2][j] !== '__proto__') o[n[2][j]] = val(n[2][j + 1]); }
  else if (n[0] === 2) { o.clear();for (let j = 0; j < n[1].length; j += 2) o.set(val(n[1][j]), val(n[1][j + 1])); }
  else if (n[0] === 3) { o.clear();for (const v of n[1]) o.add(val(v)); }
  else n[2].forEach((v, j) => { o[j] = val(v); });
 });
 if (!into) { s.nodes.forEach((n, i) => { if (n[3]) Object.freeze(objs[i]); });const w = objs[0];if (!(w.units instanceof Map) || !(w.groups instanceof Map) || !Array.isArray(w.sides) || w.sides.length !== 2 || w.designs !== base.designs) bad();Rts.adoptWorld(w); }
 return objs[0];
}

// ---------- the other side's view ----------
// Turned round, turned round again it is as it was. The time only ever runs with the sides as they were made (side 0 the player who opened the room).
const turn = (o, k) => { if (o && (o[k] === 0 || o[k] === 1)) o[k] = 1 - o[k]; };
function flip(w) {
 w.sides.reverse();w.sides.forEach((sd, i) => { sd.id = i; });
 for (const u of w.units.values()) { turn(u, 'side');turn(u, 'origSide');turn(u, 'team');if (u.boarding) turn(u.boarding, 'side');if (u.lostTo) u.lostTo = u.lostTo.map(i => 1 - i); }
 for (const l of [w.groups, w.ctgs, w.wings, w.airGroups]) for (const o of l.values()) turn(o, 'side');
 for (const s of w.squads.values()) { turn(s, 'side');if (s.drive) turn(s.drive, 'team');for (const q of s.ind || []) if (q.st) turn(q.st, 'side'); }
 for (const l of [w.missiles, w.events, w.swShots || [], w.ionBolts || []]) for (const o of l) { turn(o, 'side');turn(o, 'winner'); }
 for (const b of w.battles.values()) { for (const e of b.log) turn(e, 'side');if (b.sides) b.sides = b.sides.map(i => 1 - i); }
 if (w.result) turn(w.result, 'winner');return w;
}

// ---------- orders ----------
// What a player may tell his fleet, each with whose it is (the first word names a ship, a group…) and what the call answers when it cannot be. An order not named here is no order: the landing of troops,
// flying a ship by hand and the guns' hand controls are left out of these battles.
const no = why => ({ok: false, why}), ORDERS = {orderUnit: ['units', false], orderGroup: ['groups', false], orderCtg: ['ctgs', false], orderCtgJump: ['ctgs', no], orderJump: ['groups', no], cancelJump: ['groups', false], setArrival: ['groups', false], orderTractor: ['units', no], orderBoard: ['units', no], orderBoardRecall: ['units', no],
 orderHatch: ['units', no], orderHatchFire: ['units', false], orderDetach: ['units', no], orderScuttle: ['units', no], orderRecover: ['units', no], orderDock: ['units', no], orderCarried: ['units', no], orderWing: ['wings', false], orderRaid: ['wings', no], splitGroup: ['groups', null], mergeGroups: ['groups', false], requestConvoy: ['groups', no], orderRelief: ['groups', false]/* 2026-12-30 */};
const NOW = '命令はターンの始めに出します', SET = '命令は確定してあります。変えるときは「命令を直す」を押します', MAX_ORDERS = 2000;
// As the other device will read it: what goes through JSON. A missing last word stays missing (some have a value of their own for it).
const plain = a => { a = a.slice(); while (a.length && a[a.length - 1] === undefined) a.pop(); return JSON.parse(JSON.stringify(a)); };
// (without the ships' drawn shapes: Core plainHulls)
const alike = f => { const was = Core.plainHulls(true); try { return f(); } finally { Core.plainHulls(was); } };
function carryOut(w, side, list) { return alike(() => carry(w, side, list)); }
function carry(w, side, list) {
 const names = new Map(), known = (v, d = 0) => d > 8 ? null : typeof v === 'string' && names.has(v) ? names.get(v) : Array.isArray(v) ? v.map(x => known(x, d + 1)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, known(x, d + 1)])) : v;let done = 0;
 for (const e of (Array.isArray(list) ? list : []).slice(0, MAX_ORDERS)) {
  if (!Array.isArray(e) || typeof e[0] !== 'string' || !own(ORDERS, e[0]) || !Array.isArray(e[1])) continue;
  // (an order that cannot be carried out, or nested without end, is passed over, the same on both devices)
  try { const a = known(e[1]), it = w[ORDERS[e[0]][0]].get(a[0]);if (!it || it.side !== side) continue;const made = CALL[e[0]](w, ...a);if (made) done++;const id = e[0] === 'splitGroup' ? made?.id : e[0] === 'orderDetach' ? w.units.get(a[0])?.group : null;if (id && typeof e[2] === 'string') names.set(e[2], id); } catch (err) { console.warn('order passed over', e[0], err?.message); }
 }
 return done;
}
const CALL = {};let live = null;
// While a battle by turns is on the screen, the orders given on it pass through here: written down while it stands still, refused while it runs. Any other battle is none of its business.
function listen(b) {
 if (live) hush();live = b;
 for (const k of Object.keys(ORDERS)) { const f = CALL[k];Rts[k] = (w, ...a) => {
  if (!live || w !== live.w) return f(w, ...a);const say = ORDERS[k][1], stop = why => { live.onRefuse?.(why);return typeof say === 'function' ? say(why) : say; };
  if (live.mode !== 'plan') return stop(NOW);if (live.locked) return stop(SET);if (live.list.length >= MAX_ORDERS) return stop(NOW);
  const p = plain(a), it = w[ORDERS[k][0]].get(p[0]);if (!it || it.side !== 0) return stop('命令できません');
  const made = f(w, ...p), ok = typeof say === 'function' ? made?.ok : made;if (ok) { const id = k === 'splitGroup' ? made.id : k === 'orderDetach' ? w.units.get(p[0])?.group : null;live.list.push(id ? [k, p, id] : [k, p]);live.onOrder?.(); }
  return made;
 }; }
 // 2026-12-30 (code audit) What the adjutant proposes is written down as the order to each group that it comes to: the other device has no need to work out the same proposal.
 Rts.takeAdvice = (w, side, sys, gid = null) => { if (!live || w !== live.w) return ADVICE(w, side, sys, gid);let n = 0;for (const m of Rts.advise(w, side, sys)?.moves || []) if ((gid == null || m.group === gid) && Rts.orderRelief(w, m.group, m.do)) n++;return n; };
}
const ADVICE = Rts.takeAdvice;
function hush() { live = null;Rts.takeAdvice = ADVICE;for (const k of Object.keys(ORDERS)) Rts[k] = CALL[k]; }
for (const k of Object.keys(ORDERS)) CALL[k] = Rts[k];

// ---------- one battle by turns ----------
// base: the battle made from the two fleets (js/app.js voyRoomWorld), at its start. seat: 0 or 1, whose device this is. seconds: the length of a turn.
class Battle {
 constructor(base, seat, seconds) { this.base = this.w = base;this.seat = seat;this.seconds = seconds;this.n = 0;this.list = [];this.mode = 'still';this.turned = false;this.at = shared(base);for (const k of [...MEMORY, '_rocks', '_scenes', '_wellSys']) if (!own(base, k)) base[k] = undefined;/* (there from the start, whoever asks first) */this.kept = save(base, this.at); }
 // The battle at the start of turn n as the room keeps it. The very state it is in already is not taken up again.
 take(n, text) { this.still();if (hash(text) !== this.kept.hash) { const f = this.w.onHit;this.w = load(text, this.base);if (f) this.w.onHit = f;this.eyes = null;this.kept = save(this.w, this.at); } this.n = n;this.list = [];return this.w; }
 // Back to the start of the turn, in the same objects: the screens go on showing the ships they hold.
 still() { if (this.mode === 'still') { this.show(false);return; } load(this.kept.text, this.base, this.kept.objs);this.turned = false;this.mode = 'still'; }
 // What the battle keeps in mind while it is worked out (who sees what, by side) is laid by meanwhile, and the screens have memories of their own: what a player looks at never tells in the battle.
 show(on = true) { if (this.turned === on) return;const w = this.w;if (this.seat) flip(w);this.turned = on;const l = on ? this.eyes ||= {} : this.mind, was = {};for (const k of MEMORY) { was[k] = w[k];w[k] = l[k]; }if (on) this.mind = was; else this.eyes = was; }
 // The turn's orders are being given (list: those given before, to go on from).
 plan(list = []) { this.still();this.mode = 'plan';this.list = [];carryOut(this.w, this.seat, list);this.list = list.slice();this.show(); }
 // Both sides' orders, the room's opener's first, and the time may run.
 run(both) { this.still();carryOut(this.w, 0, both[0]);carryOut(this.w, 1, both[1]);this.mode = 'run';this.end = (this.n + 1) * this.seconds;this.left = 0;this.w.acc = 0;this.show(); }
 get over() { return this.mode === 'run' && (!!this.w.result || this.w.time >= this.end - 1e-6); }
 // Runs up to dt seconds of the battle, no more than max steps of it: always whole steps, so that both devices stop at the same instant. What is left over only smooths the picture.
 step(dt, max = 1e9) {
  if (this.mode !== 'run' || this.over) return 0;const w = this.w;this.left = Math.min(this.left + dt, TICK * (max + 1));let n = 0;
  if (this.left >= TICK) { this.show(false);w.acc = 0;while (this.left >= TICK && n < max && !this.over) { this.left -= TICK;n++;alike(() => Rts.step(w, TICK, 1));w.acc = 0; } this.show(); }
  w.acc = this.over ? 0 : Math.min(this.left, TICK);return n;
 }
 // The turn has run: the state the next one starts from.
 done() { if (!this.over) throw new Error('running');this.show(false);this.w.acc = 0;this.w._scene = this.w._stowSeen = undefined;/* (of this moment only) */this.kept = save(this.w, this.at);this.n++;this.mode = 'still';this.list = [];return {n: this.n, text: this.kept.text, hash: this.kept.hash, result: this.w.result ? this.w.result.winner : null}; }
 listen() { listen(this); }
 hush() { if (live === this) hush(); }
}
return {FORMAT, save, load, hash, flip, chance, shared, carryOut, ORDERS, NOW, SET, Battle, hush};
})();
