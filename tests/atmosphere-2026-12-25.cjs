// 2026-12-25 (user「大気圏内に艦艇や航空機も下がれるように(大気の抵抗で速度が落ちる、レーザーの減衰も変わるなど、艦内密度と同様の計算値で)」; docs/atmosphere-2026-12-25.md): the air of a world: its density,
// what it takes from a hull's speed and from a shot, that nothing changes where there is none, and what the trial does with it (js/app.js): how low one may go, who is held off the ground, the map under the flight.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),core=vm.createContext({console,structuredClone});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),core,{filename:f});
const flight=trialOf(root),C=vm.runInContext('Core',core),DATA=vm.runInContext('YardFleetData',core).designs,R=6e6,P={center:[0,0,0],radius:R},plain=v=>JSON.parse(JSON.stringify(v)),within=(v,a,b,m='')=>assert.ok(v>=a&&v<=b,`${m} ${v} is not within ${a} … ${b}`),at=h=>[0,R+h,0];
// The X-wing is no entry of the fleet's table: its profile is made from its design, as the design screen makes it.
const made=new Map(),profileOf=key=>{if(!made.has(key)){const ship=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));C.remount(ship,{keepFitPose:true});C.syncCompartments(ship);made.set(key,C.fleetProfile(C.computeStats(ship),ship.name,ship));}return made.get(key);};
const unit=(key,h)=>{const u={p:DATA[key]?.p||profileOf(key),pos:at(h),velocity:[0,0,0]};C.airMark(u,P);return u;};

