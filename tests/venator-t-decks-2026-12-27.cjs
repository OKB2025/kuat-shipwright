'use strict';
// 2026-12-27 (user「ヴェネターの左右の運用甲板は中央の運用甲板とT字型で接続するようにして」): docs/venator-t-decks-2026-12-27.md.
const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m||''} ${a} vs ${b}`);
const ship=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/venator/design.json.gz'))))),deck=id=>ship.parts.find(p=>p.id===id),box=id=>C.partAABB(deck(id)),PORT=39,STBD=55,MAIN=62,VENTRAL=64,BAR=889,STEM=890;

test('seen from above the side decks and the central one make a T: a bar of one breadth from side to side, square to a stem as wide as the central deck',()=>{
 const ends=ship.parts.filter(p=>p.k==='hangar'&&/T字の横棒・(左舷|右舷)/.test(p.label||'')).map(p=>C.partAABB(p)).sort((a,b)=>a[2]-b[2]);assert.equal(ends.length,2);const [p,s]=ends,bar=box(BAR),stem=box(STEM),main=box(MAIN),port=box(PORT),stbd=box(STBD);
 for(const e of [p,s]){near(e[0],bar[0],.1);near(e[3],bar[3],.1);}near(p[5],bar[2],.1);near(s[2],bar[5],.1);near(p[2],port[5],.3,'meets the port deck');near(s[5],stbd[2],.3);assert.ok(p[0]>=port[0]&&p[3]<=port[3]+.6);near(p[1],port[1],.2,'one floor');near(s[1],stbd[1],.2);near(p[4],port[4],.2);
 near(stem[0],bar[3],.1);near(stem[3],main[0],1.2);near(stem[5]-stem[2],94,.1);near(stem[2],main[2],.2);near(p[2]+s[5],0,.1,'the same on both sides');assert.ok(bar[1]>=box(VENTRAL)[4]-.1,'over the ventral hangar');
});

test('every deck reaches all four openings, none is held by a zone, and the planned wing still goes aboard',()=>{
 const S=C.computeStats(ship);for(const p of ship.parts.filter(p=>p.k==='hangar')){const i=S.info[p.id];assert.equal(i.overlap,false,p.label);assert.equal(i.acc,true);assert.equal(i.doors.length,4,p.label);assert.equal(S.decks[p.id].area>0,true);}
 assert.equal(S.plannedAviation.embarkedCount,432);assert.equal(S.plannedAviation.deployableCount,432);/* 2026-12-27 (expectation changed; user「各艦の搭載部隊数はこれを参考に」, docs/planned-vehicle-supplies-2026-12-27.md): the planned load by the user's table; was 420 */assert.equal(S.deckReady,635);near(S.deckFeed,16.17,.01);assert.ok(S.supplyDays>85);assert.ok(!(S.warnings||[]).some(w=>/働きません|足りません/.test(w.text||'')));
 const m=data.designs.venator.p.mouths;assert.equal(m.length,4);assert.deepEqual(JSON.parse(JSON.stringify(m[2].bs)),[93,60.2,39.9]);
});
