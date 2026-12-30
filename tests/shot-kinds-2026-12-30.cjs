'use strict';
// 2026-12-30 (docs/shot-size-2026-12-30.md) A ship's fire strikes in the shots of its guns that fire on ships, each kind at its own size: its point defence is not among them, and two kinds are not averaged into one nobody fires.
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{run}=require('./helpers/trial-page.cjs')(path.join(__dirname,'..'));
run('voyEnsureExamples()');
const near=(a,b,e)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`),mix=(key,d=0)=>JSON.parse(run(`JSON.stringify(C.fleetShotMix(voy.designs.get('${key}').p,${d}))`));
test('an Imperial I has the shots of its turrets, not those of its point defence',()=>{
 const m=mix('imperial');near(m[0].shot,175,1e-6);assert.deepEqual(m.map(q=>Math.round(q.shot)),[175,70,40]);near(m.reduce((n,q)=>n+q.k,0),1,1e-9);
 const v=run(`C.fleetShotTT({p:voy.designs.get('imperial').p})`);assert.ok(v>60&&v<120,`mean ${v} TT`);
});
test('the two bow guns of a Munificent stay apart from its 200 GT ones',()=>{
 const m=mix('munificent');near(m[0].shot,2500,1e-6);near(m[1].shot,.2,1e-9);assert.ok(m[0].k>.3&&m[0].k<.7,`share ${m[0].k}`);
});
test('a ship with nothing but point defence fires with that, and one without guns has no shot',()=>{
 const f=l=>JSON.parse(run(`JSON.stringify(C.fleetShotMix(${JSON.stringify({modules:l})}))`));
 near(f([{k:'weapon',shotW:1,bolt:1e-6,pd:true}])[0].shot,1e-6,1e-12);assert.deepEqual(f([{k:'bridge',size:1}]),[]);
});
test('over the ticks each kind lands its share of the fire in whole shots of its own size',()=>{
 const o=JSON.parse(run(`(()=>{const p=voy.designs.get('munificent').p,u={p},mix=C.fleetShotMix(p,8000);let s=7;const rand=()=>{s=(s*16807)%2147483647;return s/2147483647;};let land=0,miss=0,n=0;const rate=1200,dt=.25,T=8000;for(let i=0;i<T;i++){const r=C.fleetRoundsBy(u,rate,.3,dt,8000,rand);land+=r.land*dt;miss+=r.miss*dt;n+=r.n;}return JSON.stringify({land,miss,n,all:rate*dt*T,want:rate*dt*T*mix.reduce((a,q)=>a+q.k/q.shot,0)});})()`));
 near(o.land/o.all,.3,.04);near((o.land+o.miss)/o.all,1,.01);near(o.n/o.want,1,.01);
});
test('a step of fire strikes in one kind, drawn by its share of what came through; what the field kept takes its kinds with it',()=>{
 const o=JSON.parse(run(`(()=>{const t={pos:[0,0,0],p:{},shieldMax:0},inc=C.combatIncoming();C.combatAdd(inc,t,[1,0,0],{hull:10,shot:4,kinds:[{shot:100,k:3},{shot:.1,k:1}]});let s=3;const rand=()=>{s=(s*16807)%2147483647;return s/2147483647;};let big=0,small=0;for(let i=0;i<4000;i++){const v=C.combatShotPick(inc,rand);if(v===100)big++;else if(v===.1)small++;}return JSON.stringify({big,small});})()`));
 assert.equal(o.big+o.small,4000);near(o.big/4000,.75,.03);
});
