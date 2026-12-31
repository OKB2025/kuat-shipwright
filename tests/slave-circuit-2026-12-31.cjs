'use strict';
// 2026-12-31 従属回路 (user「あとネットワーク化してさらに人員を削減する「従属回路」パーツを追加して(ただ単艦での行動ができない)」「むしろ世代的に新しい従属回路として位置付ければいい」「親を持たず同じIDの従属回路でネットワーク化してる。みたいな」; docs/slave-circuit-2026-12-31.md):
// the older generations' part is a master's or a slave's, and a slave without its master does no more than its last order; from the third on ships of one id stand in for each other and the last one goes on alone.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const BASE='dreadnaught_vwing',FOE='munificent';
// The Dreadnaught's stored figures with a circuit that holds `share` of its posts, as fleetProfile writes them.
function design(key,ties,share=.86){const d=J(data.designs[BASE]);d.key=key;const p=d.p,need=(p.crewNeed||0)+(p.autoCrew||0);p.circuits=ties;p.circuitCrew=p.autoCrew=Math.floor(need*share);p.crewNeed=p.crewMax=need-p.autoCrew;p.modules.push({k:'circuit',name:'従属回路',w:900,hits:2,crew:0,size:27750,share:1,part:99999,at:.7,y:0,z:0,r:.03});return d;}
const M=[{form:'old',id:'A',role:'master'}],Sl=[{form:'old',id:'A',role:'slave'}],N=[{form:'net',id:'A',role:'peer'}];
const foe=()=>{const d=J(data.designs[FOE]);d.key=FOE;return d;};
// Own ships by group: [['master','slave'],['slave']]; the enemy stands gap m east. Everybody knows where everybody is.
function world(groups,{gap=30000,ai=false,foes=1,designs=[]}={}){
 const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[design('master',M),design('slave',Sl),design('peer',N),design('otherslave',[{form:'old',id:'B',role:'slave'}]),foe(),...designs],sides:[{faction:'republic',ai,start:0},{faction:'cis',ai:true,start:14}],
  fleets:[{ctgs:[{name:'c0',tgs:groups.map((g,i)=>({name:'g'+i,role:'line',deploy:{sys:8},ships:g.map((k,j)=>({design:k,name:k+i+j}))}))}]},{ctgs:[{name:'c1',tgs:[{name:'f',role:'line',deploy:{sys:8},ships:Array.from({length:foes},()=>({design:FOE}))}]}]}]});
 const G=s=>[...w.groups.values()].filter(g=>g.side===s),us=g=>g.units.map(id=>w.units.get(id));
 for(const s of [0,1])G(s).forEach((g,i)=>us(g).forEach((u,k)=>{u.pos=[s?gap:0,0,i*12000+k*3000];u.yaw=s?Math.PI:0;u.velocity=[0,0,0];}));
 for(const g of w.groups.values()){g.tf=null;g.inbound=null;}w.timers.ai=1e9;R.tick(w,.25);
 return {w,own:G(0),us,by:n=>[...w.units.values()].find(u=>u.name===n),foe:us(G(1)[0])[0],run:(s,f)=>{for(let t=0;t<s;t+=.25){R.tick(w,.25);f?.();}}};
}
const sink=(w,u)=>{u.dead=true;u.status='dead';u.fate='hull';};
const breakBridge=u=>u.p.modules.forEach((m,i)=>{if(m.k==='bridge')u.mods[i]=0;});

