'use strict';
// 2026-12-27 (user「3両では無くてもいい」「地上部隊の編成に入ってる場合、そのように地上車両を展開して使用することができるという感じにして」): docs/hatch-guns-2026-12-27.md. Every vehicle type in the ship's ground forces can be put in a hatch or
// under a footing where its outline fits, by its design whatever it goes on, in any number that is aboard and has room; what can't says why.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const X=Object.keys(R.CRAFT).find(k=>/^T-65B/.test(R.CRAFT[k].name));
function world(ship,faction,ground,foe=[]){
 const d=J(data.designs[ship]),e=J(data.designs.imperial);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction,ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air:[],ground}],[{design:'B',air:foe}]]});
 const u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;for(const q of w.squads.values())q.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],400000));for(const x of [u,t]){R.orderGroup(w,x.group,{type:'hold'});x.velocity=[0,0,0];}
 for(const g of w.wings.values())R.orderWing(w,g.id,{type:'standby'});return {w,u,t,F:[...w.squads.values()].filter(s=>s.home===t.id)};
}
const run=(w,s,f)=>{for(let t=0;t<s;t+=.25){f?.(t);R.tick(w,.25);}},of=(veh,faction)=>R.canonGround(Object.entries(veh).map(([type,count])=>({kind:'vehicle',type,count})),faction);

test('the standard regiments\' tanks stand in the hatches by their designs, on repulsors and wheels too, and fire from there',()=>{
 for(const [ship,faction,key,tpl] of [['venator','republic','tx130'],['providence','cis','aat'],['imperial','empire','atat',R.STORM_REGIMENT/* 2026-12-28 the regiment of a load with AT-ATs; the standard one is the Army's (docs/army-main-force-2026-12-28.md) */],['imperial','empire','dv_scythe_havr']]){
  const {w,u,F}=world(ship,faction,[R.makeRegiment(faction,'第1連隊',tpl)],[{craft:X,n:12,wingNo:1}]),k=R.hatchKinds(u).find(k=>k.key===key);assert.ok(k?.aboard>0&&k.can,`${ship} ${key}`);
  const o=R.hatchOpenings(u,key).filter(o=>o.room&&!o.foot).pop();assert.ok(o,`${key} has a place in ${ship}`);const r=R.orderHatch(w,u.id,o.m,key,2);assert.equal(r.ok,true);assert.equal(r.n,Math.min(2,k.aboard));run(w,r.t+1);assert.equal(u.hatchGuns[0].n,r.n);
  const b=C.hatchBay(R.builtMouths(u)[o.m]),down=ship==='imperial'?(key==='atat'?-180:-60/* a tank's gun goes down less than a walker's */):0,s=F[0];let shots=0;run(w,20,()=>{s.state='out';s.ops=null;s.ind=null;s.vel=[0,0,0];s.pos=C.add(u.pos,R.shipToWorld(u,C.add(b.p,C.add(C.mul(b.n,500),[0,down,0]))));if(u.hatchGuns?.[0]?.shot)shots++;});assert.ok(shots>10,`${key} fires from ${ship}: ${shots}`);
 }
 assert.equal(R.groundHooks.design('tx130').ref,'tx_130');assert.equal(R.groundHooks.design('juggernaut').ref,'havw_a6');assert.equal(R.groundHooks.design('speeder'),null,'no design, no place');
});

test('any number: one, two, more later, fewer again; never more than there is room for or aboard, and the rest go elsewhere',()=>{
 const {w,u}=world('venator','republic',of({spha:7,tx130:2},'republic')),at=R.hatchOpenings(u,'spha').filter(o=>o.room),foot=at.find(o=>o.foot),set=(m,n,k='spha')=>{const r=R.orderHatch(w,u.id,m,k,n);if(r.ok)run(w,r.t+1);return r;};assert.equal(at.length,3);assert.ok(at.every(o=>o.room===3));
 for(const n of [1,2,3,1])assert.equal(set(foot.m,n).n,n);const g=()=>Object.fromEntries((u.hatchGuns||[]).map(e=>[e.m,e.n]));assert.deepEqual(g(),{[foot.m]:1});
 const [a,b]=at.filter(o=>!o.foot);assert.equal(set(a.m,9).n,3);assert.equal(set(b.m,9).n,3);assert.deepEqual(g(),{[a.m]:3,[b.m]:3,[foot.m]:1});assert.equal(R.orderHatch(w,u.id,foot.m,'spha',2).n,1,'seven aboard');assert.equal(R.orderHatch(w,u.id,foot.m,'spha',0).ok,true);
});

test('the card lists every type of the ground forces, takes the place and the number, and says why one can\'t stand anywhere; both languages',()=>{
 const src=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=src.indexOf(a);assert.ok(i>=0,a);return src.slice(i,src.indexOf(b,i));},{w,u}=world('venator','republic',of({spha:5,tx130:4,speeder:2,juggernaut:1},'republic')),voy={w},cx=vm.createContext({console,navigator:{language:'en-US'},Core:C,C,R,Math,voy,esc:v=>String(v)});
 for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx);vm.runInContext(cut('const HATCH_HOLD','function voyFoeCard(')+';this.html=voyHatchHTML;this.press=hatchPress;',cx);
 const show=()=>{const h=cx.html(u);for(const x of h.split(/<[^>]*>/).map(v=>v.trim()).filter(v=>v&&v!=='·'))assert.doesNotMatch(cx.KSI18n.t(x),/[\u3040-\u30ff\u3400-\u9fff]/,x);return h;},foot=R.hatchOpenings(u,'spha').find(o=>o.foot).m;
 let h=show();for(const n of ['編成に 5 両','編成に 4 両','編成に 2 両','編成に 1 両','撃てる砲の設計がありません','逆さの足場に配置できるのは、脚のある地上兵器だけです'])assert.ok(h.includes(n),n);assert.ok(h.includes(`data-vhatch="${u.id}:${foot}:3:0:spha"`));
 cx.press('count',`${u.id}:${foot}:spha:2`);h=show();assert.ok(h.includes(`data-vhatch="${u.id}:${foot}:2:0:spha"`));cx.press('place',`${u.id}:3:spha`);h=show();assert.ok(h.includes(`data-vhatch="${u.id}:3:3:0:spha"`),'another place, its own number');
 const r=R.orderHatch(w,u.id,foot,'spha',2);assert.match(show(),/展開中/);run(w,r.t+1);h=show();assert.match(h,/ハッチに 2 両/);cx.press('count',`${u.id}:${foot}::3`);h=show();assert.ok(h.includes(`data-vhatch="${u.id}:${foot}:3:0:spha"`)&&h.includes('3 両に変える'));
 cx.press('count',`${u.id}:3:vd:a:2`);assert.equal(voy.hatchPick[`${u.id}|vd:a`].n,2,'a key with a colon in it');
});
