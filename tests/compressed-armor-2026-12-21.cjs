// 2026-12-21 #170 ultra-high-pressure armour. User: 「船体装甲を強化する。最大の質量の装甲(燃料最大値と同一)で対320TT、通常は対軽レーザー /
// インペリアル級は対1TT、ヴェネター級は対軽ターボレーザーレベルで / 機関部を守る区画壁の集中防護区画装甲と外殻装甲(窓が描写されない壁面)」,
// answers「圧縮率の上限が燃料と同じ」「200MT 軽ターボレーザー」「集中防護区画壁と外殻の両方」, then「穴の大きさの式を変える」(1/1000),
// 「楔形なので平行面からの侵入は見かけ上の装甲圧が増えるのでは」(path = t / cosθ, uncapped),「厚さの上限は1.5mでなくていい」
// 「いくらでも厚くできるがその分艦内容積が減る」「集中防御と同じ上限」「区画分けの板に装甲化を加える」
// 「鋼0.45ではほぼ何も止められない形に」, and for turrets「砲塔の殻を持つ砲は0.45の最大で」.
// The law: a plate of density ρ (t/m³) and path l (m) holds a shot e (TT) when (e/eps/ρ0)^(1/3) ≤ c·ρ·l/ρ0 (c = 1/1000).
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..');
const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const near=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<=eps*Math.max(1,Math.abs(b)),`${a} != ${b}`);
const same=(a,b,m)=>assert.deepEqual(JSON.parse(JSON.stringify(a??null)),b,m)/* values from the runtime's own realm */;

test('hole 1/1000, no thickness cap, density from steel to the densest hypermatter a tank holds',()=>{
 near(C.PEN.c,.001);assert.ok(C.ARMOR_MAX.hull>=1e3&&C.ARMOR_MAX.cit>=1e3,'no practical thickness limit');assert.equal(C.SURFACE_LIMITS.armorThickness,C.ARMOR_MAX.hull);
 near(C.ARMOR_DENSITY.min,C.K.armorDens);near(C.ARMOR_DENSITY.max,C.HYPERMATTER.densityKgPerM3/1000*C.HYPERMATTER_TANK.kMax);
 near(C.armorNeed(1),1e6,1e-9);near(C.armorNeed(1e-6),1e4,1e-9)/* 1 MT */;near(C.armorNeed(2e-4),58480,1e-3)/* 200 MT */;
 for(const e of [1e-6,2e-4,1,320])near(C.armorStopTT(C.armorNeed(e)),e,1e-9);
 assert.ok(C.armorStopTT(C.K.armorDens*.45)<1e-9,'0.45 m of steel stops less than a kilotonne');
 assert.ok(C.armorNeed(320)/C.ARMOR_DENSITY.max>1000,'320 TT needs over a kilometre of the densest plating square-on');
});

test('the bore law: the rating is held, a larger shot passes, and a slant lengthens the path',()=>{
 for(const e of [1e-6,2e-4,1]){const t=C.armorNeed(e)/C.ARMOR_DENSITY.max;
  near(C.armorBore({integrity:1},1e6,t,C.ARMOR_DENSITY.max,e*.999,e*.999).penetrated,0);
  assert.ok(C.armorBore({integrity:1},1e6,t,C.ARMOR_DENSITY.max,e*1.5,e*1.5).penetrated>0);
  const half=t/2;assert.ok(C.armorBore({integrity:1},1e6,half,C.ARMOR_DENSITY.max,e*.999,e*.999).penetrated>0,'half the plate square-on lets it by');
  near(C.armorBore({integrity:1},1e6,half,C.ARMOR_DENSITY.max,e*.999,e*.999,half/.45).penetrated,0)/* cos 0.45: the path is 2.2× the plate */;}
});

