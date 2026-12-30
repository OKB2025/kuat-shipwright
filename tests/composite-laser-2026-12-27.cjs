'use strict';
// 2026-12-27 (user「ブレードウィングの合成レーザーも実装して」「ブレードウィングはBウィングの試作機」; docs/composite-laser-2026-12-27.md): several fixed guns of a craft that also burn together (f.fire.merge; Core CRAFT_COMPOSITE): what it takes, what one burn holds and costs, that a design without it is what it was; in the trial, in the
// computed battle (Core.fleetTick) and in the fleet battles of the menu (Rts); what is drawn; the texts in English.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),plain=v=>JSON.parse(JSON.stringify(v)),TT=4.184e21;
const x=vm.createContext({console,structuredClone,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),x,{filename:f});const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData})',x);
const file=key=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',key+'.json.gz')))),rel=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e*Math.abs(b),`${a} is not ${b}`);
const cache={},craft=(change,key='blade_wing')=>{const id=key+String(change);if(cache[id])return cache[id];const j=file(key);change?.(j);const s=C.deserialize(plain(j));C.refreshPlacementGeometry(s);const S=C.computeStats(s);return cache[id]={j,s,S,p:C.fleetProfile(S,s.name,s)};};
// The stored record of the bundled craft (scripts/refresh-examples.cjs), as a wing flies it.
const record=()=>{const d=JSON.parse(read('data/examples/blade_wing/craft.json'));return d;};
const unmarked=j=>{for(const f of j.fits)if(f.fire)delete f.fire.merge;};

test('four marked guns and a hyperdrive make one beam: a hundredth of the full entry energy, by a laser\'s rule of reach',()=>{
 const {s,S,p}=craft(),A=C.CRAFT_COMPOSITE,b=p.composite,marked=s.fits.filter(C.mergesBeam);assert.equal(marked.length,4);assert.equal(b.guns.length,4);rel(b.burnTT*TT,A.share*(S.jumpEntryJ-(S.jumpFieldExtraJ||0)))/* 2026-12-28 (expectation changed; user「年代どおり」, docs/no-unset-generation-2026-12-28.md): the Blade Wing is of the fifth generation, whose drive takes a little less to charge; the burn is what it was, by the charge without what the generation changes (Core.compositeBeam) */;assert.ok(b.burnTT*TT<S.jumpChargeJ*.25,'the charge it comes from holds it')/* 2026-12-30 (expectation changed; docs/hyper-charge-weight-2026-12-30.md): the drive's charge is a 24th of what it was and the burn stays what it was */;rel(b.burnTT*C.KT_PER_TT,11.3e6,.02)/* 11.3 GT, as in docs/composite-laser-2026-12-27.md */;assert.equal(b.packets,6);assert.equal(b.burnS,A.burnS);assert.equal(b.warmS,A.warmS);
 rel(b.rangeM,C.craftLaserRangeM(b.burnTT*C.KT_PER_TT,Math.max(...marked.map(f=>f.barrelM))),1e-9);rel(b.boreM,Math.sqrt(marked.reduce((n,f)=>n+f.boreM**2,0)),1e-3);
 // For a craft alone: the same mark on a ship would spend a drive's charge a thousand times as large.
 const big=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/munificent/design.json.gz')))));big.fits.push(...plain(marked.map(({_geom,...f})=>f)));assert.ok(!C.isCraft(big)&&C.isCraft(s));assert.equal(C.compositeBeam(big,{jumpChargeJ:S.jumpChargeJ,jumpEntryJ:S.jumpEntryJ,info:{}}),null);
 // The meeting point stands ahead of every muzzle, on the line of the engines.
 for(const g of b.guns)assert.ok(C.dot(C.sub(b.focus,g.pos),b.dir)>0);assert.ok(Math.abs(b.focus[2])<.05);assert.ok(C.dot(b.dir,[1,0,0])>.999);
});

