// 2026-12-22 #178 the vehicle designer, stage 1 (user「艦と同じような感じでリパルサーやウォーカー、装輪の車両を作れるモードを追加してみて／反応炉やバッテリー、航空機と同様のシステムのレーザー等々。
// ／まずは構造物プラス内部で組み上げられるモードを作り…」「脚は円形のアクチュエーターパーツと構造物パーツで作られ、車輪は車輪パーツを作る…車両設計はメニューで作り大きさも300メートルくらいはありにする」;
// docs/vehicle-design-2026-12-22.md). The class is a vehicle's only when the design was started as one; the rules that go by length do not change.
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(path.resolve(__dirname,'..'));
const near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),`${m||''} ${a} vs ${b}`),plain=v=>JSON.parse(JSON.stringify(v));
// A body carried 2 m above the ground, room below for legs.
const body=(L=6.4,W=3,H=4,B=2)=>{const s=C.newShip({...C.HULLS.block,L,W,H:B},'V','vehicle');s.designEnvelope={L,W,H};s.armor={hull:.01,cit:0};const b=C.ensurePrimaryHull(s,{newDesign:true});b.c[1]=H-B/2;s._cache=null;C.enableSurfaceMode(s,true,{report:false});s.surfaces.compatAllowed=false;return s;};
// What a tap does, on both sides: align to the face, solve the contact, add.
const tap=(s,k,hit,size,parent)=>[1,-1].map((sg,i)=>{const h={p:[hit.p[0],hit.p[1],hit.p[2]*sg],n:[hit.n[0],hit.n[1],hit.n[2]*sg],kind:'part'},shape={id:-1,k,c:[0,0,0],s:size.slice(),form:k==='struct'?'box':'cylinder',taper:0},part=C.normalizeRoundPart(C.alignStructure(shape,h,'surface')),
 r=C.preparePlacementDraft(s,part,{mode:'surface',parentStructureId:Array.isArray(parent)?parent[i]:parent,hit:h,geometryRevision:1});assert.ok(r.ok,k+' '+JSON.stringify(r.error||r.code||''));r.part.id=s.nextId++;if(r.part.placement?.requestedGeometry)r.part.placement.requestedGeometry.id=r.part.id;s.parts.push(r.part);s._cache=null;return r.part.id;});
const held=S=>{for(const k of ['parts','fits','floatingFits'])assert.deepEqual(plain(S.ungrounded?.[k]||[]),[],'nothing hangs in the air: '+k);};
const part=(s,id)=>s.parts.find(p=>p.id===id),outer=(s,id)=>C.partAABB(part(s,id))[5];
const legged=()=>{const s=body(),root=s.parts[0].id,hip=tap(s,'actuator',{p:[3,3,1.5],n:[0,0,1]},[1,1,.6],root),thigh=tap(s,'struct',{p:[3,3,outer(s,hip[0])],n:[0,0,1]},[.6,1.8,.4],hip),knee=tap(s,'actuator',{p:[3,2.4,outer(s,thigh[0])],n:[0,0,1]},[.5,.5,.3],thigh);C.refreshPlacementGeometry(s);return {s,hip,thigh,knee};};

