'use strict';
// 2026-12-28 (user「航空機も艦同様基本的に動き続ける形に」「発艦を待つのは停止ではなく艦隊の周りに並走、または停止してる場合は艦隊の周りを旋回しながら待つ形に」): docs/craft-keep-moving-2026-12-28.md. Craft with nothing to go for, or waiting for the
// others to come out, to form up or to land, fly round their fleet, or along with it while it is under way.
// Run: node --test tests/craft-keep-moving-2026-12-28.cjs
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const key=re=>Object.keys(R.CRAFT).find(k=>re.test(R.CRAFT[k].name)),TIE=key(/^TIE\/ln/),VULTURE=key(/^Vulture/),VWING=key(/V-wing/),V19=key(/^V-19/);
function world(ship,craft,n){
 const d=J(data.designs[ship]),e=J(data.designs.imperial);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air:Array.from({length:n},()=>({craft,n:12,wingNo:1}))}],[{design:'B',air:[]}]]});
 const U=[...w.units.values()],u=U.find(x=>x.side===0),t=U.find(x=>x.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,[400000,0,0]);for(const x of U)R.orderGroup(w,x.group,{type:'hold'});u.p={...u.p,airCtl:999};return {w,u,t,S:[...w.squads.values()].filter(s=>s.side===0)};
}
const V=s=>C.len(s.vel||[0,0,0]),fuel=s=>C.shipFuelGauge(s.drive).share,order=(w,o)=>{for(const g of w.wings.values())if(g.side===0)R.orderWing(w,g.id,o);},run=(w,T,f)=>{for(let i=0;i<T*4;i++){R.tick(w,.25);if(f?.()===true)return true;}return false;};

test('a patrol and an escort go round at an even pace, and last several times as long on a tank as they did',()=>{
 for(const [ship,craft] of [['providence',VULTURE],['venator',V19],['venator',VWING],['imperial',TIE]])for(const kind of ['cap','escort']){
  const {w,u,S}=world(ship,craft,1),s=S[0];order(w,kind==='cap'?{type:'cap',point:C.add(u.pos,[9000,1500,0])}:{type:'escort',target:u.id});assert.ok(run(w,60,()=>s.state==='out'&&!s.ops));run(w,60);
  let lo=1e9,hi=0;run(w,120,()=>{lo=Math.min(lo,V(s));hi=Math.max(hi,V(s));});const at=`${R.CRAFT[craft].name} ${kind}: ${lo.toFixed(0)}-${hi.toFixed(0)} m/s`;
  assert.ok(lo>150,at);assert.ok(hi<1.2*lo+(craft===VWING&&kind==='cap'?400:0)/* still coming on to its circle */,at);assert.equal(s.state,'out');assert.ok(fuel(s)>.5,`${at}: ${fuel(s).toFixed(2)} of the tank after 3 minutes (they were on their way home by then)`);}
});
test('beside a carrier under way they keep pace with it; when it sets off or stops they go over without a stand',()=>{
 for(const [ship,craft] of [['imperial',TIE],['venator',VWING]]){const {w,u,S}=world(ship,craft,2),s=S[0];order(w,{type:'escort',target:u.id});assert.ok(run(w,60,()=>S.every(s=>s.state==='out'&&!s.ops)));run(w,30);let lo=1e9;const watch=()=>{lo=Math.min(lo,V(s));};
  R.orderGroup(w,u.group,{type:'move',point:C.add(u.pos,[0,0,3e6])});run(w,130,watch);const d=C.sub(s.pos,u.pos),uv=u.velocity,along=C.len(C.sub(s.vel,uv)),abeam=Math.abs((d[0]*uv[0]+d[2]*uv[2])/Math.hypot(d[0],d[2])/C.len(uv));
  assert.ok(C.len(uv)>300);assert.ok(along<.15*C.len(uv),`${along} m/s against it`);assert.ok(abeam<.35,`off its beam: ${abeam}`);assert.ok(C.len(d)<8000);
  R.orderGroup(w,u.group,{type:'hold'});run(w,90,watch);assert.ok(C.len(u.velocity)<30);assert.ok(V(s)>150&&C.len(C.sub(s.pos,u.pos))<8000,'round it again');assert.ok(lo>60,`${lo}`);}
});
test('squadrons that wait for others to come out or to land do not stand, and all come aboard',()=>{
 for(const [ship,craft,n] of [['venator',V19,6],['imperial',TIE,6]]){const {w,u,S}=world(ship,craft,n);order(w,{type:'escort',target:u.id});let form=0,slow=0;
  assert.ok(run(w,200,()=>{for(const s of S)if(s.state==='out'&&!s.ops&&w.wings.get(s.wing).phase==='form'){form++;if(V(s)<50)slow++;}return S.every(s=>s.state==='out'&&!s.ops);}),'all out');assert.ok(form>8/* 2026-12-28 (expectation changed; user「発艦速度をもっと上げて」): 40 before; the rest are out in a few seconds, so fewer are seen waiting for them (docs/launch-rate-2026-12-28.md) */,`${ship}: ${form}`);assert.ok(slow<.1*form/* a second at the mouth, clear of the hull */,`${ship}: stood ${slow} of ${form}`);run(w,40);
  order(w,{type:'standby'});const held=new Map();let round=0;assert.ok(run(w,240,()=>{for(const s of S){if(s.state!=='return')continue;if(s.ops?.k==='hold')held.set(s.id,(held.get(s.id)||0)+.25);else if(!s.ops&&s.landHold?.at!=null&&!s.landHold.go){round++;assert.ok(V(s)>100,`${V(s)}`);}}return S.every(s=>s.state==='docked');}),'all home');
  assert.ok(round>40,'some wait on the circle');assert.ok(Math.max(...held.values())<=16,`${ship}: at the gate ${[...held.values()]} s`);assert.equal(S.reduce((a,s)=>a+s.n,0),12*n);}
});
test('one that has burned too much of its tank waiting for the rest goes back for fuel first',()=>{
 const {w,u,S}=world('imperial',TIE,6);order(w,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id,approach:'bow'});assert.ok(run(w,60,()=>S.some(s=>s.state==='out'&&!s.ops)));const s=S.find(s=>s.state==='out'&&!s.ops),g=w.wings.get(s.wing);assert.equal(g.phase,'form');
 const f=s.drive.fuelState;Object.assign(f,{fuelEnergyJ:.5*f.initialMassKg*f.specificEnergyJPerKg,consumedKg:.5*f.initialMassKg,remainingKg:.5*f.initialMassKg});assert.ok(fuel(s)<.6,JSON.stringify(s.drive.fuelState));
 run(w,.5);assert.equal(s.state,'return');assert.ok([...w.battles.values()].flatMap(b=>b.log||[]).some(e=>/先に戻って給油$/.test(e.text)));assert.ok(run(w,120,()=>s.state==='docked'));
});
