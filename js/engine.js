/* ============================================================
   engine.js — background geometry & performance engine (v12).
   The same code runs inside a Web Worker or, when workers are not
   available, inline on the interface thread. The editor owns the
   design. The engine mirrors it from public state (fields without
   a leading underscore), keeps its own keyed caches, and returns
   meshes, performance figures and derived state: clipped and
   integrated compartments, weapon mounts and bay openings.
   ============================================================ */
/* ============================================================
   The value format of computed design data (KSPack).
   A design file holds the design itself (JSON) and what was worked out from
   it: the performance table, the 3D shapes and the interior allocation tables
   (user 2026-12-22「JSON＋3Dデータと割り付け表、性能表で設計図を書き出す」).
   Those are graphs with typed arrays, Maps, Sets, shared objects and numbers
   JSON has no words for (NaN, Infinity, -0, undefined). KSPack writes such a
   value to bytes and reads the identical value back: nothing is rounded.
   Layout: a header, then separate streams (tags, integers, float table and
   indices, strings, typed arrays), each arranged so that gzip works well.
   ============================================================ */
const KSPack = (() => {
'use strict';
const T = {NULL: 0, UNDEF: 1, TRUE: 2, FALSE: 3, INT: 4, NUM: 5, STR: 6, ARR: 7, NUMS: 8, INTS: 9, OBJ: 10, MAP: 11, SET: 12, REF: 13, VIEW: 14, ROWS: 15, HOLE: 16, BUF: 17, PTS: 18};
const VIEWS = {Float32Array, Float64Array, Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array}, NAMES = Object.keys(VIEWS);
const tagOf = v => Object.prototype.toString.call(v).slice(8, -1);
const isInt = v => Number.isInteger(v) && v < 2147483648 && v >= -2147483648 && !(v === 0 && 1 / v < 0);
class Bytes {
  constructor() { this.a = new Uint8Array(4096); this.n = 0; }
  need(k) { if (this.n + k <= this.a.length) return; const b = new Uint8Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b; }
  u8(v) { this.need(1); this.a[this.n++] = v; }
  uv(v) { this.need(10); while (v > 127) { this.a[this.n++] = v % 128 | 128; v = Math.floor(v / 128); } this.a[this.n++] = v; }
  sv(v) { this.uv(v < 0 ? -v * 2 - 1 : v * 2); }
  put(b) { this.need(b.length); this.a.set(b, this.n); this.n += b.length; }
  out() { return this.a.subarray(0, this.n); }
}
// Bytes of equal rank side by side: x0 x1 x2 …, then the next byte of each (lossless).
function planes(bytes, w) { const N = bytes.length / w, o = new Uint8Array(bytes.length); for (let j = 0; j < w; j++) for (let i = 0, k = j; i < N; i++, k += w) o[j * N + i] = bytes[k]; return o; }
function unplanes(bytes, w) { const N = bytes.length / w, o = new Uint8Array(bytes.length); for (let j = 0; j < w; j++) for (let i = 0, k = j; i < N; i++, k += w) o[k] = bytes[j * N + i]; return o; }
// A typed array's own layout, whichever its content suits: 0 as it is; 1 points met again (floats in threes: the distance back, 0 for a new
// one, then the new ones axis by axis); 2 differences of whole numbers (an index list). Bits are compared, so every value comes back as it was.
function layArray(type, b) {
  const w = VIEWS[type].BYTES_PER_ELEMENT, n = b.length / w;
  if (type[0] === 'F' && n % 3 === 0 && n > 8) {
    const k = 3 * w / 4, u = new Uint32Array(b.slice().buffer), N = n / 3, bits = Math.ceil(Math.log2(N * 2 + 2)), mask = (1 << bits) - 1, tab = new Int32Array(1 << bits).fill(-1), kept = new Uint32Array(N), hop = new Bytes(); let m = 0;
    for (let i = 0; i < N; i++) {
      const o = i * k; let h = 0; for (let j = 0; j < k; j++) h = Math.imul(h ^ u[o + j], 2654435761) ^ h >>> 15; h = (h ^ h >>> 13) & mask;
      let hit = -1; for (; tab[h] >= 0; h = h + 1 & mask) { const q = kept[tab[h]] * k; let same = true; for (let j = 0; j < k && same; j++) same = u[q + j] === u[o + j]; if (same) { hit = tab[h]; break; } }
      if (hit >= 0) hop.uv(m - hit); else { tab[h] = m; kept[m++] = i; hop.uv(0); }
      if (i === 4095 && m > 3300) return {l: 0, b};
    }
    if (m > N * .8) return {l: 0, b};
    const cols = new Uint8Array(m * 3 * w); for (let j = 0; j < 3; j++) for (let i = 0; i < m; i++) { const f = (kept[i] * 3 + j) * w; cols.set(b.subarray(f, f + w), (j * m + i) * w); }
    const out = new Bytes(); out.uv(N); out.uv(m); out.uv(hop.n); out.put(hop.out()); out.put(planes(cols, w)); return {l: 1, b: out.out()};
  }
  if ((type === 'Uint32Array' || type === 'Int32Array') && n > 8) { const a = new Int32Array(b.slice().buffer), d = new Int32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = a[i] - p | 0; p = a[i]; d[i] = t << 1 ^ t >> 31; } return {l: 2, b: planes(new Uint8Array(d.buffer), 4)}; }
  return {l: 0, b};
}
function unlayArray(type, l, p) {
  const V = VIEWS[type], w = V.BYTES_PER_ELEMENT;
  if (l === 0) return new V(p.slice().buffer);
  if (l === 2) { const d = new Int32Array(unplanes(p, 4).buffer), a = new Int32Array(d.length); let q = 0; for (let i = 0; i < d.length; i++) a[i] = q = q + (d[i] >>> 1 ^ -(d[i] & 1)) | 0; return new V(a.buffer); }
  if (l !== 1) throw Error('design pack: unknown layout'); let at = 0; const uv = () => { let v = 0, m = 1, b; do { if (at >= p.length) throw Error('design pack: cut short'); b = p[at++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
  const N = uv(), m = uv(), hn = uv(), end = at + hn; if (end + m * 3 * w !== p.length) throw Error('design pack: cut short'); const cols = new V(unplanes(p.subarray(end), w).buffer), out = new V(N * 3); let k = 0;
  for (let i = 0; i < N; i++) { const h = uv(), q = h ? k - h : k++; out[i * 3] = cols[q]; out[i * 3 + 1] = cols[m + q]; out[i * 3 + 2] = cols[2 * m + q]; } return out;
}
function encode(root) {
  // First walk: which objects are met more than once (shared or cyclic), so that only those take a number.
  const seen = new Set(), shared = new Set(), walk = [root];
  while (walk.length) {
    const v = walk.pop(); if (v === null || typeof v !== 'object') continue;
    if (seen.has(v)) { shared.add(v); continue; } seen.add(v);
    if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer || tagOf(v) === 'ArrayBuffer') continue;
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) if (v[i] !== null && typeof v[i] === 'object') walk.push(v[i]); }
    else if (tagOf(v) === 'Map') for (const [k, x] of v) walk.push(k, x);
    else if (tagOf(v) === 'Set') for (const x of v) walk.push(x);
    else for (const k of Object.keys(v)) walk.push(v[k]);
  }
  seen.clear();
  const tags = new Bytes(), ints = new Bytes(), hops = new Bytes(), points = [], pointId = new Map(), strs = [], strId = new Map(), shapes = [], shapeId = new Map(), nums = [], numId = new Map(), idx = [], blobs = [], blobId = new Map(), refs = new Map();
  const str = s => { let i = strId.get(s); if (i === undefined) { strId.set(s, i = strs.length); strs.push(s); } return i; };
  const num = v => { const k = v === 0 && 1 / v < 0 ? '-0' : v; let i = numId.get(k); if (i === undefined) { numId.set(k, i = nums.length); nums.push(v); } idx.push(i); };
  const slot = v => { const k = v === 0 && 1 / v < 0 ? '-0' : v; let i = numId.get(k); if (i === undefined) { numId.set(k, i = nums.length); nums.push(v); } return i; };
  // A point (three coordinates) met before is the distance back to it, a new one is 0: a surface's triangles repeat each corner about six times.
  const point = (x, y, z) => { const a = slot(x), b = slot(y), c = slot(z), k = a * 67108864 + b, row = pointId.get(k), q = points.length / 3; let i = row && row.get(c); if (i !== undefined) { hops.uv(q - i); return; } if (row) row.set(c, q); else pointId.set(k, new Map([[c, q]])); points.push(a, b, c); hops.uv(0); };
  const blob = v => {
    const buf = v instanceof ArrayBuffer || tagOf(v) === 'ArrayBuffer', b = buf ? new Uint8Array(v) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength), type = buf ? 'Uint8Array' : tagOf(v);
    if (!VIEWS[type]) throw Error('design pack: unknown array ' + type);
    let h = 2166136261, g = 5381; for (let i = 0; i < b.length; i++) { h = Math.imul(h ^ b[i], 16777619); g = Math.imul(g, 33) + b[i] | 0; }
    const key = type + ':' + b.length + ':' + (h >>> 0) + ':' + (g >>> 0), rows = blobId.get(key) || []; let i = rows.find(q => { const c = blobs[q].b; for (let k = 0; k < c.length; k++) if (c[k] !== b[k]) return false; return true; });
    if (i === undefined) { i = blobs.length; blobs.push({type, b}); rows.push(i); blobId.set(key, rows); } return i;
  };
  const plainRow = (a, n) => { if (!Array.isArray(a) || a.length !== n || shared.has(a)) return false; for (let i = 0; i < n; i++) if (typeof a[i] !== 'number') return false; return true; };
  // An explicit stack: a design's graph can be deeper than the call stack allows.
  const stack = [root]; const HOLE = {};
  while (stack.length) {
    const v = stack.pop();
    if (v === HOLE) { tags.u8(T.HOLE); continue; }
    if (v === null) { tags.u8(T.NULL); continue; }
    const t = typeof v;
    if (t === 'undefined' || t === 'function') { tags.u8(T.UNDEF); continue; }
    if (t === 'boolean') { tags.u8(v ? T.TRUE : T.FALSE); continue; }
    if (t === 'number') { if (isInt(v)) { tags.u8(T.INT); ints.sv(v); } else { tags.u8(T.NUM); num(v); } continue; }
    if (t === 'string') { tags.u8(T.STR); ints.uv(str(v)); continue; }
    if (t !== 'object') throw Error('design pack: ' + t);
    if (shared.has(v)) { const r = refs.get(v); if (r !== undefined) { tags.u8(T.REF); ints.uv(r); continue; } refs.set(v, refs.size); tags.u8(T.REF); ints.uv(refs.size - 1); /* first use: the value follows */ }
    if (ArrayBuffer.isView(v)) { tags.u8(T.VIEW); ints.uv(blob(v)); continue; }
    const kind = tagOf(v);
    if (kind === 'ArrayBuffer') { tags.u8(T.BUF); ints.uv(blob(v)); continue; }
    if (Array.isArray(v)) {
      const n = v.length; let numeric = n > 0, whole = true; for (let i = 0; i < n && numeric; i++) { if (typeof v[i] !== 'number') numeric = false; else if (whole && !isInt(v[i])) whole = false; }
      if (numeric) { tags.u8(whole ? T.INTS : T.NUMS); ints.uv(n); if (whole) { let p = 0; for (const x of v) { ints.sv(x - p); p = x; } } else if (n % 3 === 0 && n > 8) { tags.a[tags.n - 1] = T.PTS; for (let i = 0; i < n; i += 3) point(v[i], v[i + 1], v[i + 2]); } else for (const x of v) num(x); continue; }
      const w = n > 1 && Array.isArray(v[0]) ? v[0].length : 0;
      if (w && w < 17) { let ok = true; for (let i = 0; i < n && ok; i++) ok = plainRow(v[i], w); if (ok) { tags.u8(T.ROWS); ints.uv(n); ints.uv(w); if (w === 3) for (const r of v) point(r[0], r[1], r[2]); else for (const r of v) for (const x of r) num(x); continue; } }
      tags.u8(T.ARR); ints.uv(n); for (let i = n - 1; i >= 0; i--) stack.push(i in v ? v[i] : HOLE); continue;
    }
    if (kind === 'Map') { tags.u8(T.MAP); ints.uv(v.size); const e = [...v]; for (let i = e.length - 1; i >= 0; i--) stack.push(e[i][1], e[i][0]); continue; }
    if (kind === 'Set') { tags.u8(T.SET); ints.uv(v.size); const e = [...v]; for (let i = e.length - 1; i >= 0; i--) stack.push(e[i]); continue; }
    if (kind !== 'Object') throw Error('design pack: unknown object ' + kind);
    const keys = Object.keys(v).filter(k => typeof v[k] !== 'function'), sk = keys.map(str).join(); let s = shapeId.get(sk); if (s === undefined) { shapeId.set(sk, s = shapes.length); shapes.push(keys.map(str)); }
    tags.u8(T.OBJ); ints.uv(s); for (let i = keys.length - 1; i >= 0; i--) stack.push(v[keys[i]]);
  }
  // The float table in numeric order, so that neighbours share their upper bytes; the indices follow it.
  const order = nums.map((_, i) => i).sort((a, b) => { const x = nums[a], y = nums[b]; return x !== x ? -1 : y !== y ? 1 : x - y || a - b; }), place = new Uint32Array(nums.length); order.forEach((q, i) => { place[q] = i; });
  const table = Float64Array.from(order, q => nums[q]), wide = nums.length > 65535, ix = wide ? Uint32Array.from(idx, i => place[i]) : Uint16Array.from(idx, i => place[i]);
  const laid = blobs.map(b => layArray(b.type, b.b));
  const u32 = new Uint32Array(points.length); for (let j = 0, k = 0, N = points.length / 3; j < 3; j++) for (let i = 0; i < N; i++) u32[k++] = place[points[i * 3 + j]];
  const u8 = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), head = new Bytes(), text = new TextEncoder().encode(JSON.stringify(strs));
  for (const s of shapes) { head.uv(s.length); for (const k of s) head.uv(k); }
  const parts = [head.out(), tags.out(), ints.out(), planes(u8(table), 8), planes(u8(ix), wide ? 4 : 2), text, hops.out(), planes(u8(u32), 4), ...laid.map(q => q.b)];
  const meta = new Bytes(); meta.put(Uint8Array.of(75, 83, 80, 49)); /* KSP1 */ meta.uv(shapes.length); meta.uv(refs.size); meta.u8(wide ? 1 : 0); meta.uv(blobs.length); for (const b of blobs) meta.u8(NAMES.indexOf(b.type)); for (const q of laid) meta.u8(q.l); for (const p of parts) meta.uv(p.length);
  let len = meta.n; for (const p of parts) len += p.length; const out = new Uint8Array(len); out.set(meta.out(), 0); let o = meta.n; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
