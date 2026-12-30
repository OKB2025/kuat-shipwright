'use strict';
// 2026-12-30 (user「何故作例艦はこんなに細かい区画割をするのか」, docs/coarse-zones-2026-12-30.md)
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'..'),PLAN=require('../scripts/coarse-zones-2026-12-30.json'),design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz'))));
const walk=(n,f)=>{f(n);if(n.a){walk(n.a,f);walk(n.b,f);}},leaves=r=>{const o=[];walk(r,n=>{if(!n.a)o.push(n);});return o;};
test('the examples keep no more than ten zones of the ship\'s own division, and none of a partition that parts nothing',()=>{
 for(const k of Object.keys(PLAN)){const r=design(k).zones.root,L=leaves(r);assert.ok(L.length<=10,`${k}: ${L.length}`);assert.equal(new Set(L.map(l=>l.id)).size,L.length,k+': ids');
  walk(r,n=>{if(n.a&&!n.a.a&&!n.b.a)assert.ok(n.a.kind!==n.b.kind||n.armor,`${k}: two ${n.a.kind} zones side by side with no armour between`);});}
});
test('every hold of the division is filled, and no more than full',()=>{
 for(const k of Object.keys(PLAN)){const d=design(k);for(const l of leaves(d.zones.root))if(l.kind==='storage'){const c=Object.values(d.zoneContents[l.id]||{}),n=c.reduce((a,b)=>a+b,0);assert.ok(n>.3&&n<=1+1e-6,`${k} ${l.id}: ${n}`);}}
});
test('the Impellor: all forward of its main reactor is one hangar, with a store at each side',()=>{
 const L=leaves(design('impellor').zones.root);assert.equal(L.filter(l=>l.kind==='hangar').length,1);assert.equal(L.filter(l=>l.kind==='storage').length,2);assert.equal(L.length,5);
});
