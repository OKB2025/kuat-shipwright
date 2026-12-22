// 2026-12-18 #127 J12-c-1 (user「自分の設計でつなぐ」): in a fleet battle a ship's planned air load of the player's own craft designs goes up one
// craft at a time (Core fleetAirSetup, which until now only took the catalogue types of FLEET_AIR.roles, all of them discarded examples).
// Whether a craft strikes ships or flies as a fighter is read from what its design carries (user 2026-12-11「各機体は…設計上の適性を持って判断される」):
// strike stores on its stations make it a strike craft (fleetAirRole), none a fighter. The craft here are made in the test (no craft example exists).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v)),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function craft(strike){const L=12,s=C.newShip({L,W:6,H:4,assembly:true},strike?'Own strike craft':'Own fighter');C.placePart(s,'struct',[L/2,2,0],[L*.7,3,3],{form:'box'});if(strike)C.placeFit(s,'cpylon',[L/2,.5,1.5],[0,-1,0]);const S=C.computeStats(s);return {s,S,p:C.fleetProfile(S,s.name,s)};}
const F=craft(false),S=craft(true);
function battle(){const a=C.fleetUnit('a','dreadnaught',plain(D.dreadnaught.p),0),z=C.fleetUnit('z','dreadnaught',plain(D.dreadnaught.p),1);a.pos=[-30000,0,0];z.pos=[30000,0,0];z.yaw=Math.PI;const B=C.fleetBattle([a,z],true);B.seed=3;return B;}

test('a craft\'s job is read from what its design carries: strike stores make it a strike craft, none a fighter',()=>{
 assert.equal(F.p.cls?.craft,true);assert.equal(S.p.cls?.craft,true);
 assert.equal(F.p.stations.length,0);assert.equal(C.fleetAirRole({p:F.p},'dsnF'),'fighter');
 assert.equal(S.p.stations.length,1);assert.equal(C.fleetAirRole({p:S.p},'dsnS'),'strike');
});

test('fleetAirSetup takes a craft of the player\'s own design by its key; strike craft go up with fighters as their escort',()=>{
 const B=battle(),air=C.fleetAirSetup(B,[{home:'a',type:'dsnF',count:12},{home:'a',type:'dsnS',count:6},{home:'z',type:'dsnF',count:12}],{dsnF:{p:F.p},dsnS:{p:S.p}},{});
 const mine=air.squadrons.filter(q=>q.home==='a'),theirs=air.squadrons.filter(q=>q.home==='z');
 assert.equal(mine.reduce((n,q)=>n+q.size,0),18);assert.equal(theirs.reduce((n,q)=>n+q.size,0),12);
 const strike=mine.find(q=>q.bomber);assert.ok(strike&&strike.escorted,'a strike group with its escort');assert.ok(strike.mix.filter(x=>x.bomber).every(x=>x.key==='dsnS'));assert.ok(strike.mix.filter(x=>!x.bomber).every(x=>x.key==='dsnF'));
 assert.ok(theirs.every(q=>!q.bomber),'a fighter design makes no strike group');
 const none=C.fleetAirSetup(battle(),[{home:'a',type:'dsnX',count:4}],{dsnF:{p:F.p}},{});assert.equal(none.squadrons.length,0,'a key with no profile stays aboard');
});

test('in the battle the craft come out of the carrier one by one: the strike craft with their stores, the fighters for the air',()=>{
 const B=battle();C.fleetAirSetup(B,[{home:'a',type:'dsnF',count:12},{home:'a',type:'dsnS',count:6},{home:'z',type:'dsnF',count:12}],{dsnF:{p:F.p},dsnS:{p:S.p}},{});
 const seen=new Map();for(let i=0;i<4*600;i++){C.fleetTick(B,.25);for(const u of B.units)if(u.sortie&&!seen.has(u.id))seen.set(u.id,u);}
 const out=[...seen.values()],strike=out.filter(u=>u.team===0&&u.sortie.bomber);
 assert.ok(strike.length>0,'strike craft went up');assert.ok(strike.every(u=>u.sortie.mission==='strike'&&u.sortie.key==='dsnS'&&u.sortie.stores.length>0),'each with the stores of its stations');
 assert.ok(out.some(u=>u.team===1&&!u.sortie.bomber&&u.sortie.mission==='air'),'the other side\'s fighters went up');
 assert.ok(out.every(u=>u.p.cls?.craft),'each a craft unit of its own');
 assert.ok(new Set(out.filter(u=>u.team===0).map(u=>u.id)).size===out.filter(u=>u.team===0).length,'each craft a unit with its own id');
});

