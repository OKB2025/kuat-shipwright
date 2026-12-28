'use strict';
/* 2026-12-27 (user「ヴェネター等が全力射撃しても反応炉の35%しか使えてない。艦内設備に必要な分以外は全て砲撃に突っ込めれれるようにして」「砲はただの蛇口のようなもので実質的な火力は艦そのものの
   反応炉で基本決まる そしてその供給に任意の砲に対して蓄電が追加されることで短時間の高火力投射が可能になる」): the turbolasers and ion guns that bear share all the plant leaves after the ship's own
   systems, whatever their number and size; the charging zones' store pours out through the main guns in MAIN_FEED.burstS. Spec: docs/full-power-guns-2026-12-27.md. */
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),TT=C.TT;
const near=(a,b,e,m='')=>assert.ok(Math.abs(a-b)<=Math.abs(b)*e,`${m} ${a} vs ${b}`),plain=x=>JSON.parse(JSON.stringify(x));
// A 500 m hull with a reactor, converters for all its output and guns of one kind in a row on its deck; the first 12 m hold the charge when asked for, the space past x 330 m the laser gas.
function ship(guns,{kind='triple40',charge=false,main=false}={}){
 const s=C.newShip({L:500,W:300,H:160,plan:'rect',sec:'rect'},'Taps');s.parts=[{id:1,k:'gen',d:130,c:[250,80,0]},{id:3,k:'fuel',d:100,c:[125,80,0]}];
 s.fits=Array.from({length:guns},(_,i)=>({id:10+i,k:kind,p:[60+i*42,160,0],a:2,ped:0,base:0,low:0,float:false,...(main?{gunRole:'main'}:{})}));s.nextId=40;
 const a=C.zoneSplit(s,1,0,12);if(charge)C.zoneSetKind(s,a.ids[0],'charge');const t=C.zoneSplit(s,a.ids[1],0,330);C.zoneSetKind(s,t.ids[1],'storage');C.zoneSetContents(s,t.ids[1],{gas:1});
 C.syncCompartments(s);assert.equal(C.enableSurfaceMode(s,true).ok,true);s.deckHeatM3=2.4e5;return s;}
const made=(...a)=>{const s=ship(...a),S=C.computeStats(s);return {s,S,p:C.fleetProfile(S,'taps',s)};};
// The ship lies still in the menu's battle and fires at one abeam that takes everything and does not fire back; what it fires (TT/s) after the first seconds.
function fire(p,seconds,{order={},each=()=>{},from=5}={}){
 const u=C.fleetUnit('me','taps',plain(p),0),t=C.fleetUnit('t','taps',plain(p),1);u.pos=[0,0,0];t.pos=[0,1200,3000];const b=C.fleetBattle([u,t],true);b.seed=7;C.fleetPrepareCollision([u,t]);const dt=.25;let n=0,k=0;
 for(let i=0;i<seconds/dt;i++){u.order={...u.order,type:'hold',fire:true,...order};t.order={...t.order,type:'hold',fire:false};C.fleetTick(b,dt);t.shield=t.shieldMax;t.hp=t.hpMax??t.hp;t.dead=t.out=false;t.mods=t.mods.map(()=>1);each(u,i*dt);if(i*dt>=from){n+=u.surfaceLastFire?.spent||0;k++;}}
 return {u,rate:n/(k*dt)};}
