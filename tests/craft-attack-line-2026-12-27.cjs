// 2026-12-27 A wing sent at a ship comes to its run with its nose on the ship (Rts strikeLine, docs/craft-attack-line-2026-12-27.md). Before, it flew to one point some 13 km off on the side ordered
// and began the run there whichever way it headed: X-wings and Y-wings came at a ship at rest from another side, ran out of the run's time still turning, and circled without letting anything go.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=x=>JSON.parse(JSON.stringify(x));
// One wing of twelve aloft at `from`, sent at a ship that neither fires nor defends itself; the ship keeps the speed v.
function strike({craft,ship='imperial',approach='bow',from,v=0,size=1,secs,recall=0,each=null}){
 const w=R.createWorld({mode:'test',sensors:false,region:'kuat',seed:13,designs:['dreadnaught',ship].map(k=>{const d=plain(D[k]);if(k===ship&&size!==1){for(const q of ['len','width','height'])d.p[q]*=size;if(d.p.hf?.s)d.p.hf.s=d.p.hf.s.map(x=>x*size);}return d;}),sides:['rebel','empire'].map(faction=>({faction,ai:false})),fleets:[[{design:'dreadnaught',air:[{craft:R.exampleCraftKeys[craft],n:12,wingNo:1}]}],[{design:ship,air:[]}]]});
 const home=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1),x=[...w.wings.values()][0],s=w.squads.get(x.squads[0]);
 home.pos=[-150000,0,-40000];t.sys=home.sys;w.groups.get(t.group).sys=home.sys;t.pos=[0,0,0];t.yaw=0;for(const u of [home,t])u.warp=u.jump=null;
 R.orderWing(w,x.id,{type:'strike',target:t.id,approach});x.phase='go';Object.assign(s,{state:'out',ops:null,n:s.n0,slots:[...Array(s.n0).keys()],t:0,runs:0,ran:false,fired:false,laserGas:null,lifeSupport:null,pos:[...from],h:C.norm(C.mul(from,-1)),launched:w.time});s.vel=C.mul(s.h,1000);
 const seen=new Map(),shot=new Set();let runs=0,jump=0,last='',noses=[];
 for(let i=0;i<4*secs;i++){if(i%20===0)for(const u of [home,t]){R.orderUnit(w,u.id,{type:'hold'});u.order.fire=false;u.order.autoPointDefense=false;}
  if(recall&&x.phase==='run'&&C.len(C.sub(t.pos,s.pos))<recall){recall=0;R.orderWing(w,x.id,{type:'standby'});}
  const was=[...s.pos];each?.(i,{w,x,s,t});
  const at=[...t.pos];R.tick(w,.25);if(s.state==='out'&&!s.ops)jump=Math.max(jump,C.len(C.sub(s.pos,was))-C.len(s.vel)*.25);t.pos=[at[0]+v*.25,at[1],at[2]];t.velocity=[v,0,0];
  if(x.phase==='run'&&last!=='run'){runs++;const to=C.sub(t.pos,s.pos);noses.push({off:Math.acos(Math.min(1,C.dot(C.norm(s.h),C.norm(to))))*57.3,far:C.len(to)});}last=x.phase;
  for(const m of w.missiles)if(m.craft&&!seen.has(m))seen.set(m,m.n);for(const q of s.ind||[])if(q.shot)shot.add(s.runNo+'#'+q.id);if(s.runShot)shot.add(s.runNo+'#all');if(x.phase==='docked')break;}
 let let_=0,hit=0;for(const [m,n] of seen){let_+=n;hit+=m.hit||0;}return {let_,hit,runs,noses,shot:shot.size,left:s.n,jump,s};
}
const ASTERN=[-45000,0,0],BEAM=[0,0,45000],CLOSE=[20000,0,9000];
for(const [craft,approach,from] of [['x_wing_remodel','bow',ASTERN],['x_wing_remodel','stbd',CLOSE],['btl_a4','bow',ASTERN],['btl_a4','bow',BEAM],['btl_a4','stbd',ASTERN],['btl_a4','stbd',CLOSE],['btl_a4','above',ASTERN],['a_sf_01_b_wing','bow',BEAM],['skipray','bow',BEAM],['vcx100','bow',ASTERN]])
 test(`${craft} sent at a ship at rest from its ${approach}, coming from ${from.map(q=>q/1000)} km, lets its rounds go on its first run`,()=>{
  const r=strike({craft,approach,from,secs:125});assert.ok(r.runs>=1,'it begins a run');assert.ok(r.let_>=12,'rounds let go '+r.let_);assert.ok(r.hit>=r.let_*.9,`${r.hit} of ${r.let_} meet the hull`);assert.equal(r.left,12,'none flew into the ship');
  for(const n of r.noses){assert.ok(n.off<=27,'a run begins '+Math.round(n.off)+' degrees off the ship');assert.ok(n.far>9000,'with room left');}
 });
