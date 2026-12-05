'use strict';
// X-1 (judgment audit 2026-12-04, fixed 2026-12-05): in the trial a segment (a bolt's step, a gun's line) strikes a ship on its outer
// surface (the radial map) wherever it comes within the map's bounding sphere; without a map, where it enters the ellipsoid of the
// half-dimensions. The gate was that ellipsoid for both, which the hull's corners stand outside of, so a line past a corner never
// struck; without a map the point was the closest approach, inside the ellipsoid, not on its surface.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cx=vm.createContext({console}),run=code=>vm.runInContext(code,cx);
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
run(`const C=Core,I=[1,0,0,0,1,0,0,0,1];
 const tv={add:(a,b,k=1)=>a.map((v,i)=>v+k*b[i]),sub:(a,b)=>a.map((v,i)=>v-b[i]),scale:(a,k)=>a.map(v=>v*k),dot:(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len:a=>Math.hypot(...a),norm:C.norm};`);
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
run(cut('function radialSegment(','// Where a segment a0→a1 first enters an ellipsoid'));
// A box hull 400 × 100 × 200 m about its centre: its corners stand outside the ellipsoid of its half-dimensions (200, 50, 100).
const box=(hx,hy,hz)=>{const v=[[-hx,-hy,-hz],[hx,-hy,-hz],[hx,hy,-hz],[-hx,hy,-hz],[-hx,-hy,hz],[hx,-hy,hz],[hx,hy,hz],[-hx,hy,hz]],f=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]],t=[];for(const q of f)for(const i of q)t.push(...v[i]);return t;};
cx.M=vm.runInContext('Core',cx).hullRadialMap(box(200,50,100),[0,0,0],400);cx.semi=[200,50,100];
test('a line past the corner, wholly outside the ellipsoid, strikes the hull on its surface',()=>{
 // On the line x + z = 280 the ellipsoid's value is at least 1.57; the line crosses the box corner (x 180..200, z 80..100).
 const a0=[300,0,-20],a1=[100,0,180],q=run(`hullSegmentHit(M,${JSON.stringify(a0)},${JSON.stringify(a1)},${JSON.stringify(a0)},${JSON.stringify(a1)},semi)`);
 assert.ok(Array.isArray(q),'it strikes (the ellipsoid gate let it pass by)');
 assert.ok(Math.abs(q[0]-200)<4&&Math.abs(q[2]-80)<4,'where it enters the x = 200 face: '+JSON.stringify(q.map(v=>+v.toFixed(2))));
});
test('a line clear of the hull meets nothing; one through the middle meets the face',()=>{
 assert.equal(run(`hullSegmentHit(M,[300,0,300],[-300,0,300],[300,0,300],[-300,0,300],semi)`),null,'beside the ship (z = 300)');
 assert.equal(run(`hullSegmentHit(M,[2000,0,3000],[3000,0,3000],[2000,0,3000],[3000,0,3000],semi)`),null,'outside the bounding sphere');
 const q=run(`hullSegmentHit(M,[1000,0,0],[0,0,0],[1000,0,0],[0,0,0],semi)`);assert.ok(Math.abs(q[0]-200)<2&&Math.abs(q[2])<1e-6,JSON.stringify(q));
});
test('without a map: the point where the segment enters the ellipsoid, on its surface',()=>{
 const q=run(`hullSegmentHit(null,[1000,0,0],[0,0,0],[1000,0,0],[0,0,0],semi)`);assert.ok(Math.abs(q[0]-200)<1e-9&&Math.abs(q[1])<1e-9&&Math.abs(q[2])<1e-9,'at the bow, not the centre: '+JSON.stringify(q));
 assert.deepEqual(Array.from(run(`hullSegmentHit(null,[10,0,0],[1000,0,0],[10,0,0],[1000,0,0],semi)`)),[10,0,0],'a segment starting inside meets it at its start');
 assert.equal(run(`hullSegmentHit(null,[1000,80,0],[0,80,0],[1000,80,0],[0,80,0],semi)`),null,'passes above');
 assert.equal(run(`hullSegmentHit(null,[1000,0,0],[500,0,0],[1000,0,0],[500,0,0],semi)`),null,'stops short');
});
test('both trial paths use it: the flown craft\'s guns at a ship and the visible bolts at a ship of the battle',()=>{
 assert.ok(/const segShip=\(t,a0,a1\)=>hullSegmentHit\(C\.hullRadialOf\?\.\(t\.unit\),/.test(app));
 assert.ok(/point=hullSegmentHit\(C\.hullRadialOf\?\.\(t\),trialApplyT\(R,tv\.sub\(previous,center\)\)/.test(app));
});
