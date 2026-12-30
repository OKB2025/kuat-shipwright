// 2026-12-05 M-4 (user「古い判定、誤った判定を全て作り直して」; audit M-4): on the strategic map point defence downs rounds as in the fleet battle
// (v30, fleetTick): its guns' bolts (POINT_DEFENSE.output of their power), the common hit chance on a body the round's size, POINT_DEFENSE.hit,
// funded as POINT_DEFENSE.output of the mounts' fire; a ship with no point-defence guns keeps the old rate (MISSILE_FLIGHT.pdKill per point of
// anti-air). Before, every ship took the old rate (RULES.pdMissile), asked its mounts for all of their fire, and drew a salvo's losses ±20 %.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),copy=v=>JSON.parse(JSON.stringify(v));
// the ship of tests/missile-single-release.cjs: one point-defence mount on a plain hull
const pdShip=(()=>{const ship=C.newShip({L:500,W:300,H:160,plan:'rect',sec:'rect'},'PD');ship.parts=[{id:1,k:'gen',d:100,c:[250,80,0]},{id:3,k:'fuel',d:40,c:[100,80,0]},{id:4,k:'pump',d:21,c:[250,80,-75]}];
 ship.fits=[{id:2,k:'pd',p:[250,160,0],a:2,ped:0,base:0,low:0,float:false}];ship.nextId=5;/* 2026-12-08 #82 (user「乗員物資…尽きたら乗員が減っていく」): the ship carries crew supplies; with none its crew would shrink within the tick, and the expected hits below are worked out with the crew after it */require('./helpers/store-gas.cjs').loadStore(C,ship,'supply',2000);return C.fleetProfile(C.computeStats(ship),ship.name,ship);})();
