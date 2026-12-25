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
// Some seconds of the guns' step with the lines of fire free (but for the guns named in blocked); the ids of the guns that fired, and what each automatic gun was on.
function fight(seconds,{fire=false,blocked=[],look=[1,.375,0]/* towards the enemy, so that no gun has far to turn */}={}){x.look=look;x.blocked=blocked;const shots=new Set();run(`trial.fire=${fire}`);
 for(let i=0;i<Math.round(seconds/DT);i++){run(`for(const t of trial.turrets){t.clearDir=trialBarrel(t,t.yaw,t.el).map(v=>v*1.3);t.clear=!blocked.includes(t.id);t.charge=1;}trial.t=(trial.t||0)+${DT};view.look=look;trialGunnery(${DT})`);for(const t of flight.trial.turrets)if(t.firing)shots.add(t.id);}
 run('trial.fire=false');return ids(shots);}
const pick=name=>{const i=[...call('trialWeaponChoices')].findIndex(([,n])=>n===name);assert.ok(i>=0,name);call('trialCommand','weapon:'+i);};

test('the sets are the yields of one bolt, the greatest first, turbolasers apart from ion guns; the greatest is in the player\'s hand from the start',async()=>{
 const t=await flown(),sets=[...call('trialWeaponSets')];assert.deepEqual(sets.map(s=>[s.name,ids(s.items.map(q=>q.id))]),[['175TT 砲',TL],['175TT イオン砲',[ION]],['40TT 砲',SMALL]]);
 for(const [id,tt] of [[10,175],[12,40],[13,40],[ION,175]])near(call('trialBoltTT',at(id)),tt,1e-9,'one bolt of '+id);assert.deepEqual([...call('trialWeaponChoices')].map(([,n])=>n),['すべて','175TT 砲','175TT イオン砲','40TT 砲']);
 assert.equal(t.weapon,sets[0].key,'the greatest yield');assert.deepEqual(ids([...t.turrets].filter(q=>call('trialGunAuto',q)).map(q=>q.id)),[...SMALL,ION]);
 // A set whose switch is off is not begun with: the Munificent's bow gun, say, waits for the player.
 for(const id of TL)at(id).manualFire=true;t.weapon=null;call('trialWeaponKeep');assert.equal(t.weapon,sets[1].key);for(const id of TL)at(id).manualFire=false;
 assert.deepEqual([[2500,'2.5PT'],[2000,'2PT'],[175,'175TT'],[1,'1TT'],[.2,'200GT'],[4e-6,'4MT']].map(([v])=>call('trialYieldText',v)),['2.5PT','2PT','175TT','1TT','200GT','4MT']);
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
test('an automatic gun takes the ship the player has locked, else stays with its own, else the nearest; one whose line is blocked is passed over',async()=>{
 const t=await flown();foe('near',[2500,1200,600]);foe('second',[5000,1500,-900]);fight(1);assert.ok(SMALL.every(id=>at(id).autoFoe?.id==='near'));
 t.targets[1].pos=[...t.targets[1].pos];t.targets[1].pos[0]-=3200;fight(1);assert.ok(SMALL.every(id=>at(id).autoFoe?.id==='near'),'kept, though the other is nearer now');
 run("trial.gunMode='enemy';trial.gunTarget=trial.targets[1]");fight(1);assert.ok(SMALL.every(id=>at(id).autoFoe?.id==='second'),'the locked ship first');run("trial.gunMode='free';trial.gunTarget=null");
 t.targets=[t.targets[0]];foe('other',[3500,1500,-900]);fight(1);assert.equal(at(12).autoFoe.id,'near');fight(2,{blocked:[12]});const seen=new Set();for(let i=0;i<30;i++){fight(DT,{blocked:[12]});seen.add(at(12).autoFoe?.id);}assert.ok(seen.has('other'),'blocked: the other one is tried '+[...seen]);assert.equal(at(13).autoFoe.id,'near');
});
test('the switches, the gun mode and the ship\'s state hold the automatic guns too',async()=>{
 const t=await flown();foe('a',[4000,1500,0]);const order=o=>{t.swSolo.order=o;};
 order({});assert.deepEqual(fight(5),SMALL,'an ion gun without an order of its own waits (its rule needs the battle\'s figures of the target)');order({laser:'off',ion:'on'});assert.deepEqual(fight(5),[ION]);order({ion:'off'});assert.deepEqual(fight(5),SMALL);
 order({fire:false,ion:'on'});assert.deepEqual(fight(3),[],'hold fire');order({ion:'on'});run("trial.gunMode='home'");assert.deepEqual(fight(3),[],'the guns stowed fore and aft');run("trial.gunMode='free'");
 // In a battle an ion gun on 自動 fires once the target's field is down (Core gunSwitchOn).
 const unit={id:'u',p:{len:300},shield:80,shieldMax:100};t.targets=[];foe('b',[4000,1500,0],{unit});order({});assert.deepEqual(fight(4),SMALL);unit.shield=5;assert.deepEqual(fight(4),[...SMALL,ION]);
 // A ship out of the fight is left alone while another is still in it.
 t.targets=[];foe('beaten',[2500,1200,0],{unit:{...unit,id:'v',out:'戦闘不能'}});foe('live',[4500,1500,0],{unit:{...unit,id:'w'}});fight(1);assert.ok(SMALL.every(id=>at(id).autoFoe?.id==='live'));
 // A trench row is never the trigger's (user「砲列は自動攻撃に限定」).
 at(12).trenchAggregate=true;t.weaponSets=null;pick('すべて');assert.deepEqual(fight(4),[12]);assert.ok(!fight(4,{fire:true}).includes(12)||at(12).autoFoe);assert.equal(call('trialGunPulled',at(12),true,true),false);
});
test('the row of an automatic set says what it is doing; a missile rack chosen leaves every gun automatic; a craft keeps its sets by kind and fires nothing by itself',async()=>{
 const t=await flown(),row=i=>call('trialWeaponNote',[...call('trialWeaponSets')][i]);t.swSolo.order={ion:'off'};assert.match(row(2),/^40TT 3連装ターボレーザー・ISD 40TT 8連装ターボレーザー · 3 門 · (.* · )?自動・撃てる敵なし$/);assert.match(row(1),/スイッチ OFF$/);
 foe('a',[4000,1500,0]);fight(4);assert.match(row(2),/自動射撃中 \d|自動・照準中 \d/);assert.match(call('trialWeaponListHTML'),/ほかの砲は自動射撃/);
 t.launchers=[{id:99,kind:'cmsl',ammo:0,ammo0:0,reload:0,cycle:4,queue:0,next:0,origin:[0,0,0]}];t.weaponSets=null;pick('ミサイル');assert.deepEqual(fight(4),[...TL,...SMALL]);
 t.launchers=[];t.weaponSets=null;t.craft=true;t.weapon=null;call('trialWeaponKeep');assert.equal(t.weapon,null);assert.ok(t.turrets.every(q=>!call('trialGunAuto',q)));assert.equal([...call('trialWeaponSets')].filter(s=>s.gun).length,4,'stl, ion, triple40, oct40');flight.stop();
});
test('the chosen guns are charged first, by no more than their rated power; the rest share what is left (user 2026-11-28「管制してる砲が最優先で配分される」)',()=>{
 const zlib=require('node:zlib'),p=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/imperial/prepared.json.gz')))).profile;
 const charge=first=>{const u=C.fleetUnit('me','imperial',JSON.parse(JSON.stringify(p)),0);u.manual=true;u.surfaceBanks=Object.fromEntries(p.surface.mounts.map(m=>[m.id,0]));u._gunsFirst=first;return u;};
 const guns=p.surface.mounts.filter(m=>m.controlled),big=guns.filter(m=>Math.abs(m.boltTT-175)<1e-6&&m.gun>0);assert.equal(big.length,6);
 const offered=big.reduce((s,m)=>s+m.power,0)*1.2,got=first=>{const u=charge(first);C.surfaceManualCharge(u,offered,1);return id=>u.surfaceBanks[id]||0;};
 const even=got(null),lead=got(new Set(big.map(m=>m.id))),sum=(f,l)=>l.reduce((s,m)=>s+f(m.id),0),rest=guns.filter(m=>!big.includes(m));
 assert.ok(sum(lead,big)>sum(even,big)*1.2,`first ${sum(lead,big)} vs shared ${sum(even,big)}`);near(sum(lead,big)+sum(lead,rest),sum(even,big)+sum(even,rest),.01*sum(even,guns),'the same power in all (a turret loses a little more to heat the fuller it is)');
 assert.ok(sum(lead,rest)>0,'the rest is shared by the others');for(const m of big)assert.ok(lead(m.id)<=m.power/C.TT*1.0001+sum(lead,rest),'no more than its rated power first');
});