function decode(bytes) {
  let at = 0; const uvOf = a => { let v = 0, m = 1, b; do { if (at >= a.length) throw Error('design pack: cut short'); b = a[at++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
  if (bytes[0] !== 75 || bytes[1] !== 83 || bytes[2] !== 80 || bytes[3] !== 49) throw Error('design pack: not this format'); at = 4;
  const nShape = uvOf(bytes), nRef = uvOf(bytes), wide = bytes[at++] === 1, nBlob = uvOf(bytes), types = []; for (let i = 0; i < nBlob; i++) types.push(NAMES[bytes[at++]]); const lay = []; for (let i = 0; i < nBlob; i++) lay.push(bytes[at++]);
  const lens = []; for (let i = 0; i < 8 + nBlob; i++) lens.push(uvOf(bytes)); let o = at; const parts = lens.map(n => { const p = bytes.subarray(o, o + n); o += n; return p; }); if (o !== bytes.length) throw Error('design pack: cut short');
  const strs = JSON.parse(new TextDecoder().decode(parts[5])), table = new Float64Array(unplanes(parts[3], 8).buffer), ib = unplanes(parts[4], wide ? 4 : 2), ix = wide ? new Uint32Array(ib.buffer) : new Uint16Array(ib.buffer);
  at = 0; const shapes = []; for (let i = 0; i < nShape; i++) { const n = uvOf(parts[0]), k = []; for (let j = 0; j < n; j++) k.push(strs[uvOf(parts[0])]); if (k.includes('__proto__')) throw Error('design pack: refused key'); shapes.push(k); }
  const blobs = parts.slice(8).map((p, i) => unlayArray(types[i], lay[i], p)), used = new Uint8Array(nBlob);
  const pt = new Uint32Array(unplanes(parts[7], 4).buffer), nPt = pt.length / 3, hops = parts[6]; let hi = 0, np = 0;
  const point = (a, i) => { let v = 0, m = 1, b; do { if (hi >= hops.length) throw Error('design pack: cut short'); b = hops[hi++]; v += (b & 127) * m; m *= 128; } while (b & 128); const q = v ? np - v : np++; a[i] = table[pt[q]]; a[i + 1] = table[pt[nPt + q]]; a[i + 2] = table[pt[2 * nPt + q]]; };
  const ints = parts[2], tags = parts[1]; let ti = 0, ii = 0, ni = 0;
  const uv = () => { let v = 0, m = 1, b; do { b = ints[ii++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u % 2 ? -(u + 1) / 2 : u / 2; };
  const refs = new Array(nRef), have = new Uint8Array(nRef), view = () => { const i = uv(), b = blobs[i]; if (used[i]) return b.slice(); used[i] = 1; return b; };
  // Containers under construction: what to do with the next value.
  const stack = []; let root, done = false;
  const place = v => {
    for (;;) {
      if (!stack.length) { root = v; done = true; return; }
      const f = stack[stack.length - 1];
      if (f.k === 0) { if (v !== HOLE) f.o[f.i] = v; f.i++; if (f.i < f.n) return; }
      else if (f.k === 1) { f.o[f.keys[f.i++]] = v; if (f.i < f.n) return; }
      else if (f.k === 2) { if (f.i++ % 2) f.o.set(f.key, v); else f.key = v; if (f.i < f.n) return; }
      else { f.o.add(v); if (++f.i < f.n) return; }
      stack.pop(); return;
    }
  };
  const HOLE = {};
  const open = (frame, ref) => { if (ref >= 0) { refs[ref] = frame.o; have[ref] = 1; } place2(frame); };
  // The container itself is handed to its parent at once; its children fill it afterwards.
  const place2 = frame => { const depth = stack.length; if (!frame.n) { place(frame.o); return; } if (depth) { const f = stack[depth - 1]; place(frame.o); stack.push(frame); void f; } else { root = frame.o; stack.push(frame); } };
  while (!done) {
    if (ti >= tags.length) { if (!stack.length && root !== undefined) break; throw Error('design pack: cut short'); }
    let t = tags[ti++], ref = -1;
    if (t === T.REF) { const r = uv(); if (have[r]) { place(refs[r]); if (!stack.length) break; continue; } ref = r; t = tags[ti++]; }
    let v;
    if (t === T.NULL) v = null; else if (t === T.UNDEF) v = undefined; else if (t === T.TRUE) v = true; else if (t === T.FALSE) v = false; else if (t === T.HOLE) v = HOLE;
    else if (t === T.INT) v = sv(); else if (t === T.NUM) v = table[ix[ni++]]; else if (t === T.STR) v = strs[uv()];
    else if (t === T.NUMS) { const n = uv(); v = new Array(n); for (let i = 0; i < n; i++) v[i] = table[ix[ni++]]; }
    else if (t === T.INTS) { const n = uv(); v = new Array(n); let p = 0; for (let i = 0; i < n; i++) v[i] = p += sv(); }
    else if (t === T.ROWS) { const n = uv(), w = uv(); v = new Array(n); for (let i = 0; i < n; i++) { const r = new Array(w); if (w === 3) point(r, 0); else for (let j = 0; j < w; j++) r[j] = table[ix[ni++]]; v[i] = r; } }
    else if (t === T.PTS) { const n = uv(); v = new Array(n); for (let i = 0; i < n; i += 3) point(v, i); }
    else if (t === T.VIEW) v = view(); else if (t === T.BUF) v = view().buffer;
    else if (t === T.ARR) { const n = uv(); open({k: 0, o: new Array(n), n, i: 0}, ref); if (!stack.length) break; continue; }
    else if (t === T.OBJ) { const keys = shapes[uv()]; open({k: 1, o: {}, keys, n: keys.length, i: 0}, ref); if (!stack.length) break; continue; }
    else if (t === T.MAP) { const n = uv() * 2; open({k: 2, o: new Map(), n, i: 0, key: null}, ref); if (!stack.length) break; continue; }
    else if (t === T.SET) { const n = uv(); open({k: 3, o: new Set(), n, i: 0}, ref); if (!stack.length) break; continue; }
    else throw Error('design pack: unknown tag ' + t);
    if (ref >= 0) { refs[ref] = v; have[ref] = 1; }
    place(v); if (!stack.length) break;
  }
  if (ti !== tags.length) throw Error('design pack: more data than expected');
  return root;
}
return {encode, decode};
})();
/* The design file (user 2026-12-22「ゲームの側でもJSON＋3Dデータと割り付け表、性能表で設計図を書き出す方式」): the gzip JSON of the
   design, as a bundled design's file always was, followed by what was worked out from it. A program that knows
   only the first part reads the design (gunzip gives its JSON); one that knows the rest opens it without computing.
     [gzip: design JSON] ["\0KUATDAT"] [gzip: section] … [head: JSON] [head length, u32] ["KUATDSN1"]
   head {format, v, design: {bytes, sha256 of the JSON}, made: {figures, shapes, refs}, sections: {name: {at, bytes, raw}}}.
   `made` names the versions the sections were worked out under: another version's are not used, and the design is worked out again. */
const KSDesignFile = (() => {
'use strict';
const END = 'KUATDSN1', MARK = '\0KUATDAT'/* after the design: a zero byte ends a gzip for a reader that would go on to a next member */, LIMIT = 1 << 30;
const hex = b => Array.from(new Uint8Array(b), v => v.toString(16).padStart(2, '0')).join('');
const sha256 = async b => hex(await crypto.subtle.digest('SHA-256', b));
async function gunzip(bytes, limit = LIMIT) {
  // Read piece by piece: a file that opens to more than it says is refused before it fills the memory.
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(), parts = []; let n = 0;
  for (;;) { const {done, value} = await reader.read(); if (done) break; n += value.length; if (n > limit) { reader.cancel().catch(() => {}); throw Error('larger than it says'); } parts.push(value); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
async function gzip(bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); }
// The parts of a file: its design's gzip and, when something was worked out beside it, the head. A plain gzip has no head.
function split(file) {
  const b = file instanceof Uint8Array ? file : new Uint8Array(file), n = b.length;
  // 2026-12-23 #198 no end, or a head that cannot be read (a file cut off on its way): the design is what stands in front of the mark join() puts behind it.
  const whole = () => { let i = b.indexOf(0); while (i >= 0 && ![...MARK].every((c, k) => b[i + k] === c.charCodeAt(0))) i = b.indexOf(0, i + 1); return {design: i < 0 ? b : b.subarray(0, i), head: null, section: () => null}; };
  if (b[0] !== 31 || b[1] !== 139) return null;
  if (n < 32 || new TextDecoder('latin1').decode(b.subarray(n - 8)) !== END) return whole();
  const size = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(n - 12, true), at = n - 12 - size; if (at < 18 || size > 65536) return whole();
  let head = null; try { head = JSON.parse(new TextDecoder().decode(b.subarray(at, n - 12))); } catch (e) { return whole(); }
  const D = head?.design, whole1 = v => Number.isSafeInteger(v) && v >= 0;
  if (head?.format !== 'kuat-design' || !whole1(D?.bytes) || D.bytes > at || !/^[a-f0-9]{64}$/.test(D.sha256 || '')) return whole();
  const design = b.subarray(0, D.bytes), rows = head.sections && typeof head.sections === 'object' ? head.sections : {};
  const ok = head.v === 1 && Object.values(rows).every(r => whole1(r?.at) && whole1(r?.bytes) && whole1(r?.raw) && r.raw <= LIMIT && r.at >= D.bytes && r.at + r.bytes <= at);
  return {design, head: ok ? head : null, section: name => ok && Object.hasOwn(rows, name) ? gunzip(b.subarray(rows[name].at, rows[name].at + rows[name].bytes), rows[name].raw).then(KSPack.decode) : null};
}
// sections: {name: Uint8Array of KSPack}; zip: another gzip (the generator's, which packs tighter).
async function join(designGzip, designSha256, made, sections, zip = gzip) {
  const mark = new TextEncoder().encode(MARK), parts = [designGzip, mark], rows = {}; let at = designGzip.length + mark.length;
  for (const [name, raw] of Object.entries(sections)) { const z = await zip(raw); rows[name] = {at, bytes: z.length, raw: raw.length}; parts.push(z); at += z.length; }
  const head = new TextEncoder().encode(JSON.stringify({format: 'kuat-design', v: 1, design: {bytes: designGzip.length, sha256: designSha256}, made, sections: rows})), size = new Uint8Array(4); new DataView(size.buffer).setUint32(0, head.length, true); parts.push(head, size, new TextEncoder().encode(END));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
return {split, join, gunzip, gzip, sha256};
})();

const YardEngine = (() => {
'use strict';
const C = Core, G = Gfx;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

let post = () => {};
let shipGen = 0, lastStats = null; // v13 LOAD the editor's latest figures, for a trial flight of the same design
let ship = null, hullKey = '', lastInfo = null, lastOverlap = '', view = {coded: false};
const queue = [];
let running = false;
let inlineHost = false;
let wakeStats = null;
// Placement previews are independent transactions. They never replace the
// worker's current design, and their results are valid only for the operation
// and source generation that requested them.
let placementSequence = 0;
const placementOperations = new Map(), placementDesignGenerations = new Map();
// This isolated source mirror keeps the selected parent's exact mesh warm
// between stamps. It is never the statistics engine's authoritative ship.
let placementSource = null;
function placementCandidate(job) {
  const candidate = typeof job.state === 'string' ? JSON.parse(job.state) : JSON.parse(JSON.stringify(job.state));
  if (!candidate || !Array.isArray(candidate.parts)) throw new Error('Invalid placement source design');
  const globals = JSON.stringify(candidate, (key, value) => key[0] === '_' || key === 'parts' || key === 'fits' || key === 'nextId' ? undefined : value);
  const previous = placementSource?.designId === job.designId && placementSource.globals === globals ? placementSource.parts : null, parts = new Map();
  candidate.parts = candidate.parts.map(part => {
    const signature = JSON.stringify(part), old = previous?.get(part.id);
    // Refresh may repair metadata on its temporary branch. Such public edits
    // cannot be carried into a later snapshot that never authored them.
    const unchanged = old?.signature === signature && JSON.stringify(old.part, (key, value) => key[0] === '_' ? undefined : value) === signature;
    const value = unchanged ? old.part : part;
    parts.set(part.id, {signature, part: value}); return value;
  });
  // Cached meshes belong to this snapshot's cut/occupancy context. Rebind
  // ship references rather than retaining older complete design graphs.
  for (const part of candidate.parts) { part._solidCutShip = candidate; if (part._envelope) part._envelope = candidate; }
  placementSource = {designId: job.designId, globals, parts};
  candidate.fits ||= [];
  return candidate;
}
const placementOperationKey = job => JSON.stringify([job.designId, job.operationId]);
const isPlacementJob = job => job.type === 'placement' || job.type === 'trenchArmament';
function placementGeneration(job) {
  if (job.designId == null || !Number.isSafeInteger(job.gen) || job.gen < 0) return;
  const prior = placementDesignGenerations.get(job.designId);
  if (prior == null || job.gen > prior) placementDesignGenerations.set(job.designId, job.gen);
  while (placementDesignGenerations.size > 128) placementDesignGenerations.delete(placementDesignGenerations.keys().next().value);
}
function placementCurrent(job) {
  const operation = placementOperations.get(placementOperationKey(job));
  return operation && !operation.cancelled && operation.sequence === job.placementSequence &&
    placementDesignGenerations.get(job.designId) === job.gen;
}
function resolvePlacementSurface(candidate, part, request, list, parentId) {
  // Early authoring meshes permit a real native pick before the expensive
  // ship-wide exposure survey. Bind that exact hit to a stable semantic face
  // here, on the selected parent only. An explicitly supplied lost face is
  // still rejected by Core; saved references are never silently reassigned.
  if (request.hostSurfaceId != null || !request.hit || parentId == null || typeof C.surfacePatches !== 'function' || typeof C.rayTris !== 'function') return {request};
  const capability = C.placementCapability(part), mode = request.mode || part.placement?.mode || capability.allowedModes[0];
  if (list !== 'fits' && capability.space !== 'exterior' || !capability.allowedModes.includes(mode)) return {request};
  const point = request.hit.p, normal = request.hit.n;
  if (![point, normal].every(v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)) || C.len(normal) < 1e-12) return {request};
  const parent = candidate.parts.find(p => p.id === parentId);
  if (!parent) return {request};
  const bounds = C.partAABB(parent), extent = Math.max(...[0, 1, 2].map(i => bounds[i + 3] - bounds[i]));
  const tolerance = C.PLACEMENT_TOLERANCES, reach = Math.max(tolerance.coordinate, extent * tolerance.relativeCoordinate) * 64;
  const n = C.norm(normal), origin = C.add(point, C.mul(n, reach)), patches = C.surfacePatches(candidate, true, false, new Set(['p' + parentId]));
  const matches = [];
  for (const patch of patches) {
    const hit = C.rayTris(patch.triangles, origin, C.mul(n, -1), reach * 2);
    if (hit && C.dot(hit.n, n) > .5) matches.push({patch, distance: C.len(C.sub(hit.p, point))});
  }
  matches.sort((a, b) => a.distance - b.distance || a.patch.id.localeCompare(b.patch.id));
  if (!matches.length) return {failure: {ok: false, code: 'surface-missing', error: '指定した取付先の実形状に取付面がありません。面を選び直してください'}};
  // Do not snap the point or relax Core's contact tolerance: the original
  // authored-mesh hit undergoes the same strict shape/contact checks below.
  return {request: {...request, hostSurfaceId: matches[0].patch.id}};
}
function placementEffectiveGeometry(part) {
  const fields = {
    placement: ['local', 'volume', 'area'],
    clip: ['tris', 'volume', 'area', 'bounds', 'requestedVolume', 'retained', 'explicitPlacement'],
    packing: ['tris', 'volume', 'area', 'boxes', 'bounds', 'requestedVolume', 'retained', 'cell', 'limited', 'searchLimited']
  }, out = {};
  for (const [kind, keys] of Object.entries(fields)) {
    const cache = part?.[kind === 'placement' ? '_placementGeometry' : '_' + kind];
    if (cache) out[kind] = Object.fromEntries(keys.filter(key => cache[key] !== undefined).map(key => [key, cache[key]]));
  }
  return out;
}
function placementReply(job, result, extra = {}) {
  const r = job.request || {};
  // Solver meshes are public authoring geometry; private caches can point at
  // the complete temporary ship. Do not send those graphs back with a ghost.
  const publicResult = result == null ? null : JSON.parse(JSON.stringify(result, (key, value) => key[0] === '_' ? undefined : value));
  if (result?.ok) {
    publicResult.effectiveGeometry = placementEffectiveGeometry(result.part);
    if (result.results) publicResult.results.forEach((row, i) => { row.effectiveGeometry = placementEffectiveGeometry(result.results[i].part); });
  }
  post({type: job.type === 'trenchArmament' ? 'trenchArmament' : 'placement', id: job.id, gen: job.gen, designId: job.designId, operationId: job.operationId,
    partId: r.partId ?? r.part?.id, fitId: r.fitId ?? r.fit?.id,
    entityKind: r.entityKind ?? (r.list === 'fits' || r.fit || r.part?._fit ? 'fit' : 'part'),
    list: r.list ?? (r.fit || r.part?._fit ? 'fits' : 'parts'), parentStructureId: r.parentStructureId, hostId: r.hostId,
    geometryRevision: r.geometryRevision, parentGeometryRevision: r.parentGeometryRevision,
    placementModelVersion: r.placementModelVersion, result: publicResult, ...extra});
}
function cancelPlacement(job) {
  const key = placementOperationKey(job), operation = placementOperations.get(key);
  if (operation) operation.cancelled = true;
  for (let i = queue.length - 1; i >= 0; i--) {
    const queued = queue[i];
    if (isPlacementJob(queued) && placementOperationKey(queued) === key) {
      queue.splice(i, 1); placementReply(queued, null, {cancelled: true, stale: true});
    }
  }
}
function waitForStats(ms) {
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); if (wakeStats === done) wakeStats = null; resolve(); };
    const timer = setTimeout(done, ms);
    wakeStats = done;
  });
}

// ---------- transfer helpers ----------
// The outer surface for collision and hits (Core.hullRadialMap): the solid meshes of a fleet model, around its centre.
// Built once per model and kept for the session (the Death Star's takes a few seconds; an ordinary ship far less).
const RADIAL_CACHE_MAX = 24, radialCache = new Map(), RADIAL_SKIP = /^(gen|shield|hyper|hangar|hatchOpen|hatchRay|trialTarget)$/;
// (every solid mesh of the model: hull, structures and plates, engines and nozzles, fittings, turrets; not the interior
// machinery drawn in cutaways, the open hatches or the trial's target marker)
const radialMeshes = geometry => Object.keys(geometry.meshes).filter(name => !RADIAL_SKIP.test(name));
function geometryRadial(geometry, len) {
  if (!geometry?.meshes || typeof C.hullRadialMap !== 'function') return null;
  const names = radialMeshes(geometry); let n = 0; for (const name of names) { const g = geometry.meshes[name]?.geo; if (g?.pos && g?.idx) n += (g.ni ?? g.idx.length); }
  if (!n) return null; const T = new Float32Array(n * 3); let k = 0;
  for (const name of names) { const g = geometry.meshes[name]?.geo; if (!g?.pos || !g?.idx) continue; const ni = g.ni ?? g.idx.length; for (let i = 0; i < ni; i++) { const v = g.idx[i] * 3; T[k++] = g.pos[v]; T[k++] = g.pos[v + 1]; T[k++] = g.pos[v + 2]; } }
  try { return C.hullRadialMap(T, geometry.center || [0, 0, 0], len); } catch (e) { return null; }
}
function geoOut(g, transfer) {
  if (!g) return null;
  const o = {n: g.n, ni: g.ni, pos: g.pos.slice(0, g.n * 3), nor: g.nor.slice(0, g.n * 3), uv: g.uv.slice(0, g.n * 2), col: g.col.slice(0, g.n * 4), idx: g.idx.slice(0, g.ni)};
  const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  for(let i=0;i<o.n*3;i+=3)for(let a=0;a<3;a++){const v=o.pos[i+a];if(v<bounds[a])bounds[a]=v;if(v>bounds[a+3])bounds[a+3]=v;}
  o.bounds=o.n?bounds:null;o.boundsVertexCount=o.n;
  if (transfer) transfer.push(o.pos.buffer, o.nor.buffer, o.uv.buffer, o.col.buffer, o.idx.buffer);
  return o;
}
function linesOut(l, transfer) { if (!l) return null; const o = {pos: l.pos.slice(), col: l.col.slice()}; if (transfer) transfer.push(o.pos.buffer, o.col.buffer); return o; }
// The editor's report needs totals and settings. Geometry and compiled
// reservations already travel in their own source/cache payloads.
function surfaceReportOut(report){
 if(!report)return null;
 return {...report,patches:(report.patches||[]).map(p=>{const {triangles,exposedTriangles,polygon,cells,...row}=p;if(row.config){const {aggregate,...config}=row.config;row.config=config;}return row;})};
}
// Display projections are prepared with the worker's current derived caches.
// The interface receives values, never another physics job in a render callback.
function catalogueAccelerationG(S){const rated=S?.propulsion?.ratedAccelMps2??S?.ratedAccelMps2,limit=S?.propulsion?.accelerationLimitMps2??S?.maximumAccelMps2,a=Number.isFinite(rated)&&Number.isFinite(limit)?Math.min(rated,limit):Number.isFinite(limit)?limit:rated;return Number.isFinite(a)?Math.max(0,a)/C.G0:Math.max(0,S?.accelG||0);}
function catalogueValues(stats,design){
 if(!stats)return stats;const work=design&&C.surfaceWorkingShip?C.surfaceWorkingShip(design):design,parts=work?.parts||[],fits=work?.fits||[],shields=parts.filter(p=>['shield','localShield'].includes(p.k)&&!p.surfaceUnplaced),weapons=fits.filter(f=>C.FITS[f.k]?.cat==='w'&&!f.float&&!f.surfaceUnplaced).map(f=>({fit:f,spec:C.fitSpec(f)})),power=Number.isFinite(stats.powerNominal)?stats.powerNominal:parts.length?parts.reduce((n,p)=>n+(C.isReactor(p)?C.reactorPower(p):0)+(C.solarPower?.(p)||0),0):stats.power||0,shieldP=(parts.length?shields.length>0:stats.shieldP>0)?power:0/* 2026-12-11 the refill draw is the plant's whole output, whatever the generators' size (computeStats) */,shieldCapacity=(parts.length?shields.length>0:stats.shieldCapacity>0)?C.SHIELD_FIELD.capacityS*power:0/* 2026-11-29 shield redesign: ten seconds of the plant's output, as in battle (physics review: was the generators' load) */,alpha=[0,0,0,0,0,0],bandRate=Object.fromEntries(Object.keys(C.GUN_BANDS).map(k=>[k,[0,0,0,0,0,0]]));
 let alphaTot=0,ionTot=0,heavyAlpha=0;for(const{fit,spec}of weapons){if(spec.msl)continue;const tt=spec.tt||0,ion=spec.ion||0,arc=stats.fitInfo?.[fit.id]||[0,0,0,0,0,0],band=bandRate[C.fitBand(spec)];alphaTot+=tt;ionTot+=ion;if(Math.max(tt,ion)>=10)heavyAlpha+=Math.max(tt,ion);for(let k=0;k<6;k++){alpha[k]+=tt*(arc[k]||0);if(band)band[k]+=tt*(arc[k]||0)/(spec.cycle||C.K.cycle);}}
 const mounted=Array.isArray(work?.fits),a=mounted?alpha:stats.alpha||alpha,total=mounted?alphaTot:stats.alphaTot||0,best=Math.max(...a),rated=stats.propulsion?.ratedAccelMps2??stats.ratedAccelMps2;
 return {power,xISD:power/C.ISD_W,accelG:catalogueAccelerationG(stats),aThrust:Number.isFinite(rated)?Math.max(0,rated):stats.aThrust,thrustG:Number.isFinite(rated)?Math.max(0,rated)/C.G0:stats.thrustG,shieldP,shieldCapacity,alpha:a,alphaTot:total,alphaBest:best,alphaMean:a.reduce((n,v)=>n+v,0)/6,ionTot:mounted?ionTot:stats.ionTot||0,allGunVolleyTT:mounted?alphaTot+ionTot:stats.allGunVolleyTT??total+(stats.ionTot||0),heavyAlpha:mounted?heavyAlpha:stats.heavyAlpha,arcEff:total>0?best/total:0,bandRate:mounted?bandRate:stats.bandRate};
}
function statsOut(S,design){return {...S,...(S.surface?{surface:surfaceReportOut(S.surface)}:{}),catalogue:catalogueValues(S,design)};}

// 2026-12-22 (user「タイトル画面から動かなくなったので確認」): what the zone window and the deck window show, sent beside the figures they are part of. The interface
// thread worked the same tables out again when a window was opened: 6-27 s for the zones of a large ship.
function interiorOut(ship,S,transfer){
 if(typeof C.withFrozenStructures!=='function'||typeof C.zoneReport!=='function')return null;const out={zones:null,decks:null,plans:null,side:null};
 C.withFrozenStructures(()=>{/* one division into decks for the whole table and every plan (1.4 s each on a large ship otherwise) */
  try{out.zones=C.zoneReport(ship);}catch(e){out.zones=null;}
  try{out.decks=C.deckReport(ship,S);}catch(e){out.decks=null;}
  if(out.decks){out.plans={};for(const d of out.decks.decks)try{const G=C.deckPlanGrid(ship,S,d.index);out.plans[d.index]=G;transfer.push(G.codes.buffer);}catch(e){}/* that deck is drawn empty, as before */
   try{out.side=C.deckSideGrid(ship,S);transfer.push(out.side.codes.buffer);}catch(e){out.side=null;}}
 });
 return out;
}
const overlapSig = (info) => info ? Object.keys(info).filter(k => info[k] && info[k].overlap).sort().join(',') : '';

// Caches travel to the editor with references to ship objects replaced by
// markers, so the editor can re-point them at its own objects.
const SHIP_SKIP = new Set(['_portalGeoFlat', '_lockedCache', '_building', '_aviationSyncing', '_clipEnvelope', '_geoProxy', '_client', '_armoredMaterial', '_armoredClosed']);
const AUTHORING_SHIP_CACHES = new Set(['_cache', '_portalGeo', '_solidHull', '_referenceHull']);
function packCaches(s, options) {
  const refs = new Map([[s, {$r: 'ship'}]]);
  for (const l of ['parts', 'fits', 'hatches']) for (const it of s[l]) refs.set(it, {$r: l, id: it.id});
  const memo = new Map();
  const conv = (v, key) => {
    if (key === 'geoFlat' || key === 'exposedTriangles') return undefined;
    if (options?.authoring && key === '_lockedCache') return undefined;
    if (v === null || typeof v !== 'object') return typeof v === 'function' ? undefined : v;
    // Native compartment caches can refer back to the common simulation view.
    // On the editor side that reference must resolve to the source design.
    if (!options?.runtime && v._surfaceSource === s) return {$r: 'ship'};
    const r = refs.get(v); if (r) return r;
    if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return v;
    let o = memo.get(v); if (o) return o;
    if (options?.authoring && key === '_cache') {
      o = {key: v.key, sec: new Map(), geo: null, hf: null, hfKey: ''}; memo.set(v, o);
      o.geo = conv(v.geo);
      return o;
    }
    if (v instanceof Map) { o = new Map(); memo.set(v, o); if (key === 'sec') return o; for (const [k, x] of v) o.set(options?.runtime ? conv(k) : k, conv(x)); return o; }
    if (v instanceof Set) { o = new Set(); memo.set(v, o); for (const x of v) o.add(conv(x)); return o; }
    if (Array.isArray(v)) { o = new Array(v.length); memo.set(v, o); for (let i = 0; i < v.length; i++) o[i] = conv(v[i]); return o; }
    o = {}; memo.set(v, o);
    for (const k of Object.keys(v)) { const x = v[k]; if (typeof x === 'function') continue; o[k] = conv(x, k); }
    return o;
  };
  const out = {ship: {}, items: {parts: {}, fits: {}, hatches: {}}};
  for (const k of Object.keys(s)) if (k[0] === '_' && !SHIP_SKIP.has(k) && (!options?.authoring || AUTHORING_SHIP_CACHES.has(k))) out.ship[k] = conv(s[k], k);
  for (const l of ['parts', 'fits', 'hatches']) for (const it of s[l]) {
    if (options?.authoring && (l !== 'parts' || !C.isShapePart(it))) continue;
    let o = null;
    for (const k of Object.keys(it)) if (k[0] === '_') { (o || (o = {}))[k] = conv(it[k], k); }
    if (o) out.items[l][it.id] = o;
  }
  if (options?.runtime) return out;
  // Pick geometry: the exact objects the editor's ray casts and section queries use.
  out.geoProxy = {hull: conv(C.hullGeo(s)), ref: conv(C.referenceHullGeometry(s))};
  if (!options?.runtime) {
    out.geoProxy.placementBodies = s.parts.filter(p => C.isShapePart(p) && p.k !== 'thruster'/* 2026-12-10 see-through: not a mounting body */).map(p => ({parentStructureId: p.id,
      sourceKey: C.publicJSON(p), triangles: conv(C.structTriangles(p))}));
    if (!s.hull.assembly) out.geoProxy.placementBodies.push({parentStructureId: 'hull',
      sourceKey: C.publicJSON([s.hull, s.cuts || [], s.subs || [], s.trenches || [], s.solidCuts || [], s.hatches || [], s.fits.filter(f => C.isShipLauncher(f) && C.shipLauncherConfig(f).embedded)]),
      triangles: out.geoProxy.ref?.tris || out.geoProxy.hull.tris});
  }
  // Face picking and outlines use the same completed exposure survey as the
  // mesh. Keep it in the worker snapshot so pointer events never clip all the
  // ship's faces again. Configurations remain the editor's current settings.
  if (!options?.authoring && !options?.deferSurfaces) {
    out.geoProxy.surfaces = C.surfacePatches(s).map(({config, exposedTriangles, ...p}) => ({...conv(p), exposedTriangles: conv(exposedTriangles)}));
    out.geoProxy.surfacePartitions = JSON.stringify(s.surfaces?.partitions || null);
  }
  if(!options?.authoring){
    out.editor=conv({engineParts:[...C.enginePaths(s),...C.hypermatterFeedLines(s).parts/* 2026-12-10 #104 picked and inspected as the drive routes are */],commands:C.commandCompartments(s),capacitors:C.weaponCapacitors(s),missileCells:C.missileCells(s),transmission:C.engineTransmission(s),drive:C.engineDriveRoutes(s)});
  }
  return out;
}

// IndexedDB preserves typed arrays and cyclic graphs. Reconnect the cached
// machinery/shape graph to this fresh design instead of surveying it again.
function restoreCaches(s, packed) {
  if (!packed?.ship || !packed.items || typeof structuredClone !== 'function') return false;
  const c = structuredClone(packed), ids = Object.fromEntries(['parts', 'fits', 'hatches'].map(k => [k, new Map((s[k] || []).map(p => [p.id, p]))])), seen = new Set();
  const fix = v => {
    if (!v || typeof v !== 'object') return v;
    if (v.$r) return v.$r === 'ship' ? s : ids[v.$r]?.get(v.id) || null;
    if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer || seen.has(v)) return v;
    seen.add(v);
    if (Array.isArray(v) && v.every(x => !x || typeof x !== 'object')) return v;
    if (Object.prototype.toString.call(v) === '[object Map]') { const entries = [...v]; v.clear(); for (const [k, x] of entries) v.set(fix(k), fix(x)); }
    else if (Object.prototype.toString.call(v) === '[object Set]') { const values = [...v].map(fix); v.clear(); for (const x of values) v.add(x); }
    else for (const k of Object.keys(v)) v[k] = fix(v[k]);
    return v;
  };
  fix(c); Object.assign(s, c.ship);
  for (const k of ['parts', 'fits', 'hatches']) for (const p of s[k] || []) Object.assign(p, c.items[k]?.[p.id] || {});
  return true;
}

// Exact authored pick geometry is useful before rooms, machinery routes and
// weapon mounts have been derived. In particular an owned hull's apertures
// can take seconds to compile: never leave that first compilation to a
// pointer event on the interface thread. Plain gun edits keep this geometry.
let authoringKey = null;
function authoringGeometryKey(s) {
  return JSON.stringify([s.hull, s.parts, s.cuts, s.subs, s.trenches, s.solidCuts, s.hatches,
    s.fits.filter(f => C.isShipLauncher(f) && C.shipLauncherConfig(f).embedded),
    s.hullSkin, s.hullBands, s.reference], (k, v) => k[0] === '_' ? undefined : v);
}
function authoringGeometry(job) {
  const key = authoringGeometryKey(ship);
  if (key === authoringKey) return false;
  const started = now();
  // Aviation contacts can query structure solids while the hull is compiled.
  // Give those queries the authored global cuts on the first update too.
  for (const p of ship.parts) if (C.isShapePart(p)) p._solidCutShip = ship;
  C.hullGeo(ship);
  C.referenceHullGeometry(ship);
  for (const p of ship.parts) if (C.isShapePart(p)) {
    C.structTriangles(p);
  }
  // This also builds the hull BVH, without surveying surfaces or routes.
  C.rayEnv(ship, [ship.hull.L / 2, 1e7, 0], [0, -1, 0], {structOnly: true});
  const caches = packCaches(ship, {authoring: true, deferSurfaces: true});
  authoringKey = key;
  post({type: 'authoringGeometry', gen: job.gen, sourceState: job.state, caches, prepareMs: now() - started});
  return true;
}

// ---------- mesh pipeline (mirrors the editor's former render loop) ----------
function meshPartsRanged(s, opt) {
  const m = G.meshParts(s, opt);
  return m;
}
// What the hull's mesh is made from.
function hullMeshKey(s) {
  const hullSurfaces=(s.surfaces?.patches||[]).filter(p=>p.id.startsWith('hull:')).map(p=>[p.id,p.functionMode]);
  return (s._cache && s._cache.key) + JSON.stringify([s.hullSkin || null, s.paint || null, s.detail ?? 1,hullSurfaces,s.surfaces?.partitions||null]);
}
function geometryPass(job, flags) {
  const transfer = [], geos = {}, out = {type: 'geometry', gen: job.gen, geos, transfer};
  const t0 = now();
  if (flags.hull) {
    C.hullGeo(ship);
    const key = hullMeshKey(ship);
    if (key !== hullKey) { geos.hull = geoOut(G.meshHull(ship), transfer); geos.refHull = geoOut(G.meshReferenceHull(ship), transfer); hullKey = key; }
    out.dims = [ship.hull.L, ship.hull.W, ship.hull.H];
  }
  if (flags.parts) {
    const m = meshPartsRanged(ship, {coded: !!view.coded, info: lastInfo});
    for (const k of Object.keys(m.g)) geos[k] = geoOut(m.g[k], transfer);
    out.glow = m.glow; out.ranges = m.ranges || null;
    out.bounds = G.shipBounds(ship); out.grid = linesOut(G.gridLines(ship, out.bounds), transfer);
    lastOverlap = overlapSig(lastInfo);
  }
  if (flags.hatches) { const h = G.meshHatches(ship); geos.hatchOpen = geoOut(h.open, transfer); geos.hatchRay = geoOut(h.ray, transfer); geos.refHatches = geoOut(G.meshReferenceHatches(ship), transfer); }
  // 2026-11-22 Painted shapes and emblems lie on the hull and structures: rebuilt with them or on their own edit.
  if (flags.decals || flags.hull || flags.parts) geos.decals = geoOut(G.meshDecals(ship), transfer);
  if (flags.fits) { const fr = {}; geos.fits = geoOut(G.meshFits(ship, null, fr), transfer); geos.refFits = geoOut(G.meshReferenceFits(ship, fr), transfer); out.fitRanges = fr; }
  out.meshMs = now() - t0;
  return out;
}

// v13 LOAD The public state a build has just derived the ship to: when the editor sends that same state back to
// open it, the compartments and mounts are already settled and are not derived a second time (2–3 s for an ISD).
let settledState = null;
// 2026-11-26 A state that still carries the retired repulsorlift parts (a design that did not come through C.deserialize) has them taken
// out here as a load does, so the Worker's figures are those of a loaded design (tests/structure-refusal-recheck-worker.cjs: the Worker's mass
// was the parts' mass above a cold load's).
// 2026-12-05 the parts consolidation's retired kinds (aux, pump, scanner, the pods, ...) go the same way (C.migrateConsolidatedParts; the same test
// found the Worker's mass 73 t off a cold load's while the feed equipment stayed as it was saved). The editor's own state has none, so this
// is a no-op for it.
const retiredOut = state0 => { const state = C.migrateRetiredZoneBoxes ? C.migrateRetiredZoneBoxes(state0) : state0/* 2026-12-10 the withdrawn empty-zone box, as a load and a paste drop it (regression review) */, s = C.migrateRetiredRepulsorlift ? C.migrateRetiredRepulsorlift(state) : state, mid0 = C.migrateConsolidatedParts ? C.migrateConsolidatedParts(s) : s, mid1 = C.migrateReactorRooms ? C.migrateReactorRooms(mid0) : mid0/* extra review 2026-12-06: box reactors as the load converts them */, mid = C.migrateHypermatterTanks ? C.migrateHypermatterTanks(mid1) : mid1/* 2026-12-08 #90 tanks saved as cylinders or boxes (the editor's own state is marked capsule: a no-op) */, out = C.migrateUnknownParts ? C.migrateUnknownParts(mid) : mid/* 2026-12-06 the same stand-ins as the editor's load */; if (out !== s) delete out._consolidated; return out; };
function applyState(job) {
  shipGen++;
  if (job.reset || !ship) {
    if (!(ship && C.publicJSON(ship) === job.state)) { ship = retiredOut(JSON.parse(job.state)); hullKey = ''; authoringKey = null; lastInfo = null; lastOverlap = ''; settledState = null; }
  } else { C.patchShip(ship, retiredOut(JSON.parse(job.state))); settledState = null; }
  // 2026-11-27 the structures' material record comes beside the state and is kept private (its own, made here, wins); C.structuralMaterial
  // uses it only while its key matches the shapes.
  if (job.structuralRecord && !ship._structuralRecord) ship._structuralRecord = job.structuralRecord;
  if (job.armoredRecord && !ship._armoredRecord) ship._armoredRecord = job.armoredRecord;/* 2026-11-28 the closed-door armoured area, likewise (C.armoredMaterialArea uses it only while its key matches) */
}
async function deriveState(job) {
  const what = new Set(job.what || []);
  const any = (...k) => k.some(w => what.has(w));
  const flags = {hull: false, parts: false, hatches: false, fits: false, decals: false};
  if (job.reset || any('hull', 'all', 'hatches')) flags.hull = flags.parts = flags.hatches = flags.fits = true;
  if (any('parts')) flags.parts = flags.hatches = flags.fits = true;
  if (any('fits')) flags.fits = flags.parts = true;
  if (any('view')) flags.parts = true;
  if (any('decals')) flags.decals = true;
  // Moving exposed structures can reveal or cover a configured hull patch.
  // Its removed skin must be rebuilt together with the equipment, even when
  // the hull's physical collision geometry has not changed.
  if(any('parts','fits')&&(ship.surfaces?.patches||[]).some(p=>p.id.startsWith('hull:')&&p.functionMode==='equipment')){flags.hull=true;hullKey='';}
  const sync = job.reset || any('hull', 'all', 'parts', 'fits', 'hatches');
  const mount = job.reset || any('hull', 'all', 'parts', 'hatches');
  const settled = settledState !== null && settledState === job.state; settledState = null;
  let syncMs = 0;
  const timed = fn => { const t = now(); fn(); syncMs += now() - t; };
  if (sync && !settled) timed(() => C.syncCompartments(ship));
  // A newer edit can arrive between the compartments and the mounts: stop here for it.
  if (mount && !settled) {
    if (sync && !settled) { await phaseYield(); if (supersede(job)) return null; }
    timed(() => { C.remount(ship, {keepFitPose: true}); C.syncCompartments(ship); });
  }
  return {flags, syncMs, touched: sync || mount};
}
function finishGeometry(job, out, options) {
  // Build the ray-cast hierarchy here so the editor never has to.
  try { C.rayEnv(ship, [ship.hull.L / 2, 1e7, 0], [0, -1, 0]); } catch (e) { /* empty hull */ }
  const t0 = now();
  out.state = C.publicJSON(ship);
  if(ship.surfaces&&!options?.deferSurfaces)out.surfaceReport=surfaceReportOut(C.surfaceReport(ship));
  out.caches = packCaches(ship, options);
  authoringKey = authoringGeometryKey(ship);
  out.packMs = now() - t0;
}

// 2026-11-12 One edit runs in phases (placement resolution, structures, compartments, mounts, meshes,
// surfaces, statistics). Between phases the engine yields so a newer edit can be received; a
// superseded edit stops at the next boundary, hands its dirty flags to the newer one and posts
// nothing more for its generation. `abandoned` records where (tests and diagnostics).
const abandoned = [];
function phaseYield() { return new Promise(resolve => setTimeout(resolve, 0)); }
function supersede(job, phase = 'derive') {
  const next = queue.find(j => j.type === 'update');
  if (!next || job.alone) return false;
  next.what = Array.from(new Set([...(job.reset ? ['all'] : job.what || []), ...(next.what || [])]));
  abandoned.push({gen: job.gen, phase}); if (abandoned.length > 32) abandoned.shift();
  return true;
}
let lastStructureHullKey = null;
// The hull state an early structures packet is valid against: the ship's hull and its cuts, and each hull
// structure's own profile and hull data (its trenches, cuts and skin), so an edit of those (a trench through
// 'all') sends the full geometry only (independent check 2026-11-12).
function structureHullKey(s) { return JSON.stringify([s.hull, s.cuts, s.subs, s.trenches, s.solidCuts, s.hullSkin, s.hullBands, (s.parts || []).filter(p => C.isHullStructure(p)).map(p => [p.id, p.hullProfile, p.hullData])], (k, v) => k[0] === '_' ? undefined : v); }
function structurePass(job) {
  const t0 = now(), transfer = [], m = G.meshStructures(ship, {coded: !!view.coded, info: lastInfo}), geos = {};
  for (const k of Object.keys(m.g)) geos[k] = geoOut(m.g[k], transfer);
  post({type: 'structureGeometry', gen: job.gen, designId: job.designId, geos, ranges: m.ranges, groups: m.groups, meshMs: now() - t0}, transfer);
}
async function yieldGeometry() {
  await new Promise(resolve => setTimeout(resolve, 0));
  if (!inlineHost) return;
  // Inline delivery itself uses a timer. Let the view paint the first mesh,
  // and accept edits posted by that delivery, before surveying every face.
  if (typeof requestAnimationFrame === 'function' && typeof document !== 'undefined' && !document.hidden) {
    await new Promise(resolve => {
      const timer = setTimeout(resolve, 50);
      requestAnimationFrame(() => { clearTimeout(timer); setTimeout(resolve, 0); });
    });
  } else await new Promise(resolve => setTimeout(resolve, 0));
}

function placementResolution(job, resolution) {
  const lists = [['parts', resolution?.resolvedParts || []], ['fits', resolution?.resolvedFits || []]];
  if (!lists.some(([, ids]) => ids.length)) return;
  const source = typeof job.state === 'string' ? JSON.parse(job.state) : job.state, rows = [];
  for (const [list, ids] of lists) for (const id of ids) {
    const original = source?.[list]?.find(p => p.id === id), item = ship[list].find(p => p.id === id);
    if (!original || !item) continue;
    const problem = item._placementError || item._fitPlacementError || item.placement?.repairReason || item._embeddedCasingError || null;
    rows.push({list, id, sourceKey: C.placementPendingInputKey(original),
      [list === 'parts' ? 'part' : 'fit']: JSON.parse(C.publicJSON(item)),
      effectiveGeometry: placementEffectiveGeometry(item), error: typeof problem === 'string' ? problem : problem?.code || null,
      ...(item._embeddedCasingError?{cacheKeys:{_embeddedCasingError:item._embeddedCasingError,_embeddedCasingErrorKey:item._embeddedCasingErrorKey}}:{}),
      // The code alone is a string; the message and the traced reason live on the failure record.
      // A failure record is used only for the failure it describes (a later code, e.g. parent-unresolved, keeps no stale text).
      ...((failure => ({...((problem?.error || failure?.error) ? {errorMessage: problem?.error || failure.error} : {}), ...(failure?.detail ? {errorDetail: failure.detail} : {})}))(C.placementFailureRecord?.(item) && C.placementFailureRecord(item).code === (typeof problem === 'string' ? problem : problem?.code) ? C.placementFailureRecord(item) : null)),
      geometryKeys: {self: item._placementSelfKey, request: item._placementRequestKey, parent: item._placementParentKey}});
  }
  if (rows.length) post({type: 'placementResolution', designId: job.designId, gen: job.gen, rows,
    placementDraftStatus: C.placementDraftStatus(ship)});
}

async function handleUpdate(job) {
  const t0 = now();
  if (job.reset && opened?.parts && opened.state === job.state && job.view?.coded) { applyState(job); view = job.view; replayOpened(job); return; }
  if (!job.alone && opened) opened.parts = null;/* another design, or a view the file was not drawn in: worked out as ever */
  applyState(job);
  // Fitted source/parent revisions are resolved before authoring meshes and
  // exact picking caches are published, including the early geometry packet.
  if (typeof C.refreshPlacementGeometry === 'function') placementResolution(job, C.refreshPlacementGeometry(ship));
  if (job.view) view = job.view;
  if (authoringGeometry(job)) {
    await yieldGeometry();
    // The early mesh may already be useful to a newer plain-gun edit. Keep
    // all dirty flags when skipping the expensive obsolete engineering pass.
    if (supersede(job)) return;
  }
  // 2026-11-12 Structures first: the moved structure and its resolved attachments are shown before
  // the compartments, mounts and equipment are derived (the full geometry packet follows).
  // A hull edit (or any change to the hull profile, cuts, trenches, subs or skin) re-meshes the hull
  // and can re-cut every structure: no early structure packet then, only the full geometry.
  // The reference is the hull of the last geometry packet actually posted: a superseded hull edit
  // posts none, so the next parts-only edit still sees the hull as changed.
  const hullSame = structureHullKey(ship) === lastStructureHullKey;
  if (job.view?.structureFirst && !job.reset && hullSame && !(job.what || []).includes('hull') && (job.what || []).some(w => w === 'parts' || w === 'all')) {
    structurePass(job);
    await phaseYield();
    if (supersede(job)) return;
  }
  const d = await deriveState(job);
  if (!d) return;
  const any = Object.values(d.flags).some(Boolean);
  const deferSurfaces = job.view?.deferSurfaces === true;
  if (any || d.touched || job.reset) {
    const out = geometryPass(job, d.flags);
    finishGeometry(job, out, {deferSurfaces});
    out.syncMs = d.syncMs; out.totalMs = now() - t0;
    const transfer = out.transfer; delete out.transfer;
    post(out, transfer);
    lastStructureHullKey = structureHullKey(ship);
  } else {
    post({type: 'geometry', gen: job.gen, geos: {}, state: C.publicJSON(ship), caches: null, totalMs: now() - t0, noop: true});
  }
  if (deferSurfaces) {
    await yieldGeometry();
    if (!job.alone && queue.some(j => j.type === 'update')) return;
    const started = now(), out = {type: 'surfaceGeometry', gen: job.gen};
    finishGeometry(job, out);
    out.surfaceMs = now() - started; out.totalMs = now() - t0;
    post(out);
  }
  if (job.stats === false) return;
  // Stats wait for a short quiet period so continuous edits keep the
  // geometry responsive. A newer edit cancels this run.
  const delay = job.statsDelay == null ? 220 : job.statsDelay;
  if (!job.alone && queue.some(j => j.type === 'update')) return;
  if (delay > 0) await waitForStats(delay);
  if (!job.alone && queue.some(j => j.type === 'update')) return;
  const t1 = now();
  const S = C.computeStats(ship);
  const statsMs = now() - t1;
  // An edit that arrived during the calculation makes these figures obsolete: never post them.
  await phaseYield();
  if (!job.alone && queue.some(j => j.type === 'update')) { abandoned.push({gen: job.gen, phase: 'stats'}); return; }
  lastInfo = S.info;
  const placementDraftStatus = typeof C.placementDraftStatus === 'function' ? C.placementDraftStatus(ship) : {ok: true, ready: true, pending: [], failed: []};
  const profile = placementDraftStatus.ok ? C.fleetProfile(S, ship.name, ship) : null;
  lastStats = {S, profile, gen: shipGen};
  const msg = {type: 'stats', gen: job.gen, stats: statsOut(S,ship), armoredRecord: C.cleanArmoredRecord((ship._surfaceSource||ship)._armoredRecord)/* 2026-11-28 the closed-door armoured area, kept with the design by the editor (beside the figures, not in them) */, profile, provisional: !placementDraftStatus.ok, placementDraftStatus, statsMs};
  const transfer = [];
  msg.interior = interiorOut(ship,S,transfer);
  if (overlapSig(S.info) !== lastOverlap) {
    const m = meshPartsRanged(ship, {coded: !!view.coded, info: lastInfo});
    msg.geos = {}; for (const k of Object.keys(m.g)) msg.geos[k] = geoOut(m.g[k], transfer);
    msg.glow = m.glow; msg.ranges = m.ranges || null; lastOverlap = overlapSig(lastInfo);
  }
  post(msg, transfer);
}

// ---------- v13 LOAD persistent cache of built designs ----------
// Persist the settled design, native machinery/shape caches, full statistics,
// display projections, combat profile and every completed mesh variant. Warm
// fleet loads need only IndexedDB reads and GPU upload, not compartment, stats
// or mesh regeneration. Canonical blueprint aliases share the original bundle.
// Source stamps come from the exact startup snapshot; changed physics/render
// code or data invalidates prior results. Missing/failed storage falls back to
// ordinary builds. LRU budgets: 120 build records / 256 MB; 64 meshes / 512 MB.
let BUILD = null;
const DISK = {open: null, db: null, off: typeof indexedDB === 'undefined', MAX: 240, BYTES: 512e6, GEO_MAX: 160, GEO_BYTES: 1024e6, hits: 0, puts: 0};
// The bootstrap computes this from the exact blobs executed on both threads.
// Never refetch unversioned source URLs here: force-cache can hash older bytes
// than the running code and incorrectly accept geometry from another release.
// Records carry 'b2:' + stamp: 'b2' is the record schema since examples became saved designs, so a
// record written by an earlier release can never be taken for a current one, whatever its stamp.
const BUILD_SCHEMA = 'b2:';
async function buildStamp() {
  const stamp = typeof globalThis !== 'undefined' && globalThis.KS_SOURCE_STAMP;
  return typeof stamp === 'string' && /^[a-f0-9]{20}$/.test(stamp) ? BUILD_SCHEMA + stamp : null;
}
function diskOpen() {
  if (DISK.off) return Promise.resolve(null);
  if (!DISK.open) DISK.open = buildStamp().catch(() => null).then((stamp) => new Promise((resolve) => {
    if (!stamp) { DISK.off = true; resolve(null); return; } BUILD = stamp;
    let done = false; const fin = (db) => { if (done) { if (db && db !== DISK.db) try { db.close(); } catch (e) {} return; } done = true; if (!db) DISK.off = true; DISK.db = db; resolve(db); };
    setTimeout(() => fin(null), 4000);
    try {
      const rq = indexedDB.open('ks-built', 1);
      rq.onupgradeneeded = () => { try { const db = rq.result; db.createObjectStore('rec', {keyPath: 'id'}); db.createObjectStore('meta', {keyPath: 'id'}); } catch (e) {} };
      rq.onsuccess = () => { const db = rq.result; db.onversionchange = () => { try { db.close(); } catch (e) {} DISK.off = true; DISK.db = null; }; fin(db); diskTrim(db); };
      rq.onerror = () => fin(null); rq.onblocked = () => fin(null);
    } catch (e) { fin(null); }
  }));
  return DISK.open;
}
const idbRun = (db, mode, fn) => new Promise((resolve) => {
  try { const tx = db.transaction(['rec', 'meta'], mode); let out = null; fn(tx.objectStore('rec'), tx.objectStore('meta'), (v) => { out = v; }); tx.oncomplete = () => resolve(out); tx.onerror = tx.onabort = (e) => { if (e && e.preventDefault) e.preventDefault(); resolve(null); }; } catch (e) { resolve(null); }
});
async function diskGet(id, depth = 0) {
  const db = await diskOpen(); if (!db) return null;
  const r = await idbRun(db, 'readwrite', (rec, meta, set) => { const q = rec.get(id); q.onsuccess = () => { const v = q.result; set(v || null); if (v && v.v === BUILD) meta.put({id, v: BUILD, at: Date.now(), size: v.size || 0, geo: !!v.geometry}); }; });
  if (!r || r.v !== BUILD) return null;
  if (r.alias) return depth ? null : diskGet(r.alias, 1);
  DISK.hits++; return r;
}
// The record is copied into the store at once (meshes are handed to the editor right after, which empties them).
function cacheBytes(value) {
  const seen = new Set(), stack = [value]; let bytes = 0;
  while (stack.length) {
    const v = stack.pop();
    if (typeof v === 'string') { bytes += v.length * 2; continue; }
    if (typeof v === 'number') { bytes += 8; continue; }
    if (!v || typeof v !== 'object' || seen.has(v)) continue;
    seen.add(v);
    if (ArrayBuffer.isView(v)) { if (!seen.has(v.buffer)) { seen.add(v.buffer); bytes += v.buffer.byteLength; } }
    else if (v instanceof ArrayBuffer) bytes += v.byteLength;
    else if (Object.prototype.toString.call(v) === '[object Map]') for (const [k, x] of v) { stack.push(k, x); }
    else if (Object.prototype.toString.call(v) === '[object Set]') for (const x of v) stack.push(x);
    else for (const k of Object.keys(v)) { bytes += k.length * 2; stack.push(v[k]); }
  }
  return bytes + 100;
}
// Commit the profile, physics snapshot, aliases and completed meshes together
// before transferring their buffers or resolving the loading request.
async function diskPutMany(records) {
  const db = await diskOpen(); if (!db) return false;
  return new Promise(resolve => {
    let tx;
    try {
      tx = db.transaction(['rec', 'meta'], 'readwrite');
      for (const r of records) {
        r.v = BUILD; r.size = cacheBytes(r);
        tx.objectStore('rec').put(r); tx.objectStore('meta').put({id: r.id, v: BUILD, at: Date.now(), size: r.size, geo: !!r.geometry});
      }
      tx.oncomplete = () => { DISK.puts += records.length; diskTrim(db); resolve(true); };
      tx.onerror = tx.onabort = e => { e?.preventDefault?.(); resolve(false); };
    } catch (e) { try { tx?.abort(); } catch (_) {} resolve(false); }
  });
}
const diskPut = r => diskPutMany([r]);
// Records of other builds go at once; then the oldest until each kind is within its limits.
let trimming = false;
async function diskTrim(db) {
  if (trimming) return; trimming = true;
  try {
    const all = await idbRun(db, 'readonly', (rec, meta, set) => { const q = meta.getAll(); q.onsuccess = () => set(q.result || []); });
    if (!all) return;
    const drop = all.filter(m => m.v !== BUILD).map(m => m.id), keep = all.filter(m => m.v === BUILD).sort((a, b) => b.at - a.at);
    const used = {r: [0, 0], g: [0, 0]};
    // A title-screen download must not evict examples prepared earlier in
    // that same run. Current stock bundles stay until the release changes;
    // the browser's real quota still decides whether a transaction succeeds.
    for (const m of keep) {if(m.id.startsWith('k:')||m.id.startsWith('g|k:'))continue;const u = used[m.geo ? 'g' : 'r']; u[0]++; u[1] += m.size || 0; if (m.geo ? u[0] > DISK.GEO_MAX || u[1] > DISK.GEO_BYTES : u[0] > DISK.MAX || u[1] > DISK.BYTES) drop.push(m.id); }
    if (drop.length) await idbRun(db, 'readwrite', (rec, meta) => { for (const id of drop) { rec.delete(id); meta.delete(id); } });
  } finally { trimming = false; }
}
// Derived data of a design (display statistics and the fleet/combat profile), as for any saved
// design: computed when needed and kept in its own database, keyed by the calculation-model key
// (Core.profileModelKey: FLEET_PROFILE_VERSION, COST_MODEL, the cost signature and
// EXAMPLE_PROFILE_VERSION) and the design content, never by source-file hashes. A new release
// whose model key is unchanged reuses these figures; meshes and native caches (above) stay per release.
const DERIVED = {open: null, db: null, off: typeof indexedDB === 'undefined', MAX: 400, BYTES: 512e6, hits: 0, puts: 0};
// The model key, plus the hash of the reference meshes the page loaded (data/reference.js; the bootstrap
// hashes the exact bytes it runs). null when no key can be made: the derived cache is then not used.
// The display projection made here (statsOut and the functions it calls) is part of the stored figures, so the
// hash of its source joins the key. Both reference files are required: without the page's hashes (an inline
// engine, a Worker started without them) the derived cache is not used (review 2026-11-12).
let displayProjectionKey = null;
function displayProjectionHash() {
  if (displayProjectionKey) return displayProjectionKey;
  const text = [statsOut, catalogueValues, surfaceReportOut, catalogueAccelerationG].map(f => String(f)).join('\n');
  let a = 2166136261; for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619) >>> 0;
  return displayProjectionKey = a.toString(36);
}
const derivedModel = () => {
  const key = C.profileModelKey(), hashes = globalThis.KS_SOURCE_SHA256, ref = hashes?.['data/reference.js'], imp = hashes?.['data/imperial2.js'];
  if (!key || !ref || !imp) return null;
  return 'm' + key + '.r' + ref.slice(0, 16) + '.i' + imp.slice(0, 16) + '.d' + displayProjectionHash() + '|';
};
function derivedOpen() {
  if (DERIVED.off) return Promise.resolve(null);
  if (!DERIVED.open) DERIVED.open = new Promise((resolve) => {
    let done = false; const fin = (db) => { if (done) { if (db && db !== DERIVED.db) try { db.close(); } catch (e) {} return; } done = true; if (!db) DERIVED.off = true; DERIVED.db = db; resolve(db); };
    setTimeout(() => fin(null), 4000);
    try {
      const rq = indexedDB.open('ks-derived', 1);
      rq.onupgradeneeded = () => { try { const db = rq.result; db.createObjectStore('rec', {keyPath: 'id'}); db.createObjectStore('meta', {keyPath: 'id'}); } catch (e) {} };
      rq.onsuccess = () => { const db = rq.result; db.onversionchange = () => { try { db.close(); } catch (e) {} DERIVED.off = true; DERIVED.db = null; }; fin(db); derivedTrim(db); };
      rq.onerror = () => fin(null); rq.onblocked = () => fin(null);
    } catch (e) { fin(null); }
  });
  return DERIVED.open;
}
// The content part of the key: an example's verified blueprint checksum (with its paint), or the
// SHA-256 of the exact design JSON the page sent.
async function derivedId(job, djson) {
  const model = derivedModel(); if (!model) return null;
  if (job.key) { const asset = exampleAsset(job.key); return asset ? model + 'k:' + asset.jsonSha256 + (job.paint ? '#' + job.paint : '') : null; }
  if (!djson || typeof crypto === 'undefined' || !crypto.subtle || typeof TextEncoder === 'undefined') return null;
  return model + 'd:' + await sha256Hex(new TextEncoder().encode(djson));
}
async function derivedGet(id) {
  const db = id && await derivedOpen(); if (!db) return null;
  const r = await idbRun(db, 'readwrite', (rec, meta, set) => { const q = rec.get(id); q.onsuccess = () => { const v = q.result; set(v || null); if (v) meta.put({id, at: Date.now(), size: v.size || 0}); }; });
  if (!r || r.id !== id || !r.profile || !r.displayStats) return null;
  DERIVED.hits++; return r;
}
async function derivedPut(id, profile, displayStats) {
  const db = id && profile && displayStats && await derivedOpen(); if (!db) return false;
  const r = {id, profile, displayStats}; r.size = cacheBytes(r);
  const ok = await idbRun(db, 'readwrite', (rec, meta, set) => { rec.put(r); meta.put({id, at: Date.now(), size: r.size}); set(true); });
  if (ok) { DERIVED.puts++; derivedTrim(db); } return !!ok;
}
// Entries of another model key go at once (they can never be read again); then the oldest.
let derivedTrimming = false;
async function derivedTrim(db) {
  if (derivedTrimming) return; derivedTrimming = true;
  try {
    const all = await idbRun(db, 'readonly', (rec, meta, set) => { const q = meta.getAll(); q.onsuccess = () => set(q.result || []); });
    if (!all) return;
    const model = derivedModel(); if (!model) return;
    const drop = all.filter(m => !m.id.startsWith(model)).map(m => m.id), keep = all.filter(m => m.id.startsWith(model)).sort((a, b) => b.at - a.at);
    let n = 0, bytes = 0; for (const m of keep) { n++; bytes += m.size || 0; if (n > DERIVED.MAX || bytes > DERIVED.BYTES) drop.push(m.id); }
    if (drop.length) await idbRun(db, 'readwrite', (rec, meta) => { for (const id of drop) { rec.delete(id); meta.delete(id); } });
  } finally { derivedTrimming = false; }
}

