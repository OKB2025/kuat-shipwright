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
