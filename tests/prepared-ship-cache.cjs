const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict'), {test} = require('node:test'), {performance} = require('node:perf_hooks'), {createHash} = require('node:crypto');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..'));
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), plain = x => JSON.parse(JSON.stringify(x));

// Transactions clone on put, commit asynchronously, and discard staged writes
// on abort. The same database survives replacement engine/Worker instances.
// One store map per database name, as in a browser (ks-built and ks-derived are separate databases); .stores is
// the ks-built database's stores, which the tests inspect.
function database({quota = false} = {}) {
  const dbs = new Map();
  const named = dbName => { if (!dbs.has(dbName)) dbs.set(dbName, oneDatabase({quota})); return dbs.get(dbName); };
  return {get stores() { return named('ks-built').stores; }, open(dbName = 'ks-built') { return named(dbName).open(); }};
}
function oneDatabase({quota = false} = {}) {
  const stores = new Map(), later = f => setTimeout(f, 0);
  const getStore = name => { if (!stores.has(name)) stores.set(name, new Map()); return stores.get(name); };
  const db = {close() {}, transaction() {
    let aborted = false; const changes = [], tx = {abort() { aborted = true; tx.onabort?.({preventDefault() {}}); }, objectStore(name) {
      const store = getStore(name);
      return {
        put(value) { if (quota) throw Error('QuotaExceededError'); changes.push(() => store.set(value.id, structuredClone(value))); return {}; },
        delete(id) { changes.push(() => store.delete(id)); return {}; },
        get(id) { const q = {}; later(() => { q.result = structuredClone(store.get(id)); q.onsuccess?.(); }); return q; },
        getAll() { const q = {}; later(() => { q.result = structuredClone([...store.values()]); q.onsuccess?.(); }); return q; },
      };
    }};
    later(() => later(() => { if (!aborted) { for (const change of changes) change(); tx.oncomplete?.(); } })); return tx;
  }};
  return {stores, open() { const q = {}; later(() => { if (!stores.size) { q.result = {createObjectStore: getStore}; q.onupgradeneeded?.(); } q.result = db; q.onsuccess?.(); }); return q; }};
}
// saved: {key: design} examples given as saved designs (data/examples/<key>/design.json.gz in the game):
// registered in YardFleetData.blueprints and read through KS_READ_ASSET, as the engine opens every example.
function savedAssets(saved) {
  const zlib = require('node:zlib'), files = {}, rows = {};
  for (const [key, design] of Object.entries(saved || {})) { const raw = Buffer.from(JSON.stringify(design)), gz = zlib.gzipSync(raw), url = 'fixtures/' + key + '/design.json.gz'; files[url] = gz; rows[key] = {url, sha256: createHash('sha256').update(gz).digest('hex'), jsonSha256: createHash('sha256').update(raw).digest('hex')}; }
  return {files, rows};
}
function engine(idb, {changedSource = false, transfer = false, saved = null, noLibrary = false, failing = null} = {}) {
  const assets = savedAssets(saved);
  const cx = vm.createContext({console, performance, setTimeout, clearTimeout, structuredClone, URL, crypto: globalThis.crypto, ...(idb ? {indexedDB: idb} : {}), importScripts() {}, Blob, Response, DecompressionStream, TextDecoder, TextEncoder, KS_READ_ASSET: async url => new Blob([assets.files[url]])});
  const files = ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js'];
  cx.KS_SOURCE_STAMP = createHash('sha256').update(files.map(read).join('') + read('js/engine.js') + (changedSource ? 'changed' : '')).digest('hex').slice(0, 20);
  if (noLibrary) vm.runInContext('delete globalThis.WebAssembly;', cx); // the library for solids cannot run (js/core.js solidApi)
  for (const f of files) vm.runInContext(read(f), cx, {filename: f});
  // failing: {from}: the library's cuts and joins fail from that call on (calls: their number so far), as where its memory runs out in the middle of a job.
  if (failing) { failing.calls = 0; cx.__failing = failing; vm.runInContext(`{const F=__failing,get=SolidLibrary.get;let last=null;SolidLibrary.get=function(){const m=get.call(SolidLibrary);if(m===last)return m;last=m;
    for(const n of ['union','difference','intersection']){const f=m.Manifold[n];m.Manifold[n]=function(...a){if(F.calls++>=F.from)throw new WebAssembly.RuntimeError('unreachable');return f.apply(this,a);};}return m;};}`, cx); }
  cx.__savedRows = assets.rows; vm.runInContext('YardFleetData.blueprints = Object.assign(YardFleetData.blueprints || {}, __savedRows);', cx);
  vm.runInContext(read('js/engine.js').split('/* Interface-side connection')[0], cx, {filename: 'js/engine.js'});
  const {C, G, E} = vm.runInContext('({C:Core,G:Gfx,E:YardEngine})', cx), pending = new Map(), messages = []; let id = 0;
  const scope = {postMessage(message, buffers = []) {
    const msg = transfer ? structuredClone(message, {transfer: buffers}) : message; messages.push(msg);
    const waiting = pending.get(msg.id); if (!waiting) return;
    pending.delete(msg.id); msg.type === 'error' ? waiting.reject(Error(msg.message)) : waiting.resolve(msg);
  }};
  E.listenWorker(scope);
  return {C, G, E, messages, request(payload) { return new Promise((resolve, reject) => { const next = ++id; pending.set(next, {resolve, reject}); scope.onmessage({data: {...payload, id: next}}); }); }};
}
function design(C) {
  const s = C.deserialize(C.serialize(C.newShip({L: 160, W: 100, H: 80, assembly: true}, 'Prepared cache fixture')));
  s.parts = []; s.fits = []; s.armor = {hull: 0, cit: 0}; s.detail = 0; s.nextId = 1;
  C.placePart(s, 'struct', [80, 40, 30], [80, 40, 24], {form: 'box'}, false);
  return C.serialize(s);
}
function meshDigest(g) {
  const hash = createHash('sha256');
  for (const key of Object.keys(g.meshes).sort()) {
    hash.update(key); const mesh = g.meshes[key].geo;
    if (mesh) for (const field of ['pos', 'nor', 'uv', 'col', 'idx']) if (mesh[field]) hash.update(Buffer.from(mesh[field].buffer, mesh[field].byteOffset, mesh[field].byteLength));
  }
  return hash.digest('hex');
}
function forbidRebuilds(e) {
  for (const key of ['syncCompartments', 'remount', 'computeStats', 'fleetProfile']) e.C[key] = () => assert.fail('warm cache called ' + key);
  e.G.fleetGeometry = () => assert.fail('warm cache rebuilt the 3D model');
}

