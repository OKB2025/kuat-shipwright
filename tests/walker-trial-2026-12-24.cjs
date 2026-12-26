// 2026-12-24 (user「実際にこうやって動かされるAT-ATとできるように各パーツを実装して。また武装は上のレーザーと下のレーザーで別に撃て、この映像と同様の撃ち方、動き方が出来る別パーツ。もしくは砲旋回用の
// パーツを作って」): the trial of a vehicle with legs, on the small walker of tests/helpers/small-walker.cjs with the trial's own functions (js/app.js). It walks by the lever and the rudder and stays on
// the ground; its head and gun mounts follow the view as far and as fast as they turn; and the lines of fire of guns on turned mounts are those of the ship as it stands, in the engine's worker (js/engine.js).
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,near,call,step,look,RADIUS}=flight,M=C.Motion,DEG=180/Math.PI;
const linkOf=(t,id)=>t.asset.geometry.rig.links.findIndex(l=>l.id===id),world=(t,l,v)=>C.add(t.P,M.ap(t.R,C.sub(M.at(t.rig.T[l],v),t.asset.geometry.center))),high=p=>C.len(p)-RADIUS,heading=()=>call('trialAttitude').heading;
const soles=(t,w)=>w.legs.map(l=>world(t,linkOf(t,l.ankle),[w.part(l.foot).c[0],0,w.part(l.foot).c[2]])),made=change=>{const w=smallWalker(C);change?.(w);settled(C,w.s);return w;};

test('a vehicle with legs walks in its trial: the lever is its pace, without it it stands, and its feet stay where they are set down on the ground',async()=>{
 const w=made(),t=await flight.start(w.s),k=t.walk?.w;assert.deepEqual([t.ground,t.still,t.grounded,t.camMode],[true,false,true,'horizon']);assert.ok(k,'it is on foot');
 look([1,0,0]);step(3);let from=[...t.P];const links=call('trialRigLinks');step(1);near(t.P,from,0,'it stands');assert.equal(t.vf,0);for(const p of soles(t,w))near([high(p)],[0],1e-4,'a sole on the ground');
 assert.equal(call('trialRigLinks'),links,'as long as nothing moves the view gets the same list, so the shadow is not drawn anew');
 // Full lever, from the start: every sole is on the ground or above it, and one that stands does not move in the world.
 t.throttle=1;const set=[],worst={slip:0,off:0,under:0,up:0};let air=0;const watch=()=>{air=0;soles(t,w).forEach((p,i)=>{const h=high(p);worst.under=Math.max(worst.under,-h);if(k.feet[i].p<0){set[i]||(set[i]=p);worst.slip=Math.max(worst.slip,C.len(C.sub(p,set[i])));worst.off=Math.max(worst.off,Math.abs(h));}else{set[i]=null;air++;worst.up=Math.max(worst.up,h);}});assert.ok(air<2,'one foot in the air at a time');};
 step(3*k.period,{each:watch});near([t.vf],[k.speed],k.speed*.02,'at the pace of its legs');const F=[...t.walk.F],b=[...t.P];step(k.period,{dt:k.period/72,each:watch});const d=C.sub(t.P,b);near([C.dot(d,F.slice(0,3)),C.dot(d,F.slice(6,9))],[k.stride,0],.02,'one stride a cycle, straight ahead');
 assert.ok(worst.slip<.01&&worst.off<.01&&worst.under<.01&&worst.up>.2&&worst.up<.6,JSON.stringify(worst));assert.ok(high(t.P)>w.part(w.legs[0].foot).c[1]&&Math.abs(high(t.P)-high(from))<.25,'the body keeps its height');
 // Half the lever is half the pace; no lever: it comes to a stand.
 t.throttle=.5;step(3);near([t.vf],[k.speed/2],1e-3,'half the lever');t.throttle=0;step(4*k.period);from=[...t.P];step(1);assert.equal(t.vf,0);near(t.P,from,1e-6,'it stands again');
 // A vehicle out of action does not walk whatever the lever says.
 t.throttle=1;t.swSolo.out=true;step(1);from=[...t.P];step(1);assert.equal(t.vf,0);near(t.P,from,1e-6);flight.stop();assert.deepEqual([t.walk,t.rig],[null,null]);
});