test('what it does not fire with: one gun alone, guns that look apart, no hyperdrive; and then nothing is left of it',()=>{
 const none=(change,charge)=>{const t=C.deserialize(plain(craft().j));change?.(t);return C.compositeBeam(t,{...craft().S,...charge});};assert.deepEqual(plain(none()),plain(craft().p.composite));
 assert.equal(craft(unmarked).p.composite,undefined);assert.equal(none(unmarked),null);assert.equal(none(j=>{let n=0;for(const f of j.fits)if(f.fire?.merge&&n++)delete f.fire.merge;}),null);assert.equal(none(null,{jumpChargeJ:0}),null);
 assert.equal(none(j=>{const f=j.fits.find(f=>f.fire?.merge&&!(f.ionBoxM3>0));f.frameForward=[0,0,1];f.fire={...f.fire,mode:'beam'}/* a gun of a mode looks along its own line */;assert.ok(Math.abs(C.fitFrameOf(f).fw[0])<.9);}),null);
});

test('a mark is cleaned, saved and loaded; without one the craft\'s figures are what they were',()=>{
 assert.equal(C.mergesBeam({k:'claser',fire:{merge:true,mode:'rail'}}),false);assert.deepEqual(plain(C.normalizeFire('claser',{merge:true,hz:2})),{hz:2,merge:true});assert.equal(C.normalizeFire('claser',{merge:'yes'}),undefined);assert.equal(C.normalizeFire('claser',{merge:false}),undefined);
 const back=C.deserialize(plain(C.serialize(craft().s)));assert.equal(back.fits.filter(C.mergesBeam).length,4);
 const a=plain(craft().p),b=plain(craft(unmarked).p);delete a.composite;const drop=o=>JSON.stringify(o,(k,v)=>k==='merge'||k==='strike'?undefined:v);assert.equal(drop(a),drop(b),'each gun keeps its own power, rate and reach');
 // The record of a craft keeps it, and a broken one is dropped whole.
 const d=record();assert.deepEqual(plain(C.cleanDesignCraft(plain(d)).craft.composite),plain(craft().p.composite));
 const bad=plain(d);bad.craft.composite.burnTT=-1;assert.equal(C.cleanDesignCraft(bad).craft.composite,undefined);
});