test('the same plant gives the same sustained fire whatever the number of guns, all of it but the ship\'s own systems',()=>{
 const got=[1,3,8].map(n=>{const {s,S,p}=made(n),r=fire(p,20);return {n,rate:r.rate,design:C.gunSustained(s,S).tt,share:r.u.pw.wpn/p.grid.P,rated:p.surface.mounts.reduce((q,m)=>q+m.power,0)/p.grid.P};});
 const say=JSON.stringify(got);assert.ok(got[0].rated<.5&&got[1].rated<1,'a few guns are rated for less than the plant '+say);
 for(const g of got){assert.ok(g.share>.9,'the guns take the plant '+say);near(g.rate,got[0].rate,.02,'the same fire '+say);near(g.rate,g.design,.05,'as the design screen says '+say);}
});
test('under way the guns keep their rated power, the engines take what they are ordered and the guns take the rest; an ordered jump comes before that rest too',()=>{
 const {p}=made(1),g=p.grid,rated=p.surface.mounts.reduce((q,m)=>q+m.power,0),De=.5*g.P;assert.ok(rated<.3*g.P,'one gun, rated for little of the plant');
 const share=(throttle,jump)=>{const u=C.fleetUnit('me','taps',{...plain(p),grid:{...plain(g),De}},0);u.pos=[0,0,0];u.noJump=!jump;if(jump)u.hyperClass=1;const t=C.fleetUnit('t','taps',plain(p),1);t.pos=[0,1200,3000];u.surfaceBanks=Object.fromEntries(p.surface.mounts.map(m=>[m.id,0]));const got=C.shipCombatPowerDemand(u,{throttle,shields:0,weapons:g.P,weaponFireW:1e30,weaponTarget:t,weaponVolley:1},.25);return got.weapons/g.P;};
 const still=share(0,false),half=share(.5,false),full=share(1,false),jump=share(0,true),say=JSON.stringify({still,half,full,jump,rated:rated/g.P});
 assert.ok(still>.95,'at rest all of it '+say);near(half-full,.25,.02,'each half of the throttle takes its quarter '+say);assert.ok(half>=.95-.25&&half<=still-.25,'and no more '+say);near(jump,rated/g.P,.02,'a jump being charged leaves the rated power '+say);
});
test('the store pours out in burstS through the main guns, whatever their number, on top of the plant; then the plant alone fires',()=>{
 for(const n of [1,4]){const {s,S,p}=made(n,{charge:true,main:true}),b=C.gunBurst(s,S);let empty=null,first=null,burst=0,after=0,k=0;
  const r=fire(p,C.MAIN_FEED.burstS+14,{each:(u,t)=>{const f=u.surfaceLastFire?.spent||0;if(first==null&&u.mainFeeding)first=t;if(first!=null&&empty==null&&u.mainStore<1e-6*p.mainStore.tt)empty=t;if(first!=null&&t>first+2&&empty==null)burst+=f;if(empty!=null&&t>empty+2){after+=f;k++;}}});
  const say=JSON.stringify({n,first,empty,left:r.u.mainStore,gas:r.u.laserGas,burst:burst/(empty-first-2),after:after/(k*.25),b});near(empty-first,C.MAIN_FEED.burstS,.05,'emptied '+say);near(burst/(empty-first-2),b.tt,.06,'the design screen\'s figure '+say);near(after/(k*.25),b.sustained,.06,'afterwards the plant\'s '+say);assert.ok(r.u.ht.qJ/r.u.ht.capacityJ<=C.HEAT.gunStart+.02,'no overheating '+say);}
});
test('where the cooling cannot follow, the store pours out slower, the ship does not overheat and its fire does not collapse',()=>{
 const {s,S,p}=made(4,{charge:true,main:true}),alone=C.gunSustained(s,S).tt,flow=C.gunBurst(s,S).tt;p.heat={...p.heat,capacityJ:p.heat.capacityJ*.1,dis:p.heat.dis.map(d=>({...d,cap:d.cap*.2}))};const rates=[];let top=0,sum=0,k=0;
 fire(p,60,{each:(u,t)=>{sum+=u.surfaceLastFire?.spent||0;if(++k===20){if(t>5)rates.push(sum/5);sum=0;k=0;}top=Math.max(top,u.ht?.qJ/u.ht?.capacityJ);}});
 const say=JSON.stringify({alone,flow,rates,top});assert.ok(rates.reduce((a,b)=>a+b)/rates.length>.8*alone&&Math.min(...rates)>.5*alone,'a hot ship loses some of its fire (user 2026-11-28「熱が溜まるごとの損失率の上昇」), not most of it '+say);assert.ok(rates.some(x=>x<.9*flow),'slower than the store could '+say);assert.ok(top<C.HEAT.gunStart+.08,'the heat store stays near where the guns\' losses begin '+say);
});
test('a salvo ship lays up the plant\'s output between its volleys, and guns shot away leave the rest all of it (physics review 2026-12-27)',()=>{
 const {s,S,p}=made(3),all=C.gunSustained(s,S).tt,salvo=fire(p,45,{order:{volley:'salvo'}}).rate;near(salvo,all,.08,'salvo');
 const half=fire(p,20,{each:u=>{for(const m of p.surface.mounts.slice(1))u.mods[m.module]=0;}}).rate;near(half,all,.05,'one gun of three left');
});
test('nothing but an ordered jump heats a firing ship past gunStart, and its engines leave the guns their rated fire\'s heat (physics review 2026-12-27)',()=>{
 const {p}=made(3);p.heat={...p.heat,dis:p.heat.dis.map(d=>({...d,cap:d.cap*.2}))};let top=0;const late=[];const r=fire(p,60,{each:(u,t)=>{top=Math.max(top,u.ht.qJ/u.ht.capacityJ);if(t>40)late.push(u.surfaceLastFire?.spent||0);}});
 const say=JSON.stringify({top,rate:r.rate,late:late.reduce((a,b)=>a+b,0)/late.length*4});assert.ok(top<C.HEAT.gunStart+.05,say);assert.ok(late.reduce((a,b)=>a+b,0)/late.length*4>.8*r.rate,'the fire does not fade '+say);
});
test('a flown ship\'s guns ask for what they can pour out whichever weapon is chosen, light guns too (regression review 2026-12-27)',()=>{
 const {p}=made(2,{kind:'triple40'}),u=C.fleetUnit('me','taps',plain(p),0);u.manual=true;u._tapGuns=new Set(p.surface.mounts.map(m=>m.id));u.surfaceBanks=Object.fromEntries(p.surface.mounts.map(m=>[m.id,m.capacity]));
 const ask=first=>{u._gunsFirst=first;return C.shipCombatPowerDemand(u,{throttle:0,shields:0,weapons:p.grid.P,weaponFireW:p.grid.Dw},1/60).weapons;};
 const none=ask(null),chosen=ask(new Set(p.surface.mounts.map(m=>m.id)));near(none,chosen,1e-6,'all weapons or one chosen');assert.ok(none>.95*p.grid.P,'the whole plant past full stores '+none/p.grid.P);
});
test('a design without surface settings pours out its plant in battle as one with them, and the design figures stay finite in odd designs',()=>{
 const s=ship(4);s.surfaces=undefined;const S=C.computeStats(s),p=C.fleetProfile(S,'record',s);assert.equal(p.surface?.mounts,undefined);assert.equal(p.gunTap,1);
 const u=C.fleetUnit('me','r',plain(p),0),t=C.fleetUnit('t','r',plain(p),1);u.pos=[0,0,0];t.pos=[0,1200,3000];const b=C.fleetBattle([u,t],true);b.seed=7;let n=0;for(let i=0;i<80;i++){u.order={...u.order,type:'hold',fire:true};t.order={...t.order,type:'hold',fire:false};C.fleetTick(b,.25);t.shield=t.shieldMax;t.hp=t.hpMax??t.hp;t.dead=t.out=false;t.mods=t.mods.map(()=>1);if(i>=20)n+=u.gunFiredTT||0;}
 near(n/15,C.gunSustained(s,S).tt,.08,'a record without mounts');
 const none=C.newShip({L:300,W:120,H:80},'No plant');none.parts=[];none.fits=[{id:3,k:'triple40',p:[100,80,0],a:2,ped:0,base:0,low:0,float:false,gunRole:'main'}];none.nextId=4;const N=C.computeStats(none);assert.equal(C.gunSustained(none,N).tt,0);assert.equal(C.gunBurst(none,N),null);
 const ion=ship(2,{kind:'ion'}),I=C.computeStats(ion);near(C.gunSustained(ion,I).tt,C.gunSustained(s,S).tt,.1,'ion cannons alone are outlets too');
});
test('a ship that pours its plant into the guns still fills its point defence\'s volley every step, before them (2026-12-28)',()=>{
 const p=JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'data/examples/victory/prepared.json.gz')))).profile,u=C.fleetUnit('me','v',p,0),t=C.fleetUnit('t','v',plain(p),1);u.pos=[0,0,0];t.pos=[0,600,5000];
 const pd=p.surface.mounts.filter(m=>m.dualPurpose),b=C.fleetBattle([u,t],true);b.seed=7;assert.ok(pd.length>0);let least=1,fired=0;
 for(let i=0;i<60;i++){u.order={...u.order,type:'hold',fire:true,launch:false};t.order={...t.order,type:'hold',fire:false,launch:false};if(i>=20)for(const m of pd)u.surfaceBanks[m.id]=0;C.fleetTick(b,.25);t.shield=t.shieldMax;t.dead=t.out=false;t.mods=t.mods.map(()=>1);
  if(i>=20){fired+=u.surfaceLastFire?.spent||0;for(const m of pd)least=Math.min(least,u.surfaceBanks[m.id]/m.capacity);}}
 assert.ok(fired/10>300,'the guns fire: '+fired/10);assert.ok(least>.99,'a volley emptied is there again a step later: '+least);
});
test('the point defence fires from its own store, tens of seconds of it, which no other gun draws from; it is full again soon and needs no room in the ship (user 2026-12-28)',()=>{
 const p=JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'data/examples/victory/prepared.json.gz')))).profile,mk=()=>{const u=C.fleetUnit('me','v',plain(p),0),t=C.fleetUnit('t','v',plain(p),1);u.pos=[0,0,0];t.pos=[0,600,5000];const b=C.fleetBattle([u,t],true);b.seed=7;return {u,t,b};};
 const {u,t,b}=mk(),pd=u.p.surface.mounts.filter(m=>m.dualPurpose),sum=()=>pd.reduce((n,m)=>n+u.surfaceBanks[m.id],0),full=pd.reduce((n,m)=>n+C.pdStoreTT(u,m),0),dt=.25;
 let shot=0;const go=n=>{for(let i=0;i<n;i++){u.order={...u.order,type:'hold',fire:true,launch:false};t.order={...t.order,type:'hold',fire:false,launch:false};C.fleetTick(b,dt);shot+=u.surfaceLastFire?.spent||0;t.shield=t.shieldMax;t.dead=t.out=false;t.mods=t.mods.map(()=>1);}};
 go(24);near(sum(),full,1e-6,'full beside guns that take all the plant leaves');assert.ok(shot>0);
 // Cut off from the plant: every step at a round straight ahead, until nothing comes.
 C.fleetDefense(u,[t]);let s=0;for(;s<400;s++){const before=sum(),got=C.fundAutomaticPointDefense(u,[0,300,2000],dt,{});if(!(got>0)||!(sum()<before))break;}
 assert.ok(s*dt>=C.PD_STORE.burstS*.99&&s*dt<=C.PD_STORE.burstS*2.01,'it lasts '+s*dt+' s');
 for(const m of pd)u.surfaceBanks[m.id]=0;go(Math.ceil(C.PD_STORE.fillS/dt)+1);near(sum(),full,1e-4,'full again in fillS while the guns fire');
 for(const m of pd)u.surfaceBanks[m.id]=0;for(let i=0;i<C.PD_STORE.fillS/dt+1;i++){u.order={...u.order,type:'hold',fire:false,launch:false};t.order={...t.order,type:'hold',fire:false,launch:false};C.fleetTick(b,dt);}near(sum(),full,1e-4,'and while they hold their fire');assert.ok(u.energy<=u.p.wCap*(1+1e-9),'the store is beside the volleys the ship keeps');
 for(const k of Object.keys(C.FITS)){const d=C.fitSpec({k});if(d&&C.weaponRoles(d).pointDefense&&d.tt>0)assert.ok(C.gunRoomless({k})&&C.pdStoreM3(d.tt)<50,k+' keeps it in its base: '+C.pdStoreM3(d.tt)+' m³');}
});
