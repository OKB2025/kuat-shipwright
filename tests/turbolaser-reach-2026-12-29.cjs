// 2026-12-29 (user「ターボレーザーが実際に届いてる距離まで射程を広げて」, docs/turbolaser-reach-2026-12-29.md): a turbolaser fires on past R, where half of its bolt is left,
// to where a tenth of it is. Inside R nothing changes: the bolt, its fade, its spread, what lands. A ship that fires by itself does so beyond R only while its fire is expected to count.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const J=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e=1e-9)=>Math.abs(a-b)<=e*Math.max(1,Math.abs(a),Math.abs(b));
function battle(A,B,apart,opts={}){
 const w=R.createWorld({region:'kuat',seed:7,sensors:false,designs:[...new Set([...A,...B])].map(k=>({...J(data.designs[k]),key:k})),sides:[{faction:'empire',ai:!!opts.ai},{faction:'rebel',ai:!!opts.ai}],
  fleets:[A,B].map(l=>({ctgs:[{name:'c',tgs:[{name:'g',role:'line',deploy:{sys:8},ships:l.map(design=>({design}))}]}]}))});
 const a=[...w.units.values()].filter(u=>u.side===0),z=[...w.units.values()].filter(u=>u.side===1);
 z.forEach((u,i)=>{u.pos=[a[0].pos[0]+apart,a[0].pos[1],a[0].pos[2]+i*3000];u.yaw=Math.PI;u.velocity=[0,0,0];});a.forEach((u,i)=>{u.yaw=0;u.velocity=[0,0,0];if(i)u.pos=[a[0].pos[0],a[0].pos[1],a[0].pos[2]+i*3000];});
 return {w,a,z};
}
const guns=Object.entries(C.FITS).filter(([,d])=>d.gunRule&&!d.retired);
test('every turbolaser fires out to where a tenth of its bolt is left; the other guns end where they did',()=>{
 let n=0;for(const [k,d] of guns){const r=d.gunRule,far=C.gunReachM(r);
  if(r.kind==='turbolaser'){n++;assert.ok(near(far,r.rangeM*Math.log2(1/C.GUN_REACH.left),1e-6),`${k}: ${far} m`);assert.ok(near(C.gunShotShare(r,far*(1-1e-9)),C.GUN_REACH.left,1e-6),k);assert.equal(C.gunShotShare(r,far),0,k);}
  else{assert.equal(far,r.rangeM,`${k} (${r.kind})`);}}
 assert.ok(n>40,`${n} turbolasers`);
});
test('inside R a bolt keeps what it kept, and the spread goes by R',()=>{
 for(const [k,d] of guns){const r=d.gunRule;if(r.kind!=='turbolaser')continue;assert.equal(r.rangeM,r.halfM,k);for(const f of [.1,.5,.99])assert.ok(near(C.gunShotShare(r,r.rangeM*f),2**-f,1e-12),k);}
 const rows=[{w:1,kind:'turbolaser',holdM:0,rangeM:9600,fadeM:9600/Math.LN2}];
 assert.equal(C.gunRulesSpread(rows,0),9600);assert.ok(C.gunRulesReach(rows,0)>31000);
});
test('a row that is no turbolaser of the sheet, or has no fade of its own, keeps its range',()=>{
 for(const x of [{kind:'turbolaser',rangeM:33000,holdM:30000,fadeM:0},{kind:'laser',rangeM:4000,holdM:0,fadeM:700},{kind:'laser',rangeM:9000,holdM:9000,fadeM:1e12},{kind:'ion',rangeM:7000,holdM:0,fadeM:7000},{kind:'band',rangeM:40000,holdM:40000}])assert.equal(C.gunReachM(x),x.rangeM,JSON.stringify(x));
 const near0=C.gunReachM({kind:'turbolaser',rangeM:10000,holdM:0,fadeM:10000/Math.LN2}),out=C.gunReachM({kind:'turbolaser',rangeM:15000,holdM:4000,fadeM:10000/Math.LN2});assert.ok(near(out-near0,5000,1e-9),'a district\'s guns, counted from the middle of its fortress, reach as much farther as they stand out from it');
});
test('the dodging of a target is followed for as long as a bolt flies',()=>{assert.ok(C.GUN_TRACK_S>=5*Math.log2(1/C.GUN_REACH.left));});
test('an Imperial II opens fire on another beyond R, and what lands there is less than at R',()=>{
 const {a:[u],z:[t]}=battle(['imperial2'],['imperial2'],30000),R0=C.fleetReach(u.p,{spread:true}),far=C.fleetReach(u.p);assert.ok(R0<11000&&far>35000,`${R0} ${far}`);
 const land=d=>{const F=C.fleetFire(u,{...t,pos:[u.pos[0]+d,u.pos[1],u.pos[2]]},d);return F.gun*F.gunHit;},x=land(R0*.99);
 assert.ok(land(R0*1.5)>0&&land(R0*1.5)<x*.75);assert.equal(land(far*.99),0,'by itself it does not fire at the very end');
 const b=battle(['imperial2'],['imperial2'],30000,{ai:true});let shot=null;for(let i=0;i<160&&shot==null;i++){R.tick(b.w,.25);if((b.a[0].gunFiredTT||0)>0)shot=C.len(C.sub(b.a[0].pos,b.z[0].pos));}
 assert.ok(shot>R0*1.5,`first shot from ${shot} m`);
});
test('beyond R a ship does not waste its gas on what it hardly hits, and it fires at the great ship there',()=>{
 const {a:[u],z:[t]}=battle(['imperial2'],['cr90'],20000),cost=(p,d)=>C.fleetFire(u,{...t,p,pos:[u.pos[0]+d,u.pos[1],u.pos[2]]},d).cost;
 assert.equal(cost(t.p,20000),0);assert.ok(cost(t.p,10000)>0,'inside R as before');assert.ok(cost(u.p,16000)>0);assert.equal(cost(u.p,20000),0);
 const b=battle(['imperial2'],['cr90'],25000),v=b.a[0];b.z[0].order={type:'hold',fire:false};v.order={type:'hold'};for(let i=0;i<60;i++){for(const x of [v,b.z[0]]){x.velocity=[0,0,0];}b.z[0].pos=[v.pos[0]+25000,v.pos[1],v.pos[2]];R.tick(b.w,.25);assert.ok(!(v.gunFiredTT>0),'it holds its fire');}
});
// what lands for a TT fired, two ships held apart
function landed(key,foe,km){
 const {w,a:[u],z:[t]}=battle([key],[foe],km*1e3),O=[...u.pos];let fired=0;
 for(let i=0;i<60;i++){u.pos=[...O];t.pos=[O[0]+km*1e3,O[1],O[2]];u.yaw=0;t.yaw=Math.PI;u.velocity=[0,0,0];t.velocity=[0,0,0];u.order={type:'hold'};t.order={type:'hold',fire:false};t.shield=t.shieldMax;R.tick(w,.25);fired+=u.gunFiredTT||0;}
 return {fired,k:u.dmgDone/fired,R:C.fleetReach(u.p,{spread:true})/1e3};
}
test('in the menu\'s battle what lands goes on halving every R, past R as before it',()=>{
 const near=landed('imperial2','imperial2',4),far=landed('imperial2','imperial2',16);assert.ok(near.fired>0&&far.fired>0);assert.ok(Math.abs(far.k/near.k/2**(-12/far.R)-1)<.06,`${far.k/near.k}`);
});
// a ship whose guns are judged one by one (the trial's battle): a long gun and a short one, both to the bow
const gun=(id,rangeM,extra={})=>({id,module:0,power:1e21,capacity:1,gun:1,ion:0,boltTT:1,band:'long',arcs:[1,1,1,1,1,1],muzzle:[0,0,0],center:[0,0,0],normal:[1,0,0],rule:{kind:'turbolaser',rangeM,holdM:0,fadeM:rangeM/Math.LN2,boltMps:rangeM/5},...extra});
function mounted(mounts,at){const p={len:1600,width:900,height:300,modules:[{k:'weapon'}],grid:{P:1e24},surface:{mounts,patches:[],shell:[]}},u={id:1,p,pos:[0,0,0],yaw:0,mods:[1],velocity:[0,0,0]},t={id:2,p:{...p,surface:undefined},pos:[at,0,0],yaw:0,mods:[1],velocity:[0,0,0]};return {u,t};}
test('the guns that have the enemy within their own R leave none to the others once they ask for half the plant; else every gun worth it fires',()=>{
 const cost=(m,at,P=1e24)=>{const {u,t}=mounted(m,at);u.p.grid.P=P;C.gunsFarAnew();return C.surfaceFleetFire(u,t,at).cost;},is=(v,n)=>assert.ok(Math.abs(v-n)<1e-9,`${v}, not ${n}`),M=()=>[gun(1,18000),gun(2,9000)],small=1.5*C.TT;
 is(cost(M(),8000,small),2);is(cost(M(),12000,small),1);is(cost(M(),12000),2);is(cost(M(),40000),0);
 is(cost([gun(2,9000)],12000,small),1);is(cost([gun(2,9000),gun(3,9000)],9800,small),2);is(cost([gun(2,9000)],16000,small),0);
 // coming in, a ship whose bow guns are within R first does not fall silent: the others fire on
 is(cost([gun(1,9000,{muzzle:[900,0,0],center:[900,0,0]}),gun(2,9000),gun(3,9000)],9500),3);
 // what was answered in one step is not kept for the next, though neither ship has moved
 const two=M(),v=mounted(two,12000);v.u.p.grid.P=small;C.gunsFarAnew();assert.equal(C.gunsFar(v.u,v.t,two[1]),false);two[0].gun=0;C.gunsFarAnew();assert.equal(C.gunsFar(v.u,v.t,two[1]),true,'the long gun gone, the short one takes over');
});
test('no design fires more a little past the R of its guns than a little inside it',()=>{
 for(const k of ['imperial2','imperial','venator','cr90','munificent','providence','tector']){const {a:[u],z:[t]}=battle([k],['imperial2'],9000),R0=C.fleetReach(u.p,{spread:true}),P=u.p.grid.P/C.TT;let was=Infinity;
  for(let d=R0*.6;d<R0*1.4;d+=200){const q=C.fleetFire({...u,pos:[0,0,0],yaw:0},{...t,pos:[d,0,0],yaw:Math.PI/2},d),l=(q.gun*q.gunHit+q.ion*q.ionHit)*(q.cost>0?Math.min(1,P/q.cost):0);assert.ok(l<=was*1.1,`${k} at ${Math.round(d)} m: ${l} after ${was}`);was=Math.min(was,l);}}
});
test('there a round that hits past R lands less and strikes the plating as a smaller one',()=>{
 const m=[gun(2,9000)],F=d=>{const {u,t}=mounted(m,d);return C.surfaceFleetFire(u,t,d);};assert.equal(F(8000).farKeep,1);assert.ok(Math.abs(F(12000).farKeep-2**(-1/3))<1e-6,`${F(12000).farKeep}`);
 const u={surfaceLastFire:{gun:1}},r=C.farRounds(u,{land:10,miss:4,n:14,hits:10},{farKeep:.5});assert.deepEqual([r.land,r.miss,r.hits,u.surfaceLastFire.keep],[5,2,10,.5]);const q={land:1,miss:0};assert.equal(C.farRounds({},q,{farKeep:1}),q);
});
test('an enemy within R is fired at before a greater one farther out, and one not worth firing at makes no ship climb',()=>{
 const {w,a:[u],z:[big,near]}=battle(['imperial2'],['imperial2','venator'],16000);const c=Math.cos(Math.PI/3),s=Math.sin(Math.PI/3);
 big.pos=[u.pos[0]+16000,u.pos[1],u.pos[2]];near.pos=[u.pos[0]+8000*c,u.pos[1],u.pos[2]+8000*s];const ids=C.fleetTargetCandidates(u,[big,near],40000,null).map(r=>r.target.id);assert.equal(ids.join(),[near.id,big.id].join());
 const b=battle(['imperial2','imperial2'],['cr90'],25000),[x,y]=b.a,[z]=b.z;for(let i=0;i<20;i++){y.pos=[x.pos[0]+4000,x.pos[1],x.pos[2]];z.pos=[x.pos[0]+25000,x.pos[1],x.pos[2]];for(const v of [x,y,z]){v.order={type:'hold'};v.velocity=[0,0,0];}R.tick(b.w,.25);assert.ok(!x.dodge&&!x.blocked&&!x.firingAt);}
});
test('the judgement of where to fight does not send ships out to the end of their guns',()=>{
 for(const [x,y] of [['imperial2','imperial2'],['imperial2','venator'],['venator','venator']]){const {a:[u],z:[t]}=battle([x],[y],60000),d=C.fleetGroupRange([u],[t]);assert.ok(d<C.fleetReach(u.p,{spread:true})*1.35,`${x} at ${y}: ${Math.round(d)} m`);}
});
