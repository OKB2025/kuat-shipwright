'use strict';
// 2026-12-29 (user「レールガン等砲身と旋回台を砲塔のように回転させれるようにしてほしい」; docs/gun-turntable-2026-12-29.md): a gun with a bare barrel set up as a turret in one go, of the parts that were there: a turntable that turns to both
// sides, the pin that raises the barrel, two cheeks and a cradle. Everything else (what it bears on, the wait until it has turned, recoil) is what a gun on a mount already had.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console:{log(){},warn(){},error(){}},structuredClone});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),M=C.Motion,RAD=Math.PI/180,plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e=1e-9,what='')=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),vec=(a,b,e=1e-6,what='')=>[...b].forEach((v,i)=>near(a[i],v,e,what));
const GUNS=C.LIST_PRESETS.filter(q=>q.fit&&C.gunCanMount(q.k)).map(q=>q.id),gun=id=>({id:1,...C.listPresetPart(id)});
function vehicle(){
 const s=C.newShip({...C.HULLS.block,L:8,W:3,H:2.4},'砲と旋回台の試し','vehicle');s.zoning='parts';s.zoningVersion=1;C.ensurePrimaryHull(s,{newDesign:true}).c=[4,2,0];s.groups=[];const room=(k,c,d)=>{const id=s.nextId++;s.parts.push({id,k,c,d,room:[d,d,d]});return id;};
 room('chargeStore',[3,2,0],1);(s.zoneContents||(s.zoneContents={}))[50000000+room('cargo',[5.4,2,0],.8)]={gas:1};room('firecontrol',[4.4,2,0],.3);room('hdis',[1.6,2,0],.8);room('cockpit',[6.8,2,0],1.2);return s;
}
function put(s,f,p,n,opt={},mirror=false){const r=C.assemblyPlace(s,C.gunTurntableTemplate(f,n,null,opt),p,{mirror});assert.equal(r.error,undefined);C.enableSurfaceMode(s,true,{report:false});C.remount(s,{keepFitPose:true});C.syncCompartments(s);return r;}
const small=(more={})=>({id:1,k:'claser',boreM:.1,barrelM:1.4,...more}),way=(az,el=0)=>[Math.cos(el*RAD)*Math.cos(az*RAD),Math.sin(el*RAD),Math.cos(el*RAD)*Math.sin(az*RAD)];
function turned(s,f,h){const r=M.rig(s),T=[],st=[];const k=r.links.findIndex(l=>l.kind==='mount'&&l.fits.includes(f.id)),goal=h.map((v,i)=>v*1e6+f.p[i]);for(let i=0;i<4;i++)M.aim(r,T,st,goal,Infinity);return {r,T,st,k,fw:M.ap(T[k].R,C.fitFrameOf(f).fw)};}

test('every gun with a bare barrel of the parts list can be set on a turntable; what has a turret of its own or launches cannot',()=>{
 assert.ok(GUNS.length>=12,String(GUNS));for(const id of ['gunRail','gunHowitzer','gunRailgunHeavy','gunBeamHeavy','gunTrack','gunIon'])assert.ok(GUNS.includes(id),id);for(const k of ['cturret','ltl','ctorp','cbomb'])assert.equal(C.gunCanMount(k),false,k);
});

test('the set is made of ordinary parts whose sizes follow the gun, and the breech clears the turntable at the highest',()=>{
 for(const id of GUNS){
  const f=gun(id),q=C.gunTurntable(f,{p:[0,0,0],n:[0,1,0]});assert.deepEqual([...q.parts].map(p=>p.k),['traverse','struct','struct','traverse','struct']);const [base,,,axis]=q.parts,b=C.craftFitBounds(q.fit),e=q.up*RAD,top=base.c[1]+base.s[2]/2,L=b[3]-b[0];
  // The rear end of the barrel, turned about the pin by the highest angle.
  const half=C.fitSpec(f).wm*.42,rear=q.fit.p[0]+b[0]-axis.c[0],low=axis.c[1]+rear*Math.sin(e)-half*Math.cos(e);assert.ok(rear<0&&low>top,`${id} ${low} ${top}`);assert.ok(base.s[0]<L&&base.s[0]>.1*L,id);
  if(f.ionBoxM3>0){const d=Math.cbrt(4*f.ionBoxM3/(2.5*Math.PI));assert.ok(axis.c[1]+(rear-2.5*d)*Math.sin(e)-d/2*Math.cos(e)>top,id+' charging compartment');}
 }
 const a=C.gunTurntable(gun('gunRail'),{p:[0,0,0],n:[0,1,0]}),c=C.gunTurntable({...gun('gunRail'),boreM:.56,barrelM:16},{p:[0,0,0],n:[0,1,0]});near(c.parts[0].s[0]/a.parts[0].s[0],2,.1);
});

