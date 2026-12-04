// 2026-12-04 (user「シールドは指向性を持って張られるのでは？まだ完成してない？」「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」):
// the main field is a hemisphere everywhere it is judged (docs/shield-redesign-spec-2026-11-29.md 「実装の範囲と残り」).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),copy=x=>JSON.parse(JSON.stringify(x)),P=copy(vm.runInContext('YardFleetData.designs.cr90.p',cx)),INFO=copy(vm.runInContext('YardFleetData.designs.cr90.info',cx));
const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
function world(){const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[{key:'a',name:'A',p:copy(P),info:copy(INFO)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'a',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],g=[...w.groups.values()].find(q=>q.units.includes(u.id)),h=[...w.groups.values()].find(q=>q.units.includes(e.id)),home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const [G,U,pos] of [[g,u,[0,0,0]],[h,e,[3000,0,0]]]){G.sys=home;G.transit=null;G.inbound=null;G.order={type:'hold'};Object.assign(U,{sys:home,pos,velocity:[0,0,0],warp:null,jump:null});}
 return {w,u,e,home};}
test('strategic map: a ship\'s field turns towards its commanded target at 30°/s (it had no bearing there)',()=>{
 const {w,u,e,home}=world();u.shieldFace=[-1,0,0];u.order={...u.order,type:'attack',target:e.id};
 for(let i=0;i<8;i++)R.tick(w,.25);assert.ok(w.battles.has(home),'a battle');
 const ang=Math.acos(Math.max(-1,Math.min(1,-u.shieldFace[0])))*180/Math.PI;assert.ok(Math.abs(ang-60)<2,'turned '+ang+'° from its start in 2 s');
 for(let i=0;i<20;i++)R.tick(w,.25);const d=C.norm(C.sub(e.pos,u.pos));assert.ok(C.dot(u.shieldFace,d)>.999,'faces its target: '+u.shieldFace+' / '+d);
 assert.ok(C.shieldFaceK(u,e.pos)>3.99&&C.shieldFaceK(u,[-3000,0,0])===0,'strong towards the target, none behind');
});
test('fleet battle: the field turns before the step\'s fire is binned by its bearing (it turned after, a step late)',()=>{
 const i=core.indexOf('function fleetTick('),j=core.indexOf('\nfunction ',i+20),body=core.slice(i,j),turn=body.indexOf('for(const u of alive)shieldFaceStep(b,u,dt)'),merge=body.indexOf('combatMerge(inc,t,x)'),resolve=body.indexOf('for(const u of alive)combatResolve(');
 assert.ok(turn>0&&merge>0&&turn<merge&&turn<resolve,'turn '+turn+' merge '+merge);assert.equal(body.split('shieldFaceStep(').length-1,1,'once a step');
});
// 2026-12-04 (docs/judgment-audit-2026-12-04.md S-10): a craft loses the section a shot strikes when the shot met no field, which on the
// hemisphere includes the side the field does not face; it asked only whether the field was up.
test('a craft struck from behind, its field up and facing ahead, loses the section as with no field; from ahead the field keeps it',()=>{
 const craft=()=>{const p=JSON.parse(JSON.stringify(vm.runInContext('YardFleetData.designs.cr90.p',cx)));p.cls={craft:true};const u=C.fleetUnit('c','c',p,1);u.pos=[0,0,0];u.yaw=0;u.shield=u.shieldMax;u.shieldFace=[1,0,0];return u;};
 const ctx={time:200,rand:()=>.5,ev:()=>{},sunk:()=>{},out:()=>{},hit:()=>{},damage:1};
 const E=1e-9*craft().shieldMax/* small enough that the armour's spread loses no section (as it did before) */;
 for(const [from,lost] of [[[-9000,0,0],true],[[9000,0,0],false]]){const u=craft(),fire=C.combatIncoming();C.combatAdd(fire,u,from,{sf:E,hull:E,shot:E},null,'x');C.combatResolve(ctx,u,fire,.25,C.fleetSystems(u));
  assert.equal(u.secLost.length>0||!!u.dead,lost,(lost?'from behind':'from ahead')+': lost '+u.secLost+' dead '+u.dead+' shield '+u.shield/u.shieldMax);}
});
// 2026-12-04 (docs/judgment-audit-2026-12-04.md S-14): a hyper-ion pulse meets the hemisphere by the line it came along, not by where its
// firer is now, and the AI's plan (ionPlan) counts the hemisphere as the strike does.
test('a hyper-ion pulse meets the field by its line of flight; the plan counts the hemisphere',()=>{
 const t=()=>{const u=C.fleetUnit('t','t',JSON.parse(JSON.stringify(vm.runInContext('YardFleetData.designs.cr90.p',cx))),1);u.pos=[0,0,0];u.yaw=0;u.shield=u.shieldMax;u.shieldFace=[1,0,0];return u;};
 const ctx={time:0,rand:()=>.5,ev(){},sunk(){},out(){},hit(){},damage:1},E=t().shieldMax*.5;
 const moved={pos:[5000,0,0]}/* its firer, now ahead of the ship */,behind=C.ionStrike(ctx,t(),E,moved,{point:[0,0,0]},[-1,0,0]),ahead=C.ionStrike(ctx,t(),E,moved,{point:[0,0,0]},[1,0,0]);
 assert.equal(behind.blocked,0,'from behind it meets no field');assert.ok(ahead.blocked>0,'from ahead the field takes it');
 const d=C.SUPERWEAPONS.hion.d,W=C.swEnergyTT({k:'hion'})/* a cannon's pulse */,rear=C.ionPlan([-600,0,0],[1,0,0],W,d,[t()],null)[0],front=C.ionPlan([600,0,0],[-1,0,0],W,d,[t()],null)[0];
 assert.ok(rear&&front);assert.equal(rear.shieldDebitJ,0,'the plan: nothing to the field from behind');assert.ok(front.shieldDebitJ>0,'the plan: the field from ahead');
});
// 2026-12-04 (docs/judgment-audit-2026-12-04.md S-8; docs/shield-redesign-spec-2026-11-29.md: energy fire past the main field meets a local
// one): a craft's lasers from inside the ISD's main field meet the local field under its dome; a round passes it.
test('energy fire from inside the main field meets a local field; a round passes it',()=>{
 const isd=()=>{const u=C.fleetUnit('i','i',JSON.parse(JSON.stringify(vm.runInContext('YardFleetData.designs.imperial.p',cx))),1);u.pos=[0,0,0];u.yaw=0;u.shield=u.shieldMax;C.localFieldState(u);return u;};
 const ctx={time:0,rand:()=>.5,ev(){},sunk(){},out(){},hit(){},damage:1},f=isd().p.localFields[1],E=1e-6;
 for(const [amt,met] of [[{direct:E,beamIn:E,shot:E},true],[{direct:E,shot:E},false]]){const u=isd(),inc=C.combatIncoming();C.combatAdd(inc,u,[0,0,0],{...amt,hit:{point:f.center.slice()}},null,'x');
  C.combatResolve(ctx,u,inc,.25,C.fleetSystems(u));assert.equal(u.localFieldTT[1]<30,met,(met?'lasers':'a round')+': '+u.localFieldTT[1]);}
});
// 2026-12-04 (docs/judgment-audit-2026-12-04.md S-11): the flown ship's field turns towards the target its player has locked.
test('a flown ship\'s field turns towards its locked target (trackId); never a friend',()=>{
 const mk=(id,team,pos)=>({id,team,pos,yaw:0,shield:1,p:{}}),u={...mk('me',0,[0,0,0]),manual:true,shieldFace:[1,0,0],order:{type:'hold'}},e=mk('e',1,[0,0,3000]),f=mk('f',0,[0,0,-3000]),b={units:[u,e,f],missiles:[],time:0};
 u.trackId='f';C.shieldFaceStep(b,u,10);assert.deepEqual(u.shieldFace,[1,0,0],'a friend locked: the field holds');
 u.trackId='e';C.shieldFaceStep(b,u,10);assert.ok(u.shieldFace[2]>.999,'faces the locked foe: '+u.shieldFace);
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(app,/trial\.battle\.me\.trackId=a\.lock\?\.alive&&a\.lock\.unit\?\.id!=null\?a\.lock\.unit\.id:null/,'the trial sets it each step');
 assert.ok(/const ct = u\.order && !u\.manual/.test(core),'on the strategic map a flown ship faces what its player tracks, not its order');
});