test('the density falls to 1/e every 8.5 km and ends 100 km up; a scene without a body has no air',()=>{
 assert.equal(C.airShare(P,0),1);assert.equal(C.airShare(P,-50),1);within(C.airShare(P,8500),.3678,.3679);within(C.airShare(P,17000),.1353,.1354);within(C.airShare(P,99999),0,1e-8);
 for(const h of [1e5,3e5,Infinity])assert.equal(C.airShare(P,h),0);assert.equal(C.airShare(null,0),0);assert.equal(C.airShare({radius:0},0),0);let last=1;for(let h=100;h<1e5;h+=700){const a=C.airShare(P,h);assert.ok(a<last&&a>0);last=a;}
 const u={p:{},pos:at(0),air:3};assert.equal(C.airMark(u,P),1);assert.equal(u.inAir.share,1);assert.equal(u.inAir.up,0);u.pos=at(2e5);C.airMark(u,P);assert.equal('inAir' in u,false,'in space the field is gone');u.pos=at(0);C.airMark(u,P);C.airMark(u,null);assert.equal('inAir' in u,false);assert.equal(u.air,3,'the number of its craft that are out is another thing');
});
// 2026-12-26 changed (user「航空機はだいぶ少ない推力でも大気圏内で最高速度に達してもいいのでは？その後は推力を上げても抵抗でほぼ意味がない(空戦はエネルギー的に優位になる)という感じに」): the way of 320 m holds times the share airWall(v)
// of the speed (little in smooth flow, all of it at 0.85 of the speed of sound, up to three times above); it was the plain square law. What the density and a lost lift do to it is as it was.
test('the resistance of the air is its density × the speed ÷ the way of 320 m × what the speed makes of it, on top of the hull\'s own; in space nothing is added',()=>{
 const w=C.airWall,u=unit('imperial',0);assert.ok(Math.abs(C.airDragRate(u,200)-200/320*w(200))<1e-12);u.inAir.share=.25;assert.ok(Math.abs(C.airDragRate(u,200)-.25*200/320*w(200))<1e-12);u.lift=.5;assert.ok(Math.abs(C.airDragRate(u,200)-.125*200/320*w(200))<1e-12,'a hull that has lost its lift falls as it did');delete u.lift;
 for(const v of [0,240,3e4]){const s=unit('imperial',3e5);assert.equal(C.massDragRate(s,[v,0,0]),C.massDragRate({p:s.p,pos:s.pos,velocity:s.velocity},[v,0,0]),'space at '+v);const a=unit('imperial',0);assert.ok(Math.abs(C.massDragRate(a,[v,0,0])-C.massDragRate({p:a.p,pos:a.pos,velocity:a.velocity},[v,0,0])-v/320*w(v))<1e-9*Math.max(1,v),'air at '+v);}
});
test('at full thrust near the ground: a big ship and a fighter alike come to about 1,000 km/h, higher up to more, and that is where their motion ends',()=>{
 // User 2026-11-28: Imperial and Venator 975, X-wing 1,050 km/h; one law for all of them gives these. 2026-12-26 changed with the law (the user's words above): was Imperial 840-890, Venator 1,120-1,180, X-wing 1,000-1,090.
 const top=(k,h)=>C.propulsionTerminalSpeed(unit(k,h))*3.6;within(top('imperial',0),1000,1040,'Imperial');within(top('venator',0),1025,1070,'Venator');within(top('x_wing_remodel',0),1065,1105,'X-wing');/* 2026-12-28 (expectation changed; docs/foils-in-air-2026-12-28.md): with its S-foils closed, was 1,015-1,065 for any pose. What its heat leaves of its thrust so gives the user's 1,050 */
 for(const k of ['imperial','venator','munificent','x_wing_remodel']){let last=0;for(const h of [0,1e3,5e3,1e4,2e4,4e4]){const v=top(k,h);assert.ok(v>last,`${k} at ${h} m`);last=v;}assert.ok(top(k,2e5)>last,k+' in space');}
 for(const [k,h] of [['imperial',0],['x_wing_remodel',0],['venator',1e4]]){const u=unit(k,h),a=150;let v=[0,0,0];for(let i=0;i<6000;i++)v=C.integratePropulsionMotion(u,v,[a,0,0],.05,{forward:[1,0,0]}).velocity;const t=C.propulsionTerminalSpeed(u,a);within(v[0]/t,.97,1.01,k);}
 // One that comes in fast is slowed down without being thrown back.
 const u=unit('imperial',0);let v=[3000,0,0],last=3000;for(let i=0;i<600;i++){v=C.integratePropulsionMotion(u,v,[0,0,0],.05,{forward:[1,0,0]}).velocity;assert.ok(v[0]<=last&&v[0]>=0,'step '+i);last=v[0];}within(v[0],0,60);
});
test('a shot burns its way through the air by the rule that holds inside a hull: next to nothing of it is lost',()=>{
 // What a layer takes from it (Core boreLayer): density × way × its hole, a kiloton for each tonne.
 const loss=(kt,d,h=0)=>1-C.airShotShare(kt,C.airColumn(h,h,d)),E=C.PEN?.eps||1e-9;for(const kt of [.01,43,2e5]){const e=kt*E,air=C.AIR.rho0,left=C.boreLayer(e,1,C.holeArea(e),air,1000,1e12).left;within(loss(kt,1000)/(1-left/e),.99,1.0001,kt+' kt');}
 within(loss(43,1000),3.4e-4,3.6e-4);within(loss(43,2e4),.0065,.0072);within(loss(.01,1000),.0055,.0058);within(loss(2e5,1000),1e-5,3e-5);assert.equal(loss(43,1000,2e5),0);assert.ok(loss(43,1000,1e4)<loss(43,1000)*.4,'thin air');assert.equal(C.airShotShare(43,1e5),0,'at last nothing is left');assert.equal(C.airShotShare(0,5),1);assert.equal(C.airShotShare(43,0),1);
 // The air on a slanting line, also to and from space, against its sum in small steps.
 for(const [a,b,d] of [[0,2e4,3e4],[5e3,300,8e3],[6e4,0,9e4],[1000,1000,500],[0,2e5,2.1e5],[4e5,5e3,5e5],[99999.5,3e5,3e5],[1.2e5,3e5,2e5],[0,500,900]]){let sum=0;const n=40000;for(let i=0;i<n;i++)sum+=C.airShare(P,a+(b-a)*(i+.5)/n)*C.AIR.rho0*d/n;const c=C.airColumn(a,b,d);assert.ok(Math.abs(c-sum)<=1e-3*sum+1e-9,`${a} → ${b}: ${c} for ${sum}`);}
 assert.equal(C.airColumn(0,0,0),0);
 // Between two units: the one in space gives the place it is at.
 const low=unit('imperial',5e3),high=unit('imperial',2.5e5),d=2.6e5,want=C.airColumn(5e3,2.5e5,d);assert.equal(C.airBetween(high,unit('venator',3e5),1e4),0);for(const [a,b] of [[low,high],[high,low]])assert.ok(Math.abs(C.airBetween(a,b,d)/want-1)<1e-9);
});
test('in a battle units in the air fire as by that rule, those in space as they did; a row that does not tell the size of its shots loses nothing',()=>{
 const pair=h=>{const m=(p,o)=>{const u={p,yaw:0,velocity:[0,0,0],...o};if(h!=null){u.pos=[o.pos[0],R+h,0];C.airMark(u,P);}return u;},t=m(DATA.venator.p,{id:'t',team:1,pos:[2000,0,0]}),u=m(profileOf('x_wing_remodel'),{id:'u',team:0,pos:[0,0,0]});return C.fleetFire(u,t,2000);},space=plain(pair(null)),air=plain(pair(0));
 assert.ok(space.gun>0);assert.ok(air.gun<space.gun&&air.gun>space.gun*.995,`${space.gun} → ${air.gun}`);assert.equal(plain(pair(2e5)).gun,space.gun);
 const craft=C.craftLaserRule({k:'claser'});assert.ok(Math.abs(C.ruleShotKt({kind:craft.kind,rangeM:craft.rangeM,fadeM:craft.fadeM})/craft.shotKt-1)<1e-6);assert.equal(C.ruleShotKt({kind:'laser',rangeM:5e4,fadeM:5e4/Math.LN2}),0);assert.equal(C.ruleShotKt({kind:'turbo',rangeM:5e4,fadeM:0}),0);
});
test('a battle over a world goes on by finite numbers and no craft come to be out of nothing, in low orbit as down in the air',()=>{
 const fight=(h,planet)=>{const b=C.fleetBattle(['venator','munificent','imperial','lucrehulk'].map((k,i)=>{const u=C.fleetUnit(k,k,plain(DATA[k].p),i%2);u.pos=[(u.team?1:-1)*4000,planet?R+h:0,(i>1?1:-1)*1500];if(!planet)u.pos[1]=0;if(u.team)u.yaw=Math.PI;return u;}),true);for(let i=0;i<120;i++)C.fleetTick(b,.1,planet?{planet}:{});return b.units.map(u=>({air:u.air,lost:u.lost,inAir:'inAir' in u,ok:[...u.pos,...(u.velocity||[])].every(Number.isFinite)}));};
 for(const [h,planet] of [[0,null],[3e5,P],[5e3,P],[5e3,{...P,air:false}]]){for(const u of fight(h,planet)){assert.equal(u.air,0,'craft out at '+h);assert.equal(u.lost,0);assert.ok(u.ok);assert.equal(u.inAir,!!planet&&h<1e5&&planet.air!==false);}}
 // Over a planet that has been destroyed (its pull stays) none of them is in air: a mark from before goes too, and the trial says so to the battle.
 const gone={...P,air:false},u=unit('venator',5e3);assert.ok(u.inAir);assert.equal(C.airMark(u,gone),0);assert.equal('inAir' in u,false);assert.equal(C.len(C.planetGravity(gone,at(5e3))),C.len(C.planetGravity(P,at(5e3))));
 const step=fs.readFileSync(path.join(root,'js/app.js'),'utf8').split('\n').find(l=>l.includes('C.fleetTick(b,SPACE_RULES.step'));assert.match(step,/radius:trialSys\(\)\.planet\.radius,atm:trialSys\(\)\.planet\.atm,air:typeof trialBodyGone!=='function'\|\|!trialBodyGone\(\)\}/);
});

