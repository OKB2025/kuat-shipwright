'use strict';
// The Dreadnought-class the user rebuilt and handed over on 2026-12-08 (「作り直したドレッドノートを渡すので旧作例を使った
// 試験はやめて」): the ship tests fly in place of the old examples of assets/source/user-examples-2026-12-02.
// tests/fixtures/dreadnought-2026-12-08.json.gz is the user's file, unchanged (gzip only).
// Its two hypermatter tanks were saved as cylinders 50 m across and 90 m long that the hull clipped. A tank is no
// longer clipped (2026-12-08: one that crosses the plating is an error and gives no fuel), so the tests shrink both to a
// capsule that fits where they stand (user 2026-12-08「収まる大きさに縮めて試験に使って」): 37.5 m across, 80 m long
// (0.75 of the converted capsule; 0.76 still fits, 0.78 crosses the plating).
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const FILE=path.join(__dirname,'..','fixtures','dreadnought-2026-12-08.json.gz'),TANK={d:37.5,length:80};
const raw=()=>{const o=JSON.parse(zlib.gunzipSync(fs.readFileSync(FILE)));return o.design||o;};
// A fresh ship each call (tests change it); the tanks shrunk as above.
// edit(raw): changes made to the saved design before it is read (a test that needs another plant or nozzle).
function ship(C,edit){const o=raw();if(edit)edit(o);const s=C.deserialize(o);for(const p of s.parts)if(p.k==='fuel')Object.assign(p,TANK);return s;}
const made=new WeakMap();
// {ship,S,profile} computed once per runtime (the statistics take about half a minute).
function design(C,key='dreadnought'){let m=made.get(C);if(!m){const s=ship(C),S=C.computeStats(s),bad=s.parts.filter(p=>p._interiorPlacementError);if(bad.length)throw new Error('user-dreadnought: a part does not fit: '+bad.map(p=>p.id+' '+p._interiorPlacementError.code).join(', '));m={ship:s,S,profile:C.fleetProfile(S,key,s)};made.set(C,m);}return m;}
module.exports={FILE,TANK,raw,ship,design};
