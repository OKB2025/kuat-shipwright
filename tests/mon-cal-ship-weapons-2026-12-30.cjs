// 2026-12-30 the user's Mon Calamari ship weapons (Weapons_M01-M03.json; docs/mon-cal-ships-2026-12-30.md): two balls on round receivers and a turret set in under the hull's face, whose door is that
// face (user「モンカラマリ艦のシャッターのついてる位置の構造物は自然に曲面を続けてシャッターも曲面になるようにして」「この形で作る」; 2026-12-27「実際にユーザーも兵装一覧から呼び出せるようにして」).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),cp=require('node:child_process'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),near=(a,b,e,what='')=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),plain=v=>JSON.parse(JSON.stringify(v)),app=read('js/app.js'),K='monCal200Shutter6';
const hull=(o={})=>{const s=C.newShip({L:400,W:200,H:160,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1,...o},'モン・カラマリの砲');s.parts=[];s.fits=[];s.nextId=1;return s;};
// a round tower: its side is a curve of radius r about the upright through x 200
const round=r=>{const s=hull({L:60,W:20,H:20}),p=C.placePart(s,'struct',[200,300,0],[2*r,2*r,200],{form:'cylinder',label:'丸い塔'});p.yaw=p.pitch=p.roll=0;return s;};
const put=(s,p,n,o={})=>{const h=C.rayEnv(s,p.map((v,k)=>v+n[k]*50),n.map(v=>-v),{structOnly:!!s.parts.length});const q=C.placeFit(s,K,h.p,h.n,0,false,o);assert.ok(q.fit,q.err);return q.fit;};