// ---- in the trial ----
const flight=trialOf(root),{call,look,step}=flight;
async function flown(change){const {s,p}=craft(change);flight.x.mine=plain(p);flight.run("trialProfile=()=>mine;globalThis.trialStartFree=()=>false;globalThis.trialStartOpt=()=>({k:'x',name:'x'})");const own=flight.C.deserialize(plain(craft(change).j));const t=await flight.start(own,plain(p));look([1,0,0]);return {t,a:t.turrets.find(q=>q.composite)};}
test('in the trial the second trigger charges it and burns it once: no other gun fires meanwhile, the hyperdrive is empty after it, and it will not burn again',async()=>{
 const {t,a}=await flown(),b=craft().p.composite,me=()=>call('trialSystemsUnit');assert.ok(a);assert.equal(a.fire.group,2);step(1,{dt:1/60});assert.ok(flight.C.hyperCharged(me())>=1,'its drive leaves the hangar charged');
 const others=()=>t.turrets.filter(q=>q!==a&&q.pilot).map(q=>q.shotAt??-1),shots=[],from=t.t,quiet=others();t.fire2=true;step(.1,{dt:1/60});t.fire=true;let glow=0,lines=0,heard=null;
 step(b.warmS+b.burnS+.9,{dt:1/60,each:()=>{const n=call('trialBeamBars',a).length;if(a.warm>0)glow=Math.max(glow,n);if(a.shotAt>=from&&a.shotAt!==shots.at(-1))shots.push(a.shotAt);if(shots.length&&!(a.rechargeT>0))lines=Math.max(lines,n);if(heard===null&&a.rechargeT>0)heard=[others(),flight.C.hyperCharged(me())];}});
 assert.equal(shots.length,b.packets,shots.join());assert.ok(shots[0]-from>=b.warmS-.05&&shots[0]-from<b.warmS+.1,`${shots[0]-from}`);rel(shots.at(-1)-shots[0],b.burnS-.25,.05);assert.ok(glow>=8&&lines>glow,'it glows at the guns, then burns');
 assert.deepEqual(heard[0],quiet,'the other guns hold');assert.equal(heard[1],0);assert.ok(flight.notes.some(n=>n.includes('使い切りました')));
 t.fire=t.fire2=false;step(6);const n=a.shotAt;t.fire2=true;step(5);assert.equal(a.shotAt,n,'no second burn without a charge');assert.ok(flight.notes.some(n=>n.includes('電力がないため')));flight.stop();
});
test('no missile leaves while it burns, and a restart in the middle of a burn begins afresh',async()=>{
 const {t,a}=await flown(),b=craft().p.composite;step(1);t.fire2=true;step(b.warmS+.6,{dt:1/60});assert.ok(a.cartridge<a.cartridgeFull);assert.ok(call('trialBeamBars',a).length>0);t.mslOrder=false;call('trialCommand','missile');assert.ok(!t.mslOrder);assert.ok(flight.notes.some(n=>n.includes('ミサイルを撃てません')));
 t.fire2=false;flight.run('trialReset()');assert.equal(a.cartridge,a.cartridgeFull);assert.equal(call('trialBeamBars',a).length,0);const last=a.shotAt;step(1,{dt:1/60});assert.equal(call('trialBeamBars',a).length,0);assert.equal(a.shotAt,last,'nothing of it fires on');flight.stop();
});
test('once lit it burns out, though the trigger is let go; and a craft without the mark has no such weapon',async()=>{
 {const {t,a}=await flown(),b=craft().p.composite;step(1);t.fire2=true;step(b.warmS+.3,{dt:1/60});assert.ok(a.cartridge<a.cartridgeFull);t.fire2=false;let n=0,last=a.shotAt;step(b.burnS+.5,{dt:1/60,each:()=>{if(a.shotAt!==last){last=a.shotAt;n++;}}});assert.ok(n>=4,`${n}`);assert.equal(a.cartridge,a.cartridgeFull);flight.stop();}
 {const {t,a}=await flown(unmarked);assert.equal(a,undefined);assert.ok(!call('trialWeaponSets').some(q=>q.key==='composite'));flight.stop();}
});

// ---- in the battles ----
test('in the fleet battles of the menu a squadron burns it on its first run, once, and does more with it than without',()=>{
 const register=bare=>{const d=record();if(bare){delete d.craft.composite;d.ref+='_bare';d.name+=' bare';}const k=R.registerDesignCraft(d);assert.ok(k);assert.equal(!!R.CRAFT[k].composite,!bare);return k;},sortie=(key,n)=>{
  const designs=['dreadnaught','munificent'].map(k=>plain(D.designs[k])),w=R.createWorld({mode:'test',sensors:false,region:'kuat',seed:13,designs,sides:['rebel','cis'].map(faction=>({faction,ai:false})),fleets:[[{design:'dreadnaught',air:[{craft:key,n,wingNo:1}]}],[{design:'munificent',air:[]}]]});
  const home=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1),wing=[...w.wings.values()][0];home.pos=[-150000,0,-40000];t.sys=home.sys;w.groups.get(t.group).sys=home.sys;t.pos=[0,0,0];t.yaw=0;t.velocity=[0,0,0];for(const u of [home,t]){u.warp=u.jump=null;R.orderUnit(w,u.id,{type:'hold'});u.order.fire=false;u.order.autoPointDefense=false;}
  R.orderWing(w,wing.id,{type:'strike',target:t.id,approach:'bow'});wing.phase='go';const s=w.squads.get([...wing.squads][0]);s.state='out';s.ops=null;s.n=s.n0;s.slots=[...Array(s.n0).keys()];s.t=0;s.runs=0;s.pos=[45000,0,0];s.h=[-1,0,0];s.vel=[-3000,0,0];s.launched=w.time;return {w,t,s,home};};
 const go=({w,t,s},secs=30)=>{const beams=[];for(let i=0;i<secs*4;i++){R.tick(w,.25);for(const b of w.craftBeams||[])if(!beams.includes(b))beams.push(b);}return {beams,guns:C.fleetLoss(t).guns,said:[...w.battles.values()].flatMap(b=>b.log||[]).filter(e=>/合成レーザーを照射/.test(e.text)).length};};
 const one=sortie(register(),1),c=craft().p.composite,hit=go(one);assert.equal(hit.beams.length,1);assert.equal(hit.said,1);const b=hit.beams[0];assert.equal(b.n,1);assert.ok(C.len(C.sub(b.end,b.pos))<c.rangeM+3500*.3);assert.ok(one.s.hyperE<.01*C.hyperChargeNeedJ(one.s.drive.p,0,true),`the drive is empty: ${one.s.hyperE}`)/* 2026-12-30 (expectation changed; docs/hyper-charge-weight-2026-12-30.md): was 0; a full charge is no longer more than the craft's tank, so its spare power begins to fill the drive again at once */;assert.ok(one.s.dmg>c.burnTT*.5,`${one.s.dmg} of ${c.burnTT}`);
 const bare=go(sortie(register(true),1));assert.equal(bare.beams.length,0);assert.ok(hit.guns<bare.guns-.2,`guns left: ${hit.guns} with it, ${bare.guns} without`);
});