test('a vehicle is 1.5 to 600 m (2026-12-27; it was 300) and only by choice; the length keeps every other rule',()=>{
 for(const [L,id,craft] of [[1.4,C.shipClassFor(1.4).id,true],[1.5,'vehicle',true],[59.99,'vehicle',true],[60,'vehicle',false],[300,'vehicle',false],[301,'vehicle',false],[600,'vehicle',false],[601,C.shipClassFor(601).id,false]]){const c=C.shipClassFor(L,'vehicle');assert.equal(c.id,id,L+' m');assert.equal(!!c.craft,craft,L+' m');}
 for(const L of [1.5,6.4,20,59.99,60,140,300,600])assert.notEqual(C.shipClassFor(L).id,'vehicle',L+' m: nothing becomes a vehicle by its length');
 assert.ok(!C.SHIP_CLASSES.some(c=>c.id==='vehicle'));assert.equal(C.shipClassRow('vehicle').name,'車両');assert.equal(C.shipClassRow('destroyer').id,'destroyer');assert.equal(C.shipClassRow('none'),null);
 const s=body(),t=C.deserialize(plain(C.serialize(s)));assert.equal(t.shipClass,'vehicle');assert.equal(C.shipClassOf(t).id,'vehicle');assert.deepEqual(plain(t.designEnvelope),{L:6.4,W:3,H:4});assert.equal(C.isCraft(t),true);
 const big=C.newShip({...C.HULLS.block,L:140.2,W:20,H:20},'SPHA','vehicle');assert.equal(C.isCraft(big),false);const asShip=C.newShip({...C.HULLS.block,L:140.2,W:20,H:20},'SPHA','corvette');assert.equal(C.computeStats(big).cls.name,C.computeStats(asShip).cls.name,'from 60 m the firepower class is a ship\'s');assert.equal(C.computeStats(body()).cls.name,'車両');
});
test('a leg of actuators and structure holds together on both sides, before and after a save',()=>{
 const {s,hip,knee}=legged();let S=C.computeStats(s);held(S);assert.deepEqual(plain(S.runningGear),{wheel:0,actuator:4});assert.equal(S.cls.roleText,'ウォーカー');
 for(const id of [...hip,...knee]){const p=part(s,id);assert.equal(p.form,'cylinder');assert.equal(p.s[0],p.s[1]);assert.equal(p.exterior,true);assert.ok(!p.placement?.pendingGeometry);}
 near(part(s,hip[0]).c[2],-part(s,hip[1]).c[2],1e-9);near(part(s,hip[0]).c[2],1.5,.02,'the joint sits half in the face');
 const t=C.deserialize(plain(C.serialize(s))),T=C.computeStats(t);near(T.mass,S.mass,1e-12);held(T);assert.deepEqual(plain(T.runningGear),{wheel:0,actuator:4});
});
// 2026-12-23 #194 (user 2026-12-16, 基準面「船体の最下点」): the legs are no hull. Counted from the feet, a body 5 m high had 0 to 192 m³ of deck room by the length of its legs, and rooms stood in the legs.
test('the decks of a walker stand from its body, whatever the length of its legs',()=>{
 const free=s=>{const D=C.deckCells(s);return D.rows.reduce((n,r)=>n+r.free,0)*D.cellRoomM3;},W=6.5,B=5;
 const carried=lift=>{const s=body(13.5,W,B+lift,B),root=s.parts[0].id;for(const x of [2.6,10.6]){const hip=tap(s,'actuator',{p:[x,lift+B*.35,W/2],n:[0,0,1]},[2,2,.8],root),h=lift+B*.35;tap(s,'struct',{p:[x,h/2,outer(s,hip[0])],n:[0,0,1]},[1.4,h,.8],hip);}C.refreshPlacementGeometry(s);return s;};
 const alone=free(body(13.5,W,B,B));assert.ok(alone>150,alone+' m³ in the body alone');
 for(const lift of [1,2,5,6,10,15]){const s=carried(lift),F=C.deckFrame(s);near(F.y0,lift,1e-9,'the plane is the body\'s underside, legs '+lift+' m');assert.equal(F.n,2);const m3=free(s);assert.ok(Math.abs(m3-alone)<.15*alone,`legs ${lift} m: ${m3} m³ against ${alone}`);
  if(lift===5){const t=C.deserialize(plain(C.serialize(s)));near(C.deckFrame(t).y0,lift,1e-9,'the same after a save');}}
 const keel=body(13.5,W,B+5,B);tap(keel,'struct',{p:[6.75,2.5,W/2],n:[0,0,1]},[1.4,5.4,.8],keel.parts[0].id);assert.ok(C.deckFrame(keel).y0<.5,'a structure fixed to the hull without a joint is hull, as before');
});
test('a wheel stands upright with its axle across the vehicle on every face',()=>{
 const s=body(),at=(p,n,kind='part')=>C.alignStructure({id:-1,k:'wheel',c:[0,0,0],s:[1,1,.4],form:'cylinder',taper:0},{p,n,kind},'surface');
 for(const [p,n,kind] of [[[2,2.5,1.5],[0,0,1]],[[2,2.5,-1.5],[0,0,-1]],[[2,2,.5],[0,-1,0]],[[0,3,.5],[-1,0,0]],[[2,2.5,1.5],C.norm([0,.5,.866])],[[2,2.5,1.5],[0,0,1],'section']]){const w=at(p,n,kind),b=C.partAABB(w);assert.deepEqual(Array.from(w.surfaceNormal).map(v=>v||0).slice(0,2),[0,0]);near(b[3]-b[0],1,1e-6);near(b[4]-b[1],1,1e-6);near(b[5]-b[2],.4,1e-6,'the width lies across');}
 const ids=tap(s,'wheel',{p:[1,2.3,1.5],n:[0,0,1]},[1,1,.4],s.parts[0].id);C.refreshPlacementGeometry(s);const S=C.computeStats(s);held(S);assert.deepEqual(plain(S.runningGear),{wheel:2,actuator:0});assert.equal(S.cls.roleText,'装輪');assert.ok(ids.every(id=>part(s,id).exterior===true));
});
test('a wheel takes no room from the inside but what is sunk in the body, and a round part carries no zone',()=>{
 for(const y of [2.6,3]){const s=body(),q=C.zoneSpace(s),before=q.volume,ids=tap(s,'wheel',{p:[2,y,1.5],n:[0,0,1]},[1,1,.4],s.parts[0].id);C.refreshPlacementGeometry(s);s._cache=null;
  const taken=before-C.zoneSpace(s).volume,sunk=1.5-C.partAABB(part(s,ids[0]))[2],face=Math.PI/4;near(sunk,.08,.01,'0.4 of half its width');assert.ok(taken>=-1e-9&&taken<=2*face*(sunk+q.cell[2])+1e-9,`${y} m up: ${taken} m³ of ${2*face*sunk}, one grid layer (${q.cell[2]} m) of error`);}
 const {s,hip}=legged();assert.equal(C.structureZoneFill(part(s,hip[0])),null);
 const big=body(100,40,60,30),root=big.parts[0].id,before=C.zoneSpace(big),[joint]=tap(big,'actuator',{p:[50,45,20],n:[0,0,1]},[20,20,10],root);C.refreshPlacementGeometry(big);big._cache=null;const after=C.zoneSpace(big),b=C.partAABB(part(big,joint)),sunk=Math.PI*100*(20-b[2]);
 assert.ok(sunk>0&&b[5]>21,'half in, half out');assert.ok(Math.abs(before.volume-after.volume-sunk)<=Math.PI*100*after.cell[2]*1.5,`the joint's inside is no room: ${before.volume} - ${after.volume} against ${sunk} sunk`);
});
test('a round part weighs, costs and is crewed as a cylinder of structure the same size',()=>{
 const {s}=legged();tap(s,'wheel',{p:[1,2.3,1.5],n:[0,0,1]},[1,1,.4],s.parts[0].id);C.refreshPlacementGeometry(s);const o=plain(C.serialize(s)),S=C.computeStats(C.deserialize(plain(o)));
 for(const p of o.parts)if(['actuator','wheel'].includes(p.k)){p.k='struct';delete p.exterior;if(p.placement?.requestedGeometry)p.placement.requestedGeometry.k='struct';}
 const T=C.computeStats(C.deserialize(o));near(S.mass,T.mass,1e-9);near(S.hp,T.hp,1e-9);for(const k of ['actuator','wheel'])for(const f of ['dens','crew','cost','hp'])assert.equal(C.PARTS[k][f],C.PARTS.struct[f],k+' '+f);
});
test('a file with an oval, a zone or a wing on a round part is put right on load',()=>{
 const {s,hip}=legged(),[w]=tap(s,'wheel',{p:[1,2.3,1.5],n:[0,0,1]},[1,1,.4],s.parts[0].id),o=plain(C.serialize(s));Object.assign(o.parts.find(p=>p.id===w),{s:[1,9,.4],form:'box',taper:.5});Object.assign(o.parts.find(p=>p.id===hip[0]),{zoneFill:'storage',wing:{axis:'x'}});
 const t=C.deserialize(o),W=part(t,w),A=part(t,hip[0]);assert.deepEqual(Array.from(W.s),[1,1,.4]);assert.equal(W.form,'cylinder');assert.equal(W.taper,0);assert.equal(W.exterior,true);assert.equal(A.zoneFill,undefined);assert.equal(A.wing,undefined);assert.equal(A.exterior,true);
});
test('without a nozzle a vehicle with legs or wheels is told why it stands still; a ship still lacks an engine',()=>{
 const text=s=>C.computeStats(s).warnings.map(w=>w.lv+w.text);const {s}=legged();assert.ok(text(s).some(t=>t.startsWith('infoノズルがなく、脚でも歩けないため')));/* 2026-12-24 (user「実際にこうやって動かされるAT-ATとできるように各パーツを実装して。」): walking on legs is worked out now, so the old sentence 「車輪・脚での走行はまだ計算しない」 was no longer true; this body stands on its joints without legs that can walk, and the row after it says why */assert.ok(text(s).includes('info'+C.WALK_WHY[C.computeStats(s).walk.why]));assert.ok(!text(s).some(t=>t.includes('エンジンがありません')));
 const plainBody=body();assert.ok(text(plainBody).includes('badエンジンがありません。'));assert.equal('runningGear' in C.computeStats(plainBody),false,'a design without them keeps its figures as they were');assert.equal(C.computeStats(plainBody).cls.roleText,'車両','no nozzle, no wheel, no leg: nothing says how it moves');
 assert.equal(C.computeStats(C.newShip({...C.HULLS.block,L:30,W:12,H:12},'S','smallcraft')).cls.roleText,undefined);
});
test('a round part is placed on faces only, is no replacement for another part and is not baked',()=>{
 for(const k of ['actuator','wheel']){assert.deepEqual(plain(C.placementCapability({k}).allowedModes),['surface'],k);assert.ok(!C.replacementOptions({k:'cargo',c:[0,0,0],d:2,id:5}).includes(k));}
 const {s,hip}=legged();assert.equal(C.bakeStructure(s,part(s,hip[0])).code,'bake-part');
});
test('a cut goes round a joint and a wheel: baking it leaves them as they were',()=>{
 // The editor bakes every confirmed cut (bakeCutsNow, Core bakeAllCuts) and drops its record. A round part keeps no mesh, so a cut that shaped it was lost with the record and the part grew back.
 for(const k of ['actuator','wheel','struct']){
  const s=body(),root=s.parts[0].id,[id]=tap(s,k,{p:[3,3,1.5],n:[0,0,1]},[1,1,.6],root);C.refreshPlacementGeometry(s);const area=T=>{let v=0;for(let i=0;i<T.length;i+=9)v+=C.dot(Array.from(T.slice(i,i+3)),C.cross(Array.from(T.slice(i+3,i+6)),Array.from(T.slice(i+6,i+9))))/6;return Math.abs(v);},whole=area(C.structTriangles(part(s,id)));
  s.solidCuts=[C.normalizeSolidCut({id:s.nextId++,shape:'box',c:[3.5,3,1.9],s:[1,2,.6],structures:true,mirror:true})];const t=C.deserialize(plain(C.serialize(s))),cut=area(C.structTriangles(part(t,id))),inside=C.inStruct?.(part(t,id),[3.2,3,1.75]);
  assert.equal(C.bakeAllCuts(t).ok,true);assert.equal(t.solidCuts.length,0);const u=C.deserialize(plain(C.serialize(t))),after=area(C.structTriangles(part(u,id)));near(after,cut,1e-5,k+': the same before and after the cut is baked');
  if(k==='struct')assert.ok(cut<whole*.9,'a structure is cut');else{near(cut,whole,1e-9,k+' stays whole');if(inside!==undefined)assert.equal(inside,true);}
 }
});
