// 2026-12-24 (user「武装は上のレーザーと下のレーザーで別に撃て、この映像と同様の撃ち方、動き方が出来る別パーツ」「武装を選んで射撃できる仕組みも作って」): the two triggers and the choice of the weapon that the first one fires, in the trial
// (js/app.js), and the settings of an aircraft laser they go by (Core normalizeFire: the trigger, together or in turn, the rate, the color, the recoil). On the small walker of tests/helpers/small-walker.cjs:
// a pair of heavy guns below on the first trigger, in turn, 1.7 shots a second each, and a pair of light ones above on the second, together, 4 a second.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,near,call,step,look}=flight,plain=v=>JSON.parse(JSON.stringify(v));
const names=()=>[...call('trialWeaponChoices').map(([,name])=>name)],pick=name=>{const i=names().indexOf(name);assert.ok(i>=0,`${name} is no choice: ${names()}`);call('trialCommand','weapon:'+i);};
// The walker with launchers on its head (kinds of C.FITS), its guns looking ahead.
async function walker(launchers=[]){
 const w=smallWalker(C);w.launchers=launchers.map((k,i)=>{const id=w.s.nextId++;w.s.fits.push({id,k,p:[8.8+i,6.2,0],a:2,n:[0,1,0],ped:0,base:0,low:0});w.part(w.neck).motion.members.fits.push(id);return id;});settled(C,w.s);const t=await flight.start(w.s);look([1,0,0]);step(2);return {w,t};
}
// Holds the triggers for a time: the shots of every gun (seconds from the pull) and the missiles that left. ready: what is changed right before the pull.
function hold(t,first,second,seconds=1.2,ready){
 step(1);ready?.();const shots=Object.fromEntries(t.turrets.map(q=>[q.id,[]])),from=t.t,missiles=t.gun.missiles;t.fire=first;t.fire2=second;step(seconds,{dt:1/120,each:()=>{for(const q of t.turrets)if(q.shotAt>=from&&q.shotAt!==shots[q.id].at(-1))shots[q.id].push(q.shotAt);}});
 t.fire=t.fire2=false;for(const id in shots)shots[id]=shots[id].map(v=>+(v-from).toFixed(3));return {shots,missiles:t.gun.missiles-missiles};
}

test('each trigger fires the guns the design puts on it: the heavy pair in turn, the light pair together, each at its own rate',async()=>{
 const {w,t}=await walker(),[a,b]=w.low,[c,d]=w.up,gaps=l=>l.slice(1).map((v,i)=>v-l[i]);
 let h=hold(t,true,false,3);assert.deepEqual([h.shots[c],h.shots[d]],[[],[]]);for(const id of [a,b]){assert.equal(h.shots[id].length,id===b?6:5);for(const g of gaps(h.shots[id]))near([g],[1/1.7],.01);}
 near(gaps([...h.shots[a],...h.shots[b]].sort((p,q)=>p-q)),new Array(10).fill(1/3.4),.012,'one after the other, evenly');
 h=hold(t,false,true,3);assert.deepEqual([h.shots[a],h.shots[b]],[[],[]]);assert.deepEqual(h.shots[c],h.shots[d]);assert.equal(h.shots[c].length,12);for(const g of gaps(h.shots[c]))near([g],[.25],.01);
 // One trigger for both pairs, 「すべて同時」: each still fires in its own way, also when all four have one rate.
 for(const hz of [4,1.7]){for(const id of [c,d])t.turrets.find(q=>q.id===id).cycle=1/hz;pick('すべて同時');h=hold(t,true,false,3);near(gaps([...h.shots[a],...h.shots[b]].sort((p,q)=>p-q)),new Array(10).fill(1/3.4),.012,'the heavy pair keeps its even turn');assert.deepEqual(h.shots[c],h.shots[d]);assert.equal(h.shots[c].length,Math.ceil(3*hz));}
 for(const id of [c,d])t.turrets.find(q=>q.id===id).cycle=.25;pick('引き金ごと');
 // Both held: neither disturbs the other. One of a pair that fires together, held up, is waited for.
 h=hold(t,true,true,1.2);assert.deepEqual([a,b,c,d].map(id=>h.shots[id].length),[2,3,5,5]);h=hold(t,false,true,.6,()=>{t.turrets.find(q=>q.id===c).reload=.1;});assert.deepEqual(h.shots[c],h.shots[d]);near(h.shots[d].slice(0,2),[.1,.35],.01);
 // Every barrel shows it in the bolts: red, thick for the heavy guns; the plain look belongs to guns without settings.
 const look=id=>flight.call('pilotBoltLook',t.turrets.find(q=>q.id===id));assert.deepEqual([plain(look(a).col),plain(look(c).col)],[plain(C.BOLT_COLORS.red.rgb),plain(C.BOLT_COLORS.red.rgb)]);assert.ok(look(a).solid&&look(c).solid&&look(a).len>look(c).len&&look(a).size>look(c).size);
 assert.equal(call('pilotBoltLook',{pilot:true,tt:1e-6}),null);assert.equal(call('pilotBoltLook',{fire:{color:'red'}}),null);flight.stop();
});

