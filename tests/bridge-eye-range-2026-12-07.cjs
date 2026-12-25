// 2026-12-07 Q-12 (docs/judgment-audit-2026-12-04.md; user 2026-12-04「艦橋は中に入ってれば入ってるほどなんらかのペナルティがあってもいい」,
// 2026-12-07「1 km まで」, and 2026-12-10「埋まった、ではなく外壁からどれだけ離れてるかで判定する」). Core.shipEyeM: FIRE_CONTROL.visualM (2 km)
// with a bridge at the outer wall, falling in proportion to visualMinM (1 km) at FIRE_CONTROL.visualDepthM (★ 50 m, ours: not yet confirmed by the
// user) and deeper; the bridge nearest the wall decides; a lost bridge no longer counts. Every reader of the eye range reads it: the battle's gate
// (an undirected gun fires only within it, a directed gun beyond it only on a gun lock), the fleet profile's fire table (rows fired by eye) and
// the trial's flown ship.
// 2026-12-10 rewritten: the first version (never merged) judged by the bridge's share outside the hull and read the old GR-75 example, which is
// gone (user「旧作例は残さないで」). The real design is now the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs); it carries
// no surface mounts, so the gate and the fire table are given mounts by hand, as tests/gun-control-lock-2026-12-06.cjs does.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const copy=x=>JSON.parse(JSON.stringify(x)),FC=C.FIRE_CONTROL,near=(a,b,msg,tol=1e-6*Math.max(1,Math.abs(b)))=>assert.ok(Math.abs(a-b)<=tol,`${msg||''} ${a} vs ${b}`);
const dn=()=>require('./helpers/user-dreadnought.cjs').design(C);
// A copy of the Dreadnought's profile with one gun directed and one not (the gate reads gun, ion, manualFire, controlled; the fire table also band, arcs, rule).
const RULE={kind:'laser',holdM:0,rangeM:5000,fadeM:1e6};
function gr75(){const p=copy(dn().profile);p.surface={...(p.surface||{}),mounts:[{id:'gate-directed',gun:1,controlled:true,band:'mid',arcs:[1,1,1,1,1,1],rule:{...RULE}},{id:'gate-eye',gun:1,controlled:false,trenchAggregate:true/* 2026-12-25 (user「主砲管制枠の機能を無くす」, docs/main-gun-choice-2026-12-25.md): what fires by eye alone is a trench row */,band:'mid',arcs:[1,1,1,1,1,1],rule:{...RULE}}]};return p;}
const unit=(p,id='a',team=0)=>{const u=C.fleetUnit(id,'dreadnought',p,team);u.pos=[0,0,0];u.yaw=0;return u;};
const bridgesOf=p=>p.modules.flatMap((m,i)=>m.k==='bridge'?[i]:[]);
const mods=list=>({modules:[{k:'hull',w:1},...list.map(b=>({k:'bridge',w:1,...b}))]});
const box=(id,c,s,extra={})=>({id,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c,s,...extra});
const design=parts=>{const s=C.newShip({L:1100,W:200,H:100,assembly:true},'Bridge depth');s.parts=parts;s.fits=[];s.hatches=[];s.links=[];s.groups=[];s.nextId=Math.max(...parts.map(p=>p.id))+1;s.zones={version:1,nextId:2,root:{id:1,kind:'empty'}};return C.deserialize({...JSON.parse(C.publicJSON(s)),format:'starship-yard',v:3});};