// Solve against a copy of the authored design. In particular, a preview must
// not call applyState: doing so could resurrect a deleted parent or overwrite
// the worker's newer statistics and geometry while a ghost is being moved.
async function handlePlacement(job) {
  if (!placementCurrent(job)) { placementReply(job, null, {stale: true}); return; }
  if (typeof C.solvePlacement !== 'function') throw new Error('Placement solver unavailable');
  const candidate = placementCandidate(job);
  const root = job.request || {}, rows = Array.isArray(root.parts) ? root.parts : [{part: root.part, fit: root.fit, request: root}];
  if (!rows.length || rows.length > C.DESIGN_LIMITS.parts + (C.DESIGN_LIMITS.fits || 0)) throw new Error('Invalid placement candidate count');
  // Rebuild only the selected host and its ancestors. Every other authored
  // part remains present for the same exact collision/interference checks.
  const dependencies = new Set();
  for (const row of rows) { const request = row.request || root, part = row.fit || row.part || request.fit || request.part;
    for (const id of [request.parentStructureId, request.hostId, part?.host, request.partId, request.fitId]) if (id != null && id !== 'hull') dependencies.add(id);
  }
  // Fitting supports, launcher clearance rays and internal usable regions
  // also inspect surrounding shells. A cold authored fitted shell must use
  // its effective mesh in those tests. Legacy shells need no re-fit, and
  // unchanged hydrated shells keep their keyed caches on subsequent stamps.
  const physicalScene = rows.some(row => { const request = row.request || root, part = row.fit || row.part || request.fit || request.part;
    return row.list === 'fits' || request.list === 'fits' || row.fit || request.fit || row.entityKind === 'fit' || request.entityKind === 'fit' ||
      part?._fit || typeof C.placementCapability === 'function' && C.placementCapability(part).space === 'interior';
  });
  if (typeof C.placementCapability === 'function') for (const part of candidate.parts) {
    if (!part.placement) continue;
    const capability = C.placementCapability(part);
    // Rigid exterior equipment can also have followed an edited ancestor;
    // its current pose is needed by fixed-equipment interference checks.
    if ((capability.space === 'exterior' || part.placement.parentStructureId != null) && (physicalScene || capability.kind !== 'structure')) dependencies.add(part.id);
  }
  if (typeof C.refreshPlacementGeometry === 'function') C.refreshPlacementGeometry(candidate, {ids: dependencies, includeFits: false});
  const solved = [], authoredIds = {parts: new Set(candidate.parts.map(p => p.id)), fits: new Set(candidate.fits.map(p => p.id))}, batchIds = new Map();
  if (Array.isArray(root.parts)) candidate.nextId = Math.max(candidate.nextId || 1, 1, ...candidate.parts.concat(candidate.fits).map(p => Number.isSafeInteger(p.id) ? p.id + 1 : 1));
  let result = null;
  for (const row of rows) {
    if (!placementCurrent(job)) { placementReply(job, null, {stale: true}); return; }
    let request = row.request || root;
    const list = row.list || request.list || (row.fit || request.fit || row.entityKind === 'fit' || request.entityKind === 'fit' || row.part?._fit || request.part?._fit ? 'fits' : 'parts');
    if (list !== 'parts' && list !== 'fits') { result = {ok: false, code: 'placement-list-mismatch'}; break; }
    let part = row.fit || row.part || request.fit || request.part || candidate[list].find(p => p.id === (request.fitId ?? request.partId));
    if (!part) throw new Error('Placement part missing');
    if (request.partId != null && request.partId !== part.id) { result = {ok: false, code: 'part-identity-mismatch'}; break; }
    if (request.fitId != null && request.fitId !== part.id) { result = {ok: false, code: 'fit-identity-mismatch'}; break; }
    if (list === 'fits') request = {...request, entityKind: 'fit', list: 'fits'};
    if (Array.isArray(root.parts) && !authoredIds[list].has(part.id)) {
      // Palette symmetry candidates share a negative ghost ID. Reserve real
      // IDs only in this temporary transaction, so no later candidate can be
      // mistaken for an edit of the first ghost. Acceptance uses the same
      // source nextId and dependency order after the generation is checked.
      const oldId = part.id, id = candidate.nextId++;
      part = {...part, id}; request = {...request, ...(list === 'fits' ? {fitId: id} : {partId: id})};
      if (request.partId != null) request.partId = id;
      if (list === 'parts' && Number.isSafeInteger(oldId) && oldId > 0) batchIds.set(oldId, id);
    }
    if (batchIds.has(request.parentStructureId)) request = {...request, parentStructureId: batchIds.get(request.parentStructureId)};
    if (batchIds.has(request.hostId)) request = {...request, hostId: batchIds.get(request.hostId)};
    if (request.placementModelVersion != null && request.placementModelVersion !== C.PLACEMENT_MODEL_VERSION) {
      result = {ok: false, code: 'placement-model-mismatch'}; break;
    }
    const parentId = request.parentStructureId ?? (list === 'fits' ? request.hostId ?? part.host : undefined);
    if (parentId != null && parentId !== 'hull' && request.parentGeometryRevision != null) {
      const parent = candidate.parts.find(p => p.id === parentId);
      if (!parent || (parent.placement?.geometryRevision ?? parent.geometryRevision ?? 0) !== request.parentGeometryRevision) {
        result = {ok: false, code: parent ? 'parent-updated' : 'parent-missing'}; break;
      }
    }
    const resolved = resolvePlacementSurface(candidate, part, request, list, parentId);
    if (resolved.failure) { result = resolved.failure; break; }
    request = resolved.request;
    result = list === 'fits' && typeof C.solveFitPlacement === 'function' ? C.solveFitPlacement(candidate, part, request, {isolatedSource: true}) : C.solvePlacement(candidate, part, request);
    if (!result?.ok) break;
    const entity = list === 'fits' ? result.fit : result.part;
    if (!entity || result.list != null && result.list !== list) { result = {ok: false, code: 'placement-result-kind-mismatch'}; break; }
    solved.push(result);
    // Later candidates can attach to an earlier, successfully solved parent.
    // Only this throwaway design changes; batch failure commits no members.
    const index = candidate[list].findIndex(p => p.id === entity.id);
    if (index < 0) candidate[list].push(entity); else candidate[list][index] = entity;
    if (Number.isSafeInteger(entity.id)) candidate.nextId = Math.max(candidate.nextId || 1, entity.id + 1);
    await yieldGeometry();
  }
  const current = placementCurrent(job);
  if (!current) { placementReply(job, null, {stale: true, cancelled: !!placementOperations.get(placementOperationKey(job))?.cancelled}); return; }
  if (Array.isArray(root.parts) && result?.ok) result = {...result, parts: solved.filter(r => r.part).map(r => r.part), fits: solved.filter(r => r.fit).map(r => r.fit), results: solved};
  placementReply(job, result);
}