test('the first trigger fires the weapon chosen and nothing else; the second keeps its own guns',async()=>{
 const {w,t}=await walker(['cmsl']),[a,b]=w.low,[c,d]=w.up;assert.equal(call('trialWeaponMany'),true);assert.deepEqual(names(),['引き金ごと','すべて同時','下のレーザー砲','上のレーザー砲',C.ORDNANCE.cmsl.short]);assert.equal(t.weapon??null,null,'until something is chosen the design decides');
 const missile=C.ORDNANCE.cmsl.short,fires=(first,second)=>{const h=hold(t,first,second,.7);return [...t.turrets.filter(q=>h.shots[q.id].length).map(q=>q.id),...(h.missiles?[missile]:[])];};
 for(const [name,one,two,both]of [['引き金ごと',[a,b],[c,d],[a,b,c,d]],['すべて同時',[a,b,c,d],[c,d],[a,b,c,d]],['下のレーザー砲',[a,b],[c,d],[a,b,c,d]],['上のレーザー砲',[c,d],[c,d],[c,d]],[missile,[missile],[c,d],[c,d,missile]]]){
  pick(name);assert.equal(flight.notes.at(-1),'武装：'+name);t.launchers[0].ammo=2;step(1.5);assert.deepEqual([fires(true,false),(step(1.5),fires(false,true)),(step(1.5),fires(true,true))],[one,two,both],name);}
 // 「次」 goes through them all, round and back.
 pick('引き金ごと');const seen=[];for(let i=0;i<5;i++){call('trialCommand','wnext');seen.push(names()[call('trialWeaponChoices').findIndex(([k])=>k===t.weapon)]);}assert.deepEqual(seen,[...names().slice(1),'引き金ごと']);assert.equal(t.weapon,null);
 call('trialWeaponPick','g|claser||1|999x999');assert.equal(t.weapon,null,'what is not aboard cannot be chosen');
 // The names on the buttons are short enough for them.
 const button=second=>call('trialTriggerName',second);assert.deepEqual([button(false),button(true)],['下の砲','上の砲']);pick('すべて同時');assert.deepEqual([button(false),button(true)],['すべて','上の砲']);pick(missile);assert.equal(button(false),missile);flight.stop();
});

test('a launcher chosen launches once a pull, and again as soon as a tube is ready while the trigger is held; the other kind stays aboard',async()=>{
 const {t}=await walker(['cmsl']),l=t.launchers[0];l.ammo=l.ammo0=5;const other={...l,id:9999,kind:'ptorp',_foilBase:undefined,ammo:5,ammo0:5,reload:0,queue:0,next:0};t.launchers.push(other);assert.equal(call('trialWeaponSets').filter(s=>!s.gun).length,2);
 pick(C.ORDNANCE.cmsl.short);const left=()=>[l.ammo,other.ammo];step(.5);
 t.fire=true;step(.2);assert.deepEqual(left(),[4,5]);step(.5);assert.deepEqual(left(),[4,5],'one for the pull');step(l.cycle*2);assert.deepEqual(left(),[2,5],'held on, one each time the tube is loaded again');t.fire=false;step(.1);
 // Pulled again before it is loaded: nothing leaves, and it is said once a pull, not in every picture.
 flight.notes.length=0;t.fire=true;step(.05);t.fire=false;step(.1);t.fire=true;step(.05);t.fire=false;assert.deepEqual(left(),[2,5]);assert.deepEqual([...flight.notes],new Array(2).fill('ミサイルを発射できません。再装填中か、残弾がありません'));
 step(2);l.ammo=0;flight.notes.length=0;t.fire=true;step(3);t.fire=false;assert.equal(flight.notes.length,1,'an empty launcher says so once a pull');assert.deepEqual(left(),[0,5]);assert.equal(t.gun.shots,0);
 // The key for missiles launches every kind as before.
 l.ammo=5;l.reload=0;call('trialCommand','missile');step(.1);assert.deepEqual(left(),[4,4]);flight.stop();
});

