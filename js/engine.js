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
   YardWire — what the engine sends the editor, less what the editor already holds
   (2026-12-28, user「パーツ1つ設置したり設定弄る度に3〜5秒くらい固まるのはなぜ？」, docs/editor-freeze-2026-12-28.md).
   One gun on an Imperial brought about 145 MB back to the interface thread, nearly all of it what the editor had
   already: reading it stopped the screen. The encoder (Worker) cuts an answer into pieces of a few kB or more, names
   each by its content and sends a piece only once; the decoder (editor) puts the same object in its place again, so an
   unchanged mesh, face or cache keeps its identity and is neither read, adopted nor uploaded a second time.
   The answer the editor's code sees is the one that was sent before, value for value.
   ============================================================ */
const YardWire = (() => {
'use strict';
const PIECE = 2048, KEEP = 10;/* bytes from which a piece stands alone; how many answers a piece may go unused before both sides let it go */
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
const isMap = v => Object.prototype.toString.call(v) === '[object Map]', isSet = v => Object.prototype.toString.call(v) === '[object Set]';
// A 64-bit content name in two lanes (h1, h2).
function encoder() {
  const names = new Map(), epoch = Math.random().toString(36).slice(2) + Date.now().toString(36), texts = new Map();
  let nextId = 1, turn = 0, h1 = 0, h2 = 0;
  const mix = x => { h1 = Math.imul(h1 ^ x, 0x9E3779B1); h1 ^= h1 >>> 15; h2 = Math.imul(h2 + x | 0, 0x85EBCA6B) ^ h1; h2 = h2 << 13 | h2 >>> 19; };
  const text = s => { for (let i = 0; i < s.length; i++) mix(s.charCodeAt(i)); mix(s.length); };
  const word = s => { let t = texts.get(s); if (!t) { const a = h1, b = h2; h1 = 0x1234567; h2 = 0x89ABCDE; text(s); t = [h1, h2]; h1 = a; h2 = b; if (texts.size > 20000) texts.clear(); texts.set(s, t); } mix(t[0]); mix(t[1]); };
  const nameOf = (a, b) => (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
  // body: a plain object whose fields are replaced. Returns {body, wire, transfer}. `refs` marks ({$r}) are listed so the editor points them at its own items without searching for them.
  function encode(body, transfer = []) {
    turn++;
    const info = new Map(), fresh = [], slots = [], marks = [], used = new Set(), moving = new Set(transfer), stay = [];
    // --- first walk: names and sizes, from the leaves up. shared: met more than once, so a piece of its own whatever its size
    const seen = new Set(), shared = new Set(), open = new Set();
    const scan = v => { if (v === null || typeof v !== 'object') return; if (seen.has(v)) { if (open.has(v)) throw new Error('cycle'); shared.add(v); return; } seen.add(v); if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return; open.add(v); if (Array.isArray(v)) for (let i = 0; i < v.length; i++) scan(v[i]); else if (isMap(v)) for (const [k, x] of v) { scan(k); scan(x); } else if (isSet(v)) for (const x of v) scan(x); else for (const k of Object.keys(v)) scan(v[k]); open.delete(v); };
    scan(body);
    const measure = v => {// → bytes left in the parent; mixes v into the running name
      switch (typeof v) {
        case 'number': f64[0] = v; mix(u32[0]); mix(u32[1]); return 9;
        case 'string': if (v.length >= PIECE) { let r = info.get(v); if (!r) { const a = h1, b = h2; h1 = 0x51; h2 = 0x52; text(v); info.set(v, r = {name: 's' + nameOf(h1, h2), a: h1, b: h2, bytes: v.length}); h1 = a; h2 = b; } mix(r.a); mix(r.b); return 8; } mix(0x73); if (v.length < 40) word(v); else text(v); return v.length + 3;
        case 'boolean': mix(v ? 0x74 : 0x66); return 1;
        case 'undefined': mix(0x75); return 1;
        case 'object': break;
        default: throw new Error('not sendable: ' + typeof v);
      }
      if (v === null) { mix(0x6e); return 1; }
      let r = info.get(v); if (r) { mix(r.a); mix(r.b); return r.piece ? 8 : r.bytes; }
      const a = h1, b = h2; h1 = 0x2B; h2 = 0x7D; let n = 8, ref = false;
      if (ArrayBuffer.isView(v)) {
        word(v.constructor.name); mix(v.length); n = v.byteLength;
        if (v.byteOffset % 4 === 0) { const w = new Uint32Array(v.buffer, v.byteOffset, v.byteLength >> 2); for (let i = 0; i < w.length; i++) mix(w[i]); for (let i = w.length * 4; i < v.byteLength; i++) mix(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)[i]); }
        else { const w = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); for (let i = 0; i < w.length; i++) mix(w[i]); }
      } else if (v instanceof ArrayBuffer) { mix(0x42); const w = new Uint8Array(v); n = w.length; for (let i = 0; i < w.length; i++) mix(w[i]); }
      else if (Array.isArray(v)) { mix(0x5b); mix(v.length); const keys = Object.keys(v).length; if (keys !== v.length) { mix(0x5c); for (const k of Object.keys(v)) { word(k); n += measure(v[k]); } } else for (let i = 0; i < v.length; i++) n += measure(v[i]); }
      else if (isMap(v)) { mix(0x4d); for (const [k, x] of v) { n += measure(k); n += measure(x); } }
      else if (isSet(v)) { mix(0x53); for (const x of v) n += measure(x); }
      else { const p = Object.getPrototypeOf(v), tag = Object.prototype.toString.call(v); if (tag !== '[object Object]') throw new Error('not cut: ' + tag); void p; mix(0x7b); if (v.$r) ref = true; for (const k of Object.keys(v)) { word(k); n += k.length + 2 + measure(v[k]); } }
      r = {a: h1, b: h2, bytes: n, ref, piece: v !== body && !ref && (n >= PIECE || shared.has(v) && n > 64)}; if (r.piece) r.name = nameOf(h1, h2) + ':' + n; info.set(v, r); h1 = a; h2 = b; mix(r.a); mix(r.b); return r.piece ? 8 : n;
    };
    measure(body);
    // --- second walk: the pieces the editor has not got, each before what it is part of; and the answer itself with the pieces left out
    const placed = new Map(); let bytes = 0;
    const put = (v, into, key) => {
      if (typeof v === 'string' ? v.length >= PIECE : v !== null && typeof v === 'object') {
        const r = info.get(v);
        if (typeof v === 'string' || r.piece) {
          let e = names.get(r.name); const first = !e; if (first) names.set(r.name, e = {id: nextId++, turn: 0, inner: []});
          if (e.turn !== turn) { e.turn = turn; used.add(e.id); if (first) { const own = {slots: [], marks: []}; stay.push(own, e); const value = copy(v); stay.length -= 2; fresh.push([e.id, value, own.slots, own.marks]); bytes += r.bytes; } else for (const q of e.inner) touch(q); }
          const own = stay.length ? stay[stay.length - 2] : null; (own ? own.slots : slots).push(into, key, e.id); if (own) stay[stay.length - 1].inner.push(r.name); return undefined;
        }
        if (r.ref) { const m = {$r: v.$r, ...(v.id !== undefined ? {id: v.id} : {})}, own = stay.length ? stay[stay.length - 2] : null; if (into) (own ? own.marks : marks).push(into, key, m.$r, m.id); return m; }
        let c = placed.get(v); if (c && !stay.length) return c; c = copy(v); if (!stay.length) placed.set(v, c); return c;
      }
      return v;
    };
    const touch = name => { const e = names.get(name); if (!e || e.turn === turn) return; e.turn = turn; used.add(e.id); for (const q of e.inner) touch(q); };
    const copy = v => {
      if (typeof v === 'string') return v;
      if (ArrayBuffer.isView(v)) { if (moving.has(v.buffer)) { sendBuffers.push(v.buffer); return v; } return v.byteLength === v.buffer.byteLength ? v : v.slice(); }
      if (v instanceof ArrayBuffer) return v;
      if (Array.isArray(v)) { const o = new Array(v.length); for (const k of Object.keys(v)) o[k] = put(v[k], o, k); return o; }
      if (isMap(v)) { const o = new Map(); for (const [k, x] of v) { if (k !== null && typeof k === 'object' || typeof k === 'string' && k.length >= PIECE) { o.set(plain(k), null); throw new Error('a Map with large keys'); } o.set(k, null); const q = put(x, o, k); o.set(k, q); } return o; }
      if (isSet(v)) return new Set([...v].map(plain));
      const o = {}; for (const k of Object.keys(v)) o[k] = put(v[k], o, k); return o;
    };
    const plain = x => { if (x !== null && typeof x === 'object') throw new Error('a Set or key of objects'); return x; };
    const sendBuffers = [], out = {}; for (const k of Object.keys(body)) out[k] = put(body[k], out, k);
    const drop = []; for (const [n, e] of names) if (turn - e.turn > KEEP) { names.delete(n); drop.push(e.id); }
    return {body: out, wire: {epoch, turn, bytes/* of the pieces that go with it */, fresh, slots, marks, used: [...used], drop}, transfer: [...new Set(sendBuffers)]};
  }
  return {encode, reset() { names.clear(); }, get size() { return names.size; }};
}
function decoder() {
  let epoch = null, store = new Map();
  const set = (into, key, v) => { if (isMap(into)) into.set(key, v); else into[key] = v; };
  function decode(msg) {
    const w = msg.$wire; if (!w) return msg; delete msg.$wire;
    if (w.epoch !== epoch) { epoch = w.epoch; store = new Map(); }
    const get = id => { const e = store.get(id); if (!e) throw new Error('a piece of the engine\'s answer is missing'); return e.value; };
    for (const [id, value, slots, marks] of w.fresh) { for (let i = 0; i < slots.length; i += 3) set(slots[i], slots[i + 1], get(slots[i + 2])); store.set(id, {value, marks: marks.length ? marks : null}); }
    for (let i = 0; i < w.slots.length; i += 3) set(w.slots[i], w.slots[i + 1], get(w.slots[i + 2]));
    const marks = w.marks.length ? [w.marks] : []; for (const id of w.used) { const m = store.get(id)?.marks; if (m) marks.push(m); }
    for (const id of w.drop) store.delete(id);
    // the places that name an item of the ship ({$r}): pointed at the editor's own items when the answer is adopted (relink)
    msg.$marks = marks; msg.$bytes = w.bytes;
    return msg;
  }
  return {decode, get size() { return store.size; }};
}
// Points the marked places at the ship's own items. find(list, id) gives the item, or null.
function relink(marks, find) { for (const m of marks) for (let i = 0; i < m.length; i += 4) { const v = find(m[i + 2], m[i + 3]); if (isMap(m[i])) m[i].set(m[i + 1], v); else m[i][m[i + 1]] = v; } }
return {encoder, decoder, relink};
})();

