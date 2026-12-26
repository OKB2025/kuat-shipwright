'use strict';
// 2026-12-26 (user「ATATはだいぶ重装甲にしておいて」; docs/walker-examples-2026-12-26.md) A craft or a vehicle was lost to the first shot that struck it, through any thickness of armor (the rule of
// 2026-11-23 for fighters, which carry none). One with plating of its own is struck by what the plating lets by, on the shot's own line; one without any is as it was.
const assert=require('node:assert/strict'),path=require('node:path'),test=require('node:test');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C,data}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const RHO=4990,KT=1e-9,X=152*KT/* one shot of an X-wing */;
// A body of 16 × 4 × 4 m, 10 m over the ground of the drawing, a room of 2 m in its middle, a leg of 2 × 8 × 2 m under its bow. t: the plating of the body's six faces (m).
// rooms: where across the body its rooms of 1 m³ stand (z), one behind the other as the shot comes. top: what stands on its back.
const made=new Map(),profile=(t,leg=0,rooms=[0],top=null)=>{const key=t+'/'+leg+'/'+rooms+'/'+top;if(made.has(key))return made.get(key);const s=C.newShip({L:20,W:8,H:16,assembly:true},'plated walker');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0,composite:247};
 C.placePart(s,'struct',[10,12,0],[16,4,4],{form:'box'},false);C.placePart(s,'struct',[15,6,0],[2,8,2],{form:'box'},false);if(t>0)for(const f of ['fore','aft','top','bottom','stbd','port'])C.setPartFaceArmor(s,1,f,t,RHO);if(leg)assert.equal(C.setPartSolidArmor(s,2,leg).ok,true);
 for(const z of rooms)s.parts.push({id:s.nextId++,k:'cargo',c:[10,12,z],d:2,room:[1,1,1]});if(top)s.parts.push({id:s.nextId++,k:top,c:[10,14.9,0],d:1.6,s:[1.6,1.6,1.6],exterior:true});const out=C.fleetProfile(C.computeStats(s),s.name,s);assert.equal(out.cls.craft,true);made.set(key,out);return out;};
const unit=p=>{const u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;return u;};
// One shot from the starboard side, square on, at a place about the hull's centre (x forward, y up).
const shoot=(u,x,y,E=X,rand=.5,o={})=>{const ctx={events:[],ev(_,t){this.events.push(t);},drawn:0,rand(){this.drawn++;return typeof rand==='function'?rand():rand;},time:0,damage:1,sunk(){},out(){},hit(_,r){this.rec=r;}},at=u.p.surface?C.surfaceRayHit(u,[x,y,100],[x,y,-100]):[x,y,1]/* one without plating has no record of its skin */;assert.ok(at,'it strikes');
 C.combatResolve(ctx,u,{sf:E,hull:E,direct:0,ion:0,ionDirect:0,aim:{auto:E},from:[0,0,1000],src:'x',shotE:E,shotN:1,hits:[{point:at,dir:[0,0,-1],energy:E,ion:0,hull:E,direct:0,src:'x'}],...o},.1,{shield:0,weapon:1,engine:1});return ctx;};
// the body's middle and the leg's, about the hull's centre
const BODY=[0,2.5],LEG=[5,-4],TOP=[0,4.9];

const whole=u=>u.mods.every(v=>v===1)&&u.sec.every(q=>q.s===q.max);

test('a craft without plating is lost to the first shot, wherever it strikes',()=>{
 for(const at of [BODY,LEG,[6,2.5]]){const u=unit(profile(0)),ctx=shoot(u,...at);assert.equal(u.dead,true);assert.ok(ctx.events.some(t=>/に被弾$/.test(t)));}
});

test('plating that stops the shot is worn by it, and the craft lives on; what it stops grows with its depth',()=>{
 const u=unit(profile(1.2)),ctx=shoot(u,...BODY);assert.equal(u.dead,false);assert.ok(whole(u));assert.equal(ctx.drawn,0,'nothing to draw');assert.equal(u.surfaceLastHit.remaining,0);assert.ok(u.surfaceLastHit.integrity<1&&u.surfaceLastHit.integrity>.99);
 for(let i=0;i<40;i++)shoot(u,-6+i*.3,2.5);assert.equal(u.dead,false);assert.ok(u.sec.every(q=>q.s>.8*q.max),'through what the shots have bored away, a hundredth of the plate, a hundredth of them comes in');
 const big=unit(profile(1.2));shoot(big,...BODY,2e6*KT,0);assert.equal(big.dead,true,'a ship\'s gun goes through it');
});