test('a weapon that is chosen is switched on and off again with the next choice; what was switched by hand stays',async()=>{
 const {t}=await walker(),order=()=>t.swSolo.order,on=k=>k==='heavy'?order().heavy==='on':order()[k]!=='off',gun=(id,k,more)=>({id,k,origin:[0,0,0],axis:[0,1,0],fw:[1,0,0],power:1e15,charge:1,cycle:4,barrels:1,arc:true,ready:true,...more});
 // A ship's guns: turbolasers, ion guns and a bow gun with a switch of its own that is off until it is wanted.
 t.craft=false;t.turrets=[gun(1,'twin40',{}),gun(2,'ion',{ion:true,ionOnly:true}),gun(3,'recProw',{manualFire:true})];t.launchers=[];const [tl,ion,bow]=['twin40','ion','recProw'].map(k=>C.FITS[k].short||C.FITS[k].name);t.swSolo.order={ion:'off'};assert.deepEqual([...names()].sort(),['すべて',tl,ion,bow].sort());
 pick(bow);assert.deepEqual(['heavy','ion','laser'].map(on),[true,false,true]);pick(ion);assert.deepEqual(['heavy','ion','laser'].map(on),[false,true,true],'the bow gun is off again');pick('すべて');assert.deepEqual(['heavy','ion','laser'].map(on),[false,false,true]);
 pick(tl);assert.deepEqual(['heavy','ion','laser'].map(on),[false,false,true],'one that is on is not touched');const press=k=>call('trialCommand',k+'-toggle');press('heavy');pick(bow);pick('すべて');assert.equal(on('heavy'),true,'switched on by hand, it stays on');
 press('heavy');pick(bow);press('heavy');press('heavy');pick('すべて');assert.equal(on('heavy'),true,'and so it does when the hand comes after the choice');
 // Another switch pressed meanwhile is no word about this one: it still goes back.
 press('heavy');assert.equal(on('heavy'),false);pick(bow);press('ion');press('ion');pick('すべて');assert.deepEqual(['heavy','ion'].map(on),[false,false]);
 pick(ion);press('ion');assert.equal(on('ion'),false);assert.equal(call('trialGunOrdered',t.turrets[1]),false,'switched off by hand it does not fire though it is chosen');
 // What stood there before comes back as it was: a ship without an order for its bow gun (the fleet's own 自動) has none again, after the next choice and at the end of the flight.
 pick('すべて');t.swSolo.order={};pick(bow);assert.equal(order().heavy,'on');pick('すべて');assert.equal('heavy' in order(),false);
 // A choice whose switch is off by the time another flight begins (a new unit has the ship's own orders) does not stay.
 pick(bow);const key=t.weapon;call('trialWeaponKeep');assert.equal(t.weapon,key);t.weaponSwitch=null;t.swSolo.order={};call('trialWeaponKeep');assert.equal(t.weapon,null);
 const unit=t.swSolo;pick(bow);assert.equal(unit.order.heavy,'on');flight.stop();assert.equal('heavy' in unit.order,false);
});

