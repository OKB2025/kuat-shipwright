'use strict';
// 2026-12-27 (user「貯蔵庫が飛び出てる」「ラムダ級も内装がはみ出てる」; docs/storage-box-height-2026-12-27.md): a storage or hangar box is raised to whole decks only where it then still lies in the ship; the bundled craft's boxes lie inside; one that
// stands out is told in the inspection.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),plain=v=>JSON.parse(JSON.stringify(v));
// A low body with a tall fin: the ship is several decks high, its body half a deck.
function craft(box){const s=C.newShip({L:14,W:8,H:2.4,plan:'rect',sec:'rect'},'Low body');s.zoning='decks';s.hull.assembly=true;s.parts=[{id:1,k:'struct',form:'box',c:[0,5,0],s:[14,8,2.4]},{id:2,k:'struct',form:'box',c:[-5,10,0],s:[2,.6,9]},{id:3,k:'zoneStorage',d:1,corner:0,autoFit:false,...box}];s.fits=[];s.nextId=9;return s;}
const box=s=>s.parts.find(p=>p.id===3),load=s=>C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));

test('a low box in a low body keeps its height and place, and does so after a save',()=>{
 const s=craft({c:[2,5,2],room:[2,1.3,1.6]});assert.ok(C.deckFrame(s).n>1);assert.equal(C.snapDeckParts(s),0);let p=box(s);assert.deepEqual(plain([p.c,p.room,p.deckSpan??null]),[[2,5,2],[2,1.3,1.6],null]);
 p=box(load(s));assert.deepEqual(plain([p.c,p.room,p.deckSpan??null]),[[2,5,2],[2,1.3,1.6],null]);
 assert.ok(!C.computeStats(load(s)).warnings.some(w=>w.code==='zone-box-outside'));
});

test('where whole decks lie in the ship the box takes them, as before; told to, it takes them anywhere, and the inspection says it stands out',()=>{
 const s=craft({c:[2,5,2],room:[2,1.3,1.6]});s.parts[0].s=[14,8,8];s.parts[0].c=[0,4,0];C.snapDeckParts(s);assert.equal(box(s).deckSpan,1);assert.equal(box(s).room[2],4);
 const t=craft({c:[2,5,2],room:[2,1.3,1.6],deckBase:0,deckSpan:1});C.snapDeckParts(t);assert.equal(box(t).room[2],4);
 const w=C.computeStats(load(t)).warnings.find(w=>w.code==='zone-box-outside');assert.ok(w);assert.equal(w.lv,'warn');assert.deepEqual(plain(w.targets),[{list:'parts',id:3}]);
});

test('no box of a bundled craft stands out of it',()=>{
 const dir=path.join(root,'data/examples');let n=0;for(const key of fs.readdirSync(dir)){const f=path.join(dir,key,'design.json.gz');if(!fs.existsSync(f)||fs.existsSync(path.join(dir,key,'combat.json')))continue;const j=JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));if(!j.parts.some(p=>C.ZONE_BOX_PARTS[p.k]))continue;
  const s=C.deserialize(j);C.syncCompartments(s);for(const p of s.parts)if(C.ZONE_BOX_PARTS[p.k]){n++;const v=C.boxOutsideShare(s,p);assert.ok(v<=.1,`${key} ${p.label} ${(v*100).toFixed(0)}%`);}}
 assert.equal(n,0,'2026-12-30: they were seven or more; the bundled designs hold no zone box any more, their holds are structures (user「移して箱も置けなくする」, docs/zone-by-structure-2026-12-30.md)');
});
