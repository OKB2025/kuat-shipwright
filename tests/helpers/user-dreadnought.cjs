'use strict';
// The Dreadnought-class the user handed over: tests fly it in place of the old examples (2026-12-08「作り直したドレッドノートを
// 渡すので旧作例を使った試験はやめて」). 2026-12-10 #102 (user「このドレッドノート級を基準に1100Gになるように修正」, asked
// whether it replaces the 2026-12-08 one as the tests' ship:「新版に置き換える」): tests/fixtures/dreadnought-2026-12-10.json.gz
// is that day's file, unchanged (gzip only). Its hypermatter tank (a capsule 50.39 m across, 114.2 m long) fits where it
// stands, so it is no longer shrunk (the 2026-12-08 file's two clipped cylinders were shrunk to 37.5 x 80 m).
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const FILE=path.join(__dirname,'..','fixtures','dreadnought-2026-12-10.json.gz'),TANK=null;
const raw=()=>{const o=JSON.parse(zlib.gunzipSync(fs.readFileSync(FILE)));return o.design||o;};
// A fresh ship each call (tests change it).
// edit(raw): changes made to the saved design before it is read (a test that needs another plant or nozzle).
function ship(C,edit){const o=raw();if(edit)edit(o);return C.deserialize(o);}
const made=new WeakMap();
// {ship,S,profile} computed once per runtime (the statistics take about half a minute).
function design(C,key='dreadnought'){let m=made.get(C);if(!m){const s=ship(C),S=C.computeStats(s),bad=s.parts.filter(p=>p._interiorPlacementError);if(bad.length)throw new Error('user-dreadnought: a part does not fit: '+bad.map(p=>p.id+' '+p._interiorPlacementError.code).join(', '));m={ship:s,S,profile:C.fleetProfile(S,key,s)};made.set(C,m);}return m;}
module.exports={FILE,TANK,raw,ship,design};