test('an enemy or the targets arriving make a battle round the flown ship, in which another unit stands for it: the chosen gun goes on firing, and each unit gets its own orders back',async()=>{
 const {t}=await walker(),gun=(id,k,more)=>({id,k,origin:[0,0,0],axis:[0,1,0],fw:[1,0,0],power:1e15,charge:1,cycle:4,barrels:1,arc:true,ready:true,...more}),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),body=(name)=>{const i=app.search(new RegExp('function '+name+' ?\\('));assert.ok(i>=0,name);for(let j=app.indexOf('}',i);j>0;j=app.indexOf('}',j+1)){const code=app.slice(i,j+1);try{new Function(code);return code;}catch{}}};
 t.craft=false;t.turrets=[gun(1,'twin40',{}),gun(3,'recProw',{manualFire:true})];t.launchers=[];const bow=C.FITS.recProw.short||C.FITS.recProw.name,fires=()=>[...t.turrets].filter(q=>call('trialGunPulled',q,true,false)&&call('trialGunOrdered',q)).map(q=>q.id);
 flight.run("page={find:()=>null};var msPatrolBearing=()=>null,shipShort=n=>n,PATROL={again:1,mean:1},patrolExp=()=>1;Object.assign(trial,{p:{...trial.p,modules:[],mods:[],len:100,width:50,height:30},powerMode:'auto',volley:'salvo',escorts:[]});var spaceRefresh=()=>{},theFoe=()=>[{key:'x',name:'x',p:trial.p}];C_fleetUnit=(id,key,p,team)=>({id,key,p,team,order:{},pos:[0,0,0]});C_fleetBattle=units=>({units});");
 const patched=name=>body(name).replace(/C\.fleetUnit\(/g,'C_fleetUnit(').replace(/C\.fleetBattle\(/g,'C_fleetBattle(').replace(/C\.fleetPrepareCollision\?\.\(units\)/g,'0');for(const name of ['patrolBattleStart','patrolBattleClose','spaceBattleInit'])flight.run(patched(name));
 const own=t.swSolo;for(const [begin,end] of [["patrolBattleStart(theFoe())","patrolBattleClose(trial.battle)"],["spaceBattleInit({escorts:[],foes:[],flag:{order:{}}})","trial.battle=null"]]){
  t.pat={uid:1,civ:[],encK:1};t.battle=null;own.order={};pick('すべて');assert.deepEqual(fires(),[1]);pick(bow);assert.deepEqual(fires(),[3]);flight.run(begin);const me=t.battle.me;assert.notEqual(me,own);assert.deepEqual([me.order.heavy,'heavy' in own.order],['on',false],begin);assert.deepEqual(fires(),[3],begin+': the trigger still fires the chosen gun');
  if(end==='trial.battle=null')continue;flight.run(end);assert.equal(t.battle,null);assert.deepEqual([own.order.heavy,'heavy' in me.order],['on',false],end);assert.deepEqual(fires(),[3]);pick('すべて');assert.equal('heavy' in own.order,false);
  // Switched off by hand it is not switched on again: the choice is dropped, and the trigger fires what the ship has on.
  pick(bow);call('trialCommand','heavy-toggle');flight.run(begin);assert.equal(t.weapon,null);assert.equal(t.battle.me.order.heavy==='on',false);assert.deepEqual(fires(),[1]);t.battle=null;}
 // The three switches on the screen, which a patrol's battle does not draw anew, say what the unit flown at the moment has on, with a weapon chosen or none.
 const buttons=Object.fromEntries(['laser','ion','heavy'].map(k=>[`[data-trial-cmd="${k}-toggle"]`,{textContent:'',setAttribute(n,v){this[n]=v;}}]));flight.run('var switchesOnScreen={};page={find:s=>switchesOnScreen[s]||null};');Object.assign(flight.run('switchesOnScreen'),buttons);t.turrets.push(gun(2,'ion',{ion:true,ionOnly:true}));
 const said=()=>Object.values(buttons).map(b=>b.textContent.split(' ').at(-1)),real=()=>{const o=call('trialSystemsUnit').order;return [o.laser!=='off',o.ion!=='off',o.heavy==='on'].map(v=>v?'ON':'OFF');};
 for(const [first,choice] of [[{},'すべて'],[{heavy:'on'},bow],[{ion:'off'},C.FITS.ion.short||C.FITS.ion.name],[{ion:'off',laser:'off'},'すべて'],[{laser:'off'},C.FITS.twin40.short||C.FITS.twin40.name]]){t.battle=null;t.pat={uid:1,civ:[],encK:1};t.weapon=null;t.weaponSwitch=null;own.order={...first};pick(choice);const name=JSON.stringify([first,choice]);
  flight.run('patrolBattleStart(theFoe())');assert.deepEqual([said(),fires()],[real(),fires()],name+' an enemy');flight.run('patrolBattleClose(trial.battle)');assert.deepEqual(said(),real(),name+' it is over');}
 flight.run('page=null');flight.stop();
});

test('a choice that is dropped leaves the guns the turns they have without one, in a craft flown a second time too',async()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),w=smallWalker(C);for(const id of [...w.low,...w.up])delete w.fit(id).fire;settled(C,w.s);const t=await flight.start(w.s);look([1,0,0]);step(2);
 // Four guns of one rate on one trigger take turns, every .0625 s; with the lower pair chosen it is the turn of two.
 const turns=()=>JSON.stringify(t.turrets.map(q=>[q.seq,q.seqN])),four=turns(),low=[...call('trialWeaponSets')].find(s=>s.items.some(q=>q.id===w.low[0])).key;assert.deepEqual(plain(t.turrets.map(q=>q.seqN)),[4,4,4,4]);call('trialWeaponPick',low);assert.notEqual(turns(),four);const two=turns();
 t.weapon='g|gone';call('trialWeaponKeep');assert.deepEqual([t.weapon,turns()],[null,four]);
 // The craft is left with the pair chosen, by way of the page's own hand-over, to a ship without such a gun, and taken over again with the guns it had.
 call('trialWeaponPick',low);assert.equal(turns(),two);const i=app.indexOf('function trialFlyAdopt('),j=app.indexOf('\n}',i)+2;flight.run('var spaceWorld=()=>trial.P,spaceVel=()=>[0,0,0],spaceRotU=()=>trial.R,spaceSync=()=>{},spaceOrders=()=>{},spaceRefresh=()=>{};'+app.slice(i,j));
 flight.run(`var craftA=trial.asset,craftKept={turrets:trial.turrets,launchers:trial.launchers},shipA={key:'ship',p:{...trial.p,len:500},geometry:{center:[0,0,0],turrets:[],launchers:[]}},uS={id:'s',order:{},mods:[],p:shipA.p},uC={id:'c',order:{},mods:[],p:trial.p};trial.battle={E:[1,0,0,0,1,0,0,0,1],O:[0,0,0],b:{units:[uS,uC]},me:uC,modIndex:new Map()};trialFlyAdopt(shipA,uS,null)`);
 assert.equal(t.weapon,null);assert.equal(t.turrets.length,0);flight.run('trialFlyAdopt(craftA,uC,craftKept)');assert.equal(t.turrets.length,4);assert.equal(turns(),four);flight.run('trial.battle=null');flight.stop();
});