test('the rudder turns it to the side it is put to, on the spot as well as on the way, and a foot that comes down is heard and raises dust where it stands',async()=>{
 const w=made(),t=await flight.start(w.s),k=t.walk.w,rate=k.turn*DEG;look([1,0,0]);
 for(const [rudder,throttle]of [[2,0],[-2,0],[1,0],[2,1]]){Object.assign(t,{rudder,throttle});step(6);const a=heading(),G=[...t.walk.G];step(3);const by=((heading()-a+540)%360)-180;near([by],[3*rate*rudder/2],.35,`rudder ${rudder}: degrees to starboard in 3 s`);assert.equal(Math.sign(t.w[1]),Math.sign(rudder));if(!throttle)assert.ok(C.len(C.sub(t.walk.G,G))<.1,'on the spot');}
 near(call('trialMaxRates'),[0,k.turn,0],0);Object.assign(t,{rudder:0,throttle:1});step(4);
 // Four feet a cycle, each heard at its place on the ground.
 flight.sounds.length=t.fx.length=0;step(2*k.period,{dt:k.period/72});const falls=flight.sounds.filter(s=>s.name==='walker_step');assert.equal(falls.length,8);for(const s of falls){near([high(s.pos)],[0],1e-3);assert.ok(soles(t,w).some(p=>C.len(C.sub(p,s.pos))<k.stride*2.2));assert.ok(s.gain>0&&s.gain<=1&&s.pitch>=.75&&s.pitch<=1.8);}
 const dust=t.fx.filter(e=>e.puff);assert.equal(dust.length,8*16);assert.ok(dust.every(e=>high(e.pos)>0&&high(e.pos)<1&&e.life>0));flight.stop();
});

test('the view goes with the vehicle and does not sway with its body',async()=>{
 const w=made(),t=await flight.start(w.s),k=t.walk.w;look([1,0,0]);t.throttle=1;step(3*k.period);const F=[...t.walk.F],side=[],up=[],seen=[],rise=[];let from=null;
 step(2*k.period,{each:()=>{call('trialCamera',1/30);const at=C.add(t.P,flight.view.cam.target);from=from||[t.P,at].map(v=>[...v]);const a=C.sub(t.P,from[0]),b=C.sub(at,from[1]),[f,u,r]=[0,3,6].map(i=>F.slice(i,i+3));side.push(C.dot(a,r));up.push(C.dot(a,u));seen.push(C.dot(b,r));rise.push(C.dot(b,u));assert.equal(C.dot(b,f)>=-1e-9,true);near(t.camF.slice(3,6),C.norm(t.walk.G),1e-3,'the view stays level');}});
 const width=a=>Math.max(...a)-Math.min(...a);assert.ok(width(side)+width(up)>.005,`the body does sway: ${width(side)} m aside, ${width(up)} m up and down`);assert.ok(width(seen)<1e-3&&width(rise)<1e-3,`the view: ${width(seen)} m aside, ${width(rise)} m up and down`);flight.stop();
});

test('without legs that can walk it stands as before and says why; one with a drive of its own flies on that',async()=>{
 const none=made(w=>{for(const l of w.legs)w.part(l.foot).c[1]+=.4;w.s.parts.push({id:w.s.nextId++,k:'struct',c:[4,2,0],s:[1,1,4],form:'box',taper:0,exterior:true});}),t=await flight.start(none.s);assert.deepEqual([t.still,t.walk],[true,null]);t.throttle=1;t.rudder=2;const P=[...t.P];step(1);near(t.P,P,1e-9);
 flight.run(`S={walk:C.walkFigures(ship)}`);assert.equal(call('trialStillText'),C.WALK_WHY.ground+' 停止したまま試験します');flight.run('S={runningGear:{wheel:2,actuator:0},roll:{why:"few"}}');assert.equal(call('trialStillText'),C.ROLL_WHY.few+' 停止したまま試験します');flight.run('S={}');assert.equal(call('trialStillText'),'ノズルも、地面に届く脚や車輪もないため、動けません。 停止したまま試験します');/* 2026-12-26 a vehicle on wheels drives now (tests/wheel-drive-2026-12-26.cjs); was 「車輪での走行はまだ計算しないため…」 */flight.stop();
 const w=made();await flight.start(w.s,{accel:20,maxSpeed:100,turnRate:.4});assert.deepEqual([t.still,t.walk,!!t.rig],[false,null,true]);flight.stop();
 // One whose nozzles cannot move it (no thrust reaches the hull, say) walks: the figures of its legs are there for the screens too, nozzle or not (Core walkFigures in computeStats).
 for(const p of [{accel:0,maxSpeed:100,turnRate:.4},{accel:20,maxSpeed:0,turnRate:.4},{accel:20,maxSpeed:100,turnRate:0}]){await flight.start(w.s,p);assert.deepEqual([t.still,!!t.walk],[false,true],JSON.stringify(p));}
 // The lever ends at 0: no key and no button takes a walker backwards.
 t.throttle=.02;for(let i=0;i<9;i++)call('trialCommand','tele-');assert.equal(call('trialThrottleCommand'),0);step(2);assert.ok(t.vf>=0&&t.walk.w.go>=0);flight.stop();
 // A design without joints and mounts has neither.
 const plain=made(w=>{w.s.parts=w.s.parts.filter(p=>!C.isMoverPart(p));w.s.groups=[];for(const f of w.s.fits)delete f.fire;});await flight.start(plain.s);assert.deepEqual([t.still,t.walk,t.rig],[true,null,null]);step(1);near(t.R,call('trialInitialPose',call('trialSys')).R,1e-12);flight.stop();
});