// Trench configuration may create a real recess and its aggregate charging
// rooms together. Validate that complete edit on an isolated authoring copy;
// neither a rejected request nor a late result can partly change the design.
async function handleTrenchArmament(job) {
  if (!placementCurrent(job)) { placementReply(job, null, {stale: true}); return; }
  if (typeof C.configureTrenchArmament !== 'function') throw new Error('Trench armament solver unavailable');
  const candidate = typeof job.state === 'string' ? JSON.parse(job.state) : JSON.parse(JSON.stringify(job.state));
  if (!candidate || !Array.isArray(candidate.parts) || !Array.isArray(candidate.fits)) throw new Error('Invalid trench source design');
  const result = C.configureTrenchArmament(candidate, job.request || {});
  await yieldGeometry();
  if (!placementCurrent(job)) { placementReply(job, null, {stale: true, cancelled: !!placementOperations.get(placementOperationKey(job))?.cancelled}); return; }
  placementReply(job, result, result?.ok ? {state: C.publicJSON(candidate)} : {});
}

// Examples are ordinary saved designs shipped with the game (data/examples/<key>/design.json.gz,
// listed in YardFleetData.blueprints). One is opened exactly like a user's save: its bytes are
// checked against the recorded SHA-256 and the design goes through C.deserialize and the same
// load steps as any design. Nothing is rebuilt procedurally here (Core.buildDesign is an authoring
// tool for scripts/refresh-examples.cjs): a missing or damaged file is an error the page shows.
// The bytes come from the verified asset cache in the browser, or from KS_READ_ASSET (a function
// url -> Blob/bytes) where a host supplies one (Node tools and tests).
function exampleRow(key){const data=typeof YardFleetData==='undefined'?null:YardFleetData,base=String(key||'').split('#')[0];return data&&Object.hasOwn(data.designs||{},base)?data.designs[base]:null;}
function exampleAsset(key){
 const data=typeof YardFleetData==='undefined'?null:YardFleetData,base=String(key||'').split('#')[0];
 const asset=data&&(Object.hasOwn(data.blueprints||{},base)?data.blueprints[base]:Object.hasOwn(data.designs||{},base)?data.designs[base]?.model?.preparedBlueprint:null);
 return asset&&typeof asset.url==='string'&&/^[a-f0-9]{64}$/.test(asset.jsonSha256||'')?asset:null;
}
const hexOf=buf=>Array.from(new Uint8Array(buf),v=>v.toString(16).padStart(2,'0')).join('');
async function sha256Hex(bytes){return hexOf(await crypto.subtle.digest('SHA-256',bytes));}
async function exampleBytes(asset){
 const url=new URL(asset.url,globalThis.KS_ASSET_BASE||globalThis.location?.href||'http://localhost/').href;
 if(typeof KSAssetCache!=='undefined')return KSAssetCache.getBlob(url,asset.sha256);
 if(typeof globalThis.KS_READ_ASSET==='function')return globalThis.KS_READ_ASSET(asset.url);
 const r=await fetch(url,{cache:'no-cache'});if(!r.ok)throw Error(url+' ('+r.status+')');return r.blob();
}
async function loadExample(key){
 const asset=exampleAsset(key);
 if(!asset)throw Object.assign(new Error('作例の設計ファイルがありません：'+key),{code:'example-missing'});
 try{
  let gz=await exampleBytes(asset);if(!(gz instanceof Blob))gz=new Blob([gz]);
  if(asset.sha256&&typeof KSAssetCache==='undefined'&&await sha256Hex(await gz.arrayBuffer())!==asset.sha256)throw Error('file checksum mismatch');
  const raw=await KSDesignFile.gunzip(KSDesignFile.split(new Uint8Array(await gz.arrayBuffer()))?.design||new Uint8Array(0),64e6);
  if(await sha256Hex(raw)!==asset.jsonSha256)throw Error('design checksum mismatch');
  const d=C.deserialize(JSON.parse(new TextDecoder().decode(raw)));delete d.consolidatedParts;/* additional save-format review 2026-12-05 (FAIL-a): the load's conversion record is the editor's note, not part of the state the Worker caches and returns */return d;
 }catch(error){throw Object.assign(new Error('作例の設計ファイルを読み込めません：'+key+'（'+(error?.message||error)+'）'),{code:'example-unreadable'});}
}