test('a ship whose wings fly as craft sends no counted wing up; a ship given none still does (the old model, for battles given no wings)',()=>{
 const run=withWings=>{const B=battle(),a=B.units[0];a.p.slots=24;a.order={...a.order,launch:true};if(withWings)C.fleetAirSetup(B,[{home:'a',type:'dsnF',count:6},{home:'a',type:'dsnS',count:6}],{dsnF:{p:F.p},dsnS:{p:S.p}},{});for(let i=0;i<4*(withWings?600:120);i++)C.fleetTick(B,.25);return {launched:a.launched,air:a.air,craft:B.units.filter(u=>u.sortie&&u.team===0).length,flies:C.fleetAirFlies(B,a)};};
 const own=run(true),old=run(false);
 assert.equal(own.flies,true);assert.equal(own.launched,0,'no counted craft go up beside the real ones');assert.equal(own.air,0);assert.ok(own.craft>0,'its own craft went up');
 assert.equal(old.flies,false);assert.ok(old.launched>0,'the counted wing still launches where no wings were given');
});

test('the craft come up the decks and out the doors by the counted wing\'s rules: ready on deck, refilled at the deck feed, through open doors only',()=>{
 /* 2026-12-18 physics review (user 2026-12-06「運用甲板は待機だけ」「格納区画と甲板がどれだけ接してるかで格納から待機の速度が変わる」) */
 const run=deck=>{const B=battle(),a=B.units[0];if(deck){Object.assign(a.p,{deckReady:2,deckFeed:.02,slidingHatches:1,hatchOpenSeconds:10});delete a.p.deckFloors;/* the figure given here, not the floors' count of these craft (next test) */}C.fleetAirSetup(B,[{home:'a',type:'dsnS',count:6},{home:'a',type:'dsnF',count:6}],{dsnF:{p:F.p},dsnS:{p:S.p}},{});
  const seen=new Map();for(let i=0;i<4*240;i++){C.fleetTick(B,.25);for(const u of B.units)if(u.sortie&&u.team===0&&!seen.has(u.id))seen.set(u.id,B.time);}return {times:[...seen.values()].sort((x,z)=>x-z),a};};
 const free=run(false),deck=run(true);
 assert.ok(free.times.length>=6,'without deck figures the mouths alone set the pace ('+free.times.length+')');
 assert.ok(deck.times.length>0,'craft still go up');assert.ok(deck.times[0]>=10-1e-6,'not before the sliding doors are open ('+deck.times[0]+' s)');
 const fed=2+.02*240*1.0001;assert.ok(deck.times.length<=Math.floor(fed)+1e-9,'no more than stood ready and were fed to the decks ('+deck.times.length+' ≤ '+fed.toFixed(2)+')');
 assert.ok(deck.times.length<free.times.length,'the decks hold the launch back');
});

test('only a design of craft class flies as a craft: a ship\'s design read into an air row stays aboard',()=>{
 const L=150,s=C.newShip({L,W:L/2,H:L/3,assembly:true},'Not a craft');C.placePart(s,'struct',[L/2,L/6,0],[L*.7,L/4,L/4],{form:'box'});const SS=C.computeStats(s),p=C.fleetProfile(SS,s.name,s);
 assert.ok(!p.cls?.craft);const air=C.fleetAirSetup(battle(),[{home:'a',type:'dsnBig',count:4},{home:'a',type:'dsnF',count:2}],{dsnBig:{p},dsnF:{p:F.p}},{});
 assert.equal(air.squadrons.reduce((n,q)=>n+q.size,0),2,'only the craft go up');
});

