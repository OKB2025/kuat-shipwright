// 2026-12-27 (user「艦船を実際に着陸できるようにしてこのアクラメイターを使えるようにして入れ込んで」; docs/ship-landing-2026-12-27.md): the landing strut as an ordinary part, what a ship's legs bear, the ground it can stand on, the landing, the stand and the take-off of
// the trial (js/app.js, without a page), and the ship as its own landing craft in the ground battle.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'), onPost = require('./helpers/on-post.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),H=trialOf(root),{C,G,run,x,trial}=H,plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e,t='')=>assert.ok(Math.abs(a-b)<=e,`${t}: ${a} ≠ ${b}`);
// A box of 120 x 40 x 14 m whose underside lies at y 20, on struts of d m that stand up into it, each with a plate of `foot` m on its end.
function shipOn(spots,{d=3,L=10,foot=6,land=false}={}){
 const s=C.newShip({...C.HULLS.block,L:120,W:40,H:14},'脚で立つ箱');C.ensurePrimaryHull(s,{newDesign:true}).c=[60,27,0];let id=s.nextId;const legs=spots.map(([px,pz])=>{const strut=id++,plate=id++;
  s.parts.push({id:strut,k:'strut',c:[px,20+L/2-.1,pz],s:[d,d,L],form:'cylinder',taper:0,exterior:true,surfaceNormal:[0,-1,0]},{id:plate,k:'struct',c:[px,19.65,pz],s:[foot,foot,.5],form:'box',taper:0,exterior:true});s.parts[s.parts.length-2].motion={members:{parts:[plate],fits:[]}};return {strut,plate};});
 s.nextId=id;C.remount(s,{keepFitPose:true});C.syncCompartments(s);return {s,legs};
}
const FOUR=[[30,12],[30,-12],[90,12],[90,-12]],rigOf=s=>C.Motion.rig(s),mass=9000;

