'use strict';
// 2026-12-28 (user「艦隊戦で互いに視認してないのに戦闘中になるのはおかしく、判明してないのにどの惑星に何隻いて何分前にいたかがわかるのもおかしい。」; docs/unseen-enemy-2026-12-28.md): a fight begins for a side when it finds the enemy, is
// hit or strikes, and until then nothing tells of him: the map, the messages, the supply, the wings, the jumps, the computer's plans.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const designs=['venator','arquitens_republic','munificent','recusant'].map(k=>({...J(data.designs[k]),key:k})),SYS=5;
const force=(n,l,sys,role='line')=>({ctgs:[{name:n,tgs:[{name:n,role,deploy:{sys},ships:l.map((x,i)=>({design:x,name:x+i,air:R.defaultAir(data.designs[x].info,n)}))}]}]});
// The Republic (the player's side unless ai) and the Separatists in one system, d metres apart, both told to stay where they are.
function world(d,o={}){
 const w=R.createWorld({seed:3,region:'kuat',designs,convoyMode:false,sensors:o.sensors,sides:[{faction:'republic',ai:!!o.ai,...o.a},{faction:'cis',ai:o.foeAi??true,...o.b}],fleets:[force('republic',['venator','arquitens_republic'],o.sys??SYS),...(o.alone?[force('cis',['munificent'],20)]:[force('cis',['munificent','recusant'],o.foeSys??o.sys??SYS)])]});
 let i=0;for(const u of w.units.values()){delete u.warp;if(u.side===1&&d!=null)u.pos=[d,0,3000*i++];}
 if(o.hold!==false)for(const g of w.groups.values())g.order={type:'hold'};return w;
}
const run=(w,s,f)=>{for(let i=0;i<s;i++){R.step(w,1);if(f?.())return true;}return false;},units=(w,k)=>[...w.units.values()].filter(u=>u.side===k),told=(w,k)=>J(w.events.filter(e=>!e.combat&&(e.side==null||e.side===k)).map(e=>e.text));
function hold(w,side,u,st){const sd=w.sides[side];(sd.tc||(sd.tc=new Map())).set(u.id,{id:u.id,sys:u.sys,st,since:w.time,next:Infinity,snr:{nu:0,ir:0,em:0,rad:0,gw:0},est:u.pos.slice(),err:0,low:0,at:w.time,idd:st>=5,seen:w.time,observed:true});return u;}