const YardEngine = (() => {
'use strict';
const C = Core, G = Gfx;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

let post = () => {};
// 2026-12-28: an answer to an edit goes out less what the editor already holds (YardWire), when the editor asked for that (view.wire: a Worker's answers; the inline engine and the tests get them whole).
let wire = null;
function postEdit(msg, transfer = []) {
  if (view.wire && !inlineHost) try {
    wire ||= YardWire.encoder(); const {type, ...body} = msg, cut = wire.encode(body, transfer);
    post(Object.assign(cut.body/* the very object its places are listed for */, {type, $wire: cut.wire}), cut.transfer); return;
  } catch (e) { wire = null;/* the editor starts a new store with the next encoder's epoch */ console.warn('engine answer sent whole:', e?.message); }
  post(msg, transfer);
}
let shipGen = 0, lastStats = null, shippedStats = null/* 2026-12-30 {f, gen}: the figures that ship with the bundled design just opened, posted before the Worker's own */; // v13 LOAD the editor's latest figures, for a trial flight of the same design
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
  if (!matches.length) return {failure: {ok: false, code: 'surface-missing', error: '選んだ部品には、この位置に取り付けられる面がありません。別の面を選んでください'}};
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
const RADIAL_CACHE_MAX = 24, radialCache = new Map(), RADIAL_SKIP = /^(gen|shield|hyper|hangar|hatchOpen|hatchRay|trialTarget)$|^(turMin|gunFar|gunMin)/;
// (every solid mesh of the model: hull, structures and plates, engines and nozzles, fittings, turrets; not the interior
// machinery drawn in cutaways, the open hatches, the trial's target marker or the coarse meshes that guns got on 2026-12-30: the map is the one it was)
const radialMeshes = geometry => Object.keys(geometry.meshes).filter(name => !RADIAL_SKIP.test(name));
const RADIAL_STRETCH = 3 * 1000000;/* points: 1,000,000 triangles, 36 MB; a ship with fewer is one stretch, as before (the largest of the bundled ones, the Secutor, has 970,000) */
function geometryRadial(geometry, len) {
  if (!geometry?.meshes || typeof C.hullRadialMap !== 'function') return null;
  const names = radialMeshes(geometry); let n = 0; for (const name of names) { const g = geometry.meshes[name]?.geo; if (g?.pos && g?.idx) n += (g.ni ?? g.idx.length); }
  if (!n) return null;
  // Stretch by stretch: the triangles of a thousand standing guns are 100 MB when they all lie side by side.
  const T = new Float32Array(Math.min(n, RADIAL_STRETCH) * 3), walk = part => { let k = 0;
  for (const name of names) { const g = G.standingGeo(geometry.meshes[name])/* a gun that shares its shape: its points where it stands */; if (!g?.pos || !g?.idx) continue; const ni = g.ni ?? g.idx.length; for (let i = 0; i < ni; i++) { const v = g.idx[i] * 3; T[k++] = g.pos[v]; T[k++] = g.pos[v + 1]; T[k++] = g.pos[v + 2]; if (k === T.length) { part(T); k = 0; } } }
  if (k) part(T.subarray(0, k)); };
  try { return C.hullRadialMap(walk, geometry.center || [0, 0, 0], len); } catch (e) { return null; }
}
// 2026-12-28 (docs/kept-hit-maps-2026-12-28.md) The map goes with the model it was made from: kept on the device beside it (a record of its own, 'h|' and the model's id, known by the same design), so that the
// next visit reads it. It was worked out again in every session, about 0.5 s a class, before a battle could begin.
// 2026-12-30 A model that is made here has its map within it (builtModels: from all of its points, before some go), and that one is taken; this is for a model that came without one.
async function keptRadial(gid, identity, geometry, len, keep, shape = null) {
  const id = 'h|' + gid, design = designHash(identity), kept = shape ? await shapeGet(shape.key, shape.kind + 'h') : await diskGet(id);
  if (kept?.design === design && kept.len === (len ?? null) && kept.map) return kept.map;
  const map = geometryRadial(geometry, len);
  if (map && keep) await (shape ? shapePut(shape.key, shape.kind + 'h', {design, len: len ?? null, map}) : diskPut({id, design, len: len ?? null, map}));
  return map;
}
function geoOut(g, transfer) {
  if (!g) return null;
  // 2026-12-30 (docs/memory-2026-12-30.md) A mesh without a face takes no points along (the machinery that another mesh draws left up to 28,000 of them), and the faces of a mesh that is not too large go in 16 bits.
  const n = g.ni ? g.n : 0, o = {n, ni: g.ni, pos: g.pos.slice(0, n * 3), nor: g.nor.slice(0, n * 3), uv: g.uv.slice(0, n * 2), col: g.col.slice(0, n * 4), idx: n < 65535/* 2026-12-30 16 bits a corner are enough (Gfx.upload) */ ? new Uint16Array(g.idx.subarray(0, g.ni)) : g.idx.slice(0, g.ni)};
  const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  for(let i=0;i<o.n*3;i+=3)for(let a=0;a<3;a++){const v=o.pos[i+a];if(v<bounds[a])bounds[a]=v;if(v>bounds[a+3])bounds[a+3]=v;}
  o.bounds=o.n?bounds:null;o.boundsVertexCount=o.n;if(g.shape)o.shape=g.shape;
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
    if (key === 'geoFlat' || !options?.whole && (key === 'exposedTriangles' || key === 'platedTriangles')/* #208 the page needs the plating's area alone */) return undefined;
    if (options?.authoring && key === '_lockedCache') return undefined;
    if (v === null || typeof v !== 'object') return typeof v === 'function' ? undefined : v;
    // Native compartment caches can refer back to the common simulation view.
    // On the editor side that reference must resolve to the source design.
    if (!options?.runtime && v._surfaceSource === s) return {$r: 'ship'};
    const r = refs.get(v); if (r) return r;
    let o = memo.get(v); if (o) return o;
    if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return v;
    if (options?.authoring && key === '_cache') {
      o = {key: v.key, sec: new Map(), geo: null, hf: null, hfKey: ''}; memo.set(v, o);
      o.geo = conv(v.geo);
      return o;
    }
    if (v instanceof Map) { o = new Map(); memo.set(v, o); if (key === 'sec') return o; for (const [k, x] of v) o.set(options?.runtime ? conv(k) : k, conv(x)); return o; }
    if (v instanceof Set) { o = new Set(); memo.set(v, o); for (const x of v) o.add(conv(x)); return o; }
    if (Array.isArray(v)) { o = new Array(v.length); memo.set(v, o); for (let i = 0; i < v.length; i++) o[i] = conv(v[i]); return o; }
    o = {}; memo.set(v, o);
    for (const k of Object.keys(v)) { const x = v[k]; if (typeof x === 'function' || k === '_lockedCache'/* 2026-12-28 a hull's cache is locked while this runs (withDesignHeld), never on the page */) continue; o[k] = conv(x, k); }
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

// 2026-12-30 (docs/handover-pieces-2026-12-30.md) The same caches, all of them, for the Worker that takes the ship over: in pieces of some HAND_PIECE bytes, each made only when the one before it is written down, so that there is never a second copy of the
// whole. What stands in several places goes over once: everything is numbered in the order it is met, by the one who writes (ownPieces) and by the one who reads (ownTaken) alike, and {$o} names the number. A list of HAND_LIST entries or more is only
// named where it stands ({$q}: its number is the next one) and its entries follow later, so that one list may lie in several pieces; {$n}: a long list of plain numbers.
const HAND_PIECE = 8e6, HAND_LIST = 256;
function* ownPieces(s, more = {}/* beside what the ship has of its own */) {
  const refs = new Map([[s, {$r: 'ship'}]]), met = Array.from({length: 17}, () => new Map())/* one table of a million entries doubles its room as it grows */, later = [];
  for (const l of ['parts', 'fits', 'hatches']) for (const it of s[l]) refs.set(it, {$r: l, id: it.id});
  let count = 0, room = 0, piece = [], run = null;
  const conv = (v, key) => {
    if (key === 'geoFlat') return undefined;
    if (v === null || typeof v !== 'object') { room += typeof v === 'string' ? 6 + v.length : 9; return typeof v === 'function' ? undefined : v; }
    const r = refs.get(v); if (r) return r;
    const list = Array.isArray(v), table = met[list && typeof v[0] === 'number' ? Math.abs(v[0] * 1000) & 15 : 16], n = table.get(v); if (n !== undefined) return {$o: n};
    table.set(v, count++); room += 9;
    if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) { room += v.byteLength; return v; }
    if (v instanceof Map && key === 'sec') return new Map();
    const size = list ? v.length : v instanceof Map || v instanceof Set ? v.size : 0;
    if (size >= HAND_LIST) {
      if (list && v.every(x => typeof x === 'number')) { room += size * 8; return {$n: Float64Array.from(v)}; }
      later.push([count - 1, v]); return {$q: list ? 'a' : v instanceof Map ? 'm' : 's'};
    }
    if (list) { const o = new Array(size); for (let i = 0; i < size; i++) o[i] = conv(v[i]); return o; }
    if (v instanceof Map) { const o = new Map(); for (const [k, x] of v) { const a = conv(k); o.set(a, conv(x)); } return o; }
    if (v instanceof Set) { const o = new Set(); for (const x of v) o.add(conv(x)); return o; }
    const o = {}; for (const k of Object.keys(v)) { const x = v[k]; if (typeof x === 'function' || k === '_lockedCache') continue; room += 5; o[k] = conv(x, k); } return o;
  };
  const begin = at => { piece.push(run = {at, list: []}); };
  function* full() { if (room < HAND_PIECE) return; const out = piece, at = run.at; piece = []; room = 0; run = null; yield out; begin(at); }
  begin('ship'); for (const o of [s, more]) for (const k of Object.keys(o)) if (o === more || k[0] === '_' && !SHIP_SKIP.has(k)) { run.list.push(k, conv(o[k], k)); yield* full(); }
  for (const l of ['parts', 'fits', 'hatches']) { begin(l); for (const it of s[l]) { let o = null; for (const k of Object.keys(it)) if (k[0] === '_') (o || (o = {}))[k] = conv(it[k], k); if (o) { run.list.push(it.id, o); yield* full(); } } }
  for (let i = 0; i < later.length; i++) {
    const [n, v] = later[i]; later[i] = null; begin(n);
    if (v instanceof Map) for (const [k, x] of v) { const a = conv(k); run.list.push(a, conv(x)); yield* full(); } else for (const x of v) { run.list.push(conv(x)); yield* full(); }
  }
  yield piece;
}
// The other end of it: a function to be given the pieces one after the other, in their order; s is the ship as its text gives it.
function ownTaken(s) {
  const ids = Object.fromEntries(['parts', 'fits', 'hatches'].map(k => [k, new Map((s[k] || []).map(p => [p.id, p]))])), all = [];
  const fix = v => {
    if (!v || typeof v !== 'object') return v;
    if (v.$r) return v.$r === 'ship' ? s : ids[v.$r]?.get(v.id) || null;
    if (v.$o !== undefined) return all[v.$o];
    if (v.$n) { const o = Array.from(v.$n); all.push(o); return o; }
    if (v.$q) { const o = v.$q === 'a' ? [] : v.$q === 'm' ? new Map() : new Set(); all.push(o); return o; }
    all.push(v); if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return v;
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const x = v[i]; if (x && typeof x === 'object') v[i] = fix(x); } return v; }
    const kind = Object.prototype.toString.call(v);
    if (kind === '[object Map]') { const entries = [...v]; v.clear(); for (const [k, x] of entries) { const a = fix(k); v.set(a, fix(x)); } }
    else if (kind === '[object Set]') { const values = [...v]; v.clear(); for (const x of values) v.add(fix(x)); }
    else for (const k of Object.keys(v)) { const x = v[k]; if (x && typeof x === 'object') v[k] = fix(x); }
    return v;
  };
  return piece => {
    for (const {at, list} of piece) {
      if (at === 'ship') for (let i = 0; i < list.length; i += 2) s[list[i]] = fix(list[i + 1]);
      else if (ids[at]) for (let i = 0; i < list.length; i += 2) { const p = ids[at].get(list[i]) || {}, o = list[i + 1]; for (const k of Object.keys(o)) p[k] = fix(o[k]); }
      else { const o = all[at]; if (Array.isArray(o)) for (const x of list) o.push(fix(x)); else if (o instanceof Map) for (let i = 0; i < list.length; i += 2) { const a = fix(list[i]); o.set(a, fix(list[i + 1])); } else for (const x of list) o.add(fix(x)); }
    }
  };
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
  postEdit({type: 'authoringGeometry', gen: job.gen, ...(view.wire && !inlineHost ? {} : {sourceState: job.state})/* 2026-12-28 the editor kept what it sent */, caches, prepareMs: now() - started});
  return true;
}

// ---------- mesh pipeline (mirrors the editor's former render loop) ----------
function meshPartsRanged(s, opt) {
  const m = G.meshParts(s, opt);
  return m;
}
// In steps (2026-12-28): between two groups of meshes an edit that waits is let in and drops the rest (handleUpdate).
const FITS_MOST = 250;/* ★ guns beyond which a phone does not keep the shape of each (as DRAFT_GUNS, js/app.js) */
function* geometryPass(job, flags) {
  G.keepFits(!(job.apart && ship.fits.length > FITS_MOST));
  const transfer = [], geos = {}, out = {type: 'geometry', gen: job.gen, geos, transfer};
  const t0 = now();
  if (flags.hull) {
    C.hullGeo(ship);
    const hullSurfaces=(ship.surfaces?.patches||[]).filter(p=>p.id.startsWith('hull:')).map(p=>[p.id,p.functionMode]);
    const key = (ship._cache && ship._cache.key) + JSON.stringify([ship.hullSkin || null, ship.paint || null, ship.detail ?? 1,hullSurfaces,ship.surfaces?.partitions||null]);
    if (key !== hullKey) { geos.hull = geoOut(G.meshHull(ship), transfer); geos.refHull = geoOut(G.meshReferenceHull(ship), transfer); hullKey = key; }
    out.dims = [ship.hull.L, ship.hull.W, ship.hull.H];
    yield;
  }
  if (flags.parts) {
    const m = meshPartsRanged(ship, {coded: !!view.coded, info: lastInfo});
    for (const k of Object.keys(m.g)) geos[k] = geoOut(m.g[k], transfer);
    out.glow = m.glow; out.ranges = m.ranges || null;
    yield;
    out.bounds = G.shipBounds(ship); out.grid = linesOut(G.gridLines(ship, out.bounds), transfer);
    lastOverlap = overlapSig(lastInfo);
    yield;
  }
  if (flags.hatches) { const h = C.withDesignHeld(ship, () => G.meshHatches(ship)); geos.hatchOpen = geoOut(h.open, transfer); geos.hatchRay = geoOut(h.ray, transfer); geos.refHatches = geoOut(G.meshReferenceHatches(ship), transfer); yield; }
  // 2026-11-22 Painted shapes and emblems lie on the hull and structures: rebuilt with them or on their own edit.
  if (flags.decals || flags.hull || flags.parts) geos.decals = geoOut(G.meshDecals(ship), transfer);
  if (flags.fits) { const fr = {}, m = view.guns === undefined ? {fits: G.meshFits(ship, null, fr)} : G.fitMeshes(ship, fr, view.guns)/* 2026-12-30 the guns of one type share its shape (docs/memory-2026-12-30.md) */; geos.fits = geoOut(m.fits, transfer); if (m.guns) { geos.fitGuns = m.guns; for (const k of ['pos', 'nor', 'uv', 'col', 'idx']) transfer.push(m.guns[k].buffer); } geos.refFits = geoOut(G.meshReferenceFits(ship, fr), transfer); out.fitRanges = fr; yield; }
  if (flags.hull || flags.parts || flags.fits) out.districts = G.districtsOf(ship); if (out.districts) out.districts.report = C.districtReport(ship)/* the edit screen's list */;/* 2026-12-27 the districts of a great hull, null without any */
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
// 2026-12-28: what the engine made of the design it was sent: only the items it changed, so the editor neither reads nor compares the whole design for every answer.
function sentState(state) { const s = JSON.parse(state), text = l => new Map((s[l] || []).map(p => [p.id, JSON.stringify(p)])); return {parts: text('parts'), fits: text('fits'), hatches: text('hatches'), order: ['parts', 'fits', 'hatches'].map(l => (s[l] || []).map(p => p.id).join()), surfaces: JSON.stringify(s.surfaces), nextId: s.nextId, deckCuts: C.heightCuts(s).map(n => n.at).join()}; }
function statePatch(sent) {
  const out = {nextId: ship.nextId};
  ['parts', 'fits', 'hatches'].forEach((l, i) => { const list = ship[l] || [], ids = list.map(p => p.id), changed = []; for (const p of list) { const t = C.publicJSON(p); if (sent[l].get(p.id) !== t) changed.push(JSON.parse(t)); } if (changed.length || ids.join() !== sent.order[i]) out[l] = {ids, changed}; });
  if (Object.hasOwn(ship, 'surfaces')) { const t = C.publicJSON(ship.surfaces); if (t !== sent.surfaces) out.surfaces = JSON.parse(t); }
  { const at = C.heightCuts(ship).map(n => n.at); if (at.join() !== sent.deckCuts) out.deckCuts = at; }
  return out;
}
function applyState(job) {
  if (job.view?.wire && !inlineHost) job.sent = sentState(job.state);
  shipGen++;
  if (job.reset || !ship) {
    if (!(ship && C.publicJSON(ship) === job.state)) { ship = retiredOut(JSON.parse(job.state)); hullKey = ''; authoringKey = null; lastInfo = null; lastOverlap = ''; settledState = null; }
  } else { C.patchShip(ship, retiredOut(JSON.parse(job.state))); settledState = null; }
  if (job.kept) { hullKey = ''; if (job.info) lastInfo = job.info; }/* 2026-12-28 元に戻す put earlier meshes and figures on the screen: the hull is sent again, and the overlaps are that design's */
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
  const timed = async fn => { const t = now(), r = await fn(); syncMs += now() - t; return r; }, rooms = () => inSteps(C.syncCompartmentsWork(ship), EDIT_WAITS, true);
  if (sync && !settled && !await timed(rooms)) { supersede(job); return null; }
  // A newer edit can arrive between the compartments and the mounts: stop here for it.
  if (mount && !settled) {
    if (sync && !settled) { await phaseYield(); if (supersede(job)) return null; }
    if (!await timed(() => { C.remount(ship, {keepFitPose: true}); return rooms(); })) { supersede(job); return null; }
  }
  return {flags, syncMs, touched: sync || mount};
}
function finishGeometry(job, out, options) {
  // Build the ray-cast hierarchy here so the editor never has to.
  try { C.rayEnv(ship, [ship.hull.L / 2, 1e7, 0], [0, -1, 0]); } catch (e) { /* empty hull */ }
  const t0 = now();
  if (view.wire && !inlineHost && job.sent) out.patch = statePatch(job.sent); else out.state = C.publicJSON(ship);
  if(ship.surfaces&&!options?.deferSurfaces&&!out.patch/* the editor's code reads no surfaceReport */)out.surfaceReport=surfaceReportOut(C.surfaceReport(ship));
  out.caches = C.withDesignHeld(ship, () => packCaches(ship, options));
  authoringKey = authoringGeometryKey(ship);
  out.packMs = now() - t0;
}

// 2026-11-12 One edit runs in phases (placement resolution, structures, compartments, mounts, meshes,
// surfaces, statistics). Between phases the engine yields so a newer edit can be received; a
// superseded edit stops at the next boundary, hands its dirty flags to the newer one and posts
// nothing more for its generation. `abandoned` records where (tests and diagnostics).
const abandoned = [];
function phaseYield() { return new Promise(resolve => setTimeout(resolve, 0)); }
// 2026-12-28 (user「前の計算を終えてから次にではなく直接今の状態を計算するようにして」): long work in steps (Core.steppedWork). Every STEP_MS the messages that wait are let in, and an edit among them drops the
// rest: null. What was kept with the design along the way (zones, solids, sections) serves the next pass. done: the answer of work that has none.
const SOLID_ROOM = 64e6;/* ★ bytes: beyond it the solids' library gives its memory back in the middle of the work as well (144 MB in the figures of a ship of 952 guns, docs/great-guns-2-2026-12-30.md) */
const STEP_MS = 25, EDIT_WAITS = () => queue.some(j => j.type === 'update');
// A placement that is being tried waits for its own check alone, not for the figures of the design before it: it works on a copy of its own (placementCandidate).
async function placementsFirst() {
  for (let i; (i = queue.findIndex(isPlacementJob)) >= 0;) await runJob(queue.splice(i, 1)[0], job => job.type === 'placement' ? handlePlacement(job) : handleTrenchArmament(job));
}
async function runJob(job, run) {
  try { await run(job); } catch (e) {
    post({type: 'error', job: job.type, id: job.id, gen: job.gen, message: String(e && e.message || e), stack: String(e && e.stack || ''), ...(e?.code ? {code: e.code} : {})});
  }
}
// 2026-12-31 (user「ベラトールは開けたが計算が終わらない」, docs/calculation-stops-2026-12-31.md) A long piece of work tells the page that it still goes on, so that the page can say when it does not (engineStatus). Only a Worker whose page asks for answers in pieces, as the game does.
const SIGN_MS = 2000; let signAt = 0;
function sign() { if (!view?.wire || inlineHost || now() - signAt < SIGN_MS) return; signAt = now(); post({type: 'beat', gen: stateGen}); }
async function inSteps(steps, stop, done) {
  const work = C.steppedWork(steps); let began = now(), step;
  while (!(step = work.next()).done) if (now() - began > STEP_MS) { sign(); C.solidRest?.(SOLID_ROOM); await phaseYield(); if (!stop()) await placementsFirst(); if (stop()) { work.stop(); return null; } began = now(); }
  return step.value ?? done;
}
function abandonedAt(job, phase) { abandoned.push({gen: job.gen, phase}); if (abandoned.length > 32) abandoned.shift(); }
function supersede(job, phase = 'derive') {
  const next = queue.find(j => j.type === 'update');
  if (!next) return false;
  next.what = Array.from(new Set([...(job.reset ? ['all'] : job.what || []), ...(next.what || [])]));
  abandonedAt(job, phase);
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
  postEdit({type: 'structureGeometry', gen: job.gen, designId: job.designId, geos, ranges: m.ranges, groups: m.groups, meshMs: now() - t0}, transfer);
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

// 2026-12-24 #205: the skin's plating for the see-through view (Core.armorShellWork, Gfx.meshArmorPlates), after the survey of the faces and before the figures, only while that view is on (view.plates).
// Up to 10 s for a new Lucrehulk, so it goes in steps and a newer edit stops it; the bodies that are done are kept. An edit that changes no plate is answered with `same`.
let platesOut = null, stateGen = null, stateDesign = null;
async function platesPass() {
  try { await platesMake(); } catch (e) { platesOut = null; post({type: 'hullPlates', gen: stateGen, error: String(e?.stack || e)}); }/* a picture only: the figures go on without it */
}
async function platesMake() {
  const t0 = now(), work = C.armorShellWork(ship); let began = t0, step;
  while (!(step = work.next()).done) if (now() - began > 30) { await phaseYield(); if (queue.some(j => j.type === 'update')) return; began = now(); }
  const bodies = step.value;
  if (platesOut?.ship === ship && platesOut.bodies.length === bodies.length && bodies.every((b, i) => b === platesOut.bodies[i])) { post({type: 'hullPlates', gen: stateGen, same: true}); return; }
  const transfer = [], m = G.meshArmorPlates(bodies);
  const sides = bodies.flatMap(b => b.outer || []), outer = new Float32Array(sides.reduce((n, T) => n + T.length, 0)); let at = 0; for (const T of sides) { outer.set(T, at); at += T.length; }/* the skin over the plates, for the zones' picture: never drawn */
  transfer.push(outer.buffer); post({type: 'hullPlates', gen: stateGen, geo: geoOut(m.mesh, transfer), lines: linesOut(m.lines, transfer), ranges: m.ranges, outer, platesMs: now() - t0}, transfer);
  platesOut = {ship, bodies};
}

// 2026-12-30 (user「先に置いて計算はバックグランドで動かすようにして」, docs/example-figures-first-2026-12-30.md) A bundled ship opened in the editor and not touched yet: its shipped figures go to the page as soon as its shape is there
// (early), and are worked out behind them as before, which also brings the tables of the zones and decks. An edit made meanwhile goes the usual way.
let openedExample = null;// {key, state, figures}: the example handleBuild gave last, until the page sends it back
function openedFigures(job) {
  const o = openedExample; openedExample = null;
  return o && job.reset && job.stats !== false && job.state === o.state ? o.figures : null;
}
// 2026-12-31 (docs/calculation-stops-2026-12-31.md) The figures of a design that took long are kept on the device, with all that goes with them, by what the design is: opened again as it was, it has them with its shape and nothing is worked out again, until it is edited.
// Kept under what was sent and under what the design is once its figures are settled, which is what is saved. Only for this version of the game (DISK), and among its records: the oldest go first.
const OWN_MS = 3000;/* ★ of work, from which on they are worth keeping */
function ownPrint(s) {
  const sorted = v => { if (Array.isArray(v)) return v.map(sorted); if (!v || typeof v !== 'object') return v; const o = {}; for (const k of Object.keys(v).sort()) o[k] = sorted(v[k]); return o; };
  const {nextId, saveId, ...design} = JSON.parse(JSON.stringify(C.serialize(JSON.parse(C.publicJSON(s)))))/* as a file holds it: which body a part stands on is found anew at each opening (forgetPlacementBody) */; for (const f of design.fits || []) if (f.float === false) delete f.float;
  const t = JSON.stringify(sorted(design)); let a = 2166136261, b = 5381; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) + c | 0; }
  return 'f:' + (a >>> 0).toString(36) + (b >>> 0).toString(36) + ':' + t.length;
}
async function ownFigures(job) {
  if (!job.reset || job.stats === false || inlineHost || C.solidFault() || DISK.off) return null; const id = job.own = ownPrint(ship), rec = await diskGet(id); return rec?.figures ? {...rec.figures, own: true} : null;
}
function ownKeep(job, msg) {
  if (DISK.off || inlineHost || msg.provisional || !(msg.statsMs > OWN_MS) || C.solidFault()) return; const {stats, armoredRecord, profile, placementDraftStatus, statsMs, deckHeatM3, interior} = msg, id = ownPrint(C.deserialize(JSON.parse(JSON.stringify(C.serialize(JSON.parse(C.publicJSON(ship)))))))/* as it is when it has been saved and is opened again: what is found anew at each opening (where a gun stands on its body and the like) is not in it */;
  diskPutMany([{id, figures: {displayStats: stats, armoredRecord, profile, placementDraftStatus, statsMs, deckHeatM3, interior, info: lastInfo}}, ...(job.own && job.own !== id ? [{id: job.own, alias: id}] : [])]).catch(() => {});
}
function ownPost(job, f) {
  if (f.deckHeatM3 > 0) ship.deckHeatM3 = f.deckHeatM3; else delete ship.deckHeatM3;
  lastStats = {S: null, displayStats: f.displayStats, profile: f.profile, gen: shipGen, own: job.gen};
  postEdit({type: 'stats', gen: job.gen, stats: f.displayStats, armoredRecord: f.armoredRecord, profile: f.profile, provisional: false, placementDraftStatus: f.placementDraftStatus, statsMs: f.statsMs, kept: true, deckHeatM3: f.deckHeatM3, interior: f.interior});
}