test('the strut is an ordinary part: in the list of parts, sunk into the face it is set on, kept with its settings',()=>{
 assert.equal(C.PARTS.strut.name,'着陸脚');assert.ok(!C.PARTS.strut.catalogHidden);assert.ok(C.isMoverPart({k:'strut'})&&C.isRoundPart({k:'strut'}));
 const {s,legs}=shipOn(FOUR),p=s.parts.find(p=>p.id===legs[0].strut);p.motion=C.normalizeMotion('strut',{reach:5,hi:20,members:p.motion.members});assert.deepEqual(plain(p.motion),{reach:5,members:{parts:[legs[0].plate],fits:[]}});
 const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s)))),q=back.parts.find(q=>q.id===p.id);assert.equal(q.k,'strut');assert.equal(q.motion.reach,5);assert.deepEqual(plain(q.s),[3,3,10]);
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.ok(app.includes("k==='strut'?'長さ'"),'its length has a name on the screen');assert.ok(app.includes("strut:'着陸脚の動き'"));
});
test('a leg is a strut, what stands on its end, and struts in a row; all of it goes down by the same length',()=>{
 const {s,legs}=shipOn(FOUR),rig=rigOf(s),g=rig.gear;assert.equal(g.legs.length,4);near(g.low,20,1e-6,'the bottom of the hull, not of its feet');for(const l of g.legs){assert.equal(l.links.length,1);near(l.reach,8,1e-6,'four fifths of its length');near(l.area,36,1e-6,'its sole');near(l.low,19.4,1e-6);near(l.down,1,1e-9);}
 const T=C.Motion.place(rig,[],C.Motion.gearState(rig,[2,2,3,3])),i=rig.links.findIndex(l=>l.parts.includes(legs[2].plate));near(T[i].t[1],-3,1e-9,'the foot goes down with its strut');assert.equal(C.Motion.gearState(rig,[99,0,0,0])[g.legs[0].links[0]],8,'no farther than it reaches');
});
test('two struts in a row are one leg: the inner one goes with the outer one, and carries the foot',()=>{
 const {s}=shipOn(FOUR);let id=s.nextId;const inner=id++,outer=id++,plate=id++;s.parts.push({id:outer,k:'strut',c:[110,24.9,0],s:[4,4,10],form:'cylinder',taper:0,exterior:true,surfaceNormal:[0,-1,0]},{id:inner,k:'strut',c:[110,24.9,0],s:[2,2,10],form:'cylinder',taper:0,exterior:true,surfaceNormal:[0,-1,0]},{id:plate,k:'struct',c:[110,19.65,0],s:[5,5,.5],form:'box',taper:0,exterior:true});s.nextId=id;
 s.parts.find(p=>p.id===outer).motion={members:{parts:[inner],fits:[]}};s.parts.find(p=>p.id===inner).motion={members:{parts:[plate],fits:[]}};const g=rigOf(s).gear,l=g.legs.find(l=>l.links.length===2);assert.ok(l,'one leg of two struts');near(l.reach,16,1e-6);near(l.area,25,1e-6);
});
test('what the legs bear follows the thickness of the columns and the size of the feet; the ground a pad gives is harder',()=>{
 const f=(o,more={})=>C.landingFigures(rigOf(shipOn(FOUR,o).s),{mass,x:60,...more}),a=f({});assert.equal(a.ok,true,a.why);assert.equal(a.legs,4);near(a.groundT,4*36*20e6/1e3/9.80665,1,'20 MPa over four soles');near(a.bearT,Math.min(a.holdT,a.groundT),a.bearT*1e-9);
 near(f({foot:12}).groundT/a.groundT,4,1e-6,'twice the side, four times the ground');near(f({},{pad:true}).groundT/a.groundT,5,1e-6);const thick=f({d:6});near(thick.holdT/a.holdT,4,.05,'four times the section');assert.ok(a.clearM>=C.LANDING.leastM&&a.spareM>=0);
});
test('a ship stands on three legs or more, about its weight, straight down and stout enough; else it is said what is missing',()=>{
 const why=(spots,o,more={})=>C.landingFigures(rigOf(shipOn(spots,o).s),{mass,x:60,...more}).why;assert.equal(why([[30,12],[30,-12],[90,0]]),null);assert.equal(why([[30,12],[90,-12]]),'few');assert.equal(why([[30,12],[30,-12],[50,0]]),'poise','its weight is ahead of them');assert.equal(why(FOUR,{d:.3,foot:.4},{mass:5e7}),'weak');
 const {s}=shipOn(FOUR);for(const p of s.parts)if(p.k==='strut')p.motion.reach=.1;const short=rigOf(s);short.gear.low=19.4;assert.equal(C.landingFigures(short,{mass,x:60}).why,'short');for(const k of Object.keys(C.LANDING_WHY_NOT))assert.match(C.LANDING_WHY_NOT[k],/着陸脚/);
});
test('a design without struts has no landing figures and lands nowhere, as before',()=>{const {s}=shipOn([]);assert.equal(C.landingStats(s,{mass}),null);assert.equal(C.REPULSORLIFT.shipsLand,false);assert.equal(rigOf(s)?.gear,undefined);});
test('the ground it can stand on: a slope it leans with, a hollow its legs reach into, no hill under its hull, no water under its feet',()=>{
 const legs=FOUR.map(([a,b])=>({x:a-60,z:b,low:-.6,reach:8,down:1})),under=[[0,0,0],[40,0,0],[-40,0,0]],fit=feel=>C.landingFit({legs,under,clear:1},feel),flat=fit(()=>5);near(flat.b,1,1e-9);near(flat.h,5,1e-9);
 const slope=fit((x,z)=>5+.05*x-.02*z);near(slope.sx,.05,1e-9);near(slope.sz,-.02,1e-9);near(slope.b,1,1e-9);assert.equal(fit(x=>.2*x),null,'too steep');
 const hump=fit((x,z)=>Math.abs(x)<15&&Math.abs(z)<8?3:0);near(hump.b,3.4,1e-9,'it stands higher over a low hump');assert.equal(fit((x,z)=>Math.abs(x)<15&&Math.abs(z)<8?9:0),null,'higher than its legs');assert.ok(fit((x,z)=>Math.abs(x)<15?-60:0),'a pit under the hull is no hindrance');
 assert.equal(fit((x,z)=>x<0&&z>0?null:0),null);const odd=fit((x,z)=>x>0&&z>0?-2:0);near(odd.need.reduce((a,b)=>a+b,0),-2.4,1e-9);assert.ok(Math.max(...odd.need)-Math.min(...odd.need)>.9,'each leg goes down to its own ground');
});