// 2026-11-27 (user「公試だけでなく艦隊戦も読み込めるように」, after the trial of an Imperial or Venator dropped back to the title on an
// iPhone: the performance calculation took the worker to about 1 GB): a bundled design comes with its prepared figures (until #183 in a file of
// their own, prepared.json.gz; now inside data/examples/<key>/design.json.gz, see below): its whole profile and its display statistics, worked out
// from the saved design by this worker's own steps. They stand for the calculation only while the file's model key, display projection and
// design checksum are the current ones (the catalogue row's rule); otherwise the figures are computed as before. null when absent.
// JSON has no Infinity or NaN (a heat preset's limitSeconds is Infinity): the file writes them as {"$num":"Infinity"}.
// 2026-12-22 #183 (user「作例は計算済み状態で入れ込んで」「3Dの形もなんらかの方法で設計図に同封することはできない？」「ゲームの側でもJSON＋3Dデータと割り付け表、性能表で
// 設計図を書き出す方式にはできない？」): a design file (KSDesignFile) carries what this worker works out of the design, in three sections:
//   figures  the figures and the combat profile, with the editor's records that follow them (the outer faces' areas, the armoured area, the interior's)
//   shape    both 3D models and the interior allocation tables (the native caches)
//   edit     what the editor shows beside them: its meshes and picking geometry, the zone and deck tables
// A battle or a trial reads the first two. They are apart because most changes of the rules change figures and no shape: the shapes' bytes stay the
// same, and the repository stores only what changed.
// SHAPES names the rules the 3D shapes and the allocation tables are made by. Raise it with any change to js/core.js, js/gfx.js or this file that
// makes other shapes, compartments, routes or caches of the same design; figures are named by Core.profileModelKey. The files are then made
// again (scripts/refresh-examples.cjs); tests/design-file-2026-12-22.cjs works designs out afresh and compares.
const SHAPES=1;
function madeBy(){const h=globalThis.KS_SOURCE_SHA256,ref=h?.['data/reference.js'],imp=h?.['data/imperial2.js'];return {figures:C.profileModelKey()+'.d'+displayProjectionHash(),kinds:C.modelKinds()/* the part kinds there were: Core.modelKindTables */,shapes:SHAPES,refs:ref&&imp?ref.slice(0,16)+imp.slice(0,16):null};}
// The reference models' hashes are not known everywhere (an engine on the page itself, a script): only two known ones can differ.
const madeHere=m=>{const own=madeBy();const key=m&&C.profileModelKey(m.kinds);return !!key&&m.figures===key+'.d'+displayProjectionHash()&&m.shapes===own.shapes&&(!m.refs||!own.refs||m.refs===own.refs);};
// The surface faces' triangles stand three times among these tables: about the design's origin in the picking geometry, about the
// ship's centre in the profile. One list is kept and the other made of it again; a face where that is not the same to the last bit keeps its own.
function shareFaces(profile,surfaces){
 const patches=profile?.surface?.patches,offset=profile?.surface?.offset;if(!Array.isArray(patches)||!offset||!Array.isArray(surfaces))return {profile,surfaces,faces:null};
 const by=new Map(),faces=[],taken=new Set();for(const s of surfaces)by.set(s.id,by.has(s.id)?null:s);/* an id that stands twice names no one face */for(const p of patches){if(taken.has(p.id))by.set(p.id,null);taken.add(p.id);}
 const lean=patches.map(p=>{const s=by.get(p.id),e=s?.exposedTriangles,t=p.triangles;if(!e||!t||e.length!==t.length)return p;for(let i=0;i<e.length;i++)if(!Object.is(e[i]-offset[i%3],t[i]))return p;const {triangles,...row}=p;faces.push(e);return {...row,$face:faces.length-1};});
 const at=new Map(lean.filter(p=>'$face' in p).map(p=>[p.id,p.$face]));
 return {profile:{...profile,surface:{...profile.surface,patches:lean}},surfaces:surfaces.map(s=>{if(!at.has(s.id))return s;const {exposedTriangles,...row}=s;return {...row,$face:at.get(s.id)};}),faces};
}
const faceRow=(row,name,list)=>{if(!('$face' in row))return row;const {$face,...own}=row;return {...own,[name]:list};};
function openUse(use){if(use.faces){const S=use.profile.surface,o=S.offset;use.profile={...use.profile,surface:{...S,patches:S.patches.map(p=>faceRow(p,'triangles',use.faces[p.$face]?.map((v,i)=>v-o[i%3])))}};}return use;}
function openEdit(edit,use){if(use.faces&&edit.geometry.caches?.geoProxy?.surfaces)edit.geometry.caches.geoProxy.surfaces=edit.geometry.caches.geoProxy.surfaces.map(s=>faceRow(s,'exposedTriangles',use.faces[s.$face]));edit.stats.stats=use.displayStats;edit.stats.profile=use.profile;return edit;}
// Everything the editor, the trial and the battle ask of a design, worked out by the same steps they use. The worker's own design is left as it was.
async function computeDesign(design){
 const kept={ship,hullKey,lastInfo,lastOverlap,view,lastStats,lastStructureHullKey,authoringKey,post,settledState},messages=[];
 try{
  const d=C.deserialize(design);delete d.consolidatedParts;C.remount(d,{keepFitPose:true});C.syncCompartments(d);
  ship=d;shipGen++;hullKey='';lastInfo=null;lastOverlap='';lastStructureHullKey=null;authoringKey=null;
  const state=settledState=C.publicJSON(d);post=(m,t)=>['geometry','stats','surfaceGeometry','authoringGeometry','structureGeometry','placementResolution'].includes(m.type)?messages.push(m):kept.post(m,t);
  await handleUpdate({type:'update',designId:null,gen:0,reset:true,state,what:['all'],view:{coded:true},statsDelay:0,alone:true});
  const geometry=messages.find(m=>m.type==='geometry'),stats=messages.find(m=>m.type==='stats');if(!geometry||!stats||!lastStats)throw Error('design not worked out');
  if(stats.provisional)throw Object.assign(new Error('配置の計算・修正が完了していない部品があります'),{code:'placement-unresolved'});
  for(const [k,g] of Object.entries(stats.geos||{}))geometry.geos[k]=g;if(stats.geos){geometry.glow=stats.glow;geometry.ranges=stats.ranges;}
  const serial=C.serialize(ship),{profile}=lastStats,displayStats=stats.stats,center=profile?.surface?.offset?{center:profile.surface.offset}:{};
  const built=serial.surfaces?G.fleetGeometry(ship,{variants:true,...center}):{model:G.fleetGeometry(ship,center),trial:G.fleetGeometry(ship,{trial:true,...center})};
  for(const v of [built.model,built.trial])for(const m of Object.values(v.meshes))m.geo=geoOut(m.geo);
  // The tables are packed last: the figures and the models have filled every one of them.
  return {serial,use:{state,serial,profile,displayStats,caches:packCaches(ship,{runtime:true}),model:built.model,trial:built.trial},
   edit:{geometry:{geos:geometry.geos,glow:geometry.glow,ranges:geometry.ranges,fitRanges:geometry.fitRanges,bounds:geometry.bounds,grid:geometry.grid,dims:geometry.dims,state:geometry.state,surfaceReport:geometry.surfaceReport,caches:geometry.caches},stats:{armoredRecord:stats.armoredRecord,placementDraftStatus:stats.placementDraftStatus,interior:stats.interior}},
   settle:C.deckHeatSettle?.(ship,lastStats.S)??null};
 }finally{({ship,hullKey,lastInfo,lastOverlap,view,lastStats,lastStructureHullKey,authoringKey,post,settledState}=kept);shipGen++;if(lastStats)lastStats.gen=shipGen;}
}
// The bytes of a design's file. json: the design exactly as the file is to hold it.
async function designFile(json,made,opts={}){
 const raw=new TextEncoder().encode(json),{state,serial,profile,displayStats,...shape}=made.use,{surfaceReport,...geometry}=made.edit.geometry,caches=geometry.caches,shared=shareFaces(profile,caches?.geoProxy?.surfaces);
 const figures={state,serial,profile:shared.profile,displayStats,notes:{stats:made.edit.stats,surfaceReport}};shape.faces=shared.faces;if(shared.faces)geometry.caches={...caches,geoProxy:{...caches.geoProxy,surfaces:shared.surfaces}};
 return KSDesignFile.join(opts.designGzip||await (opts.gzip||KSDesignFile.gzip)(raw),await KSDesignFile.sha256(raw),{...madeBy(),...(opts.refs?{refs:opts.refs}:{})},{figures:KSPack.encode(figures),shape:KSPack.encode(shape),edit:KSPack.encode({geometry})},opts.gzip);
}
// A file's design and, when it was worked out under this version, its sections (read when asked for). null: not a design file.
async function readDesignFile(bytes){
 const f=KSDesignFile.split(bytes);if(!f)return null;const raw=await KSDesignFile.gunzip(f.design,64e6),json=new TextDecoder().decode(raw);
 const whole=f.head&&f.head.design.sha256===await KSDesignFile.sha256(raw),current=!!whole&&madeHere(f.head.made);let use=null,notes=null;
 const openedUse=()=>use||(use=(async()=>{const {notes:n,...figures}=await f.section('figures');notes=n;return openUse({...figures,...await f.section('shape')});})());
 const openedEdit=async()=>{const u=await openedUse(),{geometry}=await f.section('edit');return openEdit({geometry:{...geometry,surfaceReport:notes.surfaceReport},stats:{...notes.stats}},u);};
 return {json,current,use:()=>current?openedUse():Promise.resolve(null),edit:()=>current?openedEdit():Promise.resolve(null)};
}
// A file from a player: its tables stand only beside the design they are of (the state they hold is that design, once the design has gone through
// the ordinary load), and none of their texts can be mark-up (the screens write some of them as they are).
// A design's text however it was read: a mount set down holds its defaults (float:false), one just read from a save does not.
function designText(value){const d=C.deserialize(typeof value==='string'?JSON.parse(value):value);delete d.consolidatedParts;const {structuralMaterial,armoredMaterial,...own}=C.serialize(d);return JSON.stringify(own);}
function openedHolds(json){if(!opened)return false;if(opened.json===json)return true;if(opened.other===json)return false;if((opened.text||=designText(opened.json))===designText(json)){return true;}opened.other=json;return false;}
// 2026-12-23 #198 the screens write the state and the stored design as they stand in the file; the comparison reads them through the ordinary load, which puts a text
// right that stands where a number or a colour belongs. One that could be mark-up, or end the attribute it is written into, must be the design's own, at the same place.
const MARKS=/[<"']/,ownTexts=(v,own)=>typeof v==='string'?v===own||!MARKS.test(v):!v||typeof v!=='object'||Object.keys(v).every(k=>(!MARKS.test(k)||!!own&&Object.hasOwn(own,k))&&ownTexts(v[k],own?.[k]));
// The tables are private fields (packCaches). A public one would be laid over the design after it was compared, and _surfaceSource is written in its place (publicJSON, serialize).
const privateTables=c=>!!c?.ship&&!!c.items&&[c.ship,...Object.values(c.items).flatMap(l=>Object.values(l))].every(o=>Object.keys(o).every(k=>k[0]==='_'&&k!=='_surfaceSource'));
function fileAgrees(json,use,edit){
 const text=designText(json);if(designText(JSON.stringify(C.serialize(JSON.parse(use.state))))!==text||designText(JSON.stringify(use.serial))!==text||edit.geometry.state!==use.state)return false;
 const own=JSON.parse(text);if(!ownTexts(JSON.parse(use.state),own)||!ownTexts(use.serial,own)||!privateTables(use.caches)||!privateTables(edit.geometry.caches))return false;
 const seen=new Set(),walk=[use,edit];
 while(walk.length){const v=walk.pop();if(typeof v==='string'){if(v.includes('<')&&v!==use.state)return false;continue;}if(!v||typeof v!=='object'||v===use.serial||seen.has(v)||ArrayBuffer.isView(v))continue;seen.add(v);
  if(Object.prototype.toString.call(v)==='[object Map]')for(const [k,x] of v)walk.push(k,x);else if(Object.prototype.toString.call(v)==='[object Set]')for(const x of v)walk.push(x);else for(const k of Object.keys(v)){walk.push(k);walk.push(v[k]);}}
 return true;
}
// The design last opened from its file, kept packed: the trial or the battle of the same design reads its models from it.
let opened=null;
async function exampleFile(key){const asset=exampleAsset(key);if(!asset)return null;const blob=await exampleBytes(asset),bytes=new Uint8Array(blob instanceof Blob?await blob.arrayBuffer():blob);if(asset.sha256&&typeof KSAssetCache==='undefined'&&await sha256Hex(bytes)!==asset.sha256)throw Error('file checksum mismatch');return bytes;}
// The worked-out part of a bundled design (or of the file just opened, for the design it holds); null when there is none of this version.
async function preparedDesign(job,djson){
 try{
  const bytes=job.key?await exampleFile(job.key):djson&&openedHolds(djson)?opened.bytes:null;if(!bytes)return null;
  const f=await readDesignFile(bytes);return f?.current?await f.use():null;
 }catch(error){console.warn('prepared design unavailable: '+(job.key||'opened file')+' ('+(error?.message||error)+')');return null;}
}
// The figures and models a file brought, answered as if they had just been worked out. The worker's design is the same one with its tables restored.
function replayOpened(job){
 const {edit,use}=opened.parts;opened.parts=null;
 lastInfo=use.displayStats.info;lastOverlap=overlapSig(lastInfo);hullKey=hullMeshKey(ship);lastStructureHullKey=structureHullKey(ship);
 try{C.rayEnv(ship,[ship.hull.L/2,1e7,0],[0,-1,0]);}catch(e){/* empty hull */}authoringKey=authoringGeometryKey(ship);settledState=null;
 lastStats={S:null,displayStats:use.displayStats,profile:use.profile,gen:shipGen};
 const transfer=[];for(const g of Object.values(edit.geometry.geos))if(g)transfer.push(g.pos.buffer,g.nor.buffer,g.uv.buffer,g.col.buffer,g.idx.buffer);
 // 2026-12-23 #198 the message's own fields come last: a player's file could name another type or the number of another request, and pose as its answer.
 post({...edit.geometry,type:'geometry',gen:job.gen,id:undefined,prepared:true,meshMs:0,syncMs:0,totalMs:0},transfer);
 post({...edit.stats,type:'stats',gen:job.gen,id:undefined,provisional:false,statsMs:0,prepared:true});
}

// What an ordinary load notes for the player once (SAVE_CONVERSION_FLAGS in js/app.js). A player's file does not say it (2026-12-23 #198).
const LOAD_NOTES = ['consolidatedParts', 'retiredCells', 'retiredHabitats', '_plannedMigrated', 'retiredZoneBoxes', 'retiredCraftRows', 'deckMigration', 'retiredRooms', 'vehicleBays', 'troopBays'];
async function handleBuild(job) {
  const t0 = now();
  // Completed records restore native caches too. Older public-state-only
  // records derive compartments once; the editor reset reuses the settled state.
  let b = null, src = 'built';
  // 2026-12-22 #183 a bundled design, or a file the player gives (job.file), brings its figures, models and tables.
  try {
    const bytes = job.file ? new Uint8Array(job.file) : await exampleFile(job.key), f = bytes && await readDesignFile(bytes);
    if (job.file && !f) throw Object.assign(new Error('設計図のファイルではありません'), {code: 'design-file'});
    if (f?.current) try {
      const use = await f.use(), edit = await f.edit(), d = JSON.parse(use.state);
      if ((!job.file || fileAgrees(f.json, use, edit)) && restoreCaches(d, use.caches)) {
        if (job.file) for (const k of LOAD_NOTES) delete d[k];
        ship = d; shipGen++; hullKey = ''; lastInfo = null; lastOverlap = ''; lastStats = null; const state = settledState = C.publicJSON(ship);
        opened = {state, json: JSON.stringify(use.serial), bytes, parts: {use, edit}};
        post({type: 'built', id: job.id, key: job.key, state, ms: now() - t0, src: 'prepared'}); return;
      }
    } catch (error) { if (!job.file) throw error; console.warn('worked-out part of the file not used (' + (error?.message || error) + ')'); }/* 2026-12-23 #198 the design in front of it is whole */
    if (job.file) { opened = null; post({type: 'built', id: job.id, json: f.json, src: 'design', ms: now() - t0}); return; }
  } catch (error) { if (job.file) throw Object.assign(new Error('設計図のファイルを読めません（' + (error?.message || error) + '）'), {code: error?.code || 'design-file'}); console.warn('prepared design unavailable: ' + job.key + ' (' + (error?.message || error) + ')'); }
  opened = null;
  const disk = await diskGet('k:' + job.key);
  if (disk && disk.state) { try { b = JSON.parse(disk.state); if (!disk.caches || !restoreCaches(b, disk.caches)) C.syncCompartments(b); src = 'disk'; } catch (e) { b = null; } }
  if (!b) { b = await loadExample(job.key); C.remount(b, {keepFitPose: true}); C.syncCompartments(b);/* 2026-11-25 (user「区画より先に砲を乗せる形にして」): the guns are mounted first and the compartments derived once; deriving them before as well gave the same ship in every example checked (docs/benchmarks/build-profile-2026-11-25/order-21-examples.md) */ }
  ship = b; shipGen++; hullKey = ''; lastInfo = null; lastOverlap = '';
  const state = settledState = C.publicJSON(ship);
  post({type: 'built', id: job.id, key: job.key, state, ms: now() - t0, src});
  if (src === 'built') diskPut({id: 'k:' + job.key, state});
}

// 2026-12-22 #183 (user「ゲームの側でもJSON＋3Dデータと割り付け表、性能表で設計図を書き出す方式」): the design the player exports, with all that was worked
// out of it. The file it was opened from is given back when it still holds that design; otherwise the design is worked out from its JSON, as a bundled one is.
async function handleExport(job) {
  const json = JSON.stringify(job.design);
  if (openedHolds(json)) { post({type: 'designFile', id: job.id, file: opened.bytes.slice().buffer, src: 'opened'}); return; }
  const made = await computeDesign(JSON.parse(json)), file = await designFile(json, made);
  post({type: 'designFile', id: job.id, file: file.buffer, src: 'computed'}, [file.buffer]);
}

let trialHold = null;
// Clearance needs the physical host shells and the face's virtual gun ports.
// Internal aggregate resource adapters are already contained by those shells.
function trialSurfaceShip(source){
 const work=typeof C.surfaceWorkingShip==='function'?C.surfaceWorkingShip(source):source;
 return work===source?source:{...work,parts:source.parts};
}
// Clearance uses the same rigid S-foil pose as the visible trial ship. The worker owns the
// normalized source design; requests supply only deployment fractions for its existing roots.
function trialRayPose(t,requested){
 const roots=t.foils||(t.foils=t.ship.parts.filter(C.isFoil)),fractions=roots.map(w=>{const value=requested&&Object.hasOwn(requested,w.id)?requested[w.id]:1;return Number.isFinite(value)?C.clamp(value,0,1):1;});
 if(fractions.every(d=>d===1))return t;
 const key=fractions.join(','),poses=t.poses||(t.poses=new Map());if(poses.has(key)){const hit=poses.get(key);poses.delete(key);poses.set(key,hit);return hit;}
 const posed=trialSurfaceShip(JSON.parse(C.publicJSON(t.ship))),partIndex=new Map(posed.parts.map((p,i)=>[p.id,i])),fitIndex=new Map(posed.fits.map((f,i)=>[f.id,i])),sourceParts=new Map(t.ship.parts.map(p=>[p.id,p])),sourceFits=t.fits;
 const usedParts=new Set(),usedFits=new Set();
 for(let i=0;i<roots.length;i++){
  const wing=roots[i],members=C.wingMembers(t.ship,wing),ownedParts=new Set([wing,...members.structs,...members.parts].filter(p=>!usedParts.has(p.id)).map(p=>p.id)),ownedFits=new Set(members.fits.filter(f=>!usedFits.has(f.id)).map(f=>f.id));
  for(const id of ownedParts)usedParts.add(id);for(const id of ownedFits)usedFits.add(id);if(fractions[i]===1)continue;
  const angle=wing.wing.stow+(wing.wing.open-wing.wing.stow)*fractions[i],frame=C.foilFrame(t.ship,wing),rotate=v=>C.sub(C.foilAt(frame,wing,C.add(frame.pv,v),angle),frame.pv),pose=C.foilPose(t.ship,wing,angle);
  if(!pose)continue;
  for(const part of pose.parts)if(ownedParts.has(part.id)&&partIndex.has(part.id)){
   const copy=JSON.parse(C.publicJSON(part)),source=sourceParts.get(part.id);if(!C.isShapePart(source)){
    if(source.dir)copy.dir=C.norm(rotate(source.dir));
    if(source.room||C.PARTS[source.k]?.shape==='cube'){
     const original=C.structFrame(source),up=C.norm(rotate(original.up)),fw=rotate(original.fw);let base=C.sub([1,0,0],C.mul(up,up[0]));if(C.len(base)<.001)base=C.sub([0,0,1],C.mul(up,up[2]));base=C.norm(base);
     copy.surfaceNormal=up;copy.yaw=Math.atan2(C.dot(fw,C.cross(base,up)),C.dot(fw,base))*180/Math.PI;delete copy.pitch;delete copy.roll;
    }
   }
   posed.parts[partIndex.get(copy.id)]=copy;
  }
  for(const fit of pose.fits)if(ownedFits.has(fit.id)&&fitIndex.has(fit.id)){
   // fitUp reads tilt, not n. Rebuild it from the original mount frame, without inherited
   // bounds/spec caches or remounting the gun onto a different structure in the folded pose.
   const copy=JSON.parse(C.publicJSON(fit)),source=sourceFits.get(fit.id),original=C.fitFrameOf(source);copy.tilt=C.norm(rotate(C.fitUp(source)));copy.n=C.norm(rotate(source.n||C.fitUp(source)));
   const current=C.fitFrameOf(copy),fw=rotate(original.fw),yaw=Math.atan2(C.dot(fw,current.rt),C.dot(fw,current.fw))*180/Math.PI;if(Math.abs(yaw)>1e-8)copy.assetYaw=(source.assetYaw||0)+yaw;
   delete copy.local;delete copy.localNormal;posed.fits[fitIndex.get(copy.id)]=copy;
  }
 }
 for(const part of posed.parts)if(C.isShapePart(part))part._solidCutShip=posed;
 const result={ship:posed,ctx:C.turretRayContext(posed),fits:new Map(posed.fits.map(f=>[f.id,f]))};poses.set(key,result);while(poses.size>3)poses.delete(poses.keys().next().value);return result;
}
function handleTrialRays(job) {
 const valid=a=>Array.isArray(a)||ArrayBuffer.isView(a)&&Number.isInteger(a.length),ids=valid(job.ids)?Array.from(job.ids).slice(0,C.DESIGN_LIMITS.fits):[],dirs=valid(job.dirs)?job.dirs:[],out=new Uint8Array(ids.length),held=trialHold,t=held&&trialRayPose(held,job.foils);
 if(t)for(let i=0;i<ids.length;i++){
  const dir=[dirs[i*3],dirs[i*3+1],dirs[i*3+2]],f=Number.isSafeInteger(ids[i])&&t.fits.get(ids[i]);
  if(f&&dir.every(Number.isFinite)&&C.len(dir)>1e-8)out[i]=C.turretClear(t.ship,f,C.norm(dir),t.ctx,job.muzzles?.[i])?1:0;
 }
 post({type:'trialRays',id:job.id,clear:out,ready:!!t});
}
// Built fleet ships are kept for a while: a fleet battle asks for the same
// design again (its 3D model, then the turrets when it is flown), and building
// a large example takes tens of seconds. Very large designs are not kept.
// A kept record holds the packed caches, the profile and the display figures,
// not the live built ship nor its full statistics: those are released once the
// job is done (the ship is restored from the packed caches when a mesh or the
// turret rays need it). The records are bounded by count and by their size.
// Outside that bound: while a ship is flown (trial), trialHold keeps that one ship's live graph, its
// turret-ray context and its pose cache until trialEnd, so the flown ship is not released during the trial.
const fleetBuilt = new Map(), FLEET_KEEP = 2, FLEET_BYTES = 128e6;
function fleetKeep(keys, rec) {
  for (const k of keys) { fleetBuilt.delete(k); fleetBuilt.set(k, rec); }
  const recs = [...new Set(fleetBuilt.values())];
  let count = recs.length, bytes = recs.reduce((n, r) => n + (r.bytes || 0), 0);
  for (const r of recs) {
    if (count <= FLEET_KEEP && bytes <= FLEET_BYTES) break;
    if (r === rec) continue;
    for (const [k, v] of fleetBuilt) if (v === r) fleetBuilt.delete(k);
    count--; bytes -= r.bytes || 0;
  }
}
const designHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + ':' + s.length; };
// Restore completed native caches when available. A public-state-only record
// retains the legacy compartment derivation; repainting derives a new variant.
function rehydrate(state, paint, caches) { const d = JSON.parse(state); if (paint) d.paint = paint; if (!caches || paint || !restoreCaches(d, caches)) C.syncCompartments(d); if (paint) { C.remount(d, {keepFitPose: true}); C.syncCompartments(d); } return d; }
const recShip = (rec) => rec.d || (rec.d = rehydrate(rec.state, rec.paint, rec.caches));
// job.lite: the caller has the fleet profile already (the precomputed examples of a fleet battle) and needs only the
// 3D model, so the performance figures (seconds for a large ship) are left until a request needs them; a design
// with configured surfaces still gets its profile (its model is centred by it). job.statsOnly: the figures of a
// design whose model the caller already has. A record holds the built ship (d) only once something needs it.
function handleCraftPrice(job){
 const d=C.deserialize(job.design);C.remount(d, {keepFitPose: true}); C.syncCompartments(d);/* 2026-11-25 (user「区画より先に砲を乗せる形にして」): the guns are mounted first and the compartments derived once; deriving them before as well gave the same ship in every example checked (docs/benchmarks/build-profile-2026-11-25/order-21-examples.md) */
 const stats=C.computeStats(d);post({type:'craftPrice',id:job.id,price:{...C.designCost(stats),costBy:stats.costBy,crewCount:C.craftEmbarkedCrew(stats)/* 2026-12-23 #133: who flies it when a ship carries it, as craftCombat's record */,version:C.COST_MODEL.version}});
}
// (A plain function: the fleet job itself waits on the disk cache.)
function handleFleet(job) { return fleetJob(job); }
async function fleetJob(job) {
  const t0 = now();
  if (job.design && typeof C.placementDraftStatus === 'function' && !C.placementDraftStatus(job.design).ok) {
    // A refusal stored for interior equipment is re-checked when the design is loaded (the interior is the
    // primary hull plus its attached structures), so an old refusal must not block the fleet by itself.
    // Pending source data is still never completed here.
    const status = C.placementDraftStatus(job.design), byId = new Map((job.design.parts || []).map(p => [p.id, p]));
    const staleInterior = !status.pending.length && status.failed.length && status.failed.every(row => row.list === 'parts' && C.placementCapability?.(byId.get(row.id) || {}).space === 'interior');
    // High review 2026-11-15: a stored refusal of a structure whose tapped body is not in the ship is re-judged on load
    // too (contact only), so a save made before that fix is loaded before it is refused.
    const checked = (staleInterior || !status.pending.length && status.failed.length) ? C.deserialize(job.design) : null;
    if (!checked || !C.placementDraftStatus(checked).ok)
      throw Object.assign(new Error('配置の計算・修正が完了していない部品があります'), {code: 'placement-unresolved'});
    job.design = C.serialize(checked);
  }
  if (job.prepareOnly && !(await diskOpen())) { post({type: 'fleet', id: job.id, src: 'unavailable', cacheSaved: false, ms: now() - t0}); return; }
  const djson = job.key ? '' : JSON.stringify(job.design), dkey = job.key ? 'k:' + job.key + (job.paint ? '#' + job.paint : '') : 'd:' + designHash(djson);
  let rec = fleetBuilt.get(dkey), src = rec ? 'memory' : '', save = false, readyModels = null;
  const matches = r => !djson || r.designJSON === djson || JSON.stringify(r.serial) === djson;
  if (rec && !matches(rec)) { rec = null; src = ''; }
  if (rec) fleetKeep([dkey, rec.alias], rec);
  else {
    rec = null;
    // v13 LOAD the disk cache: the record of this design, or (a repainted example) the plain example's build.
    // 2026-12-22 #183 a bundled design (or the file just opened) is worked out already: nothing is computed and nothing stored.
    const ready = job.paint && !job.key ? null : await preparedDesign(job, djson);
    if (ready) {
      const own = !job.paint;
      rec = {d: null, cacheId: dkey, state: ready.state, paint: own ? null : job.paint, caches: own ? ready.caches : null, stats: null, displayStats: own ? ready.displayStats : null, profile: own ? ready.profile : null, serial: own ? ready.serial : null, designJSON: djson};
      src = 'prepared'; if (own) { rec.ready = true; readyModels = {m: ready.model, t: ready.trial}; }
      else { recShip(rec); rec.state = C.publicJSON(rec.d); rec.paint = null; save = true; }
    }
    if (!rec) {
      let disk = await diskGet(dkey), fallback = false;
      if (disk && !matches(disk)) disk = null;
      if (!disk && job.key && job.paint) { disk = await diskGet('k:' + job.key); fallback = !!disk; }
      if (disk && disk.state) {
        const own = !fallback;
        rec = {d: null, cacheId: own ? disk.id : dkey, state: disk.state, paint: own ? null : job.paint, caches: own ? disk.caches || null : null, stats: own && disk.profile ? disk.stats : null, displayStats: own ? disk.displayStats || null : null, profile: own ? disk.profile || null : null, serial: own ? disk.serial || null : null, designJSON: own ? disk.designJSON : djson};
        src = 'disk'; save = !(own && rec.profile && (rec.stats || rec.displayStats) && rec.serial);
        if (!own) { try { recShip(rec); rec.state = C.publicJSON(rec.d); rec.paint = null; } catch (e) { rec = null; } }
      }
    }
    // Prefer the completed disk bundle even when this design is open in the
    // editor: repacking its native graph/catalogue would repeat expensive work.
    if (!rec && djson && ship && lastStats?.profile && lastStats.gen === shipGen && JSON.stringify(C.serialize(ship)) === djson) {
      try { const state = C.publicJSON(ship), caches = packCaches(ship, {runtime: true}); rec = {d: ship/* 2026-11-27 (the trial of an Imperial on an iPhone): the editor's own ship, not a second copy rebuilt from its packed caches; nothing here edits it (the model works on a render clone where doors move) and the editor waits while the trial loads. The copy doubled the worker's ship for the whole trial (trialHold) */, state, caches, stats: lastStats.S, displayStats: lastStats.displayStats || null, profile: lastStats.profile, serial: job.design}; src = 'editor'; save = true; } catch (e) { rec = null; }
    }
    if (!rec) {
      const d = job.key ? await loadExample(job.key) : C.deserialize(job.design); delete d.consolidatedParts;/* additional save-format review (FAIL-a) */ if (job.paint) d.paint = job.paint;
      C.remount(d, {keepFitPose: true}); C.syncCompartments(d);/* 2026-11-25 (user「区画より先に砲を乗せる形にして」): the guns are mounted first and the compartments derived once; deriving them before as well gave the same ship in every example checked (docs/benchmarks/build-profile-2026-11-25/order-21-examples.md) */
      rec = {d, state: C.publicJSON(d), stats: null, profile: null, serial: null}; src = 'built'; save = true;
    }
    if (!rec.serial) rec.serial = C.serialize(recShip(rec));
    if (typeof C.placementDraftStatus === 'function' && !C.placementDraftStatus(rec.serial).ok)
      throw Object.assign(new Error('配置の計算・修正が完了していない部品があります'), {code: 'placement-unresolved'});
    rec.cacheId ||= dkey; rec.designJSON ||= djson;
    rec.alias = 'd:' + designHash(JSON.stringify(rec.serial)); rec.surfaces = !!rec.serial.surfaces;
    const big = rec.d ? rec.d.parts.length + rec.d.fits.length >= 3000 : rec.state.length > 4e6;
    if (!big) fleetKeep([dkey, rec.alias], rec);
  }
  // 2026-11-23 (user: 「データそのものにどのバージョンで作ったかを表示するようにして、現行のバージョンでなければ再生成、現行のバージョンならそのまま」)
  // An example's prepared profile (its catalogue row, made from this design by scripts/refresh-examples.cjs) is the ship's
  // profile while the row's whole model key is the current one; otherwise the figures are computed as for any design. The
  // row leaves out the surface meshes: a surface design has its profile in its own file (preparedDesign above), or it is computed (a repainted example, a file of another version).
  let exampleProfile = false;
  if (!rec.profile && job.key && !job.paint && !rec.surfaces) { const row = exampleRow(job.key); if (row?.p && row.model?.modelKey && !row.model.surface && row.model.modelKey === C.profileModelKey(C.storedKinds(row.model))) { const {catalogOnly, ...p} = row.p; rec.profile = p; exampleProfile = true; } }
  const lite = !!job.lite && !rec.surfaces;
  // Figures and profile: the derived-data cache (design content + model key) before computing them.
  let derived = null, profileSrc = lite ? null : rec.ready ? 'prepared' : 'record';
  if (!lite && (!rec.profile || !rec.stats && !rec.displayStats)) {
    const id = await derivedId(job, djson), hit = await derivedGet(id);
    if (hit) { rec.profile = hit.profile; rec.displayStats = hit.displayStats; rec.stats = null; save = true; profileSrc = 'derived'; }
    else { const d = recShip(rec); rec.stats ||= C.computeStats(d); rec.profile = C.fleetProfile(rec.stats, d.name, d); save = true; derived = id; profileSrc = 'computed'; }
  }
  // Figures from the editor's incremental session (src 'editor') are not written to the derived cache, which
  // outlives the release: only figures computed from the loaded design are (physics review 2026-11-12).
  const {stats, profile, serial} = rec;
  let displayStats = null, geometry = null, stored = null, gid = null;
  const transfer = [], records = [], identity = JSON.stringify(serial);
  if (!lite && (stats || rec.displayStats)) { if (!rec.displayStats) { rec.displayStats = statsOut(stats, recShip(rec)); save = true; } displayStats = rec.displayStats; }
  if (derived && displayStats && profile) await derivedPut(derived, profile, displayStats);
  if (!job.statsOnly) {
    gid = 'g|' + rec.cacheId + (job.trial ? '|t' : '|m');
    // A bundled design's record kept in memory holds no models: they are read from its file again.
    if (!readyModels && rec.ready) { const again = await preparedDesign(job, djson); if (again) readyModels = {m: again.model, t: again.trial}; }
    if (readyModels) geometry = readyModels[job.trial ? 't' : 'm'];
    else {
      stored = await diskGet(gid);
      if (stored?.identity !== identity) stored = null;
      geometry = stored && stored.geometry || null;
    }
    if (geometry) { for (const m of Object.values(geometry.meshes)) if (m.geo) for (const k of ['pos', 'nor', 'uv', 'col', 'idx']) if (m.geo[k]) transfer.push(m.geo[k].buffer); }
    else {
      // A surface design's model and trial variants come from one build (they share their meshes); the other
      // variant is stored with this one, so flying the ship later does not build its whole model again.
      const tg = now(), center = profile?.surface?.offset ? {center: profile.surface.offset} : {}, built = rec.surfaces ? G.fleetGeometry(recShip(rec), {variants: true, ...center}) : {model: null, trial: null};
      geometry = (job.trial ? built.trial : built.model) || G.fleetGeometry(recShip(rec), {trial: !!job.trial, ...center});
      for (const m of Object.values(geometry.meshes)) { m.geo = geoOut(m.geo, transfer); }
      const ms = Math.round(now() - tg);
      records.push({id: gid, geometry, identity, ms});
      const other = built.trial ? (job.trial ? built.model : built.trial) : null;
      if (other) records.push({id: 'g|' + rec.cacheId + (job.trial ? '|m' : '|t'), geometry: other, identity, ms});
    }
  }
  if (!rec.caches) { rec.caches = packCaches(recShip(rec), {runtime: true}); save = true; }
  if (save) {
    const main = {id: rec.cacheId, state: rec.state, caches: rec.caches, stats: rec.stats, displayStats: rec.displayStats, profile: rec.profile, serial, designJSON: rec.designJSON};
    records.push(main);
    if (rec.alias !== rec.cacheId) records.push({id: rec.alias, alias: rec.cacheId});
  }
  const cacheSaved = records.length ? await diskPutMany(records) : !!stored || src === 'disk' || !!rec.ready;
  if (job.prepareOnly && job.silent) post({type:'fleet',id:job.id,src,cacheSaved,geoCached:!!stored,ms:now()-t0,profileSrc});
  // profileKnown/statsKnown: the page already holds this design's profile or figures (same design, same engine).
  else if (job.statsOnly) post({type: 'fleet', id: job.id, stats: displayStats, profile: job.profileKnown ? null : profile, design: serial, ms: now() - t0, src, cacheSaved, profileSrc});
  else {
  // Not for a preparation (a save prepares both models and discards the reply). The cache keeps the most recent models.
  let radial = null; if (geometry && gid && !job.prepareOnly) { radial = radialCache.get(gid); if (radial === undefined) { radial = geometryRadial(geometry, (profile || rec.profile)?.len); radialCache.set(gid, radial); while (radialCache.size > RADIAL_CACHE_MAX) radialCache.delete(radialCache.keys().next().value); } else { radialCache.delete(gid); radialCache.set(gid, radial); } }
  post({type: 'fleet', id: job.id, radial, stats: job.statsKnown ? null : displayStats, profile: lite && !exampleProfile || job.profileKnown ? null : profile, exampleProfile, geometry, design: serial, ms: now() - t0, cached: src === 'memory', src, geoCached: !!stored, cacheSaved, profileSrc}, transfer); }
  // A trial also reuses its cached machinery graph for its turret-ray context.
  if (job.trial && !job.statsOnly && !job.prepareOnly) { const rays = trialSurfaceShip(recShip(rec)); trialHold = {ship: rays, ctx: C.turretRayContext(rays), fits: new Map(rays.fits.map(f => [f.id, f]))}; }
  // Release the live ship graph and the full statistics (the display figures and
  // the profile answer later requests); size the kept record for the budget.
  rec.d = null;
  if (rec.displayStats && rec.profile && rec.serial) rec.stats = null;
  // Measured again whenever a profile, packed caches or display figures were added since the last
  // measure (a lite record later completed), so fleetKeep's byte bound counts the record as it is now.
  const bytesKey = (rec.profile ? 1 : 0) + (rec.caches ? 2 : 0) + (rec.displayStats ? 4 : 0);
  if ((!rec.bytes || rec.bytesKey !== bytesKey) && fleetBuilt.has(dkey)) { rec.bytes = cacheBytes({state: rec.state, caches: rec.caches, profile: rec.profile, displayStats: rec.displayStats, serial: rec.serial}); rec.bytesKey = bytesKey; }
  if (fleetBuilt.has(dkey)) fleetKeep([], rec);
}

