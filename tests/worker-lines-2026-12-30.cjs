// 2026-12-30 (docs/great-guns-2-2026-12-30.md) The shafts, feeds and charge rooms that are found on the ship as its figures are worked out (Core.surfaceWorkingShip) go over to the next Worker: before, a phone, whose Workers take turns, had other
// figures for some ships than a computer, where one Worker does it all (the Victory: 0.7 % more mass, four launchers without their rooms).
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test'),{performance}=require('node:perf_hooks');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),file=path.join(__dirname,'worker-handover-2026-12-30.cjs'),text=fs.readFileSync(file,'utf8');
// the Workers, the device and the relay of that test
const at=text.indexOf('const KEY='),rel=text.indexOf('const relay='),end=text.indexOf('\nconst near=');assert.ok(at>0&&rel>at&&end>rel);
const {device,fixture,sig,relay}=new Function('require','process','__dirname',text.slice(0,at)+text.slice(rel,end)+'\nreturn {device,fixture,sig,relay};')(name=>require(name.startsWith('./')?path.join(__dirname,name):name),process,__dirname);
test('a ship that got its face record after it was opened, and then an edit: another Worker works out the same figures',async()=>{
 const upTo=async(f,extra)=>{const C=f.C,d=f.design('brahatok'),s=C.deserialize(d.state?JSON.parse(d.state):d);C.remount(s,{keepFitPose:true});C.syncCompartments(s);
  const send=(gen,q,what,more={})=>f.send({type:'update',gen,designId:'x',state:f.state({...JSON.parse(C.publicJSON(q)),saveId:'x',_client:true}),what,reset:gen===1,view:{deferSurfaces:true},...more}),stats=gen=>f.until(m=>m.type==='stats'&&m.gen===gen&&!m.early);
  send(1,s,['all']);await stats(1);const t=JSON.parse(C.publicJSON(s));t.surfaces={version:C.SURFACE_VERSION??4,armorOnly:1,mode:'strict',compatAllowed:false,patches:[]};send(2,t,['all']);await stats(2);
  const g=t.fits.find(q=>C.FITS[q.k].msl)||t.fits[0];g.p[0]+=.25;const w=t.fits.find(q=>C.FITS[q.k].cat==='w')||g;w.p[0]+=.25;send(3,t,['fits'],extra);};
 const a=fixture(device());await upTo(a,{});const one=await a.until(m=>m.type==='stats'&&m.gen===3&&!m.early),store=device(),b=fixture(store);await upTo(b,{apart:'figures',apartMs:0});const {end:two,turns}=await relay(b,store,3,'z');
 assert.ok(turns.length>1,'several Workers');assert.equal(two.stats.mass,one.stats.mass);assert.equal(sig(two.stats),sig(one.stats),'figures');assert.equal(sig(two.profile),sig(one.profile),'profile');
});
test('the charge room of a gun is cut by the hull there too, and has its place',()=>{
 const cx=vm.createContext({console,performance,structuredClone});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});const C=vm.runInContext('Core',cx);
 const s=C.newShip({assembly:true,L:300,W:200,H:60},'plate');s.parts=[];s.fits=[];C.placePart(s,'struct',[150,-4,0],[300,200,8],{form:'box'},false);s.surfaces={version:4,armorOnly:1,mode:'strict',compatAllowed:false,patches:[]};
 s.fits=[{id:s.nextId++,k:'single70',p:[150,0,0],a:2,base:0,ped:0,low:0,float:false,chargeSalvos:12,chargeScale:4}];C.syncCompartments(s);C.syncCompartments(C.surfaceWorkingShip(s));const room=C.weaponCapacitors(s)[0];assert.ok(room?._clip&&room._allocationReady,'a room that the plate cuts');
 for(const older of [null,{key:'of an older ship',envelope:'',parts:[]}]){const t=JSON.parse(C.publicJSON(s));t._interiorKey=s._interiorKey;if(older)t._capacitors=older;C.shipHold(t,{lines:C.shipHeld(s).lines});
  const work=C.surfaceWorkingShip(t),got=C.weaponCapacitors(t)[0],out=C.add(got.c,C.mul(got.dir,got.length*.49));assert.equal(got._allocationReady,true);assert.ok(got._clip);assert.equal(got._envelope,work);assert.equal(C.inPart(got,out),C.inPart(room,out),'outside the plate');assert.equal(C.inPart(got,out),false);}
});