test('the sight runs from 2 km (bridge at the outer wall) to 1 km (visualDepthM from it, or deeper) in proportion to the distance',()=>{
 assert.equal(FC.visualM,2000);assert.equal(FC.visualMinM,1000);assert.equal(FC.visualDepthM,50,'★ ours, not yet confirmed by the user');const D=FC.visualDepthM;
 near(C.shipEyeM({p:mods([{depth:0}])}),2000,'at the wall');near(C.shipEyeM({p:mods([{depth:D}])}),1000,'visualDepthM deep');near(C.shipEyeM({p:mods([{depth:D/4}])}),1750,'a quarter of it');
 near(C.shipEyeM({p:mods([{depth:D*.8},{depth:D*.4}])}),1600,'of several bridges the one nearest the wall');
 near(C.shipEyeM({p:mods([{depth:D*3}])}),1000,'deeper: still 1 km');near(C.shipEyeM({p:mods([{depth:-2}])}),2000,'never above 2 km');
 near(C.shipEyeM({p:mods([{depth:D},{fit:7}])}),2000,'a bridge fitting stands on the hull');near(C.shipEyeM({p:mods([{depth:D,ext:1}])}),2000,'one standing off the hull');
 near(C.shipEyeM({p:mods([{}])}),2000,'a profile made before the distance was measured (no depth): as before');near(C.shipEyeM({p:mods([{exp:0}])}),2000,'the share outside is not read');
 near(C.shipEyeM({p:{modules:[{k:'hull',w:1},{k:'sensor',w:1}]}}),2000,'no bridge module: as before');near(C.shipEyeM({p:{}}),2000);near(C.shipEyeM(null),2000);
 near(C.eyeAtDepthM(10),1800);
});

test('a lost bridge no longer counts: the next one decides, and with none left the ship sees 1 km',()=>{
 const D=FC.visualDepthM,p=mods([{depth:D*.8},{depth:D*.4}]),u={p,mods:[1,1,1]};near(C.shipEyeM(u),1600);
 u.mods[2]=.4;near(C.shipEyeM(u),1600,'a damaged bridge still looks out');u.mods[2]=0;near(C.shipEyeM(u),1200,'the nearer one lost: the deeper one');
 u.mods[1]=0;near(C.shipEyeM(u),1000,'none left');near(C.shipEyeM({p}),1600,'a profile alone: every bridge standing');
});

test('the distance is measured in the design: from the room\'s surface to the outer wall, the nearest way',()=>{
 // A 10 m command room under the top (y = 150) of a 1,100 × 200 (y) × 100 (z) m hull; the side walls are 45 m from it.
 for(const [top,want] of [[150,0],[149,1],[145,5],[140,10],[125,25],[110,40],[100,45],[60,45]]){const d=design([box(1,[550,50,0],[1100,100,200]),{id:2,k:'command',c:[550,top-5,0],d:10}]),p=d.parts.find(q=>q.id===2);
  near(C.bridgeWallDepth(d,p),want,'top of the room at y '+top,.06);const S=C.computeStats(d),prof=C.fleetProfile(S,'t',d),B=prof.modules.filter(m=>m.k==='bridge');assert.equal(B.length,1);near(B[0].depth,want,'on the module',.06);near(C.shipEyeM({p:prof}),2000-1000*Math.min(1,want/50),'sight',1.5);}
 // Deeper than the cap reads the cap; a structure over the room is wall too (the room under a 30 m block on the top is 30 m deeper).
 {const d=design([box(1,[550,50,0],[1100,100,200]),{id:2,k:'command',c:[550,95,0],d:10}]);near(C.bridgeWallDepth(d,d.parts.find(q=>q.id===2),20),20,'capped',1e-9);}
 {const d=design([box(1,[550,50,0],[1100,100,200]),box(3,[550,165,0],[200,90,30]),{id:2,k:'command',c:[550,140,0],d:10}]);near(C.bridgeWallDepth(d,d.parts.find(q=>q.id===2)),35,'5 m of hull and 30 m of the block above',.06);}
 // A room standing in a tower on the hull is as deep as the tower's own wall is from it.
 {const d=design([box(1,[550,50,0],[1100,100,200]),box(3,[550,165,0],[20,20,30]),{id:2,k:'command',c:[550,165,0],d:10}]);near(C.bridgeWallDepth(d,d.parts.find(q=>q.id===2)),5,'5 m to the tower\'s side',.06);}
});