test('completed figures and every mesh survive a new Worker without any physics or mesh rebuild', async () => {
  const db = database(), cold = engine(db, {transfer: true}), input = design(cold.C);
  const first = await cold.request({type: 'fleet', design: input});
  assert.equal(first.src, 'built'); assert.equal(first.cacheSaved, true); const digest = meshDigest(first.geometry);
  assert.ok([...db.stores.get('rec').values()].some(r => r.geometry), 'even a quickly generated mesh is committed before the response');
  const warm = engine(db, {transfer: true}); forbidRebuilds(warm);
  const second = await warm.request({type: 'fleet', design: input});
  assert.equal(second.src, 'disk'); assert.equal(second.geoCached, true); assert.equal(meshDigest(second.geometry), digest);
  assert.deepEqual(plain(second.stats), plain(first.stats)); assert.deepEqual(plain(second.profile), plain(first.profile));
  const third = await warm.request({type: 'fleet', design: input});
  assert.equal(third.src, 'memory'); assert.equal(third.geoCached, true); assert.equal(meshDigest(third.geometry), digest, 'transferred buffers must not detach the saved model');
  const figures = await warm.request({type: 'fleet', design: input, statsOnly: true});
  assert.deepEqual(plain(figures.profile), plain(first.profile)); assert.equal(figures.geometry, undefined);
});