test('the turntable turns to both sides only, the pin up and down only, and together they lay the gun on any point in reach, whatever face they stand on',()=>{
 for(const [p,n,ways] of [[[4,3.2,0],[0,1,0],[way(0,20),way(140,40),way(-90,0),way(179,-5)]],[[4,.8,0],[0,-1,0],[way(30,-30),way(-150,-10)]],[[4,2,1.5],[0,0,1],[way(90,0),way(60,30),way(120,-40)]],[[8,2,0],[1,0,0],[way(20,10),way(0,-30),way(-60,20)]]]){
  const s=vehicle(),r=put(s,small(),p,n),f=r.fits[0];assert.equal(!!s.fits[0].float,false);for(const h of ways){const q=turned(s,f,h);assert.ok(C.dot(q.fw,h)>1-1e-6,`${n} ${h}: ${[...q.fw]}`);const [b,x]=q.r.links;assert.equal(q.st[0].el,0);assert.equal(q.st[1].yaw,0);
   // The turntable's own disc stays in the face.
   vec(M.ap(q.T[0].R,n),n);assert.equal(x.parent,0);assert.deepEqual([b.yaw[0],b.yaw[1],x.yaw[0]+0,x.yaw[1]],[-180,180,0,0]);}
 }
});

test('the battle fires it all round, the gun bolted down only ahead; and the profile says how far and how fast it turns',()=>{
 const fires=(s,az,el=8,d=300)=>{const S=C.computeStats(s),p=C.fleetProfile(S,s.name,s),u=C.fleetUnit('a','a',p,0),t=C.fleetUnit('b','b',p,1);u.pos=[0,0,0];u.yaw=t.yaw=0;t.pos=way(az,el).map(v=>v*d);return {gun:C.surfaceFleetFire(u,t,d).gun,p};};
 const s=vehicle();put(s,small(),[4,3.2,0],[0,1,0]);for(const az of [0,80,180,-120]){const q=fires(s,az);assert.ok(q.gun>0,`${az}`);const m=q.p.surface.mounts.find(m=>m.id===s.fits[0].id);assert.equal(m.trav,1);assert.equal(q.p.surface.rig.links.length,2);const g=C.gunMount(s,s.fits[0]);assert.deepEqual([g.left,g.right,g.up,g.down],[180,180,60,10]);}
 const still=vehicle();still.fits.push({id:still.nextId++,...small(),id:still.nextId++,p:[4,3.2,0],a:2,ped:0,base:0,low:0,slope:0,n:[0,1,0],localMount:true,frameForward:[1,0,0]});C.enableSurfaceMode(still,true,{report:false});C.remount(still,{keepFitPose:true});C.syncCompartments(still);assert.ok(fires(still,0,0).gun>0);assert.equal(fires(still,120).gun,0);
});

test('with symmetry on the other side gets its own set, mirrored; both survive saving and copying',()=>{
 const s=vehicle();put(s,small(),[4,3.2,.9],[0,1,0],{},true);assert.equal(s.fits.length,2);const loaded=C.deserialize(C.serialize(s));
 for(const x of [s,loaded])for(const f of x.fits){const set=C.gunSetOf(x,f);assert.ok(set);assert.equal(set.parts.length,5);assert.equal(set.base.motion.turret+set.axis.motion.turret,'baseaxis');const q=turned(x,f,way(f.p[2]*70,30));assert.ok(C.dot(q.fw,way(f.p[2]*70,30))>1-1e-6);}
 const [a,b]=s.fits;vec(b.p,C.mirrorP(a.p));vec(C.fitFrameOf(b).fw,C.mirrorP(C.fitFrameOf(a).fw));
});

