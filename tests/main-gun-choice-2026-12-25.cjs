// 2026-12-25 (user「主砲管制枠の機能を無くす。今実装されてる「兵装を選べる」機能により同じTTごとに選んで射撃をする(それ以外は自動射撃)」; docs/main-gun-choice-2026-12-25.md): the guns of the ship a player flies
// make one set for each yield of a bolt; the trigger fires the set chosen, and every other gun lays itself on an enemy and fires. The trial's own functions (js/app.js) without a page, by
// tests/helpers/walker-trial.cjs, with the guns of a 500 m hull: two 175 TT twins, a triple and an octuple 40 TT on one side and a triple on it aft, a 175 TT ion twin and a point-defence gun.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{smallWalker,settled}=require('./helpers/small-walker.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=require('./helpers/walker-trial.cjs')(root),{C,call,run,x}=flight,DT=.1;
const PD=2,TL=[10,11],SMALL=[12,13,14],ION=15,near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m||''} ${a} vs ${b}`);
let hull=null;
async function flown(){
 if(!hull){hull=C.newShip({L:500,W:300,H:160,plan:'rect',sec:'rect'},'Main guns by yield');hull.parts=[{id:1,k:'gen',d:100,c:[250,80,0]},{id:3,k:'fuel',d:40,c:[100,80,0]},{id:4,k:'pump',d:21,c:[250,80,-75]}];
  const fit=(id,k,X,z)=>({id,k,p:[X,160,z],a:2,ped:0,base:0,low:0,float:false});hull.fits=[fit(PD,'pd',250,0),fit(10,'stl',380,0),fit(11,'stl',120,0),fit(12,'triple40',420,80),fit(13,'oct40',420,-80),fit(14,'triple40',60,80),fit(ION,'ion',250,-100)];hull.nextId=16;
  require('./helpers/store-gas.cjs').loadGas(C,hull,64000);assert.equal(C.enableSurfaceMode(hull,true).ok,true);}
 if(flight.trial.on)flight.stop();const w=smallWalker(C);settled(C,w.s);const t=await flight.start(w.s);x.big=hull;
 // The walker's trial becomes the ship's: its guns, level at the origin's height, at rest; its unit is of its own profile, with the orders a ship begins the trial with.
 run(`trial.craft=false;trial.ground=null;trial.rig=null;trial.walk=null;trial.p={...trial.p,len:500,width:300,height:160,modules:[],surface:{mounts:big.fits.filter(f=>f.id!==${PD}).map(f=>({id:f.id,controlled:true,gun:f.k==='ion'?0:1,ion:f.k==='ion'?1:0}))}};
  trial.swSolo={id:'me',p:trial.p,mods:[],order:{}};trial.fcNow=null;{const g=Gfx.fleetGeometry(big,{trial:true});trial.asset={...trial.asset,geometry:g};trial.turrets=g.turrets.map(trialTurretState);}trial.launchers=[];trial.R=[1,0,0,0,1,0,0,0,1];trial.V=[0,0,0];trial.targets=[];trial.weapon=null;trial.weaponSwitch=null;trial.gunMode='free';trial.fire=trial.fireKey=false;trialWeaponKeep();`);
 return t;
}
// An enemy ship so far ahead (x), above (y) and to starboard (z) of the flown ship; unit: what the battle knows of it.
function foe(id,at,more={}){const P=[...flight.trial.P];x.f={id,name:id,ship:true,alive:true,ally:false,pos:P.map((v,i)=>v+at[i]),vel:[0,0,0],rot:[1,0,0,0,1,0,0,0,1],radius:150,semi:[150,40,60],...more};run('trial.targets.push(f)');return x.f;}
const at=id=>flight.trial.turrets.find(q=>q.id===id),ids=l=>[...l].sort((a,b)=>a-b);
// Some seconds of the guns' step; hidden(gun, direction): whether the ship's own hull stands in that line. The ids of the guns that fired (a gun held by a friend on its line does not).
function fight(seconds,{fire=false,fire2=false,hidden=()=>false,look=[1,.375,0]/* towards the enemy, so that no gun has far to turn */,each,late=false/* the answer about the line of fire is one step old, as it comes from the worker */}={}){x.look=look;x.hidden=hidden;const shots=new Set();run(`trial.fire=${fire};trial.fire2=${fire2}`);
 for(let i=0;i<Math.round(seconds/DT);i++){run(`for(const t of trial.turrets){const now=trialBarrel(t,t.yaw,t.el);t.clearDir=${late}&&t.wasAt||now;t.wasAt=now;t.clear=!hidden(t.id,t.clearDir);t.charge=1;}trial.t=(trial.t||0)+${DT};view.look=look;trialGunnery(${DT})`);for(const t of flight.trial.turrets)if(t.firing&&!t.held)shots.add(t.id);each?.();}
 run('trial.fire=trial.fire2=false');return ids(shots);}
const pick=name=>{const i=[...call('trialWeaponChoices')].findIndex(([,n])=>n===name);assert.ok(i>=0,name);call('trialCommand','weapon:'+i);};

test('the sets are the yields of one bolt, the greatest first, turbolasers apart from ion guns; the greatest is in the player\'s hand from the start',async()=>{
 const t=await flown(),sets=[...call('trialWeaponSets')];assert.deepEqual(sets.map(s=>[s.name,ids(s.items.map(q=>q.id))]),[['175TT 砲',TL],['175TT イオン砲',[ION]],['40TT 砲',SMALL]]);
 for(const [id,tt] of [[10,175],[12,40],[13,40],[ION,175]])near(call('trialBoltTT',at(id)),tt,1e-9,'one bolt of '+id);assert.deepEqual([...call('trialWeaponChoices')].map(([,n])=>n),['すべて','175TT 砲','175TT イオン砲','40TT 砲']);
 assert.equal(t.weapon,sets[0].key,'the greatest yield');assert.deepEqual(ids([...t.turrets].filter(q=>call('trialGunAuto',q)).map(q=>q.id)),[...SMALL,ION]);
 // A set whose switch is off is not begun with: the Munificent's bow gun, say, waits for the player.
 for(const id of TL)at(id).manualFire=true;t.weaponSets=null;t.weapon=null;call('trialWeaponKeep');assert.equal(t.weapon,sets[1].key);assert.equal([...call('trialWeaponSets')][0].name,'175TT 艦首砲');for(const id of TL)at(id).manualFire=false;t.weaponSets=null;
 assert.deepEqual([2500,2000,175,1,.2,4e-6,1e-6,4.29e-8].map(v=>call('trialYieldText',v)),['2.5PT','2PT','175TT','1TT','200GT','4MT','1MT','43kt']);
});
test('the trigger fires the chosen set only; the other guns fire by themselves at an enemy within their reach, with or without the trigger',async()=>{
 const t=await flown();t.swSolo.order={ion:'on'};assert.deepEqual(fight(3),[],'no enemy: silent');assert.deepEqual(fight(3,{fire:true}).filter(id=>!TL.includes(id)),[],'and the trigger is the chosen guns\' alone');
 foe('a',[4000,1500,0]);assert.deepEqual(fight(5),[...SMALL,ION],'by themselves');assert.ok(SMALL.every(id=>at(id).autoFoe?.id==='a'));assert.ok(TL.every(id=>!at(id).autoFoe));
 assert.deepEqual(fight(6,{fire:true}),[...TL,...SMALL,ION],'the trigger, with the sight on the enemy');
 pick('40TT 砲');assert.deepEqual(fight(5),[...TL,ION],'another choice: the 175 TT guns are automatic now');pick('すべて');assert.deepEqual(fight(3),[],'with all chosen nothing fires by itself');assert.deepEqual(fight(6,{fire:true}),[...TL,...SMALL,ION]);
 // Out of reach (the 40 TT 10.8 km, the ion gun 7.6 km), behind the mounts' limit, an ally, or a ship no longer in the fight while another is.
 pick('175TT 砲');t.targets=[];foe('far',[9000,3000,0]);assert.deepEqual(fight(5),SMALL,'the ion gun does not reach');t.targets=[];foe('farther',[14000,3000,0]);assert.deepEqual(fight(5),[]);
 t.targets=[];foe('friend',[4000,1500,0],{ally:true});assert.deepEqual(fight(5),[]);t.targets=[];foe('below',[0,-5000,0]);assert.deepEqual(fight(5),[],'under the hull no gun bears');
});
test('an automatic gun takes the ship the player has locked, else stays with its own, else the nearest; a passing sight and a small craft do not draw it',async()=>{
 const t=await flown(),on=id=>SMALL.every(g=>at(g).autoFoe?.id===id);foe('near',[2500,1200,600]);foe('second',[5000,1500,-900]);fight(1);assert.ok(on('near'));
 t.targets[1].pos=[...t.targets[1].pos];t.targets[1].pos[0]-=3200;fight(1);assert.ok(on('near'),'kept, though the other is nearer now');
 fight(1,{look:t.targets[1].pos.map((v,i)=>v-t.P[i])});assert.equal(t.aim.lock.id,'second');assert.ok(on('near'),'the sight passing over a ship is no order');
 run("trial.gunMode='enemy';trial.gunTarget=trial.targets[1]");fight(1);assert.ok(on('second'),'the ship the player has fixed the guns on first');run("trial.gunMode='free';trial.gunTarget=null");
 // An enemy fighter nearer than every ship is left to the point defence (it drew every automatic gun, which cannot follow it); fixed on by the player, it is taken.
 t.targets=[];foe('ship',[4000,1500,0]);const craft=JSON.parse(JSON.stringify(t.p));craft.cls={...craft.cls,craft:true};assert.equal(C.craftUnit({p:craft}),true);foe('fighter',[1500,900,300],{radius:6,semi:[6,2,6],unit:{id:'fighter',p:craft}});
 for(const g of SMALL)at(g).autoFoe=null;assert.deepEqual(fight(5),SMALL);assert.ok(on('ship'));run("trial.gunMode='enemy';trial.gunTarget=trial.targets[1]");fight(1,{look:[1500,900,300]});assert.ok(on('fighter'));
 // With the guns fixed on an enemy that is gone, the page takes the nearest target itself for the guns on the trigger; a fighter so taken is no order to the automatic guns (review 2026-12-25).
 run("trial.gunTarget=trial.gunSighted=null");for(const g of SMALL)at(g).autoFoe=null;assert.deepEqual(fight(5,{look:[-1,.2,0]}),SMALL);assert.equal(t.heldLock.id,'fighter');assert.ok(on('ship'));run("trial.gunMode='free';trial.gunTarget=null");
 // So is a fighter the player had fixed on once, when the page takes it again by itself after another target (review 4, 2026-12-25).
 run("trial.gunMode='enemy';trial.gunTarget=null;trial.gunSighted=trial.targets[1]");for(const g of SMALL)at(g).autoFoe=null;assert.deepEqual(fight(5,{look:[-1,.2,0]}),SMALL);assert.equal(t.heldLock.id,'fighter');assert.equal(t.gunSighted,null);assert.ok(on('ship'));
 // The whole way there: fixed on, out of sight (a map battle's fix is lost; the page holds the ship meanwhile), seen again as the nearest.
 run("trial.gunTarget=trial.gunSighted=trial.targets[1]");fight(1,{look:[-1,.2,0]});assert.ok(on('fighter'));run("wasUnseen=trialUnseenFoe;trialUnseenFoe=t=>t.id==='fighter'");try{fight(1,{look:[-1,.2,0]});assert.equal(t.heldLock.id,'ship');}finally{run('trialUnseenFoe=wasUnseen');}
 run('trial.gunTarget=null');fight(2,{look:[-1,.2,0]});assert.equal(t.heldLock.id,'fighter');assert.equal(t.gunSighted,null);assert.ok(on('ship'),'the page\'s choice, no longer the player\'s');
 // Another gun mode ends the order.
 run("trial.gunTarget=trial.gunSighted=trial.targets[1]");call('trialCommand','gun:free');assert.equal(t.gunMode,'free');assert.equal(t.gunTarget,null);assert.equal(t.gunSighted,null);
});
test('the automatic guns: the ship locks as many enemies in their reach as it has tracking slots, any number of guns on each; within sight no lock is needed (user 2026-12-25「チャンネル枠数の敵を検出してロックする。砲門数に制限は無くす」)',async()=>{
 const t=await flown(),slots=n=>run(`trial.p.trackModel=true;trial.p.modules=[{k:'sensor',trackVol:${n*5000}}]`),on=()=>[...t.gunLocks||[]].map(l=>l.q.id),me=t.swSolo;slots(2);assert.equal(C.shipTrackSlots(me),2);
 const a=foe('a',[4000,1500,0]),b=foe('b',[4200,1500,900]),c=foe('c',[4400,1500,-900]);foe('far',[20000,6000,0]);for(const q of [a,b,c])q.unit={id:q.id,p:t.p,shieldMax:0,mods:[]};
 assert.deepEqual(fight(1.5),[],'the locks take two seconds');assert.deepEqual(on(),['a','b'],'the two nearest');assert.deepEqual([...me.handLocks],['a','b'],'known to Core, which keeps them identified');assert.deepEqual(fight(4),[...SMALL,ION],'every gun that bears, on one of the two');
 for(const g of t.turrets)assert.ok(!g.autoFoe||['a','b'].includes(g.autoFoe.id));
 // The one the player has fixed the guns on takes a place at once; those that are held keep theirs though another is nearer now.
 run("trial.gunMode='enemy';trial.gunTarget=trial.targets[2]");fight(.2,{look:[-1,.2,0]}/* the sight on nothing: the enemy under it would be fixed on instead */);assert.deepEqual(on(),['c','a']);run("trial.gunMode='free';trial.gunTarget=null");b.pos=[...a.pos];b.pos[0]-=900;fight(.2);assert.deepEqual(on().sort(),['a','c']);
 // A ship lost makes room; a second between the two locks: the new one waits its own two seconds.
 a.alive=false;c.alive=false;fight(.2);assert.deepEqual(on(),['b']);for(const g of t.turrets)g.charge=1;assert.deepEqual(fight(1.5),[]);assert.deepEqual(fight(2),[...SMALL,ION]);
 // No slot: one enemy. Two that are within sight are both taken, locked or not.
 a.alive=c.alive=true;slots(0);fight(1);assert.equal(on().length,1);t.targets=[];foe('p',[1500,700,300]);foe('q',[1500,700,-300]);for(const g of t.turrets)g.autoFoe=null;fight(.1);assert.equal(on().length,1);assert.ok(t.turrets.filter(g=>g.autoFoe).length>=SMALL.length);
 // Nothing to do for the automatic guns: the locks are let go of.
 pick('すべて');fight(.2);assert.deepEqual(on(),[]);assert.equal(me.handLocks,undefined);
});
test('the locks go to enemies that a gun can fire at before nearer ones that none bears on (review of 2026-12-26: the nearest took every place, and the guns rested though another enemy stood before them)',async()=>{
 const t=await flown(),slots=n=>run(`trial.p.trackModel=true;trial.p.modules=[{k:'sensor',trackVol:${n*5000}}]`),on=()=>[...t.gunLocks||[]].map(l=>l.q.id),bare=q=>{q.unit={id:q.id,p:t.p,shieldMax:0,mods:[]};return q;},go=(n,...list)=>{t.targets=[];t.gunLocks=null;slots(n);for(const g of t.turrets){g.autoFoe=null;g.autoShut=null;}return list.map(([id,at])=>bare(foe(id,at)));};
 const u1=['under 1',[0,-3000,0]],u2=['under 2',[300,-3100,0]],u3=['under 3',[-300,-3200,0]],a=['a',[4000,1500,0]],b=['b',[4200,1500,900]];
 go(0,u1);assert.deepEqual(fight(4),[],'under the hull no gun bears');assert.deepEqual(on(),['under 1'],'with nothing else there it is locked all the same');
 go(0,u1,a);assert.deepEqual(fight(4),[...SMALL,ION],'no slot, one that no gun bears on');assert.deepEqual(on(),['a']);
 go(2,u1,u2,a);assert.deepEqual(fight(4),[...SMALL,ION],'two slots, two of them');assert.deepEqual(on(),['a','under 1'],'the place left over goes to the nearest');
 go(2,u1,u2,u3,a,b);assert.deepEqual(fight(4),[...SMALL,ION],'two slots, three of them');assert.deepEqual(on(),['a','b']);
 // One that leaves the guns' limits gives its place up; the one that has it keeps it when the first comes back.
 const [p,q]=go(0,a,b);fight(4);assert.deepEqual(on(),['a']);p.pos=[...t.P];p.pos[1]-=3000;fight(.5);assert.deepEqual(on(),['b']);p.pos=[t.P[0]+4000,t.P[1]+1500,t.P[2]];fight(3);assert.deepEqual(on(),['b']);assert.ok(SMALL.every(g=>at(g).autoFoe===q));
 // The ship's own hull before every gun's line to the nearest: it cannot be fired at either.
 const dir=v=>{const l=Math.hypot(...v);return v.map(c=>c/l);},to=dir([4000,1500,0]),c=['c',[2500,1500,-3600]];go(0,a,c);assert.deepEqual(fight(16/* the octuple turns slowly */,{hidden:(id,d)=>d[0]*to[0]+d[1]*to[1]+d[2]*to[2]>.98}).filter(id=>SMALL.includes(id)),SMALL);assert.deepEqual(on(),['c']);
 // The one the player has fixed the guns on comes first whatever bears on it.
 go(0,u1,a);run("trial.gunMode='enemy';trial.gunTarget=trial.targets[0]");fight(3,{look:[-1,.2,0]});assert.deepEqual(on(),['under 1']);run("trial.gunMode='free';trial.gunTarget=null");
});
test('the design\'s figures say how many enemy ships a ship\'s main guns can lock at once; a small craft and a vehicle have no such line',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');run(app.match(/^function engagementCapacityHTML\(S\)\{.*$/m)[0]);
 const spec=(cls,S)=>{x.figures={cls:{},ground:{troops:{used:0}},...S};x.designed={hull:cls==='vehicle'?{L:20,W:6,H:15}:{L:500,W:300,H:160},shipClass:cls,parts:[],fits:[]};return run('{const had=typeof ship==="undefined"?undefined:ship;ship=designed;try{engagementCapacityHTML(figures)}finally{ship=had}}');};
 assert.match(spec(undefined,{trackSlots:6}),/敵艦を 6 隻まで同時にロックする/);assert.match(spec(undefined,{trackSlots:0}),/敵艦を 1 隻まで同時にロックする/);
 assert.doesNotMatch(spec('vehicle',{trackSlots:6}),/ロックする/);assert.doesNotMatch(spec(undefined,{trackSlots:6,cls:{craft:true}}),/ロックする/);
});
test('a small craft the player has fixed on is the automatic guns\' target by whatever record the page holds it; so is a practice drone, which is no ship of the battle',async()=>{
 const t=await flown(),on=o=>SMALL.every(g=>at(g).autoFoe===o),craft=JSON.parse(JSON.stringify(t.p));craft.cls={...craft.cls,craft:true};
 const ship=foe('ship',[4000,1500,0]),unit={id:'fighter',p:craft},target=foe('fighter',[1500,900,300],{radius:6,semi:[6,2,6],unit});
 // The point defence keeps a record of its own of the same craft; the reticle may hold that one, and the guns take the ship of the battle.
 x.r={id:'pd-fighter',kind:'craft',name:'fighter',alive:true,ally:false,pos:target.pos,vel:[0,0,0],radius:6,unit};run("trial.foeCraft=[r];trial.gunMode='enemy';trial.gunTarget=trial.gunSighted=r");for(const g of SMALL)at(g).autoFoe=null;fight(1,{look:[-1,.2,0]});assert.equal(t.heldLock,x.r);assert.ok(on(target),'the fighter among the targets, not the point defence\'s record of it');
 // A new record of the same craft takes the order over.
 x.q={...x.r};run("trial.foeCraft=[q]");fight(1,{look:[-1,.2,0]});assert.equal(t.gunTarget,x.q);assert.equal(t.gunSighted,x.q);assert.ok(on(target));run("trial.foeCraft=[]");
 // A practice drone fixed on, with a ship in reach; let go, the guns are the ship's again.
 x.d={id:'drone',kind:'craft',name:'drone',alive:true,ally:false,pos:t.P.map((v,i)=>v+[1500,900,-300][i]),vel:[0,0,0],radius:6};run("trial.drones=[d];trial.gunTarget=trial.gunSighted=d");for(const g of SMALL)at(g).autoFoe=null;assert.deepEqual(fight(5,{look:[-1,.2,0]}).filter(id=>id!==PD)/* a drone is the point defence's target as well */,SMALL);assert.ok(on(x.d),'the drone');
 call('trialCommand','gun:free');for(const g of SMALL)at(g).autoFoe=null;fight(1,{look:[-1,.2,0]});assert.ok(on(ship),'the ship again');run("trial.drones=[];trial.gunMode='free';trial.gunTarget=null");
});
test('an automatic gun passes over an enemy behind the ship\'s own hull or behind a friend, and does not swing to and fro',async()=>{
 const t=await flown(),gun=at(12),dir=q=>call('tv.norm',q.map((v,i)=>v-t.P[i])),towards=(q,cos=.98)=>(id,d)=>{const u=dir(q.pos);return d[0]*u[0]+d[1]*u[1]+d[2]*u[2]>cos;};
 const a=foe('a',[2600,1300,900]),b=foe('b',[3200,1300,-1700]),c=foe('c',[4200,1500,-3900]),steps={};const count=()=>{const f=gun.autoFoe?.id;steps[f]=(steps[f]||0)+1;};
 const ha=towards(a),hb=towards(b),hidden=(id,d)=>ha(id,d)||hb(id,d);let shots=0;fight(30,{hidden,each(){count();if(gun.firing)shots++;}});assert.equal(gun.autoFoe.id,'c','the two nearest are hidden: the third '+JSON.stringify(steps));assert.ok(steps.c>200&&shots>150,JSON.stringify(steps)+' '+shots);
 // The ship the player has fixed the guns on is hidden: the gun goes on firing at the one it can hit.
 run("trial.gunMode='enemy';trial.gunTarget=trial.targets[0]");for(const k in steps)delete steps[k];shots=0;fight(30,{hidden,each(){count();if(gun.firing)shots++;}});assert.ok(steps.c>290&&shots>280,JSON.stringify(steps)+' '+shots);
 fight(1);assert.equal(gun.autoFoe.id,'c');run("trial.gunMode='free';trial.gunTarget=null");
 // With every enemy hidden it stays laid on one and fires when the line is free.
 t.targets=[a];gun.autoFoe=null;gun.autoShut=null;assert.ok(!fight(6,{hidden:towards(a)}).includes(12));assert.equal(gun.autoFoe.id,'a');assert.ok(fight(1).includes(12));
 // In a battle: a friend on the line to the nearest. Another enemy is taken; with none, the gun is held, and the warning is not the player's (no trigger was pulled).
 t.battle={b:{time:0,units:[]},me:t.swSolo};t.targets=[a,c];const friend=foe('friend',[1300,650+t.P[1]*0,450],{ally:true,radius:250,semi:[250,250,250]});for(const g of t.turrets){g.autoFoe=null;g.autoShut=null;}
 assert.ok(fight(8).includes(12));assert.equal(gun.autoFoe.id,'c');t.targets=[a,friend];t.warn='';assert.ok(!fight(8).includes(12));assert.equal(gun.autoFoe.id,'a');assert.equal(t.warn,'');
 // One that crosses the line of the enemy being fired at is given some seconds.
 t.targets=[a,c];gun.autoFoe=null;fight(6);assert.equal(gun.autoFoe.id,'a');t.targets=[a,c,friend];fight(2);assert.equal(gun.autoFoe.id,'a');assert.equal(gun.held,true);fight(3);assert.equal(gun.autoFoe.id,'c');t.battle=null;
});
test('low over a world an automatic gun passes over an enemy behind a hill or a building, where a round would end, and holds its fire on the only one (merge with the flight in the air, 2026-12-25)',async()=>{
 const t=await flown(),gun=at(12),was=run('trialSurfaceHit');
 // A ridge across the way 2 km ahead: the nearer enemy is behind it, the farther one stands over it.
 x.ridge={up:1600,asked:0};run("trialSurfaceHit=(o,d,r)=>{const k=(trial.P[0]+2000-o[0])/d[0];return d[0]>0&&k>0&&k<r&&o[1]+d[1]*k-trial.P[1]<ridge.up?k:null;}");x.lineOf=run('trialGroundOnLine');run('trialGroundOnLine=(p,d,r)=>{ridge.asked++;return lineOf(p,d,r);}');
 try{const a=foe('a',[2600,1300,0]),c=foe('c',[4200,3900,0]),look=[1,.6,0];t.low=true;
  assert.ok(fight(8,{look}).includes(12));assert.equal(gun.autoFoe.id,'c');/* the guns stand at four places of the hull: an answer a second for each place and enemy, never more than two in a step */let asked=x.ridge.asked,most=0,last=asked;fight(5,{look,each(){most=Math.max(most,x.ridge.asked-last);last=x.ridge.asked;}});assert.ok(x.ridge.asked-asked<=6*4*2&&x.ridge.asked-asked>=5,'asked '+(x.ridge.asked-asked));assert.ok(most<=2,most+' in one step');
  t.targets=[a];for(const g of t.turrets)g.autoFoe=null;assert.deepEqual(fight(6,{look}).filter(id=>SMALL.includes(id)),[]);assert.equal(gun.autoFoe.id,'a','laid on it');x.ridge.up=0;assert.deepEqual(fight(1.5,{look}).filter(id=>SMALL.includes(id)),[],'beyond sight: it is locked from the moment it comes out');assert.ok(fight(1.5,{look}).includes(12),'and fired at when the lock stands');
  // It goes behind the ridge under fire: the gun lets go within a moment, and takes the other when there is one.
  x.ridge.up=1600;fight(1.2,{look});assert.ok(!fight(3,{look}).includes(12));t.targets=[a,c];fight(4,{look});assert.equal(gun.autoFoe.id,'c');
  // What lies at the enemy itself hides nothing: the ridge 1 m before a small one (no radius of its own).
  {const q=foe('low',[2001,1300,0],{radius:0});t.targets=[q];x.ridge.up=1600;for(const g of t.turrets)g.autoFoe=null;assert.ok(fight(6,{look}).includes(12));t.targets=[a];}
  // Many enemies, all hidden: the lines are asked in turn, so that every gun gets its answers (the first guns used to take both of each step), and the one that comes out is fired at by all that bear on it. Also after a climb out of the air in between.
  x.ridge.up=1e5;t.targets=[];const many=Array.from({length:20},(_,i)=>foe('m'+i,[2600+i*40,1300+i*10,(i%5-2)*60]));for(const g of t.turrets)g.autoFoe=null;t.landLines=t.landQueue=null;fight(20,{look});const places=ids=>new Set(ids.map(id=>at(id).origin.map(v=>Math.round(v/200)).join())).size;
  for(const q of many){const l=[...t.landLines.get(q).values()];assert.ok(l.length>=places(SMALL)&&l.every(h=>h.at>-Infinity&&t.t-h.at<8),q.id+': '+l.map(h=>(t.t-h.at).toFixed(1)));}
  t.low=false;fight(.2,{look:[-1,.2,0]});t.low=true;x.ridge.up=0;fight(4,{look});assert.deepEqual(fight(6,{look}).filter(id=>SMALL.includes(id)),SMALL);
  // In space nothing of it is asked.
  t.low=false;x.ridge.asked=0;t.targets=[a];for(const g of t.turrets)g.autoFoe=null;assert.ok(fight(6,{look}).includes(12));assert.equal(x.ridge.asked,0);
 }finally{x.was=was;run('trialSurfaceHit=was;trialGroundOnLine=lineOf');t.low=false;}
 // Over the city: what the gun takes for hidden is what a round flown along that line ends on.
 const {G,view,RADIUS}=flight,old={city:view.city,land:view.land,P:t.P,sysKey:t.sysKey,chart:t.chart};let seed=5;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 run("Object.assign(SYSTEMS.coruscant,{key:'coruscant',name:'コルサント'});SYSTEMS.coruscant.planet.kind=0");Object.assign(t,{sysKey:'coruscant',low:true,P:[0,RADIUS+700,0],chart:null,ruins:null,field:null});view.city={};view.land=null;run('trialChart()');
 let hid=0,n=0,odd=0;for(let i=0;i<240;i++){const w=rnd()*6.283,r=1500+rnd()*5000,h=80+rnd()*2400,to=[Math.cos(w)*r,RADIUS+h,Math.sin(w)*r],way=C.sub(to,t.P),l=C.len(way),d=C.mul(way,1/l),says=call('trialGroundOnLine',t.P,d,l);
  x.b={pos:[...t.P],vel:d,life:9,tt:1};let ended=false;for(let k=0;k<l&&!ended;k+=120){x.b.prev=x.b.pos;x.b.pos=C.add(t.P,C.mul(d,Math.min(l,k+120)));run('trialGroundCut(b)');ended=!!x.b.gnd;}
  n++;if(says)hid++;if(says!==ended)odd++;}
 assert.ok(hid>n*.15&&hid<n*.85,`${hid} of ${n} hidden`);assert.ok(odd<=n*.01,odd+' answers differ from the round');
 Object.assign(t,{low:false,P:old.P,sysKey:old.sysKey,chart:old.chart});view.city=old.city;view.land=old.land;
});
test('beside a shipyard ring an automatic gun passes over an enemy on the other side of it, where a round would end (merge with the ring of Kuat, 2026-12-25)',async()=>{
 const t=await flown(),{G,view}=flight,old={P:t.P,sysKey:t.sysKey},R=5.2e6;let seed=9;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,by=(P,q)=>C.add(P,q);
 run(`SYSTEMS.kuat={key:'kuat',name:'クワット',planet:{radius:${R},kind:1,axis:[.2,.95,.24],ring:[1.16,1.25]},sun:[-.384,.5,.776],altitude:180000};view.yardOn=p=>p.yard>1`);t.sysKey='kuat';
 try{const Y=G.yardOf({radius:R,axis:[.2,.95,.24],yard:1.205}),A=[2600,1300,0],B=[4200,3900,0];
  // A place in the open beside the ring, with a deck between it and the nearer enemy and none before the farther one.
  const clear=(P,q)=>[-250,0,250].every(a=>[-150,150].every(b=>!G.yardStruck(Y,by(P,[a,0,b]),by(P,q),true))),shut=(P,q)=>[-250,0,250].every(a=>[-150,150].every(b=>{const k=G.yardStruck(Y,by(P,[a,0,b]),by(P,q),true);return k&&k.t<.85;}));
  let P=null;for(let n=0;n<6000&&!P;n++){const o=G.yardOut(Y,Math.floor(rnd()*Y.n),[(rnd()-.5)*Y.L,(rnd()-.5)*12000,(rnd()-.5)*40000]);if(!G.yardPush(Y,o,700)&&shut(o,A)&&clear(o,B))P=o;}
  assert.ok(P,'such a place');t.P=P;const a=foe('a',A),c=foe('c',B),look=[1,.6,0];assert.equal(!!t.low,false);
  assert.ok(fight(8,{look}).includes(12));assert.equal(at(12).autoFoe.id,'c');t.targets=[a];for(const g of t.turrets)g.autoFoe=null;assert.deepEqual(fight(6,{look}).filter(id=>SMALL.includes(id)),[]);assert.equal(at(12).autoFoe.id,'a','laid on it');
  // With the planet gone there is no ring, and it is fired at.
  t.planetGone='kuat';assert.ok(fight(6,{look}).includes(12));t.planetGone=null;
  // What it takes for hidden is what a round flown along that line ends on; far from the ring nothing is asked.
  let hid=0,n=0,odd=0;for(let i=0;i<240;i++){const w=[rnd()-.5,rnd()-.5,rnd()-.5],d=C.norm(w),l=1500+rnd()*20000,says=call('trialGroundOnLine',t.P,d,l);x.b={pos:[...t.P],vel:d,life:9,tt:1};let ended=false;for(let k=0;k<l&&!ended;k+=150){x.b.prev=x.b.pos;x.b.pos=C.add(t.P,C.mul(d,Math.min(l,k+150)));run('trialYardCut(b)');ended=!!x.b.yard;}n++;if(says)hid++;if(says!==ended)odd++;}
  assert.ok(hid>n*.1&&hid<n*.9,`${hid} of ${n} hidden`);assert.ok(odd<=n*.01,odd+' answers differ from the round');assert.equal(call('trialLandNear'),true);t.P=[0,R+180000,0];assert.equal(call('trialLandNear'),false);
 }finally{Object.assign(t,{P:old.P,sysKey:old.sysKey,planetGone:null});view.yardOn=undefined;}
});
test('an enemy that can be hit is found close beside a hidden one, and is not written off by a late answer about the line of fire',async()=>{
 const t=await flown(),gun=at(12),dir=q=>call('tv.norm',q.map((v,i)=>v-t.P[i])),towards=(q,deg)=>(id,d)=>{const u=dir(q.pos);return d[0]*u[0]+d[1]*u[1]+d[2]*u[2]>Math.cos(deg*Math.PI/180);},turn=(deg,r)=>[r*Math.cos(deg*Math.PI/180),1300,r*Math.sin(deg*Math.PI/180)];
 // 8 degrees apart: nearer to the hidden one than the 12 degrees by which a gun at first keeps clear of a line found blocked.
 const a=foe('a',turn(0,3500)),b=foe('b',turn(8.5,4300));let shots=0;fight(12,{hidden:towards(a,4),each(){if(gun.firing)shots++;}});assert.equal(gun.autoFoe.id,'b');assert.ok(shots>60,'fires at the open one: '+shots);
 // The hull hides everything from the first enemy to just short of the second; the answers are a step (0.1 s of turning) old.
 const c=foe('c',turn(24,4300));t.targets=[a,c];gun.autoFoe=gun.autoShut=null;gun.rateRad=.35;shots=0;fight(20,{hidden:towards(a,20),late:true,each(){if(gun.firing)shots++;}});assert.equal(gun.autoFoe.id,'c');assert.ok(shots>100,'fires at the open one: '+shots+' '+JSON.stringify(gun.autoShut));
});
test('beyond the ship\'s sight an automatic gun waits for a gun lock of 2 s, and the enemy is warned from its first moment (user 2026-11-25「主砲管制砲撃にはロックが必要」「どこからロックされてるかが敵にバレる」)',async()=>{
 const t=await flown(),eye=call('trialEyeM',t.swSolo);assert.ok(eye>=1000&&eye<=2000);const unit=id=>({id,p:{len:300},shield:0,shieldMax:100});t.battle={b:{time:50,units:[]},me:t.swSolo};
 const far=foe('far',[4000,1500,0],{unit:unit('far')});for(const g of t.turrets){g.yaw=0;g.el=.35;}let first=null,n=0;fight(4,{each(){n++;if(first==null&&SMALL.some(id=>at(id).firing))first=n*DT;}});assert.ok(first>=2-1e-9&&first<2.6,'first shot after '+first);
 assert.deepEqual({...far.unit.gunWarn},{from:'me',at:50});const near=foe('near',[1100,700,0],{unit:unit('near')});t.targets=[near];assert.ok(Math.hypot(1100,700)<eye);first=null;n=0;fight(3,{each(){n++;if(first==null&&SMALL.some(id=>at(id).firing))first=n*DT;}});assert.ok(first<2,'within sight as soon as it is laid: '+first);assert.equal(near.unit.gunWarn,undefined);
 // A lock let go of begins anew; the player's own aimed fire has no wait, as before.
 t.targets=[];fight(3);t.targets=[far];first=null;n=0;fight(4,{each(){n++;if(first==null&&SMALL.some(id=>at(id).firing))first=n*DT;}});assert.ok(first>=2-1e-9,'anew '+first);
 // A ship fired at within sight that opens the range stays under fire: the lock is held at any distance, as a computed ship's (Core gunLockStep). It is warned from the moment it is out of sight.
 t.targets=[near];near.pos=t.P.map((v,i)=>v+[eye*.85,eye*.45,0][i]);fight(4);assert.equal(near.unit.gunWarn,undefined);let gap=0;for(let k=0;k<20;k++){near.pos=near.pos.map((v,i)=>v+[25,12,0][i]);if(!fight(DT).some(id=>SMALL.includes(id)))gap++;}assert.ok(Math.hypot(...near.pos.map((v,i)=>v-t.P[i]))>eye+200);assert.equal(gap,0,'no pause');assert.equal(near.unit.gunWarn?.from,'me');t.battle=null;
});
test('a gun put on the second trigger obeys it while it is pulled and fires by itself otherwise',async()=>{
 const t=await flown();for(const id of [12,14])at(id).fire={group:2};t.weaponSets=null;t.weapon=null;call('trialWeaponKeep');assert.deepEqual([...call('trialWeaponSets')].map(s=>[s.name,s.second,s.items.length]),[['175TT 砲',false,2],['175TT イオン砲',false,1],['前の40TT 砲',false,1],['後ろの40TT 砲',true,2]]);
 assert.deepEqual(fight(3,{fire2:true}),[12,14],'no enemy: at the sight');assert.deepEqual(fight(2),[]);foe('a',[4000,1500,0]);assert.deepEqual(fight(5),SMALL);assert.ok(fight(3,{fire2:true}).includes(12));assert.equal(at(12).autoFoe,null);
 // The row says so: the trigger's while it is held, automatic otherwise.
 const row=()=>call('trialWeaponNote',[...call('trialWeaponSets')].find(s=>s.second));fight(2);assert.match(row(),/自動/);run('trial.fire2=true');assert.doesNotMatch(row(),/自動/);assert.ok(!call('trialGunAuto',at(12)));run('trial.fire2=false');assert.ok(call('trialGunAuto',at(12)));
});
test('the switches, the gun mode and the ship\'s state hold the automatic guns too',async()=>{
 const t=await flown();foe('a',[4000,1500,0]);const order=o=>{t.swSolo.order=o;};
 order({});assert.deepEqual(fight(5),SMALL,'an ion gun without an order of its own waits (its rule needs the battle\'s figures of the target)');order({laser:'off',ion:'on'});assert.deepEqual(fight(5),[ION]);
 // The ion guns' switch of a ship has the three states of the map's card: 自動 is an order of its own.
 order({});assert.deepEqual(['ion-toggle','ion-toggle','ion-toggle'].map(c=>{call('trialCommand',c);return [t.swSolo.order.ion,call('trialGunSwitchState','ion')];}),[['on','ON'],['off','OFF'],['auto','自動']]);assert.deepEqual(['laser-toggle','laser-toggle'].map(c=>{call('trialCommand',c);return call('trialGunSwitchState','laser');}),['OFF','ON']);
 order({ion:'off'});assert.deepEqual(fight(5),SMALL);
 order({fire:false,ion:'on'});assert.deepEqual(fight(3),[],'hold fire');order({ion:'on'});run("trial.gunMode='home'");assert.deepEqual(fight(3),[],'the guns stowed fore and aft');run("trial.gunMode='free'");
 // In a battle an ion gun on 自動 fires once the target's field is down (Core gunSwitchOn).
 const unit={id:'u',p:{len:300},shield:80,shieldMax:100};t.targets=[];foe('b',[4000,1500,0],{unit});order({});assert.deepEqual(fight(4),SMALL);unit.shield=5;assert.deepEqual(fight(4),[...SMALL,ION]);
 // A ship out of the fight is left alone while another is still in it.
 t.targets=[];foe('beaten',[2500,1200,0],{unit:{...unit,id:'v',out:'戦闘不能'}});foe('live',[4500,1500,0],{unit:{...unit,id:'w'}});fight(1);assert.ok(SMALL.every(id=>at(id).autoFoe?.id==='live'));
 // Sunk, out of the fight or with the battle decided, the flown ship fires no more, from the very next step (its hull breaks up for some seconds with the guns still aboard, docs/destruction-scenes-2026-12-25.md).
 for(const end of [()=>{t.swSolo.dead=true;},()=>{t.swSolo.out='戦闘不能';},()=>{t.battle.result={kind:'sunk'};}]){t.battle={b:{time:0,units:[]},me:t.swSolo};t.swSolo.dead=t.swSolo.out=false;order({});t.weaponSets=null;assert.deepEqual(fight(4),[...SMALL,ION]);end();assert.deepEqual(fight(3),[]);}
 t.battle=null;t.swSolo.dead=t.swSolo.out=false;
 // A trench row is never the trigger's (user「砲列は自動攻撃に限定」).
 t.targets=t.targets.filter(q=>q.id==='live');at(12).trenchAggregate=true;t.weaponSets=null;pick('すべて');assert.deepEqual(fight(4),[12]);assert.ok(!fight(4,{fire:true}).includes(12)||at(12).autoFoe);assert.equal(call('trialGunPulled',at(12),true,true),false);
});
test('the row of an automatic set says what it is doing; a missile rack chosen leaves every gun automatic; a craft keeps its sets by kind and fires nothing by itself',async()=>{
 const t=await flown(),row=i=>call('trialWeaponNote',[...call('trialWeaponSets')][i]);t.swSolo.order={ion:'off'};assert.equal(row(2),'40TT 3連装ターボレーザー ×2・ISD 40TT 8連装ターボレーザー ×1 · 自動・撃てる敵なし');assert.match(row(1),/スイッチ OFF$/);
 foe('a',[4000,1500,0]);fight(4);assert.match(row(2),/自動射撃中 \d|自動・照準中 \d/);assert.match(call('trialWeaponListHTML'),/ほかの砲は自動射撃/);
 t.launchers=[{id:99,kind:'cmsl',ammo:0,ammo0:0,reload:0,cycle:4,queue:0,next:0,origin:[0,0,0]}];t.weaponSets=null;pick('ミサイル');assert.deepEqual(fight(4),[...TL,...SMALL]);{/* 2026-12-28 changed (user「地上兵器や艦船、航空機の操作UIも他のゲームなどを参考に作り直して」「1 操縦桿」, docs/control-ui-2026-12-28.md): trialWhyNot took the place of trialArcHint */t.battle={b:{time:0,units:[]},me:t.swSolo};t.aim={...t.aim,lock:{...t.targets[0],ship:true}};for(const q of t.turrets)q.arc=false;t.fire=true;assert.equal(call('trialWhyNot')?.text,'ミサイル：残弾なし','no guns of the trigger to bring to bear');t.battle=null;t.fire=false;}
 t.launchers=[];t.weaponSets=null;t.craft=true;t.weapon=null;call('trialWeaponKeep');assert.equal(t.weapon,null);assert.ok(t.turrets.every(q=>!call('trialGunAuto',q)));assert.equal([...call('trialWeaponSets')].filter(s=>s.gun).length,4,'stl, ion, triple40, oct40');flight.stop();
});
test('the chosen guns are charged first, up to their rated power, where the plant cannot feed them all (user 2026-11-28「管制してる砲が最優先で配分される」)',()=>{
 // As the flown ship's step does it: the shares of the plant first (allocateShipPower grants each gun its own), then the banks.
 const zlib=require('node:zlib'),TT=C.TT,after=(key,bolt,choose)=>{const p=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'prepared.json.gz')))).profile,u=C.fleetUnit('me',key,p,0),M=p.surface.mounts,guns=M.filter(m=>m.gun+m.ion>0&&!C.pdMount(u,m)),big=guns.filter(m=>Math.abs(m.boltTT-bolt)<1e-6*bolt&&!(m.ion>0));
  u.manual=true;u.surfaceBanks=Object.fromEntries(M.map(m=>[m.id,guns.includes(m)?0:m.capacity]));u._gunsFirst=choose?new Set(big.map(m=>m.id)):null;const s=C.fleetSystems(u),dt=.05,E=()=>Object.values(u.surfaceBanks).reduce((a,b)=>a+b,0),cap=M.reduce((n,m)=>n+m.capacity,0);let offered=0;
  for(let i=0;i<20;i++){const sol=C.allocateShipPower(u,s,{throttle:0,shields:0,weaponFireW:0,weapons:Math.min(Math.max(p.grid.Dw,p.grid.P)*s.weapon,(cap-E())*TT/dt*C.weaponInputFactor(p))},dt,'balanced');offered+=sol.got.weapons*dt/TT;C.surfaceManualCharge(u,sol.got.weapons,dt);}
  const sum=l=>l.reduce((n,m)=>n+u.surfaceBanks[m.id],0);return {chosen:sum(big),rest:sum(guns.filter(m=>!big.includes(m))),rated:big.reduce((n,m)=>n+m.power,0)/TT,capacity:big.reduce((n,m)=>n+m.capacity,0),frame:Math.max(1,Math.ceil(dt/big[0].cycle)),offered,n:big.length};};
 const r0=after('recusant',34,false),r1=after('recusant',34,true);assert.equal(r1.n,35);assert.ok(r1.chosen>2*r0.chosen&&r1.chosen>.75*r1.rated/* 2026-12-27 (expectation changed, user「加速も変える」, 「世代のまま遅くする」, docs/ship-generations-2026-12-27.md): was .85; the Recusant's guns are generation 2 and ask 1.2 times the power of the same plant, so the plant fills 77% of what they are rated for, not 92% */&&r1.chosen<=r1.rated,JSON.stringify([r0,r1]));assert.ok(r1.rest>0,'the rest shares what is left');near(r1.offered,r0.offered,.01*r0.offered,'no power is lost');
 const m1=after('munificent',.2,true);near(m1.chosen,m1.capacity*m1.frame,1e-6,'small guns are full at once, with the volleys they fire in a step of the flight (surfacePowerStep: a cycle of 24 ms in 50)');assert.equal(m1.frame,3);assert.ok(m1.rest>0);const i0=after('imperial',40,false),i1=after('imperial',40,true);assert.ok(i1.chosen>(1-1e-6)*i0.chosen,JSON.stringify([i0,i1]));near(i1.chosen+i1.rest,i0.chosen+i0.rest,1e-3*(i0.chosen+i0.rest),'a plant with more than every gun is rated for (2026-12-27: its feeds carry all of it, docs/full-power-guns-2026-12-27.md): the guns together get the same, the chosen ones no less');
});
test('a chosen gun that is full keeps no power from the others, and while the shield is refilled the guns get what the refill leaves, the chosen ones first (review 2026-12-25)',()=>{
 const zlib=require('node:zlib'),TT=C.TT,unit=(key,bolt,choose)=>{const p=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'prepared.json.gz')))).profile,u=C.fleetUnit('me',key,p,0),M=p.surface.mounts,big=M.filter(m=>m.gun+m.ion>0&&!C.pdMount(u,m)&&Math.abs(m.boltTT-bolt)<1e-6*bolt&&!(m.ion>0));u.manual=true;u._gunsFirst=choose?new Set(big.map(m=>m.id)):null;return {u,p,M,big};};
 // The Recusant's 2 PT gun chosen and full, the trigger not pulled, the other guns empty and firing: what the banks take in a second.
 const taken=choose=>{const {u,p,M,big}=unit('recusant',2000,choose);assert.equal(big.length,1);u.surfaceBanks=Object.fromEntries(M.map(m=>[m.id,big.includes(m)||C.pdMount(u,m)?m.capacity:0]));const s=C.fleetSystems(u),dt=.05,others=M.filter(m=>m.gun+m.ion>0&&!C.pdMount(u,m)&&!big.includes(m)),fire=others.reduce((n,m)=>n+m.volleyTT/m.cycle,0)*TT;let n=0;
  for(let i=0;i<20;i++){const sol=C.allocateShipPower(u,s,{throttle:0,shields:0,weaponFireW:fire,weapons:Math.max(p.grid.Dw,p.grid.P)*s.weapon},dt,'balanced');C.surfaceManualCharge(u,sol.got.weapons,dt);n+=u.surfaceLastFire.acceptedInputTT;}return n;};
 const t0=taken(false),t1=taken(true);assert.ok(t0>100&&t1>.97*t0,`the other guns are charged as before: ${t0} ${t1}`);
 // A refill of the Tector's and the Victory's shield (the plant has more than the generators can draw).
 for(const [key,bolt] of [['tector',175],['victory',40]]){const run2=choose=>{const {u,p,M,big}=unit(key,bolt,choose);u.surfaceBanks=Object.fromEntries(M.map(m=>[m.id,0]));u.shieldRefill={J:0};const s=C.fleetSystems(u),dt=.1;let n=0,shield=0;
   for(let i=0;i<20;i++){const sol=C.allocateShipPower(u,s,{throttle:0,shields:0,shieldGovernor:1,weaponFireW:0,weapons:Math.max(p.grid.Dw,p.grid.P)},dt,'balanced');C.surfaceManualCharge(u,sol.got.weapons,dt);n+=u.surfaceLastFire.acceptedInputTT;shield+=sol.got.shields*dt/TT;}
   return {n,shield,chosen:big.reduce((q,m)=>q+u.surfaceBanks[m.id],0)};},a=run2(false),b=run2(true);
  assert.ok(a.n>10&&b.n>.99*a.n,key+' the guns: '+JSON.stringify([a,b]));near(b.shield,a.shield,1e-3*a.shield,key+' the shield');assert.ok(b.chosen>.98*a.chosen/* 2026-12-27 (it was .999): the plant's surplus over the guns' rated power goes to every gun by its volley, and the point defence fills first */,key+' the chosen guns '+JSON.stringify([a,b]));}
 // Where the refill leaves less than the guns ask for (the Allegiance), the chosen ones take it first; the guns together get what they got.
 {const run3=choose=>{const {u,p,M,big}=unit('allegiance',720,choose);assert.equal(big.length,3);u.surfaceBanks=Object.fromEntries(M.map(m=>[m.id,C.pdMount(u,m)?m.capacity:0]));u.shieldRefill={J:0};const s=C.fleetSystems(u),dt=.05;let guns=0,shield=0;
   for(let i=0;i<10;i++){const sol=C.allocateShipPower(u,s,{throttle:0,shields:0,shieldGovernor:1,weaponFireW:0,weapons:Math.max(p.grid.Dw,p.grid.P)},dt,'balanced');C.surfaceManualCharge(u,sol.got.weapons,dt);guns+=sol.got.weapons*dt/TT;shield+=sol.got.shields*dt/TT;}
   return {guns,shield,chosen:big.reduce((q,m)=>q+u.surfaceBanks[m.id],0)};},a=run3(false),b=run3(true),say=JSON.stringify([a,b]);assert.ok(a.guns>100&&b.chosen>3*a.chosen,'the chosen guns first '+say);near(b.guns,a.guns,.01*a.guns,'the guns together '+say);near(b.shield,a.shield,1e-6*a.shield,'the shield '+say);}
 // Feeds that carry no more than three tenths of the chosen guns' rated power (a damaged trunk): what these cannot take goes to the other guns (review 2026-12-25: they were cut by the whole rated power).
 {const run4=choose=>{const {u,p,M,big}=unit('recusant',34,choose);for(const m of big)for(const l of p.grid.powerPaths)if(l.to===p.modules[m.module].port)l.cap=.3*m.power;u.surfaceBanks=Object.fromEntries(M.map(m=>[m.id,C.pdMount(u,m)?m.capacity:0]));const s=C.fleetSystems(u),dt=.05,rest=M.filter(m=>!big.includes(m)&&!C.pdMount(u,m));let guns=0;
   for(let i=0;i<10;i++){const sol=C.allocateShipPower(u,s,{throttle:0,shields:0,weaponFireW:0,weapons:Math.max(p.grid.Dw,p.grid.P)},dt,'balanced');C.surfaceManualCharge(u,sol.got.weapons,dt);guns+=sol.got.weapons*dt/TT;}
   const sum=l=>l.reduce((q,m)=>q+u.surfaceBanks[m.id],0);return {guns,chosen:sum(big),rest:sum(rest),all:sum(M)};},a=run4(false),b=run4(true),say=JSON.stringify([a,b]);assert.ok(b.chosen>.999*a.chosen&&b.rest>.95*a.rest,'the other guns '+say);near(b.guns,a.guns,.01*a.guns,'the guns together '+say);assert.ok(b.all>.95*a.all,'the banks together '+say);}
});
test('a restart while one of the ship\'s own craft is flown gives the ship\'s guns their switches back',async()=>{
 const t=await flown(),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),i=app.indexOf('function trialFlyRestore(');run(app.slice(i,app.indexOf('\n',i)));run('trialModelAsk=async()=>{}');
 // Flown: a craft, whose unit stands for the player in the battle.
 const home=t.asset;x.home={...home,p:t.p};run("trial.fly={homeAsset:home};trial.battle={b:{time:0,units:[]},me:{id:'craft',p:{name:'a craft',surface:null,modules:[]},order:{}}};trial.asset={...home,p:trial.battle.me.p}");assert.equal(call('trialFlyRestore'),true);
 assert.equal(at(ION).ionOnly,true);assert.equal(t.battle,null);assert.ok(call('trialGunAuto',at(ION)));flight.stop();
});