// ---- the trial ----
run(`var trialSlingHeld=()=>[],trialSlingUnder=q=>q,trialSlingReach=()=>0,fxPuff=()=>{},rnd=(a,b)=>(a+b)/2;SYSTEMS.endor={key:'endor',name:'試験',planet:{kind:8,radius:${H.RADIUS}},sun:[.8,.4,.4],floor:0,altitude:3e5}`);
function fly(s,p={}){
 x.a={key:'k',design:s,stats:{},p:{name:s.name,len:120,width:40,height:15,accel:3000,maxSpeed:3000,turnRate:.2,mass,landing:{ok:true,x:60},...p},geometry:(x.s=s,run('Gfx.fleetGeometry(s,{trial:true})'))};
 run(`trial.sysKey='endor';trial.asset=a;trial.p=a.p;trial.ground=false;trial.on=true;trial.mode='trial';trial.turrets=[];trial.launchers=[];trial.R=[1,0,0,0,1,0,0,0,1];trial.P=[0,${H.RADIUS}+8e4,0];trial.t=0;trial.swSolo={p:{modules:[]},order:{}};trial.jump=null;trial.systemsUnit=null;trialRigReset();
 {const up=tv.norm([.3,.9,.2]);trial.P=tv.scale(up,trialSys().planet.radius+1500);trial.R=trialFrame(tv.norm(tv.cross(up,[1,0,0])),up);trial.V=[0,0,0];trial.chart=null;trial.field=null;trial.land=null;trialAirStep(null);}`);
}
const step=(s,out=false)=>{x.off=out;for(let i=0;i<s*20&&run('trialLandMove(.05,off)');i++);};
test('on the player’s word it finds a place, comes down, stands on its legs and rises again',()=>{
 fly(shipOn(FOUR).s);run('trialLandCommand()');assert.equal(trial.land.phase,'search');assert.equal(run('trialLandMove(.05,false)'),true);assert.equal(trial.land.phase,'fly');
 const site=trial.land.site,up=C.norm(trial.P);assert.ok(C.len(C.sub(site.P,trial.P))<1e4);let lowest=Infinity;for(let i=0;i<20*200&&trial.land.phase==='fly';i++){run('trialLandMove(.05,false)');lowest=Math.min(lowest,trial.land.y);assert.ok(C.len(trial.V)<420,'no faster than it may');}
 assert.equal(trial.land.phase,'stand');assert.ok(lowest>=-1,'never through the ground: '+lowest);near(C.len(C.sub(trial.P,site.P)),0,1e-6);assert.equal(C.len(trial.V),0);step(3);
 // Each sole lies on the ground under it.
 const g=run('trialLandGear()'),rig=trial.rig;rig.rig.gear.legs.forEach((l,i)=>{x.q=[l.c[0]-60,l.c[2]];const T=rig.T[l.links[0]],c=C.add(C.Motion.ap(T.R,l.c),T.t);x.w=C.add(trial.P,run('(v=>trialApply(trial.R,v))')(C.sub(c,trial.asset.geometry.center)));const over=run('tv.len(w)-trialSys().planet.radius-(()=>{const q=trialCityAt(w);return Gfx.landFloor(8,q[0],q[1],null)[0];})()');assert.ok(over>-.05&&over<1.5,`foot ${i} ${over} m over the ground`);});
 assert.ok(g.ok);run('trialLandCommand()');assert.equal(trial.land.phase,'close');step(60);assert.equal(trial.land,null,'free again');assert.ok(run('trialOver(trial.P)')>80);assert.ok(trial.rig.state.every(v=>!(v>0)),'its legs are in');
});
test('without power for its lift the legs give way and the hull comes to lie on the ground; with it the ship is raised again',()=>{
 fly(shipOn(FOUR).s,{mass:4e6});run('trialLandCommand()');step(200);assert.equal(trial.land.phase,'stand');const g=run('trialLandGear()');assert.ok(g.f.share>0&&g.f.share<1,'its legs bear a part of it: '+g.f.share);
 const u=trial.swSolo;step(4);near(trial.land.y,0,1e-9);u.lift=.6;u.powerLossDisabled=true;step(2);assert.ok(trial.land.sag,'its legs give way');assert.match(trial.warn,/電力不足/);step(60);const q=trial.land.site;near(trial.land.y,-(q.b-q.least),1e-9,'its hull lies on the ground');
 run('trialLandCommand()');assert.equal(trial.land.phase,'stand','it cannot take off');u.powerLossDisabled=false;step(400);near(trial.land.y,0,1e-9,'raised again');run('trialLandCommand()');step(60);assert.equal(trial.land,null);
});
// ---- the ground battle ----
const R=run('Rts'),GD=run('Ground'),record={ok:true,x:0,clear:2,legs:[{x:-60,z:-20,low:0,reach:9,down:1},{x:-60,z:20,low:0,reach:9,down:1},{x:70,z:0,low:0,reach:9,down:1}],under:[[0,0,0],[-90,0,4],[90,0,4],[0,50,6],[0,-50,6]],ramps:[{at:[0,-30],n:[0,-1],wide:60,high:4},{at:[0,30],n:[0,1],wide:60,high:4}],carry:{troops:9000,size:4,box:[25,60,20,1],seatSize:4/9000}};
function force(n=2){const f='republic',t=R.REGIMENT_TEMPLATES[f],veh={};for(const c of t.companies)for(const [k,m] of Object.entries(t.vehicles[c]||{}))veh[k]=(veh[k]||0)+m*n;return R.canonGround([{kind:'troops',count:R.COMPANY_TROOPS*t.companies.length*n},...Object.entries(veh).map(([type,count])=>({kind:'vehicle',type,count}))],f,1e9);}
const unit=(o={})=>({id:'u1',design:'landing_ship',name:'揚陸艦',p:{name:'揚陸艦',len:200,width:110,height:40,landing:record},ground:force(),...o});
function battle(u,{at=()=>[0,null],down}={}){const own=GD.shipCraft(u),b=GD.createBattle({seed:3,planet:{kind:2,name:'試験'},land:{at},sides:[{faction:'republic',ai:true,role:'attack',forces:GD.forcesFromRegiments(u.ground,'republic',u.id),lift:{craft:[own,...GD.liftCraft([{craft:'laat',n:2,src:{unit:u.id}}])]}},{faction:'cis',ai:true,role:'defend',forces:[{kind:'inf',name:'守備隊',troops:100,droid:true,obj:0}]}]});if(down!==undefined)b.sides[0].shipsDown=down;GD.start(b);return b;}
test('in the ground battle the ship is its own landing craft: all its men and vehicles walk out by the ramps on both its sides',()=>{
 assert.equal(GD.shipLift(unit({ground:[]})),null,'nothing aboard, nothing to bring');assert.equal(GD.shipCraft(unit({p:{len:200,landing:{...record,ok:false}}})),null);assert.equal(GD.shipCraft(unit({p:{len:200}})),null,'a ship without legs stays in orbit');
 const b=battle(unit()),mine=()=>b.units.filter(u=>u.side===0),all=mine().reduce((n,u)=>n+u.n0,0);assert.ok(all>1000);let ship=null,out=null;for(let i=0;i<600&&mine().some(u=>u.pending>0);i++){GD.step(b,1);ship||=b.landers.find(l=>l.exits);if(ship&&!out&&mine().some(u=>u.n>0&&ship.cargo.some(c=>c.u===u.id&&c.out>0)))out=mine().filter(u=>ship.cargo.some(c=>c.u===u.id&&c.out>0)).map(u=>[...u.pos]);}
 assert.ok(ship,'the ship came');assert.ok(!mine().some(u=>u.pending>0),'everybody is down');assert.ok(b.time<400,'in one landing: '+b.time);assert.equal(ship.exits.length,2);assert.deepEqual([...new Set(ship.cargo.map(c=>c.x))].sort(),[0,1],'by both ramps');
 for(const p of out)assert.ok(ship.exits.some(e=>Math.hypot(e.at[0]-p[0],e.at[1]-p[1])<110),'they come out at a ramp');for(const e of ship.exits)assert.ok(e.at[0]>0&&e.at[0]<3000&&e.at[1]>0&&e.at[1]<2000);assert.ok(ship.t4>ship.t3&&ship.t3-ship.cargo.at(-1).e===GD.SHIP_DOWN.stay);
});
test('it waits in orbit while an enemy ship could shoot at it, and where it cannot stand the landing craft go alone',()=>{
 const b=battle(unit(),{down:false});for(let i=0;i<200;i++)GD.step(b,1);assert.ok(!b.landers.some(l=>l.exits));assert.ok(b.units.some(u=>u.side===0&&u.pending>0));b.sides[0].shipsDown=true;let came=false;for(let i=0;i<200&&!came;i++){GD.step(b,1);came=b.landers.some(l=>l.exits);}assert.ok(came,'as soon as the sky is clear');
 const rough=battle(unit(),{at:X=>[.12*X,null]});assert.equal(GD.shipSpot(rough,rough.sides[0],{stand:record,dims:[200,110,40]},[]),null);for(let i=0;i<60;i++)GD.step(rough,1);assert.ok(!rough.landers.some(l=>l.exits));assert.ok(rough.log.some(l=>/着陸できる平地がない/.test(l.text)/* 2026-12-30 the proofread line (docs/text-review-3-2026-12-30.md) */));
});
test('it does not land where it cannot: too high, without legs enough, over a gas giant',()=>{
 fly(shipOn(FOUR).s);const say=()=>H.notes.at(-1);run('trial.low=false;trialLandCommand()');assert.equal(trial.land,null);assert.match(say(),/高度 30 km/);run('trial.low=true');fly(shipOn([[30,12],[90,-12]]).s);run('trialLandCommand()');assert.equal(trial.land,null);assert.match(say(),/3 本以上/);
 fly(shipOn(FOUR).s,{landing:{ok:false}});run('trialLandCommand()');assert.match(say(),/リパルサーリフト/);fly(shipOn([]).s);assert.equal(run('trialLandGear()'),null);assert.equal(run('trialLandButtonHTML()'),'','no button without legs');
});