test('the generation decides the kind: up to the second a master or a slave, from the third a network without a master',()=>{
 const p=(techGen,circuit)=>({id:1,k:'slaveCircuit',c:[0,0,0],d:10,room:[10,10,10],techGen,...(circuit?{circuit}:{})});
 assert.equal(C.circuitForm(p(1)),'old');assert.equal(C.circuitForm(p(2)),'old');for(const g of [3,4,5,6])assert.equal(C.circuitForm(p(g)),'net');
 assert.equal(C.circuitRole(p(1)),'slave');assert.equal(C.circuitRole(p(1,{role:'master'})),'master');assert.equal(C.circuitRole(p(4,{role:'master'})),'peer','a new one has no master');
 assert.equal(C.circuitPosts(p(1)),500);assert.equal(C.circuitPosts(p(3)),200);
 assert.ok(C.circuitPowerW(p(1))/C.circuitPosts(p(1))<C.AUTO_W_PER_CREW/10,'far less power a post than the automation unit');
 assert.equal(C.circuitId(p(1)),'1');assert.equal(C.circuitId(p(1,{id:' ｋａｔａｎａ '})),'KATANA');assert.equal(C.circuitId(p(1,{id:'<b>x'})),'BX');assert.equal([...C.circuitId(p(1,{id:'カタナカタナカタナカタナカタナ'}))].length,C.SLAVE_CIRCUIT.idLen);
 assert.equal(C.cleanCircuit({id:'1',role:'slave'}),null);assert.deepEqual(J(C.cleanCircuit({id:'a',role:'master',x:1})),{id:'A',role:'master'});
});
test('any design may carry it, and what is set on it is kept',()=>{
 assert.equal(C.PARTS.slaveCircuit.group,'command');assert.ok(!C.PARTS.slaveCircuit.hidden);
 const raw=require(path.join(root,'tests/helpers/user-dreadnought.cjs')).ship(C),d=J(C.serialize(raw));d.parts.push({id:d.nextId++,k:'slaveCircuit',c:[455,92,0],d:30,room:[33,29,29],techGen:2,circuit:{id:'katana',role:'master',extra:1}},{id:d.nextId++,k:'slaveCircuit',c:[455,60,0],d:3,room:[3,3,3],techGen:4,circuit:{id:'1'}});
 const kept=C.deserialize(d).parts.filter(p=>p.k==='slaveCircuit');assert.deepEqual(kept.map(p=>p.circuit&&J(p.circuit)),[{id:'KATANA',role:'master'},undefined]);
 const again=C.serialize(C.deserialize(d)).parts.filter(p=>p.k==='slaveCircuit');assert.deepEqual(J(again[0].circuit),{id:'KATANA',role:'master'});
});
test('the posts it takes over: 86 % the old, 95 % the new, the automation unit what is left; never more than its volume holds',()=>{
 const f=(...a)=>J(C.machineCrew(...a));assert.deepEqual(f(16000,0,null),{circuit:0,all:0});assert.deepEqual(f(16000,0,{old:1e6,net:0}),{circuit:13800,all:13800});assert.deepEqual(f(16000,0,{old:0,net:1e6}),{circuit:15200,all:15200});
 assert.deepEqual(f(16000,0,{old:5000.7,net:0}),{circuit:5000,all:5000});assert.deepEqual(f(16000,1e9,{old:1e6,net:0}),{circuit:13800,all:15200});assert.deepEqual(f(16000,20*100,null),{circuit:0,all:100},'the automation unit alone as before');
 assert.deepEqual(f(100,0,{old:0,net:1e6},40),{circuit:60,all:60},'who sits in a seat stays');
});
test('a fleet of slaves needs a master of their id',()=>{
 assert.deepEqual(J(C.circuitMissing([Sl,Sl])),['A','A']);assert.deepEqual(J(C.circuitMissing([M,Sl,null])),[null,null,null]);assert.deepEqual(J(C.circuitMissing([[{form:'old',id:'B',role:'master'}],Sl])),[null,'A']);assert.deepEqual(J(C.circuitMissing([N,null])),[null,null]);
 assert.equal(C.circuitNeedsMaster([...Sl,...N]),false,'a ship that also has a new one is autonomous');
});
test('with its master near a slave fights as any ship; when he is lost it carries out its last order, then stops and only defends itself',()=>{
 const {w,by,foe,run,own}=world([['master','slave','slave']],{gap:14000}),m=by('master00'),s=by('slave01');
 assert.ok(s.linked&&!s.unled);assert.ok(!m.unled);foe.shield=foe.shieldMax=1e12;run(3);assert.equal(R.effectiveOrder(s,w).type,'attack');
 sink(w,m);run(.25);assert.ok(s.unled);assert.equal(s.lastOrder.type,'attack');assert.equal(s.lastOrder.target,foe.id);assert.match(C.fleetLossText(s),/指揮喪失/);
 assert.equal(R.orderUnit(w,s.id,{type:'move',point:[0,0,50000]}),false,'nobody passes it an order');R.orderGroup(w,own[0].id,{type:'move',point:[0,0,90000]});assert.equal(R.effectiveOrder(s,w).type,'attack','its group\'s new order does not reach it');
 run(2);assert.ok(!s.lastOrder.done);sink(w,foe);foe.out='x';run(.5);assert.ok(s.lastOrder.done);assert.equal(R.effectiveOrder(s,w).type,'hold');assert.ok(C.circuitSilent(s));assert.match(C.fleetLossText(s),/自衛のみ/);assert.ok(w.events.some(e=>/最後の命令を終えて停止/.test(e.text)));
});
test('its guns are silent then, and speak again when another master ties it',()=>{
 const {w,by,foe,run}=world([['master','slave'],['master']],{gap:14000}),m=by('master00'),m2=by('master10'),s=by('slave01');m2.pos=[-600000,0,0];foe.shield=foe.shieldMax=1e12;run(1);
 sink(w,m);run(.25);assert.ok(s.unled,'the other is more than 500 km away');s.lastOrder={type:'hold',done:true};s.firingAt=null;run(2);assert.equal(s.firingAt??null,null);
 m2.pos=[0,0,-9000];run(.25);assert.ok(!s.unled&&s.linked&&!s.lastOrder);assert.ok(w.events.some(e=>/指揮を回復/.test(e.text)));let fired=false;run(20,()=>{fired||=s.firingAt!=null;});assert.ok(fired);
});
test('a master without power, or whose bridge or circuit is gone, leads nobody; one of another id neither',()=>{
 for(const hurt of [breakBridge,u=>{u.mods[u.mods.length-1]=0;},u=>{u.out='電源喪失';u.powerLossDisabled=true;}]){const {by,run}=world([['master','slave']],{gap:400000});assert.ok(!by('slave01').unled);hurt(by('master00'));C.circuitStep([by('master00'),by('slave01')],u=>u.side);assert.ok(by('slave01').unled);}
 const {by}=world([['master','otherslave']],{gap:400000});assert.ok(by('otherslave01').unled);
});
test('a slave whose own bridge is gone is still run by its master; without him it is out of action',()=>{
 const {w,by,run}=world([['master','slave']],{gap:400000}),s=by('slave01');breakBridge(s);run(.5);assert.equal(C.fleetOutReason(s),null);assert.ok(!s.out);assert.equal(C.bridgeLost(s),false);
 sink(w,by('master00'));run(.25);assert.equal(s.out,'艦橋喪失');
});
test('the new kind: whichever ship sinks the others go on, one takes over for another\'s lost bridge, and the last is autonomous',()=>{
 const {w,by,run,foe}=world([['peer','peer','peer']],{gap:14000}),[a,b,c]=['peer00','peer01','peer02'].map(by);foe.shield=foe.shieldMax=1e12;run(1);assert.ok(a.linked&&b.linked&&c.linked);
 breakBridge(b);run(.25);assert.ok(!b.out);sink(w,a);run(.25);assert.ok(!b.unled&&!c.unled&&!b.out&&b.linked);assert.ok(!c.linked,'the other has no bridge to lead with');
 sink(w,b);run(.5);assert.ok(!c.unled&&!c.out);assert.equal(R.effectiveOrder(c,w).type,'attack','it fights on by itself');
 const one=world([['peer']],{gap:400000}),u=one.by('peer00');breakBridge(u);assert.equal(C.fleetOutReason(u),'艦橋喪失','alone, one mostly run by machines is lost with its bridge, as one with automation units');
});
test('the circuit shot away leaves too few hands',()=>{
 const {by,run}=world([['master','slave']],{gap:400000}),s=by('slave01');s.mods[s.mods.length-1]=0;assert.ok(C.fleetCrewRatio(s)<C.FLEET_MIN_CREW);assert.match(C.fleetOutReason(s),/操艦不能/);
});
test('slaves jump with their master or not at all',()=>{
 const {w,own,by}=world([['master','slave'],['slave','slave'],['slave','munificent']],{gap:4000000});const go=w.sector.systems.findIndex((x,i)=>i!==8&&R.routeCost?.(w.sector,8,i)<Infinity),dest=go>=0?go:7;
 const r=R.orderJump(w,own[1].id,dest);assert.equal(r.ok,false);assert.match(r.why,/親/);
 const ok=R.orderJump(w,own[0].id,dest);assert.ok(ok.ok,ok.why);assert.ok(own[0].spool&&own[0].units.length===2);assert.ok(own[1].spool,'a group of his slaves alone goes with him');assert.ok(!own[2].spool,'one with other ships in it does not');
});
test('his group gone first, the group of slaves keeps his order and comes after him; after the arrival it is tied to him alone again',()=>{
 const {w,own,by}=world([['master','slave'],['slave','slave']],{gap:4000000});assert.ok(R.orderJump(w,own[0].id,7).ok);const h=own[1],late=h.units.map(id=>w.units.get(id));assert.ok(h.spool);
 let gone=null,here=null;for(let t=0;t<900&&!here;t+=.25){if(!gone)for(const u of late)u.hyperE=0;/* its drives are not charged until he has left */else if(w.time>gone+5)for(const u of late)if(u.sys===8)u.hyperE=1e40;R.tick(w,.25);if(!gone&&own[0].sys==null){gone=w.time;assert.equal(h.sys,8);}if(gone&&h.sys===8)assert.ok(late.every(u=>!u.unled),'at '+w.time);if(gone&&h.sys!=null&&h.sys!==8)here=w.time;}
 assert.ok(gone,'the master left');assert.ok(here,'the slaves came after him');assert.equal(h.sys,own[0].sys);R.tick(w,.25);assert.ok(late.every(u=>u.sys===h.sys));assert.equal(h.circuitFollow,undefined);
});
test('a wrecked compartment kills only those at its posts that no circuit holds',()=>{
 const lost=key=>{const {w,own,us}=world([[key]],{designs:[]}),u=us(own[0])[0],i=u.p.modules.findIndex(m=>m.crew>500),was=u.crew;C.combatModuleDamage({rand:()=>.5,out(){},ev(){}},u,i,1e12,1,'fire');return [was-u.crew,u.p.modules[i].crew,u.p.crewNeed/(u.p.crewNeed+(u.p.circuitCrew||0))];};
 const [dead,posts,share]=lost('slave');assert.ok(Math.abs(dead-posts*.7*share)<1,`${dead} of ${posts}`);
});
test('a master lost while they make ready: the others go, his slaves stay',()=>{
 const {w,own,by,run}=world([['master','slave','munificent']],{gap:4000000});assert.ok(R.orderJump(w,own[0].id,7).ok);run(1);sink(w,by('master00'));run(.5);
 assert.equal(own[0].units.map(id=>w.units.get(id)).filter(u=>!u.dead).map(u=>u.name).join(),'munificent02');assert.ok(own[0].spool);assert.ok(by('slave01').unled);assert.notEqual(by('slave01').group,own[0].id);
});
test('a design without the part is as it was',()=>{
 const u=C.fleetUnit?C.fleetUnit('x',BASE,J(data.designs[BASE]).p,0):null;if(u){assert.equal(C.circuitStep([u]).length,0);assert.equal(u.linked,undefined);assert.equal(u.unled,undefined);assert.equal(C.circuitSilent(u),false);}
 const kinds=C.modelKinds(),before=kinds.replace(',slaveCircuit','');assert.notEqual(kinds,before);assert.ok(C.profileModelKey(before),'the stored rows made before this part keep their key');
});
// The Katana type (the Republic's Dreadnaught with an old circuit), as shipped.
const zlib=require('node:zlib'),fs=require('node:fs'),raw=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',k+'.json.gz'))));
test('the Katana type: the Dreadnaught as it was, but for the circuit, its heat and the dark hull; about 2,200 aboard',()=>{
 const base=raw('dreadnaught_vwing'),strip=d=>{const parts=d.parts.filter(p=>p.k!=='slaveCircuit').map(({paint,...p})=>p),{name,nextId,paint,deckHeatM3,...rest}=d;return JSON.stringify({...rest,parts});};
 for(const [k,role] of [['katana','master'],['dreadnaught_katana','slave']]){
  const d=raw(k);assert.equal(strip(d),strip(base),k);const x=d.parts.filter(p=>p.k==='slaveCircuit');assert.equal(x.length,1);assert.equal(C.circuitId(x[0]),'KATANA');assert.equal(C.circuitRole(x[0]),role);
  const p=data.designs[k].p,b=data.designs.dreadnaught_vwing.p;assert.ok(p.crewNeed>2100&&p.crewNeed<2300,k+' '+p.crewNeed);assert.ok(b.crewNeed>15000);assert.deepEqual(J(p.circuits),[{form:'old',id:'KATANA',role}]);
  assert.equal(p.guns?.length,b.guns?.length);
 }
 assert.deepEqual(J(C.circuitMissing([data.designs.dreadnaught_katana.p.circuits])).filter(Boolean),['KATANA']);assert.deepEqual(J(C.circuitMissing([data.designs.dreadnaught_katana.p.circuits,data.designs.katana.p.circuits])).filter(Boolean),[]);
});
const CIS_SHIPS=['munificent','recusant','providence','invisible_hand','dh_omni','lucrehulk','lucrehulk_transport'];
test('a droid crew: the same posts, two in a hundred people, no quarters for the rest; kept with the design, none unless chosen',()=>{
 const of=kind=>{const d=C.deserialize(raw('dreadnaught_vwing'));if(kind)d.crewKind=kind;return d;},a=of(),b=of('droid'),A=C.computeStats(a),B=C.computeStats(b);
 assert.equal(A.crewDroids||0,0);assert.equal(A.crew,B.crew);assert.ok(Math.abs((B.crew-B.crewDroids)/B.crew-.02)<.001);assert.ok(B.crewOfficers<=B.crew-B.crewDroids);assert.equal(A.cost,B.cost);
 assert.equal(C.deserialize(J(C.serialize(b))).crewKind,'droid');assert.equal('crewKind' in J(C.serialize(a)),false);assert.ok((B.habit??1)>=(A.habit??1),"more room for each of the people");
 // 2026-12-31 09:23 (user「入れて、連合の艦にも載せる」): the Separatist warships are crewed by droids now; every other design keeps its people.
 for(const f of fs.readdirSync(path.join(root,'assets/source/examples'))){const k=f.replace(/\.json\.gz$/,'');if(k!==f)assert.equal(raw(k).crewKind,CIS_SHIPS.includes(k)?'droid':undefined,k);}
});
test('the Separatist warships: one new circuit of one network, a droid crew, a few people; nobody is left without orders',()=>{
 for(const k of CIS_SHIPS){const d=raw(k),x=d.parts.filter(p=>p.k==='slaveCircuit'),p=data.designs[k].p;assert.equal(x.length,1,k);assert.equal(C.circuitForm(x[0]),'net',k);assert.equal(C.circuitId(x[0]),'CIS',k);
  assert.deepEqual(J(p.circuits),[{form:'net',id:'CIS',role:'peer'}],k);const posts=p.crewNeed+p.autoCrew;assert.ok(p.circuitCrew/posts>.949&&p.circuitCrew/posts<=.95,k+' '+p.circuitCrew+'/'+posts);
  assert.deepEqual(J(C.circuitMissing([p.circuits])).filter(Boolean),[],k+' sails alone');assert.ok(p.modules.some(m=>m.k==='circuit'),k);}
});
test("an automatic fleet is measured by its posts: the Separatists' is no larger for the hands their circuits save",()=>{
 const {run}=require('./helpers/trial-page.cjs')(root);run(`voy.store[CADRE_KEY]={version:1,list:[]};voyStoreSave=(k,o)=>{voy.store[k]=o;return Promise.resolve(true);};voyEnsureExamples();`);
 const of=f=>JSON.parse(run(`JSON.stringify((()=>{const l=voyObShips(voyAutoOrbat('${f}','standard',R.rng(7))).map(sh=>voyShipDemand(sh)),n=k=>l.reduce((a,x)=>a+x[k],0);return {ships:l.length,people:n('people'),posts:n('posts'),cap:VOY_SCALES.standard.people};})())`));
 const c=of('cis'),e=of('empire');assert.ok(c.posts<=c.cap&&c.posts>c.cap*.8,JSON.stringify(c));assert.ok(c.people<c.posts*.7,'far fewer aboard '+JSON.stringify(c));assert.equal(e.people,e.posts,'nothing changes without a circuit');
});
test('no slave in a fleet the game puts together itself',()=>{const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),f=app.slice(app.indexOf('function voyAutoOrbat('),app.indexOf('function voyAutoOrbat(')+900);assert.equal((f.match(/circuitNeedsMaster/g)||[]).length,2);});
test('the screens: the setup, the sortie and the missions all ask for the master',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.ok((app.match(/voyCircuitWhy\(/g)||[]).length>=5);for(const k of ["circuitId:'set:従属回路'","circuitRole:'set:従属回路'","it.k==='slaveCircuit'&&selSingle()"])assert.ok(app.includes(k),'the settings window has it: '+k);for(const s of ['data-circuit-id','data-circuit-role','data-crew-kind'])assert.ok(app.includes(s),s);
});
