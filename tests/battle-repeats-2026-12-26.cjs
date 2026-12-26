// 2026-12-26 (user「軽量化のマージ後に内部計算へ」): the battle works out less of what it has worked out already: how much of a gun bears (kept for the last places by ship type), whether any gun
// bears (it stops at the first), the plating's sums (made again when a plate changed), the way of the current (taken again while it carries), a type's modules of a kind. No result changes: each is
// held here against the same code with what is kept thrown away.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const NAMES='surfaceMountArc,surfaceFireQuery,surfaceFleetFire,surfaceCanFire,surfaceArmorSync,allocateConnectedPower,modulesOfKind,powerDomainWatts,powerFactor,withGunProspect,fleetTargetCandidates,mountFireGate,SURFACE_ARC_PLACES';
// The Core with some of its private functions let out; edit: what is cut out of its text for the comparison.
function core(edit=s=>s){const cx=vm.createContext({console,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js']){let s=fs.readFileSync(path.join(root,f),'utf8');
 if(f==='js/core.js'){const hook='surfaceCopyIdentity, surfaceCaptureConfig,';assert.equal(s.split(hook).length,2);s=edit(s.replace(hook,hook+' TESTED:{'+NAMES+'},'));}vm.runInContext(s,cx,{filename:f});}const C=vm.runInContext('Core',cx);return {C,T:C.TESTED};}
const cut=(s,a,b)=>{assert.equal(s.split(a).length,2,'the text the comparison cuts out: '+a.slice(0,50));return s.replace(a,b);};
const now=core(),before=core(s=>cut(cut(cut(s,'if(m.fixed||m.trenchAggregate||m.trenchArc)return surfaceMountArcRaw(','return surfaceMountArcRaw(u,t,m,d,query);if(0)return surfaceMountArcRaw('),'if(old&&old.epsilon===epsilon&&','if(0&&'),'if(kept?.Z===Z&&kept.count===count)','if(0)'));
const profile=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/victory/prepared.json.gz')))).profile,plain=x=>JSON.parse(JSON.stringify(x));
let r=7;const rnd=()=>(r=Math.imul(r^r>>>15,r|1)^(r+Math.imul(r^r>>>7,r|61)),((r^r>>>14)>>>0)/4294967296);
const pair=(E,pos,yaw)=>{const u=E.C.fleetUnit('a','victory',E.p||(E.p=plain(profile)),0),t=E.C.fleetUnit('b','victory',E.p,1);u.yaw=yaw;t.pos=pos;t.order={...t.order,type:'hold'};return [u,t];};
test('how much of each gun bears is the same with the kept places, also when a place comes again and after many others',()=>{
 const places=[];for(let i=0;i<60;i++){const R=500+rnd()*30000,a=rnd()*Math.PI*2,h=(rnd()-.5)*R;places.push([[Math.cos(a)*R,h,Math.sin(a)*R],rnd()*6]);}const order=[...places,...places.slice(50),...places.slice(0,10),places[0],places[0]];
 assert.ok(now.T.SURFACE_ARC_PLACES<60);let bear=0,part=0;for(const [pos,yaw] of order){const [u,t]=pair(now,pos,yaw),[v,s]=pair(before,pos,yaw),d=now.C.len(pos);u.p.surface.mounts.forEach((m,i)=>{const a=now.T.surfaceMountArc(u,t,m,d),b=before.T.surfaceMountArc(v,s,v.p.surface.mounts[i],d);assert.ok(Object.is(a,b),`${m.id} at ${pos}: ${a} ${b}`);if(a>0)bear++;if(a>0&&a<1)part++;});}
 assert.ok(bear>100,'guns that bear: '+bear);assert.ok(part>0);
});
test('places that differ in one coordinate only, and a gun whose data are changed in place, are asked anew',()=>{
 const P=[4000,300,900],own=E=>{const p=plain(profile),u=E.C.fleetUnit('a','victory',p,0);return pos=>{const t=E.C.fleetUnit('b','victory',E.p,1);t.pos=pos;const d=now.C.len(pos);return p.surface.mounts.map(m=>E.T.surfaceMountArc(u,t,m,d));};},A=own(now),B=own(before),seen=new Set();
 for(const pos of [P,[-4000,300,900],[4000,-3000,900],[4000,300,-3000],P]){const a=A(pos);assert.deepEqual(a,B(pos));seen.add(JSON.stringify(a));}assert.equal(seen.size,4,'each of the three coordinates counts: '+seen.size);
 const {C,T}=now,m={id:'b',type:'weapon',gun:1,ion:0,capacity:1,band:'long',muzzle:[0,0,0],center:[0,0,0],normal:[1,0,0],arcs:[1,1,1,1,1,1]},p={surface:{mounts:[m],patches:[],shell:[]},len:100,width:100},u={p,pos:[0,0,0],yaw:0},t={p,pos:[0,0,5000],yaw:0},ask=()=>T.surfaceMountArc(u,t,m,5000);
 assert.equal(ask(),1);m.embedded=m.casemate=true;assert.equal(ask(),0,'a casemate does not bear on its beam');m.casemate=false;assert.equal(ask(),1);m.rule={rangeM:4000};assert.equal(ask(),0,'out of its reach');m.rule.rangeM=6000;assert.equal(ask(),1);m.arcs[2]=.25;assert.equal(ask(),.25);m.arcs=[1,1,1,1,1,1];assert.equal(ask(),1);
});
test('whether any gun can fire is the cost of the whole fire over 0, and the fire read later is that of the sorting',()=>{
 let yes=0,no=0;for(let i=0;i<300;i++){const R=i%3===0?60000+rnd()*40000:300+rnd()*15000,a=rnd()*Math.PI*2,pos=[Math.cos(a)*R,(rnd()-.5)*R*.6,Math.sin(a)*R],[u,t]=pair(now,pos,rnd()*6);if(i%5===0)for(let j=0;j<u.p.modules.length;j++)if(u.p.modules[j].k==='weapon'&&rnd()<.9)u.mods[j]=0;const d=now.C.len(pos),can=now.T.surfaceCanFire(u,t,d);assert.ok(u.surfaceBanks,'the banks are made at the first question');assert.equal(can,now.T.surfaceFleetFire(u,t,d).cost>0);can?yes++:no++;}
 assert.ok(yes>20&&no>10,yes+' '+no);
 const u=pair(now,[15000,0,0],0)[0],t=pair(now,[15000,0,0],0)[1];t.team=1;for(const seen of [true,false]){const pred=()=>seen,row=now.T.withGunProspect(pred,()=>now.T.fleetTargetCandidates(u,[t],Infinity,null,false))[0],within=now.T.withGunProspect(pred,()=>now.T.surfaceFleetFire(u,t,row.fire));assert.deepEqual(plain(row.F),plain(within),'tracked: '+seen);assert.equal(row.armed,within.cost>0);}
});
test('the plating\'s sums follow every plate, and another unit of the type has its own',()=>{
 const A=pair(now,[9000,0,0],0)[0],B=pair(before,[9000,0,0],0)[0],E=pair(now,[9000,0,0],0)[0];const same=n=>{now.T.surfaceArmorSync(A);before.T.surfaceArmorSync(B);assert.deepEqual([plain(A.zi),A.zl.length,A.zq.length,A.armor,A.armorLoad,A.hot],[plain(B.zi),B.zl.length,B.zq.length,B.armor,B.armorLoad,B.hot],n);};
 same('whole');assert.equal(A.armor,1);const ids=[...new Set(now.C.combatPlates(A.p).rows.map(x=>x.id))];assert.ok(ids.length>3);
 for(const [n,id] of ids.slice(0,4).entries()){for(const u of [A,B]){u.surfaceArmor??={};u.surfaceArmor[id]={integrity:.9-n*.2,load:0,at:0};}same('plate '+id);A.zi[0]=5;same('written over in between');}
 assert.ok(A.armor<1);now.T.surfaceArmorSync(E);assert.equal(E.armor,1);
});
test('the current takes the same ways: 400 grids with losses, shared feeds and stages',()=>{
 let paths=0,short=0;for(let n=0;n<400;n++){const S=1+Math.floor(rnd()*4),M=3+Math.floor(rnd()*6),L=2+Math.floor(rnd()*8),kinds=['fixed','cooling','engines','shields','weapons'],node=()=>'n'+Math.floor(rnd()*M),links=[];
  for(let i=0;i<S;i++)links.push({from:'s'+i,to:node(),cap:rnd()<.3?null:rnd()*80,efficiency:rnd()<.5?undefined:.7+rnd()*.3});for(let i=0;i<M*2;i++){const g=rnd()<.25?'g'+Math.floor(rnd()*3):null;links.push({from:node(),to:node(),cap:rnd()<.2?null:rnd()*60,efficiency:rnd()<.5?undefined:.6+rnd()*.4,...(g?{capacityGroup:g,groupCap:10+rnd()*40}:{})});}
  const loads=[];for(let i=0;i<L;i++){const kind=kinds[Math.floor(rnd()*5)],W=rnd()*50;links.push({from:node(),to:'l'+i,cap:rnd()<.5?null:rnd()*50});loads.push({id:kind+':'+i,kind,port:rnd()<.2&&i?'l'+(i-1):'l'+i,requestedInputW:W,...(kind==='engines'&&rnd()<.5?{allocationWeight:rnd()*3}:{}),...(kind==='weapons'&&rnd()<.5?{upToW:[W*.3,W*.6]}:{})});}
  const q={sources:Array.from({length:S},(_,i)=>({id:'s'+i,powerW:rnd()*60})),links,loads,mode:['balanced','attack','engines'][n%3],engineBudgetFraction:rnd()<.3?rnd():null,weaponBudgetW:rnd()<.3?rnd()*60:null},a=plain(now.T.allocateConnectedPower(q)),b=plain(before.T.allocateConnectedPower({...q,links:links.map(l=>({...l}))}));
  assert.deepEqual(a,b,'grid '+n);const got=Object.values(a.granted||{}).reduce((x,y)=>x+y,0);if(got>0)paths++;if(loads.some(l=>(a.granted?.[l.id]||0)<l.requestedInputW*.999))short++;}
 assert.ok(paths>300&&short>200,paths+' '+short);
});
test('a module added to a type is found, and a domain without named sources is fed by its reactors by their size',()=>{
 const mods=[{k:'reactor',size:3},{k:'weapon'},{k:'reactor',size:1},{k:'reactor',size:5,domain:'x'}],{T}=now;assert.deepEqual([...T.modulesOfKind(mods,'reactor')],[0,2,3]);mods.push({k:'weapon'});assert.deepEqual([...T.modulesOfKind(mods,'weapon')],[1,4]);assert.equal(T.modulesOfKind(mods,'none').length,0);
 const u={p:{modules:mods,grid:{P:100,domains:[{id:'main',P:80},{id:'x',P:20}]}},mods:[.5,1,1,1,1]};assert.equal(T.powerDomainWatts(u,'main'),80*3/4*.5+80*1/4);assert.equal(T.powerDomainWatts(u,'x'),20);u.gridState={local:{1:1}};assert.equal(T.powerFactor(u,'weapon'),.5,'one of its two guns is off');
});