test('two forces far apart in one system that have not found each other are not in a fight, and neither is told of the other',()=>{
 const w=world(4e7,{sys:4}),q=world(null,{alone:true,sys:4});/* a system nobody lives in: no world reports */assert.ok(w.battles.size===0);run(w,240);run(q,240);assert.equal(w.battles.size,1,'the reckoning has its record');
 for(const k of [0,1]){assert.equal(R.engaged(w,k,4),false);assert.equal(w.sides[k].contacts.size,0);assert.deepEqual(told(w,k).filter(t=>/交戦|探知|戦闘/.test(t)),[]);}
 // What the player sees of his own side is what it is with nobody there.
 for(const [i,u] of units(w,0).entries())assert.ok(Math.hypot(...u.pos.map((v,j)=>v-units(q,0)[i].pos[j]))<500);
 const own=x=>[units(x,0).map(u=>[!!u.jump,u.readied]),[...x.squads.values()].filter(s=>s.side===0).map(s=>s.state),[...x.sides[0].supply.lines.keys()].sort(),units(x,0).map(u=>u.fuelling>0),[...x.groups.values()].filter(g=>g.side===0).map(g=>g.auto||{type:'hold'})],eta=x=>[...x.groups.values()].filter(g=>g.side===0).map(g=>R.etaTo(x,g.id,x.sides[0].home[1]));
 assert.deepEqual(J(own(w)),J(own(q)));for(const [i,t] of eta(w).entries())assert.ok(Math.abs(t-eta(q)[i])<1,`the way home takes as long: ${t} v ${eta(q)[i]}`);/* the ships stand up to 500 m from where they would (above), a tenth of a second of it */
});
test('the fight begins for a side as it finds the enemy, and ends after he is lost from sight',()=>{
 const w=world(4e7,{foeAi:false}),[foe]=units(w,1);run(w,3);hold(w,0,foe,1);R.engageTick(w);w.time+=2;R.engageTick(w);assert.equal(R.engaged(w,0,SYS),false,'a faint return is no ship yet');
 hold(w,0,foe,2);w.time+=2;R.engageTick(w);assert.equal(R.engaged(w,0,SYS),true);assert.equal(R.engaged(w,1,SYS),false,'he does not know');assert.deepEqual(told(w,0).filter(t=>/交戦開始/.test(t)).length,1);assert.deepEqual(told(w,1).filter(t=>/交戦/.test(t)),[]);
 w.sides[0].tc.clear();w.time+=R.ENGAGE.holdS/2;R.engageTick(w);assert.equal(R.engaged(w,0,SYS),true,'it goes on for a while');w.time+=R.ENGAGE.holdS;R.engageTick(w);assert.equal(R.engaged(w,0,SYS),false);assert.ok(told(w,0).some(t=>/交戦終了：敵の反応なし/.test(t)));
});
test('it ends at once when every ship it had found is lost, and alike whether one lies hidden or not; the loss clears the map and the supply line',()=>{
 for(const hidden of [true,false]){const w=world(4e7,{foeAi:false}),us=units(w,1);run(w,3);if(!hidden)us[1].dead=true;hold(w,0,us[0],5);run(w,3);assert.equal(R.engaged(w,0,SYS),true);const c=w.sides[0].contacts.get(us[0].group);assert.equal(c.ships,1);
  R.shipLost(w,SYS,us[0],'沈む');us[0].dead=true;w.sides[0].tc.delete(us[0].id);let n=0;while(R.engaged(w,0,SYS)&&n++<30)R.step(w,1);assert.ok(n<4,`hidden ${hidden}: ${n} s`);run(w,3);assert.equal(w.sides[0].contacts.size,0);for(const u of units(w,0))u.sys=1;R.supplyLines(w);assert.equal(w.sides[0].supply.foe.has(SYS),false);}
});
test('a ship to be boarded is gone up to, and a wing sent at a faint contact flies',()=>{
 const w=world(2e5,{foeAi:false}),[u]=units(w,0),[t]=units(w,1),x=[...w.wings.values()].find(x=>x.side===0);hold(w,0,t,1);t.out='航行不能';u.tractor={target:t.id,mode:'capture'};const at=t.pos.slice();R.step(w,1);assert.ok(Math.hypot(...t.pos.map((v,i)=>v-at[i]))<5e3);assert.ok(!u.tractor?.lock);
 const q=world(2e5,{foeAi:false}),e=units(q,1)[0],y=[...q.wings.values()].find(x=>x.side===0);let out=false;for(let i=0;i<60&&!out;i++){hold(q,0,e,1);if(!i)assert.equal(R.orderWing(q,y.id,{type:'strike',target:e.id}),true);R.step(q,1);out=y.squads.some(id=>q.squads.get(id).state==='out');}assert.ok(out);
});
test('the computer, charging for a jump when it finds the enemy, turns to fight; outmatched it goes on',()=>{
 const w=world(5e4,{ai:true,hold:false});for(const g of w.groups.values())R.orderJump(w,g.id,1);/* 2026-12-30: the main body no longer goes and looks by itself (docs/recon-first-2026-12-30.md) */assert.ok([...w.groups.values()].some(g=>g.spool||g.waitJump),'they were leaving');assert.ok(run(w,40,()=>R.engaged(w,0,SYS)&&R.engaged(w,1,SYS)));run(w,3);const body=[...w.groups.values()].filter(g=>!w.sides[g.side].brain?.scouts?.includes(g.id));assert.ok(body.length>1&&body.every(g=>!g.spool&&!g.waitJump));
 const q=world(4e7,{ai:true,foeAi:false}),us=units(q,0);for(const g of q.groups.values())g.order={type:'auto'};run(q,3);const g=q.groups.get(us[0].group);us[0].shield=0;for(const m of us[0].mods.keys())us[0].mods[m]*=.3;/* a weak one */R.orderJump(q,g.id,1);for(const u of units(q,1))hold(q,0,u,5);us[1].dead=true;assert.ok(g.spool||g.waitJump);R.step(q,2);assert.equal(R.engaged(q,0,SYS),true);assert.ok(g.spool||g.waitJump);
});
test('a ship that is hit is in a fight, whoever fired',()=>{
 const w=world(4e7,{foeAi:false}),[u]=units(w,0);run(w,3);u.underFire=true;w.time+=2;R.engageTick(w);assert.equal(R.engaged(w,0,SYS),true);
});
test('close by they find each other in seconds, and fight',()=>{
 const w=world(5e4,{ai:true,hold:false});assert.ok(run(w,40,()=>R.engaged(w,0,SYS)&&R.engaged(w,1,SYS)));assert.ok(run(w,5,()=>w.sides[0].contacts.size>0&&w.sides[1].contacts.size>0));assert.ok(run(w,200,()=>w.result||[...w.units.values()].some(u=>u.dmgDone>0)));
});
test('the map counts the ships found, not those of the group',()=>{
 const w=world(4e7,{foeAi:false}),[a,b]=units(w,1),g=w.groups.get(a.group);assert.equal(R.noteContact(w,0,g,{sys:SYS,src:'own'}),false);
 hold(w,0,a,2);R.noteContact(w,0,g,{sys:SYS,src:'own'});let c=w.sides[0].contacts.get(g.id);assert.deepEqual([c.ships,c.exact,c.least],[1,false,true]);
 hold(w,0,a,5);hold(w,0,b,5);R.noteContact(w,0,g,{sys:SYS,src:'own'});c=w.sides[0].contacts.get(g.id);assert.deepEqual([c.ships,c.exact],[2,true]);
 assert.equal(R.noteContact(w,1,w.groups.get(units(w,0)[0].group),{sys:3,transit:true,src:'wake'}),false,'a departure nobody saw');
});
test('only a world of its own reports to a side: not the worlds of others, not a sensor or a jump far off',()=>{
 const w=world(null,{foeSys:20,foeAi:false}),S=w.sector.systems,sd=w.sides[0],g=[...w.groups.values()].find(x=>x.side===1),mine=sd.home.find(h=>R.ownWorld(w,0,h)&&S[h].inhabited),put=x=>{g.sys=x;g.arrivedAt=w.time-500;for(const id of g.units)w.units.get(id).sys=x;};
 assert.ok(mine!=null);for(const x of S){if(x.id===SYS)continue;sd.contacts.clear();put(x.id);R.detect(w);assert.equal(sd.contacts.size>0,R.ownWorld(w,0,x.id),`${x.name}`);}
 for(const h of w.sides[1].home)if(!sd.home.includes(h))assert.equal(R.ownWorld(w,0,h),false);
 sd.contacts.clear();put(mine);g.arrivedAt=w.time;R.detect(w);assert.equal(sd.contacts.size,0,'not at once');g.arrivedAt=w.time-500;R.detect(w);const c=[...sd.contacts.values()][0];assert.ok(c.ships>0&&!c.exact&&!c.least);
});
test('supply lines go round the enemies known; through one unseen the trains go and do not arrive, and in time the side draws them anew',()=>{
 const w=world(null,{foeSys:20,foeAi:false}),sd=w.sides[0],sp=sd.supply,S=w.sector,us=units(w,0),foe=units(w,1);
 const far=S.systems.filter(x=>!sd.home.includes(x.id)&&sp.lines.has(x.id)&&sp.lines.get(x.id).prev>=0&&!sd.home.includes(sp.lines.get(x.id).prev))[0].id,mid=sp.lines.get(far).prev;for(const u of us)u.sys=far;for(const u of foe)u.sys=mid;
 R.supplyLines(w);assert.equal(sp.lines.get(far).prev,mid,'nothing is drawn round him');assert.equal(R.supplyReach(sp,far,new Map()),0,'but nothing comes');
 w.time+=R.SUPPLY.missS+5;R.supplyLines(w);R.supplyLines(w);assert.ok(!sp.lines.has(mid));assert.ok(told(w,0).some(t=>/補給隊が戻りません/.test(t)));assert.equal(sd.contacts.size,0,'no more than that is known');
 w.time+=R.SUPPLY.goneS+5;for(const u of foe)u.sys=20;R.supplyLines(w);assert.ok(sp.lines.has(mid));
});
test('a patrol ordered goes up whether anybody is there or not',()=>{
 for(const alone of [true,false]){const w=world(4e7,{alone,foeAi:false}),x=[...w.wings.values()].find(x=>x.side===0);assert.equal(R.orderWing(w,x.id,{type:'escort',target:x.home}),true);assert.ok(run(w,60,()=>x.squads.some(id=>w.squads.get(id).state==='out')),`alone ${alone}`);assert.equal(R.engaged(w,0,SYS),false);R.orderWing(w,x.id,{type:'standby'});
  assert.ok(run(w,300,()=>x.squads.every(id=>w.squads.get(id).state==='docked')),'and comes home');if(alone){run(w,2);assert.equal(w.battles.size,0);}}
});
test('a fight goes on while an enemy not found keeps hitting, though every ship found is lost',()=>{
 const w=world(4e7,{foeAi:false}),[foe]=units(w,1),[u]=units(w,0);run(w,3);hold(w,0,foe,5);run(w,2);assert.equal(R.engaged(w,0,SYS),true);const t0=w.sides[0].fights.get(SYS).t0;foe.dead=true;w.sides[0].tc.delete(foe.id);
 for(let i=0;i<20;i++){w.time+=.25;u.underFire=true;R.engageTick(w);assert.equal(w.sides[0].fights.get(SYS)?.t0,t0);}
});
test('a rock struck tells of nobody',()=>{
 const w=world(4e7,{foeAi:false}),[u]=units(w,0);run(w,3);u.underFire=true;u.lastBump={t:w.time,rock:true};w.time+=1;R.engageTick(w);assert.equal(R.engaged(w,0,SYS),false);
});
test('a wing whose target has gone comes home and stays',()=>{
 const w=world(2e5,{foeAi:false}),e=units(w,1)[0],y=[...w.wings.values()].find(x=>x.side===0);for(let i=0;i<20;i++){hold(w,0,e,1);if(!i)R.orderWing(w,y.id,{type:'strike',target:e.id});R.step(w,1);}
 for(const u of units(w,1))u.sys=20;for(const g of w.groups.values())if(g.side===1)g.sys=20;assert.ok(run(w,300,()=>y.squads.every(id=>w.squads.get(id).state==='docked')));run(w,5);assert.equal(w.battles.size,0);run(w,60,()=>{assert.ok(y.squads.every(id=>w.squads.get(id).state==='docked'));});
});
test('the people of a side’s own world tell that the fleet over it has gone',()=>{
 const w=world(null,{foeSys:20,foeAi:false}),sd=w.sides[0],g=[...w.groups.values()].find(x=>x.side===1),mine=1;g.sys=mine;g.arrivedAt=w.time-500;R.detect(w);assert.equal(sd.contacts.size,1);g.sys=20;w.time+=R.RULES.reportDelay+5;R.detect(w);assert.equal(sd.contacts.size,0);
});
test('a group that comes in keeps to the right of the lane, clear of those that run out along its middle; no tanker comes to a ship with an enemy at hand',()=>{
 const w=world(null,{foeSys:20,foeAi:false}),S=w.sector.systems,g=[...w.groups.values()].find(x=>x.side===0),to=S[SYS].links.map(i=>w.sector.edges[i]).map(e=>e.a===SYS?e.b:e.a)[0],us=g.units.map(id=>w.units.get(id));
 R.setArrival(w,g.id,null);g.sys=to;for(const u of us)u.sys=to;const c=[S[SYS].pos,S[to].pos],d=[c[0][0]-c[1][0],0,c[0][1]-c[1][1]],n=Math.hypot(...d),right=[-d[2]/n,0,d[0]/n];R.deployGroup(w,g,SYS);
 const lat=us.map(u=>u.pos[0]*right[0]+u.pos[2]*right[2]),lane=R.systemLane(w,to,SYS)?.lat||0;assert.ok(lat.every(x=>x-lane>R.HYPER_SPACE.keepRight-500),`${lat} ${lane}`);assert.ok(Math.min(...lat)-lane<R.HYPER_SPACE.corridor);
 const q=world(3e4,{foeAi:false}),u=units(q,0)[0];q.sides[0].fights=new Map();for(const v of units(q,0).concat(units(q,1)))v.sys=1;u.pos=[0,0,0];u.out='航行不能';R.updateBattles?.(q);R.step(q,.25);q.sides[0].fights.clear();assert.notEqual(R.recoverCheck(q,u),null);
});
test('the computer plans alike with an enemy unseen in its system and without',()=>{
 const plan=alone=>{const w=world(4e7,{ai:true,hold:false,alone}),out=[];run(w,200,()=>{out.push(J([...w.groups.values()].filter(g=>g.side===0).map(g=>[g.auto||{type:'hold'},g.spool?.dest??null,g.waitJump?.dest??null,g.sys])));});return out;};assert.deepEqual(plan(false),plan(true));
});
test('with the sensor rules off a battle is one for both from the start, as before',()=>{
 const w=world(4e7,{sensors:false});run(w,2);assert.equal(R.engaged(w,0,SYS),true);assert.equal(R.engaged(w,1,SYS),true);assert.equal(w.events.filter(e=>e.battle&&e.side==null).length,1);
});
test('the screen: the record leaves out an enemy ship not found, and does not name one not identified',()=>{
 const src=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),from=src.indexOf('const voyFight ='),to=src.indexOf('// Superweapons of the ships chosen',from);assert.ok(from>0&&to>from);const w=world(4e7,{foeAi:false}),[u]=units(w,1),voy={w},A=new Function('voy','R','C',src.slice(from,to)+';return {voyLogText,voyFight,voyCountText,voyFights};')(voy,R,C);
 const e=seen=>({side:1,id:u.id,sys:SYS,seen,text:`${u.name}：主砲沈黙`});assert.equal(A.voyLogText(e(0)),null);assert.equal(A.voyLogText({...e(0),sys:20,sunk:true}),null,'nor its loss where nobody of ours is');assert.equal(A.voyLogText(e(3)),'未識別艦：主砲沈黙');assert.equal(A.voyLogText(e(5)),`${u.name}：主砲沈黙`);
 run(w,3);assert.equal(A.voyFight(SYS),false);assert.deepEqual(A.voyFights(),[]);assert.deepEqual([A.voyCountText(3,{exact:true}),A.voyCountText(3,{least:true}),A.voyCountText(3,{})],['3 隻','3 隻以上','約3 隻']);
 assert.match(src,/n \? `敵 \$\{n\}\+` : '敵 不明'/);
 assert.ok(!/w\.battles\.has/.test(src),'the screen asks its own side, not the record');
});
test('the reserve does not fall back, nor are the groups divided, for an enemy not found; found, it does',()=>{
 const w=world(4e7,{foeAi:false}),g=[...w.groups.values()].find(x=>x.side===0);run(w,2);g.role='reserve';g.relief=null;const tick=()=>R.reliefTick(w,SYS,R.systemUnits(w,SYS));assert.ok(w.battles.has(SYS));tick();assert.equal(g.relief,null);assert.equal(R.orderRelief(w,g.id,'out'),false);assert.equal(R.advise(w,0,SYS),null);
 const v=world(1e4,{foeAi:false}),h=[...v.groups.values()].find(x=>x.side===0);run(v,30);assert.equal(R.engaged(v,0,SYS),true);h.role='reserve';h.relief=null;R.reliefTick(v,SYS,R.systemUnits(v,SYS));assert.ok(h.relief);
});
test('the enemy lost from sight, nobody stays fallen back, a withdrawal can be called off, and the adjutant is silent',()=>{
 const w=world(1e4,{foeAi:false}),g=[...w.groups.values()].find(x=>x.side===0);run(w,30);assert.equal(R.engaged(w,0,SYS),true);const B=w.battles.get(SYS),u=w.units.get(g.units[0]);w.sides[0].ai=false;assert.ok(R.orderRelief(w,g.id,'leave'));u.drawn={b:B.t0,sys:SYS,t:w.time,point:[0,0,0]};
 w.sides[0].fights.clear();R.reliefTick(w,SYS,R.systemUnits(w,SYS));assert.equal(u.drawn,undefined);assert.equal(g.relief.st,'leave','it goes on');assert.equal(R.advise(w,0,SYS),null);assert.equal(R.takeAdvice(w,0,SYS),0);assert.equal(R.orderRelief(w,g.id,'out'),false);assert.equal(R.orderRelief(w,g.id,'in'),true);R.reliefTick(w,SYS,R.systemUnits(w,SYS));assert.equal(g.relief,undefined);
});
test('five groups that come in one after another all keep clear of the middle of the lane',()=>{
 const one=i=>({name:'g'+i,role:'line',deploy:{sys:SYS},ships:[{design:'arquitens_republic',name:'a'+i}]}),w=R.createWorld({seed:3,region:'kuat',designs,sides:[{faction:'republic'},{faction:'cis',ai:true}],fleets:[{ctgs:[{name:'c',tgs:[0,1,2,3,4].map(one)}]},force('cis',['munificent'],20)]}),S=w.sector.systems,to=S[SYS].links.map(i=>w.sector.edges[i]).map(e=>e.a===SYS?e.b:e.a)[0],all=[...w.groups.values()].filter(g=>g.side===0);
 for(const g of all){g.sys=to;for(const id of g.units)w.units.get(id).sys=to;}const c=[S[to].pos,S[SYS].pos],d=[c[0][0]-c[1][0],0,c[0][1]-c[1][1]],n=Math.hypot(...d),right=[-d[2]/n,0,d[0]/n],lane=R.systemLane(w,to,SYS)?.lat||0;
 assert.equal(all.length,5);for(const g of all){g.sys=SYS;for(const id of g.units)w.units.get(id).sys=SYS;R.deployGroup(w,g,to);for(const id of g.units){const p=w.units.get(id).pos,x=p[0]*right[0]+p[2]*right[2];assert.ok(x-lane>R.HYPER_SPACE.keepRight-500,`${x}`);}}
});