// ---- the Acclamator among the examples ----
const D=run('YardFleetData').designs;
test('the bundled Acclamator stands on three legs, and in the menu’s fleet battle over a planet it goes down itself with what is aboard',()=>{
 const row=D.acclamator;assert.ok(row,'it is among the examples');assert.equal(row.faction,'republic');const L=row.p.landing;assert.equal(L.ok,true);assert.equal(L.legs.length,3);assert.equal(L.ramps.length,2);assert.ok(L.clear>5&&L.clear<6);
 const ground=force(3).slice(),design=k=>({key:k,name:D[k].name,faction:D[k].faction,p:C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p,k)),info:D[k].info}),ship=(k,o={})=>({design:k,name:k,air:[],ground:[],troops:0,landers:[],...o});
 const fleet=(n,list)=>({ctgs:[{name:n,tgs:[{name:n+'1',ships:list}]}]}),w=R.createWorld({region:'kuat',seed:7,designs:['acclamator','recusant'].map(design),siege:{attacker:0,fort:1},sides:[{faction:'republic',ai:false,start:3},{faction:'cis',ai:true,start:5}],fleets:[fleet('甲',[ship('acclamator',{ground})]),fleet('乙',[ship('recusant')])]});w.sensors=false;// a landing goes by the enemy ships that are found (docs/unseen-enemy-2026-12-28.md), and this clock runs no sensors: the enemy overhead is found from the start
 for(const u of w.units.values())delete u.warp;const u=[...w.units.values()].find(u=>u.side===0),foe=[...w.units.values()].find(u=>u.side===1),g=w.groups.get(u.group);assert.ok(u.p.landing?.ok,'the unit has its legs');u.sys=g.sys=w.siege.sys;foe.sys=w.siege.sys;const c=GD.landingCheck(w,g.id);assert.equal(c.ok,true,c.why);
 const r=GD.orderLanding(w,g.id,{live:true});assert.equal(r.ok,true,r.why);const b=r.landing.b,mine=()=>b.units.filter(q=>q.side===0);const go=(n)=>{for(let i=0;i<n;i++){w.time+=2;onPost(w);R.groundHooks.landing(w,2);}};
 go(150);assert.ok(!b.landers.some(l=>l.exits),'an enemy ship is overhead: it stays up');foe.dead=true;let seen=null;for(let i=0;i<300&&!seen;i++){go(1);seen=b.landers.find(l=>l.exits);}assert.ok(seen,'the sky is clear: it comes down');go(150);assert.ok(mine().every(q=>!(q.pending>0)),'all are out');assert.equal(b.sides[0].lift.craft.find(c=>c.stand).lost,null);
});