test('a choice loads no gun: however often the weapon is changed with the trigger held, each gun waits for its own time',async()=>{
 const {w,t}=await walker(),[a,b]=w.low,at=id=>t.turrets.find(q=>q.id===id),names=['下のレーザー砲','すべて同時','引き金ごと'];step(1);const times={[a]:[],[b]:[]};t.fire=true;let n=0;
 step(3,{dt:1/120,each:i=>{for(const id of [a,b])if(at(id).shotAt!==times[id].at(-1)&&at(id).shotAt>0)times[id].push(at(id).shotAt);if(i%7===0)call('trialWeaponPick',[...call('trialWeaponChoices')].find(([,name])=>name===names[n%3])[0]),n++;}});t.fire=false;
 for(const id of [a,b]){assert.ok(times[id].length>=3);times[id].slice(1).forEach((v,i)=>assert.ok(v-times[id][i]>=1/1.7-.01,`${v-times[id][i]} s between two shots of one gun`));}
 // The pair that fires together keeps what it has left of its load, too.
 at(w.up[0]).reload=at(w.up[1]).reload=.2;pick('上のレーザー砲');assert.deepEqual(w.up.map(id=>at(id).reload),[.2,.2]);
 // Two pairs of one rate that fire in turn: once both are chosen, in the middle of the fire of the first, all four share the time evenly.
 for(const id of w.up)Object.assign(at(id),{cycle:1/1.7,fire:{group:2,color:'red'}});pick('引き金ごと');step(1);t.fire=true;step(1.35);pick('すべて同時');step(.6);const all=[];step(3,{dt:1/120,each:()=>{for(const id of [...w.low,...w.up])if(at(id).shotAt!==at(id).seen){at(id).seen=at(id).shotAt;all.push(at(id).shotAt);}}});t.fire=false;
 const gaps=all.slice(4).map((v,i,l)=>i?v-l[i-1]:1/6.8);assert.ok(gaps.length>12);near(gaps,gaps.map(()=>1/6.8),.012,'four guns, evenly');flight.stop();
});

test('launchers under a held trigger: one passed on the way to another weapon launches nothing, a ship\'s tubes in a battle are waited for by the battle\'s own clock, and a launch that cannot be is said once',async()=>{
 const {t}=await walker(['cmsl']),missile=C.ORDNANCE.cmsl.short,l=t.launchers[0];l.ammo=5;step(1);
 t.fire=true;step(.1);pick(missile);step(1);assert.equal(l.ammo,5,'chosen with the trigger already held');t.fire=false;step(.05);t.fire=true;step(.1);assert.equal(l.ammo,4,'a pull of its own');t.fire=false;step(.1);
 // A ship's launcher: its rounds are the battle's, ready again when the battle says so (launcherT). Held: ordered again at that moment, not in every picture before it.
 const unit={launcherT:[3]},orders=[],rows=[{id:1,ammo:4,ammo0:8,cycle:20,reload:0,queue:0,next:0}];flight.x.unit=unit;Object.assign(t,{craft:false,launchers:rows,turrets:[],weaponSets:null,battle:{me:unit}});flight.run('trialLauncherModule=()=>({unit,index:0});trialLauncherPowered=()=>true;spaceAmmo=()=>true;');
 const pull=(on,at)=>{t.t=at;t.mslOrder=false;call('trialWeaponLaunch',on);if(t.mslOrder)orders.push([at,t.mslAgain]);};call('trialWeaponPick',call('trialWeaponSets')[0].key);assert.equal(call('trialTubeWait',rows[0]),3);assert.match(call('trialMissileStateOf',rows).text,/^3 秒$/,'the button counts the seconds of the battle');
 pull(true,10);pull(true,10.1);pull(true,12);unit.launcherT[0]=0;pull(true,13);assert.deepEqual(orders,[[10,false],[13,true]],'the pull itself, and the moment the tube is ready');
 // Nothing came of the order (no lock, say): tried again half a second later while the trigger is held, and at once with a pull of its own.
 t.mslNext=13.5;pull(true,13.2);pull(true,13.6);pull(false,13.7);t.mslNext=20;pull(true,13.8);assert.deepEqual(orders.slice(2),[[13.6,true],[13.8,false]]);t.battle=null;t.craft=true;flight.stop();
});

test('a new trial and another design begin without a choice; the same trial begun again keeps it',async()=>{
 const {w,t}=await walker();pick('上のレーザー砲');const key=t.weapon;call('trialReset');assert.equal(t.weapon,key);flight.stop();assert.equal(t.weapon,null);await flight.start(w.s);assert.equal(t.weapon??null,null);pick('すべて同時');flight.stop();
 // A choice the ship does not have (taken over from another one in a battle) is dropped.
 await flight.start(w.s);t.weapon='g|claser||1|999x999';call('trialReset');assert.equal(t.weapon,null);flight.stop();
});

test('a design with one kind of gun and no settings has nothing to choose and fires as before',async()=>{
 const w=smallWalker(C);for(const f of w.s.fits)delete f.fire;for(const id of w.up)w.fit(id).boreM=.24,w.fit(id).barrelM=2.6;settled(C,w.s);const t=await flight.start(w.s);look([1,0,0]);step(2);assert.equal(call('trialWeaponMany'),false);assert.deepEqual(names(),['すべて',C.FITS.claser.short]);assert.equal(call('trialSecondTrigger'),false);
 const h=hold(t,true,false,.6),order=[...t.turrets.map(q=>q.id)];assert.deepEqual(order.map(id=>h.shots[id].length>1),[true,true,true,true]);assert.equal(new Set(order.map(id=>h.shots[id][0])).size,4,'four guns of one rate in turn, as since 2026-11-25');near([Math.max(...order.map(id=>h.shots[id][0]))-Math.min(...order.map(id=>h.shots[id][0]))],[.75/4],.02);
 assert.deepEqual(plain(hold(t,false,true,.6).shots),Object.fromEntries(order.map(id=>[id,[]])),'the second trigger has nothing to fire');call('trialCommand','wnext');assert.ok(Object.values(hold(t,true,false,.6).shots).every(l=>l.length>1),'the key for the next weapon changes nothing');flight.stop();
});