function handleOp(job) {
  applyState(job);
  C.syncCompartments(ship);
  let result = null;
  switch (job.op) {
    case 'fillHangars': result = C.fillHangars(ship, ...job.args); break;
    case 'surfaceAuto': result = C.autoConfigureSurfaces(ship, job.args?.[0] || {}); break;
    default: throw new Error('unknown operation ' + job.op);
  }
  post({type: 'op', id: job.id, result, state: C.publicJSON(ship)});
}

async function pump() {
  if (running) return; running = true;
  try {
    while (queue.length) {
      const job = queue.shift();
      try {
        if (job.type === 'update') await handleUpdate(job);
        else if (job.type === 'build') await handleBuild(job);
        else if (job.type === 'fleet') await handleFleet(job);
        else if (job.type === 'export') await handleExport(job);
        else if (job.type === 'craftPrice') handleCraftPrice(job);
        else if (job.type === 'placement') await handlePlacement(job);
        else if (job.type === 'trenchArmament') await handleTrenchArmament(job);
        else if (job.type === 'trialRays') handleTrialRays(job);
        else if (job.type === 'trialEnd') trialHold = null;
        else if (job.type === 'op') handleOp(job);
        else if (job.type === 'ping') post({type: 'pong', id: job.id});
      } catch (e) {
        post({type: 'error', job: job.type, id: job.id, gen: job.gen, message: String(e && e.message || e), stack: String(e && e.stack || ''), ...(e?.code ? {code: e.code} : {})});
      }
    }
  } finally { running = false; }
}
function receive(msg) {
  if (!msg || !msg.type) return;
  if (msg.type === 'cancelPlacement') { cancelPlacement(msg); return; }
  if (msg.type === 'placementGeneration') { placementGeneration(msg); return; }
  if (msg.type === 'update' || isPlacementJob(msg)) placementGeneration(msg);
  if (isPlacementJob(msg)) {
    if (msg.designId == null || msg.operationId == null || !Number.isSafeInteger(msg.gen) || msg.gen < 0) {
      placementReply(msg, {ok: false, code: 'invalid-placement-generation'}); return;
    }
    const key = placementOperationKey(msg), previous = placementOperations.get(key);
    if (previous && previous.gen > msg.gen) { placementReply(msg, null, {stale: true}); return; }
    msg.placementSequence = ++placementSequence;
    placementOperations.delete(key);
    placementOperations.set(key, {sequence: msg.placementSequence, gen: msg.gen, cancelled: false});
    while (placementOperations.size > 256) placementOperations.delete(placementOperations.keys().next().value);
    // Superseded previews need no exact geometry job, but their callers must
    // still settle so cancellation cannot leave a pending Promise forever.
    for (let i = queue.length - 1; i >= 0; i--) if (isPlacementJob(queue[i]) && placementOperationKey(queue[i]) === key) {
      const old = queue.splice(i, 1)[0]; placementReply(old, null, {stale: true});
    }
  }
  if (msg.type === 'update') {
    // Only the newest design matters; merge the dirty flags of skipped edits.
    const old = queue.find(j => j.type === 'update');
    if (old) { old.what = Array.from(new Set([...(old.what || []), ...(msg.what || [])])); old.reset = old.reset || msg.reset; Object.assign(old, {gen: msg.gen, state: msg.state, view: msg.view || old.view, stats: msg.stats, statsDelay: msg.statsDelay}); }
    else queue.push(msg);
    // An edit should not wait for the previous generation's stats debounce.
    if (wakeStats) wakeStats();
  } else queue.push(msg);
  pump();
}

