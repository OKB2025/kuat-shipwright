// 2026-12-28 (docs/rooms-once-2026-12-28.md) The model of a ship with sliding hangar doors is made on a copy whose doors stand open. The copy takes over the rooms worked out for the ship; every mesh, span and list is the same as when it
// worked them out again, and the text that tells one shape from another is written once for a ship's openings.
'use strict';
const path=require('node:path'),zlib=require('node:zlib'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x=vm.createContext({console,structuredClone,TextEncoder,TextDecoder});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
const C=vm.runInContext('Core',x),G=vm.runInContext('Gfx',x);
const load=k=>{const d=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${k}/design.json.gz`)))));delete d.consolidatedParts;C.remount(d,{keepFitPose:true});C.syncCompartments(d);return d;};
const text=g=>{const h=crypto.createHash('sha256'),w=(v,k)=>{if(k==='wreck')return;if(ArrayBuffer.isView(v)){h.update(Buffer.from(v.buffer,v.byteOffset,v.byteLength));return;}if(v&&typeof v==='object'){if('pos'in v&&'cap'in v){for(const [q,n] of [['pos',v.n*3],['nor',v.n*3],['uv',v.n*2],['col',v.n*4],['idx',v.ni]])w(v[q].subarray(0,n));return;}for(const q of Object.keys(v).sort())if(typeof v[q]!=='function'){h.update(q);w(v[q],q);}return;}h.update(String(v)+',');};w(g);return h.digest('hex');};
for(const key of ['rho_shuttle'])test('the same model with the rooms taken over as with the rooms worked out again: '+key,()=>{
 const s=load(key);assert.ok(s.hatches.some(h=>C.isSlidingHatch(s,h)),'it has sliding doors');
 const clone=C.surfaceRenderClone;let taken=0;const quick=text(G.fleetGeometry(s,{variants:!!s.surfaces}));
 C.surfaceRenderClone=(q,o)=>{if(o?.rooms)taken++;return clone(q);};try{assert.equal(quick,text(G.fleetGeometry(load(key),{variants:!!s.surfaces})));}finally{C.surfaceRenderClone=clone;}assert.equal(taken,1);
});
test('a copy made without the ship\'s rooms, or of a ship that has none yet, works them out itself',()=>{
 const s=load('rho_shuttle'),a=C.surfaceRenderClone(s);assert.equal(a._roomsOf,undefined);C.syncCompartments(a);const b=C.surfaceRenderClone(s,{rooms:true});C.syncCompartments(b);
 const rooms=q=>q.parts.filter(C.isInternal).map(p=>[p.id,p._clip?.volume??null,p._packing?.volume??null]);assert.equal(JSON.stringify(rooms(a)),JSON.stringify(rooms(b)));assert.ok(!Object.keys(b).includes('_roomsOf'),'not a field of the design');
 const raw=C.deserialize(C.serialize(s)),c=C.surfaceRenderClone(raw,{rooms:true});delete raw._interiorKey;C.syncCompartments(c);assert.equal(JSON.stringify(rooms(a)),JSON.stringify(rooms(c)));
});
