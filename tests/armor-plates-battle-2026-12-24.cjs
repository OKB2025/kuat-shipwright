// 2026-12-24 #205 The armour plates in battle, handled as modules. User 2026-12-24「装甲は実際にモジュール扱いで」. The rules they follow: 2026-11-18「破壊されたモジュールで被害を決める。
// 耐久力という数値は無し」「壊した体積の割合で」, 2026-12-21「船体は4面と各層2面ずつでは？」(a plate is one face of a structure, not a strip of it) and「前面＋左右の側面」(the vital box).
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C,R}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,e=1e-9,m='')=>assert.ok(Math.abs(a-b)<=e*Math.max(Math.abs(a),Math.abs(b),1e-300),`${m} ${a} != ${b}`);
const RHO=4990,HALF=1-C.PEN.destroyed,ctx=(o={})=>({events:[],ev(u,text){this.events.push(text);},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){},...o});
// Five boxes in a row (one in each section), a small tower on the middle one; 1 m of plating, a reactor in the bow box with the vital box round it and its own 3 m.
let made=null;const profile=()=>{if(made)return made;const s=C.newShip({L:500,W:120,H:80,assembly:true},'plates');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:1,cit:1,hullDens:RHO,citDens:RHO};
 for(let i=0;i<5;i++)C.placePart(s,'struct',[50+100*i,40,0],[100,80,120],{form:'box'},false);C.placePart(s,'struct',[250,90,0],[40,20,40],{form:'box'},false);
 s.parts.push({id:s.nextId++,k:'gen',c:[450,40,0],d:50},{id:s.nextId++,k:'fuel',c:[420,40,30],d:10});C.setPartFaceArmor(s,1,'aft',1,RHO);assert.equal(C.setReactorWall(s,7,3,RHO).ok,true);return made=C.fleetProfile(C.computeStats(s),s.name,s);};
const unit=()=>{const u=C.fleetUnit('t','t',profile(),0);u.pos=[0,0,0];u.yaw=0;return u;};
// One shot of e TT square on the middle of a face; what goes on inside comes back.
const patchOf=(u,host,face)=>u.p.surface.patches.find(q=>q.exposed&&q.host===host&&q.face===face),shoot=(u,host,face,e,c=ctx())=>{c.shot=e;const q=patchOf(u,host,face);return C.surfaceHit(c,u,q.center.slice(),e,'shot',false,q.normal.map(v=>-v));};
const zoneLeft=(u,sec,face)=>{C.surfaceArmorSync(u);return u.zi[sec*6+face];};
// A part and its plating alone, as in compressed-armor-2026-12-21.cjs: the frames are negligible, so what reaches the reactor is what the plating lets by.
const FRAME={frame:[100,10,17.5],planes:[]},BOX={lo:[.3,-.5,-.5],hi:[.7,.5,.5]},bare=o=>({p:{modules:[{k:'reactor',name:'反応炉',crew:0,share:1,vol:1e6,w:1,at:.5,y:0,z:0,vital:1,...(o.wall?{wall:o.wall}:{})}],len:100,width:35,height:20,sections:[1],secMass:[1e-9],crewNeed:0,...(o.citadel?{citadel:o.citadel}:{}),partitions:o.partitions||FRAME},
 mods:[1],crew:0,secOf:[0],sec:[{s:1e-9,max:1e-9}],fire:[0],secLost:[]});