async function handleUpdate(job) {
  const t0 = now(), shipped = openedFigures(job); if (passOwed?.next === 'skin' || passOwed?.next === 'shapes') job.what = [...new Set(['all', ...(job.what || [])])];/* the shapes of the design that was opened were not sent yet */ figuresOwed = passOwed = null; apartFrom = 0;
  applyState(job); stateGen = job.gen; if (job.reset || job.designId !== stateDesign/* undo to another design: the page has let its plates go */) platesOut = null; stateDesign = job.designId; const own = await ownFigures(job); if (own && supersede(job)) return;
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
  await latePasses(job, job.apart && job.apart !== 'figures'/* an edit: only its figures wait for another Worker */ ? 'skin' : 'shapes', t0, {d, f: own || shipped});
}
// 2026-12-30 (docs/open-memory-2026-12-30.md) job.apart (a phone opens a design): to settle a great ship's rooms and mounts, its shapes, the survey of its skin and its figures are four long pieces of work, and what each lets go of stays with the
// Worker (passShipOn). Between two of them the page is told, has another Worker take the ship over where it can, and says when to go on (goOn).
// 2026-12-30 (user「重さに合わせて読み込み速度を下げる」, docs/pace-by-weight-2026-12-30.md) How long one Worker may work before another goes on is given with the edit (job.pace, js/app.js designPace): ms, from what the page already holds of a design of
// this weight and what such work lets lie a second. worked: how long this one has, whatever it did.
let busyMs = 0, busyFrom = 0;
const worked = () => busyMs + (busyFrom ? now() - busyFrom : 0), PACE_MS = 13000, paceOf = job => job.pace?.ms ?? PACE_MS;
const SKIN_REST = 1500/* ★ ms before it, for the page: it has just taken in the shapes that are picked, and clears 0.4 GB as soon as it is left alone */, SKIN_REST_TEXT = 1e6/* ★ letters of a design from which on it is worth the wait (MC70 2.5 million, with its rooms) */, SKIN_FIRST = 1500/* ★ of the survey for the Worker that has settled the rooms as well, and the least that is done at a time */;
let passOwed = null, apartFrom = 0;
async function passApart(job, next, t0, more = null, share = job.pace?.care === 2 ? .1 : .45/* ★ of its time: one that has worked less goes on by itself */) {
  if (!job.apart || worked() < (job.apartMs ?? paceOf(job) * share) || queue.some(j => j.type === 'update')) return false;
  passOwed = {job, next, spent: now() - t0, more}; post({type: 'apart', gen: job.gen, next}); return true;
}
async function goOn(gen) {
  const owed = passOwed; if (!owed || owed.job.gen !== gen || stateGen !== gen || queue.some(j => j.type === 'update')) return;/* a newer edit takes up what is owed (handleUpdate) */
  passOwed = null; busyMs = 0;/* another Worker, or this one after its rest */ busyFrom = now();
  apartFrom = now(); await latePasses(owed.job, owed.next, now() - owed.spent, owed.more);
}
// What of the skin is open to view is the longest part of the shapes and lets go of the most: it is found first, a stretch at a time, and the shapes are made and sent by the next Worker, or the page would take them in on top of all of it.
async function skinPass(job, t0, more) {
  more.f = more.f && await more.f; if (!Object.values(more.d.flags).some(Boolean)) return true;
  if (!apartFrom && await passApart(job, 'skin', t0, more, 1)) return false;/* its rooms were long work already (952 guns against them: 40 s) */
  if (!apartFrom && !(job.apartMs >= 0) && job.state.length >= SKIN_REST_TEXT) { await new Promise(r => setTimeout(r, Math.max(SKIN_REST, job.pace?.rest || 0))); if (queue.some(j => j.type === 'update')) { supersede(job); return false; } }
  for (let whole = false; !whole;) {
    C.syncCompartments(ship); whole = C.withDesignHeld(ship, () => C.surveySkin(ship, job.skinMs ?? (apartFrom ? Math.max(SKIN_FIRST, paceOf(job) * .7 - worked()) : SKIN_FIRST), job.skinMs == null && !!apartFrom)); await phaseYield();
    if (await passApart(job, whole ? 'shapes' : 'skin', t0, more, whole ? undefined : 0)) return false;
    if (queue.some(j => j.type === 'update')) { supersede(job); return false; }
  }
  return true;
}
async function latePasses(job, from, t0, more) {
 if (job.make) return makePasses(job, from, t0, more);
 if (from === 'skin') { if (!await skinPass(job, t0, more)) return; from = 'shapes'; }
 const deferSurfaces = job.view?.deferSurfaces === true;
 if (from === 'shapes') {
  const {d, f} = more, shipped = f && await f, any = Object.values(d.flags).some(Boolean); if (shipped?.own) lastInfo = shipped.info;/* which parts overlap, for their color */
  if (any || d.touched || job.reset) {
    const keys = [hullKey, lastOverlap], out = await inSteps(geometryPass(job, d.flags), EDIT_WAITS);
    if (out) await phaseYield();
    if (!out || EDIT_WAITS()) { [hullKey, lastOverlap] = keys;/* its meshes were not sent */ supersede(job, 'geometry'); return; }
    finishGeometry(job, out, {deferSurfaces});
    out.syncMs = d.syncMs; out.totalMs = now() - t0;
    const transfer = out.transfer; delete out.transfer;
    postEdit(out, transfer);
    lastStructureHullKey = structureHullKey(ship);
    if (shipped) { const f = shipped; if (queue.some(j => j.type === 'update')) return; if (f.own) ownPost(job, f); else if (f?.displayStats && C.deckHeatSettle(ship, f.displayStats) == null/* the saved design's converters' room is what the editor would settle on: its own figures will be these */) { post({type: 'stats', early: true, gen: job.gen, stats: f.displayStats, profile: f.profile, statsMs: 0}); shippedStats = {f, gen: shipGen}; } }
  } else {
    post({type: 'geometry', gen: job.gen, geos: {}, ...(job.sent ? {patch: statePatch(job.sent)} : {state: C.publicJSON(ship)}), caches: null, totalMs: now() - t0, noop: true});
  }
  if (deferSurfaces) from = 'surfaces';
 }
  if (from === 'surfaces') {
    await yieldGeometry();
    if (queue.some(j => j.type === 'update')) return;
    const started = now(), out = {type: 'surfaceGeometry', gen: job.gen};
    if (!await inSteps(C.surfacePatchesWork(ship), EDIT_WAITS)) { abandonedAt(job, 'surfaces'); return; }
    await phaseYield(); if (EDIT_WAITS()) { abandonedAt(job, 'surfaces'); return; }
    finishGeometry(job, out);
    out.surfaceMs = now() - started; out.totalMs = now() - t0;
    postEdit(out);
    if (job.stats !== false && lastStats?.own !== job.gen && await passApart(job, 'figures', t0)) return;
  }
  if (view.plates) { await phaseYield(); if (queue.some(j => j.type === 'update')) return; await platesPass(); }
  if (job.stats === false || lastStats?.own === job.gen && lastStats.gen === shipGen) return;
  // Stats wait for a short quiet period so continuous edits keep the
  // geometry responsive. A newer edit cancels this run.
  const delay = job.statsDelay == null ? 220 : job.statsDelay;
  if (queue.some(j => j.type === 'update')) return;
  if (delay > 0) await waitForStats(delay);
  if (queue.some(j => j.type === 'update')) return;
  await figuresPass(job);
}
// 2026-12-30 (user「MC-70も重い、公試に出そうとするとiPhone特有の再読み込みが入る」): where the page already shows the figures that ship with a bundled design, a trial does not wait for the Worker's own, nor load beside them: it is
// answered first, and they are worked out when it is over (trialEnd). figuresOwed: the edit whose figures wait.
let figuresOwed = null;
const TRIAL_ASKS = job => shippedStats?.gen === shipGen && queue.some(j => j.type === 'fleet' && j.trial) && (figuresOwed = job, true);
async function figuresOwedPass() { const job = figuresOwed; figuresOwed = null; if (job && job.gen === stateGen && !queue.some(j => j.type === 'update')) await figuresPass(job); }
async function figuresPass(job) {
  // The decks are the longest part of a great ship's figures and stay with it (Core.deckKept): once they are found and the Worker has worked its time, another takes them up and goes on from there.
  const decks = job.apart && C.deckKept(ship), over = () => job.apart && !passOwed && worked() > (job.apartMs ?? paceOf(job) * 1.6) && C.deckKept(ship) !== decks && !!C.deckKept(ship);
  const stop = () => EDIT_WAITS() || TRIAL_ASKS(job) || over();
  if (stop()) { abandonedAt(job, 'stats'); return; }
  const t1 = now();
  const S = await inSteps(C.statsWork(ship, {settleHeat: true}), stop);
  if (!S) { abandonedAt(job, 'stats'); if (over()) await passApart(job, 'figures', t1, null, 0); return; }
  const statsMs = now() - t1;
  // An edit that arrived during the calculation makes these figures obsolete: never post them.
  await phaseYield();
  if (queue.some(j => j.type === 'update')) { abandonedAt(job, 'stats'); return; }
  lastInfo = S.info;
  const placementDraftStatus = typeof C.placementDraftStatus === 'function' ? C.placementDraftStatus(ship) : {ok: true, ready: true, pending: [], failed: []};
  const profile = placementDraftStatus.ok ? C.fleetProfile(S, ship.name, ship) : null;
  lastStats = {S, profile, gen: shipGen};
  const msg = {type: 'stats', gen: job.gen, stats: statsOut(S,ship), armoredRecord: C.cleanArmoredRecord((ship._surfaceSource||ship)._armoredRecord)/* 2026-11-28 the closed-door armoured area, kept with the design by the editor (beside the figures, not in them) */, profile, provisional: !placementDraftStatus.ok, placementDraftStatus, statsMs, deckHeatM3: ship.deckHeatM3 > 0 ? ship.deckHeatM3 : 0/* the converters' room these figures are for */};
  await phaseYield(); if (EDIT_WAITS()) { abandonedAt(job, 'stats'); return; }
  const transfer = [];
  msg.interior = interiorOut(ship,S,transfer);
  if (overlapSig(S.info) !== lastOverlap) {
    const m = meshPartsRanged(ship, {coded: !!view.coded, info: lastInfo});
    msg.geos = {}; for (const k of Object.keys(m.g)) msg.geos[k] = geoOut(m.g[k], transfer);
    msg.glow = m.glow; msg.ranges = m.ranges || null; lastOverlap = overlapSig(lastInfo);
  }
  const keep = msg.statsMs > OWN_MS && !DISK.off; postEdit(msg, keep ? [] : transfer);/* what is kept is not given away */ if (keep) try { ownKeep(job, msg); } catch (e) { console.warn('the figures were not kept:', e?.message); }
}

