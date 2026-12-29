'use strict';
// 2026-12-29 (user「レールガン等砲身と旋回台を砲塔のように回転させれるようにしてほしい」「配置の時点から回転させられるように」; docs/gun-turntable-2026-12-29.md): a gun with a barrel is turned like a turret, before it is placed and after.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
const near=(a,b,e=1e-6)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<e,`${a} is not ${b}`)),rail=(extra={})=>({id:1,k:'claser',p:[0,30,0],a:2,ped:0,base:0,low:0,...C.listPresetPart('gunRail'),...extra}),laser=(extra={})=>({id:1,k:'claser',p:[0,30,0],a:2,ped:0,base:0,low:0,boreM:.12,barrelM:3.5,...extra});
function deck(){const ship=C.newShip({plan:'rect',sec:'rect',L:240,W:180,H:30},'Gun heading');ship.parts=[];ship.fits=[];return ship;}

test('every gun with a barrel and no turret of its own can be turned; turrets, launchers and bombs keep their own ways',()=>{
 for(const q of C.LIST_PRESETS.filter(q=>q.fit&&C.FITS[q.k].fixed&&C.FITS[q.k].cat==='w'&&!C.FITS[q.k].store))assert.equal(C.gunCanPoint(C.listPresetPart(q.id)),true,q.id);
 for(const k of ['ltl','cturret','pd','ctorp','cmsl','cbomb','msl'])assert.equal(C.gunCanPoint(k),false,k);
});

test('a heading turns the gun on the face it stands on, a pitch raises it, and both read back',()=>{
 for(const g of [rail,laser])for(const [yaw,pitch] of [[90,0],[-90,0],[180,0],[37,0],[0,30],[-120,25],[45,-15]]){
  const f=C.setGunLine(g(),yaw,pitch),fr=C.fitFrameOf(f),r=Math.PI/180;near(fr.fw,[Math.cos(yaw*r)*Math.cos(pitch*r),Math.sin(pitch*r),Math.sin(yaw*r)*Math.cos(pitch*r)]);assert.ok(Math.abs(C.dot(fr.up,fr.fw))<1e-9);assert.equal(f.turned,true);
  const l=C.gunLine(f);assert.ok(Math.abs(((l.yaw-yaw+540)%360)-180)<.02,`${l.yaw} ${yaw}`);assert.ok(Math.abs(l.pitch-pitch)<.02);
  const muzzle=C.sub(C.craftGunMuzzle?C.craftGunMuzzle(f):C.fitAABB(f).slice(0,3),f.p);if(C.craftGunMuzzle)assert.ok(C.dot(C.norm(muzzle),fr.fw)>.9);
 }
 const f=C.setGunLine(C.setGunLine(rail(),90,10),0,0);assert.equal(f.turned,undefined);near(C.fitFrameOf(f).fw,[1,0,0]);
});

test('a gun on a wall or under the hull turns about that face',()=>{
 for(const a of [0,1,2,3,4,5]){const f=C.setGunLine(rail({a}),90),fr=C.fitFrameOf(f),n=C.AXES[a];if(a>1)assert.ok(Math.abs(C.dot(fr.fw,n))<1e-9,`face ${a}`);assert.ok(Math.abs(C.len(fr.fw)-1)<1e-9);}
});

test('a laser without the mark still points ahead whatever an older save says',()=>{
 near(C.fitFrameOf(laser({frameForward:[.6,.3,.7]})).fw,[1,0,0]);near(C.fitFrameOf(laser({frameForward:[-1,0,0]})).fw,[-1,0,0]);
});

test('placing with a heading keeps it, mirrors the twin and survives saving',()=>{
 for(const base of [C.listPresetPart('gunRail'),{k:'claser'}]){
  const ship=deck(),g=C.setGunLine({k:'claser',a:2,...base},35,10),hit=C.rayEnv(ship,[20,300,50],[0,-1,0]),r=C.placeFit(ship,'claser',hit.p,hit.n,0,true,{turned:true,frameForward:g.frameForward});
  assert.ok(r.fit,r.err);assert.equal(ship.fits.length,2);const [a,b]=ship.fits;for(const f of ship.fits)Object.assign(f,base);near(C.fitFrameOf(b).fw,C.mirrorP(C.fitFrameOf(a).fw));
  const loaded=C.deserialize(C.serialize(ship));loaded.fits.forEach((f,i)=>near(C.fitFrameOf(f).fw,C.fitFrameOf(ship.fits[i]).fw));assert.equal(loaded.fits.every(f=>!f.float),true);
  near(C.fitFrameOf(C.assemblyMirrorFit(a)).fw,C.mirrorP(C.fitFrameOf(a).fw));
 }
});

test('a gun turned into the deck is refused, not buried',()=>{
 const ship=deck(),hit=C.rayEnv(ship,[20,300,50],[0,-1,0]),g=C.setGunLine({k:'claser',a:2},0,-40),r=C.placeFit(ship,'claser',hit.p,hit.n,0,false,{turned:true,frameForward:g.frameForward});assert.match(r.err||'',/塞がれ/);
});

test('the figures and the battle know where a turned gun looks',()=>{
 const ship=deck(),hit=C.rayEnv(ship,[20,300,50],[0,-1,0]);const r=C.placeFit(ship,'claser',hit.p,hit.n,0,false,{});Object.assign(r.fit,C.listPresetPart('gunRail'));
 const arcs=()=>C.fireArcs(ship,r.fit);const ahead=arcs();C.setGunLine(r.fit,90);ship._cache=null;const side=arcs();assert.notDeepEqual(plain(side),plain(ahead));
});

test('the page offers the heading before and after placing, and a picked gun starts straight ahead',()=>{
 for(const s of ["id=f?'line':'newLine'",'data-ds-heading','aimDraftGun(p)','st.lineYaw=st.linePitch=st.gunYaw=0;/* 2026-12-29'])assert.ok(app.includes(s),s);
});