test('a ship under way slowly is come round to from any side, as one at rest',()=>{for(const [craft,approach,v] of [['btl_a4','bow',400],['x_wing_remodel','bow',200],['btl_a4','stern',600]]){const r=strike({craft,ship:'munificent',approach,from:approach==='stern'?BEAM:ASTERN,v,secs:150});assert.ok(r.let_>=12,`${craft} at ${v} m/s: rounds let go ${r.let_}`);assert.ok(r.hit>=r.let_*.9);}});
test('craft with guns alone strafe the ship, from the side and from above',()=>{for(const [craft,approach,from] of [['tie_ln_remodel','bow',BEAM],['tie_ln_remodel','above',ASTERN],['v_wing_remodel','below',BEAM]]){const r=strike({craft,approach,from,secs:110});assert.ok(r.shot>=6,`${craft} from ${approach}: craft that fired ${r.shot}`);assert.equal(r.left,12);}});
test('a craft whose reactor cannot feed its guns and its engines at once still comes to the ship',()=>{const r=strike({craft:'firespray31',from:BEAM,secs:110});assert.ok(r.let_>=12,'rounds let go '+r.let_);});
test('a ship of 19 km and one of 50 km are come at from outside their hulls, their size counted',()=>{for(const [size,from] of [[12,[-60000,0,0]],[31,[90000,0,0]]]){const r=strike({craft:'btl_a4',size,from,secs:100});assert.ok(r.runs>=1,size+' times an Imperial I: it begins a run');assert.ok(r.noses[0].far>800*size+9000-1,'outside the hull '+Math.round(r.noses[0].far));assert.equal(r.left,12);}});
test('called home with its nose on the ship, a squadron goes over it first and loses nobody',()=>{for(const [craft,approach,recall] of [['btl_a4','bow',2000],['btl_a4','above',2000],['x_wing_remodel','above',3500],['tie_ln_remodel','bow',3500]]){const r=strike({craft,approach,from:[45000,0,0],secs:55,recall});assert.equal(r.left,12,`${craft} from ${approach}, called home at ${recall} m`);}});
test('ordered to patrol under the ship and then sent at it from above again, a wing is not lifted over it at once',()=>{for(const craft of ['x_wing_remodel','btl_a4']){const under=[16000,-9000,0];
 const r=strike({craft,approach:'above',from:under,secs:150,each(i,{w,x,t}){if(i===8)R.orderWing(w,x.id,{type:'cap',point:under,radius:100});if(i===8+4*95)R.orderWing(w,x.id,{type:'strike',target:t.id,approach:'above'});}});
 assert.ok(r.jump<400,`${craft}: moved ${Math.round(r.jump)} m further in a step than it flew`);assert.equal(r.left,12);}});
test('a wing under automatic orders whose target is put out of action in mid-run loses nobody to its hull',()=>{for(const craft of ['x_wing_remodel','tie_ln_remodel']){let cut=false;
 const r=strike({craft,approach:'above',from:[45000,0,0],secs:60,each(i,{x,s,t}){if(i===0){x.auto={...x.order};x.order={type:'auto'};}if(!cut&&x.auto?.type==='strike')x.auto={type:'strike',target:t.id,approach:'above'};if(!cut&&x.phase==='run'&&C.len(C.sub(s.pos,t.pos))<2500)cut=t.out=true;}});
 assert.ok(cut,'it was on its run');assert.equal(r.left,12,craft);}});
test('a squadron called home that has lost its way over the ship still comes away from it',()=>{let cut=null,held=0;
 const r=strike({craft:'x_wing_remodel',from:[45000,0,0],secs:90,each(i,{w,x,s,t}){if(cut==null&&x.phase==='run'&&C.len(C.sub(s.pos,t.pos))<700){cut=i;R.orderWing(w,x.id,{type:'standby'});s.vel=C.mul(s.h,5);for(const q of s.ind||[])q.vel=C.mul(q.f,5);}if(cut!=null&&s.leave)held++;}});
 assert.ok(cut!=null);assert.ok(held*.25<30,`over the ship for ${held*.25} s`);assert.ok(C.len(r.s.pos)>5000);});
test('a TIE squadron on its solar panels alone, called home while its craft are still forming up after a run, turns for its carrier',()=>{let cut=null,home,to=null,fed;
 strike({craft:'tie_ln_remodel',approach:'bow',from:[-45000,0,0],secs:100,each(i,{w,x,s}){if(cut==null&&x.phase==='go'&&s.runs>0&&s.indJoin!=null){cut=i;home=w.units.get(x.home);home.pos=[150000,0,0]/* it flies away from there */;R.orderWing(w,x.id,{type:'standby'});}
  if(cut!=null){const f=s.drive.fuelState;f.fuelEnergyJ=f.capacityJ;f.remainingKg=0;}
  if(i===cut+8)fed=s.drive.pw.fixedFed;if(cut!=null&&i===cut+4*35)to=C.dot(C.norm(s.vel),C.norm(C.sub(home.pos,s.pos)));}});
 assert.ok(cut!=null,'it was forming up after its run');assert.equal(fed,0,'its thrusters get nothing');assert.ok(to>.8,`its way home ${to?.toFixed(2)}`);});
