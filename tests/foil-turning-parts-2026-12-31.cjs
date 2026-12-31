// 2026-12-31 (user「Bウィングのキャノピー等、Sフォイルの時に回せるようにして欲しい」): docs/foil-turning-parts-2026-12-31.md. A joint turns what it carries with the S-foils (motion.shut) or keeps it upright (motion.level), in any design; the
// B-wing's pod and the Blade Wing's cockpit keep level. The screens are js/app.js itself, run without a page.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{x,run}=require('./helpers/trial-page.cjs')(root),C=run('Core'),G=run('Gfx'),plain=v=>JSON.parse(JSON.stringify(v,(k,q)=>k[0]==='_'?undefined:q)),near=(a,b,e=1e-6,m='')=>assert.ok(a.length===b.length&&[...a].every((v,i)=>Math.abs(v-b[i])<=e),`${m} ${[...a].map(v=>+v.toFixed(4))} ≠ ${[...b].map(v=>+v.toFixed(4))}`);
const example=k=>{const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz')))));C.remount(s,{keepFitPose:true});C.syncCompartments(s);return s;},joint=s=>s.parts.find(C.isTurnJoint),R=Math.PI/180;
const PODS={a_sf_01_b_wing:[[64,66],[4.72,16.9,2.34]],blade_wing:[[61],[8.46,16.96,2.68]]},cache={},craft=k=>cache[k]||(cache[k]={s:example(k),g:G.fleetGeometry(example(k),{trial:true})});
// A design of nobody's: a hull, one S-foil on each side, an ear with a gun on each side of the top and a mast.
function own(){
 const s=C.newShip({...C.HULLS.block,L:8,W:3,H:2.4},'Own','craft');s.zoning='parts';s.zoningVersion=1;const h=C.ensurePrimaryHull(s,{newDesign:true});h.c=[4,1.2,0];s.groups=[];const add=(c,size,more={})=>{const p={id:s.nextId++,k:'struct',c,s:size,form:'box',taper:0,exterior:true,...more};s.parts.push(p);return p;},of={};
 of.wings=[1,-1].map(z=>add([4,1.2,z*4],[3,5,.3],{wing:C.normalizeWing({foil:true,axis:'x',stow:0,open:40,T:2})}));of.ears=[1,-1].map(z=>add([5,3,z*1],[1.6,.5,.9]));of.ears[0].tw=of.ears[1].id;of.ears[1].tw=of.ears[0].id;of.mast=add([2,3.2,0],[.4,.4,1.8]);
 of.guns=[1,-1].map(z=>{const f={id:s.nextId++,k:'claser',p:[5.6,3.5,z*1],a:2,ped:0,base:0,low:0,n:[0,1,0],boreM:.05,barrelM:1.2,localMount:true,frameForward:[1,0,0]};s.fits.push(f);return f;});of.guns[0].tw=of.guns[1].id;of.guns[1].tw=of.guns[0].id;return Object.assign(s,{_of:of});
}
const set=(s,ids,fits,motion)=>{const p={...C.Motion.turnJoint(s,{parts:ids,fits},motion),id:s.nextId++};s.parts.push(p);return p;};

test('what a joint is told is kept, mirrored and saved; one without it stays what it was',()=>{
 assert.deepEqual(plain(C.normalizeMotion('actuator',{shut:200,level:true,lo:-20})),{lo:-20,shut:180,level:true});assert.equal(C.normalizeMotion('actuator',{level:false})?.level,undefined);assert.equal(C.normalizeMotion('traverse',{shut:20,level:true})?.shut,undefined);
 const s=own(),j=set(s,[s._of.ears[0].id],[s._of.guns[0].id],{shut:70}),q=structuredClone(plain(j));C.mirrorMotion(q,s,'tw',2);assert.equal(q.motion.shut,-70);assert.deepEqual(plain(q.motion.members),{parts:[s._of.ears[1].id],fits:[s._of.guns[1].id]});
 const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.deepEqual(plain(joint(back).motion),plain(j.motion));assert.deepEqual([C.isTurnJoint({k:'actuator',motion:{hi:30}}),C.isTurnJoint({k:'actuator'}),C.isTurnJoint({k:'actuator',motion:{shut:0}})],[false,false,true]);
 assert.equal(C.Motion.turners(own()).length,0);
});
test('any part may be turned with the S-foils, guns and all: drawn, seen by the engine, folded aboard; half open is half way',()=>{
 const s=own(),{ears,guns,mast}=s._of,j=set(s,[ears[0].id],[guns[0].id],{shut:70}),m=set(s,[mast.id],[],{level:true}),T=C.Motion.turners(s);assert.deepEqual(plain(T.map(t=>[t.id,t.shut,t.level,t.parts.includes(ears[0].id)||t.parts.includes(mast.id),[...t.fits]])),[[j.id,70,false,true,[guns[0].id]],[m.id,0,true,true,[]]]);
 const g=G.fleetGeometry(s,{trial:true}),wings=g.foils.filter(f=>!f.turn),f=g.foils.find(q=>q.id===j.id);assert.equal(wings.length,2);assert.ok(f.turn&&f.meshes.length);assert.deepEqual([g.turrets.find(t=>t.id===guns[0].id)?.foilId,g.turrets.find(t=>t.id===guns[1].id)?.foilId??null],[j.id,null]);
 const at=d=>G.turnAngle(f,g.foils,Object.fromEntries(wings.map(w=>[w.id,d])));assert.deepEqual([at(1),at(.5),at(0)],[0,35,70]);
 const pose=C.turnPose(s,T[0],70),p=pose.fits.find(q=>q._poseOf===guns[0].id),F=G.foilTransform(f,70);near(p.p,F.point(guns[0].p),1e-6,'the drawing and the engine turn it alike');near(p.n,[0,Math.cos(70*R),Math.sin(70*R)],1e-6);
 const box=C.foldedBox(s),still=own(),b0=C.foldedBox(still);assert.ok(box.d[2]>=b0.d[2]-1e-6);
});
test('what keeps level stands upright however the craft lies, and holds where its axis points up',()=>{
 const f={turn:true,level:true,axis:[1,0,0],pivot:[0,0,0]},I=[1,0,0,0,1,0,0,0,1],roll=n=>x.__in(`trialRollR([1,0,0,0,1,0,0,0,1],${n*R})`);
 for(const n of [0,30,90,-120,179]){const M=roll(n),d=G.levelAngle(f,M),u=G.foilTransform(f,d).direction([0,1,0]);near([0,1,2].map(i=>M[i]*u[0]+M[3+i]*u[1]+M[6+i]*u[2]),[0,1,0],1e-6,'rolled '+n);}
 assert.equal(G.levelAngle(f,[0,1,0,-1,0,0,0,0,1],[0,1,0],33),33,'nose straight up');assert.equal(Math.round(G.levelAngle({...f,axis:[-1,0,0]},roll(40))),-Math.round(G.levelAngle(f,roll(40))));assert.equal(G.turnAngle(f,[],{},null),0,'aboard');
});
test('the B-wing and the Blade Wing: pod, canopy and its guns on a joint inside, nothing else changed',()=>{
 for(const [k,[fits,box]] of Object.entries(PODS)){const {s,g}=craft(k),j=joint(s),[t,...more]=C.Motion.turners(s);assert.equal(more.length,0);assert.ok(j.motion.level&&j.motion.shut===90);assert.deepEqual(plain(t.fits).sort(),fits);
  assert.ok(s.parts.filter(p=>p.k==='cockpit').some(p=>t.parts.includes(p.id)),'the pilot rides in it');assert.equal(g.eyes.cockpit.foilId,j.id,'and looks out of it');near(C.foldedBox(s).d,box,.02);
  const bare=example(k);bare.parts=bare.parts.filter(p=>p.id!==j.id);C.syncCompartments(bare);const a=C.computeStats(bare),b=C.computeStats(s);for(const q of ['mass','volume','accelG','cost','crew'])assert.ok(Math.abs((a[q]??0)-(b[q]??0))<=1e-9*Math.abs(a[q]||1),`${k} ${q}`);
  // Hidden inside what it turns.
  const J=C.partAABB(j),P=s.parts.filter(p=>p!==j&&t.parts.includes(p.id)&&C.isShapePart(p)).map(p=>C.partAABB(p));assert.ok(P.some(p=>[0,1,2].every(i=>p[i]<=J[i]&&p[i+3]>=J[i+3])));}
});
const fly=(k,d)=>{x.given=craft(k);run(`trial.on=true;trial.spectate=false;trial.battle=null;trial.ground=trial.land=trial.landFold=trial.walk=null;trial.turrets=[];trial.launchers=[];trial.P=[0,1e6,0];trial.asset={geometry:given.g};trial.p={};trial.R=[1,0,0,0,1,0,0,0,1];trialFoilReset();trial.foilUnit.fo.d.fill(${d});trial.pod=null;trial.R=[1,0,0,0,1,0,0,0,1];trialPodStep(0);`);};
const go=(d,s)=>run(`(()=>{for(let i=0;i<${Math.round(s*30)};i++){trial.foilUnit.fo.d.fill(${d});trialPodStep(1/30);}})()`),up=(M,v=[0,1,0])=>[0,1,2].map(i=>M[i]*v[0]+M[3+i]*v[1]+M[6+i]*v[2]);
test('in flight the hull goes over about the pilot, who sits still: flat with the S-foils folded, upright with them open',()=>{
 for(const k of Object.keys(PODS)){const id=joint(craft(k).s).id,seen=()=>{const M=plain(run('trial.R')),d=run(`trial.pod.at[${id}]`);return {hull:up(M),pod:up(M,G.foilTransform({turn:true,axis:[1,0,0],pivot:[0,0,0]},d).direction([0,1,0])),seat:up(plain(run('trialSeatR()')))};};
  fly(k,0);let q=seen();assert.ok(Math.abs(q.hull[1])<1e-6&&Math.abs(q.hull[2])>.999,'folded the hull lies flat');near(q.pod,[0,1,0],1e-6);near(q.seat,[0,1,0],1e-6);
  for(const d of [.25,.5,.75,1]){go(d,2);q=seen();near(q.hull.slice(1).map(Math.abs),[Math.sin(d*90*R),Math.cos(d*90*R)],1e-3,k+' '+d);near(q.pod,[0,1,0],1e-3,'level all the way');near(q.seat,[0,1,0],1e-3,'attitude, horizon and stick go by the seat');}
  assert.ok(run('trial.pod.n')===0);
  // Rolled by the stick the pod stays upright, and the angles read those of the seat.
  run(`trial.R=trialRollR(trial.R,${50*R})`);go(1,2);q=seen();near(q.pod,[0,1,0],1e-3);assert.ok(Math.abs(q.seat[1]-Math.cos(50*R))<1e-3);}
 // On the ground nothing goes over.
 fly('a_sf_01_b_wing',1);run('trial.ground=true');go(0,3);assert.equal(run('trial.pod.n'),0);run('trial.ground=null;trial.on=false');
});
test('the lines of fire: asked for in steps for what keeps level, and the engine turns the guns with it',()=>{
 fly('a_sf_01_b_wing',1);const id=joint(craft('a_sf_01_b_wing').s).id;run(`trial.R=trialRollR(trial.R,${47*R})`);go(1,2);const a=run(`trialRayFoils()[${id}]`);assert.equal(a%30,0);assert.ok(Math.abs(((a-run(`trial.pod.at[${id}]`)+540)%360)-180)<=15);run('trial.on=false');
});
test('a shot meets what has turned to where it strikes',()=>{
 // A drum about the long axis, a thick plate on its top and a thin one below; turned half round the thick one is below.
 const box=(id,host,y,t)=>{const v=[[-1,y,-1],[1,y,-1],[1,y,1],[-1,y,1]],n=[0,Math.sign(y),0],q=y>0?[v[0],v[2],v[1],v[0],v[3],v[2]]:[v[0],v[1],v[2],v[0],v[2],v[3]];return {id,host,normal:n,exposed:true,area:4,triangles:q.flat(),armor:{thickness:t}};};
 const u={p:{len:10,width:4,height:4,surface:{patches:[box('a','p7',1,.5),box('b','p7',-1,.01)],turns:[{id:9,o:[0,0,0],a:[1,0,0],hosts:['p7']}]}}},hit={point:[.3,1,.2],dir:[0,-1,0],direct:5},go=()=>plain(C.turnedHits(u,[hit]))[0];
 assert.deepEqual(go(),hit,'nothing told');C.unitTurned(u,{9:180});let h=go();near(h.point,[.3,-1,-.2]);near(h.dir,[0,1,0]);assert.equal(h.direct,5);C.unitTurned(u,{9:0});assert.deepEqual(go(),hit);
 u.p.surface.turns[0].hosts=['p8'];C.unitTurned(u,{9:180});assert.deepEqual(go(),hit,'what the joint does not carry');C.unitTurned(u,null);
});
test('in the design screen: one press makes the joint, on both sides with symmetry; its way of turning, its angle, undo',()=>{
 const s=own();x.given=s;run(`ship=given;S=null;st.mirror=true;st.vmirror=false;fleet.mode='design';trial.on=false;`);const {ears,guns,mast}=s._of,pickOne=(l,ids)=>{x.ids=ids;run(`st.multi={parts:new Set(),fits:new Set()};st.multi.${l}=new Set(ids);st.sel={list:'${l}',id:ids[0]}`);};
 pickOne('parts',[ears[0].id]);assert.match(run('motionMakeHTML()'),/回る関節を付ける/);pickOne('parts',[C.primaryHullPart(s).id]);assert.equal(run('motionMakeHTML()'),'','not the hull itself');pickOne('parts',[s._of.wings[0].id]);assert.equal(run('motionMakeHTML()'),'');
 pickOne('parts',[ears[0].id]);run('motionMake()');let J=s.parts.filter(C.isTurnJoint);assert.equal(J.length,2);assert.deepEqual([J[0].tw,J[1].tw],[J[1].id,J[0].id]);assert.deepEqual(plain(J.map(j=>[j.motion.shut,j.motion.members.parts[0]])),[[90,ears[0].id],[-90,ears[1].id]]);assert.equal(J[1].c[2],-J[0].c[2]);
 assert.equal(run(`motionOwner('parts',${ears[0].id}).id`),J[0].id);pickOne('parts',[ears[0].id]);assert.equal(run('motionMakeHTML()'),'','it has one');
 pickOne('parts',[mast.id]);run('motionMake()');assert.equal(s.parts.filter(C.isTurnJoint).length,3,'one in the middle has no twin');
 const html=run(`motionEditorHTML(motionMover(${J[0].id}))`);for(const w of ['回り方','Sフォイルと連動','水平を保つ','Sフォイルを畳んだ時の角度','畳んだ姿を見る'])assert.ok(html.includes(w),w);assert.doesNotMatch(html,/動く範囲/);assert.match(html,/data-motion-way="foils" aria-pressed="true"/);
 const rig=C.Motion.rig(s).links.find(l=>l.id===J[0].id);assert.deepEqual([rig.turns,rig.lo,rig.hi],['foils',0,90]);
 run(`motionEdit(${J[0].id},m=>{m.shut=-35;})`);assert.deepEqual(plain(J.map(j=>j.motion.shut)),[-35,35]);run(`motionEdit(${J[0].id},m=>{delete m.shut;m.level=true;})`);assert.ok(J.every(j=>j.motion.level&&j.motion.shut===undefined));
 assert.ok(run('undoStack.length')>=2);
});