// one tick of the map with the given rounds coming at the first ship; the funding is recorded and given in full, and each single round's
// expected hits are recorded where the map draws them
function tick(rounds,{p=pdShip}={}){
 const w=R.createWorld({region:'kuat',seed:3,sensors:false,designs:[{key:'own',name:'Own',p:copy(p),info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:copy(pdShip),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],sys=u.sys;for(const g of w.groups.values()){g.sys=sys;g.inbound=null;g.order={type:'hold'};}
 for(const x of [u,e])Object.assign(x,{sys,pos:x===u?[0,0,0]:[9000,0,0],yaw:x===u?0:Math.PI,velocity:[0,0,0],warp:null,jump:null,order:{type:'hold',fire:true,power:'balanced',aim:'auto',volley:'stream'}});e.manual=true;
 const ms=rounds.map((q,k)=>({id:'m'+k,sys,side:1,from:e.id,target:u.id,vel:[-220,0,0],s:220,life:45,...q}));w.missiles.push(...ms);
 const given=new Map(),asked=[],draw=C.pointDefenseRoundHits,fund=C.fundAutomaticPointDefense;
 C.pointDefenseRoundHits=(m,x,rand)=>{given.set(m,(given.get(m)||0)+x);return draw(m,x,rand);};C.fundAutomaticPointDefense=(x,pt,dt,step,share)=>{if(x===u)asked.push(share);return x===u?1:fund(x,pt,dt,step,share);};
 try{R.tick(w,.25);}finally{C.pointDefenseRoundHits=draw;C.fundAutomaticPointDefense=fund;}return {w,u,ms,given,asked};}
const L=C.POINT_DEFENSE.roundLen*C.POINT_DEFENSE.barrage;
// 2026-12-07 expectation changed (user「点防御は自己完結したCIWS」, asked: 「艦の照準から切り離す」, docs/point-defense-targeting-2026-12-07.md):
// the fleet battle's point defence hits at its own standard accuracy (Core.pointDefenseHitChance), not the ship's gun chance
// (C.gunHitChance(u,…,fleetSystems(u).fire): the ship's accuracy, fire-control state and aim). The map still gives what the fleet battle gives;
// for this ship (no bridge, no fire control) that is about 95 times the former chance.
const fleetRule=(u,m,dt=.25)=>{const G=C.pointDefenseGuns(u),bolts=G.rate*C.POINT_DEFENSE.output/G.shot;return bolts*C.pointDefenseHitChance(u,{pos:m.pos,velocity:m.vel,p:{len:L,width:L,height:L}},C.pdMountDistance(u,m.pos),C.MISSILE_FLIGHT.pdRange)*C.POINT_DEFENSE.hit*C.fleetCrewEff(u)*dt;};

test('a single round within reach is given the fleet battle\'s expected hits: bolts, the hit chance on a round-size body, POINT_DEFENSE.hit',()=>{
 const {u,ms,given,asked}=tick([{n:1,pos:[1000,0,0]}]),m=ms[0],G=C.pointDefenseGuns(u);assert.ok(G.rate>0&&G.shot>0,'the ship has point-defence guns');
 const want=fleetRule(u,m);assert.ok(want>0);assert.ok(Math.abs(given.get(m)-want)<=want*1e-9,`${given.get(m)} = ${want}`);
 assert.deepEqual(asked,[C.POINT_DEFENSE.output],'its mounts are asked for POINT_DEFENSE.output of their fire (the one round engaged takes the whole share)');
 assert.ok(Math.abs(m.pdShotAt-want)<=want*1e-9,'the record that point defence engaged it');});

test('a packet of rounds loses the expected hits, no more than it has, and nothing is drawn about it',()=>{
 const a=tick([{n:8,pos:[1000,0,0]}]),b=tick([{n:8,pos:[1000,0,0]}]);const m=a.ms[0],want=fleetRule(a.u,m);
 assert.ok(Math.abs(m.downed-Math.min(8,want))<=want*1e-9,`${m.downed} = ${want}`);assert.equal(m.downed,b.ms[0].downed,'the same each time');const rest=8-m.downed;assert.ok(Math.abs(m.n-(rest<.5?0:rest))<1e-9);/* 2026-12-30 expectation changed (docs/point-defence-rate-2026-12-30.md): one mount at its set pace brings down 7.6 of the 8 in the step (it was all of them many times over), and what is left under half a round is gone, as the rule has it */});

test('two rounds share the step\'s output; one beyond the reach is not engaged',()=>{
 const {u,ms,given,asked}=tick([{n:1,pos:[1000,0,0]},{n:1,pos:[1200,0,0]},{n:1,pos:[24500,0,0]}]);/* 2026-12-18 #152 expectation changed (user「航空機の速度がだいぶ上がってるので更に点防御の射程を伸ばして」→「20 km」: the far round was at 4.5 km, beyond 3 km; it is now beyond 20 km */
 // 2026-12-18 #152 expectation changed (physics review of the 20 km reach): the output is shared by the chance of hitting each round (Core.pdHitShares),
 // not evenly (was: want = fleetRule/2 and asked = [output/2, output/2]); the round at 1 km now takes more than the one at 1.2 km.
 const chance=m=>C.pointDefenseHitChance(u,{pos:m.pos,velocity:m.vel,p:{len:L,width:L,height:L}},C.pdMountDistance(u,m.pos),C.MISSILE_FLIGHT.pdRange),sh=C.pdHitShares([[1000,0,0],[1200,0,0]].map((pos,i)=>chance({pos,vel:ms[i].vel})))/* the shares are planned where the rounds are as the tick begins */;
 assert.ok(sh[0]>sh[1]&&Math.abs(sh[0]+sh[1]-1)<1e-12,'the nearer round takes the larger share: '+Array.from(sh));
 ms.slice(0,2).forEach((m,i)=>{const want=fleetRule(u,m)*sh[i];assert.ok(Math.abs(given.get(m)-want)<=want*1e-9,`${m.id} ${given.get(m)} = ${want}`);});
 assert.equal(given.get(ms[2])||0,0,'beyond 20 km');assert.equal(asked.length,2);asked.forEach((v,i)=>assert.ok(Math.abs(v-C.POINT_DEFENSE.output*sh[i])<=1e-12,`asked ${v}`));});

// 2026-12-05 (physics review of the first version: FAIL): a ship whose profile gives no point-defence guns asked its mounts for all of their
// fire (1 × its share) for the old rate; the fleet battle asks POINT_DEFENSE.output of them whichever rule shoots.
test('a ship with no point-defence guns in its profile asks its mounts for what the fleet battle asks, and downs at the old rate',()=>{
 const guns=C.pointDefenseGuns;let r;C.pointDefenseGuns=()=>({rate:0,shot:0});try{r=tick([{n:1,pos:[1000,0,0]}]);}finally{C.pointDefenseGuns=guns;}
 assert.deepEqual(r.asked,[C.POINT_DEFENSE.output]);const m=r.ms[0],aa=r.given.get(m);assert.ok(aa>0,'the old rate still downs it');
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');assert.ok(!/bolts > 0 \? C\.POINT_DEFENSE\.output : 1/.test(core));});

test('the source: no ±20 % draw and no RULES.pdMissile left in the interception',()=>{
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),a=core.indexOf('2026-12-05 M-4'),body=core.slice(a,core.indexOf('let strikeAt = null;',a));
 assert.ok(a>0&&!/kill \+= RULES\.pdMissile/.test(body)&&!/w\.rand\(\) - \.5\) \* \.4/.test(body),'the old rate and the draw are gone');assert.ok(/C\.MISSILE_FLIGHT\.pdKill \* aa \* k/.test(body),'the old rate stays for a ship without point-defence guns');});
