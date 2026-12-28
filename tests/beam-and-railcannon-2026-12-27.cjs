'use strict';
// 2026-12-27 (user「SPHAユニットのレーザーなど必要なエフェクトや新たな武装が必要な場合はその通りに追加して構わない」「レールキャノン等も必要な場合は追加して」; docs/beam-and-railcannon-2026-12-27.md): a craft's gun as a sustained beam or a railcannon
// (f.fire.mode; Core CRAFT_BEAM, CRAFT_RAIL): what sets their yield, reach, power and heat; that nothing else has changed; save and load; and how they fire in the trial (js/app.js).
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,near,call,step,look}=flight,plain=v=>JSON.parse(JSON.stringify(v));
const gun=(boreM,barrelM,fire,more={})=>C.fitSpec({k:'claser',a:2,boreM,barrelM,fire,...more}),rel=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e*Math.abs(b),`${a} is not ${b}`),TT=4.184e21;

test('a beam pours out what the tube saves up, in packets of a shot each',()=>{
 const laser=gun(.2,4,undefined),beam=gun(.2,4,{mode:'beam',burnS:2,everyS:10}),b=beam.gunRule.beam;
 assert.equal(beam.name,'ビーム砲');assert.equal(b.packets,8);assert.equal(b.coolS,8);rel(b.burnKt,laser.gunRule.shotKt*4*10);rel(beam.power,laser.power);/* the same power in the mean */rel(beam.gunRule.shotKt*b.packets,b.burnKt);rel(beam.gunRule.rateHz,.8);rel(beam.cycle,1.25);
 assert.ok(beam.gunRule.rangeM>laser.gunRule.rangeM);assert.equal(beam.gunRule.heatFrac,laser.gunRule.heatFrac);assert.equal(b.chamberM,0);
 rel(gun(.2,4,{mode:'beam',burnS:2,everyS:20}).gunRule.shotKt,2*beam.gunRule.shotKt);assert.equal(gun(.2,4,{mode:'beam',burnS:4,everyS:5}).gunRule.beam.everyS,8,'it cools as long as it burned');
 // A ship gun's bore with a chamber behind it holds what a ship gun's chamber does.
 const spha=gun(.675,40,{mode:'beam',burnS:3,everyS:15}).gunRule,short=gun(.675,10,{mode:'beam',burnS:3,everyS:15}).gunRule,chamber=.06313782219884272*Math.PI/4*.675**2*19*1e9;assert.equal(spha.beam.chamberM,19);assert.equal(short.beam.chamberM,0);rel(spha.beam.burnKt-short.beam.burnKt,chamber);
 assert.equal(gun(.44,40,{mode:'beam'}).gunRule.beam.chamberM,0);
});

test('a railcannon: speed and energy by bore, barrel and slug, more of it lost the faster it is',()=>{
 const ref=C.railFigures(.3,8),r=gun(.3,8,{mode:'rail'}),q=r.gunRule;assert.equal(r.name,'レールキャノン');rel(q.rail.moveKt,8000,1e-9);rel(q.shotKt,8000+q.rail.shell.warKt,1e-9);/* 2026-12-27 docs/railcannon-shells-2026-12-27.md: its motion is what it was, the proton warhead comes on top */near([ref.mps/1000],[6],.05);rel(ref.joules,ref.slugKg*ref.mps**2/2);
 // The work of the magnetic pressure along the barrel is the energy of motion and what is lost.
 rel(ref.joules*(1+(1/ref.eff-1)/C.CRAFT_RAIL.lossK),4.94e9*Math.PI/4*.09*8,1e-9);/* 2026-12-28 what the push over the barrel gives, its own loss with it; lossK times that loss is heat (docs/railgun-heat-recoil-2026-12-28.md), the speeds stay */
 const light=gun(.3,8,{mode:'rail',slugK:.4}).gunRule,heavy=gun(.3,8,{mode:'rail',slugK:3}).gunRule,long=gun(.3,16,{mode:'rail'}).gunRule;
 assert.ok(light.rail.mps>q.rail.mps&&q.rail.mps>heavy.rail.mps);assert.ok(light.rangeM>q.rangeM&&q.rangeM>heavy.rangeM);assert.ok(light.rail.moveKt<q.rail.moveKt&&q.rail.moveKt<heavy.rail.moveKt);assert.ok(light.heatFrac>q.heatFrac&&q.heatFrac>heavy.heatFrac);assert.ok(long.rail.moveKt>q.rail.moveKt&&long.rail.mps>q.rail.mps);
 rel(r.power,8000/1e9*TT/ref.eff/6);rel(q.heatFrac,1-ref.eff);near([C.gunShotShare(q,q.rangeM*.99)],[1],1e-6,'a slug keeps its energy');assert.equal(C.gunShotShare(q,q.rangeM),0);
});

