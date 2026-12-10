// 2026-12-10 #104 (user「ハイパーマターのタンクと反応炉の間に供給路を追加」; asked how it is laid:「自動で引く（配電路のように）」):
// each reactor takes its fuel by a pipe from the nearest hypermatter tank, laid automatically between the two capsules' walls
// (hypermatterFeedLines). Like the electrical distribution it has no mass and takes no room; it is a module fire can hit
// (fleetModules, kind fuelFeed), and the reactor's output goes as the pipe's condition: a cut pipe stops it.
// Run: node --test tests/hypermatter-feed-2026-12-10.cjs
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const D=require('./helpers/user-dreadnought.cjs');
const near=(a,b,rel,msg)=>assert.ok(Math.abs(a-b)<=rel*Math.max(Math.abs(a),Math.abs(b),1e-30),`${msg||''} ${a} vs ${b}`);
const axisDistance=(p,q)=>{const m=C.capsuleAxis(p),v=C.sub(q,p.c),t=C.clamp(C.dot(v,m.u),-m.h,m.h);return C.len(C.sub(v,C.mul(m.u,t)));};

test('the 12-10 Dreadnought: one pipe from its tank to its reactor, on both walls, its bore by the reactor\'s draw at 100 m/s',()=>{
 const s=D.ship(C),F=C.hypermatterFeedLines(s),tank=s.parts.find(p=>p.k==='fuel'),reactor=s.parts.find(p=>p.k==='gen');
 assert.equal(F.lines.length,1);const l=F.lines[0];assert.equal(l.tankId,tank.id);assert.equal(l.reactorId,reactor.id);assert.equal(l.touching,false);
 const flow=C.ratedReactorPower?C.ratedReactorPower(reactor)/(22590*299792458**2):l.flowM3s;near(l.flowM3s,flow,1e-12,'the flow: rated W over ρc²');
 near(l.radius,Math.sqrt(l.flowM3s/(Math.PI*C.HYPERMATTER_FEED.speedMps)),1e-12,'the bore');assert.ok(l.radius>1&&l.radius<1.5,'about 1.25 m for 1e24 W: '+l.radius);
 near(axisDistance(tank,l.a),tank.d/2,1e-9,'it leaves the tank at its wall');near(axisDistance(reactor,l.b),reactor.d/2,1e-9,'and meets the reactor at its wall');
 near(l.lengthM,C.len(C.sub(l.b,l.a)),1e-12);assert.ok(l.lengthM>0);
 assert.equal(F.parts.length,1);assert.equal(F.parts[0].feedLine,true);assert.equal(C.allOccupied(s).some(p=>p.feedLine),false,'no room taken: never a conflict');
});

test('the nearest tank feeds each reactor; a reactor touching its tank needs no pipe; no tank, no pipe',()=>{
 const base=D.ship(C),tank=base.parts.find(p=>p.k==='fuel'),reactor=base.parts.find(p=>p.k==='gen'),dir=C.norm(C.sub(reactor.c,tank.c));
 // a second tank, further off on the far side: the first still feeds
 const far=D.ship(C,o=>{const t=o.parts.find(p=>p.k==='fuel');o.parts.push({...t,id:99001,c:C.add(t.c,C.mul(dir,-400))});});
 assert.equal(C.hypermatterFeedLines(far).lines[0].tankId,tank.id);
 // the tank moved against the reactor: touching
 const touch=D.ship(C,o=>{const t=o.parts.find(p=>p.k==='fuel'),r=o.parts.find(p=>p.k==='gen');const gap=C.hypermatterFeedLines(base).lines[0].lengthM;t.c=C.add(t.c,C.mul(dir,gap+.5));});
 const T=C.hypermatterFeedLines(touch);assert.equal(T.lines.length,1);assert.equal(T.lines[0].touching,true);assert.equal(T.parts.length,0);
 const none=D.ship(C,o=>{o.parts=o.parts.filter(p=>p.k!=='fuel');});assert.equal(C.hypermatterFeedLines(none).lines.length,0);
});

test('in battle the pipe is a module of its reactor: the output goes as its condition, and a cut pipe stops the reactor',()=>{
 const {profile}=D.design(C),mods=profile.modules,ri=mods.findIndex(m=>m.k==='reactor'),fi=mods.findIndex(m=>m.k==='fuelFeed');
 assert.ok(ri>=0&&fi>=0);assert.equal(JSON.stringify(mods[ri].feeds),JSON.stringify([fi]));assert.equal(mods[fi].reactorId,mods[ri].part);assert.equal(C.MODULE_LABEL.fuelFeed,'供給路');
 const u={p:profile,mods:mods.map(()=>1),order:{emit:'normal'}},full=C.shipElectricalAvailableW(u);assert.ok(full>0);
 u.mods[fi]=.4;near(C.shipElectricalAvailableW(u),full*.4,1e-9,'a damaged pipe carries part of the fuel');
 const sig=C.stowedDriveState(u).sig;u.mods[fi]=0;assert.equal(C.shipElectricalAvailableW(u),0,'cut: no fuel, no power');assert.notEqual(C.stowedDriveState(u).sig,sig,'a cut pipe changes the stowed-drive reading (Opus/high review 2026-12-10)');assert.equal(C.powerDomainWatts(u,'main'),0);
 assert.equal(C.reactorFeedK(u,mods[ri]),0);assert.equal(C.reactorFeedK(u,{k:'reactor'}),1,'a reactor with no pipe (touching, or a profile from before) is not limited');
});

test('the battle log names the cut and the reactor it stops',()=>{
 const {profile}=D.design(C),fi=profile.modules.findIndex(m=>m.k==='fuelFeed'),log=[];
 const u={p:profile,mods:profile.modules.map(()=>1),crew:1e6,secOf:profile.modules.map(()=>0),sec:[{s:1e30,max:1e30}],fire:[0],secLost:[]};
 C.combatModuleDamage({ev:(x,t)=>log.push(t),rand:()=>.99,time:0},u,fi,1e40,1,'shot');assert.equal(u.mods[fi],0);
 assert.ok(log.some(t=>/供給路 切断（.*燃料途絶・停止）/.test(t)),log.join(' / '));
});
