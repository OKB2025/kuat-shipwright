// 2026-12-26 (user, from the filming of a strike on an Imperial fleet: 3 of its 5 ships were lost to the main guns of the others, which fired at fighters among them). What missed a craft was shared
// among the ships of the shooter's side by their distance from the craft alone: 18.2% of it to a ship 500 m from a craft 5 km off, whether beyond it, before it, beside or above it. Of fire at a craft
//  - only a ship on the line of fire beyond the craft takes missed shots, and
//  - a ship's main guns hold while a ship of its own side is on that line; its point defence and its missiles do not.
// What misses a ship, and what craft take of missed fire (2026-11-19, tests/stray-fire-craft.cjs), are as they were. docs/stray-fire-at-craft-2026-12-26.md
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),R=vm.runInContext('Rts',cx),F=vm.runInContext('YardFleetData',cx),plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,e=1e-9,m='')=>assert.ok(Math.abs(a-b)<=e*Math.max(1e-9,Math.abs(b)),`${m} ${a} != ${b}`);
const xs=C.buildDesign('x_wing_remodel'),craftP=C.fleetProfile(C.computeStats(xs),xs.name,xs);
const ship=(id,key,team,pos,yaw=0)=>{const u=C.fleetUnit(id,key,plain(F.designs[key].p),team);u.pos=pos;u.yaw=yaw;return u;},craft=(id,team,pos)=>{const u=C.fleetUnit(id,'x_wing_remodel',plain(craftP),team);u.pos=pos;return u;};
// The four places of the report, 500 m from what is fired at, 5 km from the shooter, and two farther out.
const PLACES={beyond:[5500,0,0],before:[4500,0,0],beside:[5000,0,500],above:[5000,500,0]};
const share=(target,pos,shooter=ship('isd','imperial',1,[0,0,0]))=>{const mate=ship('mate','procursator',1,pos);return C.fireStray([shooter,mate,target],shooter,target,5000).find(e=>e.x===mate)?.k||0;};