// 2026-12-26 #191 (review): the figures of a session in which the library for solids cannot be used come from the older calculation. Both stores kept them as current ones, and a later session with the library took them from there.
test('figures worked out without the library for solids serve their session and are stored nowhere; the next one with the library works them out itself', async () => {
  const db = database(), warn = console.warn; console.warn = () => {};
  try {
    const old = engine(db, {noLibrary: true}), input = design(old.C), first = await old.request({type: 'fleet', design: input});
    assert.ok(first.profile && first.stats && Object.keys(first.geometry.meshes).length, 'the ship can be used'); assert.equal(first.stats.olderSolids, true); assert.equal(first.cacheSaved, false);
    assert.equal(old.C.solidFault(), true); assert.equal((await old.request({type: 'fleet', design: input})).src, 'memory');
    assert.equal((await old.request({type: 'craftPrice', design: input})).price.olderSolids, true);
    const derived = await new Promise(resolve => { const q = db.open('ks-derived'); q.onsuccess = () => { const r = q.result.transaction().objectStore('rec').getAll(); r.onsuccess = () => resolve(r.result); }; });
    assert.equal([...(db.stores.get('rec')?.values() || [])].length, 0); assert.equal(derived.length, 0);
    const now = engine(db), next = await now.request({type: 'fleet', design: input});
    assert.equal(next.src, 'built'); assert.equal(next.profileSrc, 'computed'); assert.equal(next.cacheSaved, true); assert.equal('olderSolids' in next.stats, false);
    assert.equal('olderSolids' in (await now.request({type: 'craftPrice', design: input})).price, false);
    const third = await engine(db).request({type: 'fleet', design: input}); assert.equal(third.src, 'disk');
    // What was stored with the library is used where it cannot run.
    const kept = await engine(db, {noLibrary: true}).request({type: 'fleet', design: input}); assert.equal(kept.src, 'disk'); assert.deepEqual(plain(kept.profile), plain(next.profile));
  } finally { console.warn = warn; }
});

// 2026-12-27 #191 (second review): the library that fails while a job is under way. At every call at which it can fail the reply can be used, and what is stored is what a session with the library stores, or nothing.
test('the library for solids fails in the middle of a job: the reply says so, and nothing of the older calculation is stored', async () => {
  const warn = console.warn; console.warn = () => {};
  try {
    const all = async (db, store = 'rec') => (await new Promise(resolve => { const q = db.open('ks-derived'); q.onsuccess = () => { const r = q.result.transaction().objectStore(store).getAll(); r.onsuccess = () => resolve(r.result); }; })).filter(Boolean);
    const body = C => { const d = C.deserialize(design(C)); for (let i = 0; i < 3; i++) C.placePart(d, 'struct', [80 + 25 * i, 55, 30], [40, 30, 20], {form: 'box'}, false); return C.serialize(d); };
    const settled = () => new Promise(resolve => setTimeout(resolve, 200)); // a built design is stored after the reply
    const jobs = [
      {name: 'fleet', of: input => ({type: 'fleet', design: input}), says: r => r.stats.olderSolids},
      {name: 'craftPrice', of: input => ({type: 'craftPrice', design: input}), says: r => r.price.olderSolids},
      {name: 'build', of: () => ({type: 'build', key: 'mid'}), says: null /* the design alone, no figures */, at: calls => [0, calls >> 1]},
    ];
    const input = plain(body(engine(null).C)), saved = {mid: JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root, 'data/examples/dreadnaught/design.json.gz'))))}; // a small body is put together without the library: a whole ship, with decks and guns
    for (const job of jobs) {
      const sound = database(), counted = {from: Infinity}, whole = engine(sound, {failing: counted, saved}), r0 = await whole.request(job.of(input)), calls = counted.calls;
      assert.ok(!job.says?.(r0) && !whole.C.solidFault()); assert.ok(calls > 2, job.name + ': calls ' + calls);
      await settled(); const good = new Set((await all(sound)).map(x => JSON.stringify(plain(x)))), full = [...(sound.stores.get('rec')?.values() || [])].length;
      for (const from of new Set(job.at ? job.at(calls) : [0, 1, calls >> 1, calls - 1])) {
        const db = database(), e = engine(db, {failing: {from}, saved}), r = await e.request(job.of(input)), at = `${job.name}, from call ${from} of ${calls}`;
        assert.equal(e.C.solidFault(), true, at); if (job.says) assert.equal(job.says(r), true, at + ': the reply says so');
        if (job.name === 'fleet') { assert.equal(r.cacheSaved, false, at); assert.ok(Object.keys(r.geometry.meshes).length, at); }
        await settled(); assert.equal([...(db.stores.get('rec')?.values() || [])].length, 0, at + ': nothing stored'); assert.ok((await all(db)).every(x => good.has(JSON.stringify(plain(x)))), at + ': no other figures');
        const next = engine(db, {saved}), n = await next.request(job.of(input)); assert.ok(!job.says?.(n), at + ': the next session works them out'); if (job.name === 'fleet') assert.deepEqual(plain(n.stats), plain(r0.stats), at); if (job.name === 'build') assert.equal(n.state, r0.state, at);
      }
      if (job.name !== 'craftPrice') assert.ok(full > 0, job.name + ': a sound job stores');
    }
  } finally { console.warn = warn; }
});

