'use strict';
// X-1 (judgment audit 2026-12-04, fixed 2026-12-05; the faces 2026-12-26): in the trial a segment (a bolt's step, a gun's line) strikes a ship on its
// faces; one without faces where it enters the ellipsoid of its half-dimensions. Once that ellipsoid was the gate for every ship, and the hull's
// corners stand outside it, so a line past a corner never struck; the point was the closest approach, inside the ellipsoid, not on its surface.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cx=vm.createContext({console}),run=code=>vm.runInContext(code,cx);
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
run(`const C=Core,I=[1,0,0,0,1,0,0,0,1];
 const tv={add:(a,b,k=1)=>a.map((v,i)=>v+k*b[i]),sub:(a,b)=>a.map((v,i)=>v-b[i]),scale:(a,k)=>a.map(v=>v*k),dot:(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len:a=>Math.hypot(...a),norm:C.norm};`);
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
run(cut('const trialApplyT=','\n'));run('const trialApply=(M,v)=>[0,1,2].map(j=>M[j]*v[0]+M[j+3]*v[1]+M[j+6]*v[2])');run(cut('function hullSegmentHit(','\n'));
// 2026-12-26 test code changed (#231, 「ミサイルなどの当たり判定を、方向ごとの距離の表やだ円体から、砲と同じ外面の三角形にそろえる」): the ship is struck on the faces of its profile (Core's hullLineMeets), as its guns are;
// the table of distances by direction and its bounding sphere are gone from here. The same hull and the same lines; the places are exact now (they were allowed 2 and 4 m).
// A box hull 400 × 100 × 200 m about its centre: its corners stand outside the ellipsoid of its half-dimensions (200, 50, 100).
run(`{const s=C.newShip({L:400,W:200,H:100,assembly:true},'box');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:4990,citDens:4990};s.zoning='decks';s.zoningVersion=1;C.placePart(s,'struct',[200,50,0],[400,200,100],{form:'box'},false);for(const f of ['top','bottom','fore','aft','port','stbd'])C.setPartFaceArmor(s,1,f,1,4990);globalThis.boxed={p:C.fleetProfile(C.computeStats(s),s.name,s)};globalThis.bare={p:{len:400,height:100,width:200}};}`);
const at=(u,a,b,center=[0,0,0])=>run(`hullSegmentHit(${u},${JSON.stringify(center)},I,${JSON.stringify(a)},${JSON.stringify(b)})`);
test('a line past the corner, wholly outside the ellipsoid, strikes the hull on its surface',()=>{
 assert.deepEqual(Array.from(run('boxed.p.surface.patches.length>0?[boxed.p.len,boxed.p.height,boxed.p.width].map(v=>Math.round(v)):[]')),[400,100,200]);
 // On the line x + z = 280 the ellipsoid's value is at least 1.57; the line crosses the box corner (x 180..200, z 80..100).
 const q=at('boxed',[300,0,-20],[100,0,180]);
 assert.ok(Array.isArray(q),'it strikes (the ellipsoid gate let it pass by)');
 assert.ok(Math.abs(q[0]-200)<1e-6&&Math.abs(q[2]-80)<1e-6,'where it enters the x = 200 face: '+JSON.stringify(q));
 const far=at('boxed',[5300,700,-20],[5100,700,180],[5000,700,0]);assert.ok(Math.abs(far[0]-5200)<1e-6&&Math.abs(far[1]-700)<1e-6&&Math.abs(far[2]-80)<1e-6,'the same for a ship that stands elsewhere');
});
test('a line clear of the hull meets nothing; one through the middle meets the face',()=>{
 assert.equal(at('boxed',[300,0,300],[-300,0,300]),null,'beside the ship (z = 300)');
 assert.equal(at('boxed',[2000,0,3000],[3000,0,3000]),null,'far off');assert.equal(at('boxed',[300,50.5,0],[-300,50.5,0]),null,'half a metre over its roof');
 const q=at('boxed',[1000,0,0],[0,0,0]);assert.ok(Math.abs(q[0]-200)<1e-6&&Math.abs(q[2])<1e-6,JSON.stringify(q));
 const w=at('boxed',[190,0,0],[-1000,0,0]);assert.ok(Math.abs(w[0]-200)<1e-6,'one that begins within has come in through the face behind it: '+JSON.stringify(w));
});
test('without faces: the point where the segment enters the ellipsoid, on its surface',()=>{
 const q=at('bare',[1000,0,0],[0,0,0]);assert.ok(Math.abs(q[0]-200)<1e-9&&Math.abs(q[1])<1e-9&&Math.abs(q[2])<1e-9,'at the bow, not the centre: '+JSON.stringify(q));
 assert.deepEqual(Array.from(at('bare',[10,0,0],[1000,0,0])),[10,0,0],'a segment starting inside meets it at its start');
 assert.equal(at('bare',[1000,80,0],[0,80,0]),null,'passes above');
 assert.equal(at('bare',[1000,0,0],[500,0,0]),null,'stops short');
});
test('both trial paths use it: the flown craft\'s guns at a ship and the visible bolts at a ship of the battle; the ship\'s own way within the step counts',()=>{
 assert.match(app,/const segShip=\(t,a0,a1\)=>hullSegmentHit\(t\.unit,t\.pos,t\.rot,tv\.add\(a0,t\.vel\|\|\[0,0,0\],dt\),a1\);/);
 assert.match(app,/face=hullSegmentHit\(t,center,R,tv\.add\(previous,spaceVel\(t\),step\)/);
});
