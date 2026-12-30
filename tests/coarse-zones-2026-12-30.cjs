'use strict';
// 2026-12-30 (user「何故作例艦はこんなに細かい区画割をするのか」, docs/coarse-zones-2026-12-30.md)
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'..'),PLAN=require('../scripts/coarse-zones-2026-12-30.json'),design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz'))));
const walk=(n,f)=>{f(n);if(n.a){walk(n.a,f);walk(n.b,f);}},leaves=r=>{const o=[];walk(r,n=>{if(!n.a)o.push(n);});return o;};
test('the examples keep no more than eleven zones of the ship\'s own division, and none of a partition that parts nothing',()=>{
 for(const k of Object.keys(PLAN)){const r=design(k).zones.root,L=leaves(r);assert.ok(L.length<=11,`${k}: ${L.length}`);assert.equal(new Set(L.map(l=>l.id)).size,L.length,k+': ids');
  walk(r,n=>{if(n.a&&!n.a.a&&!n.b.a)assert.ok(n.a.kind!==n.b.kind||n.armor,`${k}: two ${n.a.kind} zones side by side with no armour between`);});}
});
test('every hold of the division is filled, and no more than full',()=>{
 // (the Arquitens carries what she did in holds made larger by what her hangar gave up: .26)
 for(const k of Object.keys(PLAN)){const d=design(k);for(const l of leaves(d.zones.root))if(l.kind==='storage'){const c=Object.values(d.zoneContents[l.id]||{}),n=c.reduce((a,b)=>a+b,0);assert.ok(n>.25&&n<=1+1e-6,`${k} ${l.id}: ${n}`);}}
});
test('the Impellor: all forward of its main reactor is one hangar, with a store at each side',()=>{
 const L=leaves(design('impellor').zones.root);assert.equal(L.filter(l=>l.kind==='hangar').length,1);assert.equal(L.filter(l=>l.kind==='storage').length,2);assert.equal(L.length,5);
});
test('no ship lost armour with a partition: the plates\' thicknesses come to what they did',()=>{
 // main 0bfaee1f: the plates of the armoured partitions, their thicknesses added up. Where a partition went (the Tector's fifth, the Dominator's fourth) the others are the thicker for it.
 const WAS={tector:50.0943,dominator:50.0943,imperial:50.0943,imperial2:50.0943,mon_mothma:50.0943,venator:3.976,victory:null};
 for(const k of Object.keys(PLAN)){let t=0,n=0;walk(design(k).zones.root,c=>{if(c.a&&c.armor){t+=c.armor.t;n++;}});if(!(k in WAS))assert.equal(n,0,k);else if(WAS[k]===null)assert.equal(n,3,k);else assert.ok(Math.abs(t-WAS[k])<.001,`${k}: ${t}`);}
});
test('the Dreadnaughts keep their own division: each of its partitions holds the stores off the quarters, the radiators or the command rooms, and its plate stands',()=>{
 for(const k of ['dreadnaught','dreadnaught_vwing']){assert.ok(!(k in PLAN),k);let n=0;walk(design(k).zones.root,c=>{if(c.a&&c.armor)n++;});assert.equal(n,1,k);}
});
test('no ship aims or sees the worse for the division',()=>{
 const LOW=['imperial','imperial2','mon_mothma','dominator','tector','dreadnaught','dreadnaught_vwing']/* the guns' accuracy on main 0bfaee1f */,row=k=>JSON.parse(fs.readFileSync(path.join(root,'data/examples',k,'combat.json')));for(const k of [...Object.keys(PLAN),'dreadnaught','dreadnaught_vwing']){const r=row(k);assert.equal(r.p.acc,LOW.includes(k)?.745:.9,k);}
});
test('only the carriers hold more craft for the wider zones: what the game puts aboard of itself is no more than it was',()=>{
 // the fleets the game makes up came out with fewer ships when an Imperial I took 449 craft for 276. Counted on main 0bfaee1f.
 const WAS={arquitens_546:19,compellor:3873,dominator:293,gladiator:127,imperial:276,imperial2:312,kontos:32,mon_mothma:491,nebula:353,proclamator:245,procursator:431,provocator:168,republic_sd:320,tector:41,victory:35},CARRIERS=['impellor','secutor','ton_falk','venator'];
 const {R,data}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),aboard=k=>R.defaultAir(data.designs[k].info,data.designs[k].faction).reduce((n,a)=>n+a.n,0);
 for(const k of Object.keys(PLAN)){if(CARRIERS.includes(k))continue;assert.ok(k in WAS,k);assert.ok(aboard(k)<=WAS[k],`${k}: ${aboard(k)} of ${WAS[k]}`);}
});