test('canonical blueprint aliases reuse the original profile and geometry instead of rebuilding another copy', async () => {
  const db = database(), cold = engine(db), input = {...design(cold.C), ignoredLegacyField: true};
  const first = await cold.request({type: 'fleet', design: input});
  assert.notEqual(JSON.stringify(input), JSON.stringify(first.design));
  const warm = engine(db); forbidRebuilds(warm);
  const second = await warm.request({type: 'fleet', design: plain(first.design)});
  assert.equal(second.src, 'disk'); assert.equal(second.geoCached, true);
  assert.deepEqual(plain(second.profile), plain(first.profile)); assert.equal(meshDigest(second.geometry), meshDigest(first.geometry));
});

test('a warm trial restores machinery caches and is immediately ready for turret-ray requests', async () => {
  const db = database(), cold = engine(db), input = design(cold.C);
  const first = await cold.request({type: 'fleet', design: input, trial: true});
  const warm = engine(db); forbidRebuilds(warm);
  const second = await warm.request({type: 'fleet', design: input, trial: true});
  const rays = await warm.request({type: 'trialRays', ids: [], dirs: []});
  assert.equal(second.geoCached, true); assert.equal(meshDigest(second.geometry), meshDigest(first.geometry)); assert.equal(rays.ready, true);
  assert.equal(warm.messages.filter(m => m.type === 'error').length, 0);
});

test('design edits and engine-source changes cannot reuse an obsolete profile or model', async () => {
  const db = database(), cold = engine(db), input = design(cold.C);
  const first = await cold.request({type: 'fleet', design: input});
  const changed = structuredClone(input); changed.parts[0].s[0] += 20;
  const edited = await engine(db).request({type: 'fleet', design: changed});
  assert.equal(edited.src, 'built'); assert.equal(edited.geoCached, false); assert.notEqual(meshDigest(edited.geometry), meshDigest(first.geometry));
  const updated = await engine(db, {changedSource: true}).request({type: 'fleet', design: input});
  assert.equal(updated.src, 'built'); assert.equal(updated.geoCached, false);
  assert.deepEqual(plain(updated.profile), plain(first.profile));
});

