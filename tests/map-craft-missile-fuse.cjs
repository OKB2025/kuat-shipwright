// 2026-12-04 M-12 (user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」「ミサイルの近接爆発がシールドの外で行われるならば通さない」;
// docs/judgment-audit-2026-12-04.md): on the strategic map a missile aimed at a craft struck the craft itself whenever its path came within
// max(300 m, 0.4 × length) of the craft's centre, its field never consulted. It now meets a craft by the fleet battle's rule
// (craftRoundReach, craftRoundProx, craftProxBlastAdd, which the fleet battle uses too): within the proximity fuse's reach
// (MISSILE_FLIGHT.craftFuse 10 m, or 0.4 × length), bursting beside a craft smaller than that reach, where a field facing the burst takes it.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),copy=x=>JSON.parse(JSON.stringify(x)),D=vm.runInContext('YardFleetData.designs',cx);
const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
const XP=(()=>{const s=C.buildDesign('craft_xwing'),S=C.computeStats(s);return copy(C.fleetProfile(S,s.name,s));})();
// An Arquitens and an X-wing in one system, both holding fire; one missile from the Arquitens set to fly at the X-wing from +x (from behind:
// the X-wing's nose points to -x), `miss` metres off its centre. face: the X-wing's field towards the round (1) or away from it (-1).
function shot(miss,{straight=false,face=1,shieldUp=true,seed=5}={}){
 const A=copy(D.arquitens),w=R.createWorld({region:'kuat',seed,sensors:false,designs:[{key:'a',name:'A',p:A.p,info:A.info},{key:'x',name:'X',p:copy(XP)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'x',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const [U,pos] of [[u,[0,0,0]],[e,[5000,0,0]]]){const G=[...w.groups.values()].find(q=>q.units.includes(U.id));G.sys=home;G.transit=null;G.inbound=null;G.order={type:'hold'};Object.assign(U,{sys:home,pos,velocity:[0,0,0],warp:null,jump:null,yaw:0});}
 e.order={...e.order,fire:false};u.order={...u.order,fire:false};for(let i=0;i<4;i++)R.tick(w,.25);u.manual=true;
 let rounds=[];for(let i=0;i<400&&!rounds.length;i++)rounds=R.pilotMissileFire(w,u,e,.25).rounds||[];assert.ok(rounds.length,'the Arquitens launches');
 const m=rounds[0];for(const x of rounds.slice(1))x.n=0;w.missiles=w.missiles.filter(x=>x===m);const sp=Math.max(800,C.len(m.vel)||0);
 Object.assign(e,{pos:[5000,0,0],velocity:[0,0,0],yaw:Math.PI,shieldFace:[face,0,0]});if(!shieldUp)e.shield=0;
 Object.assign(m,{pos:[5000+sp*.5,miss,0],vel:[-sp,0,0],launchClearance:0,traveled:100,top:sp,s:sp});if(straight)m.unguided=true;
 const sec0=copy(e.sec),sh0=e.shield;for(let i=0;i<4&&w.missiles.includes(m);i++)R.tick(w,.25);
 return {m,e,hit:m.hit||0,dead:!!e.dead,secHit:e.sec.some((s,i)=>JSON.stringify(s)!==JSON.stringify(sec0[i])),fieldTook:sh0-e.shield};
}
test('the reach is the fleet battle\'s: the proximity fuse for a fused round, the body for a torpedo',()=>{
 const x={p:XP};assert.equal(C.craftUnit(x),true);assert.equal(C.craftFuseRadius(x),10,'an X-wing: the 10 m fuse (0.4 × 12.5 m is less)');
 assert.ok(C.proxBodyRadius(x)<10,'its body is smaller than the fuse reach');
 assert.equal(C.craftRoundReach(x,{kind:'shipMsl'}),10);assert.equal(C.craftRoundReach(x,{torp:true}),C.proxBodyRadius(x),'a torpedo has no proximity fuse');
 assert.equal(C.craftRoundProx(x,{kind:'shipMsl'}),true,'a fused round bursts beside it');assert.equal(C.craftRoundProx(x,{kind:'shipMsl',ion:true}),false,'not an ion round');
 assert.equal(C.craftRoundProx(x,{torp:true}),false,'nor a torpedo');assert.equal(C.craftRoundProx(x,{kind:'shipMsl',ballistic:true}),false,'nor a falling bomb');
 const big={p:{...XP,len:200,width:200}};assert.equal(C.craftRoundProx(big,{kind:'shipMsl'}),false,'a craft larger than its fuse reach is struck');
});
test('strategic map: a round flying straight past 50 m or 20 m off a craft misses it (it struck it within 300 m)',()=>{
 for(const miss of [50,20]){const r=shot(miss,{straight:true});assert.equal(r.hit,0,miss+' m: no hit');assert.equal(r.dead,false);assert.equal(r.secHit,false);}
 const r=shot(8,{straight:true});assert.equal(r.hit,1,'8 m: within the 10 m fuse');assert.equal(r.dead,false,'its field, facing the burst, takes it');assert.ok(r.fieldTook>0,'the field took it');
});
test('strategic map: the burst beside a craft is taken by its field where the field faces it, as in the fleet battle (it struck the craft)',()=>{
 const towards=shot(5);assert.equal(towards.hit,1);assert.equal(towards.dead,false,'the field faces the round');assert.equal(towards.secHit,false);assert.ok(towards.fieldTook>0);
 // 2026-12-05 (M-2, test code changed): a burst that the field lets through strikes by the battle's damage draw (combatBlast: a round
 // scaled by the map's damage, 0.7, is a whole one with that chance), so one world's draw does not settle it. Since M-2 the map's heat
 // seeker draws from the world's random stream as the fleet battle's does, and seed 5's draw now spares the craft. The rule checked is
 // unchanged: through a field facing away or with none, the field takes nothing and the burst wrecks the craft in some of a few worlds;
 // a field facing the round never lets it.
 const away=shot(5,{face:-1});assert.equal(away.hit,1);assert.ok(!(away.fieldTook>1e-9),'the field faces away: it takes nothing');
 const down=shot(5,{shieldUp:false});assert.equal(down.hit,1);
 const kills=o=>[1,2,3,4,5,6,7,8].filter(seed=>shot(5,{...o,seed}).dead).length;
 assert.ok(kills({face:-1})>0,'the field faces away: the burst comes through');assert.ok(kills({shieldUp:false})>0,'no field');assert.equal(kills({}),0,'the field faces it: never');
});
test('the fleet battle and the strategic map call the same rule',()=>{
 const fly=core.slice(core.indexOf('function fleetMissilesFly('),core.indexOf('function fleetMissilesFly(')+20000),map=core.slice(core.indexOf('function battleTick('));
 assert.ok(/craftUnit\(t\)\?d<craftRoundReach\(t,m\)/.test(fly)&&/prox=craftRoundProx\(t,m\)/.test(fly)&&/if\(inc&&prox\)craftProxBlastAdd\(inc,t,m,from\);/.test(fly),'the fleet battle');
 assert.ok(/C\.craftUnit\(t\) \? d < C\.craftRoundReach\(t, m\)/.test(map)&&/else if \(C\.craftRoundProx\(t, m\)\) \{ const I = inc\.get\(t\.id\); if \(I\) C\.craftProxBlastAdd\(I, t, \{\.\.\.m, tt: m\.tt \?\? RULES\.missileTT\}, from\)/.test(map),'the strategic map');
 assert.ok(!/Math\.max\(300, t\.p\.len \* \.4\)/.test(map),'the 300 m sphere is gone');
});