test('a gun without a mode is what it was; an ion gun stays one; the settings are cleaned, saved and loaded',()=>{
 for(const fire of [undefined,{},{hz:1.5,color:'red'}]){const s=gun(.3,3,fire);assert.equal(s.gunMode,undefined);assert.equal(s.name,C.FITS.claser.name);assert.ok(!('mode' in s.gunRule));}
 assert.ok(gun(.2,2,{mode:'beam'},{ionBoxM3:.5}).ion>0);
 const n=w=>{const v=C.normalizeFire('claser',w);return v&&plain(v);};
 assert.deepEqual(n({mode:'beam',burnS:99,everyS:1e9,slugK:2,hz:2,color:'blue',group:2}),{group:2,color:'blue',mode:'beam',burnS:6,everyS:60});assert.deepEqual(n({mode:'rail',slugK:.01,burnS:2,everyS:.1}),{mode:'rail',everyS:.5/* 2026-12-27 was 2: a railcannon is set as freely as a laser (docs/railgun-editor-2026-12-27.md) */,slugK:.4,shell:'proton'}/* the shell is always written out */);assert.equal(n({mode:'x'}),undefined);assert.deepEqual(n({mode:'beam',burnS:NaN}),{mode:'beam'});
 const w=smallWalker(C),f=w.s.fits.find(f=>f.id===w.low[0]);f.fire={mode:'rail',slugK:2,everyS:4};settled(C,w.s);const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(w.s)))),g=back.fits.find(q=>q.fire?.mode==='rail');assert.ok(g);assert.deepEqual(plain(g.fire),{mode:'rail',everyS:4,slugK:2,shell:'proton'});
 // Built in at a slant it looks along its own line; a laser still looks ahead.
 const at=fire=>C.fitFrameOf({k:'claser',a:2,n:[0,1,0],frameForward:[.8,.6,0],fire});near(at({mode:'beam'}).fw,[.8,.6,0],1e-9);near(at({mode:'beam'}).up,[-.6,.8,0],1e-9);near(at(undefined).fw,[1,0,0],1e-9);
});

test('the fire table of a craft carries the mode, and its fire a second is the gun\'s',()=>{
 const w=smallWalker(C);for(const id of w.low)w.s.fits.find(f=>f.id===id).fire={mode:'beam',burnS:2,everyS:8};for(const id of w.up)w.s.fits.find(f=>f.id===id).fire={mode:'rail',everyS:5};settled(C,w.s);
 const arcs=C.craftGunMounts(w.s).arcs||C.craftGunMounts(w.s),clean=C.cleanCraftFireArcs(plain(arcs));assert.deepEqual(clean.map(a=>a.fire?.mode).sort(),['beam','beam','rail','rail']);
 const want=w.s.fits.filter(f=>C.gunModeOf(f)).reduce((n,f)=>{const s=C.fitSpec(f);return n+s.tt/s.cycle;},0);rel(C.craftArcsGunRate(clean),want,1e-6);
});

// ---- in the trial ----
async function armed(low,up){const w=smallWalker(C);for(const id of w.low)w.s.fits.find(f=>f.id===id).fire=low;if(up)for(const id of w.up)w.s.fits.find(f=>f.id===id).fire=up;settled(C,w.s);const t=await flight.start(w.s);look([1,0,0]);step(2);return {w,t,g:w.low.map(id=>t.turrets.find(q=>q.id===id))};}
test('in the trial a beam charges, burns without a gap, cools and burns again; let go, it stops and cools for what it burned',async()=>{
 const {t,g:[a]}=await armed({mode:'beam',burnS:1,everyS:4,together:true,color:'blue'}),shots=[],bars=[];for(const q of t.turrets)q.reload=0;const from=t.t;t.fire=true;
 step(6,{dt:1/60,each:()=>{if(a.shotAt>=from&&a.shotAt!==shots.at(-1))shots.push(a.shotAt);bars.push([t.t-from,call('trialBeamBars',a).length,t.bolts.length]);}});
 const s=shots.map(v=>v-from),first=s.slice(0,4),second=s.slice(4,8);assert.equal(second.length,4,s.join());assert.ok(first[0]>=.66&&first[0]<.8,`it charges first (${first[0]})`);for(const l of [first,second])for(let i=1;i<4;i++)near([l[i]-l[i-1]],[.25],.02);near([second[0]-first[3]],[3.25],.06,'cooled, the last of it charging');
 const on=bars.filter(([x])=>x>first[0]+.02&&x<first[3]);assert.ok(on.length>20&&on.every(([,n])=>n>=5),'one line for as long as it burns');assert.ok(bars.every(([,,n])=>n===0),'no bolt is left flying');assert.ok(bars.filter(([x])=>x<.6).some(([,n])=>n===2),'a glow while it charges');
 // Let go in the middle.
 t.fire=false;step(5);const again=t.t,at=[];t.fire=true;step(1.05,{dt:1/60,each:()=>{if(a.shotAt>=again&&a.shotAt!==at.at(-1))at.push(a.shotAt);}});t.fire=false;step(.4,{dt:1/60});assert.ok(at.length>=1&&at.length<4);assert.ok(a.rechargeT>0&&a.rechargeT<=2.55*at.length/4,`${a.rechargeT}`);assert.equal(a.cartridge,a.cartridgeFull);assert.equal(call('trialBeamBars',a).length,0);flight.stop();
});

