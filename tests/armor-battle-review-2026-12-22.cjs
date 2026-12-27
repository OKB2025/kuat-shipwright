// 2026-12-22 #169/#170 review fixes. User: 「区画分けの板に装甲化を加える」「反応炉の装甲は反応炉のパーツ側で設定する」「0.45を下限としてその分圧縮率を下げる」(a face's
// own density), 「楔形なので…見かけ上の装甲圧が増えるのでは」, 「想定搭載として組み込まれるものも重量として加算して」, 「抵抗はシールド出力で決まるのでは？」,
// 「何故自動配置なのに排熱が足りないのか」(the bundled ships' converter rooms cover their heat).
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C,R,data}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,e=1e-9,m='')=>assert.ok(Math.abs(a-b)<=e*Math.max(Math.abs(a),Math.abs(b),1e-300),`${m} ${a} != ${b}`);
const RHO=4990,ctx=(o={})=>({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){},...o});
// A hull of one box structure with a reactor in its bow fifth (a shot reaches the parts of the fifth it strikes), a partition ahead of it, the vital box and the reactor's own plating.
function design(o={}){const s=C.newShip({L:400,W:120,H:80,assembly:true},'layers');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:o.hull??1,cit:o.cit??0,hullDens:RHO,citDens:RHO};
 C.placePart(s,'struct',[200,40,0],[400,80,120],{form:'box'},false);const box=s.parts[0].id;s.parts.push({id:s.nextId++,k:'gen',c:[345,40,0],d:50},{id:s.nextId++,k:'fuel',c:[326,40,45],d:10});
 if(o.cut){const n=C.zoneSplit(s,1,0,380);assert.ok(n!==false);const r=s.zones.root;assert.equal(C.zoneSetCutArmor(s,r.id,o.cut,RHO).ok,true);}
 if(o.wall)assert.equal(C.setReactorWall(s,2,o.wall,RHO).ok,true);if(o.face)C.setPartFaceArmor(s,box,...o.face);return s;}