test('the strips of one face within one section are one plate, those of two sections two',()=>{
 const strip=(id,host,face,x,normal,area,thickness,o={})=>({id,host,face,area,center:[x,3,-2],normal,exposed:true,armor:{material:o.material||'standard',thickness,...(o.dens?{dens:o.dens}:{})},...(o.hidden?{exposed:false}:{})});
 const p={len:100,width:20,height:10,sectionCuts:[.2,.4,.6,.8],sections:[1,1,1,1,1],armorDens:5000,surface:{patches:[strip('a','hull','top',-5,[0,1,0],100,2),strip('b','hull','top',5,[.1,-.2,-.97],300,4,{dens:1000}),strip('c','hull','top',35,[0,1,0],50,2),
  strip('d','p7','top',0,[0,1,0],10,1,{material:'dense'}),strip('e','hull','fore',48,[1,0,0],20,3),strip('covered','hull','top',0,[0,1,0],1e6,2,{hidden:true}),strip('unplated','hull','aft',-48,[-1,0,0],20,0)]}};
 const T=C.combatPlates(p),row=id=>T.byId.get(id),of=id=>T.byPatch.get(p.surface.patches.find(q=>q.id===id));assert.deepEqual(Array.from(T.rows,r=>r.id),['hull:top:2','hull:top:4','p7:top:2','hull:fore:4']);assert.equal(C.combatPlates({...p}),T,'a copy of the profile (a ship loaded on the map) keeps the table');
 assert.equal(of('a'),row('hull:top:2'));assert.equal(of('b'),row('hull:top:2'));assert.equal(of('c'),row('hull:top:4'));assert.equal(of('covered'),undefined);assert.equal(of('unplated'),undefined);near(T.area,T.rows.reduce((n,r)=>n+r.area,0));
 const top=row('hull:top:2');near(top.area,400);near(top.vol,100*2+300*4);near(top.t,1400/400);near(top.dens,(200*5000+1200*1000)/1400);assert.equal(top.sec,2);assert.equal(top.face,3,'the way its biggest strip looks');near(top.at,(200*.45+1200*.55)/1400);near(top.y,3/5);near(top.z,-2/10);
 near(row('p7:top:2').dens,5000*1.25,1e-9,'the material counts');assert.equal(row('hull:fore:4').name,'艦首区画 艦首の装甲板');assert.equal(row('hull:top:4').name,'艦首区画 上面の装甲板');
});
// 2026-12-25 #209, #208 (user「作例はこれを使って」「装甲化するのは船体部と主要な雛壇型に積み上がる構造物だけでよく小さいパーツは非装甲でいい」): 173 plates of 331 strips; the Imperial before it had every small part plated, 930 of 2,884.
test('the bundled Imperial: its strips are plates, one a structure\'s face and section, and hold the same volume',()=>{
 const p=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/imperial/prepared.json.gz')))).profile,T=C.combatPlates(p),size=q=>(q.plated?.area??(q.exposed?q.area:0))-(q.lost||0)/* its plating runs on under the bare parts that stand on it */,strips=p.surface.patches.filter(q=>size(q)>0&&q.armor.thickness>0),faces=Array.from(T.rows).filter(r=>r.what==='face');
 const cuts=p.sectionCuts,section=q=>cuts.filter(c=>q.center[0]/p.len+.5>=c).length;
 assert.equal(faces.length,new Set(strips.map(q=>[q.host,q.face,section(q)].join())).size);assert.ok(faces.length>150&&faces.length<strips.length*.6,`${faces.length} plates of ${strips.length} strips (173 of 331 on 2026-12-25)`);
 near(faces.reduce((n,r)=>n+r.vol,0),strips.reduce((n,q)=>n+size(q)*q.armor.thickness,0),1e-9,'volume');near(faces.reduce((n,r)=>n+r.area,0),strips.reduce((n,q)=>n+size(q),0),1e-9,'area');
 assert.deepEqual(Array.from(T.rows).filter(r=>r.what==='citadel').map(r=>[r.id,r.face]),[['cit:fore',0],['cit:port',3],['cit:stbd',2]]);near(Array.from(T.rows).filter(r=>r.what==='citadel').reduce((n,r)=>n+r.area,0),p.citadel.area,1e-5/* each wall is written with six digits */);
 assert.deepEqual(Array.from(T.rows).filter(r=>r.what==='cut').map(r=>r.id),p.partitions.planes.map(q=>'cut:'+q.id));assert.equal(Array.from(T.rows).filter(r=>r.what==='reactor').length,p.modules.filter(m=>m.wall?.t>0).length);
 assert.equal(p.modules.some(m=>m.k==='plate'||/装甲板/.test(m.name)),false,'the plates are no modules of the profile: every loop over those stays as it was');
});
test('two strips of one id, as the bundled Imperial has them far apart: each is of the plate it lies on',()=>{
 const p=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/imperial/prepared.json.gz')))).profile,seen=new Map();for(const q of p.surface.patches)if(q.exposed)seen.set(q.id,[...(seen.get(q.id)||[]),q]);
 const twice=[...seen.values()].filter(v=>v.length>1);assert.ok(twice.length>=2,'the case is there: '+twice.length);const T=C.combatPlates(p);let apart=0;
 for(const v of twice){const plates=v.map(q=>T.byPatch.get(q));for(const [i,q] of v.entries()){assert.equal(plates[i].id.split(':').slice(0,2).join(':'),q.host+':'+q.face);assert.equal(plates[i].sec,p.sectionCuts.filter(c=>q.center[0]/p.len+.5>=c).length);}if(plates[0]!==plates[1])apart++;}assert.ok(apart>0);
 // A shot on the one that lies further aft wears the plate there and leaves the other's whole.
 const [far,near2]=twice.find(v=>T.byPatch.get(v[0])!==T.byPatch.get(v[1])).sort((a,b)=>a.center[0]-b.center[0]),u=C.fleetUnit('t','t',p,0),c=ctx({shot:1}),t=far.triangles,at=[0,1,2].map(i=>(t[i]+t[i+3]+t[i+6])/3);C.surfaceHit(c,u,at,1,'shot',false,far.normal.map(v=>-v));
 assert.equal(u.surfaceLastHit.patch,far.id);assert.deepEqual(Object.keys(u.surfaceArmor),[T.byPatch.get(far).id]);assert.ok(u.surfaceArmor[T.byPatch.get(far).id].integrity<1);assert.equal(u.surfaceArmor[T.byPatch.get(near2).id],undefined);
});
test('a plate is destroyed when half of its volume is gone; from then on it stops nothing, and it is named once',()=>{
 const u=unit(),c=ctx(),v=9600*1,bored=C.PEN.c*(1/C.PEN.eps)**(2/3)*1/* the hole of a 1 TT shot through 1 m */;let left=1,shots=0;
 while(left>HALF){assert.ok(shoot(u,'p5','fore',1,c)<1,'it still takes its share');shots++;left*=1-bored/v;if(left>HALF){near(u.surfaceLastHit.integrity,left);assert.deepEqual(c.events,[]);}}
 assert.equal(shots,7);assert.equal(u.surfaceLastHit.integrity,0,'less than half left: destroyed');assert.equal(u.surfaceArmor['p5:fore:4'].integrity,0);assert.equal(zoneLeft(u,4,0),0,'nor is anything left of the zone it covered');assert.deepEqual(c.events,['艦首区画 艦首の装甲板 破壊']);
 for(let i=0;i<3;i++)assert.equal(shoot(u,'p5','fore',1,c),1,'the shot goes on whole');assert.equal(shoot(u,'p5','fore',1e-6,c),1e-6);assert.equal(c.events.length,1);
 assert.equal(u.surfaceArmor['p5:top:3'],undefined,'its neighbour is untouched');assert.deepEqual(Array.from(C.lostPlates(u),r=>r.id),['p5:fore:4']);
});
test('a plate of less than a hundredth of the outer plating goes without a line in the log, and is among the losses',()=>{
 const u=unit(),c=ctx(),T=C.combatPlates(u.p),share=id=>T.byId.get(id).vol/T.faceVol;assert.ok(share('p6:top:1')<.01&&share('p3:port:1')>=.01);
 shoot(u,'p6','top',100,c);assert.equal(u.surfaceArmor['p6:top:1'].integrity,0);assert.deepEqual(c.events,[]);shoot(u,'p3','port',100,c);assert.deepEqual(c.events,['後部区画 左舷の装甲板 破壊']);
 shoot(u,'p1','stbd',1,c);assert.deepEqual(Array.from(C.lostPlates(u),r=>r.id),['p3:port:1','p6:top:1'],'the biggest first');assert.deepEqual(Array.from(C.hurtPlates(u),x=>x.row.id),['p3:port:1','p6:top:1','p1:stbd:0'],'a worn one after them');
});
test('the three plates of the vital box wear, and go, each for itself',()=>{
 const t=1,citadel={t,dens:RHO,area:3e4,box:BOX},A=[10*17.5,40*10,40*10].map(a=>a/(175+800)*3e4),ids=['cit:fore','cit:port','cit:stbd'],state=u=>ids.map(id=>u.surfaceArmor?.[id]?.integrity??1);
 const v=bare({citadel}),stopped=C.armorStopTT(RHO*t)*.9;for(let i=0;i<20;i++)C.combatPenetrate(ctx(),v,0,2,100,null,1,.02,[50,0,0]);assert.ok(C.combatPenetrate(ctx(),v,0,2,stopped,null,1,stopped,[50,0,0]).path.length>0,'its front is shot through');
 for(const side of [-17.5,17.5])assert.equal(C.combatPenetrate(ctx(),v,0,2,stopped,null,1,stopped,[0,0,side]).path.length,0,'its sides hold as before');
 const T=C.combatPlates(bare({citadel}).p);ids.forEach((id,i)=>{near(T.byId.get(id).area,A[i]);near(T.byId.get(id).vol,A[i]*t);});assert.deepEqual(Array.from(T.rows,r=>r.name),['集中防御 前面の装甲板','集中防御 左舷の装甲板','集中防御 右舷の装甲板']);
 for(const [from,hit] of [[[50,0,0],0],[[0,0,-17.5],1],[[0,0,17.5],2]]){const u=bare({citadel}),r=C.combatPenetrate(ctx(),u,0,2,1,null,1,1,from),left=1-1000*t/A[hit];state(u).forEach((v,i)=>near(v,i===hit?left:1,1e-9,ids[hit]+' '+ids[i]));
  assert.ok(r.citadel>0);assert.deepEqual(plain(r.plates),[{id:ids[hit],name:T.byId.get(ids[hit]).name,before:1,after:+left.toFixed(3)}],'the record names the plate met');assert.deepEqual(plain(r.path).map(s=>s.k),['reactor'],'and its path the modules only');}
 for(const [f,hit] of [[0,0],[3,1],[2,2]]){const u=bare({citadel});C.combatPenetrate(ctx(),u,0,f,1,null,1,1);assert.deepEqual(state(u).map(v=>v<1),ids.map((_,i)=>i===hit),'no entry point: by the face struck');}
 for(const [from,f] of [[[0,10,0],4],[null,4],[null,1]]){const u=bare({citadel}),r=C.combatPenetrate(ctx(),u,0,f,1,null,1,1,from);assert.deepEqual(state(u),[1,1,1],'open above and astern');assert.equal('plates' in r,false);}
 const u=bare({citadel}),c=ctx(),big=.02/* bores 1 m of it with a hole of 74 m² */;for(let i=0;i<60;i++)C.combatPenetrate(c,u,0,2,100,null,1,big,[50,0,0]);assert.deepEqual(state(u),[0,1,1]);assert.deepEqual(c.events.filter(x=>/装甲/.test(x)),['集中防御 前面の装甲板 破壊']);
 const w=bare({citadel:{...citadel,box:undefined}});C.combatPlates(w.p).rows.forEach(r=>near(r.area,1e4));
});
test('a partition and a reactor\'s own plating are plates too, always named when they go',()=>{
 const plane={id:7,axis:0,at:.75,lo:[0,-1,-1],hi:[1,1,1],area:1500,t:2,dens:RHO},u=bare({partitions:{...FRAME,planes:[plane]},wall:{A:1500,t:2,dens:RHO}}),c=ctx(),first=C.combatPenetrate(c,u,0,2,1,null,1,1,[50,0,0]);
 assert.deepEqual(c.events.slice(0,2),['艦尾区画 装甲の仕切り 7 破壊','反応炉の装甲 破壊']);assert.deepEqual(plain(first.plates),[{id:'cut:7',name:'艦尾区画 装甲の仕切り 7',before:1,after:0},{id:'wall:0',name:'反応炉の装甲',before:1,after:0}]);assert.ok(first.partition>0&&first.citadel>0);
 const second=C.combatPenetrate(c,u,0,2,1,null,1,1,[50,0,0]);assert.equal(second.partition,undefined);assert.equal(second.citadel,undefined);assert.equal('plates' in second,false,'a destroyed plate is not met');assert.equal(c.events.filter(x=>/装甲/.test(x)).length,2);
 assert.deepEqual(Array.from(C.lostPlates(u),r=>r.id).sort(),['cut:7','wall:0']);
});
test('no random number is drawn for a plate',()=>{
 // Counted on the state before the change with the same shots: 6 draws for the 1 TT shot from port that goes through the plating, the vital box, the reactor's own plating, the reactor and the fuel; none for one the plating stops.
 const resolve=(e,rand)=>{const u=unit(),q=patchOf(u,'p5','port'),o=C.combatIncoming();o.direct=o.shotE=e;o.shotN=1;o.by.x=e;o.from=[200,0,-1e4];o.hits=[{point:q.center.slice(),dir:[0,0,1],direct:e}];C.combatResolve(ctx({rand}),u,o,.25,C.fleetSystems(u));return u;};
 let draws=0;const count=()=>{draws++;return .5;};const through=resolve(1,count);assert.equal(draws,6);assert.equal(through.mods[0],0);assert.ok(through.surfaceArmor['cit:port'].integrity<1&&through.surfaceArmor['wall:0'].integrity<1);draws=0;const held=resolve(1e-9,count);assert.equal(draws,0);assert.equal(held.surfaceLastHit.remaining,0);
});
test('fire without a struck point is spread over the strips; every strip of a plate meets it as it stood before',()=>{
 // Two strips on one plate against the same plate as one strip: the same wear, the same energy inside, no draw of its own while the plating holds.
 const run=(E,shots,split)=>{const u=unit();if(split){const p={...u.p,surface:{...u.p.surface,patches:u.p.surface.patches.flatMap(q=>!q.exposed||!q.triangles?.length?[q]:[{...q,area:q.area/2},{...q,id:q.id+'b',area:q.area/2}])}};u.p=p;}
  let draws=0;const o=C.combatIncoming();o.direct=E;o.shotE=E;o.shotN=shots;o.by.x=E;o.from=[0,1e4,0];o.face[4]=E;const c=ctx({rand:()=>{draws++;return .5;}});C.combatResolve(c,u,o,.25,C.fleetSystems(u));return {u,draws};};
 const held=run(1e-3,1e6,true);assert.equal(held.draws,0,'the plating holds: nothing goes on inside, nothing is drawn');assert.ok(Object.keys(held.u.surfaceArmor).length>1);for(const s of Object.values(held.u.surfaceArmor))assert.ok(s.integrity>.99);
 const one=run(20,20,false).u,two=run(20,20,true).u,outer=Object.keys(one.surfaceArmor).filter(id=>/^p/.test(id));assert.ok(outer.length>1&&outer.some(id=>one.surfaceArmor[id].integrity<.99));for(const id of outer)near(two.surfaceArmor[id].integrity,one.surfaceArmor[id].integrity,1e-9,id);
});
test('what rounding leaves of a step whose hits all have their points is not spread over the ship',()=>{
 const u=unit(),q=patchOf(u,'p4','top'),r=patchOf(u,'p5','port'),o=C.combatIncoming(),E=.3;o.direct=E*2+E/7;o.shotE=o.direct;o.shotN=1;o.by.x=o.direct;o.from=[0,1e4,0];o.face[4]=o.direct;o.hits=[E,E,E/7].map((e,i)=>({point:(i===1?r:q).center.slice(),dir:(i===1?r:q).normal.map(v=>-v),direct:e}));
 C.combatResolve(ctx(),u,o,.25,C.fleetSystems(u));assert.deepEqual(Object.keys(u.surfaceArmor).filter(id=>/^p/.test(id)).sort(),['p4:top:2','p5:port:3'],'only the plates that were struck');
});
test('two ships with one profile and a module list each keep a table each',()=>{
 const a=unit(),b=unit();b.p={...b.p,modules:b.p.modules.slice()};assert.equal(a.p.surface.patches,b.p.surface.patches);const A=C.combatPlates(a.p),B=C.combatPlates(b.p);assert.equal(C.combatPlates(a.p),A,'not made again when the other has been asked');assert.equal(C.combatPlates(b.p),B);
});
const craft=u=>{u.p={...u.p,cls:{...u.p.cls,craft:true}};return u;};/* 2026-12-30 (user「せいぜい数日で応急処置ができるくらいが関の山では？」, docs/ship-repair-2026-12-30.md): only craft are mended between sorties */
test('the dock mends a craft\'s plates by the modules\' rule, and the zones with them; a ship\'s it leaves',()=>{
 {const s=unit();shoot(s,'p4','port',1);const was=plain(s.surfaceArmor);C.dockResupplyStep(s,600);assert.deepEqual(plain(s.surfaceArmor),was);}
 const u=craft(unit()),dt=60,r=1-Math.exp(-dt/C.DOCK.repairS);shoot(u,'p4','top',100);shoot(u,'p4','port',1);shoot(u,'p1','top',1);const holed=zoneLeft(u,2,4),was=plain(u.surfaceArmor);assert.ok(holed<.6);
 u.secLost=[0];C.dockResupplyStep(u,dt);assert.ok(zoneLeft(u,2,4)>holed+.2,'the zone rises, also after the next tick');const worn=was['p4:port:2'].integrity,lost=was['p1:top:0'].integrity;assert.equal(was['p4:top:2'].integrity,0);assert.ok(worn<1&&lost<1);
 near(u.surfaceArmor['p4:top:2'].integrity,HALF+C.PEN.destroyed*Math.max(.02,r));near(u.surfaceArmor['p4:port:2'].integrity,worn+(1-worn)*r);assert.equal(u.surfaceArmor['p1:top:0'].integrity,lost,'nobody mends a lost section');
 for(let i=0;i<400;i++)C.dockResupplyStep(u,dt);near(zoneLeft(u,2,4),1,1e-6,'the zone is whole again');near(zoneLeft(u,2,3),1,1e-6);assert.equal(C.lostPlates(u).length,0);
 const held=C.armorStopTT(RHO*1)*.9;assert.ok(shoot(u,'p4','top',held)<1e-6*held,'and the plate stops a shot again');
});
test('a ship made ready again (the yard, combatInit) has whole plating',()=>{
 const u=unit();shoot(u,'p4','top',100);shoot(u,'p4','port',1);assert.ok(zoneLeft(u,2,4)<1&&u.armor<1);C.combatInit(u);assert.equal(zoneLeft(u,2,4),1);assert.equal(zoneLeft(u,2,3),1);near(u.armor,1);assert.equal(C.hurtPlates(u).length,0);
});
test('the plan\'s plates are not worn by the copy that is executed',()=>{
 const plane={id:7,axis:0,at:.75,lo:[0,-1,-1],hi:[1,1,1],area:1e5,t:1,dens:RHO},u=Object.assign(unit(),bare({partitions:{...FRAME,planes:[plane]},citadel:{t:1,dens:RHO,area:3e4,box:BOX},wall:{A:1e5,t:1,dens:RHO}})),hit=x=>C.combatPenetrate(ctx(),x,0,2,1,null,1,1,[50,0,0]);
 hit(u);const keep=plain({...u,p:0}),copy={...u,...C.combatClone(u)};for(let i=0;i<3;i++)hit(copy);const after=plain({...u,p:0});for(const k of ['surfaceArmor','partWall','citBox','citWall'])assert.deepEqual(after[k],keep[k],k);
});
test('the map\'s supply line: worn plates are mended anywhere, destroyed ones at home, as the modules are',()=>{
 const w={squads:new Map()},home={home:true},u=Object.assign(craft(unit()),{squads:[],supplyBase:1e6}),T=C.combatPlates(u.p),need=ln=>{C.surfaceArmorSync(u)/* as every tick does */;return R.supplyNeeds(w,u,ln);},K=1e6*R.SUPPLY.repair*.3/T.area;for(const ln of [null,home]){const nd=need(ln);assert.equal(nd.plate,0);assert.equal(nd.plateLost,0);}
 shoot(u,'p4','top',100);shoot(u,'p4','port',1);const was=plain(u.surfaceArmor),area=id=>T.byId.get(id).area,all=Object.keys(was),worn=all.filter(id=>was[id].integrity>0),gone=all.filter(id=>!(was[id].integrity>0));assert.ok(gone.includes('p4:top:2')&&worn.includes('p4:port:2'));
 const field=need(null),yard=need(home);near(field.plate,worn.reduce((n,id)=>n+(1-was[id].integrity)*area(id),0)*K,1e-9,'the share gone, by area');assert.equal(field.plateLost,0,'away from home nobody replaces a destroyed plate');near(yard.plate,field.plate);near(yard.plateLost,gone.reduce((n,id)=>n+C.PEN.destroyed*area(id),0)*K,1e-9,'it lacks the half that is gone');
 near(yard.total-field.total,yard.plateLost+yard.parts+yard.crew,1e-6,'and the total counts it');
 const give=(nd,k)=>R.supplyGive(w,u,{total:nd.plate+nd.plateLost,plate:nd.plate,plateLost:nd.plateLost},(nd.plate+nd.plateLost)*k);
 give(field,1);near(u.surfaceArmor['p4:port:2'].integrity,1);assert.equal(u.surfaceArmor['p4:top:2'].integrity,0);assert.equal(need(null).plate,0,'mended: nothing more is asked');assert.equal(zoneLeft(u,2,4)<.6,true);
 give(need(home),.5);near(u.surfaceArmor['p4:top:2'].integrity,HALF+C.PEN.destroyed*.5,1e-9,'it comes back from the half that is left');near(need(home).plate,yard.plateLost*.5,1e-9,'and lacks what it lacked, less the gift');
 for(let i=0;i<3;i++)give(need(null),1);assert.equal(need(home).plate+need(home).plateLost,0);near(zoneLeft(u,2,4),1,1e-9);
 // A plate inside the ship alone is worn: it is mended too.
 u.surfaceArmor['cit:port']={integrity:.8,load:0,at:0};const inner=need(null);near(inner.plate,.2*area('cit:port')*K);give(inner,1);near(u.surfaceArmor['cit:port'].integrity,1);
});
test('the superlaser\'s pulse takes the plating of the struck zone, of every plate that reaches into it, and it stays gone',()=>{
 const t=unit(),c=ctx(),u={pos:[0,1e4,0]};t.shield=0;C.swPulse(c,u,t,1);assert.ok(!t.dead);assert.equal(t.surfaceArmor['p4:top:2'].integrity,0);assert.ok(c.events.includes('中央区画 上面の装甲板 破壊'));assert.equal(shoot(t,'p4','top',1,c),1,'nothing stops a shot there');
 // Each plate loses what of it lies in the zone: the middle fifth of the ship, the strips that look up.
 const L=t.p.len,cuts=t.p.sectionCuts,T=C.combatPlates(t.p),at=T.rows.filter(r=>r.what==='face'),share=new Map(at.map(r=>[r.id,[0,0]]));for(const q of t.p.surface.patches){const r=T.byPatch.get(q);if(!r)continue;const v=share.get(r.id),V=q.area*q.armor.thickness,[a,b]=q.xRange.map(x=>x+L/2),n=q.normal;v[1]+=V;if(n[1]>=Math.max(Math.abs(n[0]),Math.abs(n[2])))v[0]+=V*Math.max(0,Math.min(b,cuts[2]*L)-Math.max(a,cuts[1]*L))/(b-a);}
 const met=at.filter(r=>share.get(r.id)[0]>0);assert.ok(met.length>=2,met.map(r=>r.id).join());for(const r of at){const [v,V]=share.get(r.id),left=1-v/V;near(t.surfaceArmor[r.id]?.integrity??1,left>HALF?left:0,1e-6,r.id);}
 const left=t.zi[2*6+4];assert.equal(zoneLeft(t,2,4),left,'also after the next tick');
});
test('a design without a surface record: its zones are the plates',()=>{
 const full=profile(),p={...plain({...full,surface:0}),surface:null};delete p.surface;const z=2*6+4;
 const u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];const c=ctx(),E=.01,hit=()=>{const o=C.combatIncoming();o.direct=o.shotE=E;o.shotN=1e4;o.by.x=E;o.from=[0,1e4,0];o.face[4]=E;o.zw=new Array(30).fill(0);o.zw[z]=E;C.combatResolve(c,u,o,.25,C.fleetSystems(u));return u.zi[z];};
 let last=1,shots=0;while(last>0&&shots<40){const now=hit();assert.ok(now===0||now>HALF,'no plate is left with less than half of it: '+now);last=now;shots++;}assert.equal(last,0);assert.equal(c.events.filter(x=>x==='中央区画 上面の装甲板 破壊').length,1);assert.deepEqual(Array.from(C.lostPlates(u),r=>r.id),['zone:'+z]);
 const T=C.combatPlates(p),Z=C.combatZones(p,5);assert.equal(T.rows.some(r=>r.what==='face'),false);assert.equal(T.zones.length,30);near(T.zones[z].vol,Z.A[z]*Z.T[z]);assert.equal(T.zones[z].name,'中央区画 上面の装甲板');
 hit();assert.equal(c.events.filter(x=>x==='中央区画 上面の装甲板 破壊').length,1);const r=1-Math.exp(-60/C.DOCK.repairS);u.secLost=[];craft(u);C.dockResupplyStep(u,60);near(u.zi[z],HALF+C.PEN.destroyed*Math.max(.02,r));
 const t=C.fleetUnit('t','t',p,0);t.shield=0;C.swPulse(ctx(),{pos:[0,1e4,0]},t,1);assert.equal(t.zi[z],0);
});