// Where a gun looks, in the vehicle's level frame: degrees to port and up.
const gunAt=(t,id)=>{const q=t.turrets.find(q=>q.id===id),d=C.norm(M.back(t.walk.F,M.ap(t.R,call('trialBarrel',q,q.yaw,q.el))));return [Math.atan2(-d[2],d[0])*DEG,Math.asin(d[1])*DEG];},towards=(port,up)=>{const y=port/DEG,e=up/DEG;look([Math.cos(e)*Math.cos(y),Math.sin(e),-Math.cos(e)*Math.sin(y)]);};
test('the head and the gun mounts follow the view, no farther and no faster than they turn, and a gun fires only when its mount has laid it',async()=>{
 const w=made(),t=await flight.start(w.s),rig=t.asset.geometry.rig,guns=[...w.low,...w.up],state=id=>t.rig.state[linkOf(t,id)],links=[w.neck,...w.chin,...w.cheek].map(id=>[id,rig.links[linkOf(t,id)]]);
 // Every mount stays within its own range and turns no faster than its rate, whatever the view does; what it turns is measured from step to step.
 const watch=(seconds,each)=>{let was=links.map(([id])=>({...state(id)}));step(seconds,{each:i=>{links.forEach(([id,l],j)=>{const s=state(id),q=was[j];assert.ok(s.yaw*DEG>=l.yaw[0]-1e-6&&s.yaw*DEG<=l.yaw[1]+1e-6&&s.el*DEG>=l.el[0]-1e-6&&s.el*DEG<=l.el[1]+1e-6,`${id} at ${s.yaw*DEG}, ${s.el*DEG}`);if(q.yaw!=null)assert.ok(Math.max(Math.abs(s.yaw-q.yaw),Math.abs(s.el-q.el))*DEG<=l.rate/30+1e-6);was[j]={...s};});each?.(i);}});};
 towards(0,0);watch(2);for(const id of guns)near(gunAt(t,id),[0,0],.5,'straight ahead');
 // Aside and up, with the trigger held from the first moment: no shot until the gun looks there within a degree.
 towards(35,8);t.fire=true;let first=null;watch(3,i=>{if(first==null&&t.gun.shots){first=(i+1)/30;near(gunAt(t,w.low[0]),[35,8],1.3,'where the first shot goes');}});near([first],[14/rig.links[linkOf(t,w.neck)].rate],.04,'the first shot: the gun\'s own mount is soon at its 20°, and the head has the other 14° to go');for(const id of guns){near(gunAt(t,id),[35,8],.5);assert.equal(t.turrets.find(q=>q.id===id).arc,true);}
 near([state(w.neck).yaw*DEG,state(w.chin[0]).yaw*DEG],[35,0],.1,'in the end the head has turned all the way and the gun looks straight ahead of it');
 // Within the reach of the gun's own mount the shot waits for the mount too: 14° at the speed of both together.
 t.fire=false;towards(0,0);watch(2);towards(15,5);const before=t.gun.shots;t.fire=true;first=null;watch(1,i=>{if(first==null&&t.gun.shots>before){first=(i+1)/30;for(const id of w.low)near(gunAt(t,id),[15,5],1.3,'where it goes');}});near([first],[14/(rig.links[linkOf(t,w.neck)].rate+rig.links[linkOf(t,w.chin[0])].rate)],.035,'the first shot aside');
 // Beyond what head and mounts can turn (40° + 20° for the lower guns): they stop there, say so, and do not fire.
 towards(80,0);watch(4);const shots=t.gun.shots;watch(1);assert.equal(t.gun.shots,shots);for(const id of w.low){near(gunAt(t,id).slice(0,1),[60],1e-6);assert.equal(t.turrets.find(q=>q.id===id).arc,false);}
 // On the walk as well: the mounts take the sway of the body out of the aim.
 towards(-20,3);t.throttle=1;t.fire=false;watch(4);let worst=0;watch(t.walk.w.period*2,()=>{for(const id of guns){const [y,e]=gunAt(t,id);worst=Math.max(worst,Math.abs(y+20),Math.abs(e-3));}});assert.ok(worst<1,`${worst}° off on the walk`);
 // 「初期位置固定」: back to rest.
 t.gunMode='home';t.throttle=0;watch(3);for(const [id]of links)near([state(id).yaw,state(id).el],[0,0],1e-9,'at rest');t.gunMode='free';flight.stop();
});