test('a design without a surface record gets one when it plates a face, a partition or its reactor; its faces keep the ship\'s plating',()=>{
 const bare=C.deserialize(plain(C.serialize(design())));assert.equal(bare.surfaces,undefined,'no plating of its own: as before');
 for(const o of [{cut:2},{wall:2},{face:['fore',2,1000]}]){const s=design(o);assert.ok(s.surfaces,JSON.stringify(o));
  const raw=plain(C.serialize(s));delete raw.surfaces;/* as the R37 ships were stored */const back=C.deserialize(raw);assert.ok(back.surfaces,'on loading too');
  const top=C.surfacePatches(back).find(q=>q.face==='top'&&q.exposed);assert.equal(top.config.armor.thickness,1,'the ship\'s own plating');}
});
test('from the design to the battle: partition, vital box and reactor plating each hold their share of a shot from the bow',()=>{
 // 2026-12-24 #210/#214 the case changed (user「中のパーツは装甲を跨ぐと貫通する(パーツの方が優先され弱点になる)」, 「区画の装甲は区画として影響してる構造物内に収めて」): a grade of .01 TT, was 1. For 1 TT each of the four is 50 m
 // thick; they do not fit into the 30 m ahead of the reactor, which stood in the bow's plate and in the partition, so that the shot met the reactor in their openings. At .01 TT each is 10.8 m and stands
 // clear of the rest; there the published version gives the same reactor health to four decimals for shots of 1 to 4 times the grade, with all four plates and without each of them.
 const profile=s=>C.fleetProfile(C.computeStats(s),s.name,s),E=.01,q=C.armorNeed(E)/RHO/4*1.002;
 const p=profile(design({hull:q,cut:q,cit:q,wall:q}));assert.equal(p.surface.patches.length>0,true);assert.equal(p.partitions.planes.length,1);near(p.partitions.planes[0].t,q);near(p.partitions.planes[0].dens,RHO);
 near(p.citadel.t,q);near(p.citadel.dens,RHO);const m=p.modules.find(x=>x.k==='reactor');near(m.wall.t,q);near(m.wall.dens,RHO);
 const reactor=(p,e)=>{const u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;const from=[1e4,0,0],o=C.combatIncoming(),i=u.p.modules.findIndex(x=>x.k==='reactor'),face=u.p.surface.patches.find(x=>x.exposed&&x.normal[0]>.99&&x.face==='fore');
  o.direct=e;o.shotE=e;o.shotN=1;o.by.x=e;o.from=from;o.hits=[{point:[face.center[0],0,0],dir:[-1,0,0],direct:e}];C.combatResolve(ctx(),u,o,.25,C.fleetSystems(u));return {hp:u.mods[i],last:u.surfaceLastHit};};
 const shot=2.5*E,held=reactor(p,shot);assert.ok(held.last.remaining>0,'the outer quarter alone lets it by');assert.equal(held.hp,1,'the four, with the structure on the way, hold a shot of 2.5 times the grade');
 for(const without of ['cut','cit','wall']){const o={hull:q,cut:q,cit:q,wall:q};delete o[without];assert.ok(reactor(profile(design(o)),shot).hp<1,'without the '+without+' the reactor is hit');}
});
test('a face\'s own density and the slant of the shot count where it strikes',()=>{
 const s=design({hull:1,face:['fore',.45,1000]}),p=C.fleetProfile(C.computeStats(s),s.name,s),u=C.fleetUnit('t','t',p,0),face=u.p.surface.patches.find(x=>x.exposed&&x.face==='fore');near(face.armor.dens,1000);near(face.armor.thickness,.45);
 const rated=C.armorStopTT(1000*.45),by=(e,dir)=>{u.surfaceArmor=null;return C.surfaceHit(ctx({shot:e}),u,[face.center[0],0,0],e,'shot',false,dir);};
 near(by(rated*.99,[-1,0,0]),0,0);assert.ok(by(rated*1.05,[-1,0,0])>0,'its 1,000 t/m³, not the hull\'s 4,990');
 const c=Math.cos(Math.PI/3),slant=[-c,Math.sqrt(1-c*c),0];near(by(rated*7.9,slant),0,0);assert.ok(by(rated*8.2,slant)>0,'60 degrees off: twice the path, eight times the shot');
});
test('a face\'s density stays through a copy, an edit of its thickness and a save',()=>{
 const s=design({face:['top',.45,1000]});C.enableSurfaceMode(s,true);const id=s.parts[0].id,top=C.surfacePatches(s).find(q=>q.face==='top'&&q.exposed);near(top.config.armor.dens,1000);
 const kept=C.normalizeSurfaces({version:4,patches:[{id:top.id,armor:{material:'standard',thickness:.45,dens:1000}}]}).patches[0];near(kept.armor.dens,1000);
 assert.equal(C.normalizeSurfaces({version:4,patches:[{id:top.id,armor:{thickness:.45,dens:1e9}}]}).patches[0].armor.dens,C.ARMOR_DENSITY.max);assert.equal('dens' in C.normalizeSurfaces({version:4,patches:[{id:top.id,armor:{thickness:.45}}]}).patches[0].armor,false);
 assert.equal(C.setStructureFaceArmor(s,id,'top',.6).ok,true);const back=C.deserialize(plain(C.serialize(s)));near(C.surfacePatches(back).find(q=>q.id===top.id).config.armor.dens,1000);near(C.surfacePatches(back).find(q=>q.id===top.id).config.armor.thickness,.6);
});
test('all plating weighs its density over the composite efficiency and takes its own volume, by areas worked out here',()=>{
 const o={hull:.5,cut:2,cit:1,wall:3},s=design(o),A=C.computeStats(s);s.armor.composite=100;const B=C.computeStats(s);
 for(const k of ['armorMass','partitionArmorMass'])near(B[k]*100,A[k],1e-9,k);near(B.reactorWallMass*100,A.reactorWallMass,1e-9);const wall=A.reactorWall.reduce((n,r)=>n+r.area,0);
 const hull=2*(400*80+400*120+80*120);near(A.partitionArmor[0].area,80*120,.02);assert.ok(wall>=Math.PI*50*50*(1-1e-9)*.9);near(A.reactorWallMass,wall*3*RHO,1e-6);
 near(A.armorMass-A.partitionArmorMass-A.reactorWallMass-A.citArea*1*RHO,hull*.5*RHO,.03,'the outer plating');
 near(A.armorInteriorVolume,hull*.5+A.citArea*1+wall*3+A.partitionArmor[0].area*2,.03,'once each');
});
test('a carried craft keeps its compressed stores and brings none of its own planned load',()=>{
 const raw=plain(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/v_wing_remodel/design.json.gz'))))),s=C.deserialize(plain(raw)),id=+Object.keys(s.zoneContents)[0];assert.equal(C.zoneSetContents(s,id,{gas:.22,compress:50}).ok,true);
 const S=C.computeStats(s),snap=C.designCraftSnapshot(s,S,'x'),b=C.deserialize(plain(snap.blueprint)),again=C.computeStats(b);near(snap.craft.mass,again.mass,1e-4);near(snap.craft.powerProfile.grid.fixed,C.craftCombat(s,S).powerProfile.grid.fixed,1e-9);
 const t=C.deserialize(plain(raw)),T0=C.computeStats(t);t.plannedGround=[{id:'g',name:'troops',kind:'troops',size:1,count:100}];const T1=C.computeStats(t);assert.ok(T1.plannedLoadT>0);
 const c0=C.designCraftSnapshot(t,T1,'y').craft,c1=C.computeStats(C.deserialize(plain(C.designCraftSnapshot(t,T1,'y').blueprint)));near(c0.mass,T0.mass,1e-3);near(c0.mass,c1.mass,1e-3);const p0=C.deserialize(plain(raw)),plainSnap=C.designCraftSnapshot(p0,C.computeStats(p0),'y').craft;for(const k of ['mass','accelG','accelLoaded','speed','speedLoaded','shield'])near(c0[k],plainSnap[k],1e-9,k);near(c0.powerProfile.turnRate,plainSnap.powerProfile.turnRate);
});
test('a ship ordered to a point stops on it, whichever way it lies, and one out of action keeps its own field\'s resistance',()=>{
 for(const point of [[4e4,0,0],[0,0,4e4],[-4e4,0,0]]){const u=C.fleetUnit('a','dreadnaught',plain(data.designs.dreadnaught.p),0);u.pos=[0,0,0];u.stowMode='deployed';u.order={...u.order,type:'move',point};const B=C.fleetBattle([u],true);B.seed=3;
  for(let i=0;i<1600;i++)C.fleetTick(B,.25);const x=B.units[0];assert.ok(C.len(C.sub(x.pos,point))<200,`${point}: ${C.len(C.sub(x.pos,point))} m off`);assert.ok(C.len(x.velocity)<2,'at rest: '+C.len(x.velocity));}
 for(const k of ['imperial','dreadnaught','x_wing_remodel']){const p=data.designs[k]?.p;if(!p)continue;const u=C.fleetUnit('a',k,plain(p),0),live=C.massDragRate(u);u.dead=true;near(C.massDragRate(u),live);}
});
test('a cancelled jump counts the way the field and the drive take, not a stop on the spot',()=>{
 for(const k of ['imperial','venator']){const p=plain(data.designs[k].p),u=C.fleetUnit('u1',k,p,0);u.sys='s';u.side=0;u.pos=[0,0,0];u.velocity=[p.maxSpeed,0,0];const g={id:'g',units:['u1'],sys:'s',spool:{},navigation:null},w={time:0,groups:new Map([['g',g]]),units:new Map([['u1',u]]),wings:new Map()};assert.equal(R.cancelJump(w,'g'),true);
  const a=C.propulsionMotion(u).acc0/C.FLEET_RULES.accelScale*C.STOWED_STOP_SHARE*C.FLEET_RULES.accelScale,kd=C.motionResistanceRate(p.propulsion.massKg)*C.deployedShieldShare({p}),v=p.maxSpeed;
  const way=C.len(g.arriveVel.ahead);assert.ok(way>1e3&&way<=Math.min(v/kd,v*v/(2*a))*1.02,`${k}: ${way} m`);}
});
test('point defence reckons with the bolt that flies in the battle',()=>{
 const v=C.r24GunBolt(0).boltMps,x={pos:[0,0,0]},t={pos:[8000,0,0],velocity:[-800,0,0],p:{len:13,width:12,height:3}};for(let i=0;i<=40;i++){const s=(i-40)*.25;t.pos=[8000-800*s,0,28*s*s];t.velocity=[-800,0,57*s];C.observeMotion([t],.25,i*.25);}
 const aim=b=>C.gunHitChance({pos:x.pos,p:C.POINT_DEFENSE_AIM.p,aim:1},t,8000,2e4,1,C.POINT_DEFENSE_AIM.spreadM,b);near(C.pointDefenseHitChance(x,t,8000,2e4),aim(v));assert.ok(aim(v)<aim(C.GUN_RULES.r24.tlMps));
});
test('the trial gives Core the way a shot flies, in the target\'s frame; the fleet map draws the selected ship\'s own reach',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(app,/hits=\[\]\)\)\.push\(\{point,\.\.\.\(way&&tv\.len\(way\)>0\?\{dir:trialApplyT\(t\.rot,tv\.norm\(way\)\)\}:\{\}\)/);
 assert.equal((app.match(/,tv\.sub\(b\.vel,t\.vel\|\|\[0,0,0\]\)[,)]/g)||[]).length,2/* the hull call may say more after the way (2026-12-27 a burn on one place) */,'bolts, on the field and on the hull');assert.match(app,/m\.aimK,tv\.sub\(m\.vel\|\|/);
 assert.match(app,/R=C\.fleetReach\(selected\.p\),r=R\/scale/);assert.doesNotMatch(app,/distance>C\.FLEET_RULES\.range/);
});
test('the bundled ships: grade of each layer, composite efficiency, and converters that cover their heat',()=>{
 // 2026-12-24 #208/#209 expectation changed (user「作例はこれを使って」「装甲化するのは船体部と主要な雛壇型に積み上がる構造物だけでよく小さいパーツは非装甲でいい」): the ships are the ones the user delivered, with Tector and Victory
 // new. The grade is shared by the layers that stand on the frontal way to the reactor: four, or three on the Separatist ships, whose division has no partition ahead of the reactor (it was four on all). The
 // composite efficiency was solved again so that the Imperial I keeps 2,300 G with fewer plated faces: 247, the Dreadnaughts half of it (it was COMPOSITE_ARMOR.max and half of it). A ship may hold its heat
 // converters as parts of its own (Venator, Victory, Recusant, Munificent, Lucrehulk) instead of room on its decks.
 const need={imperial:1,imperial2:1,tector:1,venator:5e-4,victory:5e-4,dreadnaught:5e-4,dreadnaught_vwing:5e-4,recusant:1e-6,munificent:1e-6,lucrehulk:1e-6},composite=k=>k.startsWith('dreadnaught')?123.5:247;
 for(const k in need){const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/'+k+'.json.gz')))),cuts=[];(function walk(n){if(!n?.a)return;if(n.armor)cuts.push(n.armor);walk(n.a);walk(n.b);})(d.zones?.root);
  assert.equal(cuts.length>0,!/^(?:recusant|munificent|lucrehulk)$/.test(k),k+' armored partitions');const share=C.armorNeed(need[k])/(cuts.length?4:3),wall=d.parts.filter(p=>p.k==='gen'&&p.wallT>0);assert.ok(wall.length,k);
  for(const p of wall)near(p.wallT*p.wallDens,share,2e-2,k+' reactor');near(d.armor.cit*d.armor.citDens,share,2e-2,k+' box');if(cuts.length)near(cuts.reduce((n,a)=>n+a.t*a.dens,0),share,2e-2,k+' partitions');near(d.armor.composite,composite(k),1e-2,k+' composite');assert.equal(d.armor.hull,0,k+': no armor but on the structures that carry it');
  const h=data.designs[k].p.heat,cap=h?.dis?.reduce((n,x)=>n+(x.cap||0),0);assert.ok(cap>0,k+' converters');assert.ok(d.deckHeatM3>0||d.parts.some(p=>p.k==='hdis'),k+' room for converters, or converters of its own');}
 const u=C.fleetUnit('a','lucrehulk',plain(data.designs.lucrehulk.p),0);u.pos=[0,0,0];u.stowMode='deployed';u.order={...u.order,type:'move',point:[-4e4,0,0]};const B=C.fleetBattle([u],true);B.seed=3;
 for(let i=0;i<480;i++)C.fleetTick(B,.25);assert.ok(!B.units[0].out,'two minutes of turning: '+B.units[0].out);assert.ok(B.units[0].ht.qJ<.9*B.units[0].ht.capacityJ);
});
// Second review round, 2026-12-22.
test('the vital box is open astern and above for a shot whose entry point is unknown (no surface record)',()=>{
 // user「機関系、反応炉系を含む箱は区画仕切りのように3方を囲む形でいい」, then「前面＋左右の側面」
 const s=C.newShip({L:400,W:120,H:80,assembly:true},'open box');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:.45,cit:20,hullDens:7.8,citDens:RHO};C.placePart(s,'struct',[200,40,0],[400,80,120],{form:'box'},false);s.parts.push({id:s.nextId++,k:'gen',c:[45,40,0],d:50},{id:s.nextId++,k:'fuel',c:[90,40,45],d:10});
 const q=C.deserialize(plain(C.serialize(s)));assert.equal(q.surfaces,undefined);const p=C.fleetProfile(C.computeStats(q),q.name,q);assert.ok(p.citadel);
 const bored=(face,from)=>{let n=0;for(let k=0;k<30;k++){let sd=k*7919+1;const u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;const o=C.combatIncoming();o.direct=o.shotE=.05;o.shotN=1;o.by.x=.05;o.from=from;o.face[face]=.05;C.combatResolve(ctx({rand:()=>{sd=(sd*16807)%2147483647;return sd/2147483647;}}),u,o,.25,C.fleetSystems(u));if(Object.entries(u.surfaceArmor||{}).some(([id,s])=>id.startsWith('cit:')&&s.integrity<1)/* 2026-12-24 #205: any of the box's three plates (was u.citBox) */)n++;}return n;};
 assert.equal(bored(1,[-1e4,0,0]),0,'astern');assert.equal(bored(4,[0,1e4,0]),0,'above');assert.ok(bored(2,[0,0,-1e4])+bored(3,[0,0,1e4])>0,'its sides stand');
});
test('the load aboard is no hull structure in battle',()=>{
 const p=plain(data.designs.venator.p),toughness=q=>C.hullStructure(q),T=p.plannedLoadT;assert.ok(T>0,'the bundled Venator plans a load');
 const same=(a,b,m)=>{near(a.massT,b.massT,1e-9,m);near(a.total,b.total,1e-9,m);};
 const bare=plain(p);bare.plannedLoadT=0;bare.propulsion.massKg-=T*1000;same(toughness(p),toughness(bare),'with its planned load as without');
 for(const load of [5e5,-T/2])same(toughness(C.loadedShipProfile(plain(p),load)),toughness(p),'nor what it carries beyond it, or less than planned');
});
test('a record made for the plating follows the hull plating\'s slider through the engine and a raw save',()=>{
 const vm=require('node:vm'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),i=app.indexOf('function engineShipState(s)'),src=app.slice(i,app.indexOf('\n',i)),cx=vm.createContext({});vm.runInContext(src,cx);
 const s=design({wall:2});assert.ok(s.surfaces);const sent=JSON.parse(cx.engineShipState(s));assert.equal(sent.surfaces.legacyArmor,undefined);
 s.surfaces=C.normalizeSurfaces(sent.surfaces)/* what the engine gives back */;s.armor.hull=3;const top=C.surfacePatches(s).find(q=>q.face==='top'&&q.exposed);assert.equal(top.config.armor.thickness,3);
 assert.equal((app.match(/legacyArmor\?\?\((?:s|ship)\.surfaces\.armorOnly===1\?undefined/g)||[]).length,3,'the state sent, the history and the saved design alike');
});