// ---------- the page ----------
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),jp=/[\u3040-\u30ff\u3400-\u9fff]/;
const page=()=>{const cx=vm.createContext({C,R,console,navigator:{language:'en-US'}}),run=code=>vm.runInContext(code,cx);for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 run("var window=globalThis;const esc=String,num=(v,d)=>d==null?String(v):Number(v).toFixed(d),setHTML=(el,html)=>{el.innerHTML=html;},crewShare=()=>null,crewCls=()=>'',crewPct=()=>100;const $=()=>null;/* 2026-12-28 (user「地上兵器や艦船、航空機の操作UIも…作り直して」, docs/control-ui-2026-12-28.md): the own ship's figures are in a window; none is shut here */let trial={},voy={w:{time:0,groups:new Map(),units:new Map(),battles:new Map()},tac:{sys:0}};");
 for(const name of ['armourFaces','armourFacesHTML','powerSplitHTML','statusFlagsHTML','surfaceRuntimeHTML','trialSelfUpdate','fleetDamageList','voyHitText','hitcamDraw','hitcamHurt','hitcamWorst','trialDurText','voyFuelText','voyShipCard']){const a=app.indexOf('function '+name+'('),b=app.indexOf('\n}',a),one=app.slice(a,app.indexOf('\n',a));assert.ok(a>=0,name);run(/\}\s*$/.test(one)?one:app.slice(a,b+2));}
 const english=s=>{const out=cx.KSI18n.english(s);assert.doesNotMatch(out,jp,s+' => '+out);return out;},html=h=>{for(const text of h.split(/<[^>]*>/))if(text.trim())english(text);for(const m of h.matchAll(/(?:aria-label|title)="([^"]*)"/g))english(m[1]);return h;};
 return {cx,run,english,html,call:(fn,...a)=>{cx.args=a;return run(fn+'(...args)');}};};