test('what gets through decides: the section is lost with the chance that is the share of the shot that reaches a room inside',()=>{
 const run=(t,rand)=>{const u=unit(profile(t)),ctx=shoot(u,...BODY,X,rand);return {u,share:ctx.rec.path[0].enter/X};},half=run(.6,.999);assert.ok(half.share>.3&&half.share<.6,String(half.share));assert.equal(half.u.dead,false);assert.ok(half.u.mods[0]<1,'the room is struck all the same');
 assert.equal(run(.6,half.share-.01).u.dead,true);assert.equal(run(.6,half.share+.01).u.dead,false);const thin=run(.02,.5);assert.ok(thin.share>.95&&thin.share<1);assert.equal(thin.u.dead,true,'a thin skin saves nobody');
});

test('the shot goes on in its own direction: one through the leg or past the room does not reach the room; what got in tears the frames, and the section is lost when they are gone',()=>{
 const p=profile(.02),max=unit(p).sec[0].max;assert.ok(max>80*KT&&max<130*KT,'the frames of a section of this small body: '+max/KT+' kt');
 for(const at of [LEG,[6,2.5]]){const u=unit(p),ctx=shoot(u,...at,40*KT,0);assert.equal(u.dead,false);assert.deepEqual([...u.mods],[1,1]);assert.equal(ctx.rec,undefined,'no record of a hit inside');const torn=u.sec.filter(q=>q.s<q.max);assert.equal(torn.length,1);assert.ok(Math.abs((torn[0].max-torn[0].s)/KT-40)<2,'all that got in');
  shoot(u,...at,40*KT,0);assert.equal(u.dead,false);shoot(u,...at,40*KT,0);assert.equal(u.dead,true,'the third');}
 const one=unit(p);shoot(one,...LEG,X,.999);assert.equal(one.dead,true,'thin plating: the first shot of a fighter, as without any');
 const solid=unit(profile(1.2,RHO));for(let i=0;i<20;i++)shoot(solid,...LEG);assert.equal(solid.dead,false,'a leg that is armor itself');
});

test('one number is drawn for a shot, for the first room it gets to; the rooms behind add no chance of their own',()=>{
 const p=profile(.6,0,[1,-1]),one=(rand)=>{const u=unit(p),ctx=shoot(u,...BODY,X,rand);return {u,ctx};},a=one(.999),share=a.ctx.rec.path[0].enter/X;assert.equal(a.ctx.rec.path.length,2);assert.ok(share>.3&&share<.6);
 assert.equal(one(share-.01).u.dead,true);assert.equal(one(share+.01).u.dead,false);assert.equal(a.ctx.drawn,one(share+.01).ctx.drawn);
 // half of the shot expected at each of two places is one shot at one of the two
 const halves=rand=>{const u=unit(p),at=C.surfaceRayHit(u,[0,2.5,100],[0,2.5,-100]),h={point:at,dir:[0,0,-1],energy:X/2,ion:0,hull:X/2,direct:0,src:'x'};shoot(u,...BODY,X,rand,{hits:[h,{...h,point:at.slice()}]});return u.dead;};assert.equal(halves(share-.01),true);assert.equal(halves(share+.01),false);
 // the size of the shot not known: it is the whole of the fire
 const u=unit(profile(.6));shoot(u,...BODY,X,.999,{shotE:0,shotN:0});assert.equal(u.dead,false);
});

test('many shots at once are lost each for itself: the ones the worn plate stops count as well',()=>{
 // a plate of which a part p is bored away: each of N shots comes in whole with the chance p (what the rest of the plate stops of the others is all of them)
 const p=profile(1.2),lost=(open,N,rand,parts=1)=>{const u=unit(p),at=C.surfaceRayHit(u,[0,2.5,100],[0,2.5,-100]),row=u.p.surface.patches.find(q=>/^p1:stbd/.test(q.id)),E=N*X;u.sec.forEach(q=>{q.s=q.max=1;})/* the frames aside */;shoot(u,...BODY,X,.999);for(const a of Object.values(u.surfaceArmor))a.integrity=1-open;assert.ok(row);
  shoot(u,...BODY,E,rand,{shotE:E,shotN:N,hits:Array.from({length:parts},()=>({point:at.slice(),dir:[0,0,-1],energy:E/parts,ion:0,hull:E/parts,direct:0,src:'x'}))});return u.dead;};
 for(const [open,N,parts]of [[.5,3,1],[.5,1.9,1],[.05,19,1],[.05,21,1],[.4,1,2]/* a plate more than half gone falls off, so less than that */,[.3,3,5]]){const want=N>1?1-Math.pow(1-open,N):N*open;assert.equal(lost(open,N,want-.02,parts),true,`${open} ${N} ${parts} below ${want}`);assert.equal(lost(open,N,want+.02,parts),false,`${open} ${N} ${parts} above ${want}`);}
});