// ---------- hosting ----------
function listenWorker(scope) {
  inlineHost = false;
  post = (msg, transfer) => scope.postMessage(msg, transfer || []);
  scope.onmessage = (e) => receive(e.data);
  post({type: 'ready'});
}
function connectInline(deliver) {
  inlineHost = true;
  // Same contract as a worker: every message is copied, never shared.
  const copy = (m) => (typeof structuredClone === 'function' ? structuredClone(m) : JSON.parse(JSON.stringify(m)));
  post = (msg) => { const m = copy(msg); setTimeout(() => deliver(m), 0); };
  return (msg) => { const m = copy(msg); setTimeout(() => receive(m), 0); };
}
// Read-only diagnostic for tests: each kept fleet record's counted size, its size measured now and whether it holds a profile.
function fleetRecordSizes() { return [...new Set(fleetBuilt.values())].map(r => ({bytes: r.bytes || 0, profile: !!r.profile, measured: cacheBytes({state: r.state, caches: r.caches, profile: r.profile, displayStats: r.displayStats, serial: r.serial})})); }
return {listenWorker, connectInline, packCaches, computeDesign, designFile, readDesignFile, madeBy, disk: DISK, fleetRecordSizes, abandoned, loadExample, derived: DERIVED, statsOut, displayProjectionHash};
})();
if (typeof self !== 'undefined' && typeof window === 'undefined' && typeof importScripts === 'function' && self.__ksWorker) YardEngine.listenWorker(self);