// ---- what the review of 2026-12-27 found ----
test('its soles lie on a slope it leans with; ground that a sole touches only at an edge does not bear it',()=>{
 const rim=[[-20,-7],[20,-7],[20,7],[-20,7]],legs=[[-60,-30],[-60,30],[70,0]].map(([x,z])=>({x,z,low:0,reach:12,down:1,rim:rim.map(p=>[p[0]+x,p[1]+z])})),under=[[0,0,2]],q=C.landingFit({legs,under,clear:3},(x,z)=>.06*x-.02*z);assert.ok(q);near(q.sx,.06,1e-9);near(q.sz,-.02,1e-9);q.need.forEach(v=>near(v,0,1e-6,'no gap under the sole'));
 assert.equal(C.landingFit({legs,under,clear:3},(x,z)=>x>70?0:-6),null,'one corner on a ledge');
});
test('legs that are to hold the ship alone each bear their own part of it',()=>{
 const f=(x,m)=>C.landingFigures(rigOf(shipOn(FOUR).s),{mass:m,x});const all=f(60,1).bearT;assert.equal(f(60,all*.99).share,1,'the weight in the middle');assert.ok(f(82,all*.99).share<.7,'most of it over two of the four: '+f(82,all*.99).share);
});
test('called off with its legs partly out it takes them in as it flies on; a landing is not left by taking over a craft',()=>{
 fly(shipOn(FOUR).s);run('trialLandCommand()');for(let i=0;i<20*200&&!(trial.land.out?.[0]>.5);i++)run('trialLandMove(.05,false)');assert.equal(trial.land.phase,'fly');run('trialLandCommand()');assert.equal(trial.land,null);assert.ok(trial.landFold);for(let i=0;i<20*20;i++)run('trialLandFolds(.05)');assert.equal(trial.landFold,null);assert.ok(trial.rig.state.every(v=>!(v>0)));
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(app,/着陸中は操縦を移せません。先に離陸してください/);
});
const orbit=n=>{const design=k=>({key:k,name:D[k].name,faction:D[k].faction,p:C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p,k)),info:D[k].info}),ship=(k,name,o={})=>({design:k,name,air:[],ground:[],troops:0,landers:[],...o}),fleet=(name,ships)=>({ctgs:[{name,tgs:[{name:name+'1',ships}]}]});
 const w=R.createWorld({region:'kuat',seed:7,designs:['acclamator','recusant'].map(design),siege:{attacker:0,fort:1},sides:[{faction:'republic',ai:false,start:3},{faction:'cis',ai:true,start:5}],fleets:[fleet('甲',Array.from({length:n},(_,i)=>ship('acclamator','A'+i,{ground:force(1)}))),fleet('乙',[ship('recusant','R')])]});
 for(const u of w.units.values()){delete u.warp;u.sys=w.siege.sys;}for(const g of w.groups.values())g.sys=w.siege.sys;const us=[...w.units.values()];return {w,us:us.filter(u=>u.side===0),foe:us.find(u=>u.side===1),go(n){for(let i=0;i<n;i++){w.time+=2;onPost(w);R.groundHooks.landing(w,2);}},order(){return GD.orderLanding(w,this.us[0].group,{live:true});}};},waiting=b=>b.units.reduce((n,u)=>n+(u.side===0?u.pending:0),0);