test('a structure filled with command zone is measured from the structure\'s own surface, wherever the grid\'s cells fall',()=>{
 // A 40 m block, its inside command zone. Standing on the top of the hull it is at the wall (0), as a command part there is; sunk in the hull
 // it is as deep as its nearest face: 30 m to the hull's side (z = ±50; the top is 60 m away). Moved by half a cell the reading is the same
 // (physics review 2026-12-10: read from the room's cell centres it gave 4.45 m and 37.5 m, by where the cells happened to fall).
 for(const dz of [0,4.2])for(const [name,c,want] of [['on the top',[550,170,dz],0],['sunk',[550,70,dz],30-dz],['flush under the top',[550,130,dz],0]]){
  const d=design([box(1,[550,50,0],[1100,100,200]),box(3,c,[40,40,40],{zoneFill:'command'})]),rooms=C.serviceZoneRooms(d,'command');assert.equal(rooms.length,1,name);
  near(C.bridgeWallDepth(d,rooms[0]),want,name+' dz '+dz,.06);const prof=C.fleetProfile(C.computeStats(d),'t',d),B=prof.modules.filter(m=>m.k==='bridge');assert.equal(B.length,1,name);near(B[0].depth,want,name+': on the module',.07);
  near(C.shipEyeM({p:prof}),2000-1000*want/50,name+': sight',1.5);
  // The measuring runs only for the fleet profile, not on the design screen's recalculation.
  if(!dz)assert.equal(C.fleetModules(d,C.computeStats(d)).filter(m=>m.k==='bridge')[0].depth,undefined);}
 // A command zone larger than 160 cells (100 × 40 × 60 m): the same, since the cells are not read.
 {const d=design([box(1,[550,50,0],[1100,100,200]),box(3,[550,60,0],[100,60,40])].map(p=>p.id===3?{...p,zoneFill:'command'}:p)),r=C.serviceZoneRooms(d,'command')[0];assert.ok(r);near(C.bridgeWallDepth(d,r),20,'30 m half width in z: 20 m to the hull\'s side',.06);}
});

test('the Dreadnought-class: its command compartment stands 5.6 m from the outer wall and the ship sees 1,888 m',()=>{
 const p=dn().profile,B=bridgesOf(p);assert.equal(B.length,1);near(p.modules[B[0]].depth,5.6,'depth',.05);near(C.shipEyeM({p}),1888,'sight',1.5);
 assert.ok(C.FLEET_PROFILE_VERSION>=66,'a profile made before (no depth, eyeM 2 km) is made again');assert.equal(p.profileVersion,C.FLEET_PROFILE_VERSION);
});

test('the battle\'s gate: an undirected gun fires only within the ship\'s sight; a directed gun beyond it only on a lock',()=>{
 const p=gr75(),u=unit(p),t=unit(gr75(),'b',1),B=bridgesOf(p),eye=C.shipEyeM(u);near(eye,1888,'',1.5);
 const ms=p.surface.mounts,dir=ms.find(m=>C.mountDirected(u,m)===true),un=ms.find(m=>C.mountDirected(u,m)===false);assert.ok(dir&&un,'one directed, one undirected');
 assert.equal(C.mountFireGate(u,t,un,1850),1,'within its sight');assert.equal(C.mountFireGate(u,t,un,1900),0,'beyond 1,888 m (was: fired out to 2 km)');
 assert.equal(C.mountFireGate(u,t,un,eye),1,'at its sight');assert.equal(C.mountFireGate(u,t,un,1000),1);
 assert.equal(C.mountFireGate(u,t,dir,1850),1,'directed, within sight: no lock needed');assert.equal(C.mountFireGate(u,t,dir,1950),0,'beyond sight and no lock (was: fired without one out to 2 km)');
 // The bridge 30 m from the wall: 1.4 km. At the wall: 2 km.
 const q=gr75();q.modules[bridgesOf(q)[0]].depth=30;const v=unit(q);near(C.shipEyeM(v),1400);assert.equal(C.mountFireGate(v,t,un,1390),1);assert.equal(C.mountFireGate(v,t,un,1410),0,'30 m deep: 1.4 km');
 q.modules[bridgesOf(q)[0]].depth=0;near(C.shipEyeM(v),2000);assert.equal(C.mountFireGate(v,t,un,1990),1,'at the wall: out to 2 km');assert.equal(C.mountFireGate(v,t,un,2010),0);
 // The bridge lost: the sight of a ship with none left (1 km), and all its guns by eye. 2026-12-25 expectation changed (user「主砲管制枠の機能を無くす」, docs/main-gun-choice-2026-12-25.md): the mount's own mark
 // directed it still, as this profile keeps no record of the count; now a ship with no bridge left directs nothing (user 2026-11-19「艦橋で停止するのは統制射撃と判断能力」), whatever its profile.
 u.mods[B[0]]=0;near(C.shipEyeM(u),1000);
 assert.equal(C.mountFireGate(u,t,un,1050),0,'beyond 1 km by eye');assert.equal(C.mountFireGate(u,t,un,990),1);
 assert.equal(C.mountDirected(u,dir),false,'no bridge left: by eye');assert.equal(C.mountFireGate({...u,gunLock:{target:'b',since:0,at:C.GUN_LOCK.acquireS}},t,dir,1050),0,'and no lock helps beyond the 1 km sight');assert.equal(C.mountFireGate(u,t,dir,990),1);
});

