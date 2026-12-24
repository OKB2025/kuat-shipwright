// 2026-12-08 #81 face thrusters (user「高さ固定の左右上下の大きさを選び構造物に面配置で透明な「スラスタ」を置く形で、面の面積でスラスタの能力を決める」
// 「外に出ている面積だけ数える」「旧姿勢制御スラスターは廃止パーツに移行」; docs/face-thruster-2026-12-08.md).
// 2026-12-10 rewritten for the volume thruster (user「スラスタは板のパーツではなく透明で、ある体という形で配置する形、トレンチの砲列に近い立ち位置」;
// capability「平面ととらえた時の面積と奥行き」, placement「削らずに重ねる」, size「縦横奥行きを自由に」). What changed in the expectations, and why:
// - the height is no longer fixed at 0.5 m: a depth asked for is kept (was brought back to 0.5 m);
// - what counts is the face area open on the skin × depth at 1,000 t a cubic metre (was the open face at 500 t a square metre); a thruster
//   covered by a structure, buried, or in open space gives 0 (user「表面に2次元的に配置する」, physics review); two that share space count it once;
// - the power is the open face area × depth × 5e17 W (was the face area × 2.5e17 W);
// - a face sunk more than 10 cm under the skin, or with a structure within 10 cm over it, gives nothing (THRUSTER.clear, physics review);
// - where two share space, the earlier one takes only the columns where it is itself open (physics review 2026-12-10).
// A saved 0.5 m panel keeps its size; resting on the face it is let down by its depth on load (outer face on the skin, guns on it with it), so its support is its area × 500 t as before; a buried one gives nothing.
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
const plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,rel=1e-9,msg)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*rel+1e-12,msg||`${a} != ${b}`);
// A 400 m ship with a 60 × 40 × 20 m block on its back; the block's top is at topY.
const mk=()=>{const s=C.newShip({L:400,W:120,H:60},'Thrusters');s.parts=[{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[150,30,0],d:10}];s.fits=[];s.nextId=100;
 C.placePart(s,'struct',[200,70,0],[60,40,20],{form:'box',allowOverlap:true});const top=C.rayEnv(s,[200,500,0],[0,-1,0],{});return {s,topY:top.p[1]};};
// laid into the top face as the editor lays it: the outer face flush with the skin, D deep into the block
const lay=(s,x,y,z,L,W,D,opt={})=>C.placePart(s,'thruster',[x,y-D/2,z],[L,W,D],{surfaceNormal:[0,1,0],allowOverlap:true,...opt});
// 2026-12-23 #183: W is what a cubic metre of thruster takes (5e17 W, unchanged), K the tonnes it turns (6,164.5; 1,000 before: see the first test).
const W=C.THRUSTER.powerWPerM3,K=C.THRUSTER.supportTPerM3;
const powered=S=>Math.min(1,S.power/Math.max(1,(S.draw.hotel||0)+(S.draw.ray||0)));