test('a row goes up as many as its hangars let out (the design\'s planned-load figures), not the row\'s count',()=>{
 const snap=C.designCraftSnapshot(C.serialize(F.s),F.S,'save:own-fighter'),design={plannedAir:[{id:'w1',type:'custom',name:'own',count:99,design:snap,dims:snap.dims},{id:'w2',type:'custom',name:'none out',count:5,design:snap,dims:snap.dims}]};
 const S2={plannedAviation:{wings:[{id:'w1',count:99,embarked:4,deployable:2},{id:'w2',count:5,embarked:5,deployable:0}]}};
 const out=C.plannedAirSorties(design,S2);assert.equal(out.length,1);assert.equal(out[0].row.id,'w1');assert.equal(out[0].count,2);
 assert.equal(C.plannedAirSorties(design,null).length,0,'without the design\'s figures nothing goes up');
});

test('a planned-load row of the player\'s own craft registers as a craft key; ship rows and rows with no design do not',()=>{
 const snap=C.designCraftSnapshot(C.serialize(S.s),S.S,'save:own-strike'),k=R.registerPlannedCraft({design:snap,count:3});
 assert.match(k,/^dsn/);assert.ok(R.CRAFT[k]?.blueprint,'its blueprint, for the engine to prepare its fleet profile');
 assert.equal(R.registerPlannedCraft({kind:'ship',design:snap,count:1}),null);assert.equal(R.registerPlannedCraft({type:'xwing',count:12}),null);
});