test('the three are in the weapon list, on the figures of the listed guns they follow',()=>{
 for(const [k,barrels,tt] of [['monCalPDRing',3,1.82e-7],['monCal200Quad',4,200],[K,6,200]]){const d=C.FITS[k];assert.equal(d.barrels,barrels,k);near(d.boltTT,tt,tt*1e-9,k);assert.ok(C.MON_CAL_SHIP_GUN_KEYS.includes(k),k);assert.ok(d.mass>0&&d.crew>0&&d.cost>0);}
 assert.match(app,/const WEAPONS = \[[^\n]*C\.MON_CAL_SHIP_GUN_KEYS/,'all of them are offered');const a=C.FITS.monCalPDRing,b=C.FITS.monCalPD;for(const k of ['mass','crew','cost'])near(a[k],b[k],b[k]*.01,k);assert.equal(C.weaponRoles(a).pointDefense,true);
 // the sheet gives the shutter gun a volley every 69 s; the game's rule comes to that by the turret's own volume
 near(C.FITS[K].cycle,69,2,'the pace');
});
test('the registrations are what the script makes of the sheet',t=>{
 if(cp.spawnSync('python3',['-c','import numpy']).status!==0)return t.skip('numpy is not here');
 const r=cp.spawnSync('python3',['scripts/build-mon-cal-weapons.py','--check'],{cwd:root,encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});assert.equal(r.status,0,r.stderr||r.stdout);
});
test('on any ship the door is the face it is put on, sunk a little, and it goes along that face',()=>{
 for(const [s,p,n,R] of [[hull(),[200,160,0],[0,1,0],null],[hull(),[200,80,100],[0,0,1],null],[round(60),[200,300,60],[0,0,1],60]]){
  const f=put(s,p,n,{assetYaw:0}),S=C.setInShape(s,f),q=C.setInGun(f).leaf;assert.ok(!f.float);assert.ok(S);if(R){assert.ok(S.pivot,'a round face: about its axis');near(S.radiusM,R,2,'the radius');for(let r=0;r<=S.rows;r++){const v=S.at(1,r);near(Math.hypot(v[0]-200,v[2]),R,.4,'on the face');}}else{assert.ok(S.move,'a flat face: straight back');for(let r=0;r<=S.rows;r++)near(C.dot(C.sub(S.at(1,r),p),n),0,1e-3,'on the face');}
  const {g,list}=G.meshGunDoors(s),d=list[0],out=v=>R?Math.hypot(v[0]-200,v[2])-R:C.dot(C.sub(v,p),n),P=i=>[0,1,2].map(k=>g.pos[g.idx[i]*3+k]);assert.equal(list.length,1);assert.ok(d.c>0&&d.s>0);
  let hi=-9,lo=9;for(let i=d.s;i<d.s+d.c;i++){const h=out(P(i));hi=Math.max(hi,h);lo=Math.min(lo,h);}assert.ok(hi<-q.sinkM+.15&&hi>-q.sinkM-.15,'its top is '+hi);assert.ok(lo>-q.sinkM-q.thickM-.6,'its back is '+lo);
  // half open it is still under the face, and at the end it has left the opening
  for(const o of [.5,.999]){const F=G.setInPose({rot:[1,0,0,0,1,0,0,0,1],off:[0,0,0],center:[0,0,0]},d,o),ap=v=>{const w=C.sub(v,F.center);return [0,1,2].map(k=>F.rot[k]*w[0]+F.rot[k+3]*w[1]+F.rot[k+6]*w[2]+F.off[k]);};let top=-9,least=9;const inner=S.at(1,S.rows),way=C.norm(C.sub(inner,S.at(1,0)));for(let i=d.s;i<d.s+d.c;i++){const v=ap(P(i));top=Math.max(top,out(v));least=Math.min(least,C.dot(C.sub(v,inner),way));}assert.ok(top<-.2,'under the face at '+o+': '+top);if(o>.9)assert.ok(least>-1.5,'gone from the opening: '+least);}
  // the hull is open there in the picture and whole in the figures
  const T=[];const box=C.setInGun(f).box;void box;const before=(R?C.structTriangles(s.parts[0]):C.hullGeo(s).tris),cut=C.launcherRecessTriangles(s,R?'p1':'hull',before);const area=A=>{let a=0;for(let i=0;i<A.length;i+=9)a+=C.len(C.cross(C.sub([A[i+3],A[i+4],A[i+5]],[A[i],A[i+1],A[i+2]]),C.sub([A[i+6],A[i+7],A[i+8]],[A[i],A[i+1],A[i+2]])))/2;return a;};void T;
  near(area(before)-area(cut),S.lengthM*S.widthM,S.lengthM*S.widthM*.06,'the hole');
 }
});
test('its fire goes out through its own opening alone, and the closed door is hull to every other shot',()=>{
 const s=hull(),f=put(s,[200,80,100],[0,0,1]),g=C.authoredTurretGeometry(f);near(C.dot(g.axis,[0,0,1]),Math.SQRT1_2,1e-6,'it leans half a right angle from the face');
 const ctx={...C.turretRayContext(s)};assert.equal(C.turretClear(s,f,C.norm([1,0,1]),ctx),true,'where it looks');assert.equal(C.turretClear(s,f,[0,0,1],ctx),true,'square from the face');assert.equal(C.turretClear(s,f,C.norm([-1,0,.15]),ctx),false,'not through the back of its pocket');assert.equal(C.turretClear(s,f,C.norm([.2,1,.2]),ctx),false,'nor through its side');
 const arcs=C.fireArcs(s,f);assert.ok(arcs[2]>.5&&arcs[3]===0,plain(arcs).join());
 const h=C.rayEnv(s,[205,80,160],[0,0,-1],{});near(h.t,60,.01,'a shot meets the hull at the door');
});
test('in a battle the doors open to fire, take their time, hold and close; each side has its own',()=>{
 const D=C.setInGun(K).door,P={n:2,arcs:[0,0,5,5,0,0],all:[0,0,10,10,0,0],...D},ship=arcs=>({p:{gunDoors:{...P,arcs:arcs||P.arcs},modules:[]},pos:[0,0,0],yaw:0,velocity:[0,0,0],mods:[]}),at=z=>({id:'t'+z,pos:[0,0,z],yaw:0,velocity:[0,0,0],p:{len:100},mods:[]}),F={gun:10,ion:0,cost:12},go=(u,t,dt=1)=>C.gunDoorStep(u,t,F,12,dt),u=ship();
 near(go(u,at(9000)).F.gun,5,1e-9,'half its fire is behind doors');near(u.gunDoor.o[2],1/D.openS,1e-9);assert.equal(u.gunDoor.o[3],0,'the other side stays shut');for(let i=0;i<3;i++)go(u,at(9000));near(u.gunDoor.o[2],1,1e-9);const r=go(u,at(9000));assert.equal(r.F.gun,10);assert.equal(r.raw,12);
 near(go(ship([0,0,10,10,0,0]),at(9000),8).raw,12*(8-D.openS)/8,1e-9,'a long step holds the time they take');
 // the target goes to the other side: those doors take their time, the ones it left are held, then shut; when it comes straight back they are still open
 assert.ok(go(u,at(-9000)).F.gun<10,'the other side');near(u.gunDoor.o[2],1,1e-9,'held');assert.equal(go(u,at(9000)).F.gun,10,'and back');for(let i=0;i<4;i++)go(u,at(-9000));assert.equal(go(u,at(-9000)).F.gun,10);for(let i=0;i<D.holdS;i++)go(u,at(-9000));assert.equal(u.gunDoor.o[2]<1,true,'the side it left shuts');
 // a ship that turns slowly has the next doors open in time
 const v=ship([0,0,10,10,0,0]);for(let i=0;i<8;i++)go(v,at(9000));let least=1;for(let i=0;i<=120;i++){const a=i/120*Math.PI;least=Math.min(least,go(v,{...at(0),pos:[9000*Math.sin(a),0,9000*Math.cos(a)]},.25).F.gun/10);}assert.ok(least<1,'but not a quick one: '+least);
 C.gunDoorReady(u,null,false,D.holdS+D.closeS);assert.equal(u.gunDoor,undefined,'shut');
 const none={p:{}};assert.equal(C.gunDoorStep(none,at(1),F,12,1).F,F,'a ship without them is as before');
});
test('a tap on the closed door takes hold of the gun (the design screen)',()=>{
 const s=hull(),f=put(s,[200,80,100],[0,0,1]);for(const x of [0,-15,9]){const hull=C.rayEnv(s,[200+x,80,250],[0,0,-1],{launcherCuts:true}),h=G.rayFit([200+x,80,250],[0,0,-1],f,hull?.t);assert.ok(h,'at '+x);}
 assert.match(app,/const launcherCuts=ship\.fits\.some\([^;]*setInGun/);
});
test('a design keeps it, and its profile tells the battle of its doors',()=>{
 const s=hull();put(s,[120,80,100],[0,0,1]);C.placeFit(s,'monCal200Triple',[250,160,0],[0,1,0],0,false);const t=C.deserialize(plain(C.serialize?C.serialize(s):s)),S=C.computeStats(t),p=C.fleetProfile(S,'x',t);assert.ok(!t.fits.find(f=>f.k===K).float);
 assert.equal(p.gunDoors.n,1);assert.ok(p.gunDoors.arcs[2]>0&&p.gunDoors.arcs[2]<p.gunDoors.all[2]);assert.ok(!C.fleetProfile(C.computeStats(hull()),'y',hull()).gunDoors);
});
test('flown by hand the gun looks straight out until its door is open, and the door shuts only when it has turned back',()=>{
 const src=app.match(/function trialGunDoor\(t,want,dt,me\)\{[\s\S]*?\n\}\nfunction trialGunDoors\(\)\{.*\}\n/)[0],trial={turrets:[]},x=vm.createContext({C,trial}),f=vm.runInContext(src+';({trialGunDoor,trialGunDoors})',x),D=C.setInGun(K).door,t={id:7,k:K,setIn:true,yaw:0,el:0};trial.turrets.push(t);
 assert.equal(f.trialGunDoors(),null,'shut');assert.equal(f.trialGunDoor(t,true,.1),true,'the order opens it');for(let s=.1;s<D.openS*.7;s+=.1)f.trialGunDoor(t,true,.1);assert.equal(f.trialGunDoor(t,true,.1),true);for(let s=0;s<D.openS*.4;s+=.1)f.trialGunDoor(t,true,.1);
 assert.equal(t.door,1);assert.equal(f.trialGunDoor(t,true,.1),false,'free to train');assert.equal(f.trialGunDoors()[7],1);t.yaw=.5;for(let s=0;s<D.holdS-.2;s+=.1)assert.equal(f.trialGunDoor(t,false,.1),false,'held');
 for(let s=0;s<3;s+=.1)f.trialGunDoor(t,false,.1);assert.equal(t.door,1,'not on a gun that stands across it');t.yaw=0;for(let s=0;s<D.closeS+.2;s+=.1)f.trialGunDoor(t,false,.1);assert.equal(t.door,0);
 const dead={id:8,k:K,setIn:true,yaw:0,el:0};f.trialGunDoor(dead,true,1,{out:true});assert.equal(dead.door,0,'a ship out of action moves none');
});