test('the prototype is one of a kind: no carrier of the Alliance has it by itself, and the others keep their roles; it can be chosen, and flies as a bomber',()=>{
 const key=R.exampleCraftKeys.blade_wing,role=e=>R.CRAFT[R.exampleCraftKeys[e]].role;assert.ok(R.CRAFT[key].example&&R.CRAFT[key].faction==='rebel');assert.ok(!R.factionCraftMix('rebel').includes(key));assert.equal(role('blade_wing'),'bomber');assert.equal(role('a_sf_01_b_wing'),'bomber');assert.equal(role('x_wing_remodel'),'fighter');
 const d=R.normalizeFactionDef({id:'u_b6',name:'B6',base:'rebel',craft:[key]});assert.deepEqual(plain(d.craft),[key]);
});

test('a wing sent out from its carrier lays its nose on the ship and burns on its first run, though it comes to the start of the run from astern',()=>{
 const designs=['dreadnaught','munificent'].map(k=>plain(D.designs[k])),w=R.createWorld({mode:'test',sensors:false,region:'kuat',seed:13,designs,sides:['rebel','cis'].map(faction=>({faction,ai:false})),fleets:[[{design:'dreadnaught',air:[{craft:R.exampleCraftKeys.blade_wing,n:4,wingNo:1}]}],[{design:'munificent',air:[]}]]});
 const home=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1),wing=[...w.wings.values()][0],s=w.squads.get([...wing.squads][0]);home.pos=[-60000,0,0];t.sys=home.sys;w.groups.get(t.group).sys=home.sys;t.pos=[0,0,0];t.yaw=0;t.velocity=[0,0,0];for(const u of [home,t]){u.warp=u.jump=null;R.orderUnit(w,u.id,{type:'hold'});u.order.fire=false;u.order.autoPointDefense=false;}
 R.orderWing(w,wing.id,{type:'strike',target:t.id});s.state='out';s.ops=null;s.n=s.n0;s.slots=[...Array(s.n0).keys()];s.t=0;s.pos=[-40000,3000,0];s.h=[1,0,0];s.vel=[2500,0,0];s.launched=w.time;wing.phase='go';let runs=0,last='',n=0;const seen=new Set();
 for(let i=0;i<4*160&&runs<2;i++){t.order.fire=false;t.order.autoPointDefense=false;R.tick(w,.25);if(wing.phase==='run'&&last!=='run')runs++;last=wing.phase;for(const b of w.craftBeams||[])if(!seen.has(b)){seen.add(b);n+=b.n;}}
 assert.ok(runs>=1);/* 2026-12-27 it turns onto the ship sooner now and its second run may begin within the 160 s; the loop stops there, so the beams counted are those of the first */assert.ok(s.n0>1);assert.equal(n,s.n0,'each craft once');
});