test('the fleet tab\'s sortie (出撃) prepares the planned craft and the 3D battle flies them; its ships alone decide the battle',()=>{
 const m=/async function spaceAirPlan\(list\)\{[\s\S]*?\n\}/.exec(app);assert.ok(m,'spaceAirPlan');
 assert.match(m[0],/C\.plannedAirSorties\(a\?\.design,a\?\.stats\)/);assert.match(m[0],/Rts\.registerPlannedCraft\(row\)/);assert.match(m[0],/if\(!ca\?\.p\?\.cls\?\.craft\)/);
 assert.match(app,/plan\.air=await spaceAirPlan\(/);assert.match(app,/if\(plan\.air\?\.wings\?\.length\)\{C\.fleetAirSetup\(b,plan\.air\.wings,plan\.air\.profiles/);assert.match(app,/運用甲板に載らない艦載機（運用甲板の無い艦の機体を含む） \$\{held\} 機は艦内に残ります/,'craft held aboard are told');
 assert.match(app,/function spaceOrders\(b\)\{[^\n]*if\(u\.sortie\)continue;/,'Core commands the craft');
 assert.equal((app.match(/const foes=b\.units\.filter\(t=>t\.team!==u\.team&&!t\.sortie/g)||[]).length,2,'a ship\'s (and a trial craft\'s) order is a ship, not one of the battle\'s craft');
 assert.match(app,/b\.units\.filter\(u=>u\.team===1&&!u\.sortie/,'the enemy\'s ships decide the win');
 assert.match(app,/function trialAlliesAlong\(\)\{[^\n]*!u\.sortie/,'craft do not jump with the ship');assert.match(app,/function spaceDepartEscorts\(\)\{[^\n]*!u\.sortie/,'nor withdraw as escorts');
 assert.match(app,/const foes=B\.b\.units\.filter\(u=>u\.team===1&&!u\.sortie[^\n]*set\('records'/,'the battle panel counts ships');
});

test('the craft standing ready on a carrier\'s decks are counted by their own size on its open floors, not by the reference craft of the design figure',()=>{
 /* 2026-12-18 #127 physics review 3 (user 2026-12-06: the craft ready on the deck by the deck floor and their size) */
 const f={length:40,width:20,height:10,area:800};
 assert.equal(C.deckReadyFor([f],[{dims:[12,6,4],count:99}]),6,'12×6 m craft: 3 rows of 2 with the stowing gap');
 assert.equal(C.deckReadyFor([f],[{dims:[30,15,8],count:99}]),1,'a 30×15 m craft: one');
 assert.equal(C.deckReadyFor([f],[{dims:[30,15,9],count:99}]),0,'too tall for the deck: none');
 assert.equal(C.deckReadyFor([f],[{dims:[12,6,4],count:4}]),4,'no more than there are');
 assert.equal(C.deckReadyFor([f],[{dims:[12,6,4],count:3},{dims:[30,15,8],count:3}]),3,'two kinds share the floor by area: three 12 m craft take 336 m², the 464 m² left is less than a 30 m craft\'s 544 m²');
 const p=plain(D.dreadnaught.p);assert.ok(Array.isArray(p.deckFloors)&&p.deckFloors.length>0,'the profile carries its open decks\' floors');
 const big=(()=>{const L=40,s=C.newShip({L,W:20,H:8,assembly:true},'Own big craft');C.placePart(s,'struct',[L/2,4,0],[28,14,6],{form:'box'})/* 28 m long, 14 m wide, 6 m high: fits under the deck, so the floor alone counts it */;const St=C.computeStats(s);return {p:C.fleetProfile(St,s.name,s)};})();
 const ready=prof=>{const B=battle();C.fleetAirSetup(B,[{home:'a',type:'dsnX',count:60}],{dsnX:prof},{});return B.units[0].airDeckReady;};
 const small=ready({p:F.p}),large=ready(big),floors=p.deckFloors;
 assert.equal(small,Math.min(60,floors.reduce((n,x)=>n+C.floorWaiting(x,[F.p.len,F.p.width,F.p.height]),0)));
 assert.deepEqual(floors.map(x=>[x.length,x.width,x.height]),[[38,33,13.5]]/* 2026-12-21 #168 (expectation changed): the bundled Dreadnaught is the user's R37 design; its deck is 33 m wide (was 44) */,'the Dreadnought\'s one open deck');assert.deepEqual([F.p.len,F.p.width,F.p.height].map(v=>+v.toFixed(2)),[8.4,3,3]);assert.equal(small,24/* was 32 */,'24 of the test craft (8.4×3×3 m) on its 38×33 m floor: 8 by 3 turned across (TIE/LN, the design figure: 20)');
 assert.deepEqual([big.p.len,big.p.width,big.p.height].map(v=>+v.toFixed(2)),[28,14,6]);assert.equal(large,2,'a 28×14 m craft: (40/30 → 1) × (46/16 → 2) = 2');
});

test('in a mixed wing a craft that cannot stand on the open decks stays aboard; the others go up',()=>{
 /* 2026-12-18 #127 physics review 4 */
 const tall=(()=>{const L=12,s=C.newShip({L,W:6,H:14,assembly:true},'Own tall craft');C.placePart(s,'struct',[L/2,7,0],[L*.7,3,13],{form:'box'});const St=C.computeStats(s);return {p:C.fleetProfile(St,s.name,s)};})();
 assert.ok(tall.p.height+2>13.5,'taller than the deck holds ('+tall.p.height+' m)');
 const B=battle(),a=B.units[0];C.fleetAirSetup(B,[{home:'a',type:'dsnS',count:6},{home:'a',type:'dsnT',count:6}],{dsnS:{p:S.p},dsnT:tall},{});
 const out=new Map();for(let i=0;i<4*300;i++){C.fleetTick(B,.25);for(const u of B.units)if(u.sortie&&u.team===0&&!out.has(u.id))out.set(u.id,u.key);}
 const keys=[...out.values()];assert.ok(keys.includes('dsnS'),'the craft that fit go up');assert.ok(!keys.includes('dsnT'),'the tall craft stay aboard ('+keys.join(',')+')');
 assert.equal(B.air.log.held.a,6,'counted as held aboard');assert.ok(!B.air.squadrons.some(q=>q.home==='a'&&q.mix.some(x=>x.key==='dsnT')),'not put in a squadron');
 assert.ok(!B.air.squadrons.some(q=>q.home==='a'&&q.out&&q.pending>0),'no squadron is left going up for the rest of the battle');assert.equal(a.hatchTarget||0,0,'the doors are not held open');
});