const beaten=()=>{const u=unit();shoot(u,'p4','top',100);shoot(u,'p6','top',100);shoot(u,'p6','port',100);for(const [h,f,n] of [['p1','top',1],['p2','top',2],['p3','port',3],['p5','stbd',4]])for(let i=0;i<n;i++)shoot(u,h,f,1);C.combatPenetrate(ctx(),u,3,0,1000,null,1,1000);u.mods=u.mods.map(()=>1);C.surfaceArmorSync(u);return u;};
test('the screens name the lost plates after the modules, within their old limits',()=>{
 const {run,call,html,english,cx}=page(),u=beaten(),hurt=Array.from(C.hurtPlates(u)),lost=Array.from(C.lostPlates(u)),T=C.combatPlates(u.p);assert.ok(lost.length>=4&&hurt.length>6,JSON.stringify(lost.map(r=>r.name)));
 u.mods[1]=0;const list=call('fleetDamageList',u);assert.equal(list,`反応物サイロ 1/1 破壊、装甲板 ${lost.length}/${T.rows.length} 破壊・${hurt.length-lost.length} 損傷`);english(list);assert.equal(call('fleetDamageList',unit()),'');
 const grazed=unit();grazed.surfaceArmor={'p1:top:0':{integrity:1-1e-12,load:0,at:0}};assert.equal(C.hurtPlates(grazed).length,1);assert.equal(call('fleetDamageList',grazed),'','a trace off a plate, as the rest of a step\'s fire spread over all faces leaves, is no damage to list');assert.doesNotMatch(call('surfaceRuntimeHTML',grazed),/data-surface-armor/);
 const text=html(call('surfaceRuntimeHTML',u)),rows=/data-surface-armor>(.*?)<\/p>/.exec(text)[1].split('<br>'),says=x=>x.row.name+' · '+(x.integrity>0?`残存 ${Math.round(x.integrity*100)}%`:'破壊'),alike=new Map();for(const x of hurt)alike.set(says(x),(alike.get(says(x))||0)+1);const lines=[...alike],six=lines.slice(0,6);assert.ok(lines.length>6,'more than six different ones');
 assert.equal(rows.length,7,'six lines and the rest in one');assert.equal(rows[0].split('<')[0],lost[0].name+' · 破壊');assert.equal(rows[6],`ほか ${hurt.length-six.reduce((n,x)=>n+x[1],0)} 枚`);
 rows.slice(0,6).forEach((r,i)=>assert.equal(r,six[i][0]+(six[i][1]>1?`<span> ×${six[i][1]}</span>`:'')));
 const twice=unit();twice.surfaceArmor=Object.fromEntries(hurt.slice(0,1).flatMap(x=>T.rows.filter(r=>r.name===x.row.name)).concat(T.rows.filter(r=>r.what==='face')).filter((r,i,a)=>a.findIndex(q=>q.name===r.name)!==i||a.findIndex((q,j)=>j>i&&q.name===r.name)>i).slice(0,9).map(r=>[r.id,{integrity:0,load:0,at:0}]));html(call('surfaceRuntimeHTML',twice));assert.match(call('surfaceRuntimeHTML',twice),/装甲板 · 破壊<span> ×\d+<\/span>/,'plates of one name and state are one line');assert.doesNotMatch(call('surfaceRuntimeHTML',unit()),/data-surface-armor/);
 const self={hidden:true,innerHTML:''};cx.me=u;run('trial={p:me.p,battle:{me,b:{units:[me]},ticker:[]}}');call('trialSelfUpdate',{querySelector:()=>self});const fuel=u.p.modules[1].name;
 assert.ok(self.innerHTML.includes(`損傷 ${[...new Set([fuel,...lost.map(r=>r.name)])].slice(0,3).join('・')} ほか`),self.innerHTML);html(self.innerHTML);
 run("const voyCrumbs=()=>'',voyUnitState=()=>'',voyCrewHTML=()=>'',voyStoresText=()=>'',voyNeedText=()=>'',voySupplyLine=()=>'',voyHitLogHTML=()=>'',voyOrderButtons=()=>'',voyCommon=()=>null,voyPowerAimHTML=()=>'',voySwHTML=()=>'',voySensHTML=()=>'',voyTractorHTML=()=>'',voyDisabledHTML=()=>'',voyCarriedTacHTML=()=>'',voy3D=()=>false");
 const card=call('voyShipCard',[u]),names=[...new Set([fuel,...lost.map(r=>r.name)])];assert.ok(card.includes(`損傷：${names.slice(0,6).join('・')}${lost.length+1>6?' ほか':''}</p>`),card);english(`損傷：${names.slice(0,6).join('・')} ほか`);
});
test('the armour bar shows what is left of each face, and says nothing of a load',()=>{
 const {call,html}=page(),u=unit();shoot(u,'p5','fore',1);C.surfaceArmorSync(u);const h=html(call('armourFacesHTML',u)),bow=Math.round(u.zi[4*6]*100);assert.ok(bow<100);assert.match(h,new RegExp(`title="艦首 残存 ${bow}%"[^>]*><b[^>]*>[^<]*</b><em style="height:${bow}%">`));assert.match(h,/title="上面 残存 100%"[^>]*><b[^>]*>[^<]*<\/b><em style="height:100%">/);assert.doesNotMatch(h,/負荷/);
});
test('the record of a hit and its replay name the plates it destroyed inside',()=>{
 const {run,call,english}=page(),step=(name,before,after)=>({i:0,k:'reactor',name,before,after,at:.5,y:0,z:0}),rec=(path,plates)=>({sec:2,face:3,thick:1,path,...(plates?{plates}:{})}),box={id:'cit:port',name:'集中防御 左舷の装甲板',before:.6,after:0},worn={id:'cut:7',name:'中央区画 装甲の仕切り 7',before:1,after:.9};
 for(const [r,text] of [[rec([step('反応炉',1,.5)],[worn,box]),'集中防御 左舷の装甲板 破壊'],[rec([step('反応炉',1,.5)],[{...worn,after:0}]),'中央区画 装甲の仕切り 7 破壊'],[rec([step('反応炉',.5,0)],[box]),'反応炉・集中防御 左舷の装甲板 破壊'],[rec([step('反応炉',1,.5)],[worn]),null],[rec([step('反応炉',1,.5)]),null]]){
  const line=call('voyHitText',r);assert.equal(line,'左舷 中央区画 · 貫通 → '+(text||'反応炉'));english(line);const drawn=[];
  const g=new Proxy({measureText:s=>({width:s.length*6}),fillText:s=>drawn.push(s)},{get:(o,k)=>k in o?o[k]:()=>{},set:()=>true});run("var document={body:{}},getComputedStyle=()=>({fontFamily:''}),hitcamMask=()=>null,hitcamFit=(g,t)=>t,hitcamEase=x=>x,textWidthEst=()=>10,HITCAM_COL={}");
  call('hitcamDraw',g,320,200,{modules:[]},r,1);assert.equal(drawn.at(-1),text||'反応炉 100→50%')/* 2026-12-30 (user「邪魔、右上に移して」) the last line names the part worst hurt, was 「損傷」 */;for(const s of drawn)english(s);}
});
test('the notes on plating and salvos say what the rule does, in English too',()=>{
 const {english}=page(),texts=[...app.matchAll(/シールドを抜けた砲火は[^<'`]*?弾を止め(?:ない|ません)。/g)].map(m=>m[0]);assert.equal(texts.length,2);assert.doesNotMatch(app,/装甲に負荷として溜まり|一度に当たるので装甲を破りやすく/);
 const whole=[/<p class="note">(シールドを抜けた砲火は1発ごとに装甲板に当たる。[^<]*)<\/p>/,/<p class="note fleet-rules">([^<]*)<\/p>/,/'(斉射：同じ種類の砲がそろって撃ちます。[^']*次の斉射まで間が空きます。)':'連続射撃/,/'(斉射：同じ種類の砲がそろって撃ちます。[^']*最初の斉射は[^']*)'/].map(re=>{const m=re.exec(app);assert.ok(m,String(re));return m[1];});
 for(const t of whole)english(t);assert.match(english(whole[0]),/half of its volume/);assert.match(english(whole[1]),/half of its volume/);assert.match(english(whole[2]),/shot by shot/);assert.match(english(whole[3]),/shot by shot/);
});
