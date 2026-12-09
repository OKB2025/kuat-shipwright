// 2026-12-08 #81 face thrusters (user「高さ固定の左右上下の大きさを選び構造物に面配置で透明な「スラスタ」を置く形で、面の面積でスラスタの能力を決める」
// 「外に出ている面積だけ数える」「旧姿勢制御スラスターは廃止パーツに移行」; docs/face-thruster-2026-12-08.md).
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
const plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,rel=1e-9,msg)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*rel+1e-12,msg||`${a} != ${b}`);
const H=C.THRUSTER.height;
// A 400 m ship with a 60 × 40 × 20 m block on its back; the block's top is at topY.
const mk=()=>{const s=C.newShip({L:400,W:120,H:60},'Thrusters');s.parts=[{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[150,30,0],d:10}];s.fits=[];s.nextId=100;
 C.placePart(s,'struct',[200,70,0],[60,40,20],{form:'box',allowOverlap:true});const top=C.rayEnv(s,[200,500,0],[0,-1,0],{});return {s,topY:top.p[1]};};
const lay=(s,x,y,z,L,W,opt={})=>C.placePart(s,'thruster',[x,y+H/2,z],[L,W,H],{surfaceNormal:[0,1,0],allowOverlap:true,...opt});

test('the thruster is a shape part laid on a face, of one fixed height, and the attitude thruster part is retired',()=>{
 assert.equal(C.isShapeKind('thruster'),true);assert.deepEqual(plain(C.placementCapability('thruster').allowedModes),['surface'],'always laid on a face');assert.equal(C.PARTS.thruster.group,'support');assert.ok(!C.PARTS.thruster.catalogHidden);
 assert.equal(H,.5);assert.equal(C.THRUSTER.supportTPerM2,500);assert.equal(C.THRUSTER.powerWPerM2,2.5e17);near(C.CRAFT_SYSTEMS.power.thruster*H,C.THRUSTER.powerWPerM2);
 assert.equal(C.PARTS.maneuver.retired,true);assert.equal(C.PARTS.maneuver.catalogHidden,true);assert.equal(C.CONSOLIDATED_PARTS.maneuver,'obsolete');
 const {s,topY}=mk(),t=lay(s,200,topY,0,30,20);assert.deepEqual(plain(t.s),[30,20,H]);assert.equal(t.form,'box');
 const tall=C.placePart(s,'thruster',[200,topY+H/2,0],[10,10,7],{surfaceNormal:[0,1,0],allowOverlap:true,taper:.4,wing:{solar:true},zoneFill:'storage'});assert.equal(tall.k,'thruster','not turned into a panel');assert.equal(tall.s[2],H,'the height asked for is not taken');assert.equal(tall.taper,0);assert.equal(tall.wing,undefined);assert.equal(tall.zoneFill,undefined);
 const o=plain(C.serialize(s));o.parts.find(p=>p.k==='thruster').s[2]=9;o.parts.push({id:900,k:'maneuver',c:[100,30,0],d:4,room:[4,4,4]});const b=C.deserialize(o);
 assert.ok(b.parts.filter(p=>p.k==='thruster').every(p=>p.s[2]===H),'a saved height is brought back to the fixed one');assert.equal(b.parts.find(p=>p.id===900).k,'obsolete');assert.equal(plain(b.consolidatedParts).maneuver,1);
 assert.equal(C.computeStats(b).thrusters.count,2);
});
test('only the face open to space counts: covered by a structure or by the hull it gives nothing, and two laid over each other share the face',()=>{
 const {s,topY}=mk(),a=lay(s,200,topY,0,30,20);near(C.thrusterExposure(s,a).areaM2,600);near(C.thrusterExposure(s,a).exposedM2,600);
 // a second one shifted 5 m of its 20 m width off the first: a quarter... three quarters of it is its own
 const b=lay(s,200,topY,15,30,20);near(C.thrusterExposure(s,b).exposedM2,450);near(C.thrusterExposure(s,a).exposedM2,600,1e-9,'the first keeps its face');
 // a block set on half of the first
 const cover=C.placePart(s,'struct',[200-7.5,topY+H+5,0],[15,20,10],{form:'box',allowOverlap:true});assert.ok(cover);const e=C.thrusterExposure(s,a);near(e.exposedM2,300,1e-9,'half covered');near(e.share,.5);
 // one buried in the block on the ship's back, and one inside the hull
 const inBlock=lay(s,200,topY-10,0,10,10),inHull=lay(s,200,10,0,10,10);assert.equal(C.thrusterExposure(s,inBlock).exposedM2,0);assert.equal(C.thrusterExposure(s,inHull).exposedM2,0);
 // physics review 2026-12-08: a thruster is no part of the body, so one laid on top of another covers it by its own rule; one flagged as interfering gives nothing
 {const q=mk(),lo=lay(q.s,200,q.topY,0,10,10),hi=lay(q.s,200,q.topY+H,0,10,10);assert.equal(C.thrusterExposure(q.s,lo).exposedM2,0,'covered by the one on top');near(C.thrusterExposure(q.s,hi).exposedM2,100);assert.equal(C.thrusterTotals(q.s,{[hi.id]:{overlap:true}}).exposedM2,0);}
 const T=C.thrusterTotals(s);assert.equal(T.count,4);near(T.areaM2,600+600+100+100);near(T.exposedM2,300+C.thrusterExposure(s,b).exposedM2);
});
test('the open area sets what the ship can turn: 500 t a square metre, and the thrusters draw power only as attitude power',()=>{
 const {s,topY}=mk(),S0=C.computeStats(s);assert.equal(S0.craftSystems.maneuverSupport,0);assert.equal(S0.craftSystems.turnK,.2);assert.equal(S0.draw.attitude,0);
 const w=S0.warnings.find(x=>/姿勢制御の対応質量が不足/.test(x.text));assert.ok(w);assert.match(w.text,/スラスターを置いてください/);assert.deepEqual(plain(w.targets),[{tab:'mod',group:'support',part:'thruster'}]);
 lay(s,200,topY,0,30,20);const S=C.computeStats(s),c=S.craftSystems;near(S.thrusters.exposedM2,600);
 const powered=Math.min(1,S.power/Math.max(1,(S.draw.hotel||0)+(S.draw.ray||0)));near(c.maneuverSupport,600*500*powered,1e-9);near(c.maneuverRatio,Math.min(1,c.maneuverSupport/S.mass),1e-9);near(c.turnK,.2+.8*Math.sqrt(c.maneuverRatio),1e-9);
 near(S.draw.attitude,600*C.THRUSTER.powerWPerM2,1e-9,'the panel area times 2.5e17 W a square metre');assert.ok(S.mass>S0.mass,'the panel weighs');
 // enough area: no warning
 lay(s,200,topY,-12,30,3.9);lay(s,170,topY,0,0.1,0.1);const big=C.newShip({L:40,W:12,H:6},'Small');big.parts=[{id:1,k:'gen',c:[20,3,0],d:2},{id:2,k:'fuel',c:[15,3,0],d:1}];big.fits=[];big.nextId=10;
 const top=C.rayEnv(big,[20,500,0],[0,-1,0],{});C.placePart(big,'thruster',[20,top.p[1]+H/2,0],[10,4,H],{surfaceNormal:[0,1,0],allowOverlap:true});const B=C.computeStats(big);
 assert.ok(B.thrusters.exposedM2*500>=B.mass,'40 m² open carries '+B.mass+' t');assert.equal(B.craftSystems.maneuverRatio,1);assert.equal(B.craftSystems.turnK,1);assert.equal(B.warnings.some(x=>/姿勢制御の対応質量が不足/.test(x.text)),false);
});
// physics review 2026-12-08: the same open area on a design with compiled surfaces (the figures are worked out on a working copy of the ship)
test('a design in surface mode gives the same open area, in the figures and after a reload',()=>{
 const {s,topY}=mk(),a=lay(s,200,topY,0,30,20),b=lay(s,200,topY-10,0,10,10);assert.equal(C.enableSurfaceMode(s,true).ok,true);assert.ok(s.surfaces?.version);
 const S=C.computeStats(s),row=id=>S.thrusters.parts.find(q=>q.id===id);near(row(a.id).exposedM2,600);assert.equal(row(b.id).exposedM2,0);near(C.thrusterExposure(s,s.parts.find(q=>q.id===a.id)).exposedM2,600);
 near(S.craftSystems.maneuverSupport,600*500*Math.min(1,S.power/Math.max(1,(S.draw.hotel||0)+(S.draw.ray||0))),1e-9);
 const o=C.deserialize(plain(C.serialize(s))),S2=C.computeStats(o);near(S2.thrusters.exposedM2,600);
});
test('a table-only craft estimate keeps the support its attitude thrusters gave',()=>{
 const {R}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
 // physics review 2026-12-08: this test returned before any assert (it asked for a function that does not exist). It now reads the
 // systems each table-only craft carries (R.CRAFT[k].systems, from estimatedCraftSystems) and fails if there are none to read.
 const keys=Object.keys(R.CRAFT).filter(k=>!R.CRAFT[k].design&&!R.CRAFT[k].snapshot&&R.CRAFT[k].systems);assert.ok(keys.length>=10,'table-only craft with estimated systems: '+keys.length);
 for(const k of keys){const y=R.CRAFT[k].systems;assert.ok(y.maneuverSupport>0,k+' support');assert.equal(y.maneuverRatio,1,k+' ratio');assert.equal(y.turnK,1,k+' turnK');}
 // the support is the craft's mass with its margin, as the attitude thrusters gave before (main 8ede9e68: tie_ln 147.126 t, xwing 217.800 t)
 near(R.CRAFT.tie_ln.systems.maneuverSupport,147.126,1e-5);near(R.CRAFT.xwing.systems.maneuverSupport,217.8,1e-5);
});