test('the fire table\'s rows fired by eye end at the ship\'s sight',()=>{
 const p=gr75();p.modules[bridgesOf(p)[0]].depth=30;C.fleetFireTable(p,dn().S);const rows=[...Object.values(p.gunBandRules||{}).flat(),...(p.ionRules||[])],eyeRows=rows.filter(r=>r.eyeM>0);
 assert.equal(rows.length,2,'one row directed, one by eye');assert.equal(eyeRows.length,1);const r=eyeRows[0];near(r.eyeM,1400,'eyeM');
 assert.ok(C.gunShotShare(r,1390)>0,'within sight');assert.equal(C.gunShotShare(r,1410),0,'beyond 1.4 km (was: 2 km)');near(C.gunRulesReach([r],0),1400,'the reach read from the row ends at sight');
 near(C.gunRulesReach([{...r,rangeM:860,fadeM:0}],0),860,'or at the gun\'s own range, if shorter');assert.equal(rows.find(x=>!(x.eyeM>0)).eyeM,undefined,'a directed row has no sight limit');
});

test('the trial\'s flown ship marks its guns laid by eye to its sight, and again when a bridge is lost while another stands',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>=0,name);const j=app.indexOf('\nfunction ',i+1);return app.slice(i,j);};
 // Two bridges, one 20 m from the wall and one 40 m: losing the first narrows the sight (1.6 km → 1.2 km) while a bridge stands.
 const p=gr75(),B=bridgesOf(p);p.modules[B[0]].depth=40;p.modules.push({...p.modules[B[0]],depth:20,name:'second bridge (test fixture)'});const u=unit(p),second=p.modules.length-1;
 const X=vm.createContext({C,u,trial:null});vm.runInContext(cut('trialFireControlState')+'\n'+cut('trialFireControlRefresh')+'\nfunction trialSystemsUnit(){return u;}',X);
 const guns=p.surface.mounts.filter(m=>m.controlled!=null),turrets=guns.map(m=>({id:m.id,k:'x',reach0:5000,reach:5000}));X.trial={p,craft:false,turrets};const run=()=>vm.runInContext('trialFireControlRefresh()',X);
 const undirected=()=>turrets.filter((t,i)=>C.mountDirected(u,guns[i])===false);assert.ok(undirected().length,'an undirected gun');
 run();assert.equal(C.fireDirectionStands(u),true);for(const t of undirected()){near(t.eyeM,1600);near(t.reach,1600);}
 u.mods[second]=0;assert.equal(C.fireDirectionStands(u),true,'a bridge stands');run();for(const t of undirected()){near(t.eyeM,1200,'marked again');near(t.reach,1200);}
 u.mods[B[0]]=0;run();assert.ok(undirected().length);for(const t of undirected()){assert.equal(t.controlled,false);near(t.eyeM,1000,'no bridge left: it sees 1 km');near(t.reach,1000);}
});