test('of two lasers on one mount, one ahead and one astern, only the one that the mount turns to the target fires',async()=>{
 const w=made(w=>{w.fit(w.low[1]).frameForward=[-1,0,0];w.part(w.chin[0]).motion.members={parts:[],fits:w.low};w.part(w.chin[1]).motion.members={parts:[],fits:[]};}),t=await flight.start(w.s),[ahead,astern]=w.low.map(id=>t.turrets.find(q=>q.id===id)),l=t.asset.geometry.rig.links[linkOf(t,w.chin[0])];
 near(l.f,[1,0,0],1e-9,'the mount looks ahead');near(ahead.fw,[1,0,0],1e-9);near(astern.fw,[-1,0,0],1e-9);
 // As in a battle worked out (the squadron in gun-mounts-in-battle-2026-12-24.cjs): the one astern bears on nothing, wherever the target is.
 for(const [yaw,first]of [[0,true],[35,true],[180,false]]){t.fire=false;towards(yaw,3);step(4);delete ahead.shotAt;delete astern.shotAt;t.fire=true;step(2);assert.equal(ahead.shotAt!==undefined,first,`ahead, at ${yaw}°`);assert.equal(ahead.arc,first);assert.equal(astern.shotAt,undefined,`astern, at ${yaw}°`);assert.equal(astern.arc,false);}
 // 「初期位置固定」: both stand where they were built and fire there.
 t.fire=false;t.gunMode='home';step(4);delete ahead.shotAt;delete astern.shotAt;t.fire=true;step(2);assert.ok(ahead.shotAt!==undefined&&astern.shotAt!==undefined);t.fire=false;t.gunMode='free';flight.stop();
});

test('a recoiling barrel runs back with its shot and out again before the next',async()=>{
 const w=made(),t=await flight.start(w.s),i=linkOf(t,w.low[0]),l=t.asset.geometry.rig.links[i],q=t.turrets.find(q=>q.id===w.low[0]),back=[];towards(0,0);step(2);assert.equal(t.rig.state[i]||0,0);t.fire=true;step(2,{dt:1/60,each:()=>back.push([t.rig.state[i],t.t-q.shotAt])});
 assert.ok(l.kick>.3&&Math.max(...back.map(([m])=>m))>l.kick*.75&&back.every(([m,after])=>m>=0&&m<=l.kick&&(after<q.cycle*.76||m===0)));assert.equal(t.rig.state[linkOf(t,w.up[0])]??0,0,'a light gun without recoil stays');
 const soon=back.filter(([,after])=>after>.03&&after<.22);assert.ok(soon.length>30&&soon.every(([m])=>m>l.kick*.5),'as in the recording it takes about .4 s to run out: after .2 s more than half of it is left');
 // The muzzle runs back along the barrel, not aside.
 const at=M.at(M.place(t.asset.geometry.rig,[],Object.assign([],{[i]:.5}))[i],q._foilBase.origin);near(C.sub(at,q._foilBase.origin),[-.5,0,0],1e-9);
 // The engine is asked for the line of fire with the barrel run out: neither the muzzle nor the line moves with the recoil.
 t.rig.state[i]=.6;t.rig.T=M.place(t.asset.geometry.rig,[],t.rig.state);assert.ok(C.len(C.sub(t.rig.T[i].t,t.rig.T[l.parent].t))>.5);t.rays={busy:false,last:-1};flight.asked.length=0;call('trialRays',0);const job=flight.asked.find(j=>j.job==='trialRays');near([...job.links[i].R,...job.links[i].t],[...job.links[l.parent].R,...job.links[l.parent].t],0);flight.stop();
});

