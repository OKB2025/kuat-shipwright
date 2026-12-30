'use strict';
// 2026-12-28: docs/fleet-roles-relief-2026-12-28.md. A fleet has groups that fight, a reserve and an escort for its supply line; a group short of fuel or gas is relieved, fills up behind the battle and is the reserve then. Nothing gets to a ship that no supply line reaches.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const designs=ks=>[...new Set(ks)].map(k=>{const d=J(data.designs[k]);d.key=k;return d;}),drain=(u,k)=>{const f=C.shipFuelState(u);f.fuelEnergyJ=f.capacityJ*(1-k);},share=u=>C.shipFuelGauge(u).share,S='munificent';
// Two fleets in system 8, the second `gap` m east of the first, every group of `per` ships.
function field({a=2,b=1,per=1,roles=[],gap=30000,ai=[true,true],seed=5}={}){
 const w=R.createWorld({region:'kuat',seed,designs:designs([S]),sides:ai.map((x,i)=>({faction:'cis',ai:x,start:i?14:0})),fleets:[a,b].map((n,s)=>({ctgs:[{name:'c'+s,tgs:Array.from({length:n},(_,i)=>({name:`g${s}${i}`,role:s?'line':roles[i]||'line',deploy:{sys:8},ships:Array.from({length:per},()=>({design:S}))}))}]}))}),G=s=>[...w.groups.values()].filter(g=>g.side===s);
 for(const s of [0,1])G(s).forEach((g,i)=>g.units.forEach((id,k)=>{const u=w.units.get(id);u.pos=[s?gap:0,0,i*12000+k*3000];u.yaw=s?Math.PI:0;u.velocity=[0,0,0];C.laserGasStart(u);}));
 for(const g of w.groups.values()){g.tf=null;g.inbound=null;}w.timers.ai=1e9;R.tick(w,.25);for(const u of w.units.values())R.shareContact?.(w,u);return {w,G,B:w.battles.get(8),us:g=>g.units.map(id=>w.units.get(id))};
}
const sure=w=>{w.sensors=false;};/* everybody knows where everybody is */
const tick=(w)=>R.reliefTick(w,8,R.systemUnits(w,8));