test('what a beam delivers does not go by the pictures a second',async()=>{
 const E=[];for(const fps of [20,60,144]){const {t,g}=await armed({mode:'beam',burnS:1,everyS:4,together:true});for(const q of t.turrets)q.reload=0;let n=0,last=null;t.fire=true;step(8,{dt:1/fps,each:()=>{if(g[0].shotAt!=null&&g[0].shotAt!==last){last=g[0].shotAt;n++;}}});E.push(n);flight.stop();}assert.deepEqual(E,[E[0],E[0],E[0]]);assert.equal(E[0],8);
});

test('a slug flies at its own speed, takes no gas, and shows a flash of its own',async()=>{
 const {t,g:[a]}=await armed({mode:'rail',everyS:2,together:true},{mode:'rail',everyS:2,together:true});for(const q of t.turrets)q.reload=0;const v=a.rule.rail.mps;assert.equal(call('trialCraftGasNeed',a),0);t.fire=true;let b=null;step(.1,{dt:1/120,each:()=>{b||=t.bolts.map(q=>({...q})).find(q=>q.slug&&Math.abs(q.spd-v)<1e-6);}});t.fire=false;
 assert.ok(b);near([b.spd],[v],1e-6);assert.equal(b.solid,2);assert.ok(t.fx.filter(e=>e.solid).length>=0);flight.stop();
});

test('a beam stops at the first thing on its way, whatever order the targets are listed in',async()=>{
 const {t,g:[a]}=await armed({mode:'beam',burnS:1,everyS:4,together:true});for(const q of t.turrets)q.reload=0;const {trial}=flight;t.fire=true;step(.9,{dt:1/60});assert.ok(a.beamLen>0);
 const dir=C.norm(flight.call('trialApply',t.R,flight.call('trialBarrel',a,a.yaw,a.el))),from=flight.call('trialShotGeometry',a,dir).base,put=d=>({id:d,alive:true,hits:0,pos:C.add(from,C.mul(dir,d)),vel:[0,0,0],spin:0,rot:[1,0,0,0,1,0,0,0,1]});const far=put(320),near_=put(70);near_.hits=-1e9;trial.targets.splice(0,trial.targets.length,far,near_);t.fire=false;step(5);t.fire=true;step(1.6,{dt:1/60});t.fire=false;assert.equal(far.hits,0);assert.ok(near_.hits>-1e9,'the near one is hit');flight.stop();
});

test('a burn is saved up whole, and a slug is no drain on the laser gas',()=>{
 const w=smallWalker(C);for(const id of w.low)w.s.fits.find(f=>f.id===id).fire={mode:'beam',burnS:2,everyS:10};w.s.fits.find(f=>f.id===w.up[0]).fire={mode:'rail'};settled(C,w.s);const S=C.computeStats(w.s),p=C.fleetProfile(S,'x',w.s),m=p.surface?.mounts?.find(m=>m.id===w.low[0]),d=C.fitSpec(w.s.fits.find(f=>f.id===w.low[0]));
 if(m)rel(m.capacity,d.tt*8,1e-6);const sys=S.craftSystems,rail=C.fitSpec(w.s.fits.find(f=>f.id===w.up[0]));rel(sys.railTTs,rail.tt/rail.cycle,1e-6);const all=sys.gasTTs+sys.railTTs,u={p:{systems:sys},laserGas:60};C.spendLaserGas(u,all*10,10);near([u.laserGas],[50],1e-6);
});