// ---- the trial ----
const {run,x,trial,near}=flight;run(`SYSTEMS.coruscant.key='coruscant';SYSTEMS.empty={key:'empty',noBody:true,planet:{radius:${R}},sun:[1,0,0]};SYSTEMS.gas={key:'gas',planet:{radius:${R},kind:3},sun:[1,0,0]};SYSTEMS.coruscant.planet.kind=0;`);
const pose=(h,o={})=>{Object.assign(trial,{on:true,ground:false,sysKey:'coruscant',P:[0,flight.RADIUS+h,0],V:[0,0,0],R:[1,0,0,0,1,0,0,0,1],p:{len:300,height:80,width:120},asset:{geometry:{center:[0,0,0],bounds:[-150,-40,-60,150,40,60]}},chart:null,ruins:null,turrets:[],...o});run('view.city=null;view.land=null');};
test('the flown ship is marked with the air it is in, may go down to a little above the ground, and is warned ten seconds ahead',()=>{
 pose(5000);x.u={};run('trialAirStep(u)');assert.ok(Math.abs(x.u.inAir.share-C.airShare(P,5000))<1e-9);assert.equal(trial.air0,x.u.inAir.share);assert.equal(trial.low,true);pose(2e5);run('trialAirStep(u)');assert.equal('inAir' in x.u,false);assert.equal(trial.air0,0);assert.equal(trial.low,false);
 pose(5000,{sysKey:'empty'});run('trialAirStep(u)');assert.equal(trial.air0,0);
 pose(5000);assert.ok(Math.abs(run('trialLowest()')-(40+12))<1e-6,'its lowest corner and 4 % of its length');pose(5000,{sysKey:'gas'});assert.equal(run('trialLowest()'),2000);
 pose(5000);run('trialAirStep(null)');const warn=(h,v)=>{trial.V=v;x.h=h;return run('trialAirWarning([0,1,0],h)');};assert.equal(warn(4000,[0,0,0]),'');assert.equal(warn(900,[0,-100,0]),'地表に接近中');assert.equal(warn(2000,[0,-100,0]),'');assert.equal(warn(100,[0,0,0]),'地表に接近中');
});
test('a unit under the lowest height is set back on it and loses only its speed downward',()=>{
 pose(5000);x.q=run('trialKeepAbove([0,trialSys().planet.radius+10,0],[30,-20,5],{len:300,height:80})');near([Math.hypot(...x.q.pos)-flight.RADIUS],[52],1e-6);near(x.q.vel,[30,0,5],1e-9);assert.equal(run('trialKeepAbove([0,trialSys().planet.radius+60,0],[0,-20,0],{len:300,height:80})'),null);near(run('trialKeepAbove([0,trialSys().planet.radius+10,0],[0,9,0],{len:300,height:80})').vel,[0,9,0],0);
});
test('a bolt adds up the air it has come through',()=>{
 pose(0);x.b={prev:[0,flight.RADIUS,0],pos:[1000,flight.RADIUS,0]};run('trialBoltAir(b);b.prev=b.pos;b.pos=[2000,trialSys().planet.radius,0];trialBoltAir(b)');assert.ok(Math.abs(x.b.airT/(C.AIR.rho0*2000)-1)<.001);x.b={prev:[0,flight.RADIUS+2e5,0],pos:[1e4,flight.RADIUS+2e5,0]};run('trialBoltAir(b)');assert.equal(x.b.airT,undefined);
});
test('the map under the flight goes along with the ship: what stands on the ground stays where it is, also after a turn and a climb, and a jump begins it anew',()=>{
 pose(3000);const first=plain(run('trialChart()')),spot=[400,flight.RADIUS,-700],where=()=>{x.s=spot;return plain(run('trialCityAt(s)'));};trial.landUV=null;const w=where();
 for(let i=0;i<200;i++){const a=i*.01;trial.P=C.mul(C.norm([50*i*Math.cos(a)*.4,flight.RADIUS,30*i*Math.sin(a)*.4]),flight.RADIUS+3000+i*10);run('trialChart()');}
 trial.P=[0,flight.RADIUS+3000,0];const back=plain(run('trialChart()'));near([back.u-first.u,back.v-first.v],[0,0],2,'back where it began');const w2=where();near([w2[0]-w[0],w2[1]-w[1]],[0,0],3,'the spot on the map');
 assert.ok(Math.abs(C.dot(back.a,back.b))<1e-9&&Math.abs(C.len(back.a)-1)<1e-9);trial.P=[flight.RADIUS+3000,0,0];const far=plain(run('trialChart()'));near(far.P,trial.P,1e-6);assert.ok(Math.abs(C.dot(far.a,C.norm(trial.P)))<1e-9);
});
test('no air is left on a unit that has been flown, on the site of a destroyed planet, or on a vehicle; a fight reckons it from where its own units stand',()=>{
 const text=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),line=name=>text.split('\n').findIndex(l=>l.startsWith('function '+name));
 assert.match(text.split('\n').slice(line('voyPilotEnd'),line('voyPilotEnd')+4).join('\n'),/u\.manual = false;[^\n]*delete u\.inAir;/,'a ship of the strategic game goes on without the air it was flown in');
 pose(5000);x.u={};run('trialAirStep(u)');assert.ok(x.u.inAir);assert.ok(run('trialAirView()'));trial.planetGone='coruscant';run('trialAirStep(u)');assert.equal(trial.air0,0);assert.equal(trial.low,false);assert.equal('inAir' in x.u,false);assert.equal(run('trialAirView()'),null,'no ground is drawn');assert.equal(run('trialAirAt(trial.P)'),0);trial.planetGone=null;run('trialAirStep(u)');assert.ok(x.u.inAir);
 trial.ground=true;run('trialAirStep(u)');assert.equal('inAir' in x.u,false,'a vehicle goes as fast as its drive takes it');assert.equal(trial.air0,0);trial.turrets=[{rule:{shotKt:43}}];assert.equal(run('trialAirLossText(20000)'),'');trial.ground=false;
 // The frame of a battle: its origin at 5 km, its x along the world's −z. The other stands 200 km higher, in space.
 pose(5000);trial.battle={O:[0,flight.RADIUS+5000,0],E:[0,0,-1,0,1,0,1,0,0],b:{units:[]}};run('trialAirStep(u)');near(x.u.inAir.center,[0,-flight.RADIUS-5000,0],1e-6);assert.ok(Math.abs(x.u.inAir.up-5000)<1e-6);
 const other={pos:[0,2e5,0]},air=C.airBetween({...x.u,pos:[0,0,0]},other,2e5);assert.ok(Math.abs(air/C.airColumn(5000,205000,2e5)-1)<1e-9);assert.ok(air<C.airColumn(5000,0,2e5)*.1,'not as if it stood on the ground');trial.battle=null;
});
test('a flight begins over the clouds of a gas giant, and a new one may scrape a slope again at once',()=>{
 pose(1500,{sysKey:'gas'});x.p0=[0,R+1500,0];/* its radius is R */const at=run('trialLandStart(trialSys(),p0)');assert.ok(Math.abs(Math.hypot(...at)-R-3000)<1e-6);assert.ok(Math.hypot(...at)-R>run('trialLowest()'));
 assert.match(fs.readFileSync(path.join(root,'js/app.js'),'utf8').split('\n').find(l=>/trialInitialPose\(trialSys\(\)\);.*Object\.assign\(trial,\{/.test(l)/* 2026-12-30: with a station the pose is taken beside it in between (js/app.js trialStationPlace) */),/t:0,last:0,scrapeT:0,/);
});
