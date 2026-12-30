'use strict';
// 2026-12-27: docs/craft-friends-and-fuel-2026-12-27.md. In the menu's fleet battles (Rts) craft keep out of the ships of their own side as they go out, form up and come home; a squadron turns for home while it has the fuel
// for it, gets its fuel back in the hangar, and comes aboard a carrier under way.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const key=re=>Object.keys(R.CRAFT).find(k=>re.test(R.CRAFT[k].name)),VULTURE=key(/^Vulture/),ARC=key(/^ARC-170/),TIE=key(/^TIE\/ln/),YWING=key(/^BTL-B/);
const wing=(craft,sq)=>Array.from({length:sq},(_,i)=>({craft,n:12,wingNo:1+Math.floor(i/6)}));
function world(ship,air,N=1,{ctl=999,far=400000,turn=null}={}){
 const d=J(data.designs[ship]),e=J(data.designs.imperial);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[Array.from({length:N},()=>({design:'A',air:J(air)})),[{design:'B',air:[]}]]});
 const U=[...w.units.values()],us=U.filter(u=>u.side===0),t=U.find(u=>u.side===1);w.groups.get(t.group).sys=us[0].sys;t.sys=us[0].sys;t.pos=C.add(us[0].pos,C.mul([Math.cos(us[0].yaw),0,Math.sin(us[0].yaw)],far));for(const u of U)R.orderGroup(w,u.group,{type:'hold'});
 if(turn!=null)R.orderGroup(w,us[0].group,{type:'course',hdg:us[0].yaw+turn});if(ctl)for(const u of us)u.p={...u.p,airCtl:ctl};return {w,us,t,S:[...w.squads.values()].filter(s=>s.side===0)};
}
const go=(w,o={type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */)=>{for(const g of w.wings.values())R.orderWing(w,g.id,o);},recall=w=>{for(const g of w.wings.values())g.recall=true;},flown=S=>S.reduce((n,s)=>n+s.n,0),home=S=>S.every(s=>s.state==='docked');
const run=(w,T,f)=>{for(let i=0;i<T*4;i++){R.tick(w,.25);if(f?.()===true)return true;}return false;};
const inHull=(u,p)=>{const d=C.sub(p,u.pos),c=Math.cos(u.yaw),s=Math.sin(u.yaw),l=[d[0]*c+d[2]*s,d[1],-d[0]*s+d[2]*c],tb=C.hullTB(C.hullShape(u.p),l,0);return !!tb&&l[1]<=tb[0]&&l[1]>=tb[1];};
const fuel=s=>C.shipFuelGauge(s.drive).share;
for(const [name,ship,craft,N,sq,opt] of [['three Providences, 432 craft','providence',VULTURE,3,12,{}],['three Lucrehulks, 432 craft','lucrehulk',VULTURE,3,12,{}],['three Venators in a turn','venator',ARC,3,4,{turn:-.6}],['three Imperial I in a turn','imperial',TIE,3,4,{turn:-.9}]])
 test(`${name}: none is lost to a ship of its own side, out, in formation or home`,()=>{
  const {w,us,S}=world(ship,wing(craft,sq),N,opt),n=flown(S),clear=()=>{for(const s of S)if((s.state==='out'||s.state==='return')&&!s.ops)for(const u of us)assert.ok(!inHull(u,s.pos),`${s.id} in ${u.name}`);};
  go(w);run(w,45,clear);assert.ok(S.every(s=>s.state==='out'),'all out');assert.equal(flown(S),n,'going out');recall(w);assert.ok(run(w,420/* 2026-12-28 was 300: the ships lie a little otherwise since they turn on their thrusters (docs/idle-cruise-2026-12-28.md), and the last squadron waits longer for its turn */,()=>{clear();return home(S);}),'all home: '+S.filter(s=>s.state!=='docked').map(s=>s.id+s.state));assert.equal(flown(S),n,'coming home');});
test('a mouth that a neighbour stands before has a way out past it, clear of both; one with a free view goes out as before',()=>{
 const {w,us,S}=world('providence',wing(VULTURE,4),3);go(w);run(w,3);let bent=0;
 for(const u of us)R.mouthsOf(u).forEach((m,i)=>{const way=R.mouthWay(u,m),alone=R.mouthWay({p:u.p},m);assert.equal(alone,null);if(!way)return;bent++;assert.equal(R.launchRail(u,m).exit,way.L);
  for(let d=150;d<=R.gateDist(u,m)+600;d+=20){const q=R.wayAt(u,m,d),c=Math.cos(u.yaw),s=Math.sin(u.yaw),p=C.add(u.pos,[q[0]*c-q[2]*s,q[1],q[0]*s+q[2]*c]);for(const x of us)assert.ok(!inHull(x,p),`mouth ${i}, ${d} m out`);}});
 assert.ok(bent>=2,'the mouths that face a neighbour: '+bent);const one=world('providence',wing(VULTURE,1),1);go(one.w);run(one.w,3);for(const m of R.mouthsOf(one.us[0]))assert.equal(R.mouthWay(one.us[0],m),null);
});
test('called back from far out, every squadron comes aboard; on patrol it turns back by itself while it has the fuel',()=>{
 for(const craft of [VULTURE,YWING]){const {w,S}=world('invisible_hand',wing(craft,3),1,{ctl:0,far:4e6});go(w);run(w,120);recall(w);assert.ok(run(w,200,()=>home(S)),`${craft}: `+S.map(s=>s.state));assert.equal(flown(S),36);}
 const {w,S}=world('providence',wing(VULTURE,2),1,{ctl:0,far:4e6});go(w);let least=1;assert.ok(run(w,260,()=>{for(const s of S)if(s.drive&&s.state!=='docked')least=Math.min(least,fuel(s));return w.time>60&&home(S);}),'home with no order');
 assert.ok(S.every(s=>s.returnReason==='fuel'));assert.ok(least>.02&&least<.3,`with some left, not half a tank: ${least}`);
});
test('a strike that finds nothing to let go at goes home before its tanks are dry, and goes out again',()=>{
 const {w,t,S}=world('providence',wing(VULTURE,2),1,{ctl:0,far:57000});for(const g of w.wings.values())R.orderWing(w,g.id,{type:'strike',target:t.id,approach:'bow'});let least=1,docks=0,was=new Map();
 run(w,330,()=>{t.shield=t.shieldMax;t.dead=false;for(const u of w.units.values())if(u.order){u.order.fire=false;u.order.autoPointDefense=false;}for(const s of S){if(s.drive&&s.state!=='docked')least=Math.min(least,fuel(s));if(s.state==='docked'&&was.get(s.id)==='return')docks++;was.set(s.id,s.state);}});assert.ok(least>.01,`${least}`);assert.ok(docks>=2,`${docks}`);
});
test('a squadron with its rounds gone, or a third of its craft, flies home at top speed and still has the fuel for it; the log of the battle says why it turned back',()=>{
 const {w,S}=world('providence',wing(VULTURE,2),1,{ctl:0,far:4e6});go(w);let least=1;assert.ok(run(w,280,()=>{for(const s of S){if(s.state==='out'&&!s.ops&&s.drive)s.ammo=s.ammo.map(()=>0);if(s.drive&&s.state!=='docked')least=Math.min(least,fuel(s));}return w.time>60&&home(S);}));assert.ok(least>.02,`${least}`);
 assert.ok([...w.battles.values()].flatMap(b=>b.log||[]).some(e=>/：燃料が帰りの分になり帰艦$/.test(e.text)));
});
test('three carriers abreast at 2,600 m: every squadron is taken in, though a neighbour lies near where it waits for the beam',()=>{
 const {w,us,S}=world('providence',wing(VULTURE,3),3),c=us[0];us.forEach((u,i)=>{if(i)u.pos=C.add(c.pos,[-Math.sin(c.yaw)*2600*i,150*(i%2),Math.cos(c.yaw)*2600*i]);R.orderUnit(w,u.id,{type:'hold'});});go(w);run(w,45);recall(w);assert.ok(run(w,150,()=>home(S)));assert.equal(flown(S),108);
});
test('the hangar fills the tanks: a second sortie starts on full ones',()=>{
 const {w,S}=world('providence',wing(VULTURE,1),1,{ctl:0}),s=S[0];go(w);run(w,40);recall(w);assert.ok(run(w,200,()=>home(S)));assert.ok(fuel(s)<.9);for(const g of w.wings.values())g.recall=false;assert.ok(run(w,120,()=>s.state==='out'));assert.ok(fuel(s)>.99,`${fuel(s)}`);
});
test('craft that their solar panels fly home stay out',()=>{const {w,S}=world('imperial',wing(TIE,1),1,{ctl:0});go(w);run(w,40);S[0].drive.fuelState.fuelEnergyJ=S[0].drive.fuelState.capacityJ;run(w,5);assert.equal(S[0].state,'out');});
test('a carrier at 1.3 km/s takes all its squadrons in',()=>{
 const {w,us,S}=world('providence',wing(VULTURE,4),5,{turn:.9});go(w);run(w,45);recall(w);assert.ok(run(w,120,()=>home(S)),S.filter(s=>s.state!=='docked').map(s=>s.id+s.state+(s.ops?.k||'')).join());assert.ok(Math.hypot(...us[0].velocity)>1000);assert.equal(flown(S),240);
});