// 2026-12-28 user「互角なら有力な予備部隊を投入しつつ戦ってた艦艇を下げたりするべきだし劣勢ならむしろ牽制や逆襲に使いつつ撤退を支援するべきでは？ 移動と攻撃に各部隊を使う感じ」
const brain=w=>{w.timers.ai=0;R.tick(w,.25);w.timers.ai=1e9;},force=(w,s=0)=>w.battles.get(8).force[s].st;
test('stronger: the reserve stays behind with its guns silent, and goes in when those in front are worn down',()=>{
 const {w,G,us}=field({a:3,b:1,roles:['line','line','reserve']});sure(w);const [f0,f1,r]=G(0);tick(w);assert.equal(force(w),'strong');assert.equal(R.reliefOn(w,r).st,'wait');assert.equal(R.groupOrder(w,r).type,'hold');
 for(let i=0;i<8;i++)R.tick(w,.25);assert.equal(us(r)[0].firingAt??null,null);
 us(f0)[0].dead=true;us(f0)[0].status='dead';tick(w);assert.equal(R.reliefOn(w,r).st,'in');assert.ok(w.events.some(e=>/予備を投入$/.test(e.text)));assert.equal(R.reliefOn(w,f1),null);
});
test('between equals the reserve comes up to just outside the guns with its shields raised, and goes in once the lines are in fire',()=>{
 const {w,G,us}=field({a:3,b:3,roles:['line','line','reserve'],gap:30000});sure(w);const [f0,f1,r]=G(0),front=[f0,f1].flatMap(us),B=w.battles.get(8);for(const u of us(r))u.pos=[-6000,0,u.pos[2]];/* 6 km behind the others: abreast of them, as it was, it has come as far as it comes (#470) and centimetres decide */tick(w);assert.equal(force(w),'even');assert.equal(R.reliefOn(w,r).st,'wait');assert.equal(r.relief.go,true,'it comes up');
 for(const u of us(r))u.pos=[12000,0,u.pos[2]];tick(w);assert.equal(r.relief.go,false,'18 km off it stands');assert.equal(R.reliefOn(w,r).st,'wait');
 tick(w);assert.equal(R.reliefOn(w,r).st,'wait','not yet: nobody has fired');/* 2026-12-30 expectation changed (docs/reserve-comes-2026-12-30.md): it goes in when the lines are in fire; it was when the shields of ours were under .6 on the mean, and those in front were lost by then */for(const u of front){u.shield=u.shieldMax;delete u.stowed;u.firingAt=us(G(1)[0])[0].id;}tick(w);
 /* 2026-12-30 (docs/long-battles-2026-12-30.md, rule 3) so it is in a siege, and where a side is short of his strength; in a long exchange the front holds and falls back ship by ship, and the reserve waits till it is worn, but no longer */
 assert.equal(R.reliefOn(w,r).st,'wait','the front is whole');for(const u of front)u.shield=u.shieldMax*.58;tick(w);assert.equal(R.reliefOn(w,r).st,'in','the front is worn');assert.ok(front.every(u=>u.raised===B.t0));
});
test('...where no long exchange is fought (a siege) it goes in as soon as the lines are in fire',()=>{
 const was=R.LONG.on;R.LONG.on=false;try{const {w,G,us}=field({a:3,b:3,roles:['line','line','reserve'],gap:30000});sure(w);const [f0,f1,r]=G(0),front=[f0,f1].flatMap(us);tick(w);assert.equal(R.reliefOn(w,r).st,'wait');for(const u of front){u.shield=u.shieldMax;delete u.stowed;u.firingAt=us(G(1)[0])[0].id;}tick(w);assert.equal(R.reliefOn(w,r).st,'in');}finally{R.LONG.on=was;}
});
// 2026-12-30 (docs/reserve-comes-2026-12-30.md) With the reserve in the line nobody waits to change places.
test('a worn group goes back though no reserve waits, one at a time, fills its shields and is the reserve; not the whole line, nor most of it',()=>{
 const {w,G,us}=field({a:3,b:3,roles:['line','line','reserve'],gap:12000});sure(w);const [f0,f1,r]=G(0),all=[f0,f1,r].flatMap(us);tick(w);for(const u of all){u.shield=u.shieldMax;delete u.stowed;u.firingAt=us(G(1)[0])[0].id;}tick(w);tick(w);assert.equal(R.reliefOn(w,r).st,'in');
 for(const g of [f0,f1])for(const u of us(g))u.shield=u.shieldMax*.3;tick(w);const back=[f0,f1].filter(g=>R.reliefOn(w,g)?.st==='out');assert.equal(back.length,1,'one at a time');assert.ok(w.events.some(e=>/シールドが減ったため後方へ下がる$/.test(e.text)));assert.equal(R.reliefOn(w,r).st,'in');
 const g=back[0];for(const u of us(g)){u.pos=[-60000,0,u.pos[2]];u.shield=u.shieldMax;u.firingAt=u.underFire=null;}tick(w);assert.notEqual(R.reliefOn(w,g)?.st,'out','whole again it is no longer out');
 const two=field({a:2,b:2,roles:['line','line'],gap:12000});sure(two.w);const l=two.G(0);tick(two.w);for(const u of l.flatMap(two.us)){u.shield=u.shieldMax*.3;delete u.stowed;u.raised=two.B.t0;u.firingAt=two.us(two.G(1)[0])[0].id;}tick(two.w);assert.ok(l.every(g=>!R.reliefOn(two.w,g)),'half of the strength is too much to spare');
});
test('a ship whose shields are down falls back, its guns silent, and comes again when they are up; no more than half of them at a time (2026-12-30, the long exchange: a third before)',()=>{
 const {w,G,us}=field({a:2,b:2,per:3,gap:12000});sure(w);const l=G(0).flatMap(us),a=l[0];for(const u of l){u.shield=u.shieldMax;delete u.stowed;}tick(w);assert.ok(l.every(u=>!u.drawn));for(const u of l.slice(0,4))u.shield=u.shieldMax*.05;tick(w);const back=l.filter(u=>u.drawn);assert.equal(back.length,3);
 const u=back[0],o=R.effectiveOrder(u,w);assert.equal(o.type,'move');assert.ok(o.point[0]<u.pos[0],'away from the enemy');u.shield=u.shieldMax*.96;tick(w);assert.ok(!u.drawn);void a;
});
test('weaker: the groups that can get clear run, one covers them and goes last; one with no way out fights on',()=>{
 const {w,G,us}=field({a:2,b:4,gap:75000,roles:['line','reserve']});sure(w);brain(w);const r=G(0).find(x=>x.role==='reserve'),g=G(0).find(x=>x!==r);tick(w);assert.equal(force(w),'weak');assert.equal(R.reliefOn(w,g).st,'leave');assert.equal(R.reliefOn(w,r).st,'cover');assert.ok(w.events.some(e=>/味方の撤退を援護$/.test(e.text)));
 const u=us(g)[0];assert.equal(R.effectiveOrder(u,w).type,'move');for(let i=0;i<8;i++)R.tick(w,.25);assert.ok(u.runOff&&u.stowed,'its shields are stowed for the run');u.pos=[-400000,0,0];tick(w);assert.equal(R.reliefOn(w,r).st,'leave','the others are clear: it goes too');assert.ok(g.spool||g.waitJump,'far off it charges its drives');
 const near=field({a:2,b:4,gap:9000,roles:['line','reserve']});sure(near.w);brain(near.w);tick(near.w);assert.ok(near.G(0).every(x=>R.reliefOn(near.w,x)?.st!=='leave'));
});
test('at a home system the computer stands: it goes only when half of what it had is lost, or the enemy is out of all proportion',()=>{
 for(const home of [true,false]){const {w,G,us}=field({a:2,b:4,gap:75000,roles:['line','reserve']});sure(w);w.sides[0].home=home?[8]:[3];brain(w);tick(w);assert.equal(R.guards(w,0,8),home);assert.equal(force(w)==='weak',!home);assert.equal(G(0).some(g=>['leave','cover'].includes(R.reliefOn(w,g)?.st)),!home);
  if(home){const u=us(G(0)[0])[0];u.dead=true;u.status='dead';tick(w);tick(w);assert.equal(force(w),'weak','half of it is gone');}}
 const h=field({a:1,b:8,gap:75000});sure(h.w);h.w.sides[0].home=[8];brain(h.w);tick(h.w);assert.equal(force(h.w),'weak','eight to one');
});
test('how a battle stands is judged from the enemy that is seen, and the adjutant proposes the same moves to the player',()=>{
 const {w,G,us}=field({a:2,b:4,gap:75000,ai:[false,true]});sure(w);tick(w);assert.equal(force(w),'weak');assert.ok(G(0).every(g=>!R.reliefOn(w,g)),'nothing is done unasked');
 const A=R.advise(w,0,8);assert.equal(A.st,'weak');assert.deepEqual(J(A.moves.map(m=>m.do)).sort(),['cover','leave']);assert.equal(R.takeAdvice(w,0,8),2);assert.deepEqual(J(G(0).map(g=>R.reliefOn(w,g).st)).sort(),['cover','leave']);
 const h=field({a:2,b:4,gap:75000,ai:[false,true]});h.w.sensors=true;for(const sd of h.w.sides){sd.tc?.clear?.();}tick(h.w);assert.notEqual(h.w.battles.get(8).force?.[0]?.st,'weak','unseen, they do not count');void us;
});
test('a side told to throw everything in keeps to the old way',()=>{const {w,G}=field({a:3,b:3,roles:['line','line','reserve']});sure(w);w.sides[0].allIn=true;for(const g of G(0))delete g.relief;tick(w);assert.ok(G(0).every(g=>!R.reliefOn(w,g)));});
test('a group short of fuel or gas is relieved, goes back once the other is there, fills up and is the reserve',()=>{
 for(const what of ['fuel','gas']){const {w,G,us}=field({a:3,b:1,roles:['line','line','reserve']});sure(w);const [f0,,r]=G(0),u=us(f0)[0],foe=us(G(1)[0])[0];tick(w);assert.equal(R.reliefOn(w,r).st,'wait');
  if(what==='fuel')drain(u,.25);else u.laserGas=u.p.systems.laserGasSeconds*.1;tick(w);assert.equal(R.reliefOn(w,f0).st,'next',what);assert.equal(R.reliefOn(w,r).st,'in');
  for(const x of us(r))x.pos=[-90000,0,0];tick(w);assert.equal(R.reliefOn(w,f0).st,'next','it stays till the other is there');for(const x of us(r))x.pos=[foe.pos[0]-33000,0,foe.pos[2]];tick(w);assert.equal(R.reliefOn(w,f0).st,'out');
  C.shipFuelFill(u);u.laserGas=u.p.systems.laserGasSeconds;tick(w);assert.equal(R.reliefOn(w,f0).st,'wait');}
});
test('tankers come up behind a battle, not to a ship under the enemy or one that fires, and not where the line does not reach',()=>{
 const {w,G,us}=field({a:2,b:1}),sp=w.sides[0].supply,[p,q]=G(0).map(g=>us(g)[0]);sure(w);/* 2026-12-28 the lines go by the enemies found (docs/unseen-enemy-2026-12-28.md) */R.supplyLines(w);assert.ok(R.supplyFront(sp,8)&&!sp.lines.has(8));for(const u of [p,q]){drain(u,.5);u.laserGas=0;u.firingAt=null;}p.pos=[-60000,0,0];q.pos=[0,0,12000];const q0=share(q);
 const step=()=>R.fuelTick(w,w.sides[0],10,new Map());step();assert.ok(share(p)>.5005&&p.laserGas>0);assert.ok(share(q)===q0&&q.laserGas===0,'30 km from the enemy');
 const had=share(p);p.firingAt='x';step();assert.equal(share(p),had);p.firingAt=null;sp.front.delete(8);step();assert.equal(share(p),had);
});
test('short of the enemy\'s strength, but not lost, the reserve joins the first salvo',()=>{const {w,G}=field({a:3,b:4,roles:['line','line','reserve'],gap:60000});sure(w);const r=G(0)[2];tick(w);assert.equal(force(w),'even');assert.equal(R.reliefOn(w,r).st,'in');});
test('a group whose shields have worn down changes places with the reserve and is ready again only when they are up',()=>{
 const {w,G,us}=field({a:3,b:1,roles:['line','line','reserve']});sure(w);const [f0,,r]=G(0),u=us(f0)[0];u.shield=u.shieldMax;delete u.stowed;tick(w);assert.equal(R.reliefOn(w,f0),null);u.shield=u.shieldMax*.3;tick(w);assert.equal(R.reliefOn(w,f0).st,'next');assert.equal(R.reliefOn(w,r).st,'in');assert.ok(w.events.some(e=>/シールドの減った/.test(e.text)));
 f0.relief.st='out';u.pos=[-90000,0,0];tick(w);assert.equal(R.reliefOn(w,f0).st,'out');u.shield=u.shieldMax*.9;tick(w);assert.equal(R.reliefOn(w,f0).st,'wait');
});
test('without a jump home left it is relieved sooner where no tanker comes',()=>{const {us,G}=field(),u=us(G(0)[0])[0];drain(u,.5);assert.ok(R.jumpShare(u)<.1,'2026-12-30 a jump takes 3 % of her tank (docs/hyper-charge-weight-2026-12-30.md), not half of it');assert.equal(R.shipSpent(u,false).short,false);u.p=J(u.p);u.p.grid.Dj*=600;assert.ok(R.jumpShare(u)>.4,`${R.jumpShare(u)}`);assert.equal(R.shipSpent(u,true).short,false);assert.equal(R.shipSpent(u,false).short,true);});
test('all in and no end to it: one group after another goes back to fill up',()=>{const {w,G,us,B}=field({a:3,b:3});sure(w);R.supplyLines(w);for(const u of w.units.values())drain(u,.55);tick(w);assert.ok(G(0).every(g=>!R.reliefOn(w,g)));B.t0=w.time-R.RELIEF.long-1;tick(w);tick(w);assert.equal(G(0).filter(g=>R.reliefOn(w,g)?.st==='out').length,1);});
test('with its guns dry a group does not stand there: it goes back to the tankers, all of them if need be; where none come it leaves',()=>{
 for(const n of [1,3]){const {w,G,us}=field({a:n,b:3});sure(w);w.sides[0].home=[8];R.supplyLines(w);tick(w);for(const g of G(0))for(const u of us(g))u.laserGas=0;tick(w);assert.ok(G(0).every(g=>R.reliefOn(w,g)?.st==='out'),`${n}: ${G(0).map(g=>R.reliefOn(w,g)?.st)}`);assert.equal(R.effectiveOrder(us(G(0)[0])[0],w).type,'move');
  for(const g of G(0))for(const u of us(g))u.laserGas=u.p.systems.laserGasSeconds;tick(w);tick(w);assert.ok(G(0).some(g=>['wait','in'].includes(R.reliefOn(w,g)?.st)),'filled up it comes again');}
 const {w,G,us}=field({a:2,b:3,gap:75000});sure(w);w.sides[0].supply.front?.clear?.();for(const g of G(0))for(const u of us(g))u.laserGas=0;tick(w);assert.ok(G(0).every(g=>R.reliefOn(w,g)?.st==='leave'),G(0).map(g=>R.reliefOn(w,g)?.st).join());
 const p=field({a:2,b:3,gap:75000,ai:[false,true]});sure(p.w);p.w.sides[0].supply.front?.clear?.();for(const g of p.G(0))for(const u of p.us(g))u.laserGas=0;tick(p.w);assert.ok(p.G(0).every(g=>!R.reliefOn(p.w,g)));assert.ok(['leave'].every(k=>R.advise(p.w,0,8).moves.some(m=>m.do===k)));
});
test('what the player orders himself stands',()=>{
 const {w,G,us}=field({a:3,b:1,ai:[false,true]});sure(w);const [g]=G(0);R.orderGroup(w,g.id,{type:'attack',target:us(G(1)[0])[0].id});drain(us(g)[0],.1);tick(w);assert.equal(R.reliefOn(w,g),null);
 assert.ok(R.orderRelief(w,g.id,'out'));assert.equal(R.reliefOn(w,g).st,'out');assert.ok(R.orderRelief(w,g.id,'in'));assert.equal(R.reliefOn(w,g).st,'in');assert.equal(R.orderRelief(w,G(1)[0].id,'out'),false);assert.ok(R.orderGroup(w,g.id,{role:'reserve'})&&g.role==='reserve');assert.equal(R.orderGroup(w,g.id,{role:'none'}),false);
});
test('the computer divides a fleet of four groups, and leaves one of two as it is',()=>{
 for(const [n,want] of [[2,0],[3,1],[5,1]]){const {w,G}=field({a:n,b:1}),gs=G(0);R.divideFleet(w,0,gs);const k=r=>gs.filter(g=>g.role===r).length;assert.ok(want?k('reserve')>=1:k('reserve')===0,`${n}: ${gs.map(g=>g.role)}`);assert.equal(k('escort'),n>=4?1:0);assert.ok(k('line')>=1);}
});
test('an escort on the line keeps the enemy next door off the tankers',()=>{
 const {w,G}=field({a:2,b:1,roles:['line','escort']}),sp=w.sides[0].supply,S0=w.sector,x=[...sp.lines.keys()].find(y=>S0.systems[y].links.length),[,e]=G(0);const y=S0.systems[x].links.map(i=>S0.edges[i]).map(q=>q.a===x?q.b:q.a)[0];
 const [foe]=G(1);foe.sys=y;for(const id of foe.units)w.units.get(id).sys=y;sp.harass.clear();const run=()=>{for(let i=0;i<30;i++)R.supplyHarass(w,w.sides[0],10);return sp.harass.get(x)||0;};R.supplyLines(w);const bare=run();assert.ok(bare>.1,`${bare}`);
 e.sys=x;for(const id of e.units)w.units.get(id).sys=x;sp.harass.clear();assert.equal(run(),0);
});