/* Interface-side connection to the engine: a worker built from this page's
   own sources, or the same engine inline when workers are unavailable. */
const YardEngineClient = (() => {
'use strict';
let send = null, mode = 'none', worker = null, nextId = 1, readyResolve, sources = null;
const handlers = {}, waiting = new Map();
let placementWorker = null, placementBoot = null, placementUnavailable = false;
const placementWaiting = new Set(), placementGenerations = new Map();
const placementCancellations = new Map();
const ready = new Promise(r => { readyResolve = r; });
function dispatch(msg) {
  if (!msg || !msg.type) return;
  if (msg.id != null && waiting.has(msg.id)) {
    const w = waiting.get(msg.id); waiting.delete(msg.id); placementWaiting.delete(msg.id);
    if (msg.type === 'error') w.reject(Object.assign(new Error(msg.message), {stack: msg.stack}, msg.code ? {code: msg.code} : {})); else w.resolve(msg);
    return;
  }
  const h = handlers[msg.type]; if (h) h(msg);
}
function inline() {
  mode = 'inline'; worker = null; send = YardEngine.connectInline(dispatch);
}
function bootWorker(src, timeout) {
  const url = URL.createObjectURL(new Blob(['self.__ksWorker=true;\n', ...src.flatMap(s => [s, '\n'])], {type: 'text/javascript'}));
  let w;
  try { w = new Worker(url); } catch (e) { URL.revokeObjectURL(url); return Promise.reject(e); }
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('worker timeout')), timeout || 90000);
    w.onmessage = (e) => { if (e.data && e.data.type === 'ready') { clearTimeout(t); resolve(w); } };
    w.onerror = (e) => { clearTimeout(t); e.preventDefault?.(); reject(new Error(e.message || 'worker error')); };
  }).finally(() => URL.revokeObjectURL(url));
}
// opts.workerReady: a worker the page started earlier (resolves once it is ready).
async function start(src, opts = {}) {
  sources = src;
  if (opts.inline || typeof Worker === 'undefined' || typeof Blob === 'undefined' || (!src && !opts.workerReady)) { inline(); readyResolve(mode); return mode; }
  try {
    // 2026-12-22 (user「タイトル画面から動かなくなったので確認」): a first worker that did not start (a phone short of memory while everything loads) gets one more
    // try before the engine goes to the interface thread, where a large ship stops the screen. Without a source snapshot the factory refuses at once.
    const again = globalThis.KSBoot?.createBackgroundWorker;
    const w = await (opts.workerReady ? again ? Promise.resolve(opts.workerReady).catch(e => { if (e?.message === 'worker timeout') throw e;/* two minutes without an answer: another wait as long helps nobody */ console.warn('engine worker did not start, trying once more:', e?.message); return again.call(globalThis.KSBoot); }) : opts.workerReady : bootWorker(src, opts.timeout));
    w.onmessage = (e) => dispatch(e.data);
    w.onerror = (e) => { e.preventDefault?.(); console.error('engine worker failed', e.message); fail(); };
    worker = w; mode = 'worker'; send = (m, tr) => w.postMessage(m, tr || []);
  } catch (e) {
    console.warn('engine worker unavailable, running inline:', e.message);
    inline();
  }
  readyResolve(mode);
  return mode;
}
// 2026-11-27 (the trial of an Imperial or Venator on an iPhone: the worker's calculation reached about 1 GB and the tab was ended):
// a crashed worker is replaced by a fresh worker, not by the inline engine. The inline engine runs on the page itself, so the same
// heavy job asked again would build the same peak beside the page's own memory. Messages sent while the new worker starts wait
// for it. Only when restarting fails (or after ENGINE_RESTARTS restarts) does the inline engine take over, as before.
const ENGINE_RESTARTS = 2;
let restarts = 0;
let restarting = false;
function fail() {
  if (restarting) return;
  try { worker?.terminate(); } catch (e) {}
  placementFail(new Error('engine restarted'));
  for (const [id, w] of waiting) w.reject(new Error('engine restarted'));
  waiting.clear();
  const factory = globalThis.KSBoot?.createBackgroundWorker;
  if (restarts < ENGINE_RESTARTS && (factory || sources)) {
    restarts++; restarting = true; worker = null; const queue = []; send = (m, tr) => queue.push([m, tr]);
    Promise.resolve().then(() => factory ? factory.call(globalThis.KSBoot) : bootWorker(sources)).then(w => {
      w.onmessage = (e) => dispatch(e.data);
      w.onerror = (e) => { e.preventDefault?.(); console.error('engine worker failed', e.message); fail(); };
      restarting = false; worker = w; mode = 'worker'; placementUnavailable = false; send = (m, tr) => w.postMessage(m, tr || []);
      for (const [m, tr] of queue) w.postMessage(m, tr || []);
    }).catch(e => { restarting = false; console.warn('engine worker restart failed, running inline:', e?.message); inline(); for (const [m, tr] of queue) send(m, tr); });
  } else inline();
  const h = handlers.restart; if (h) h();
}
function placementFail(error) {
  try { placementWorker?.terminate(); } catch (_) {}
  placementWorker = null; placementUnavailable = true;
  for (const id of placementWaiting) { const pending = waiting.get(id); waiting.delete(id); pending?.reject(error || new Error('placement worker restarted')); }
  placementWaiting.clear();
}
// A long synchronous fleet/statistics calculation cannot service a new
// message. A second worker uses the same verified source snapshot and Core,
// but receives placement jobs only, so a tap never queues behind that work.
function preparePlacement() {
  if (placementWorker) return Promise.resolve(placementWorker);
  if (placementBoot) return placementBoot;
  if (mode !== 'worker' || placementUnavailable) return Promise.resolve(null);
  const factory = globalThis.KSBoot?.createBackgroundWorker;
  if (!factory && !sources) return Promise.resolve(null);
  placementBoot = Promise.resolve().then(() => factory ? factory.call(globalThis.KSBoot) : bootWorker(sources)).then(w => {
    if (mode !== 'worker') { w.terminate(); return null; }
    placementWorker = w;
    w.onmessage = e => dispatch(e.data);
    w.onerror = e => { e.preventDefault?.(); placementFail(new Error(e.message || 'placement worker failed')); };
    for (const [designId, gen] of placementGenerations) w.postMessage({type: 'placementGeneration', designId, gen});
    return w;
  }).catch(() => { placementUnavailable = true; return null; }).finally(() => { placementBoot = null; });
  return placementBoot;
}
function post(msg, transfer) {
  if (!send) throw new Error('engine not started');
  if (msg.type === 'update' && msg.designId != null && Number.isSafeInteger(msg.gen)) {
    const old = placementGenerations.get(msg.designId);
    if (old == null || msg.gen > old) placementGenerations.set(msg.designId, msg.gen);
    while (placementGenerations.size > 128) placementGenerations.delete(placementGenerations.keys().next().value);
    placementWorker?.postMessage({type: 'placementGeneration', designId: msg.designId, gen: msg.gen});
  }
  if (msg.type === 'cancelPlacement') {
    const key = JSON.stringify([msg.designId, msg.operationId]);
    placementCancellations.set(key, (placementCancellations.get(key) || 0) + 1);
    while (placementCancellations.size > 256) placementCancellations.delete(placementCancellations.keys().next().value);
    placementWorker?.postMessage(msg);
  }
  if(typeof window!=='undefined')window.dispatchEvent?.(new Event('ks-engine-foreground'));send(msg, transfer);
}
function request(type, payload = {}, transfer) {
  const id = nextId++;
  const operationKey = JSON.stringify([payload.designId, payload.operationId]), cancellation = placementCancellations.get(operationKey) || 0;
  return ready.then(async () => {
    const dedicated = type === 'placement' ? await preparePlacement() : null;
    if (type === 'placement' && cancellation !== (placementCancellations.get(operationKey) || 0)) return {type, id, ...payload, state: undefined, result: null, stale: true, cancelled: true};
    return new Promise((resolve, reject) => {
      waiting.set(id, {resolve, reject});
      try {
        if (dedicated) { placementWaiting.add(id); dedicated.postMessage({...payload, type, id}, transfer || []); }
        else post({...payload, type, id}, transfer);
      } catch (error) { waiting.delete(id); placementWaiting.delete(id); reject(error); }
    });
  });
}
return {start, post, request, preparePlacement, ready, on(type, fn) { handlers[type] = fn; }, get mode() { return mode; }};
})();