test('the keys and the pad: Space and U hold the triggers, Y and the numbers choose; without a gun on the second trigger its key and button do nothing',async()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j+b.length)+'\n';};
 // The page's own listeners (bindTrial) and what the pad does in flight (PAD_HOST), with the menus closed.
 flight.run('globalThis.OPR={open:false}');/* 2026-12-30 the plan before a battle has keys of its own (js/app.js OPR): shut here */
 flight.run(`const heard={},window={addEventListener:(name,f)=>heard[name]=f},voy={},trialSetStick=()=>{},padContext=()=>'pilot',padScope=()=>null,padHudMenu=()=>null;`);
 flight.run(cut('const TRIAL_KEYS=','\nfunction trialKeyStick(){').replace(/function trialKeyStick\(\)\{$/m,'')+cut('function trialKeyStick(){','\n')+cut(" window.addEventListener('keydown',e=>{if(!trial.on||OPR.open||e.ctrlKey",'trial.fireKey2=false;});\n')+cut('const PAD_HOST = {','\n  }};\n'));
 const send=(name,code,o={})=>{flight.x.e={code,target:{matches:()=>false},preventDefault(){this.taken=true;},stopImmediatePropagation(){},...o};flight.run(`heard.${name}(e)`);return !!flight.x.e.taken;},pad=(name,...a)=>{flight.x.pad=a;return flight.run(`PAD_HOST.${name}(...pad)`);},shots=()=>t.turrets.filter(q=>{const n=q.shotAt;step(.6);return q.shotAt!==n;}).map(q=>q.id);
 const {w,t}=await walker();assert.equal(call('trialSecondTrigger'),true);
 assert.equal(send('keydown','KeyU'),true);assert.deepEqual([!!t.fireKey,t.fireKey2],[false,true]);assert.deepEqual(plain(shots()),plain(w.up));send('keyup','KeyU');assert.equal(t.fireKey2,false);
 send('keydown','Space');assert.deepEqual([t.fireKey,t.fireKey2],[true,false]);send('keydown','KeyU');send('blur');assert.deepEqual([t.fireKey,t.fireKey2],[false,false],'the page out of sight lets go of both');
 const chosen=()=>names()[call('trialWeaponChoices').findIndex(([k])=>k===t.weapon)];send('keydown','KeyY');assert.equal(chosen(),'すべて同時');send('keydown','KeyY',{repeat:true});assert.equal(chosen(),'すべて同時','held down it chooses once');
 for(const [i,name]of names().entries()){assert.equal(send('keydown','Digit'+i),true);assert.equal(chosen(),name);}assert.equal(send('keydown','Digit9'),false,'a number without a weapon');assert.equal(chosen(),names().at(-1));
 pad('press','prev','pilot',null,false);assert.equal(chosen(),'引き金ごと');/* 2026-12-28 changed (user「地上兵器や艦船、航空機の操作UIも他のゲームなどを参考に作り直して」「1 操縦桿」, docs/control-ui-2026-12-28.md): L1 chooses, Back pauses, R1 is the second trigger too, R2 the first, L2 the larger picture */for(const [b,k]of[['trigR','fire'],['next','fire2'],['trigL','zoom']]){pad('press',b,'pilot',null,false);assert.equal(!!t[k],true,b);pad('release',b,'pilot');assert.equal(!!t[k],false,b);}pad('press','cancel','pilot',null,false);assert.equal(t.fire2,true);pad('release','cancel','pilot');assert.equal(t.fire2,false);pad('press','confirm','pilot',null,false);assert.equal(t.fire,true);pad('release','confirm','pilot');assert.equal(t.fire,false);
 // Every gun on the first trigger: before 2026-12-24 there was neither key nor button, and pulled they would have been an order to fire to the escorts' guns.
 for(const id of w.up)delete w.fit(id).fire;settled(C,w.s);await flight.start(w.s);assert.equal(call('trialSecondTrigger'),false);send('keydown','KeyU');pad('press','cancel','pilot',null,false);assert.deepEqual([!!t.fireKey2,!!t.fire2],[false,false]);flight.stop();
});

