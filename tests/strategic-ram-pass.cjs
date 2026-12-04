// 2026-12-03 Stage 2 of taking the strategic map's own movement away (handoff 2026-11-24「体当たりと通り抜けはそのとき戦略マップにも入る」): in a battle
// on the strategic map a ship ordered onto a target moves as in the fleet battle (fleetTick): a small ship against a small ship flies passes over
// or under the other hull, and a ship that judges it should ram (C.fleetRamJudge) runs in at the hull without steering clear of it.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
// One ship ordered to attack one enemy ship that holds, `gap` metres ahead of it in the same system.
function duel(a,b,{secs=150,gap=15000,order='attack',mod=null,unit=null,point=null}={}){
 const da=plain(D[a]),db=plain(D[b]);da.key='A-'+a;db.key='B-'+b;if(mod)mod(da);
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:[{design:da.key}]}]}]},[{design:db.key}]]});
 const g=[...w.groups.values()].find(g=>g.side===0),fg=[...w.groups.values()].find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag);
 fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],gap));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];
 if(unit)unit(u);const p0=u.pos.slice();R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,order==='attack'?{type:'attack',target:t.id}:order==='move'?{type:'move',point:point(u,t)}:{type:order});
 const r={u,t,w,g,p0,d0:gap,judge:C.fleetRamJudge(u,t),small:C.passFighter(u,t),min:Infinity,phases:new Set(),ram:new Set(),above:0};
 for(let s=0;s<secs;s+=.25){R.tick(w,.25);if(!R.alive(u)||!R.alive(t))break;const d=C.len(C.sub(t.pos,u.pos));if(d<r.min){r.min=d;r.above=Math.abs(u.pos[1]-t.pos[1]);}if(u.pass)r.phases.add(u.pass.phase);if(u.ram)r.ram.add(u.ram.phase);}
 return r;
}
test('a small ship ordered onto a small ship flies passes over or under it instead of stopping at gun range',()=>{
 const r=duel('hammerhead','cr90');assert.equal(r.small,true);assert.equal(r.judge,false,'this pair does not ram');
 assert.ok(r.phases.has('in')&&r.phases.has('out'),'it ran in and broke away: '+[...r.phases]);
 const hu=C.hullHalf(r.u.p),ht=C.hullHalf(r.t.p),clear=ht[1]+hu[1]+C.CRAFT_PASS.clear;
 assert.ok(r.min<600,`it came within ${r.min.toFixed(0)} m (the old movement stopped about 3.5 km off)`);
 assert.ok(r.above>clear*.5,`at its nearest it was ${r.above.toFixed(1)} m above or below the other hull (clearance ${clear.toFixed(1)} m), not through it`);
 assert.equal(r.ram.size,0);
});
// 2026-12-03 The pair was the LH-3210 freighter itself against the Imperial; the user then decided「輸送艦としての艦は全力で逃げる形で」, and with the
// battle station rule no stock design rams any more (the two that did are both unarmed transports). The rule is tested on the same hull not
// classed as a transport (its class role changed in the test's copy only).
test('a ship that judges it should ram runs in at the hull itself',()=>{
 const r=duel('lh3210','imperial',{secs:300,mod:d=>{d.p.cls={...d.p.cls,role:'砲戦'};}});assert.equal(C.transportUnit(r.u),false);assert.equal(r.judge,true,'the judgement is the fleet battle\'s own (C.fleetRamJudge)');assert.equal(r.small,false);
 assert.ok(r.ram.has('in'));const touch=(r.u.p.len+r.t.p.len)*.5;assert.ok(r.min<touch*1.05,`it closed to ${r.min.toFixed(0)} m, hulls meet inside ${touch.toFixed(0)} m (the old movement held at 15 km)`);
});
test('ships that neither ram nor count as small keep their distance as before',()=>{
 const r=duel('venator','munificent');assert.equal(r.judge,false);assert.equal(r.small,false);assert.equal(r.phases.size,0);assert.equal(r.ram.size,0);assert.equal(r.u.pass,undefined);assert.equal(r.u.ram,undefined);
 assert.ok(r.min>5000,`nearest ${r.min.toFixed(0)} m`);
});
// 2026-12-04 (judgment audit S-1, user「古い判定、誤った判定を全て作り直して」) the order is given at 30 s, on the run in of the same pass; it was
// given at 40 s, on the run out. The strategic map's main fields are now hemispheres that turn 30°/s: the pass goes by 55 m off at about
// 200 m/s, and as the two ships draw apart each field trails the other ship's bearing by about 90°. At 37.25 s each ship's fire comes in just
// behind the edge of the other's field (cosθ = -0.001) and both are lost to a hull break in that step (each hull breaks under about 1/1,800
// of a second of the other's fire at 100 m; trace: /tmp/ks-verify/20261204-judgments/lazy-scene/duel-both-trace.txt). At 37 s it came in just ahead of the edge (k = .018), which a rounding of the field's strength took for the open side (fixed; physics
// review round 4). The rule under test (the order ends the pass) is the same on either leg (moveShips drops u.pass alike). Q-15 in the audit.
test('the pass ends with the order: a ship told to hold forgets it',()=>{
 const r=duel('hammerhead','cr90',{secs:30});assert.equal(r.u.pass?.phase,'in','on the run in');assert.ok(r.u.pass,'on its pass');R.orderGroup(r.w,r.g.id,{type:'hold'});for(let i=0;i<8;i++)R.tick(r.w,.25);
 assert.equal(r.u.pass,undefined);assert.equal(r.u.ram,undefined);
});
// 2026-12-03 user「バトルステーションはバトルステーションとして動くように」: by mass alone the ram judgement had the Death Star run at nearly every ship.
test('a battle station does not ram: it holds its place and fights from it',()=>{
 assert.equal(D.deathstar.p.cls.station,true);
 for(const k of ['cr90','imperial','executor','lh3210']){const s=C.fleetUnit('s','deathstar',D.deathstar.p,0),t=C.fleetUnit('t',k,D[k].p,1);assert.equal(C.fleetRamJudge(s,t),false,'against '+k);assert.equal(C.passFighter(s,t),false);}
 const r=duel('deathstar','imperial',{secs:60,gap:400000});assert.equal(r.ram.size,0);assert.equal(r.phases.size,0);assert.equal(r.u.ram,undefined);
});
// 2026-12-03 user「輸送艦としての艦は全力で逃げる形で」
test('a transport does not fight: ordered onto an enemy it runs from it at full speed, and never rams or flies passes',()=>{
 for(const k of ['lh3210','heraklon']){const u=C.fleetUnit('u',k,D[k].p,0),t=C.fleetUnit('t','imperial',D.imperial.p,1);assert.equal(C.transportUnit(u),true,k);assert.equal(C.fleetRamJudge(u,t),false,k);assert.equal(C.passFighter(u,C.fleetUnit('c','cr90',D.cr90.p,1)),false,k);}
 // (the 3 km freighter begins bow on to the enemy and needs about 75 s to come round; it does not creep toward the enemy meanwhile)
 const r=duel('lh3210','imperial',{secs:240});assert.equal(r.ram.size,0);assert.equal(r.phases.size,0);
 const d=C.len(C.sub(r.t.pos,r.u.pos)),v=C.len(r.u.velocity),away=C.dot(C.norm(C.sub(r.u.pos,r.t.pos)),C.norm(r.u.velocity));
 assert.ok(r.min>=r.d0-1,`it never came nearer than it began (${r.min.toFixed(0)} m of ${r.d0})`);assert.ok(d>r.d0+8000,`after 240 s it is ${d.toFixed(0)} m off`);
 assert.ok(away>.99,`its way points straight from the enemy (${away.toFixed(3)})`);// (in a battle the engines get about 0.7 of their power, as on any ship: the freighter makes 99 of its 138 m/s, which is also what the same hull
 // makes under a plain order to a far place — measured 98.5 m/s, /tmp/ks-verify/20261203-move2/flee-probe2.cjs)
 const share=C.propulsionMotion(r.u,1).turn;assert.ok(v>.95*r.u.p.maxSpeed*share,`${v.toFixed(0)} m/s; its ${r.u.p.maxSpeed.toFixed(0)} m/s at the engines' ${share.toFixed(2)} of power`);assert.equal(r.u.fleeing,true);
});
test('a transport told only to hold runs as well; one ordered to a place goes there',()=>{
 const h=duel('lh3210','imperial',{secs:240,order:'hold'});assert.ok(C.len(C.sub(h.t.pos,h.u.pos))>h.d0+8000,'holding, it still ran');
 const m=duel('lh3210','imperial',{secs:120,order:'move',point:(u,t)=>C.add(u.pos,C.mul(C.norm(C.sub(t.pos,u.pos)),5000))});
 assert.ok(C.len(C.sub(m.t.pos,m.u.pos))<m.d0-300,'ordered toward the enemy, it went');assert.equal(m.u.fleeing,undefined);
});
test('a supply ship of a convoy is a transport whatever guns its design has; the same design without the load fights',()=>{
 assert.equal(D.gr75.p.cls.role,'砲戦');
 const f=duel('gr75','arquitens',{secs:60}),s=duel('gr75','arquitens',{secs:60,unit:u=>{u.cargo=100;}});
 assert.equal(C.transportUnit(f.u),false);assert.ok(f.min<f.d0-1000,'the armed ship closed');
 assert.equal(C.transportUnit(s.u),true);assert.ok(s.min>=s.d0-1&&C.len(C.sub(s.t.pos,s.u.pos))>s.d0+500,'the supply ship ran');
});
test('in the fleet battle a transport runs too (fleetTick), and neither a craft nor a battle station counts as one',()=>{
 const a=C.fleetUnit('a','lh3210',D.lh3210.p,0),b=C.fleetUnit('b','imperial',D.imperial.p,1);a.pos=[0,0,0];a.yaw=0;b.pos=[15000,0,0];b.yaw=Math.PI;a.order={type:'attack',target:'b'};b.order={type:'hold'};
 const B=C.fleetBattle([a,b],true);let near=Infinity;for(let i=0;i<960;i++){C.fleetTick(B,.25,{});const x=B.units.find(x=>x.id==='a'),y=B.units.find(x=>x.id==='b');near=Math.min(near,C.len(C.sub(y.pos,x.pos)));}const A=B.units.find(x=>x.id==='a');
 assert.ok(near>=15000-1,`coming round it did not creep toward the enemy (nearest ${near.toFixed(0)} m of 15000; physics review)`);assert.ok(C.len(A.velocity)>.95*A.p.maxSpeed*C.propulsionMotion(A,1).turn,`${C.len(A.velocity).toFixed(0)} m/s`);
 assert.ok(A.pos[0]<-5000,`it ran the other way (x ${A.pos[0].toFixed(0)})`);assert.equal(A.ram,undefined);assert.equal(A.order.type,'attack','its order is left as given');
 assert.equal(C.transportUnit(C.fleetUnit('s','deathstar',D.deathstar.p,0)),false);const cu=C.fleetUnit('c','lh3210',{...D.lh3210.p,cls:{...D.lh3210.p.cls,craft:true}},0);assert.equal(C.craftUnit(cu),true);assert.equal(C.transportUnit(cu),false);
});
// 2026-12-03 (physics review, second round) with every ship of a task group away on its pass the group's frame must still brake: left without any
// acceleration figure it kept the speed it had and ran on (measured 224 km in 190 s; docs/benchmarks/strategic-movement-2026-12-03, measure8.cjs).
test('a task group under way whose ships all go onto passes: its frame stops, it does not run on',()=>{
 const da=plain(D.cr90),db=plain(D.gozanti);da.key='A';db.key='B';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',formation:'abreast',ships:[{design:'A'},{design:'A'},{design:'A'}]}]}]},[{design:'B'}]]});
 const g=[...w.groups.values()].find(g=>g.side===0),fg=[...w.groups.values()].find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),us=g.units.map(id=>w.units.get(id)),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];
 fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul(f,60000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];R.orderGroup(w,fg.id,{type:'hold'});
 R.orderGroup(w,g.id,{type:'move',point:C.add(u.pos,C.mul(f,400000))});for(let s=0;s<60;s+=.25)R.tick(w,.25);
 const v0=Math.hypot(g.tf.vel[0],g.tf.vel[2]),ref0=g.tf.ref.slice();assert.ok(v0>500,`the group is under way (${v0.toFixed(0)} m/s)`);
 R.orderGroup(w,g.id,{type:'attack',target:t.id});let both=0,stood=0,vFirst=null,vLast=null;for(let s=0;s<60;s+=.25){R.tick(w,.25);if(R.alive(t)){stood++;if(us.every(x=>x.pass)){both++;const v=Math.hypot(g.tf.vel[0],g.tf.vel[2]);if(vFirst==null)vFirst=v;vLast=v;}}}
 // 2026-12-04 (judgment audit S-1) all three are on passes at every tick the target stands; it was more than 100 ticks (25 s). With the map's
 // fields hemispheres turning 30°/s, the first pass (the frame at about 1,200 m/s, the nearest ship at about 990 m/s and 110 to 150 m off at
 // 63.5 s) leaves the target's open side to the passing ship and the target alone is lost in the next step (64 s, any of the stock small
 // targets: Gozanti, Hammerhead, Arquitens and Nebulon-B by a hull break, the CR-90 by its core; no CR-90 lost: lazy-scene/t10-trace.txt). The
 // frame must slow while they are on passes (from the first such tick to the last); the two marks below are as before, though they cannot tell
 // whether it stopped while they were on passes or after the target was gone (physics review round 4).
 assert.ok(stood>=8&&both===stood,`all three were on passes at every tick the target stood (${both} of ${stood})`);assert.ok(vFirst-vLast>100,`the frame slowed while they were on passes (${vFirst?.toFixed(0)} to ${vLast?.toFixed(0)} m/s)`);const v=Math.hypot(g.tf.vel[0],g.tf.vel[2]),moved=C.len(C.sub(g.tf.ref,ref0));
 assert.ok(v<1,`the frame has stopped (${v.toFixed(1)} m/s)`);assert.ok(moved<v0*30,`the frame moved ${moved.toFixed(0)} m in 60 s (at ${v0.toFixed(0)} m/s it would run ${(v0*60).toFixed(0)} m)`);
});