// 2026-12-30 (docs/fleet-own-design-2026-12-30.md) A great design of the player's own is made for a battle (YardEngineClient.request, 'fleet') as one is opened: its rooms, what of its skin is open and its figures by one Worker after another, each putting its
// ship by for the next (passApart, passShipOn). No shapes are sent: the last of them makes the model from the ship that is there (fleetJob, job.made). The steps and their order are those of a design built in one go.
async function makeShip(job) {
  const t0 = now(), {doctrine, ...design} = job.design, d = C.deserialize(design); delete d.consolidatedParts; Object.assign(job, {make: true, design: null, state: ''});
  C.remount(d, {keepFitPose: true}); C.syncCompartments(d); ship = d; shipGen++; stateGen = job.gen; hullKey = ''; authoringKey = null; lastInfo = null; lastOverlap = ''; settledState = null; lastStats = null; passOwed = null; apartFrom = 0;
  await makePasses(job, 'skin', t0, {d: {flags: {hull: true}}, f: null});
}
async function makePasses(job, from, t0, more) {
  if (from === 'skin' && (!await skinPass(job, t0, more) || await passApart(job, 'figures', t0))) return;
  const decks = C.deckKept(ship), over = () => job.apart && !passOwed && worked() > (job.apartMs ?? paceOf(job) * 1.6) && C.deckKept(ship) !== decks && !!C.deckKept(ship), S = await inSteps(C.statsWork(ship), over);
  if (!S) { await passApart(job, 'figures', t0, null, 0); return; }
  lastInfo = S.info; lastStats = {S, profile: C.fleetProfile(S, ship.name, ship), gen: shipGen}; post({type: 'made', gen: job.gen});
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
const putEach = async records => { let ok = true; for (const r of records) ok = await diskPut(r) && ok; return ok; };/* one copy at a time on the way to the store */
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
    for (const m of keep) {if(/^(?:h\|)?(?:g\|)?k:/.test(m.id))continue;const u = used[m.geo ? 'g' : 'r']; u[0]++; u[1] += m.size || 0; if (m.geo ? u[0] > DISK.GEO_MAX || u[1] > DISK.GEO_BYTES : u[0] > DISK.MAX || u[1] > DISK.BYTES) drop.push(m.id); }
    if (drop.length) await idbRun(db, 'readwrite', (rec, meta) => { for (const id of drop) { rec.delete(id); meta.delete(id); } });
  } finally { trimming = false; }
}
// ---------- the bundled ships' models, kept across releases ----------
// 2026-12-28 (user「そのような根本的解決を行い軽くできるところを探して」, docs/kept-models-2026-12-28.md) The store above belongs to one release: its key is every source file, and with several releases a day every ship was made again (5 to 300 s
// a class) though its shape was the same. A bundled ship's model is therefore known by its own print (YardFleetData.shapes[key]: scripts/example-shapes.cjs, over all that this Worker makes of it), which the tests work out again
// from the code (tests/example-shapes-*.cjs): while the print stands, what a device made under an earlier release is what it would make now. Only finished meshes, the design as answered and the hit map are
// kept so; the figures come with the game, and the inner caches stay with their release.
const SHAPES = {open: null, db: null, hits: 0, puts: 0};
const shapeOf = key => { const s = typeof YardFleetData === 'undefined' ? null : YardFleetData.shapes?.[key]; return typeof s === 'string' && /^[a-f0-9]{16}$/.test(s) ? s : null; };
const shapeId = (key, kind) => { const s = shapeOf(key); return s && key + '|' + s + '|' + kind; };
const shapeRun = (db, mode, fn) => new Promise(resolve => { try { const tx = db.transaction('rec', mode); let out = null; fn(tx.objectStore('rec'), v => { out = v; }); tx.oncomplete = () => resolve(out); tx.onerror = tx.onabort = e => { e?.preventDefault?.(); resolve(null); }; } catch (e) { resolve(null); } });
async function shapesOpen() {
  if (!(await diskOpen())) return null;   // no store without the page's verified sources
  return SHAPES.open ||= new Promise(resolve => {
    let done = false; const fin = db => { if (done) { try { db?.close(); } catch (e) {} return; } done = true; SHAPES.db = db; resolve(db); };
    setTimeout(() => fin(null), 4000);
    try {
      const rq = indexedDB.open('ks-shapes', 1);
      rq.onupgradeneeded = () => { try { rq.result.createObjectStore('rec', {keyPath: 'id'}); } catch (e) {} };
      rq.onsuccess = () => { const db = rq.result; db.onversionchange = () => { try { db.close(); } catch (e) {} SHAPES.db = null; SHAPES.open = Promise.resolve(null); }; fin(db); shapesTrim(db); };
      rq.onerror = rq.onblocked = () => fin(null);
    } catch (e) { fin(null); }
  });
}
// A record of a ship whose print is another now can never be read again.
async function shapesTrim(db) {
  const ids = await shapeRun(db, 'readonly', (rec, set) => { const q = rec.getAllKeys(); q.onsuccess = () => set(q.result); }), drop = (ids || []).filter(id => { const [key, shape] = String(id).split('|'); return shapeOf(key) !== shape; });
  if (drop.length) await shapeRun(db, 'readwrite', rec => { for (const id of drop) rec.delete(id); });
}
async function shapeGet(key, kind) {
  const id = shapeId(key, kind), db = id && await shapesOpen(); if (!db) return null;
  const r = await shapeRun(db, 'readonly', (rec, set) => { const q = rec.get(id); q.onsuccess = () => set(q.result || null); }); if (r) SHAPES.hits++; return r;
}
async function shapeHas(key, kind) { const id = shapeId(key, kind), db = id && await shapesOpen(); return !!db && await shapeRun(db, 'readonly', (rec, set) => { const q = rec.count(id); q.onsuccess = () => set(q.result); }) > 0; }
async function shapePut(key, kind, record) {
  const id = shapeId(key, kind), db = id && await shapesOpen(); if (!db) return false;
  const ok = await shapeRun(db, 'readwrite', (rec, set) => { const q = rec.put({...record, id}); q.onsuccess = () => set(true); }); if (ok) SHAPES.puts++; return !!ok;
}