test('in the computed battle it glows, burns for its time along its nose, spends the drive, and holds its other guns',()=>{
 const a=plain(craft().p),design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'prepared.json.gz')))).profile,u=C.fleetUnit(1,'blade',a,0);
 const t=C.fleetUnit(2,'munificent',design('munificent'),1);Object.assign(u,{pos:[3000,0,0],yaw:Math.PI,velocity:[-400,0,0],att:{f:[-1,0,0],u:[0,1,0]},hyperE:C.hyperUnitNeedJ(u),order:{type:'attack',target:2}});Object.assign(t,{pos:[0,0,0],yaw:0,velocity:[0,0,0]});const inc={direct:0,sf:0},seen=[];let spent=0;
 assert.ok(C.compositeReady(u));for(let i=0;i<40;i++){const s=C.compositeStep(u,.25,{unit:id=>id===2?t:null,inc:()=>null,damage:1});if(!s){if(seen.length)break;continue;}seen.push(s.mode);if(s.mode==='burn')spent+=s.energyTT;}
 const c=a.composite;assert.equal(seen.filter(m=>m==='burn').length,c.packets);assert.equal(seen.filter(m=>m==='warm').length,Math.ceil(c.warmS/.25)-1);rel(spent,c.burnTT,1e-9);assert.equal(u.hyperE,0);assert.ok(!C.compositeReady(u));
 // While it only glows it can be called off, at no cost: another order, or a target that is gone; and it does not begin through a ship of its own side.
 const again=()=>Object.assign(u,{comp:undefined,hyperE:C.hyperUnitNeedJ(u),order:{type:'attack',target:2}}),o={unit:id=>id===2?t:null,inc:()=>null,damage:1};again();assert.equal(C.compositeStep(u,.25,o).mode,'warm');u.order={type:'hold'};assert.equal(C.compositeStep(u,.25,o),null);assert.ok(C.compositeReady(u));
 again();C.compositeStep(u,.25,o);t.dead=true;assert.equal(C.compositeStep(u,.25,o),null);assert.ok(C.compositeReady(u));t.dead=false;again();assert.equal(C.compositeStep(u,.25,{...o,blocked:()=>true}),null);assert.ok(C.compositeReady(C.fleetUnit(3,'blade',a,0)),'it starts charged');
});