test('a fire that breaks out in a plated craft is in the record of the hit, as in a ship',()=>{
 const p=JSON.parse(JSON.stringify(profile(.02)));let burnt=0,told=0;for(let s=1;s<=40;s++){let r=s*7919;const u=unit(p),rand=()=>(r=(r*48271)%2147483647)/2147483647;u.sec.forEach(q=>{q.s=q.max=1;});const c=shoot(u,...BODY,X,rand);if(c.events.some(t=>/火災|誘爆/.test(t))){burnt++;if(c.rec&&(c.rec.fire||c.rec.boom))told++;}}
 assert.ok(burnt>0);assert.equal(told,burnt);
});

test('fire whose place is not known strikes a plate as well: it was the way round the armor',()=>{
 for(const rand of [0,.3,.6,.95]){const u=unit(profile(1.2,RHO));shoot(u,...BODY,X,rand,{hits:[]});assert.equal(u.dead,false,String(rand));assert.ok(Object.values(u.surfaceArmor).some(a=>a.integrity<1));}
 const bare=unit(profile(0));shoot(bare,...BODY,X,.5,{hits:[]});assert.equal(bare.dead,true);
 // it comes from the side that the fire comes from (face: the shares of bow, stern, starboard, port, top, keel), and strikes there what stands outermost
 for(const [k,side]of ['fore','aft','stbd','port','top','bottom'].entries()){const seen=new Set();for(const rand of [.05,.3,.6,.95]){const u=unit(profile(1.2,RHO));shoot(u,...BODY,X,rand,{hits:[],face:[0,1,2,3,4,5].map(i=>+(i===k))});assert.ok(Object.values(u.surfaceArmor).some(a=>a.integrity<1),side);const at=u.p.surface.patches.find(q=>q.id===u.surfaceLastHit.patch);seen.add(at.face);}assert.deepEqual([...seen],[side]);}
});

test('a gun or a sensor on the line is no room: it is wrecked itself',()=>{
 for(const k of ['weapon','sensor','cargo']){const p=JSON.parse(JSON.stringify(profile(.02)));p.modules[0].k=k;const u=unit(p);shoot(u,...BODY,10*KT,0);assert.ok(u.mods[0]<1);assert.equal(u.dead,k==='cargo',k);}
});

test('what stands outside is struck itself: a sensor\'s dome is wrecked and nothing else, a cockpit without armor is a room',()=>{
 const first=unit(profile(1.2,0,[0],'sensor'));shoot(first,...TOP,X,0);assert.equal(first.dead,false,'no chance to lose it');const dome=unit(first.p);for(let i=0;i<40;i++)shoot(dome,...TOP,X,.999/* no fire breaks out */);assert.equal(dome.dead,false);assert.ok(dome.sec.every(q=>q.s===q.max));const m=dome.p.modules.findIndex(m=>m.k==='sensor');assert.equal(dome.mods[m],0);
 const seat=unit(profile(1.2,0,[0],'cockpit'));shoot(seat,...TOP,X,.999);assert.equal(seat.dead,true);
});

test('one battle gives the same result twice, and with a profile that came through a copy (as the worker gets it)',()=>{
 const plain=v=>JSON.parse(JSON.stringify(v)),D=data.designs.dreadnaught.p,run=p=>{const {catalogOnly,...foe}=plain(D),a=C.fleetUnit('s','dreadnaught',foe,0),b=C.fleetUnit('w','walker',p,1);a.pos=[0,0,0];a.yaw=0;b.pos=[6000,0,0];b.yaw=Math.PI;const B=C.fleetBattle([a,b],true);B.seed=11;b.sec.forEach(q=>{q.s=q.max=1;})/* tough enough to be struck more than once */;
  let t=0;while(!b.dead&&t<300){C.fleetCommit(B);const from=B.time;for(let i=0;i<4000&&B.phase!=='plan';i++)C.fleetTick(B,.1);if(B.time===from)break;t=B.time;}return plain({t:B.time,events:B.events,log:b.hitLog,sec:b.sec,mods:[...b.mods],armor:b.surfaceArmor,dead:b.dead,lost:b.secLost});};
 const p=profile(1.2,RHO),one=run(p);assert.ok(Object.values(one.armor).some(a=>a.integrity<1),'the walker was struck');assert.deepEqual(run(p),one);assert.deepEqual(run(structuredClone(p)),one);assert.deepEqual(run(plain(p)),one);
 // and shots at known places, each at its own point (the trial's bolts)
 const shots=p=>{const u=unit(p);let r=7;const rand=()=>(r=(r*48271)%2147483647)/2147483647,log=[];u.sec.forEach(q=>{q.s=q.max=1;});for(let i=0;i<30&&!u.dead;i++){const c=shoot(u,(rand()-.5)*6,2+rand()*2,2*X,rand());log.push(c.drawn,...c.events,c.rec||null);}return plain({log,sec:u.sec,mods:[...u.mods],armor:u.surfaceArmor,dead:u.dead,lost:u.secLost});};
 const first=shots(p);assert.ok(first.log.length>6);for(const q of [p,structuredClone(p),plain(p)])assert.deepEqual(shots(q),first);
});