// 2026-12-31 (docs/battle-opening-memory-2026-12-31.md) The finished model of a bundled ship comes with the game, too (data/examples/<key>/model.bin.gz, scripts/example-shapes.cjs), known by the same print: the making of one took a phone's Worker
// to 1.1 GB and up to two minutes beside a battle that had begun. It is what is made here, its points on a grid finer than a millimetre or two; without the file, or with one of another print, the ship is made as before.
// The file: 'KSM2', the length of the text, the text (all but the arrays of numbers; what several places share stands in it once), then the arrays: each number's bits less those of the one `step` places before it (0: as they are), the first bytes
// of all of them, then the second ones … weigh(bytes): how long they are once they are packed, by which the step is chosen. A mesh's points stand on a grid (`grid` m, no point moves by more than LEAN.tol of gfx.js, a millimetre on a ship), each place
// once, and its places on the picture on one of 1/4096, told from the point where the picture lies flat on a side of the ship (`flat`). The normals, colours, faces and the hit map are as they were made.
const MODEL_ARRAYS = [Float32Array, Uint16Array, Uint32Array, Int32Array, Uint8Array, Float64Array, Int16Array, Int8Array, Uint8ClampedArray], MODEL_ODD = {n: NaN, i: Infinity, j: -Infinity, z: -0, u: undefined}, MODEL_UV = 4096, MODEL_FLAT = [48, 64]/* m a tile */;
const modelBits = a => a.BYTES_PER_ELEMENT === 4 ? new Int32Array(a.buffer, a.byteOffset, a.length) : a.BYTES_PER_ELEMENT === 2 ? new Int16Array(a.buffer, a.byteOffset, a.length) : a.BYTES_PER_ELEMENT === 1 ? new Int8Array(a.buffer, a.byteOffset, a.length) : null;
const modelGrid = b => b ? 2 ** Math.floor(Math.log2(2 * Math.min(1e-3, Math.max(5e-5, Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * 1e-5)))) : 2 ** -14;
// Where a point's place on the picture would be were the picture laid on one of the three sides, forwards or back: twelve ways, the first six of the first tile.
const flatAt = (pos, i, way) => { const v = pos[i * 3 + (way % 6 >> 1)] / MODEL_FLAT[way < 6 ? 0 : 1]; return way & 1 ? -v : v; };
function flatCode(pos, uv) {
  const n = uv.length / 2, ways = new Uint8Array(n * 2), rest = new Int32Array(n * 2), last = [new Int32Array(12), new Int32Array(12)], was = [0, 0];
  for (let i = 0; i < n; i++) for (let w = 0; w < 2; w++) {
    let way = 0, least = Infinity; for (let k = 0; k < 12; k++) { const d = Math.abs(Math.round((uv[i * 2 + w] - flatAt(pos, i, k)) * MODEL_UV) - last[w][k]) + (k === was[w] ? 0 : .5); if (d < least) { least = d; way = k; } }
    const r = Math.round((uv[i * 2 + w] - flatAt(pos, i, way)) * MODEL_UV); ways[i * 2 + w] = was[w] = way; rest[i * 2 + w] = r - last[w][way]; const v = r / MODEL_UV + flatAt(pos, i, way); for (let k = 0; k < 12; k++) last[w][k] = Math.round((v - flatAt(pos, i, k)) * MODEL_UV);
  }
  return [ways, rest];
}
function flatDecode(pos, ways, rest) {
  const n = rest.length / 2, uv = new Float32Array(n * 2), last = [new Int32Array(12), new Int32Array(12)];
  for (let i = 0; i < n; i++) for (let w = 0; w < 2; w++) { const way = ways[i * 2 + w], v = (rest[i * 2 + w] + last[w][way]) / MODEL_UV + flatAt(pos, i, way); uv[i * 2 + w] = v; for (let k = 0; k < 12; k++) last[w][k] = Math.round((v - flatAt(pos, i, k)) * MODEL_UV); }
  return uv;
}
function packModel(root, weigh = null) {
  const seen = new Map(), count = v => { if (!v || typeof v !== 'object') return; const n = (seen.get(v) || 0) + 1; seen.set(v, n); if (n > 1 || ArrayBuffer.isView(v)) return; for (const x of Array.isArray(v) ? v : Object.values(v)) count(x); }; count(root);
  const at = new Map(), shared = [], arrays = [], bytes = [], grid = modelGrid(root?.geometry?.bounds);
  const best = v => {
    let least = null; const bits = modelBits(v), size = v.BYTES_PER_ELEMENT, sign = size * 8 - 1;
    for (const step of weigh && bits ? [0, 1, 2, 3, 4] : [0]) {
      const d = step ? bits.map((x, k) => k < step ? x : x - bits[k - step]).map(x => x << 1 ^ x >> sign) : v, b = new Uint8Array(d.buffer, d.byteOffset, d.byteLength), o = new Uint8Array(b.length); let q = 0; for (let j = 0; j < size; j++) for (let k = j; k < b.length; k += size) o[q++] = b[k];
      const n = weigh ? weigh(o) : 0; if (!least || n < least.n) least = {n, o, step};
    }
    return least;
  };
  const add = (v, b = best(v)) => { const t = MODEL_ARRAYS.indexOf(v.constructor); if (t < 0) throw new Error('a model holds a ' + v.constructor.name); arrays.push([t, v.length, b.step]); bytes.push(b.o); return arrays.length - 1; };
  // The points and the places on the picture of one mesh.
  const mesh = g => {
    const n = g.pos.length / 3, ref = new Int32Array(n), own = [], known = new Map(), pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const p = [0, 1, 2].map(a => Math.round(g.pos[i * 3 + a] / grid)), key = p.join(), k = known.get(key); if (k == null) { known.set(key, known.size); own.push(...p); } else ref[i] = known.size - k; for (let a = 0; a < 3; a++) pos[i * 3 + a] = p[a] * grid; }
    const a = add(ref), b = add(Int32Array.from(own)); at.set(g.pos, arrays.length); arrays.push(['p', a, b]);
    const plain = Int32Array.from(g.uv, x => Math.round(x * MODEL_UV)), [ways, rest] = flatCode(pos, g.uv), P = best(plain), W = best(ways), R = best(rest), flat = weigh && W.n + R.n < P.n;
    const c = flat ? [add(ways, W), add(rest, R)] : [add(plain, P)], k = at.get(g.pos); at.set(g.uv, arrays.length); arrays.push(['t', k, ...c]);
  };
  const sound = v => v.every(Number.isFinite), out = v => {
    if (typeof v === 'number') return Number.isNaN(v) ? {$: 'n'} : v === Infinity ? {$: 'i'} : v === -Infinity ? {$: 'j'} : Object.is(v, -0) ? {$: 'z'} : v;
    if (v === undefined) return {$: 'u'}; if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v !== 'object') throw new Error('a model holds a ' + typeof v);
    if (ArrayBuffer.isView(v)) { if (!at.has(v)) { const k = add(v); at.set(v, k); } return {$: at.get(v)}; }
    const proto = Object.getPrototypeOf(v); if (!Array.isArray(v) && proto && Object.getPrototypeOf(proto)) throw new Error('a model holds a ' + v.constructor?.name);
    if (v.pos instanceof Float32Array && v.uv instanceof Float32Array && v.uv.length * 3 === v.pos.length * 2 && !at.has(v.pos) && !at.has(v.uv) && sound(v.pos) && sound(v.uv)) mesh(v);
    const plain = () => { if (Array.isArray(v)) return Array.from(v, out); if (Object.hasOwn(v, '$')) throw new Error('a model holds a $'); return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, out(x)])); };
    if (seen.get(v) < 2) return plain(); let i = at.get(v); if (i == null) { at.set(v, i = shared.length); shared.push(null); shared[i] = plain(); } return {$: -1 - i};
  };
  const text = Uint8Array.from(JSON.stringify({root: out(root), shared, arrays, grid}).replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')), c => c.charCodeAt(0)), file = new Uint8Array(8 + text.length + bytes.reduce((n, b) => n + b.length, 0)); file.set([75, 83, 77, 50]); new DataView(file.buffer).setUint32(4, text.length, true); file.set(text, 8);
  let o = 8 + text.length; for (const b of bytes) { file.set(b, o); o += b.length; }
  return file;
}
function asciiText(b) { if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(b); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; }
function unpackModel(file) {
  if (file[0] !== 75 || file[1] !== 83 || file[2] !== 77 || file[3] !== 50) throw new Error('not a model file');
  const n = new DataView(file.buffer, file.byteOffset).getUint32(4, true), {root, shared, arrays, grid} = JSON.parse(asciiText(file.subarray(8, 8 + n))), made = []; let o = 8 + n;
  for (const [t, len, step, more] of arrays) {
    if (t === 'p') { const ref = made[len], own = made[step], a = new Float32Array(ref.length * 3); let known = 0; for (let i = 0; i < ref.length; i++) { const k = ref[i] ? known - ref[i] : known++; for (let j = 0; j < 3; j++) a[i * 3 + j] = own[k * 3 + j] * grid; } made.push(a); continue; }
    if (t === 't') { made.push(more == null ? Float32Array.from(made[step], x => x / MODEL_UV) : flatDecode(made[len], made[step], made[more])); continue; }
    const A = MODEL_ARRAYS[t], size = A.BYTES_PER_ELEMENT, a = new A(len), b = new Uint8Array(a.buffer); for (let j = 0; j < size; j++) for (let i = j; i < b.length; i += size) b[i] = file[o++];
    if (step) { const d = modelBits(a), U = size === 4 ? new Uint32Array(a.buffer) : size === 2 ? new Uint16Array(a.buffer) : b; for (let i = 0; i < len; i++) d[i] = (U[i] >>> 1 ^ -(U[i] & 1)) + (i < step ? 0 : d[i - step]); } made.push(a);
  }
  if (o !== file.length) throw new Error('a model file of another length');
  const done = new Map(), back = v => {
    if (!v || typeof v !== 'object') return v; if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = back(v[i]); return v; }
    if (Object.hasOwn(v, '$')) { const k = v.$; if (typeof k === 'string') return MODEL_ODD[k]; if (k >= 0) return made[k]; const i = -1 - k; if (!done.has(i)) { done.set(i, shared[i]); back(shared[i]); } return done.get(i); }
    for (const k in v) v[k] = back(v[k]); return v;
  };
  return back(root);
}
// What turns the design file into the design that the game answers with (its name, a coat of paint, now and then a part): undefined where there is nothing.
function designPatch(a, b) {
  if (Object.is(a, b)) return undefined; if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return {v: b};
  const ka = Object.keys(a), kb = Object.keys(b), c = {}; for (const k of kb) { const d = Object.hasOwn(a, k) ? designPatch(a[k], b[k]) : {v: b[k]}; if (d) c[k] = d; }
  const order = ka.length !== kb.length || ka.some((k, i) => k !== kb[i]); return order || Object.keys(c).length ? {c, ...(Array.isArray(b) ? {n: b.length} : order ? {k: kb} : {})} : undefined;
}
function patchDesign(a, d) {
  if (!d) return a; if (Object.hasOwn(d, 'v')) return d.v; if (Array.isArray(a)) { const o = a.slice(0, d.n); for (const k of Object.keys(d.c)) o[k] = patchDesign(a[k], d.c[k]); return o; }
  const o = {}; for (const k of d.k || Object.keys(a)) o[k] = patchDesign(a[k], d.c[k]); return o;
}
// picture: the model of a vehicle or a landing craft as a landing shows it (job.picture); one of a ship is known by its print, one of those by the design it is made from (scripts/example-files.cjs modelRows leaves out what is of another).
const MODEL_WAIT = 20000/* ms: a line that has gone dead holds nobody up, the ship is made */, MODEL_AGAIN = 60000; let modelsLate = -Infinity;
async function shippedModel(key, picture = false) {
  const a = typeof YardFleetData === 'undefined' ? null : YardFleetData.models?.[key]; if (!a || picture !== !!a.picture || !picture && (!shapeOf(key) || a.shape !== shapeOf(key)) || typeof KSAssetCache === 'undefined' || typeof DecompressionStream === 'undefined' || now() - modelsLate < MODEL_AGAIN) return null; let t = 0;
  try { const blob = await Promise.race([KSAssetCache.getBlob(new URL(a.url, globalThis.KS_ASSET_BASE || globalThis.location?.href).href, a.sha256), new Promise((_, no) => { t = setTimeout(() => { modelsLate = now(); no(new Error('no answer')); }, MODEL_WAIT); })]); clearTimeout(t); const m = unpackModel(new Uint8Array(await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())); return {geometry: m.geometry, design: patchDesign(await readExample(key), m.design)}; }
  catch (e) { clearTimeout(t); console.warn('the model that comes with the game could not be read:', key, e?.message || e); return null; }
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
// hash of its source joins the key. Without the page's hashes (an inline engine, a Worker started without them)
// the derived cache is not used (review 2026-11-12).
// 2026-12-25 The .i part was the hash of data/imperial2.js, whose old example designs are deleted now; no figure ever came from them. It stays
// the text it was, so that the figures of the players' designs stored on their devices keep their key and are not all worked out again. Should
// reference meshes come back into data/imperial2.js, this text must change (tests/example-saved-designs.cjs checks that the file is empty).
const IMPERIAL2_KEY = 'e3b4ce3e6575fdea';
let displayProjectionKey = null;
function displayProjectionHash() {
  if (displayProjectionKey) return displayProjectionKey;
  const text = [statsOut, catalogueValues, surfaceReportOut, catalogueAccelerationG].map(f => String(f)).join('\n');
  let a = 2166136261; for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619) >>> 0;
  return displayProjectionKey = a.toString(36);
}
const derivedModel = () => {
  // 2026-12-30 (docs/memory-2026-12-30.md) The coarse guns at the end of data/reference.js are for drawing alone. With them stands the hash of the file as it is without them, and that one is taken: no figure is worked
  // out anew for their sake. (scripts/build-turret-coarse.cjs --check, which tests/gun-levels-2026-12-30.cjs runs, holds it to the file.)
  const key = C.profileModelKey(), hashes = globalThis.KS_SOURCE_SHA256, ref = hashes?.['data/reference.js'] && (YardReferenceData.models || hashes['data/reference.js']);
  if (!key || !ref) return null;
  return 'm' + key + '.r' + ref.slice(0, 16) + '.i' + IMPERIAL2_KEY + '.d' + displayProjectionHash() + '|';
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
  const wells = on => on ? '#w' + C.GRAVITY_WELL.version : '';/* 2026-12-28 a design with gravity well projectors: its figures go by their law too */
  const air = on => on ? '#a' + C.WING_AIR.version + '.' + C.FOIL_AIR.version : '';/* 2026-12-28 one with wings: what they make of the air is told by the profile */
  if (job.key) { const asset = exampleAsset(job.key), base = String(job.key).split('#')[0]; return asset ? model + 'k:' + asset.jsonSha256 + air(!!exampleRow(job.key)?.p?.wingAir || Object.hasOwn(YardFleetData.blueprints || {}, base)/* a craft: it has no row that says so */) + wells(!!exampleRow(job.key)?.p?.gravityWell) + (job.paint ? '#' + job.paint : '') + (exampleVariant(job.key)?.name ? '@' + job.key + ':' + exampleVariant(job.key).name/* 2026-12-30 the name too: figures kept on the device under an earlier one are not taken */ : '')/* its figures carry its own name */ : null; }
  if (!djson || typeof crypto === 'undefined' || !crypto.subtle || typeof TextEncoder === 'undefined') return null;
  return model + 'd:' + await sha256Hex(new TextEncoder().encode(djson)) + wells(djson.includes('"gravityWell')) + air(/"k":"(wing|solarPanel)"|"wing":\{/.test(djson)) + (djson.includes('"moncal_pod_') ? '#p1' : '')/* 2026-12-28 a design with Mon Calamari gun pods: they count as closed bodies round a gun (Core.podWhole) */ + (/"type":"(?:laat|laatc|lambda|sentinel|barge|itt|apc)"/.test(djson) ? '#t1' : '')/* 2026-12-28 an older design that plans one of the craft or carriers that are designs now (Core.FORMER_CRAFT_TYPES) */ + (/"ref":"walker_landing_craft"/.test(djson) ? '#l1' : '')/* 2026-12-29 one that plans the Walker Landing Craft (Core.RETIRED_LANDERS) */;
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
// 2026-12-27 What a listed example lays over its design file (another navy's name, side, paint and bands: scripts/example-files.cjs, Core.applyVariant). Its prepared
// figures are those of the file, under its own name.
function exampleVariant(key){const data=typeof YardFleetData==='undefined'?null:YardFleetData,base=String(key||'').split('#')[0];return data&&Object.hasOwn(data.blueprints||{},base)&&data.blueprints[base].variant||null;}
const hexOf=buf=>Array.from(new Uint8Array(buf),v=>v.toString(16).padStart(2,'0')).join('');
async function sha256Hex(bytes){return hexOf(await crypto.subtle.digest('SHA-256',bytes));}
async function exampleBytes(asset){
 const url=new URL(asset.url,globalThis.KS_ASSET_BASE||globalThis.location?.href||'http://localhost/').href;
 if(typeof KSAssetCache!=='undefined')return KSAssetCache.getBlob(url,asset.sha256);
 if(typeof globalThis.KS_READ_ASSET==='function')return globalThis.KS_READ_ASSET(asset.url);
 const r=await fetch(url,{cache:'no-cache'});if(!r.ok)throw Error(url+' ('+r.status+')');return r.blob();
}
async function readExample(key){/* an example's design file as it stands */
 const asset=exampleAsset(key);
 if(!asset)throw Object.assign(new Error('作例の設計ファイルがありません：'+key),{code:'example-missing'});
 try{
  let gz=await exampleBytes(asset);if(!(gz instanceof Blob))gz=new Blob([gz]);
  if(asset.sha256&&typeof KSAssetCache==='undefined'&&await sha256Hex(await gz.arrayBuffer())!==asset.sha256)throw Error('file checksum mismatch');
  const raw=await new Response(gz.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(await sha256Hex(raw)!==asset.jsonSha256)throw Error('design checksum mismatch');
  return JSON.parse(new TextDecoder().decode(raw));
 }catch(error){throw Object.assign(new Error('作例の設計ファイルを読み込めません：'+key+'（'+(error?.message||error)+'）'),{code:'example-unreadable'});}
}
async function loadExample(key){
 const source=await readExample(key);
 try{
  const d=C.deserialize(source);delete d.consolidatedParts;/* additional save-format review 2026-12-05 (FAIL-a): the load's conversion record is the editor's note, not part of the state the Worker caches and returns */return C.applyVariant(d,exampleVariant(key));
 }catch(error){throw Object.assign(new Error('作例の設計ファイルを読み込めません：'+key+'（'+(error?.message||error)+'）'),{code:'example-unreadable'});}
}

// 2026-11-27 (user「公試だけでなく艦隊戦も読み込めるように」, after the trial of an Imperial or Venator dropped back to the title on an
// iPhone: the performance calculation took the worker to about 1 GB): an example with surface sections has its prepared figures in
// data/examples/<key>/prepared.json.gz (scripts/refresh-examples.cjs): its whole profile and its display statistics, worked out from
// the saved design by this worker's own steps. They stand for the calculation only while the file's model key, display projection and
// design checksum are the current ones (the catalogue row's rule); otherwise the figures are computed as before. null when absent.
// JSON has no Infinity or NaN (a heat preset's limitSeconds is Infinity): the file writes them as {"$num":"Infinity"}.
const PREPARED_NUMBERS={Infinity:Infinity,'-Infinity':-Infinity,NaN:NaN};
function preparedReviver(k,v){return v&&typeof v==='object'&&!Array.isArray(v)&&typeof v.$num==='string'&&Object.keys(v).length===1&&Object.hasOwn(PREPARED_NUMBERS,v.$num)?PREPARED_NUMBERS[v.$num]:v;}
// 2026-12-31 (docs/planet-pick-memory-2026-12-31.md) The numbers are put back in place. A reviver is called for every value of a file of some 30 million letters, and Safari's engine keeps a note of each beside it: several times the memory of the figures themselves.
function preparedParse(text){
 const f=JSON.parse(text);if(!text.includes('"$num"'))return f;const todo=[f],see=(o,k)=>{const v=o[k];if(v===null||typeof v!=='object')return;const w=preparedReviver(k,v);if(w!==v)o[k]=w;else todo.push(v);};
 while(todo.length){const o=todo.pop();if(Array.isArray(o))for(let i=0;i<o.length;i++)see(o,i);else for(const k of Object.keys(o))see(o,k);}
 return f;
}
function preparedReplacer(k,v){return typeof v==='number'&&!Number.isFinite(v)?{$num:String(v)}:v;}
function preparedAsset(key){const row=exampleRow(key),a=row?.model?.preparedFigures;return a&&typeof a.url==='string'&&/^[a-f0-9]{64}$/.test(a.jsonSha256||'')?a:null;}
async function loadPreparedFigures(key){
 const row=exampleRow(key),asset=preparedAsset(key);if(!row||!asset)return null;
 try{
  let gz=await exampleBytes(asset);if(!(gz instanceof Blob))gz=new Blob([gz]);
  if(asset.sha256&&typeof KSAssetCache==='undefined'&&await sha256Hex(await gz.arrayBuffer())!==asset.sha256)throw Error('file checksum mismatch');
  const raw=await new Response(gz.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(await sha256Hex(raw)!==asset.jsonSha256)throw Error('figures checksum mismatch');
  const f=preparedParse(new TextDecoder().decode(raw));
  if(f?.format!=='ks-example-prepared'||f.v!==2||f.modelKey!==C.profileModelKey(C.storedKinds(f))||f.displayKey!==displayProjectionHash()||f.blueprintSha256!==row.model?.blueprintSha256||!f.profile?.surface||!f.displayStats)return null;
  const name=exampleVariant(key)?.name;if(name){f.profile.name=name;if(typeof f.displayStats.name==='string')f.displayStats.name=name;}
  return f;
 }catch(error){console.warn('prepared figures unavailable: '+key+' ('+(error?.message||error)+')');return null;}
}

// The figures that ship with the game for an example, while its row's whole model key is the current one: {profile, displayStats} from its own file for a design with surfaces, {profile} from the row for any other,
// or null (they are computed then, as for any design).
async function exampleFigures(key, surfaces) {
  const row = exampleRow(key);
  if (!row?.p || !row.model?.modelKey || !!row.model.surface !== !!surfaces || row.model.modelKey !== C.profileModelKey(C.storedKinds(row.model))) return null;
  if (surfaces) return loadPreparedFigures(key);
  const {catalogOnly, ...profile} = row.p; return {profile};
}
// 2026-12-28 (user「先に置いて計算はバックグランドで動かすようにして」, docs/battle-start-2026-12-28.md) What a fleet battle needs to know of an example before it begins, without building the ship: its profile, and what the
// battle's units carry of its figures (Rts.designInfo; none: the row's own holds). No profile: the ship has to be prepared as a design.
async function handleFigures(job) {
  const t0 = now(), row = exampleRow(job.key), f = row && await exampleFigures(job.key, !!row.model?.surface);
  if (!f?.profile || f.profile.cls?.ground || f.displayStats && typeof Rts === 'undefined') { post({type: 'figures', id: job.id, profile: null, ms: now() - t0}); return; }
  const S = f.displayStats, source = await readExample(job.key);
  post({type: 'figures', id: job.id, profile: f.profile, planned: C.designPlannedLoad(source), ...(S ? {info: Rts.designInfo(S, C.emptyDesignProfile(f.profile)), cls: S.cls?.name || ''} : {}), ms: now() - t0});
}

async function handleBuild(job) {
  const t0 = now();
  // Completed records restore native caches too. Older public-state-only
  // records derive compartments once; the editor reset reuses the settled state.
  let b = null, src = 'built';
  const disk = await diskGet('k:' + job.key);
  if (disk && disk.state) { try { b = JSON.parse(disk.state); if (!disk.caches || !restoreCaches(b, disk.caches)) C.syncCompartments(b); src = 'disk'; } catch (e) { b = null; } }
  if (!b) { b = await loadExample(job.key); C.remount(b, {keepFitPose: true}); C.syncCompartments(b);/* 2026-11-25 (user「区画より先に砲を乗せる形にして」): the guns are mounted first and the compartments derived once; deriving them before as well gave the same ship in every example checked (docs/benchmarks/build-profile-2026-11-25/order-21-examples.md) */ }
  ship = b; shipGen++; stateGen = null; hullKey = ''; lastInfo = null; lastOverlap = '';
  const own = C.publicJSON(ship); if (job.doctrine && !ship.doctrine) ship.doctrine = job.doctrine;/* 2026-12-30 the player's doctrine for it goes in here, so that what the page sends back is this very state, and its settled rooms serve; the stored record has none */ ship.family = C.exampleFamily(job.key);/* 2026-12-31 and so does its family, which the page put on it afterwards: the shipped figures no longer came, and its rooms were settled twice */
  const state = settledState = C.publicJSON(ship);
  openedExample = {key: job.key, state, figures: C.solidFault() ? null : exampleFigures(job.key, !!exampleRow(job.key)?.model?.surface)};
  post({type: 'built', id: job.id, key: job.key, state, ms: now() - t0, src});
  if (src === 'built' && !C.solidFault()) diskPut({id: 'k:' + job.key, state: own});
}

// 2026-12-30 (user「まだ再読み込みする」, MC-70 on an iPhone 17 Pro; docs/trial-memory-2-2026-12-30.md) The Worker that has worked a great ship out holds 1.6 GB on the iPhone's engine, of which 0.45 are in use: what is let go lies in pieces
// between what is kept, and the engine does not give it back while the Worker lives. So a phone has the Worker write down what it knows (handOver), ends it, and a new one reads that (takeOver) and goes on where the other stood: the same
// ship with the same caches, so neither its rooms nor its shapes are worked out again. It goes over in
// pieces (ownPieces), one at a time, so that writing it down takes little room of its own; the record that says how many there are is written last and taken out first.
const HAND_DB = 'ks-handover';
const handDB = (box = HAND_DB) => new Promise(resolve => {
  if (typeof indexedDB === 'undefined') { resolve(null); return; } let done = false; const fin = db => { if (done) { try { db?.close(); } catch (e) {} return; } done = true; resolve(db); }; setTimeout(() => fin(null), 4000);
  try { const rq = indexedDB.open(box, 1); rq.onupgradeneeded = () => { try { rq.result.createObjectStore('rec'); } catch (e) {} }; rq.onsuccess = () => fin(rq.result); rq.onerror = rq.onblocked = () => fin(null); } catch (e) { fin(null); }
});
const handRun = (db, mode, fn) => new Promise(resolve => { try { const tx = db.transaction('rec', mode); let out = null; fn(tx.objectStore('rec'), v => { out = v; }); tx.oncomplete = () => resolve({out}); tx.onerror = tx.onabort = e => { e?.preventDefault?.(); resolve(null); }; } catch (e) { resolve(null); } });
async function passShipOn(job) {
  const t0 = now(), idle = () => !!ship && !queue.length && !trialHold && !figuresOwed && stateGen === job.gen && lastStats?.gen === shipGen && !!lastStats.profile && !passOwed && !C.solidFault() || !!passOwed && passOwed.job.gen === job.gen && stateGen === job.gen && !!ship && !queue.length && !trialHold && !figuresOwed && !C.solidFault(); let ok = false;
  const db = idle() && !ship._surfaceSource ? await handDB(job.box) : null;
  if (db) try {
    if (idle()) {
      const hand = {info: lastInfo, held: C.shipHeld(ship), ...(passOwed ? {owed: {...passOwed, job: {...passOwed.job, sent: undefined}}, shipped: shippedStats?.gen === shipGen ? shippedStats.f : null} : {figures: lastStats.displayStats || statsOut(lastStats.S, ship), profile: lastStats.profile}), lastOverlap, hullKey, authoringKey, lastStructureHullKey, stateDesign, view};
      ok = !!await handRun(db, 'readwrite', s => s.clear()); let pieces = 0;
      for (const piece of ownPieces(ship, {_hand: hand})) { if (!ok) break; ok = !!await handRun(db, 'readwrite', s => s.put(piece, 'p' + pieces)) && idle(); pieces++; }
      ok = ok && !!await handRun(db, 'readwrite', s => s.put({key: job.key, state: C.publicJSON(ship), pieces}, 'ship')) && idle();
      if (!ok) await handRun(db, 'readwrite', s => s.clear());
    }
  } finally { db.close(); }
  post({type: 'handOver', id: job.id, ok, ms: now() - t0});
}
async function takeShipOver(job) {
  const t0 = now(), db = await handDB(job.box), take = async k => (await handRun(db, 'readwrite', (s, set) => { const q = s.get(k); q.onsuccess = () => { set(q.result); s.delete(k); }; }))?.out; let ok = false;
  if (db) try {
    const rec = await take('ship');
    if (rec && rec.key === job.key && !ship) {
      const s = JSON.parse(rec.state), put = ownTaken(s); let whole = true; for (let k = 0; whole && k < rec.pieces; k++) { const piece = await take('p' + k); if (piece) put(piece); else whole = false; }
      if (whole && !ship && s._hand) {
        const h = s._hand; delete s._hand; ship = s; shipGen++; lastInfo = h.info || null; C.shipHold(ship, h.held); ({lastOverlap, hullKey, authoringKey, lastStructureHullKey, stateDesign, view} = h); stateGen = job.gen; ok = true;
        if (h.owed) { passOwed = h.owed; if (view.wire && !inlineHost) passOwed.job.sent = sentState(passOwed.job.state); if (h.shipped) shippedStats = {f: h.shipped, gen: shipGen}; } else lastStats = {S: null, displayStats: h.figures, profile: h.profile, gen: shipGen};
      }
    }
    await handRun(db, 'readwrite', s => s.clear());
  } finally { db.close(); }
  post({type: 'takeOver', id: job.id, ok, ms: now() - t0});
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
 const wings=t.foils||(t.foils=t.ship.parts.filter(C.isFoil)),turners=t.turners||(t.turners=C.Motion.turners(t.ship))/* 2026-12-31 what turns with them or keeps level: its request is in degrees */,roots=[...wings,...turners],fractions=roots.map((w,i)=>{const value=requested&&Object.hasOwn(requested,w.id)?requested[w.id]:NaN;return i>=wings.length?1-(Number.isFinite(value)?value%360:0):Number.isFinite(value)?C.clamp(value,0,1):1;});
 if(fractions.every(d=>d===1))return t;
 const key=fractions.join(','),poses=t.poses||(t.poses=new Map());if(poses.has(key)){const hit=poses.get(key);poses.delete(key);poses.set(key,hit);return hit;}
 const posed=trialSurfaceShip(JSON.parse(C.publicJSON(t.ship))),partIndex=new Map(posed.parts.map((p,i)=>[p.id,i])),fitIndex=new Map(posed.fits.map((f,i)=>[f.id,i])),sourceParts=new Map(t.ship.parts.map(p=>[p.id,p])),sourceFits=t.fits;
 const usedParts=new Set(),usedFits=new Set();
 for(let i=0;i<roots.length;i++){
  const turner=i>=wings.length,wing=roots[i],members=turner?null:C.wingMembers(t.ship,wing),ownedParts=new Set((turner?wing.parts:[wing,...members.structs,...members.parts].map(p=>p.id)).filter(id=>!usedParts.has(id))),ownedFits=new Set((turner?wing.fits:members.fits.map(f=>f.id)).filter(id=>!usedFits.has(id)));
  for(const id of ownedParts)usedParts.add(id);for(const id of ownedFits)usedFits.add(id);if(fractions[i]===1)continue;
  const angle=turner?1-fractions[i]:wing.wing.stow+(wing.wing.open-wing.wing.stow)*fractions[i],frame=turner?null:C.foilFrame(t.ship,wing),rotate=turner?v=>C.rotAxis(wing.a,angle*Math.PI/180,v):v=>C.sub(C.foilAt(frame,wing,C.add(frame.pv,v),angle),frame.pv),pose=turner?C.turnPose(t.ship,wing,angle):C.foilPose(t.ship,wing,angle);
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
function trialPosedRays(t,links){
 if(t.rays===undefined){const rig=C.Motion.rig(t.ship,true);t.rays=rig?.links.length?{n:rig.links.length,rays:C.posedRayContext(t.ship,rig)}:null;}
 const ok=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);return t.rays&&links.length===t.rays.n&&links.every(l=>ok(l?.R,9)&&ok(l.t,3))?{rays:t.rays.rays,T:links}:null;
}
function handleTrialRays(job) {
 const valid=a=>Array.isArray(a)||ArrayBuffer.isView(a)&&Number.isInteger(a.length),ids=valid(job.ids)?Array.from(job.ids).slice(0,C.DESIGN_LIMITS.fits):[],dirs=valid(job.dirs)?job.dirs:[],out=new Uint8Array(ids.length),held=trialHold,t=held&&trialRayPose(held,job.foils);
 // 2026-12-24 job.links: where the design's joints and mounts stand now (Core Motion.rig's links, each {R,t}). A gun on one is asked for in its frame, so links that are not this design's get no answer.
 const links=Array.isArray(job.links),posed=t&&links?trialPosedRays(t,job.links):null,known=!!t&&(!links||!!posed);
 if(known)for(let i=0;i<ids.length;i++){
  const dir=[dirs[i*3],dirs[i*3+1],dirs[i*3+2]],f=Number.isSafeInteger(ids[i])&&t.fits.get(ids[i]);
  if(f&&dir.every(Number.isFinite)&&C.len(dir)>1e-8)out[i]=C.turretClear(t.ship,f,C.norm(dir),t.ctx,job.muzzles?.[i],posed)?1:0;
 }
 post({type:'trialRays',id:job.id,clear:out,ready:known});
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
function rehydrate(state, paint, caches) { const d = JSON.parse(state); if (paint) { d.paint = paint; if (paint !== 'republic') delete d.livery; /* 2026-12-27 another side's paint goes without the bands */ } if (!caches || paint || !restoreCaches(d, caches)) C.syncCompartments(d); if (paint) { C.remount(d, {keepFitPose: true}); C.syncCompartments(d); } return d; }
const recShip = (rec) => rec.d || (rec.d = rehydrate(rec.state, rec.paint, rec.caches));
// job.lite: the caller has the fleet profile already (the precomputed examples of a fleet battle) and needs only the
// 3D model, so the performance figures (seconds for a large ship) are left until a request needs them; a design
// with configured surfaces still gets its profile (its model is centred by it). job.statsOnly: the figures of a
// design whose model the caller already has. A record holds the built ship (d) only once something needs it.
// job.picture (2026-12-26): only what is seen of a design, for the ground battle's scene, also of a surface design or a vehicle: no figures are
// worked out for it (they take some 40 s for an AT-AT, its model 5). Its middle is the ship's own, so the model is kept apart (|p) from the others.
function handleCraftPrice(job){
 const d=C.deserialize(job.design);C.remount(d, {keepFitPose: true}); C.syncCompartments(d);/* 2026-11-25 (user「区画より先に砲を乗せる形にして」): the guns are mounted first and the compartments derived once; deriving them before as well gave the same ship in every example checked (docs/benchmarks/build-profile-2026-11-25/order-21-examples.md) */
 const stats=C.computeStats(d);post({type:'craftPrice',id:job.id,price:{...C.designCost(stats),costBy:stats.costBy,crewCount:stats.crew,version:C.COST_MODEL.version,...(stats.olderSolids?{olderSolids:true}:{})}});
}
// All of a finished model that the page draws, made from a prepared design: {asked, other: the variant that comes with it, for a design with surfaces}. The prints of the bundled ships are taken over this (exampleShape).
// len: the profile's length, for the map of the hull.
function builtModels(d, {surfaces, trial, picture, offset, beamFeed, len}, transfer) {
  // A surface design's model and trial variants come from one build (they share their meshes); the other
  // variant is stored with this one, so flying the ship later does not build its whole model again.
  const center = {...(offset ? {center: offset} : {}), ...(beamFeed ? {beamFeed} : {})}, built = surfaces && !picture ? G.fleetGeometry(d, {variants: true, ...center}) : {model: null, trial: null};
  const asked = (trial ? built.trial : built.model) || G.fleetGeometry(d, {trial: !!trial, ...center});
  // 2026-12-25 what it comes apart into when it is destroyed (Gfx.wreckParts), worked out here, off the page; the same for both variants, whose meshes, parts and links are the same.
  // The R24 linkages keep the skin of their drawing, triangle by triangle (user 2026-12-17「連接装置は特に簡略化などは行わずに、JSONの外装そのままで」).
  const linkages = new Set((d.parts || []).filter(p => /^r24_linkage/.test(p.skinAsset || '')).map(p => p.id)), asDrawn = linkages.size ? (asked.parts || []).filter(q => linkages.has(q.id)).map(q => q.spans) : [];
  let plan = null; for (const g of new Set([asked, built.trial, built.model])) if (g?.parts) { try { g.wreck = plan || (plan = G.wreckParts(g)); delete g.parts; } catch (e) { console.error(e); /* the page tries once more, and keeps it whole if that fails too */ } }
  // 2026-12-30 (docs/memory-2026-12-30.md) Only then the points and cuts that nothing needs go: the spans of the plan, the parts and the links are rewritten with them. What a battle measures on a model is measured before,
  // on all of its points, and both variants carry it from here: where another hull meets it (radial, its map: see keptRadial), and what a walker falls on and a landed ship stands on (Gfx.measured).
  const other = built.trial ? (trial ? built.model : built.trial) : null, radial = picture ? null : geometryRadial(asked, len);
  if (!picture) asked.radial = radial/* null: none could be made; it is not tried again on what is left of the points */; G.leanModel(asked, asDrawn); if (other) Object.assign(other, {radial}, G.measured(asked));
  const out = new Map(); for (const m of Object.values(asked.meshes)) { if (!out.has(m.geo)) out.set(m.geo, geoOut(m.geo, transfer)); m.geo = out.get(m.geo); }/* a shape that several guns share (Gfx.gunShape) stays one */
  return {asked, other};
}
// The model of a design that is only looked at (job.picture: a landing seen from near by), d and serial as fleetJob has them.
function pictureModel(d, serial) { return builtModels(d, {surfaces: !!serial.surfaces, picture: true}).asked; }
// The print of a bundled ship: over everything the page is given of it but its figures. d: its design loaded, mounted and compartmented as the fleet job does; figures: exampleFigures' {profile, displayStats}.
// finished: given the model as a file ships it (packModel).
function exampleShape(d, figures, finished) {
  const parts = [], serial = C.serialize(d), o = {surfaces: !!serial.surfaces, offset: figures.profile.surface?.offset, len: figures.profile.len}, put = v => {
    if (ArrayBuffer.isView(v)) { const b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); let a = 2166136261, c = 5381; for (let i = 0; i < b.length; i++) { a = Math.imul(a ^ b[i], 16777619); c = Math.imul(c, 33) ^ b[i]; } parts.push(b.length + ':' + (a >>> 0).toString(16) + (c >>> 0).toString(16)); }
    else if (Array.isArray(v)) { parts.push('['); for (const x of v) put(x); parts.push(']'); }
    else if (v && typeof v === 'object') { parts.push('{'); for (const k of Object.keys(v).sort()) if (v[k] !== undefined) { parts.push(k); put(v[k]); } parts.push('}'); }
    else parts.push(typeof v === 'number' ? String(v) : JSON.stringify(v) ?? 'null');
  };
  const m = builtModels(d, o), t = o.surfaces ? m.other : builtModels(d, {...o, trial: true}).asked;
  put(serial); put(m.asked); put(t); finished?.({geometry: m.asked, identity: JSON.stringify(serial)}); return parts.join('\n');/* the map of the hull is in the model */
}
// A bundled ship whose finished model is kept is answered from it, without its design being opened: {design, geometry, radial} as the job below answers them, with the figures that ship with the game. False: the job goes on.
async function keptModel(job, t0) {
  if (job.picture && job.key && !job.paint) {
    const m = job.noFile ? null : await shippedModel(job.key, true); if (!m?.geometry || !m.design) return false; const transfer = []; handOver(m.geometry, transfer);
    post({type: 'fleet', id: job.id, radial: null, stats: null, profile: null, exampleProfile: false, geometry: m.geometry, design: m.design, ms: now() - t0, cached: false, src: 'kept', geoCached: true, cacheSaved: true, profileSrc: null}, transfer); return true;
  }
  if (!job.key || job.paint || job.picture || job.trial && !job.prepareOnly || job.statsOnly || job.ground || !shapeOf(job.key)) return false;
  if (job.prepareOnly) {
    if (!(await shapeHas(job.key, 'm')) || !(await shapeHas(job.key, 't'))) return false;
    post(job.silent ? {type: 'fleet', id: job.id, src: 'kept', cacheSaved: true, geoCached: true, ms: now() - t0, profileSrc: null} : {type: 'fleet', id: job.id, radial: null, stats: null, profile: null, exampleProfile: false, geometry: null, design: null, ms: now() - t0, cached: false, src: 'kept', geoCached: true, cacheSaved: true, profileSrc: null}); return true;
  }
  const surfaces = !!exampleRow(job.key)?.model?.surface, needStats = !job.statsKnown && !(job.lite && !surfaces), known = job.profileKnown && !needStats, figures = known ? null : await exampleFigures(job.key, surfaces);
  if (!known && (!figures || needStats && !figures.displayStats)) return false;
  const kept = await shapeGet(job.key, 'm') || (job.noFile/* it was looked for a moment ago */ ? null : await shippedModel(job.key)); if (!kept?.geometry || !kept.identity && !kept.design) return false;
  const design = kept.design || JSON.parse(kept.identity), transfer = [], gid = 'g|k:' + job.key + '|m', own = kept.geometry.radial; delete kept.geometry.radial;/* it goes beside the model; a model of an older release has none */
  let radial = radialCache.get(gid); if (radial === undefined) { radial = own !== undefined ? own : await keptRadial(gid, kept.identity, kept.geometry, (figures?.profile || exampleRow(job.key)?.p)?.len, !C.solidFault(), {key: job.key, kind: 'm'}); radialCache.set(gid, radial); while (radialCache.size > RADIAL_CACHE_MAX) radialCache.delete(radialCache.keys().next().value); }
  handOver(kept.geometry, transfer);
  const how = surfaces ? 'prepared' : true;
  post({type: 'fleet', id: job.id, radial, stats: job.statsKnown ? null : figures?.displayStats || null, profile: job.profileKnown ? null : figures.profile, exampleProfile: how, geometry: kept.geometry, design, ms: now() - t0, cached: false, src: 'kept', geoCached: true, cacheSaved: true, profileSrc: job.lite && !surfaces ? null : surfaces ? 'prepared' : 'record'}, transfer);
  return true;
}
// The arrays of a finished model that go to the page without a copy; each once, however many meshes share it.
function handOver(geometry, transfer) { const all = new Set(); for (const m of Object.values(geometry.meshes)) if (m.geo) for (const k of ['pos', 'nor', 'uv', 'col', 'idx']) if (m.geo[k]) all.add(m.geo[k].buffer); transfer.push(...all); }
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
  // 2026-12-27 What a design is used as (ship.doctrine) changes no figure and no shape: it is left out of what the record is known by, and put back on the design that is answered.
  let doctrine = null;if (job.design?.doctrine) { const {doctrine: chosen, ...rest} = job.design;doctrine = chosen;job.design = rest; }
  if (await keptModel(job, t0)) return;
  if (job.prepareOnly && !(await diskOpen())) { post({type: 'fleet', id: job.id, src: 'unavailable', cacheSaved: false, ms: now() - t0}); return; }
  const djson = job.key ? '' : JSON.stringify(job.design), dkey = job.key ? 'k:' + job.key + (job.paint ? '#' + job.paint : '') : 'd:' + designHash(djson);
  let rec = job.made ? null : fleetBuilt.get(dkey), src = rec ? 'memory' : '', save = false;
  const matches = r => !djson || r.designJSON === djson || JSON.stringify(r.serial) === djson;
  if (rec && !matches(rec)) { rec = null; src = ''; }
  const complete = async r => !!(r?.profile && r.displayStats && r.serial && (job.statsOnly || (await diskGet('g|' + r.cacheId + (job.trial ? '|t' : '|m')))?.identity === JSON.stringify(r.serial)));
  if (rec && job.keptOnly && !(await complete(rec))) { rec = null; src = ''; }/* 2026-12-31 its figures were asked for before its model was made: the model is not made here (docs/planet-pick-memory-2026-12-31.md) */
  if (rec) fleetKeep([dkey, rec.alias], rec);
  else {
    rec = null;
    // v13 LOAD the disk cache: the record of this design, or (a repainted example) the plain example's build.
    if (!rec && !job.made) {
      let disk = await diskGet(dkey), fallback = false;
      if (disk && !matches(disk)) disk = null;
      if (!disk && job.key && job.paint) { disk = await diskGet('k:' + job.key); fallback = !!disk; }
      if (disk && disk.state) {
        const own = !fallback;
        rec = {d: null, cacheId: own ? disk.id : dkey, state: disk.state, paint: own ? null : job.paint, caches: own ? disk.caches || null : null, stats: own && disk.profile ? disk.stats : null, displayStats: own ? disk.displayStats || null : null, profile: own ? disk.profile || null : null, serial: own ? disk.serial || null : null, designJSON: own ? disk.designJSON : djson, slim: own && !!disk.slim};
        src = 'disk'; save = !(own && rec.profile && (rec.stats || rec.displayStats) && rec.serial);
        if (!own) { try { recShip(rec); rec.state = C.publicJSON(rec.d); rec.paint = null; } catch (e) { rec = null; } }
      }
    }
    // Prefer the completed disk bundle even when this design is open in the
    // editor: repacking its native graph/catalogue would repeat expensive work.
    const shown = lastStats?.profile && lastStats.gen === shipGen ? lastStats : shippedStats?.gen === shipGen && shippedStats.f.profile ? {S: null, displayStats: shippedStats.f.displayStats, profile: shippedStats.f.profile} : null;
    // (the records of calculations that a design carries are no part of what it is: the page has the shipped ones before the Worker has made its own)
    const bare = d => JSON.stringify({...d, name: undefined/* 2026-12-30 the page tells the Worker of a new name with the next edit alone: the ship is the same */, doctrine: undefined, structuralMaterial: undefined, armoredMaterial: undefined});
    const here = !rec && djson && ship && shown && (job.made || bare(C.serialize(ship)) === bare(job.design));
    if (job.keptOnly && !here && !(await complete(rec))) { post({type: 'fleet', id: job.id, src: 'none', ms: now() - t0}); return; }
    if (here && !job.made && typeof job.design.name === 'string' && ship.name !== job.design.name) { const was = ship.name, name = ship.name = job.design.name, called = o => o && o.name === was ? {...o, name} : o; Object.assign(shown, {S: called(shown.S), displayStats: called(shown.displayStats), profile: called(shown.profile)}); if (shown.profile?.craft?.name === was) shown.profile = {...shown.profile, craft: {...shown.profile.craft, name}}; if (shippedStats?.f?.profile && shown !== lastStats) shippedStats = {...shippedStats, f: {...shippedStats.f, displayStats: shown.displayStats, profile: shown.profile}}; }
    if (here) {
      // 2026-12-30 lean (a phone's trial of the design on the screen): the model is made from the editor's own ship and answered, and nothing else is: no packed copy of the ship's caches, no second model, no record on the
      // device (each a copy of all of it, made while the trial loads). The next trial makes the model again, a few seconds.
      const lean = !!(job.lean && job.trial), slim = !lean && !!job.slim/* a phone: the figures and the models are kept, not the caches (the ship is made again where another model of it is asked for) */;
      try { const state = lean ? '' : C.publicJSON(ship), caches = lean || slim ? null : packCaches(ship, {runtime: true});delete state.doctrine; rec = {d: ship/* 2026-11-27 (the trial of an Imperial on an iPhone): the editor's own ship, not a second copy rebuilt from its packed caches; nothing here edits it (the model works on a render clone where doors move) and the editor waits while the trial loads. The copy doubled the worker's ship for the whole trial (trialHold) */, state, caches, stats: shown.S, ...(shown.displayStats ? {displayStats: shown.displayStats} : {}), profile: shown.profile, serial: job.made ? C.serialize(ship) : job.design, ...(lean ? {lean} : {}), ...(slim ? {slim} : {})}; src = job.made ? 'made' : 'editor'; save = !lean; } catch (e) { rec = null; }
    }
    if (!rec) {
      const d = job.key ? await loadExample(job.key) : C.deserialize(job.design); delete d.consolidatedParts;/* additional save-format review (FAIL-a) */ if (job.paint) { d.paint = job.paint; if (job.paint !== 'republic') delete d.livery; }
      C.remount(d, {keepFitPose: true}); C.syncCompartments(d);/* 2026-11-25 (user「区画より先に砲を乗せる形にして」): the guns are mounted first and the compartments derived once; deriving them before as well gave the same ship in every example checked (docs/benchmarks/build-profile-2026-11-25/order-21-examples.md) */
      rec = {d, state: C.publicJSON(d), stats: null, profile: null, serial: null, ...(job.slim && job.key ? {slim: true} : {})}; src = 'built'; save = true;
    }
    if (!rec.serial) rec.serial = C.serialize(recShip(rec));
    if (typeof C.placementDraftStatus === 'function' && !C.placementDraftStatus(rec.serial).ok)
      throw Object.assign(new Error('配置の計算・修正が完了していない部品があります'), {code: 'placement-unresolved'});
    rec.cacheId ||= dkey; rec.designJSON ||= djson;
    rec.alias = 'd:' + designHash(JSON.stringify(rec.serial)); rec.surfaces = !!rec.serial.surfaces;
    const big = rec.lean || (rec.d ? rec.d.parts.length + rec.d.fits.length >= 3000 : rec.state.length > 4e6);
    if (!big) fleetKeep([dkey, rec.alias], rec);
  }
  // 2026-11-23 (user: 「データそのものにどのバージョンで作ったかを表示するようにして、現行のバージョンでなければ再生成、現行のバージョンならそのまま」)
  // An example's prepared profile (its catalogue row, made from this design by scripts/refresh-examples.cjs) is the ship's
  // profile while the row's whole model key is the current one; otherwise the figures are computed as for any design. The
  // row leaves out the surface meshes, so a surface design (or a repainted example) computes its own.
  let exampleProfile = false;
  if (!rec.profile && job.key && !job.paint) { const f = await exampleFigures(job.key, rec.surfaces); if (f?.displayStats) { rec.profile = f.profile; rec.displayStats = f.displayStats; rec.stats = null; exampleProfile = 'prepared'; save = true; } else if (f) { rec.profile = f.profile; exampleProfile = true; } }
  const lite = !!job.picture || !!job.lite && !rec.surfaces && (!!job.ground || rec.serial.shipClass !== 'vehicle')/* #201 a vehicle in space needs figures of its own */;
  // Figures and profile: the derived-data cache (design content + model key) before computing them.
  let derived = null, profileSrc = lite ? null : exampleProfile === 'prepared' ? 'prepared' : 'record';
  if (!lite && (!rec.profile || !rec.stats && !rec.displayStats)) {
    const id = await derivedId(job, djson), hit = await derivedGet(id);
    if (hit) { rec.profile = hit.profile; rec.displayStats = hit.displayStats; rec.stats = null; save = true; profileSrc = 'derived'; }
    else { const d = recShip(rec); rec.stats ||= C.computeStats(d); rec.profile = C.fleetProfile(rec.stats, d.name, d); save = true; derived = id; profileSrc = 'computed'; }
  }
  // Figures from the editor's incremental session (src 'editor') are not written to the derived cache, which
  // outlives the release: only figures computed from the loaded design are (physics review 2026-11-12).
  const {stats, profile, serial} = rec;
  let displayStats = null, geometry = null, stored = null, gid = null, shapeSaved = false;
  const shape = job.key && !job.paint && !job.picture && shapeOf(job.key) ? {key: job.key, kind: job.trial ? 't' : 'm'} : null;
  const transfer = [], records = [], identity = JSON.stringify(serial);
  if (!lite && (stats || rec.displayStats)) { if (!rec.displayStats) { rec.displayStats = statsOut(stats, recShip(rec)); save = true; } displayStats = rec.displayStats; }
  // 2026-12-26 #191 Where the library for solids cannot be used, the figures come from the older calculation. They serve this session and are stored nowhere: neither store's key tells them from the others.
  const keep = !C.solidFault() && !rec.lean;
  if (derived && displayStats && profile && keep) await derivedPut(derived, profile, displayStats);
  if (!job.statsOnly) {
    gid = 'g|' + rec.cacheId + (job.trial ? '|t' : job.picture ? '|p' : '|m');
    stored = shape && await shapeGet(shape.key, shape.kind) || await diskGet(gid) || (job.picture ? await diskGet('g|' + rec.cacheId + '|m') : null);
    if (stored?.identity !== identity) stored = null;
    geometry = stored && stored.geometry || null;
    if (geometry) handOver(geometry, transfer);
    else {
      const tg = now(), built = builtModels(recShip(rec), {surfaces: rec.surfaces, trial: !!job.trial, picture: !!job.picture, offset: profile?.surface?.offset, beamFeed: (stats || displayStats)?.beamFeed, len: (profile || rec.profile)?.len}, transfer);
      geometry = built.asked;
      const ms = Math.round(now() - tg);
      const other = built.other;
      // (a bundled ship's model goes to the store that outlives the release; a figure that not every request has, the beam's feed of a design without surfaces, keeps it out)
      if (shape && keep && !C.solidFault() && (rec.surfaces || !(stats || displayStats)?.beamFeed) && await shapePut(shape.key, shape.kind, {geometry, identity, ms})) { if (other) await shapePut(shape.key, job.trial ? 'm' : 't', {geometry: other, identity, ms}); shapeSaved = true; }
      else if (!rec.lean) { records.push({id: gid, geometry, identity, ms}); if (other) records.push({id: 'g|' + rec.cacheId + (job.trial ? '|m' : '|t'), geometry: other, identity, ms}); }
    }
  }
  if (!rec.caches && !rec.lean && !rec.slim) { rec.caches = packCaches(recShip(rec), {runtime: true}); save = true; }
  // 2026-12-23 #201 (user「大気圏内は生命維持に必要な電力や排熱もそこまで電力が必要にはならないはず」): a vehicle's own figures, the ones kept above, are those of the atmosphere it works in: the design
  // screen's and its trial's on the ground (job.ground). Any other request takes it into space (a fleet, the strategic map), where it needs the standing power of any design. Those second
  // figures are worked out on a copy and stay with the record in memory only.
  if (!lite && !job.ground && !job.prepareOnly && serial.shipClass === 'vehicle' && !(job.profileKnown && job.statsKnown) && rec.space === undefined) {
    const d = C.deserialize(JSON.parse(identity)); C.remount(d, {keepFitPose: true}); C.syncCompartments(d);
    if (C.worksInAir(d)) { const S = C.spaceStats(d); rec.space = {profile: C.fleetProfile(S, d.name, d), displayStats: statsOut(S, d)}; } else rec.space = null;
  }
  const inSpace = job.ground ? null : rec.space || null;
  if (save && !rec.lean) {
    const main = {id: rec.cacheId, state: rec.state, caches: rec.caches, stats: rec.stats, displayStats: rec.displayStats, profile: rec.profile, serial, designJSON: rec.designJSON, ...(rec.slim ? {slim: true} : {})};
    records.push(main);
    if (rec.alias !== rec.cacheId) records.push({id: rec.alias, alias: rec.cacheId});
  }
  const cacheSaved = records.length ? keep && !C.solidFault()/* the model as well: it is asked for in between */ && await (rec.slim ? putEach(records) : diskPutMany(records)) : !!stored || shapeSaved || src === 'disk';
  if (job.prepareOnly && job.silent) post({type:'fleet',id:job.id,src,cacheSaved,geoCached:!!stored,ms:now()-t0,profileSrc});
  // profileKnown/statsKnown: the page already holds this design's profile or figures (same design, same engine).
  else if (job.statsOnly) post({type: 'fleet', id: job.id, stats: inSpace?.displayStats || displayStats, profile: job.profileKnown ? null : inSpace?.profile || profile, design: doctrine ? {...serial, doctrine} : serial, ms: now() - t0, src, cacheSaved, profileSrc});
  else {
  // Not for a preparation (a save prepares both models and discards the reply). The cache keeps the most recent models.
  let radial = null; const own = geometry?.radial; if (geometry) delete geometry.radial;/* 2026-12-30 it goes beside the model */ if (geometry && gid && !job.prepareOnly && !job.picture) { radial = radialCache.get(gid); if (radial === undefined) { radial = own !== undefined ? own : await keptRadial(gid, identity, geometry, (profile || rec.profile)?.len, keep && !C.solidFault(), shape); radialCache.set(gid, radial); while (radialCache.size > RADIAL_CACHE_MAX) radialCache.delete(radialCache.keys().next().value); } else { radialCache.delete(gid); radialCache.set(gid, radial); } }
  post({type: 'fleet', id: job.id, radial, stats: job.statsKnown ? null : inSpace?.displayStats || displayStats, profile: job.picture/* only its model is looked at */ || lite && !exampleProfile || job.profileKnown ? null : inSpace?.profile || profile, exampleProfile, geometry, design: doctrine ? {...serial, doctrine} : serial, ms: now() - t0, cached: src === 'memory', src, geoCached: !!stored, cacheSaved, profileSrc}, transfer); }
  // A trial also reuses its cached machinery graph for its turret-ray context.
  if (job.trial && !job.statsOnly && !job.prepareOnly) { const rays = trialSurfaceShip(rec.slim && !rec.d ? JSON.parse(rec.state)/* 2026-12-30 where a gun may turn goes by the shapes alone: the rooms, which are not kept (slim), are not worked out again beside the trial that has begun */ : recShip(rec)); trialHold = {ship: rays, ctx: C.turretRayContext(rays), fits: new Map(rays.fits.map(f => [f.id, f]))}; }
  // Release the live ship graph and the full statistics (the display figures and
  // the profile answer later requests); size the kept record for the budget.
  rec.d = null;
  if (rec.displayStats && rec.profile && rec.serial) rec.stats = null;
  // Measured again whenever a profile, packed caches or display figures were added since the last
  // measure (a lite record later completed), so fleetKeep's byte bound counts the record as it is now.
  const bytesKey = (rec.profile ? 1 : 0) + (rec.caches ? 2 : 0) + (rec.displayStats ? 4 : 0) + (rec.space ? 8 : 0);
  if ((!rec.bytes || rec.bytesKey !== bytesKey) && fleetBuilt.has(dkey)) { rec.bytes = cacheBytes({state: rec.state, caches: rec.caches, profile: rec.profile, displayStats: rec.displayStats, space: rec.space, serial: rec.serial}); rec.bytesKey = bytesKey; }
  if (fleetBuilt.has(dkey)) fleetKeep([], rec);
}

function handleOp(job) {
  applyState(job); stateGen = null;
  C.syncCompartments(ship);
  let result = null;
  switch (job.op) {
    case 'fillHangars': result = C.fillHangars(ship, ...job.args); break;
    case 'surfaceAuto': result = C.autoConfigureSurfaces(ship, job.args?.[0] || {}); break;
    default: throw new Error('unknown operation ' + job.op);
  }
  if (!result) stateGen = job.gen; // nothing found, nothing changed: this is still the design of that generation, whose plates may be asked for next
  post({type: 'op', id: job.id, result, state: C.publicJSON(ship)});
}

// 2026-12-28 (docs/stat-hexagon-2026-12-28.md) The craft a carrier sends out in its first minute (Rts.launchMinute), for the performance hexagon: {key} an example, or {record: {info, p, faction}} the design being edited. A
// few milliseconds at a time beside the queue, and only while nothing else is asked: somebody's edit never waits for it. (In the editor's own Worker: a second one would take a phone's memory.)
const launchJobs = [];let launchRunning = false, launchOwn = null/* the design as it was edited last: a count of an earlier state is given up */;
async function launchPump() {
  if (launchRunning) return; launchRunning = true;
  try {
    while (launchJobs.length) {
      const job = launchJobs.shift(), late = () => !!job.record && job.id !== launchOwn;
      try {
        const steps = Rts.launchMinuteSteps(job.record || exampleRow(job.key)); let r = {done: false}, t = now();
        while (!r.done && !late()) { while (running || queue.length) { await new Promise(go => setTimeout(go, 30)); t = now(); } r = steps.next(); if (!r.done && now() - t > 12) { await phaseYield(); t = now(); } }
        post({type: 'launches', id: job.id, out: r.done ? r.value?.out || 0 : null, n: r.value?.n || 0});
      } catch (e) { post({type: 'error', job: job.type, id: job.id, message: String(e && e.message || e), stack: String(e && e.stack || '')}); }
    }
  } finally { launchRunning = false; }
}

async function pump() {
  if (running) return; running = true;
  try {
    while (queue.length) {
      const from = busyFrom = now();
      await runJob(queue.shift(), async job => {
        if (job.type === 'update') await handleUpdate(job);
        else if (job.type === 'build') await handleBuild(job);
        else if (job.type === 'fleet') await handleFleet(job);
        else if (job.type === 'figures') await handleFigures(job);
        else if (job.type === 'craftPrice') handleCraftPrice(job);
        else if (job.type === 'placement') await handlePlacement(job);
        else if (job.type === 'trenchArmament') await handleTrenchArmament(job);
        else if (job.type === 'trialRays') handleTrialRays(job);
        else if (job.type === 'trialEnd') { trialHold = null; await figuresOwedPass(); }
        else if (job.type === 'op') handleOp(job);
        else if (job.type === 'hullPlates') { if (ship && stateGen != null && view.plates) await platesPass(); }
        else if (job.type === 'handOver') await passShipOn(job);
        else if (job.type === 'takeOver') await takeShipOver(job);
        else if (job.type === 'make') await makeShip(job);
        else if (job.type === 'goOn') await goOn(job.gen);
        else if (job.type === 'ping') post({type: 'pong', id: job.id});
      });
      busyMs += now() - from; busyFrom = 0; if (now() - from > 1000) post({type: 'worked', ms: worked()});/* the page puts a Worker away that has worked long, whatever it was (engineRenewSoon) */
    }
    C.solidRest?.();/* 2026-12-30 nothing is asked: the solids' library gives its memory back */
  } finally { running = false; }
}
function receive(msg) {
  if (!msg || !msg.type) return;
  if (msg.type === 'cancelPlacement') { cancelPlacement(msg); return; }
  if (msg.type === 'wireReset') { wire = null; return; }/* the editor could not put an answer together: the next one is sent whole */
  if (msg.type === 'placementGeneration') { placementGeneration(msg); return; }
  if (msg.type === 'hullPlates') { view = {...view, plates: true}; for (const j of queue) if (j.type === 'update') j.view = {...(j.view || view), plates: true}; }/* #205 the see-through view was turned on: an update that is under way makes them too, and one that was sent before and still waits here */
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
  if (msg.type === 'launches') { if (msg.record) launchOwn = msg.id; launchJobs.push(msg); launchPump(); return; }
  if (msg.type === 'update') {
    // Only the newest design matters; merge the dirty flags of skipped edits.
    const old = queue.find(j => j.type === 'update');
    if (old) { old.what = Array.from(new Set([...(old.what || []), ...(msg.what || [])])); old.reset = old.reset || msg.reset; Object.assign(old, {gen: msg.gen, designId: msg.designId/* 2026-12-25 review: an undo to another design that catches up with a waiting edit is that design's; with the edit's id its plates were taken for already sent */, state: msg.state, view: msg.view || old.view, stats: msg.stats, kept: msg.kept, info: msg.info, statsDelay: msg.statsDelay}); }
    else queue.push(msg);
    // An edit should not wait for the previous generation's stats debounce.
    if (wakeStats) wakeStats();
  } else if (msg.type === 'fleet' && msg.picture) {
    // 2026-12-26 a vehicle or landing craft for the ground battle (seconds each) goes ahead of the ships' models that wait (up to minutes each): somebody is about to look at it.
    const i = queue.findIndex(j => j.type === 'fleet' && !j.picture); if (i < 0) queue.push(msg); else queue.splice(i, 0, msg);
  } else if (msg.type === 'figures') {
    // A battle waits for these alone: ahead of the ships' models (the page asks the placement worker first, which makes none).
    const i = queue.findIndex(j => j.type === 'fleet'); if (i < 0) queue.push(msg); else queue.splice(i, 0, msg);
  } else queue.push(msg);
  pump();
}

// ---------- hosting ----------
function listenWorker(scope) {
  inlineHost = false;
  post = (msg, transfer = []) => {
    // 2026-12-30 A battle's profile goes to the page with its faces in one block (Core.packFaces); the editor's own figures (stats) go piece by piece and keep the pieces that did not change (YardWire).
    if (msg.profile && (msg.type === 'fleet' || msg.type === 'figures')) msg = {...msg, profile: C.packFaces(msg.profile, transfer = [...transfer || []])};
    scope.postMessage(msg, transfer);
  };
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
return {exampleShape, pictureModel, packModel, unpackModel, designPatch, patchDesign, shapes: SHAPES, listenWorker, connectInline, packCaches, disk: DISK, fleetRecordSizes, abandoned, loadExample, derived: DERIVED, statsOut, displayProjectionHash, loadPreparedFigures, preparedReplacer, preparedReviver};
})();
if (typeof self !== 'undefined' && typeof window === 'undefined' && typeof importScripts === 'function' && self.__ksWorker) YardEngine.listenWorker(self);

/* Interface-side connection to the engine: a worker built from this page's
   own sources, or the same engine inline when workers are unavailable. */
const YardEngineClient = (() => {
'use strict';
let send = null, mode = 'none', worker = null, nextId = 1, readyResolve, sources = null;
const handlers = {}, waiting = new Map(), wire = YardWire.decoder();
let laterModels = Promise.resolve(); /* what is made for a landing that may come: when no ship of the battle is waited for */
let placementWorker = null, placementBoot = null, placementUnavailable = false;
const placementWaiting = new Set(), placementGenerations = new Map();
const placementCancellations = new Map();
const ready = new Promise(r => { readyResolve = r; });
let heard = Date.now();// when the Worker last sent anything
function dispatch(msg) {
  heard = Date.now(); if (!msg || !msg.type) return;
  if (msg.$wire) try { wire.decode(msg); } catch (e) { console.error(e); send?.({type: 'wireReset'}); handlers.restart?.(); return; }/* 2026-12-28 every answer, a late one too: its pieces are what the next ones leave out */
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
// 2026-12-31: where the page says that it would not live through that (handlers.lost: a phone with a great design on the stocks), the inline engine does not take over: the page is told that the work has stopped, and a Worker is there for whatever is asked next.
const ENGINE_RESTARTS = 2;
let restarts = 0;
let restarting = false;
function fail(asked = false/* the player asked for a new start: again() */) {
  if (restarting) return;
  heard = Date.now();
  try { worker?.terminate(); } catch (e) {}
  placementFail(new Error('engine restarted'));
  for (const [id, w] of waiting) w.reject(new Error('engine restarted'));
  waiting.clear();
  const factory = globalThis.KSBoot?.createBackgroundWorker;
  const lost = !asked && restarts >= ENGINE_RESTARTS && !!(factory || sources) && !!handlers.lost?.();
  if (asked || lost) restarts = 0; else restarts++;
  if (restarts <= ENGINE_RESTARTS && (factory || sources)) {
    restarting = true; worker = null; const queue = []; send = (m, tr) => queue.push([m, tr]);
    Promise.resolve().then(() => factory ? factory.call(globalThis.KSBoot) : bootWorker(sources)).then(w => {
      w.onmessage = (e) => dispatch(e.data);
      w.onerror = (e) => { e.preventDefault?.(); console.error('engine worker failed', e.message); fail(); };
      restarting = false; worker = w; mode = 'worker'; placementUnavailable = false; send = (m, tr) => w.postMessage(m, tr || []);
      for (const [m, tr] of queue) w.postMessage(m, tr || []);
    }).catch(e => { restarting = false; console.warn('engine worker restart failed, running inline:', e?.message); inline(); for (const [m, tr] of queue) send(m, tr); });
  } else inline();
  const h = handlers.restart; if (h && !lost) h(asked ? 'asked' : 'ended');
}
// The Worker that no longer answers is ended and the design is worked out anew by another one.
function again() { if (mode !== 'worker' || renewing) return false; renewLost = false; fail(true); return true; }
// 2026-12-30 One Worker for another, with the ship on the stocks taken over (passShipOn, takeShipOver above): true when the new one stands where the old one stood. What is posted meanwhile waits and is then done by whichever is there.
// Not while an answer is owed, nor where there is no store on the device: then nothing has changed. A new Worker that finds no record is sent the whole design, as after a restart.
const HAND_WAIT = 180000;/* ★ ms: 340 MB of a Bellator go through the device's store (2 to 14 s on a computer); given up too early, the whole design is worked out again, and by one Worker alone */
let renewing = false, renewLost = false/* a new Worker once found no record: no more of it on this page */;
async function renew(gen) {
  const factory = globalThis.KSBoot?.createBackgroundWorker;
  if (mode !== 'worker' || restarting || renewing || renewLost || waiting.size || !worker || !(factory || sources)) return false;
  renewing = true; const old = worker, sendOld = send, held = [], hold = (m, tr) => { held.push([m, tr]); }, key = Math.random().toString(36).slice(2) + Date.now().toString(36); send = hold;
  const ask = (w, m, ms) => new Promise(resolve => { const id = nextId++, t = setTimeout(() => { waiting.delete(id); resolve(null); }, ms), end = r => { clearTimeout(t); resolve(r); }; waiting.set(id, {resolve: end, reject: () => end(null)}); w.postMessage({...m, id, key, gen}); });
  const flush = () => { renewing = false; for (const [m, tr] of held.splice(0)) send(m, tr); };
  const said = await ask(old, {type: 'handOver'}, HAND_WAIT);
  if (worker !== old || send !== hold) { flush(); return false; }
  if (!said?.ok) { send = sendOld; flush(); return false; }
  restarting = true; worker = null; try { old.terminate(); } catch (e) {}
  if (placementWorker && !placementWaiting.size) { placementFail(); placementUnavailable = false; }
  let w = null, took = null;
  try {
    w = await (factory ? factory.call(globalThis.KSBoot) : bootWorker(sources));
    w.onmessage = e => dispatch(e.data); w.onerror = e => { e.preventDefault?.(); console.error('engine worker failed', e.message); fail(); };
    worker = w; took = await ask(w, {type: 'takeOver'}, HAND_WAIT);
  } catch (e) { console.warn('engine worker could not be renewed:', e?.message); }
  restarting = false;
  if (!w || worker !== w) { renewing = false; held.length = 0; fail(); return false; }
  send = (m, tr) => w.postMessage(m, tr || []);
  if (!took?.ok) { renewLost = true; handlers.restart?.(); }
  flush(); return !!took?.ok;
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
// 2026-12-30 (docs/fleet-own-design-2026-12-30.md) heavy(ask): given by the page; the pace at which a great design of the player's own is made for a battle on this device, or nothing. Such a design is taken from what is kept, or made by Workers of its own, one
// after another (makeShip above) and one design at a time: none of them lives on, and the Worker of the design screen goes on with its own ship.
let heavy = null, making = Promise.resolve();
const MAKE_BOX = 'ks-handover-2';
async function makeApart({lean, ...payload}, pace) {
  const kept = await request('fleet', {...payload, ...(lean ? {lean} : {slim: true})/* lean: from the ship on the design screen, and nothing is kept of it; what is made here is kept, for the Worker that stays takes it from the device */, keptOnly: true}); if (kept.src !== 'none') return kept;
  const boot = () => { const factory = globalThis.KSBoot?.createBackgroundWorker; return factory ? factory.call(globalThis.KSBoot) : bootWorker(sources); }, key = Math.random().toString(36).slice(2) + Date.now().toString(36), gen = 1;
  let w = await boot(), id = 0, lost = false;
  const say = (m, types, ms) => new Promise((resolve, reject) => {
    const own = ++id, t = ms && setTimeout(() => resolve(null), ms), done = f => v => { clearTimeout(t); f(v); };
    w.onmessage = e => { const m = e.data; if (m.type === 'error') done(reject)(Object.assign(new Error(m.message), {stack: m.stack}, m.code ? {code: m.code} : {})); else if (types.includes(m.type) && (m.id == null || m.id === own)) done(resolve)(m); };
    w.onerror = e => { e.preventDefault?.(); lost = true; done(reject)(new Error(e.message || 'worker error')); }; w.postMessage({...m, id: own, gen});
  });
  const change = async () => {
    await new Promise(go => setTimeout(go, pace.rest)); if (!(await say({type: 'handOver', box: MAKE_BOX, key}, ['handOver'], 60000))?.ok) return;/* no store on the device: the same one goes on */
    w.terminate(); w = await boot(); if (!(await say({type: 'takeOver', box: MAKE_BOX, key}, ['takeOver'], 60000))?.ok) { lost = true; throw new Error('the ship was not passed on'); }
  };
  try {
    let m = await say({type: 'make', design: payload.design, apart: true, pace}, ['apart', 'made']); while (m.type === 'apart') { await change(); m = await say({type: 'goOn'}, ['apart', 'made']); }
    if (!payload.statsOnly) await change();
    const flown = payload.trial && !payload.prepareOnly && !payload.statsOnly/* what is flown is asked by the ray where its guns may turn, of the Worker that stays: that one takes the finished model from the device */, r = await say({...payload, type: 'fleet', slim: true, made: true, ...(flown ? {prepareOnly: true, silent: true} : {})}, ['fleet']);
    if (!flown) return r; w.terminate(); return await request('fleet', {...payload, slim: true, whole: true});
  } catch (e) { if (!lost) throw e; console.warn('a design could not be made by several Workers:', e.message); w.terminate(); return request('fleet', {...payload, slim: true, whole: true}); } finally { w.terminate(); }
}
// 2026-12-31 (docs/planet-pick-memory-2026-12-31.md) A bundled ship on a phone: its model is taken from what the device keeps, or made by Workers of its own that are ended after it, one ship at a time, as a great design of the player's is. The Worker that
// stays used to make them, and what it had let lie stayed with it: 1 GB after a few ships, beside the page and the Worker that reads the figures.
async function exampleApart(payload, pace) {
  const kept = await readApart('fleet', {...payload, keptOnly: true}).catch(() => ({src: 'none'}))/* by the Worker that reads the figures: it is replaced after a few, and the one that stays, which used to look, held 0.6 GB after thirty ships */; if (kept.src !== 'none') return kept;
  let w = null, lost = true;
  const answer = () => new Promise((resolve, reject) => {
    w.onmessage = e => { const m = e.data; if (m.type === 'error') reject(Object.assign(new Error(m.message), {stack: m.stack}, m.code ? {code: m.code} : {})); else if (m.type === 'fleet') resolve(m); };
    w.onerror = e => { e.preventDefault?.(); lost = true; reject(new Error(e.message || 'worker error')); };
  });
  try {
    const factory = globalThis.KSBoot?.createBackgroundWorker; w = await (factory ? factory.call(globalThis.KSBoot) : bootWorker(sources)); lost = false; pace.used = true;
    const made = answer(); w.postMessage({...payload, type: 'fleet', id: 1, slim: true, noFile: true}); return await made;
  } catch (e) { if (!lost) throw e; console.warn('a bundled ship could not be made by a Worker of its own:', e.message); w?.terminate(); return request('fleet', {...payload, whole: true, noFile: true}); } finally { w?.terminate(); }
}
// The Worker that reads figures and finished models (and answers for placements): on a phone it is asked for one ship at a time, another one goes on after a few (what it has read and let go stays with it, 650 MB after fourteen), and it is put away once nothing is left to do.
const FIGURES_EACH = 4; let reading = Promise.resolve(), read = 0, figuresRest = 0;
function figuresAway() { if (!placementWorker || placementWaiting.size) return; placementFail(); placementUnavailable = false; read = 0; }
function readApart(type, payload) {
  clearTimeout(figuresRest); const r = reading.then(() => request(type, {...payload, whole: true, reader: true}));
  const last = reading = r.catch(() => {}).then(() => { if (++read >= FIGURES_EACH) figuresAway(); if (reading === last) { clearTimeout(figuresRest); figuresRest = setTimeout(figuresAway, 400); } }); return r;
}
function request(type, payload = {}, transfer) {
  if (type === 'fleet' && heavy && payload.design && mode === 'worker' && !payload.picture && !payload.keptOnly && !payload.whole) { const pace = heavy(payload); if (pace) { const r = making.then(() => makeApart(payload, pace)); making = r.catch(() => {}); return r; } }
  if (type === 'figures' && mode === 'worker' && !payload.whole && heavy?.(payload)) return readApart('figures', payload);
  if (type === 'fleet' && heavy && payload.key && mode === 'worker' && !payload.picture && !payload.trial && !payload.prepareOnly && !payload.ground && !payload.keptOnly && !payload.whole) { const pace = heavy(payload); if (pace) { const r = making.then(() => exampleApart(payload, pace)); making = r.catch(() => {}).then(() => pace.used && new Promise(go => setTimeout(go, pace.rest)))/* what an ended Worker held is given back a moment later */; return r; } }
  // ahead: {needed: a promise that the landing has begun, begun, left: the battle was left}
  if (type === 'fleet' && payload.ahead) {
    const {ahead, ...rest} = payload; if (!rest.key || mode !== 'worker' || !heavy?.(rest)) return request(type, rest, transfer); payload = rest;
    const turn = async () => { for (let m = null; m !== making && !ahead.begun && !ahead.left;) { m = making; await Promise.race([m, ahead.needed]); } if (ahead.left) throw new Error('the battle was left'); if (ahead.begun) return request(type, payload); const pace = heavy(payload) || {rest: 0}, r = exampleApart(payload, pace); making = r.catch(() => {}).then(() => pace.used && new Promise(go => setTimeout(go, pace.rest))); return r; };
    const r = Promise.race([laterModels, ahead.needed]).then(turn); laterModels = r.catch(() => {}); return r;
  }
  const id = nextId++;
  const operationKey = JSON.stringify([payload.designId, payload.operationId]), cancellation = placementCancellations.get(operationKey) || 0;
  return ready.then(async () => {
    const dedicated = type === 'placement' || payload.reader || type === 'figures'/* 2026-12-28 read beside a model that is being made, never behind it */ ? await preparePlacement() : null;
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
return {start, renew, again, post, request, heavy(f) { heavy = f; }, preparePlacement, ready, on(type, fn) { handlers[type] = fn; }, get mode() { return mode; }, get heard() { return heard; }, get busy() { return renewing || restarting; }};
})();