test('ships that find no room wait for the others to rise, and all of them come down',()=>{
 const o=orbit(6);o.foe.dead=true;const b=o.order().landing.b;for(let i=0;i<500&&waiting(b)&&!b.result;i++)o.go(1);assert.equal(waiting(b),0);assert.equal(b.sides[0].lift.craft.filter(c=>c.gone).length,0);assert.ok(b.log.some(l=>/降りる場所が空くのを待っている/.test(l.text)));
});
test('a ship ordered down again is still one ship; on the ground it does not fire from orbit; one that is lost takes with it who is aboard, one that leaves keeps them',()=>{
 let o=orbit(1),b=o.order().landing.b;o.go(5);o.order();o.order();assert.equal(b.sides[0].lift.craft.length,1);o.foe.dead=true;const down=()=>{let l;for(let i=0;i<300&&!l;i++){o.go(1);l=b.landers.find(l=>l.exits);}return l;};let l=down();while(b.time<l.t0+20)o.go(1);o.us[0].dead=true;o.go(40);assert.ok(b.sides[0].lost.troops>0);assert.equal(b.units.reduce((n,u)=>n+(u.side===0?u.n:0),0),0,'nobody comes out of a lost ship');
 o=orbit(1);o.foe.dead=true;b=o.order().landing.b;l=down();while(b.time<l.t2+2)o.go(1);assert.equal(b.support.ships.length,0);const sys=o.us[0].sys,all=()=>b.units.reduce((n,u)=>n+(u.side===0&&u.kind==='inf'?u.n+u.pending:0),b.sides[0].lost.troops),had=all();o.us[0].sys=-1;o.go(1);assert.ok(l.t3<=b.time);assert.equal(all(),had,'none of those aboard is lost');assert.ok(b.sides[0].lost.troops<=4,'only under the fire of the fortress'/* 2026-12-28 (0 before) its guns fire by docs/ground-every-vehicle-2026-12-27.md at those who are out */);const left=waiting(b);assert.ok(left>0,'it rises with the rest aboard');o.us[0].sys=sys;for(let i=0;i<700&&waiting(b)&&!b.result;i++)o.go(1);assert.equal(waiting(b),0,'and brings them when it is back');
});