const box=()=>C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'armour');
test('a save keeps densities and any thickness; a partition takes plating that weighs and fills the interior',()=>{
 const base=C.serialize(box());const s=C.deserialize({...base,armor:{hull:30,cit:40,hullDens:1667,citDens:1e6}});
 same(s.armor,{hull:30,cit:40,hullDens:1667,citDens:C.ARMOR_DENSITY.max});same(C.deserialize(C.serialize(s)).armor,JSON.parse(JSON.stringify(s.armor)));
 const p=box(),S0=C.computeStats(p);C.zoneSplit(p,1,0,150);const cut=p.zones.root;assert.ok(cut.a&&cut.b);
 assert.equal(C.zoneSetCutArmor(p,cut.id,2,1000).ok,true);same(cut.armor,{t:2,dens:1000});
 const S=C.computeStats(p),r=S.partitionArmor;assert.equal(r.length,1);assert.ok(r[0].area>0);near(r[0].mass,r[0].area*2*1000,1e-9);
 near(S.partitionArmorMass,r[0].mass,1e-9);assert.ok(S.mass>S0.mass+r[0].mass*.99,'the plating weighs');
 assert.ok(S.interiorVolume<S0.interiorVolume-r[0].area*2*.99,`and takes its volume from the interior`);
 const back=C.deserialize(C.serialize(p));same(back.zones.root.armor,{t:2,dens:1000},'a save keeps it');
 assert.equal(C.zoneSetCutArmor(p,cut.id,0,1000).ok,true);assert.equal(cut.armor,undefined,'thickness 0 removes it');
});

// One generator; the frames are negligible (secMass), so what reaches the generator is what the plating lets by.
// 2026-12-21 user「集中防御は集中防御で重要区画を囲う装甲部分(重要区画が離れてると重くなる)」「反応炉の装甲は反応炉のパーツ側で設定する」.
// 2026-12-24 #205 (user「装甲は実際にモジュール扱いで」) the wear of the box, the reactor's plating and the partitions is read by plate in u.surfaceArmor
// ('cit:fore', 'wall:0', 'cut:7'); it was u.citBox, u.citWall[0] and u.partWall[7]. What the cases say of it is unchanged.
function unit(citadel,partitions,wall){const m={k:'reactor',name:'reactor',crew:0,share:1,vol:1e6,w:1,at:.5,y:0,z:0,vital:1,...(wall?{wall}:{})};
 return {p:{modules:[m],len:100,width:35,height:20,sections:[1],secMass:[1e-9],crewNeed:0,...(citadel?{citadel}:{}),...(partitions?{partitions}:{})},mods:[1],crew:0,secOf:[0],sec:[{s:1e-9,max:1e-9}],fire:[0],secLost:[]};}