test('a mismatched blueprint in a hash bucket is rejected rather than serving another ship', async () => {
  const db = database(), cold = engine(db), input = design(cold.C);
  const first = await cold.request({type: 'fleet', design: input});
  const record = [...db.stores.get('rec').values()].find(r => r.state && r.profile);
  record.designJSON = '{"anotherShip":true}'; record.serial = {name: 'Another ship'};
  const second = await engine(db).request({type: 'fleet', design: input});
  assert.equal(second.src, 'built'); assert.deepEqual(plain(second.profile), plain(first.profile));
});

test('unavailable storage and quota failures still return a usable completed ship', async () => {
  for (const db of [null, database({quota: true})]) {
    const e = engine(db), input = design(e.C), result = await e.request({type: 'fleet', design: input});
    assert.equal(result.cacheSaved, false); assert.ok(result.profile && result.stats); assert.ok(Object.keys(result.geometry.meshes).length);
  }
});

test('save preparation caches both model variants without replacing an active trial', async () => {
  const db = database(), cold = engine(db), input = design(cold.C);
  await cold.request({type: 'fleet', design: input, trial: true});
  cold.C.turretRayContext = () => assert.fail('background preparation replaced the active trial');
  const saved = {...input, name: 'Another saved design'};
  for (const trial of [false, true]) await cold.request({type: 'fleet', design: saved, trial, prepareOnly: true});
  assert.equal((await cold.request({type: 'trialRays', ids: [], dirs: []})).ready, true);
  const warm = engine(db); forbidRebuilds(warm);
  for (const trial of [false, true]) {
    const result = await warm.request({type: 'fleet', design: saved, trial, prepareOnly: true});
    assert.equal(result.src, trial ? 'memory' : 'disk'); assert.equal(result.geoCached, true);
  }
});

test('background preparation does not compute unusable caches when storage is unavailable', async () => {
  const e = engine(null), input = design(e.C); forbidRebuilds(e);
  const result = await e.request({type: 'fleet', design: input, trial: true, prepareOnly: true});
  assert.equal(result.cacheSaved, false); assert.equal(result.src, 'unavailable'); assert.equal(result.geometry, undefined);
});

test('a completed disk bundle takes precedence over repacking the current editor design', async () => {
  const db = database(), cold = engine(db), input = design(cold.C);
  await cold.request({type: 'fleet', design: input});
  const warm = engine(db), state = warm.C.publicJSON(warm.C.deserialize(input));
  warm.request({type: 'update', gen: 1, state, what: ['all'], reset: true, stats: true, statsDelay: 0});
  await warm.request({type: 'ping'}); forbidRebuilds(warm);
  warm.C.serialize = () => assert.fail('warm load serialized/repacked the open editor design');
  const result = await warm.request({type: 'fleet', design: input});
  assert.equal(result.src, 'disk'); assert.equal(result.geoCached, true);
});
test('preparing another example cannot evict a current stock model that exceeds the ordinary LRU budget',async()=>{const db=database(),key='cache_retention_fixture',input=design(engine(null).C),saved={[key]:input},cold=engine(db,{saved});const first=await cold.request({type:'fleet',key,prepareOnly:true});assert.equal(first.cacheSaved,true);await new Promise(r=>setTimeout(r,20));const meta=db.stores.get('meta'),stock=[...meta.values()].find(m=>m.id==='g|k:'+key+'|m');assert.ok(stock);stock.size=1e12;meta.set('g|custom_fixture',{id:'g|custom_fixture',v:stock.v,at:Date.now(),geo:true,size:1e12});db.stores.get('rec').set('g|custom_fixture',{id:'g|custom_fixture',v:stock.v,geometry:{}});const warm=engine(db,{saved});forbidRebuilds(warm);const second=await warm.request({type:'fleet',key,prepareOnly:true});assert.equal(second.geoCached,true);await new Promise(r=>setTimeout(r,30));assert.ok(db.stores.get('rec').has('g|k:'+key+'|m'));assert.equal(db.stores.get('rec').has('g|custom_fixture'),false);});
