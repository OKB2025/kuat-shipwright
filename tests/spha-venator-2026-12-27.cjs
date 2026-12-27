'use strict';
// 2026-12-27 (user「シスの復讐、冒頭シーンのようにヴェネターの腹のにSPHAを配置してミュニファスントを撃沈する」「SPHAは内部に反応炉搭載してレーザー出力はそのチャージに合わせて」「4〜5本ほどでルクレハルクのコアシップを撃沈してるのでその火力に合わせて」):
// docs/spha-venator-2026-12-27.md. A beam that a vehicle's own reactors and cells feed (Core beamFed), the SPHA-T that carries one, its place in a Venator's docking bays with its barrel out of the opening (gunJut), and its fire there in a fleet battle (Rts hatchBeams, hatchHelm).
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),flight=trialOf(root),J=v=>JSON.parse(JSON.stringify(v)),TT=4.184e21,KEY='dv_spha_t',near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m||''} ${a} vs ${b}`);
const gun=(feed,more={})=>C.fitSpec({k:'claser',a:2,boreM:.6,barrelM:40,fire:{mode:'beam',burnS:3,everyS:50,feed:true},...(feed?{_feed:feed}:{}),...more});
// What one burn holds, how long it takes to fill, and what of it counts in a battle on the strategic map (every weapon's share there).
const B0=R.VEHICLES[KEY].ground.guns.find(q=>q.beam).beam,FULL=B0.tt,FILL=B0.chargeS,K=R.RULES.damage;
const WEAPONLESS={gunBest:0,gunMean:0,gunRateBest:0,gunRateMean:0,msl:0,aa:0,allGunVolleyTT:0,gunArcs:[0,0,0,0,0,0],aaArcs:[0,0,0,0,0,0],ionArcs:[0,0,0,0,0,0],gunBands:{long:[0,0,0,0,0,0],mid:[0,0,0,0,0,0],close:[0,0,0,0,0,0]}};
// A battle of the menu's kind: a Venator with SPHA-Ts aboard and a Munificent km ahead. only: neither ship's own guns fire.
function world({seed=13,km=8,n=12,only=true,foe='munificent',order=true}={}){
 const d=J(data.designs.venator),e=J(data.designs[foe]);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed,sensors:false,designs:[d,e],sides:[{faction:'republic',ai:false},{faction:'cis',ai:false}],fleets:[[{design:'A',air:[],ground:R.canonGround([{kind:'vehicle',type:KEY,count:n}],'republic')}],[{design:'B',air:[]}]]});
 const u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,[km*1000,0,1000]);if(only)for(const x of [u,t])x.p={...x.p,...WEAPONLESS};
 if(order){R.orderGroup(w,u.group,{type:'attack',target:t.id});}R.orderGroup(w,t.group,{type:'hold',fire:false});return {w,u,t};
}
// The small walker has cells; a reactor and fuel beside them.
const powered=w=>{C.placePart(w.s,'gen',[4.2,5.9,-1],.5,{allowOverlap:true,autoFit:false});C.placePart(w.s,'fuel',[4.2,5.9,1],.5,{allowOverlap:true,autoFit:false});settled(C,w.s);};
const run=(w,s,f,dt=.25)=>{for(let t=0;t<s;t+=dt){if(f?.()===false)return t;R.tick(w,dt);}return s;};
const bays=u=>R.hatchOpenings(u,KEY).filter(o=>o.room).map(o=>o.m);

test('what the cells hold goes into one burn, and the reactors set how long they take to fill it',()=>{
 const a=gun({tt:10,W:3.2e20}),b=a.gunRule.beam;near(b.burnKt/1e9,10,1e-9);assert.equal(b.packets,12);near(b.packets*a.tt,10,1e-9);near(b.coolS,10*TT*1.03/3.2e20,.2,'its loss is made up too');near(gun({tt:5,W:3.2e20}).gunRule.beam.burnKt/b.burnKt,.5,1e-9);near(gun({tt:10,W:6.4e20}).gunRule.beam.coolS/b.coolS,.5,1e-9);
 near(a.gunRule.rangeM,C.r24GunBolt(null,false,40).halfM,1e-6,'a ship gun\'s bore reaches as far as one of its length does');near(a.gunRule.rangeM,14500,100);const own=gun(null).gunRule,plain=C.fitSpec({k:'claser',a:2,boreM:.6,barrelM:40,fire:{mode:'beam',burnS:3,everyS:50}}).gunRule;assert.ok(!own.beam.feed);assert.deepEqual(J(own),J(plain),'without reactors and cells it is the beam it was');
 assert.deepEqual(J(C.normalizeFire('claser',{mode:'beam',feed:true})),{mode:'beam',feed:true});assert.equal(C.normalizeFire('claser',{mode:'rail',feed:true})?.feed,undefined);
});

test('in a design: from its own parts, not saved, no gas; two guns share by their bore',()=>{
 const w=smallWalker(C),f=w.s.fits.find(f=>f.id===w.low[0]);f.fire={mode:'beam',burnS:2,feed:true};powered(w);
 const S=C.computeStats(w.s),q=C.syncBeamFeed(w.s);assert.ok(q.tt>0&&q.W>0);assert.ok(S.beamFeed.W>0&&S.beamFeed.tt>0,'its parts are in use');near(S.beamFeed.tt/q.tt,1,1e-9);near(S.beamFeed.W/(S.power*C.BEAM_FEED.powerK),1,1e-6);near(C.computeStats(w.s).beamFeed.tt/S.beamFeed.tt,1,1e-9,'the same the second time');near(C.fitSpec(f).gunRule.beam.feed.tt/q.tt,1,1e-9);assert.ok(!JSON.stringify(C.serialize(w.s)).includes('_feed'));const back=C.deserialize(J(C.serialize(w.s)));assert.equal(back.fits.find(x=>x.fire?.feed)?.fire.feed,true);
 const g=w.s.fits.find(x=>x.id===w.low[1]);g.fire={mode:'beam',burnS:2,feed:true};C.syncBeamFeed(w.s);near(f._feed.tt/q.tt,.5,1e-9);delete g.fire;C.syncBeamFeed(w.s);assert.equal(g._feed,undefined);
 {const v=J(C.serialize(w.s));v.parts=v.parts.filter(p=>p.k!=='fuel');const s=C.deserialize(v),S=C.computeStats(s);assert.ok(!(S.beamFeed?.W>0));assert.equal(s.fits.find(x=>x.fire?.feed)._feed,undefined,'without fuel the gun is on its own power');}
 const others=w.s.fits.filter(x=>x!==f&&C.FITS[x.k].cat==='w').reduce((n,x)=>{const d=C.fitSpec(x);return n+(d.tt||0)/d.cycle*(d.barrels||1)/(d.barrels||1);},0);assert.ok(S.craftSystems.gasTTs<=others*1.2,'the fed beam is not among what burns gas');
});

test('the bundled SPHA-T: about 15.8 TT from its cells, about four minutes to fill them; other vehicles\' records have neither',()=>{
 const V=R.VEHICLES[KEY],g=V.ground,b=g.guns.find(q=>q.beam);assert.equal(V.side,'republic');assert.equal(g.legs,12);near(b.beam.tt,15.8,.05);near(b.beam.chargeS,261,3);near(b.beam.tt*K*Math.exp(-2000/b.fade),10,.1,'of which 10 arrive at 2 km: what sinks a core ship without its field in four or five (docs/spha-venator-2026-12-27.md)');assert.equal(b.beam.n,12);assert.equal(b.beam.color,'cyan');assert.ok(b.beam.dish[0]>3);near(b.kt*b.beam.n/C.KT_PER_TT,b.beam.tt,.01);near(g.jut[0],20.1,.2);near(g.jut[1],2.2,.2);
 for(const k of ['at_at','at_st']){const o=data.blueprints?.[k]?.ground||R.hatchDesign(k==='at_at'?'atat':'atst').g;assert.equal(o.jut,undefined);assert.ok(o.guns.every(q=>!q.beam));}
});

test('it stands in the Venator\'s two docking bays, three abreast, with the barrel out of the opening; not behind the sill of the ventral hatch',()=>{
 const {w,u}=world({order:false}),o=R.hatchOpenings(u,KEY);assert.deepEqual(J(o.map(x=>x.room)),[0,0,3,3]);near(o[2].out,19.6,.2);assert.equal(o[2].back,false);const m=R.builtMouths(u)[2],d=R.hatchDesign(KEY);assert.equal(C.hatchRoom(m,d.dims).why,'deep','only with its barrel out');assert.equal(C.hatchRoom({...m,p:[m.p[0],m.p[1]+3,m.p[2]]},d.dims,d.g.jut).why,'deep','not over a sill higher than its underside');
 for(const i of bays(u)){const r=R.orderHatch(w,u.id,i,KEY,3);assert.equal(r.ok,true);}run(w,70);assert.deepEqual(J(u.hatchGuns.map(e=>e.n)),[3,3]);
 // the doors stay open while they are there, battle or none, and close when they are gone
 const open=()=>[2,3].map(i=>R.mouthOpen(u,R.builtMouths(u)[i],i));assert.deepEqual(J(open()),[1,1]);for(const i of [2,3])R.orderHatch(w,u.id,i,KEY,0);run(w,120);assert.equal(u.hatchGuns,undefined);assert.ok(open().every(v=>v<1));
});

test('with its field down a Munificent is put out of the fight by a side\'s volley or two; every burn is what its store held, and it takes the reactors their time to give another',()=>{
 for(const seed of [3,8]){const {w,u,t}=world({seed});for(const i of bays(u))R.orderHatch(w,u.id,i,KEY,3);let burns=0,first=null;const seen=new WeakSet();
  run(w,420,()=>{t.shield=0;for(const e of u.hatchGuns)for(const x of e.beams||[])if(x.b&&!seen.has(x.b)){seen.add(x.b);burns++;first??=w.time;assert.equal(x.b.level,1);}return !(t.dead||t.out);});
  assert.ok(t.dead||t.out,`seed ${seed}: ${burns} burns`);assert.ok(burns>=1&&burns<=9,`${burns} burns`);assert.ok(first>60&&first<220,'made ready, turned and lowered: '+first);const tt=u.hatchGuns.reduce((n,e)=>n+(e.tt||0),0);assert.ok(tt<=burns*FULL*K*1.001&&tt>=1,`${tt} TT from ${burns}`);near(u.dmgDone,tt,1e-6,'nothing but the beams');}
});

test('no more goes out than the stores held and the reactors gave, whole or at half and quarter charge, and by any step of time',()=>{
 for(const [level,dt] of [[1,.25],[.5,.25],[.25,.5],[1,2]]){const {w,u,t}=world({seed:5,n:1,foe:'providence'});R.orderHatch(w,u.id,2,KEY,1);run(w,60,()=>{t.shield=0;});R.orderHatchFire(w,u.id,2,{level,quick:true});const e=u.hatchGuns[0],from=w.time,seen=new WeakSet();let burns=0,poured=0;
  run(w,500,()=>{t.shield=t.shieldMax;/* it stands through them all */for(const x of e.beams)if(x.b&&!seen.has(x.b)){seen.add(x.b);burns++;poured+=x.b.level*FULL;assert.ok(x.b.level>=level-1e-9);}},dt);
  assert.ok(burns>=1,'it fired');const most=FULL*(1+(w.time-from)/FILL);assert.ok(poured<=most*1.001,`${level}: ${poured} TT of ${most}`);assert.ok(e.tt<=poured*K*1.001);if(level<1)assert.ok(burns>1,'smaller burns, more often');}
 // one burn: three seconds, all of the store, and the whole time to fill it again
 const {w,u,t}=world({seed:5,n:1,foe:'providence'});R.orderHatch(w,u.id,2,KEY,1);let lit=null,off=null;run(w,400,()=>{t.shield=0;const x=u.hatchGuns[0].beams?.[0];if(x?.b&&lit==null)lit=w.time;if(lit!=null&&!x.b){off=w.time;return false;}});near(off-lit,3,.51);near(u.hatchGuns[0].beams[0].full-off,FILL,.5);
});

test('a burn ends with the battle, and with an order to the opening; what it has not poured out stays, and no more',()=>{
 const start=()=>{const {w,u,t}=world({seed:5});t.pos=C.add(u.pos,[3000,0,0]);R.orderHatch(w,u.id,2,KEY,3);run(w,60);const e=u.hatchGuns[0];for(const x of e.beams){x.full=0;x.b={x:t.id,spot:[0,0,0],hit:true,t0:w.time-1.5,level:1,rows:[{i:0,n:6,of:12}],lines:[{}]};}return {w,u,t,e};};
 {const {w,u,t,e}=start();t.dead=true;t.sys=null;w.battles.clear();R.tick(w,.25);assert.ok(e.beams.every(x=>!x.b));for(const x of e.beams)near(x.full-w.time,FILL/2,1);assert.equal(R.hatchCharge(w,u,e).burning,0);}
 {const {w,u,e}=start();assert.equal(R.orderHatch(w,u.id,2,KEY,1).ok,true);const at=w.time;R.tick(w,.25);assert.ok(e.beams.every(x=>!x.b));run(w,60);assert.equal(u.fedStore[KEY].length,2);for(const f of u.fedStore[KEY])near(f-at,FILL/2,1,'no store is given back');}
});

test('when the fleet battle is over the burns are too, and its clock',()=>{
 const {w,u,t}=world({seed:5});t.pos=C.add(u.pos,[3000,0,0]);R.orderHatch(w,u.id,2,KEY,3);run(w,60);const e=u.hatchGuns[0];for(const x of e.beams){x.full=0;x.b={x:t.id,spot:[0,0,0],hit:true,t0:w.time-1.5,level:1,rows:[{i:0,n:6,of:12}],lines:[{}]};}
 w.mode='fleet';w.result={winner:0,time:w.time,reason:'x'};R.step(w,.25);assert.ok(e.beams.every(x=>!x.b));for(const x of e.beams)near(x.full-w.time,FILL/2,1);
});

test('a reactor or cell out of use, or one without fuel, counts in no path: statistics, trial and the row of a fire table',()=>{
 const w=smallWalker(C),f=w.s.fits.find(f=>f.id===w.low[0]);f.fire={mode:'beam',burnS:2,feed:true};powered(w);const gens=w.s.parts.filter(p=>p.k==='gen');C.placePart(w.s,'gen',J(gens[0].c),.5,{allowOverlap:true,autoFit:false});C.placePart(w.s,'gen',J(gens[0].c),.5,{allowOverlap:true,autoFit:false});settled(C,w.s);
 const S=C.computeStats(w.s),raw=C.deserialize(J(C.serialize(w.s)));C.syncBeamFeed(raw,{beamFeed:S.beamFeed});assert.deepEqual(J(raw.fits.find(x=>x.fire?.feed)._feed||{tt:0,W:0}),J(f._feed||{tt:0,W:0}));
 const v=J(C.serialize(w.s));v.parts=v.parts.filter(p=>p.k!=='fuel');const dry=C.deserialize(v);C.syncBeamFeed(dry);assert.equal(dry.fits.find(x=>x.fire?.feed)._feed,undefined,'before any statistics too');
 for(const [file,want] of [['js/gfx.js',/trialTurrets\(model,put,ranges,opts\)/],['js/engine.js',/beamFeed: \(stats \|\| displayStats\)\.beamFeed/]])assert.match(fs.readFileSync(path.join(root,file),'utf8'),want);
});

test('two barrels, two guns, one that does not bear: together never more than the store',()=>{
 const one=gun({tt:10,W:3.2e20}),two=C.fitSpec({k:'cturret',a:2,boreM:.6,barrelM:40,fire:{mode:'beam',burnS:3,feed:true},_feed:{tt:10,W:3.2e20}});if(C.FITS.cturret.barrels>1)near(two.tt*two.gunRule.beam.packets,10,1e-9);near(one.tt*one.gunRule.beam.packets,10,1e-9);
 const V=R.VEHICLES[KEY],g=J(V.ground),b=g.guns.find(q=>q.beam),half=J(b);half.kt/=2;half.beam.tt/=2;half.beam.n=6;half.beam.burnS=1.5;half.kt*=2;b.kt/=2;b.beam.tt/=2;half.at[0][7]=170;g.guns.push(half);const k=R.registerDesignVehicle({ref:'spha_two',name:'two guns',faction:'republic',ground:g});assert.ok(k);
 const d=J(data.designs.venator),e=J(data.designs.providence);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:5,sensors:false,designs:[d,e],sides:[{faction:'republic',ai:false},{faction:'cis',ai:false}],fleets:[[{design:'A',air:[],ground:R.canonGround([{kind:'vehicle',type:k,count:1}],'republic')}],[{design:'B',air:[]}]]}),u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,[8000,0,1000]);for(const x of [u,t])x.p={...x.p,...WEAPONLESS};R.orderGroup(w,u.group,{type:'attack',target:t.id});R.orderGroup(w,t.group,{type:'hold',fire:false});R.orderHatch(w,u.id,2,k,1);
 let was=false;run(w,300,()=>{t.shield=0;const x=u.hatchGuns[0].beams?.[0];if(x?.b)was=true;return !(was&&!x.b);});assert.ok(was);const x=u.hatchGuns[0].beams[0];near(x.full-w.time,FILL/2,1.5,'the gun that looks away kept its half');assert.ok((u.hatchGuns[0].tt||0)<=FULL/2*K*1.01);delete R.VEHICLES[k];
});

test('they wait for the shield to fall unless told otherwise, and a field worn down to a twentieth is down',()=>{
 const at=(shield,quick)=>{const {w,u,t}=world({seed:4});for(const i of bays(u))R.orderHatch(w,u.id,i,KEY,3);let fired=false,why=new Set();run(w,200,()=>{t.shield=shield;if(quick)for(const i of [2,3])R.orderHatchFire(w,u.id,i,{quick:true});for(const e of u.hatchGuns){if(e.fed?.why)why.add(e.fed.why);if(e.beams?.some(x=>x.b))fired=true;}return !fired;});return {fired,why};};
 const a=at(400,false);assert.equal(a.fired,false);assert.ok(a.why.has('shield'));assert.equal(at(400,true).fired,true);assert.equal(at(20,false).fired,true);
});

test('the ship turns the bay to its target and lies below it; not when told to leave it or on its way to a place',()=>{
 const {w,u,t}=world({seed:2,km:12});for(const i of bays(u))R.orderHatch(w,u.id,i,KEY,3);run(w,56,()=>{t.shield=300;t.velocity=[0,0,0];});let h=null;run(w,40,()=>{t.shield=0;h=R.hatchHelm(w,u,[u,t])||h;return !h;});assert.ok(h);
 const e=u.hatchGuns.find(e=>e.m===h.m),b=C.hatchBay(R.builtMouths(u)[e.m]),way=R.shipToWorld({yaw:h.yaw},b.n),to=C.sub(t.pos,u.pos),side=C.dot(way,to)/Math.hypot(to[0],to[2]);assert.ok(side>.9,`the bay looks at it: ${side}`);assert.ok(h.y+b.p[1]<t.pos[1],'below it');
 for(const e of u.hatchGuns)R.orderHatchFire(w,u.id,e.m,{helm:false});assert.equal(R.hatchHelm(w,u,[u,t]),null);assert.equal(R.orderHatchFire(w,t.id,2,{helm:true}),false);assert.equal(R.orderHatchFire(w,u.id,2,{level:0}),false);
 for(const e of u.hatchGuns)R.orderHatchFire(w,u.id,e.m,{helm:true});t.pos=C.add(u.pos,[9e5,0,0]);for(const e of u.hatchGuns)e.beams.forEach(x=>{x.full=0;});assert.equal(R.hatchHelm(w,u,[u,t]),null,'too far off to bear by diving: it closes in');
});

test('taken back in it keeps what it holds and charges on; one lost takes its own along; told to cease fire a burn stops and the rest stays in the store',()=>{
 const {w,u,t}=world({seed:6,n:3});t.pos=C.add(t.pos,[3e6,0,0]);R.orderHatch(w,u.id,2,KEY,3);run(w,60);const e=u.hatchGuns[0];e.beams.forEach((x,i)=>{x.full=w.time+100*(i+1);});R.orderHatch(w,u.id,2,KEY,1);run(w,60);assert.equal(u.hatchGuns[0].beams.length,1);assert.equal(u.fedStore[KEY].length,2);
 R.orderHatch(w,u.id,2,KEY,3);run(w,60);assert.equal(u.hatchGuns[0].beams.length,3);assert.equal(u.fedStore[KEY].length,0);const f=u.hatchGuns[0].beams.map(x=>x.full).sort((a,b)=>a-b);near(f[2]-f[0],200,1e-6);
 const x=u.hatchGuns[0].beams[0];x.full=0;x.b={x:t.id,spot:[0,0,0],hit:true,t0:w.time,level:1,rows:[{i:0,n:3,of:12}],lines:[]};u.order.fire=false;R.hatchGunTick(w,u.sys,[u,t],new Map(),.25);assert.equal(x.b,null);near(x.full-w.time,FILL*.25,1);
});

test('behind the ray shield only what stands out of it is struck',()=>{
 const lost=n=>{const {w,u}=world({seed:n,order:false});R.orderHatch(w,u.id,3,KEY,3);run(w,60);const e=u.hatchGuns[0];let k=0;for(let i=0;i<400&&u.hatchGuns;i++){e.open=true;R.hatchStruck(w,u.sys,[{u,o:{through:{shots:[0,0,6,0,0,0]}}}]);k=e.lost||0;if(k)break;}return k?1:0;};assert.ok(lost(1)+lost(2)>0);
 const {w,u}=world({order:false});R.orderHatch(w,u.id,3,KEY,3);run(w,60);u.hatchGuns[0].open=true;for(let i=0;i<200;i++)R.hatchStruck(w,u.sys,[{u,o:{through:{shots:[0,0,0,9,0,0]}}}]);assert.equal(u.hatchGuns[0].n,3,'from the other side nothing');
});

test('in the trial it burns off its own store: nothing from the ship\'s bank, no gas, and then it charges',async()=>{
 const w=smallWalker(C),f=w.s.fits.find(f=>f.id===w.low[0]);f.fire={mode:'beam',burnS:1,feed:true};powered(w);
 const t=await flight.start(w.s);flight.look([1,0,0]);flight.step(2);const g=t.turrets.find(q=>q.id===f.id);for(const q of t.turrets){q.reload=0;if(q!==g)q.dead=true;}assert.ok(g.rule.beam.feed,'fed in the trial too');assert.equal(flight.call('trialCraftGasNeed',g),0);const E=t.energy.E;let shots=0,last=null;t.fire=true;flight.step(2.5,{dt:1/60,each:()=>{if(g.shotAt!=null&&g.shotAt!==last){last=g.shotAt;shots++;}}});t.fire=false;
 assert.equal(shots,4,'one burn, then it waits');assert.ok(t.energy.E>=E-1e-12);assert.ok(g.rechargeT>0||g.rule.beam.feed.chargeS<1.5);flight.stop();
});

test('the look: a cone from the plate to a point ahead, sparks behind it, and the card reads in both languages',()=>{
 const a=[0,0,0],d=[1,0,0],bars=flight.call('beamRig',a,d,.3,C.BOLT_COLORS.cyan.rgb,[3.4,2],1,0);assert.ok(bars.length>40&&bars.length<140);assert.ok(bars.every(b=>[b.ra,b.rb,b.ka,b.kb,...b.a,...b.b].every(Number.isFinite)&&b.ra>0));const ahead=bars.filter(b=>b.b[0]>8);assert.ok(ahead.length>=20,'threads to the point');assert.ok(bars.some(b=>b.b[0]<-6),'sparks along the barrel');
 const src=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=src.indexOf(a);assert.ok(i>=0,a);return src.slice(i,src.indexOf(b,i));},{w,u,t}=world({order:false}),voy={w},cx=vm.createContext({console,navigator:{language:'en-US'},Core:C,C,R,Math,voy,esc:v=>String(v)});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx);vm.runInContext(cut('const HATCH_HOLD','function voyFoeCard(')+';this.html=voyHatchHTML;',cx);
 const words=h=>h.split(/<[^>]*>/).map(v=>v.trim()).filter(v=>v&&v!=='·'),en=h=>{for(const x of words(h))assert.doesNotMatch(cx.KSI18n.t(x),/[\u3040-\u30ff\u3400-\u9fff]/,x+' => '+cx.KSI18n.t(x));};
 const h0=cx.html(u);assert.match(h0,/砲身が開口から 20 m 出ます/);en(h0);R.orderHatch(w,u.id,2,KEY,3);run(w,70,()=>{t.shield=0;});const h=cx.html(u);assert.match(h,/ビーム砲の充電 \d+%・\d+%・\d+%/);assert.match(h,/data-vhfire="[^"]+:2:quick:1"/);en(h);assert.equal(cx.KSI18n.t('充電中'),'Charging');assert.match(h.replace(/目標が射界の外です|充電中|[^<>]*待っています/,'充電中'),/<span>充電中<\/span>/);u.hatchGuns[0].beams.forEach(x=>{x.full=w.time+60;x.b=null;});assert.match(cx.html(u),/次まで 60 秒/);en(cx.html(u));
 for(const s of ['敵のシールドが落ちるのを待っています','充電中','2 両が照射中'])assert.doesNotMatch(cx.KSI18n.t(s),/[\u3040-\u30ff\u3400-\u9fff]/);
 assert.doesNotMatch(cx.KSI18n.t('Venator-class Star Destroyer：ハッチのSPHA-T自走式重砲 3 両がMunificent-class Star Frigateに照射（43 TT）'),/[\u3040-\u30ff\u3400-\u9fff]/);
});