test('of the shots that miss a craft, a friendly ship takes a share only beyond it on the line of fire, and there the share it had',()=>{
 const x=craft('x',0,[5000,0,0]);near(share(x,PLACES.beyond),.22*(1-(500-C.hullHalf(F.designs.procursator.p)[0]*.5)/500)*1.4,1e-9,'beyond');
 for(const k of ['before','beside','above'])assert.equal(share(x,PLACES[k]),0,k);
 // the line is the shooter's own: from abeam the same ship is the one beyond the craft
 assert.ok(share(x,PLACES.beside,ship('isd','imperial',1,[5000,0,-5000]))>.1);assert.equal(share(x,PLACES.beyond,ship('isd','imperial',1,[5000,0,-5000])),0);
 // the guns of a craft too
 assert.ok(share(x,PLACES.beyond,craft('t',1,[4000,0,0]))>.1);assert.equal(share(x,PLACES.beside,craft('t',1,[4000,0,0])),0);
 // the same through the grid of a large battle
 const isd=ship('isd','imperial',1,[0,0,0]),mate=k=>ship('mate','procursator',1,PLACES[k]);for(const k in PLACES){const m=mate(k),G=C.hullGrid([isd,m,x],1,0);assert.equal(C.fireStray(G,isd,x,5000).length,k==='beyond'?1:0,k);assert.equal(!!C.craftFireHeld(G,isd,x),!!C.craftFireHeld([isd,m,x],isd,x),k);}
});
test('fire at a ship is shared as before, wherever the friend is; so is what a friendly craft takes of fire at a craft',()=>{
 const foe=ship('foe','munificent',0,[5000,0,0]),R=Math.max(500,5000*.02+foe.p.len*.7),h=C.hullHalf(F.designs.procursator.p),want=.22*(1-(500-Math.max(h[0],h[2])*.5)/R)*Math.min(1.4,Math.max(h[0],h[2])/(foe.p.len*.5));
 for(const k in PLACES)near(share(foe,PLACES[k]),want,1e-9,k);
 const x=craft('x',0,[5000,0,0]),isd=ship('isd','imperial',1,[0,0,0]),took=pos=>{const f=craft('f',1,pos);return C.fireStray([isd,f,x],isd,x,5000).find(e=>e.x===f)?.k||0;},all=Object.values(PLACES).map(p=>p.map((v,i)=>i?v*.4:5000+(v-5000)*.4)).map(took);assert.ok(all[0]>0);for(const v of all)near(v,all[0],1e-9,'beyond, before, beside, above');
});
test('a friendly ship on the line, before the craft or beyond it to the end of the guns\' reach, holds the main guns of a ship; not of a craft, and not at a ship',()=>{
 const isd=ship('isd','imperial',1,[0,0,0]),x=craft('x',0,[5000,0,0]),held=(pos,u=isd,t=x,o={})=>C.craftFireHeld([u,Object.assign(ship('mate','procursator',1,pos),o),t],u,t)?.id??null,reach=C.fleetReach(isd.p,{flight:true})/* 2026-12-29 (expectation changed; user「ターボレーザーが実際に届いてる距離まで射程を広げて」, docs/turbolaser-reach-2026-12-29.md): how far the bolts fly; it was R */;
 assert.equal(held(PLACES.beyond),'mate');assert.equal(held(PLACES.before),'mate');assert.equal(held([9000,0,0]),'mate');assert.equal(held([reach+3000,0,0]),null,'beyond the reach of the guns');assert.equal(held([-3000,0,0]),null,'behind the shooter');
 assert.equal(held([5000,0,900]),null,'beside the line');assert.equal(held(PLACES.above),null);assert.equal(held(PLACES.beyond,isd,x,{dead:true}),null);assert.equal(held(PLACES.beyond,isd,x,{team:0}),null,'an enemy ship is no reason to hold');
 assert.equal(held(PLACES.beyond,craft('t',1,[4000,0,0])),null,'a craft\'s guns are no main guns');assert.equal(held(PLACES.beyond,isd,ship('foe','munificent',0,[5000,0,0])),null,'fire at a ship is held by fireBlocker alone, as before');
 assert.equal(C.craftFireHeld([isd,craft('f',1,PLACES.beyond),x],isd,x),null,'a friendly craft on the line does not hold them');
});
// A battle of one ship, one friend and craft that stand still and cannot be lost; what the shooter's guns and point defence did in it.
function fight(mateAt,crafts,{seconds=12,key='imperial'}={}){
 const isd=ship('isd',key,1,[0,0,0]),mate=ship('mate','procursator',1,mateAt),xs=crafts.map((p,i)=>craft('x'+i,0,p));for(const u of [isd,mate,...xs])for(const s of u.sec){s.max*=1e9;s.s=s.max;}
 isd.order={...isd.order,type:'hold',fire:true,autoPointDefense:true};mate.order={...mate.order,type:'hold',fire:false,autoPointDefense:false};for(const u of xs)u.order={...u.order,type:'hold',fire:false};
 const B=C.fleetBattle([isd,mate,...xs],true);B.seed=7;const at=new Map();let pd=0,rounds=0;const took=new Set(),firing=new Set();
 for(let t=0;t<seconds;t+=.25){for(const s of C.fleetTick(B,.25,{gravity:false}))if(s.from==='isd'&&s.gun>0)at.set(s.to,(at.get(s.to)||0)+s.gun);for(const m of B.missiles||[])if(m.from==='isd')took.add(m.id);if(isd.firingAt)firing.add(isd.firingAt);xs.forEach((u,i)=>{u.pos=crafts[i].slice();u.velocity=[0,0,0];pd=Math.max(pd,1-u.sec.reduce((a,s)=>a+s.s,0)/u.sec.reduce((a,s)=>a+s.max,0));});mate.pos=mateAt.slice();mate.velocity=[0,0,0];isd.pos=[0,0,0];}
 return {guns:Object.fromEntries(at),flak:isd.flakBursts||0,pd,ff:mate.ffTaken||0,missiles:took.size,firingAt:[...firing]};
}
test('in the fleet battle the main guns are silent with a friend on the line, and the point defence is not',()=>{
 const x=[[5000,0,0]],clear=fight([5000,0,1500],x),held=fight([6500,0,0],x),before=fight([3000,0,0],x);
 assert.ok(clear.flak>0,'a clear line: the main guns fire');assert.equal(clear.ff,0,'and the friend beside it takes none of it');
 for(const [k,r] of [['beyond',held],['before',before]]){assert.equal(r.flak,0,k+': no main gun');assert.deepEqual(r.guns,{},k);assert.equal(r.ff,0,k);assert.ok(r.pd>0,k+': its point defence strikes the craft: '+r.pd);}
});
test('with two craft in reach the guns take the one whose line is clear, though the other is nearer',()=>{
 const r=fight([6500,0,0],[[4000,0,0],[5000,0,3000]]);assert.ok(r.flak>0);assert.deepEqual(r.firingAt,['x1']);assert.equal(r.ff,0);
});
test('a ship whose guns are held still launches its missiles at the craft',()=>{
 const key=Object.keys(F.designs).find(k=>[C.missileMaxRange(C.fleetUnit('q',k,plain(F.designs[k].p),1))].some(r=>r>6000&&r<60000)/* 2026-12-27: not a ship with proton torpedoes alone (60 km; the Acclamator, now the first in the list), which are never launched at craft */&&!F.designs[k].p.cls?.craft&&(F.designs[k].p.msl||0)>0);assert.ok(key,'a design with ship missiles');const r=fight([6500,0,0],[[4000,0,0]],{key,seconds:30}),c=fight([4000,0,2500],[[4000,0,0]],{key,seconds:30});
 assert.equal(r.flak,0);assert.ok(c.missiles>0);assert.ok(r.missiles>0,`${key}: ${r.missiles} rounds held, ${c.missiles} with a clear line`);
});
test('on the strategic map the same: held with a friend on the line, and the ship does not dodge for it; fired with the line clear, and the friend beside it takes none',()=>{
 const design=(key,p)=>({key,name:key,p:plain(p),info:{capital:false,sensor:1}}),row=design=>({design,air:[],ground:[],troops:0}),run=mateAt=>{
  const w=R.createWorld({region:'kuat',seed:17,sensors:false,designs:[design('isd',F.designs.imperial.p),design('mate',F.designs.procursator.p),design('x',craftP)],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[row('isd'),row('mate')],[row('x')]]});
  const us=[...w.units.values()],[isd,mate]=us.filter(u=>u.side===0),x=us.find(u=>u.side===1),base=isd.pos.slice(),put=()=>{for(const [u,p] of [[isd,[0,0,0]],[mate,mateAt],[x,[5000,0,0]]]){u.sys=isd.sys;u.pos=C.add(base,p);u.velocity=[0,0,0];u.yaw=0;}};
  assert.ok(C.craftUnit(x));for(const s of [...x.sec,...mate.sec]){s.max*=1e9;s.s=s.max;}mate.order={...mate.order,fire:false};let fired=0;for(let i=0;i<48;i++){put();R.tick(w,.25);if(isd.lastShot?.to===x.id)fired+=isd.lastShot.fired||0;}
  return {fired,ff:mate.ffTaken||0,dodge:!!isd.dodge,blocked:isd.blocked};};
 const clear=run([5000,0,1500]),held=run([6500,0,0]);assert.ok(clear.fired>0,'fires: '+JSON.stringify(clear));assert.equal(clear.ff,0);assert.deepEqual(held,{fired:0,ff:0,dodge:false,blocked:null});
});