test('the open weapon list stays open when the arriving targets make the page draw the controls anew; the pad\'s table names its new buttons',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),i=app.indexOf('function trialHudRemount('),x=vm.createContext({});
 // The controls are written anew with both windows closed, as trialHudHTML writes them.
 vm.runInContext(`let made=0;const opened=[],nodes={},trial={on:true},trialHudHTML=()=>'hud',trialBindHud=()=>{},trialHudUpdate=()=>{},trialSpawnRender=()=>opened.push('ships'),trialWeaponList=on=>{opened.push('weapons '+on);nodes['#thWeapons'].hidden=!on;},hud={set innerHTML(v){made++;nodes['#thSpawn']={hidden:true};nodes['#thWeapons']={hidden:true};}},$=q=>q==='#trialHud'?hud:nodes[q]||null;${app.slice(i,app.indexOf('\nfunction ',i+20))}`,x);const go=code=>vm.runInContext(code,x);
 go('trialHudRemount()');assert.deepEqual([...go('opened')],[],'nothing was open the first time');go('trialHudRemount()');assert.deepEqual([...go('opened')],[]);go("nodes['#thWeapons'].hidden=false;trialHudRemount()");assert.deepEqual([...go('opened'),go("nodes['#thWeapons'].hidden"),go("nodes['#thSpawn'].hidden")],['weapons true',false,true]);
 go("opened.length=0;nodes['#thWeapons'].hidden=true;nodes['#thSpawn'].hidden=false;trialHudRemount()");assert.deepEqual([...go('opened')],['ships']);assert.equal(go('made'),4);
 const table=vm.runInContext('('+app.slice(app.indexOf('const DEFAULT_TABLE = [')+22,app.indexOf('];',app.indexOf('const DEFAULT_TABLE = ['))+1)+')',vm.createContext({})),row=k=>[...table].find(r=>r[0]===k)?.[1];assert.match(row('B/○'),/射撃2/);assert.match(row('L1/R1'),/次の武装/);assert.match(row('L2/R2'),/射撃/);assert.match(row('Back'),/一時停止/);/* 2026-12-28 the new places */
 const english=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');for(const r of table)for(const text of r)if(/[\u3040-\u30ff\u3400-\u9fff]/.test(text))assert.ok(english.includes(JSON.stringify(text)+':'),text+' has its English');
});

test('weapons of one name are told apart by where they stand, else by their bore',()=>{
 const t=flight.trial,gun=(id,boreM,at,more={})=>({id,k:'claser',pilot:true,origin:at,rule:{kind:'laser',boreM,barrelM:2,shotKt:100},cycle:1,barrels:1,charge:1,power:1,...more}),listed=l=>{Object.assign(t,{turrets:l,launchers:[],weapon:null,p:{len:12},craft:true,on:true});return [...call('trialWeaponSets').map(s=>s.name)].sort();},N=C.FITS.claser.short;
 assert.deepEqual(listed([gun(1,.1,[0,0,1]),gun(2,.1,[0,0,-1])]),[N],'the same guns to either side are one weapon');assert.deepEqual(listed([gun(1,.1,[0,3,0]),gun(2,.2,[0,1,0])]),['上の'+N,'下の'+N].sort());assert.deepEqual(listed([gun(1,.1,[8,1,0]),gun(2,.2,[0,1.1,0])]),['前の'+N,'後ろの'+N].sort());
 assert.deepEqual(listed([gun(1,.1,[0,0,0]),gun(2,.2,[0,2,0]),gun(3,.3,[0,4,0])]),['上の'+N,'中段の'+N,'下の'+N].sort());assert.deepEqual(listed([gun(1,.1,[0,0,0]),gun(2,.2,[.1,.1,0])]),[N+' 100 mm',N+' 200 mm']);
 // One kind of gun on both triggers is two weapons; point defence, which fires by itself, is none.
 assert.equal(listed([gun(1,.1,[0,0,0]),gun(2,.1,[0,0,2],{fire:{group:2}})]).length,2);
 // Guns on the second trigger alone: the first one fires none of them until they are chosen, and the list says so. One weapon is nothing to choose from.
 listed([gun(1,.1,[0,0,0],{fire:{group:2}})]);assert.deepEqual(names(),['引き金ごと','すべて同時',N]);assert.deepEqual([call('trialTriggerName2',false),call('trialTriggerName2',true)],['なし',N]);assert.equal(call('trialWeaponMany'),false);flight.notes.length=0;call('trialWeaponNext');assert.deepEqual([t.weapon,[...flight.notes]],[null,['選べる武装は 1 種類です']]);
 // The button's short name leaves out the kind of gun only where nothing else stands in that place.
 const chosen=i=>{t.weapon=call('trialWeaponSets')[i].key;return call('trialTriggerName',false);};listed([gun(1,.1,[0,0,0]),gun(2,.2,[0,2,0])]);assert.deepEqual([chosen(0),chosen(1)].sort(),['上の砲','下の砲']);
 listed([gun(1,.1,[0,0,0]),gun(2,.2,[0,2,0]),{...gun(3,.1,[0,0,0]),k:'cturret'},{...gun(4,.2,[0,2,0]),k:'cturret'}]);assert.ok(call('trialWeaponSets').every((s,i)=>chosen(i)!=='下の砲'&&chosen(i)!=='上の砲'),'two kinds stand above and two below');t.weapon=null;assert.deepEqual(listed([gun(1,.1,[0,0,0]),gun(2,.2,[0,3,0],{pdCapable:true,pilot:false})]),[N]);Object.assign(t,{turrets:[],on:false});
});

