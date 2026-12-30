'use strict';
/* 2026-12-30 (user「HAGの射程は短すぎるのでは、このサイズのレールガンならもっと飛ばせるはずでは？」; docs/railgun-reach-2026-12-30.md): a gun whose mount looks up far enough throws with any charge from a weak one to its full one, over a round world and through its air. */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x=vm.createContext({console,structuredClone,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
const {C,G}=vm.runInContext('({C:Core,G:Ground})',x),RAD=Math.PI/180,rel=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e*Math.max(1e-30,Math.abs(b)),`${a} != ${b}`);
const gun=(boreM,barrelM,fire)=>({k:'claser',a:2,boreM,barrelM,fire}),shell=f=>{const r=C.fitSpec(f).gunRule;return {kg:r.rail.slugKg,bore:r.boreM,mps:r.rail.mps};},HAG=gun(.75,14.5,{mode:'rail'}),HAGM=gun(.36,7.2,{mode:'rail'});

test('without air a shell flies as the round world\'s pull alone has it; slow and near, as v² sin 2a / g',()=>{
 const q={kg:100,bore:.3},no={air:false};rel(C.shellFly(q,300,45*RAD,no).D,300**2/C.CRAFT_SHELL.g,.005);rel(C.shellFly(q,300,45*RAD,no).v,300,.002);
 // Kepler: the range over a sphere at 45° for v² = k·gR is 2R·atan(k/(2−k)).
 for(const v of [3000,5311]){const R=C.SHELL_AIR.radius,k=v*v/(C.CRAFT_SHELL.g*R);rel(C.shellFly(q,v,45*RAD,no).D,2*R*Math.atan(k/(2-k)),.01);}
 assert.equal(C.shellFly(q,12000,60*RAD,no),null,'faster than it can fall back');const all=C.shellReach(q,7800,{radius:1.7e6,g0:1.6,air:false});assert.ok(all.all&&Math.abs(all.D-Math.PI*1.7e6)<1,'on a small body everywhere');
});

test('the air takes less of a larger shell; the air is the one the ships fly in',()=>{
 const far=f=>{const q=shell(f);return C.shellReach(q,q.mps).D;};assert.ok(far(HAG)>1.8e6&&far(HAG)<2.1e6,far(HAG));assert.ok(far(HAGM)>1.05e6&&far(HAGM)<1.3e6,far(HAGM));assert.ok(C.shellReach({kg:215,bore:.36},5311,{air:false}).D>3.5e6);
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),air=/const AIR=Object\.freeze\(\{rho0:([\d.e-]+),scaleM:(\d+),topM:([\de]+)/.exec(src);rel(+air[1]*1000,C.SHELL_AIR.rho0,1e-6);assert.equal(+air[2],C.SHELL_AIR.scaleM);assert.equal(+air[3],C.SHELL_AIR.topM);
});

test('the charge goes by the distance, from a few hundredths to all of it, high where it can be; near and far places are hit alike',()=>{
 const q=shell(HAG),least=q.mps*C.SHELL_AIR.railSlow;let was=0;for(const D of [2e3,5e3,2e4,1e5,3e5,1e6,1.9e6]){const p=C.shellLay(q,q.mps,least,D);assert.ok(p,D);rel(C.shellFly(q,p.v,p.el).D,D,.005);assert.ok(p.s>was&&p.s<=1);was=p.s;if(D<1.5e6)rel(p.el,65*RAD,1e-6);assert.ok(C.shellCharge(q.mps,p.s).e<=1);}
 assert.equal(C.shellLay(q,q.mps,least,2.2e6),null);assert.equal(C.shellLay(q,q.mps,least,500),null);
 // A place that stands higher, and a mount that looks up 30° at the most.
 const up=C.shellLay(q,q.mps,least,8000,{h1:600});rel(C.shellFly(q,up.v,up.el,null,0,600).D,8000,.005);const low=C.shellLay(q,q.mps,least,3e5,{top:30*RAD});assert.ok(low.el<=30*RAD+1e-9);rel(C.shellFly(q,low.v,low.el).D,3e5,.005);
});

test('it goes by the mount and not by the design: whichever gun looks up 60° throws with all it has, any other does not',()=>{
 for(const f of [HAG,HAGM,gun(.2,6,{mode:'rail'})]){const t=C.shellThrow(f,65),q=shell(f);assert.equal(t.mps,q.mps);assert.ok(t.lob.rangeM>5e5&&t.lob.nearM<4000);assert.equal(C.shellThrow(f,59),null);}
 assert.equal(C.shellThrow({...HAG,fire:{mode:'howitzer'}},80),null,'it has a rule of its own');
});

test('in the ground battle the shells of HAG and HAG-M come down with what the way leaves them, and the warhead does all it can',()=>{
 for(const k of ['dv_hag','dv_hag_m']){const w=G.vehicleProfile(k).weapons.find(w=>w.lob),p=G.lobWay(w,8000);assert.ok(p.v<.12*w.mps&&p.hit<p.v&&p.fall>=p.th-.01);assert.equal(G.lobWay(w,8000),p,'worked out once');assert.ok(G.lobWay(w,9e5),'far beyond the field');}
 assert.ok(C.shellStrike(100,99,.1)>.989);rel(C.shellStrike(100,0,.5),.25);assert.equal(C.shellStrike(100,40,1),1);
});

test('in the trial a shell thrown high comes down where it was aimed, through the air',async()=>{
 const flight=trialOf(root),K=flight.C,w=smallWalker(K);for(const id of w.low)w.s.fits.find(f=>f.id===id).fire={mode:'rail',everyS:3,shell:'proton',together:true,rounds:60};for(const id of w.chin)w.part(id).motion.up=70;settled(K,w.s);const t=await flight.start(w.s,{propulsion:{massKg:9e4}});
 for(const way of [[1,-.0006,0],[1,-.0004,0]]){flight.look(way);t.fire=false;flight.step(8);let from=null,last=null,v=0;t.fire=true;flight.step(150,{dt:1/60,each:()=>{const b=t.bolts.find(b=>b.lob);if(!b)return;if(!from){from={at:[...b.pos],aim:K.add(t.P,t.aim.point)};v=K.len(b.vel);}last={at:[...b.pos],v:K.len(b.vel)};t.fire=false;}});
  const far=K.len(K.sub(from.aim,from.at)),miss=K.len(K.sub(last.at,from.aim));assert.ok(far>2000&&miss<.05*far+20,`${miss} m from the place, ${far} m off, ${v} m/s`);}flight.stop();
});

test('the design screen tells both reaches, in Japanese and in English',()=>{
 const y=vm.createContext({console,navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),y,{filename:f});for(const s of ['地上で山なりに撃つと','まっすぐ 12.3 km','1.21 km〜1,951 km（砲座が60度以上まで上がる場合）'])assert.doesNotMatch(y.KSI18n.t(s),/[぀-ヿ㐀-鿿]/,s);
});