test('the whole set is turned to where it is to rest, and follows its gun when the gun gets another barrel, unless its designer changed it',()=>{
 const s=vehicle();put(s,small(),[4,3.2,0],[0,1,0]);const f=s.fits[0],set=C.gunSetOf(s,f);C.turnGunSet(s,f,90);C.remount(s,{keepFitPose:true});vec(C.fitFrameOf(f).fw,[0,0,1]);vec(set.base.c,[4,set.base.c[1],0]);const q=turned(s,f,way(-100,30));assert.ok(C.dot(q.fw,way(-100,30))>1-1e-6);assert.equal(!!f.float,false);
 const size=set.base.s[0],go=C.gunSetFollow(s,f);assert.ok(go);f.barrelM=2.8;f.boreM=.2;go();near(set.base.s[0]/size,2,.1);C.remount(s,{keepFitPose:true});assert.equal(!!f.float,false);assert.ok(C.dot(turned(s,f,way(20,40)).fw,way(20,40))>1-1e-6);
 set.base.s=[3,3,.3];assert.equal(C.gunSetFollow(s,f),null);
});

test('the drawing carries the turntable, the cheeks, the pin, the cradle and the gun each with its own link',()=>{
 const s=vehicle();put(s,small({fire:{recoil:true}}),[4,3.2,0],[0,1,0]);const g=G.fleetGeometry(s,{trial:true}),links=g.rig.links;assert.deepEqual([...links].map(l=>l.kind),['mount','mount','gun']);for(const l of g.links)assert.ok(Object.values(l.spans).flat().length>0);
});

test('a mount without the new mark turns as it always did',()=>{
 const p=C.normalizeMotion('traverse',{left:30,up:10,turret:'nonsense'});assert.deepEqual(plain(p),{left:30,up:10});assert.deepEqual(plain(C.normalizeMotion('traverse',{turret:'axis',up:20})),{up:20,turret:'axis'});
});

test('the angles of a gun in its set are those of its own turntable, on a deck, a slope and a wall, and turning the set changes them by as much',()=>{
 for(const n of [[0,1,0],C.norm([.4,.9,0]),C.norm([0,.5,.8]),[0,0,1],[0,-1,0]]){
  for(const yaw of [0,30,-120]){const q=C.gunTurntable(gun('gunRail'),{p:[4,3,1],n,fw:C.turretLine(n,yaw)}),s={parts:[...q.parts],fits:[q.fit]},set=C.gunSetOf(s,q.fit),a=C.gunSetLine(set,q.fit);near(a.yaw,yaw,.02,`${n} ${yaw}`);near(a.pitch,0,.02);
   C.turnGunSet(s,q.fit,25);const b=C.gunSetLine(set,q.fit);near(b.yaw,yaw+25,.05,`${n} ${yaw} turned`);near(b.pitch,0,.05);}
 }
});