test('the list shows every choice with what it is and whether it can fire, and marks the one chosen',async()=>{
 const {w,t}=await walker(['cmsl']),rows=[],texts={},cell=()=>({textContent:'',closest(){return this;},setAttribute(k,v){this[k]=v;}}),list={hidden:true,innerHTML:'',querySelectorAll:()=>rows},hud={querySelector:s=>s==='#thWeapons'?list:texts[s]||(texts[s]=cell())};
 flight.x.found=s=>({'#trialHud':hud,'#thWeapons':list})[s]||null;flight.run('page={find:found}');pick('下のレーザー砲');call('trialCommand','weapons');assert.equal(list.hidden,false);const drawn=[...list.innerHTML.matchAll(/data-trial-cmd="weapon:(\d)" aria-pressed="(\w+)"><b>([^<]+)/g)].map(m=>[+m[1],m[2],m[3].trim()]);
 assert.deepEqual(drawn,names().map((name,i)=>[i,String(name==='下のレーザー砲'),name]));for(const [i]of drawn)rows.push(Object.assign(cell(),{dataset:{weaponRow:String(i)}}));t.launchers[0].ammo=2;step(.2);call('trialWeaponHud');
 assert.deepEqual(rows.map(r=>r['aria-pressed']),drawn.map(r=>r[1]));assert.match(rows[2].textContent,/^2 門 · 522 kt · 毎秒 1\.7 発 · 射撃可 2$/);assert.match(rows[3].textContent,/^2 門 · 50 kt · 毎秒 4\.0 発 · 射撃可 2$/);assert.match(rows[4].textContent,/^1 基 · 1 発$/);assert.equal(texts['[data-th="weapon"]'].textContent,'下のレーザー砲');assert.equal(texts['[data-th="fire2"]'].textContent,'上の砲');
 look([0,0,1]);step(3);call('trialWeaponHud');assert.match(rows[2].textContent,/射界外$/);for(const id of w.low)t.turrets.find(q=>q.id===id).dead=true;call('trialWeaponHud');assert.equal(rows[2].textContent,'破壊されています');call('trialCommand','weapons');assert.equal(list.hidden,true);flight.run('page=null');flight.stop();
});

test('the settings of an aircraft laser: only what differs from an ordinary one is kept, and the rate is no more than its cooling allows',()=>{
 const fire=(w,k='claser')=>{const o=C.normalizeFire(k,w);return o===undefined?null:plain(o);};assert.deepEqual(fire({group:2,together:true,hz:1.7,color:'red',recoil:true}),{group:2,together:true,hz:1.7,color:'red',recoil:true});
 for(const none of [undefined,null,{},{group:1,together:false,hz:4,recoil:false},{group:3,together:'yes',hz:'2',color:'pink',recoil:1},{color:['red']},{color:'__proto__'},{hz:9},{hz:NaN},'red',[2]])assert.equal(fire(none),null,JSON.stringify(none));
 assert.deepEqual(fire({hz:.01}),{hz:.2});for(const k of ['claserL','claserH','cturret'])assert.deepEqual(fire({group:2},k),{group:2});for(const k of ['pd','twin40','cmsl','itl','nothing'])assert.equal(fire({group:2,color:'red'},k),null,k);assert.equal(fire({recoil:true},'cturret'),null,'a turret of its own drive has no barrel that runs back');
 assert.deepEqual(Object.keys(C.BOLT_COLORS).sort(),['blue','cyan'/* 2026-12-27 the SPHA-T's beam: docs/spha-venator-2026-12-27.md */,'green','red','yellow']);for(const {name,rgb}of Object.values(C.BOLT_COLORS)){assert.ok(name);assert.ok(rgb.length===3&&rgb.every(v=>v>=0&&v<=255));}
 // Without a rate of its own it is the 4 a second of every aircraft laser. A slower one fires the same shot less often, and takes that much less power.
 assert.deepEqual([undefined,{},{hz:1.7},{hz:9},{hz:0}].map(f=>C.craftLaserHz(f)),[4,4,1.7,4,4]);const rule=f=>C.fitSpec({id:1,k:'claser',p:[0,0,0],a:2,boreM:.24,barrelM:2.6,rateHz:2,...(f?{fire:f}:{})}).gunRule,free=rule(),slow=rule({hz:1.7}),group=rule({group:2,color:'red'});
 near([free.rateHz,free.cycle,slow.rateHz,slow.cycle],[4,.25,1.7,1/1.7],1e-9);near([slow.shotKt,slow.rangeM,slow.ratedPowerW/free.ratedPowerW],[free.shotKt,free.rangeM,1.7/4],1e-9);assert.deepEqual(plain(group),plain(free),'the trigger and the color change nothing else');
});