test('on foot a stopped plant is told as in flight, and the time from a stand to the full walk is taken from the first of the lever',async()=>{
 const w=made(),t=await flight.start(w.s),k=t.walk.w;look([1,0,0]);step(1);t.swSolo.ht={online:false};assert.equal(call('trialPropulsionWarning'),'熱停止中：冷却・復旧を待っています');t.swSolo.ht={online:true};assert.equal(call('trialPropulsionWarning'),'','walking needs no nozzle');
 // The lever pushed up over half a second, as a hand does it; and one left at half, which is no full walk.
 const r=t.rec;for(let i=1;i<=15;i++){t.throttle=i/15;step(1/30);}step(k.period*2);const full=r.accel;assert.ok(full>k.period&&full<k.period*1.6,`${full} s from a stand to the full walk`);
 t.throttle=0;step(k.period*3);r.accel=null;t.throttle=.5;step(k.period*2);t.throttle=1;step(k.period*2);assert.equal(r.accel,null,'not from half the lever');flight.stop();
});

test('the lines of fire are those of the ship as it stands: the engine turns the guns and what is mounted, and the trial asks with the links it draws',async()=>{
 // A wall on the port bow and one straight ahead of the starboard lower gun, both on the still body; a light gun on a ledge at the body's port side, whose line passes beside the head until the head turns into it.
 const w=made(w=>{const box=(c,s)=>w.s.parts.push({id:w.s.nextId++,k:'struct',c,s,form:'box',taper:0,exterior:true});box([13,4.4,-2.1],[.4,1.4,2]);box([13,4.4,.5],[.4,.3,2]);box([6.4,5.65,-1.7],[1,.6,.3]);w.side=w.s.nextId++;w.s.fits.push({id:w.side,k:'claser',p:[6.4,5.8,-1.7],a:2,n:[0,1,0],ped:0,base:0,low:0,boreM:.05,barrelM:1.2,localMount:true,frameForward:[1,0,0]});});
 const engine=fs.readFileSync(path.join(root,'js/engine.js'),'utf8'),a=engine.indexOf('let trialHold = null;'),b=engine.indexOf('// Built fleet ships');assert.ok(a>=0&&b>a);flight.x.posted=[];flight.run('const post=m=>posted.push(m);'+engine.slice(a,b));
 const t=await flight.start(w.s),ids=[...t.turrets.map(q=>q.id)],[starboard,port]=w.low;
 flight.run(`trialHold={ship:given.ship,ctx:C.turretRayContext(given.ship),fits:new Map(given.ship.fits.map(f=>[f.id,f]))};answer=(job,o)=>{handleTrialRays({...o,id:1});return posted.at(-1);}`);
 const ask=async()=>{call('trialRays',0);await new Promise(setImmediate);return Object.fromEntries(t.turrets.map(q=>[q.id,q.clear]));};
 const stand=(yaw,el=0)=>{const s=[];s[linkOf(t,w.neck)]={yaw:yaw/DEG,el:el/DEG};t.rig.state=s;M.place(t.asset.geometry.rig,t.rig.T,s);call('trialPoseLinkMounts');};
 stand(0);let clear=await ask();assert.deepEqual(clear,{[starboard]:false,[port]:true,[w.up[0]]:true,[w.up[1]]:true,[w.side]:true},'as built the starboard lower gun looks at the wall ahead');
 stand(20);clear=await ask();assert.deepEqual([clear[starboard],clear[port],clear[w.side]],[true,false,true],'the head turned 20° to port: its starboard gun looks past the wall ahead, its port one at the wall on the bow');
 // The job itself: guns on mounts are asked for as built, with the links; the engine alone turns them.
 const job=flight.asked.filter(j=>j.job==='trialRays').at(-1);assert.deepEqual([...job.ids],ids);assert.equal(job.links.length,t.asset.geometry.rig.links.length);near(job.dirs.slice(0,3),[1,0,0],1e-6,'as built');near(job.links[linkOf(t,w.neck)].R,[...t.rig.T[linkOf(t,w.neck)].R],0);
 stand(40);assert.equal((await ask())[w.side],false,'at 40° the head stands in the line of the body\'s own gun');stand(-40);assert.equal((await ask())[w.side],true,'turned the other way it is out of it');
 // Links that are none, or of another design, say nothing about a line that is asked for in their frames: no gun is told that it is clear, not even the one that is as built.
 const plain=links=>{flight.x.bad=links;flight.x.two=w.low;flight.run('handleTrialRays({id:2,ids:two,dirs:[1,0,0,1,0,0],links:bad})');const m=flight.x.posted.at(-1);return [m.ready,...m.clear];};
 assert.deepEqual(plain(undefined),[true,0,1],'as built');assert.deepEqual(plain([{R:[1,0,0],t:[0,0,0]}]),[false,0,0]);assert.deepEqual(plain(job.links.slice(1)),[false,0,0]);flight.stop();
});