// ---- what is drawn ----
test('the beams of craft that fly themselves are drawn in both battles, from the craft to the hull, and go out',()=>{
 const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j);},y=vm.createContext({C,Math,Number,assert});
 vm.runInContext(`const trial={t:0,P:[0,0,0],craftBeams:[],battle:{E:null}},SPACE_RULES={step:.25},heard=[],R={CRAFT:{bw:{composite:given_}}};const tv={add:(a,b,k=1)=>C.add(a,C.mul(b,k)),sub:C.sub,norm:C.norm,len:C.len,cross:C.cross,scale:C.mul,dot:C.dot},trialApply=(M,v)=>[0,1,2].map(i=>M[0][i]*v[0]+M[1][i]*v[1]+M[2][i]*v[2]),trialFrame=(h,u)=>[h,u,C.cross(h,u)],spaceWorld=u=>u.pos,spaceRotU=(E,u)=>u.R,craftBoltHullHit=(u,a,b)=>C.add(a,C.mul(C.sub(b,a),.5)),sndAt=(...a)=>heard.push(a),sndPick=a=>a;`.replace('given_','C_'),Object.assign(y,{C_:plain(craft().p.composite)}));
 vm.runInContext(cut('function compositeBars(','function trialCompositeBars(')+cut('function compositeBeamAdd(','function trialBeamBars(')+cut('function compositeShotFx(','function swShotFx(')+cut('function voyCompositeFx(','function voyCraftFire('),y);
 vm.runInContext(`const ship={id:9,pos:[3000,0,0],p:{len:800}},me={id:1,pos:[0,0,0],R:[[1,0,0],[0,1,0],[0,0,1]],p:{composite:C_}},by=new Map([[1,me],[9,ship]]),tick=dt=>{compositeBeamsStep(dt);/* by the picture's time: a battle that is only watched has no trial time */return compositeBeamBars().length;};
  // the computed battle: an event a step
  compositeShotFx({from:1,mode:'warm'},by);const warm=tick(.1);compositeShotFx({from:1,mode:'burn',to:[9]},by);assert.equal(trial.craftBeams.length,1);const lit=tick(.1);assert.ok(lit>warm&&warm>0);assert.equal(heard.length,1);tick(.4);tick(.1);assert.equal(trial.craftBeams.length,0,'it goes out');
  // the menu's battle: a record of a whole burn
  const list=[0,1,2].map(i=>({cid:i,pos:[0,i*30,0],h:[1,0,0],up:[0,1,0],alive:true,f:5})),cf={f:5,beamT:0,sq:new Map([[4,{list}]])},w={craftBeams:[{sys:0,t:1,sq:4,to:9,n:3},{sys:1,t:1,sq:4,to:9,n:3}],squads:new Map([[4,{id:4,craft:'bw'}]]),units:by};
  voyCompositeFx({},w,0,cf);assert.equal(trial.craftBeams.length,3);voyCompositeFx({},w,0,cf);assert.equal(trial.craftBeams.length,3,'once');for(let i=0;i<12;i++)tick(.1);const burn=tick(.1);assert.ok(burn>30);list[0].alive=false;assert.ok(tick(.01)<burn,'one that is lost goes out');for(let i=0;i<20;i++)tick(.1);assert.equal(trial.craftBeams.length,0);`,y);
});

test('every new text reads in English',()=>{
 const z=vm.createContext({console,navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),z,{filename:f});const I=z.KSI18n,ok=s=>{const o=I.t(s);assert.doesNotMatch(o,/[぀-ヿ㐀-鿿]/,s+' => '+o);};
 const i=app.indexOf('function mergeEditor('),j=app.indexOf('function fireEditorHTML(',i),k=app.indexOf('const gunYieldText='),l=app.indexOf('function craftLaserSummary(',k),y=vm.createContext({C,esc:String,num:(v,d=0)=>v.toLocaleString('en-US',{maximumFractionDigits:d}),fireSwitch:(a,rows,b,name)=>`<i>${name}</i>`+rows.map(r=>`<i>${r[1]}</i>`).join('')});
 vm.runInContext('let ship,S;'+app.slice(k,l)+app.slice(i,j),y);
 const own=()=>C.deserialize(plain(craft().j)),one=own();{let n=0;for(const f of one.fits)if(f.fire?.merge&&n++)delete f.fire.merge;}const apart=own();{const f=apart.fits.find(f=>f.fire?.merge&&!(f.ionBoxM3>0));f.frameForward=[0,0,1];f.fire={...f.fire,mode:'beam'};}
 for(const [q,S] of [[craft().s,craft().S],[craft(unmarked).s,craft(unmarked).S],[one,craft().S],[apart,craft().S],[craft().s,{jumpChargeJ:0}]]){y.a=[q,S,q.fits.find(f=>f.k==='claser')];for(const t of vm.runInContext('ship=a[0];S=a[1];mergeEditor(a[2],a[2].fire||{})',y).split(/<[^>]*>/))if(t.trim())ok(t.trim());}
 for(const t of ['合成レーザーがハイパードライブの電力を使い切りました。充電し直すまで、ジャンプと次の照射はできません。','ハイパードライブの電力がないため、合成レーザーを撃てません。','合成レーザーは今は撃てません。','照射中','溜めています','ハイパードライブの電力がありません（充電 40%）','射撃可 · 2.1 GT · 1 回分','砲の向きがそろっていないため撃てません。','ブレードウィング'])ok(t);
});