test('the thruster is a see-through box of free length, width and depth, laid on a face; the attitude thruster part is retired',()=>{
 assert.equal(C.isShapeKind('thruster'),true);assert.deepEqual(plain(C.placementCapability('thruster').allowedModes),['surface'],'always laid on a face');assert.equal(C.PARTS.thruster.group,'support');assert.ok(!C.PARTS.thruster.catalogHidden);
 assert.equal(C.THRUSTER.version,4/* 2026-12-10 #103 (expectation changed): the built-in control of the ship's own mass (builtInShare) */);assert.equal(C.THRUSTER.builtInShare,1);assert.equal(C.THRUSTER.powerWPerM3,5e17);assert.equal(C.CRAFT_SYSTEMS.power.thruster,C.THRUSTER.powerWPerM3);near(K,C.CRAFT_SYSTEMS.maneuverSupport/* the retired attitude thruster's 1,000 t */*C.THRUST_SCALE/6.1184)/* 2026-12-23 #183 (expectation changed; the omission of #170, which made the ships 3.3 to 7 times as heavy): the thrusters push 6.16 times as hard for the same watts, as the engines have since 2026-12-21 (THRUST_SCALE 6.1184 → 37.717) */;near(W/K,8.11e13,5e-3,'what the built-in control takes a tonne: 5e14 W before');
 assert.equal(C.PARTS.maneuver.retired,true);assert.equal(C.PARTS.maneuver.catalogHidden,true);assert.equal(C.CONSOLIDATED_PARTS.maneuver,'obsolete');
 const {s,topY}=mk(),t=lay(s,200,topY,0,30,20,3);assert.deepEqual(plain(t.s),[30,20,3]);assert.equal(t.form,'box');
 const odd=C.placePart(s,'thruster',[200,topY-3.5,0],[10,10,7],{surfaceNormal:[0,1,0],allowOverlap:true,taper:.4,wing:{solar:true},zoneFill:'storage'});assert.equal(odd.k,'thruster','not turned into a panel');assert.equal(odd.s[2],7,'the depth asked for is kept');assert.equal(odd.taper,0);assert.equal(odd.wing,undefined);assert.equal(odd.zoneFill,undefined);
 const o=plain(C.serialize(s));o.parts.find(p=>p.id===odd.id).s[2]=9;o.parts.push({id:900,k:'maneuver',c:[100,30,0],d:4,room:[4,4,4]});const b=C.deserialize(o);
 assert.equal(b.parts.find(p=>p.id===odd.id).s[2],9,'a saved depth is kept');assert.equal(b.parts.find(p=>p.id===900).k,'obsolete');assert.equal(plain(b.consolidatedParts).maneuver,1);
 assert.equal(C.computeStats(b).thrusters.count,2);
});
test('the part open on the skin counts, area × depth; a thruster covered, buried or in open space gives nothing; space two thrusters share counts once',()=>{
 const {s,topY}=mk(),a=lay(s,200,topY,0,30,20,2);near(C.thrusterVolume(s,a).volumeM3,1200);near(C.thrusterVolume(s,a).countedM3,1200);near(C.thrusterVolume(s,a).openM2,600);
 // a second one shifted 5 m along: a quarter of it is its own (the rest is the first's)
 const b=lay(s,200,topY,5,30,20,2);near(C.thrusterVolume(s,b).countedM3,300);near(C.thrusterVolume(s,a).countedM3,1200,1e-9,'the first keeps its space');
 // 2026-12-10 (user「箱ではなくトレンチ砲列のように表面に2次元的に配置する」, physics review): under a block set on the face, deep in the
 // block, inside the hull, or out in space it is not on the skin: nothing (the box version counted all of these whole)
 C.placePart(s,'struct',[150,topY+5,0],[15,20,10],{form:'box',allowOverlap:true});const under=lay(s,150,topY,0,10,10,1),deep=lay(s,230,topY-8,0,10,10,2),inHull=lay(s,100,10,0,10,10,2),space=lay(s,200,topY+300,0,10,10,2);
 for(const p of [under,deep,inHull,space]){const e=C.thrusterVolume(s,p);assert.equal(e.countedM3,0,'nothing: '+p.id);assert.equal(e.off,true);}
 // half of one laid across the block's edge hangs off it: half counts
 const edge=lay(s,230,topY,0,10,10,2);near(C.thrusterVolume(s,edge).countedM3,100,1e-9,'the half on the block');
 assert.equal(C.thrusterTotals(s,{[a.id]:{overlap:true}}).parts.find(q=>q.id===a.id).countedM3,0,'one flagged as interfering gives nothing');
 const T=C.thrusterTotals(s);assert.equal(T.count,7);near(T.countedM3,1200+300+100);
 // sunk 5 cm it still counts; sunk 20 cm (deeper than THRUSTER.clear) it is under the skin
 {const {s:s2,topY:y2}=mk(),a5=lay(s2,200,y2-.05,0,10,10,2),a20=lay(s2,200,y2-.2,15,10,10,2);near(C.thrusterVolume(s2,a5).countedM3,200);assert.equal(C.thrusterVolume(s2,a20).countedM3,0);}
 // an earlier thruster takes only its open columns: one half under a block set on the face shares nothing in that half
 {const {s:s3,topY:y3}=mk();C.placePart(s3,'struct',[195,y3+5,0],[10,20,10],{form:'box',allowOverlap:true});const e1=lay(s3,200,y3,0,20,10,2),e2=lay(s3,200,y3,0,20,10,2);
  near(C.thrusterVolume(s3,e1).openM2,100);near(C.thrusterVolume(s3,e2).countedM3,0,1e-9,'the open half is the first\'s');
  const e3=lay(s3,195,y3,5,10,10,2);near(C.thrusterVolume(s3,e3).countedM3,0,1e-9,'all of it under the block: nothing');
  const e4=lay(s3,210,y3,0,10,10,2);near(C.thrusterVolume(s3,e4).countedM3,100,1e-9,'half in the first\'s open half');
  // the first's covered half holds no space: a later one laid on top of the covering block reaches down into it and counts whole
  const f1=C.placePart(s3,'thruster',[195,y3+10-6,0],[10,10,12],{surfaceNormal:[0,1,0],allowOverlap:true});near(C.thrusterVolume(s3,f1).openM2,100);near(C.thrusterVolume(s3,f1).countedM3,1200,1e-9,'not cut by the first\'s covered columns');}
 {const A=C.computeStats(s);near(A.draw.attitude-A.mass*W/K/* 2026-12-10 #103: the built-in control's share */,(1200+1200+100)*W,1e-9,'power: the open part of each box × depth (space two share is drawn by both); the covered, buried and floating ones draw none');}
});
test('laid into a structure it cuts nothing and clashes with nothing: the block and the parts it overlaps keep their figures',()=>{
 const {s,topY}=mk(),S0=C.computeStats(s);const blk=s.parts.find(p=>p.k==='struct');
 // 10 m deep into the 20 m block, and one reaching into the reactor below the block
 lay(s,200,topY,0,30,20,10);const r=s.parts.find(p=>p.k==='gen');const into=C.placePart(s,'thruster',[r.c[0],r.c[1]+5,r.c[2]],[6,6,6],{surfaceNormal:[0,1,0],allowOverlap:true});
 const S=C.computeStats(s);assert.equal(S.info[r.id]?.overlap,false,'the reactor is not flagged');assert.equal(S.thrusters.parts.find(q=>q.id===into.id).countedM3,0,'the one inside the hull gives nothing (not on the skin), and is not flagged either');assert.equal(S.info[into.id]?.overlap||false,false);
 near(C.partVolume(blk),60*40*20,1e-9,'the block is whole');near(S.power,S0.power,1e-12,'the reactor gives what it gave');
 assert.equal(S.armorMass,S0.armorMass,'a see-through box has no skin: no armour, and it hides none of the block\'s');
 /* 2026-12-21 #170 (expectation changed; user「大重量の燃料タンクを支えられるレベルには艦内構造や設備なども重くして」→「8 倍」): structure and equipment weigh C.STRUCTURE_MASS_FACTOR (8) times their tabled density */near(S.mass-S0.mass,(6000+216)*C.PARTS.thruster.dens/* 2026-12-23 #187 (expectation changed; user「推力を変更してるので小型機は外装を軽くして反応炉を小さくすれば軽量化されて…」「燃料タンクの密度により外装の重量が変わるように」): a box laid on the skin weighs as structure, its own density; the tank did not change *//(1-C.REPULSORLIFT.massShare),1e-6,'the boxes weigh as structure (0.4 t/m³, with the repulsorlift carried for them), the block keeps its own mass');
});
// 2026-12-10 #103 (expectation changed; user「基本的にデフォルトで重量分の制御は保持する。(旋回時に電力は必要) プラスアルファの旋回力を
// 得るためにスラスタを追加する」): a ship without thrusters controls its own mass (support = mass, turnK 1, 5e14 W a tonne while
// turning) and the thrusters add on top with no cap. Before, it had support 0, turnK 0.2 and a shortage warning pointing at thrusters.
test('every ship controls its own mass; the counted volume adds K tonnes a cubic metre on top; the power is W/K a tonne of mass plus the volume × W while turning (W, K: THRUSTER)',()=>{
 const {s,topY}=mk(),S0=C.computeStats(s);near(S0.craftSystems.maneuverSupport,S0.mass*powered(S0),1e-9,'the built-in control: the ship\'s own mass');near(S0.craftSystems.turnK,Math.max(.2,Math.sqrt(powered(S0))),1e-9);near(S0.draw.attitude,S0.mass*W/K,1e-9,'the thrusters\' watts a tonne while turning');
 assert.equal(S0.warnings.some(x=>/姿勢制御の対応質量が不足/.test(x.text)),false,'no thruster is needed');
 lay(s,200,topY,0,30,20,2);const S=C.computeStats(s),c=S.craftSystems;near(S.thrusters.countedM3,1200);
 near(c.maneuverSupport,(S.mass+1200*K)*powered(S),1e-9);near(c.maneuverRatio,c.maneuverSupport/S.mass,1e-9);near(c.turnK,Math.max(.2,Math.sqrt(c.maneuverRatio)),1e-9);
 near(S.draw.attitude,S.mass*W/K+1200*W,1e-9,'the mass\'s share plus the box volume times the watts a cubic metre');
 const small=C.newShip({L:40,W:12,H:6},'Small');small.parts=[{id:1,k:'gen',c:[20,3,0],d:2},{id:2,k:'fuel',c:[15,3,0],d:1}];small.fits=[];small.nextId=10;
 const B0=C.computeStats(small);const top=C.rayEnv(small,[20,500,0],[0,-1,0],{});C.placePart(small,'thruster',[20,top.p[1]-1,0],[10,4,2],{surfaceNormal:[0,1,0],allowOverlap:true});const B=C.computeStats(small);
 near(B.craftSystems.maneuverRatio,(B.mass+80*K)*powered(B)/B.mass,1e-9,'80 m³ adds 80 × K t over its '+B.mass+' t (as far as its plant powers them: 80 m³ draw 4e19 W)');assert.ok(B.craftSystems.maneuverRatio>1);near(B.craftSystems.turnK,Math.sqrt(B.craftSystems.maneuverRatio),1e-12,'turnK is the square root of the ratio (physics review 2026-12-10)');
 assert.ok(C.designTurnRate(B,40,1)>C.designTurnRate(B0,40,1),'the thrusters turn it faster than the built-in control alone');
 assert.equal(B.warnings.some(x=>/姿勢制御/.test(x.text)),false);
});
test('a saved 0.5 m panel keeps its size and is let down into the face with the guns on it: it counts area × 0.5 m, a buried one nothing',()=>{
 const {s,topY}=mk(),o=plain(C.serialize(s));o.parts.push({id:300,k:'thruster',c:[200,topY+.25,0],s:[30,20,.5],surfaceNormal:[0,1,0],form:'box',taper:0},{id:301,k:'thruster',c:[200,topY-5,0],s:[10,10,.5],surfaceNormal:[0,1,0],form:'box',taper:0});o.nextId=400;
 const b=C.deserialize(o),S=C.computeStats(b),row=id=>S.thrusters.parts.find(q=>q.id===id);assert.deepEqual(plain(b.parts.find(p=>p.id===300).s),[30,20,.5]);
 near(row(300).countedM3,600*.5,1e-9,'the volume the open 600 m² panel gave');assert.equal(row(301).countedM3,0,'the buried one gives nothing (as before)');near(b.parts.find(p=>p.id===300).c[1],topY-.25,1e-9,'let down by its depth: the outer face on the skin (was: not moved on load; extra review 2026-12-10)');
 near(b.parts.find(p=>p.id===301).c[1],topY-5,1e-9,'the buried one stays');
 // a gun saved standing on the panel's top comes down with it and stands on the face (rays pass through thrusters now)
 const o2=plain(C.serialize(s));o2.parts.push({id:300,k:'thruster',c:[200,topY+.25,0],s:[30,20,.5],surfaceNormal:[0,1,0],form:'box',taper:0});o2.nextId=400;o2.fits=[{id:350,k:'pd',p:[205,topY+.5,3],n:[0,1,0]}];
 const b2=C.deserialize(o2),g=b2.fits[0];near(g.p[1],topY,1e-9,'the gun on the face');assert.ok(!g.float,'not floating');b2._keepFitPose=true;C.mountFit(b2,g);delete b2._keepFitPose;assert.ok(!g.float,'a remount keeps it seated');
 // a gun on the block (host-relative point) standing where two old panels overlap comes down once; a structure placed on a panel comes down with it
 {const o4=plain(C.serialize(s));o4.parts.push({id:310,k:'thruster',c:[180,topY+.25,0],s:[10,10,.5],surfaceNormal:[0,1,0],form:'box',taper:0},{id:311,k:'thruster',c:[184,topY+.25,0],s:[10,10,.5],surfaceNormal:[0,1,0],form:'box',taper:0});o4.nextId=400;
  o4.fits=[{id:360,k:'pd',p:[182,topY+.5,0],n:[0,1,0],host:311}];const b4=C.deserialize(o4);near(b4.fits[0].p[1],topY,1e-9,'moved once, not twice');}
 const b3=C.deserialize(plain(C.serialize(b2)));near(b3.parts.find(p=>p.id===300).c[1],topY-.25,1e-9,'a second load does not let it down again');near(b3.fits[0].p[1],topY,1e-9);
});
// physics review 2026-12-08: the same figures on a design with compiled surfaces (the figures are worked out on a working copy of the ship)
test('a design in surface mode gives the same volumes, in the figures and after a reload',()=>{
 const {s,topY}=mk(),a=lay(s,200,topY,0,30,20,2),b=lay(s,100,45,0,10,10,3);assert.equal(C.enableSurfaceMode(s,true).ok,true);assert.ok(s.surfaces?.version);
 const S=C.computeStats(s),row=id=>S.thrusters.parts.find(q=>q.id===id),bOpen=C.thrusterVolume(s,b).countedM3;assert.ok(bOpen>0,'the deck one is open');near(row(a.id).countedM3,1200);near(row(b.id).countedM3,bOpen);
 near(S.craftSystems.maneuverSupport,(S.mass/* 2026-12-10 #103 the built-in control */+(1200+bOpen)*K)*powered(S),1e-9);
 const o=C.deserialize(plain(C.serialize(s))),S2=C.computeStats(o);near(S2.thrusters.countedM3,1200+bOpen);
});
test('a table-only craft estimate keeps the support its attitude thrusters gave',()=>{
 const {R}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
 const keys=Object.keys(R.CRAFT).filter(k=>!R.CRAFT[k].design&&!R.CRAFT[k].snapshot&&R.CRAFT[k].systems);/* 2026-12-20 #163 C expectation changed (user「機種表と航空機の価格表の後始末も進めて」): the fighters and bombers left the table; the six landing craft (lambda, sentinel, barge, laat, laatc, c9979) remain. Was: keys.length>=10. */assert.ok(keys.length>=6,'table-only craft with estimated systems: '+keys.length);
 // 2026-12-10 #103 (physics review): unchanged from before #103 — a table-only type's thrusters stand for its built-in control
 // (estimatedCraftSystems); counting them on top would have turned every table type 3.3 times as fast with no design behind it.
 for(const k of keys){const y=R.CRAFT[k].systems;assert.ok(y.maneuverSupport>0,k+' support');assert.equal(y.maneuverRatio,1,k+' ratio');assert.equal(y.turnK,1,k+' turnK');}
 // 2026-12-20 #163 C expectation changed (user「機種表と航空機の価格表の後始末も進めて」): tie_ln (147.126) and xwing (217.8) left the table; the landing craft's values, unchanged from before (measured on the base), are pinned instead.
 near(R.CRAFT.laat.systems.maneuverSupport,751.343832,1e-5);near(R.CRAFT.lambda.systems.maneuverSupport,1331.28,1e-5);
});
// 2026-12-10 (user「箱ではなくトレンチ砲列のように表面に2次元的に配置する」): the thruster is a region drawn on the skin.
test('drawn as its outer face only; rays for seating and placement pass through it, picking still finds it; a face saved on an old panel is dropped',()=>{
 const {s,topY}=mk(),seated=C.alignStructure({k:'thruster',c:[0,0,0],s:[4,4,2],form:'box'},{p:[200,topY,0],n:[0,1,0],kind:'part'},'surface');near(seated.c[1]+1,topY,1e-9,'the placement solve lays it in, outer face on the skin');
 const t=lay(s,200,topY,0,30,20,4),T=C.thrusterFaceTriangles(t);assert.equal(T.length,18,'one rectangle');
 for(let i=0;i<18;i+=3)near(T[i+1],topY,1e-9,'every corner on the outer face');
 const n=C.cross(C.sub([T[3],T[4],T[5]],[T[0],T[1],T[2]]),C.sub([T[6],T[7],T[8]],[T[0],T[1],T[2]]));assert.ok(n[1]>0,'facing out');near(Math.abs(n[1]),2*30*20/2*2/2,1e-9);
 const through=C.rayEnv(s,[205,500,3],[0,-1,0],{});assert.notEqual(through.part?.id,t.id,'a placing ray goes through to the block');near(through.p[1],topY,1e-6);
 const picked=C.rayEnv(s,[205,500,3],[0,-1,0],{thrusters:true});assert.equal(picked.part?.id,t.id,'a click selects it');
 const o=plain(C.serialize(s));o.surfaces={version:o.surfaces?.version||1,patches:[...(o.surfaces?.patches||[]),{id:`p${t.id}:top:0:0`,authored:true,armor:{}}]};
 const b=C.deserialize(o);assert.ok(!(b.surfaces?.patches||[]).some(q=>String(q.id).startsWith(`p${t.id}:`)),'the old panel\'s face is gone');
});