test('the picture of a squadron\'s craft: its turntable follows what it fires at, the bolt leaves the muzzle where it then is, and it goes back to rest afterwards',()=>{
 const app=read('js/app.js'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
 const s=vehicle(),r=put(s,small(),[4,3.2,0],[0,1,0]),f=s.fits.find(q=>q.id===r.fits[0].id),geometry=G.fleetGeometry(s,{trial:true}),c=vm.createContext({C,Gfx:G,assets:new Map([['m',{geometry}]])}),run=x=>vm.runInContext(x,c);
 run(`const tv={add:(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),sub:C.sub,len:C.len,dot:C.dot,scale:C.mul,norm:C.norm},fleet={assets},voyCraftModel=k=>k,spaceMounts=new WeakMap(),trialApply=(R,v)=>[0,1,2].map(i=>R[i]*v[0]+R[3+i]*v[1]+R[6+i]*v[2]),trialApplyT=(R,v)=>[0,1,2].map(i=>R[3*i]*v[0]+R[3*i+1]*v[1]+R[3*i+2]*v[2]),trialFrame=(h,u)=>{const f=C.norm(h),w=C.norm(C.cross(f,u));return [...f,...C.cross(w,f),...w];};`);
 run(cut('// 2026-12-29 (user「レールガン等砲身と旋回台を砲塔のように回転させれるようにしてほしい」) A squadron\'s craft','// The camera on the squadron it follows'));
 // It flies along z, 500 m out; the target is far ahead and above.
 const q=c.q={craft:'m',h:[0,0,1],up:[0,1,0],pos:[500,0,0]},at=[500+4000,1500,3000],step=dt=>{c.dt=dt;return run('craftMountStep(q,assets.get("m"),dt)');},M0=step(0),muzzle=C.add(f.p,C.mul(C.fitFrameOf(f).fw,C.fitSpec(f).fm));c.muzzle=muzzle;const rest=run('craftMountMuzzle(q,muzzle)');
 vec(rest,C.add(q.pos,run('trialApply(trialFrame(q.h,q.up),C.sub(muzzle,assets.get("m").geometry.center))')),1e-6,'at rest');
 q.gunAt=at;q.gunAtT=60;for(let i=0;i<400;i++)step(.1);c.on=run('craftMountMuzzle(q,muzzle)');const k=M0.rig.links.findIndex(l=>l.kind==='mount'&&l.fits.includes(f.id)),bore=run(`trialApply(trialFrame(q.h,q.up),Gfx.linkTransform(spaceMounts.get(q).T[${k}]).direction(${JSON.stringify([...C.fitFrameOf(f).fw])}))`),want=C.norm(C.sub(at,c.on));assert.ok(C.dot(bore,want)>Math.cos(.5*RAD),String(Math.acos(C.dot(bore,want))/RAD));assert.ok(C.len(C.sub(c.on,rest))>.5);
 q.gunAtT=.05;for(let i=0;i<400;i++)step(.1);assert.equal(q.gunAt,null);vec(run('craftMountMuzzle(q,muzzle)'),rest,1e-6,'back at rest');
 // A craft without a turntable is drawn as before.
 assert.equal(run('craftMountStep({},{geometry:{rig:null}},.1)'),null);
});

test('a gun in a set keeps its mark straight ahead, so a copy turned round turns gun and table alike',()=>{
 for(const id of ['gunTrack','gunRail']){
  const s=vehicle();s.fits=[];const f={...small(),...(id==='gunRail'?gun(id):{})},r=put(s,f,[4,3.2,0],[0,1,0]),g=s.fits.find(q=>q.id===r.fits[0].id);assert.equal(g.turned,true);vec(C.fitFrameOf(g).fw,[1,0,0]);
  const S=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s)))),k=S.fits.find(q=>q.id===g.id);assert.equal(k.turned,true);C.turnGunSet(S,k,90);C.turnGunSet(S,k,-90);assert.equal(k.turned,true);near(C.gunSetLine(C.gunSetOf(S,k),k).yaw,0,.02);
 }
});

test('a set follows its gun only while it is as it was made: a gun moved in its cradle stays there, an edit of another kind moves nothing',()=>{
 const s=vehicle(),r=put(s,small(),[4,3.2,0],[0,1,0]),g=s.fits.find(q=>q.id===r.fits[0].id),was=[...g.p],go=C.gunSetFollow(s,g);assert.ok(go);assert.equal(go().length,0);assert.deepEqual([...g.p],was);
 g.p=[was[0]+.5,was[1],was[2]];assert.equal(C.gunSetFollow(s,g),null);g.p=was.slice();const next=C.gunSetFollow(s,g);g.barrelM=2;assert.ok(next().length===5);
});

test('a turned gun put on another face keeps its angles there',()=>{
 const f={k:'claser',boreM:.1,barrelM:1.4,a:2,n:[0,1,0],p:[0,0,0]};C.setGunLine(f,90,0);const was={...f};f.a=4;f.n=[0,0,1];C.gunCarryLine(f,was);const l=C.gunLine(f);near(l.yaw,90,.02);near(l.pitch,0,.02);
 const plain_={...f,turned:undefined,frameForward:[0,1,0]};C.gunCarryLine(plain_,was);assert.deepEqual([...plain_.frameForward],[0,1,0]);
});