const ctx={ev(){},rand:()=>.5,time:0,sunk(){},out(){}};
const FRAME={frame:[100,10,17.5],planes:[]},BOX={lo:[.3,-.5,-.5],hi:[.7,.5,.5]};
// 2026-12-21 user「機関系、反応炉系を含む箱は区画仕切りのように3方を囲む形でいい」→「前面＋左右の側面」
test('the vital box takes a shot once, with the slant of the face it crosses',()=>{
 const t=C.armorNeed(1)/4990*1.001,box={t,dens:4990,area:1e5,box:BOX};
 const a=unit(box,FRAME),ra=C.combatPenetrate(ctx,a,0,2,.99,null,1,.99,[50,0,0]);assert.equal(a.mods[0],1,'the reactor is untouched');near(ra.citadel,.99,1e-6);
 const b=unit(null,FRAME);C.combatPenetrate(ctx,b,0,2,.99,null,1,.99,[50,0,0]);assert.ok(b.mods[0]<1,'without the box the shot reaches it');
 const c=unit(box,FRAME);C.combatPenetrate(ctx,c,0,2,5,null,1,5,[50,0,0]);assert.ok(c.mods[0]<1,'a 5 TT shot goes through');assert.ok(c.surfaceArmor['cit:fore'].integrity<1,'and leaves a hole');
 const thin={...box,t:t*.6},d=unit(thin,FRAME);C.combatPenetrate(ctx,d,0,2,.99,null,1,.99,[50,0,0]);assert.ok(d.mods[0]<1,'0.6 of the plate square-on lets it by');
 const e=unit(thin,FRAME);C.combatPenetrate(ctx,e,0,2,.99,null,1,.99,[30,0,17.5]);assert.equal(e.mods[0],1,'from a slant through the side (cos ≈ 0.50) the same plate holds');
 const g=unit(box,FRAME);C.combatPenetrate(ctx,g,0,2,.99,null,1,.99,[15,10,0]);assert.ok(g.mods[0]<1,'the top is open (user: the box walls the bow face and both sides)');
});
test('the reactor\'s own plating is met before it, the box or not',()=>{
 const t=C.armorNeed(1)/4990*1.001,a=unit(null,null,{A:1e5,t,dens:4990}),ra=C.combatPenetrate(ctx,a,0,2,.99,null,1,.99);assert.equal(a.mods[0],1);near(ra.citadel,.99,1e-6);
 const b=unit(null,null,{A:1e5,t,dens:4990});C.combatPenetrate(ctx,b,0,2,5,null,1,5);assert.ok(b.mods[0]<1);assert.ok(b.surfaceArmor['wall:0'].integrity<1);
});
test('concentrated protection is one box round every vital part; a reactor carries its own plating',()=>{
 const s=box();s.parts=[{id:1,k:'gen',c:[100,40,0],d:20},{id:2,k:'hyper',c:[200,40,0],d:10}];s.nextId=3;s.armor={hull:.45,cit:2,hullDens:C.ARMOR_DENSITY.max,citDens:1000};
 const S=C.computeStats(s),b=S.citBox;assert.ok(b&&b[0]<=90+1e-6&&b[3]>=205-1e-6,'the box spans both parts: '+b);
 const d=[b[3]-b[0],b[4]-b[1],b[5]-b[2]];near(S.citArea,d[1]*d[2]+2*d[0]*d[1],1e-9)/* bow face and both sides (user「前面＋左右の側面」) */;
 s.parts[1].c=[260,40,0];const far=C.computeStats(s);assert.ok(far.citArea>S.citArea,'further apart, a bigger box');assert.ok(far.armorMass>S.armorMass,'and heavier');
 assert.equal(C.setReactorWall(s,1,3,2000).ok,true);assert.equal(C.setReactorWall(s,2,3,2000).ok,false,'only a reactor');
 const W=C.computeStats(s);assert.equal(W.reactorWall.length,1);near(W.reactorWallMass,W.reactorWall[0].area*3*2000,1e-9);/* 2026-12-24 #210 (user「中のパーツは装甲を跨ぐと貫通する(パーツの方が優先され弱点になる)」): with a record of its faces (the reactor's plating makes one) the hyperdrive in the narrowing bow opens the skin's plating where it reaches it */const open=W.skinOpen.reduce((n,o)=>n+o.mass,0);assert.deepEqual([...W.skinOpen.flatMap(o=>[...o.parts]).map(p=>p.id)],[2]);assert.equal(far.skinOpen,undefined);near(W.armorMass-far.armorMass+open,W.reactorWallMass,1e-6);
 const back=C.deserialize(C.serialize(s));same({t:back.parts.find(p=>p.id===1).wallT,d:back.parts.find(p=>p.id===1).wallDens},{t:3,d:2000},'a save keeps it');
 assert.equal(C.setReactorWall(s,1,0,2000).ok,true);assert.equal(s.parts[0].wallT,undefined);
});

test('an armored partition between the entry point and the generator takes the shot first',()=>{
 const t=C.armorNeed(.5)/4990*1.001,plane={id:7,axis:0,at:.75,lo:[0,-1,-1],hi:[1,1,1],area:1e5,t,dens:4990},P={frame:[100,10,17.5],planes:[plane]};
 const a=unit(null,P),ra=C.combatPenetrate(ctx,a,0,2,.49,null,1,.49,[50,0,0])/* entry at the bow end (normalized x 1), generator at x .5 */;
 assert.equal(a.mods[0],1,'held by the partition');near(ra.partition,.49,1e-6);
 const b=unit(null,P);C.combatPenetrate(ctx,b,0,2,2,null,1,2,[50,0,0]);assert.ok(b.mods[0]<1,'a 2 TT shot goes through');assert.ok(b.surfaceArmor['cut:7'].integrity<1);
 const c=unit(null,P),rc=C.combatPenetrate(ctx,c,0,2,.49,null,1,.49);assert.ok(c.mods[0]<1,'no entry point: no partition on the way');assert.equal(rc.partition,undefined);
 const d=unit(null,P);C.combatPenetrate(ctx,d,0,2,.49,null,1,.49,[-50,0,0]);assert.ok(d.mods[0]<1,'from the stern the partition is not on the way');
});