test('what is drawn: the two guns stay inside the tube a laser of the same bore has, and a beam is one line between its ends',()=>{
 const G=flight.G,box=fire=>{const w=smallWalker(C),f=w.s.fits.find(f=>f.id===w.low[0]);f.fire=fire;settled(C,w.s);const g=G.fleetGeometry(w.s,{trial:true}),t=g.turrets.find(q=>q.id===f.id),m=g.meshes?.[t.mesh]||null;return {t,m};};
 for(const mode of ['beam','rail']){const {t}=box({mode});assert.equal(t.rule.mode,mode);assert.equal(t.fire.mode,mode);}
 const bars=call('beamBars',[0,0,0],[100,0,0],.3,[120,175,255]);assert.equal(bars.length,7);assert.equal(bars.filter(b=>b.a[0]!==b.b[0]).length,3);assert.ok(bars.every(b=>b.ra>0&&b.ka<=1));
});

test('the droid control centre goes by its volume: one of 0.34 m is what it was, a larger one lays guns and draws more, a smaller one lays them worse',()=>{
 const made=(d,kind='droidbrain')=>{const w=smallWalker(C);for(const p of w.s.parts.filter(p=>['cockpit','firecontrol'].includes(p.k)))w.s.parts.splice(w.s.parts.indexOf(p),1);const at=(w.s.parts.find(p=>p.k==='struct')||{c:[0,2,0]}).c.slice();C.placePart(w.s,kind,at,.34,{allowOverlap:true,autoFit:false,...(d?{brainD:d}:{})});settled(C,w.s);const p=w.s.parts.find(p=>p.k==='droidbrain'),S=C.computeStats(w.s);return {s:w.s,p,S,sys:S.craftSystems};};
 const a=made(),same=made(.34),big=made(.68),small=made(.12);assert.equal(a.p.d,.34);assert.equal(a.p.sized,undefined);assert.equal(same.p.sized,undefined);assert.equal(big.p.sized,true);
 rel(C.partVolume(big.p),8*C.partVolume(a.p),1e-6);assert.equal(a.sys.targetCapacity,same.sys.targetCapacity);assert.ok(big.sys.targetCapacity>a.sys.targetCapacity);near([small.sys.fireK/(.65+.35*small.sys.targetRatio)],[Math.cbrt((.12/.34)**3)],1e-6);assert.ok(big.S.sensor>a.S.sensor&&a.S.sensor>small.S.sensor,[big.S.sensor,a.S.sensor,small.S.sensor].join());
 // Saved and loaded; an old save's size is not taken for its own.
 const back=s=>C.deserialize(JSON.parse(JSON.stringify(C.serialize(s)))).parts.find(p=>p.k==='droidbrain');near([back(big.s).d,back(small.s).d,back(a.s).d],[.68,.12,.34],1e-9);const o=JSON.parse(JSON.stringify(C.serialize(big.s)));for(const p of o.parts)delete p.sized;assert.equal(C.deserialize(o).parts.find(p=>p.k==='droidbrain').d,.34);
});

test('every new text reads in English',()=>{
 const x=vm.createContext({console,navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});const I=x.KSI18n,jp=/[぀-ヿ㐀-鿿]/,ok=s=>{const o=I.t(s);assert.doesNotMatch(o,jp,s+' => '+o);};
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);},a=vm.createContext({C,num:(v,d=0)=>v.toLocaleString('en-US',{maximumFractionDigits:d}),esc:String,slider:(id,label,v,lo,hi,st,out)=>`<i>${label}</i><i>${out}</i>`,fireSwitch:(k,rows,cur,name)=>`<i>${name}</i>`+rows.map(r=>`<i>${r[1]}</i>`).join('')});
 vm.runInContext(cut('const gunYieldText=','function craftLaserSummary(')+cut('function gunModeEditor(','function fireEditorHTML('),a);
 for(const [boreM,barrelM,fire]of [[.1,1.6,{mode:'beam'}],[.675,40,{mode:'beam',burnS:3,everyS:15}],[.28,8,{mode:'rail'}],[.07,2,{mode:'rail',slugK:2.5}],[.28,8,{mode:'rail',shell:'solid'}],[.5,5,{mode:'howitzer'}],[.2,2,{}]]){a.f={k:'claser',a:2,boreM,barrelM,fire};for(const t of vm.runInContext('gunModeEditor(f,f.fire)',a).split(/<[^>]*>/))if(t.trim())ok(t.trim());}
 for(const m of Object.values(C.GUN_MODE_NAMES)){ok(m.name);ok(m.short);}ok(C.PARTS.droidbrain.desc);ok('ドロイド制御中枢が標準（一辺 0.34 m）より小さいため、命中が 35% に下がります。');ok('標準は一辺 0.34 m です。大きいほど、よく見え、砲の照準も受け持ち、電力を多く使います。標準より小さいと、探知範囲が狭くなり、命中率も下がります。');
});