// 2026-12-21 user「船体は4面と各層2面ずつでは？」: a structure's armor is set per face, not per strip of a face.
test('a structure carries its armor per face; every strip of that face weighs it, and a save keeps it',()=>{
 const s=C.newShip({L:180,W:100,H:80,assembly:true},'faces');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:.45,cit:0,hullDens:4990,citDens:4990};
 C.placePart(s,'struct',[90,30,0],[150,80,40],{form:'box'},false);const id=s.parts[0].id,m0=C.computeStats(s).armorMass;
 same(C.setPartFaceArmor(s,id,'top',10),{ok:true,faceArmor:{top:10}});
 const top=C.surfacePatches(s).filter(p=>p.exposed&&p.id.startsWith('p'+id+':top:')).reduce((a,p)=>a+p.exposedArea,0);assert.ok(top>0);
 near(C.computeStats(s).armorMass-m0,top*(10-.45)*4990,1e-6);
 const back=C.deserialize(C.serialize(s));same(back.parts[0].faceArmor,{top:10},'a save keeps it');
 assert.equal(C.setPartFaceArmor(s,id,'top',null).ok,true);assert.equal(s.parts[0].faceArmor,undefined);near(C.computeStats(s).armorMass,m0,1e-9);
 assert.equal(C.setPartFaceArmor(s,id,'up',1).ok,false,'faces are fore, aft, top, bottom, port, stbd');
});

// 2026-12-21 user「0.45を下限としてその分圧縮率を下げる」: a heavy face kept at the 0.45 m floor carries its own, lower plating density.
test('a structure face can carry its own plating density; mass, save and the fleet profile follow it',()=>{
 const s=C.newShip({L:180,W:100,H:80,assembly:true},'facedens');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:.45,cit:0,hullDens:4990,citDens:4990};
 C.placePart(s,'struct',[90,30,0],[150,80,40],{form:'box'},false);const id=s.parts[0].id,m0=C.computeStats(s).armorMass;
 same(C.setPartFaceArmor(s,id,'top',.45,1000),{ok:true,faceArmor:{top:{t:.45,d:1000}}});
 const top=C.surfacePatches(s).filter(p=>p.exposed&&p.id.startsWith('p'+id+':top:'));const area=top.reduce((a,p)=>a+p.exposedArea,0);assert.ok(area>0);
 near(C.computeStats(s).armorMass-m0,area*.45*(1000-4990),1e-6);
 assert.equal(top[0].config.armor.dens,1000);
 const back=C.deserialize(C.serialize(s));same(back.parts[0].faceArmor,{top:{t:.45,d:1000}},'a save keeps it');
 same(C.setPartFaceArmor(s,id,'top',.45,1e9).faceArmor,{top:{t:.45,d:C.ARMOR_DENSITY.max}},'the density stays within ARMOR_DENSITY');
 same(C.setPartFaceArmor(s,id,'top',.45).faceArmor,{top:.45},'no density: the hull plating density');
});

test('every gun with a turret shell carries it as 0.45 m at the densest plating',()=>{
 const guns=Object.values(C.FITS).filter(d=>d.shellArmor);assert.ok(guns.length>=40,String(guns.length));
 for(const d of guns){const s=d.shellArmor;near(s.t,.45);near(s.dens,C.ARMOR_DENSITY.max);assert.ok(s.area>0);
  near(s.mass,s.area*.45*C.ARMOR_DENSITY.max,1e-5)/* the area is kept to 6 figures */;assert.ok(Math.abs(d.mass-(d.machineryMass+s.mass))<=1,d.name);}
});
