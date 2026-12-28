// 2026-12-24 (user「実際にこうやって動かされるAT-ATとできるように各パーツを実装して。また武装は上のレーザーと下のレーザーで別に撃て、この映像と同様の撃ち方、動き方が出来る別パーツ。もしくは砲旋回用の
// パーツを作って」): fixed guns on a mount (旋回台) in computed battles. A battle has no turning over time: such a gun bears on whatever its mounts, its own and those that carry it (a neck), can turn it to, fires from
// where that brings its muzzle, and is stopped by what stands in the way there. What carries a gun is asked of Core Motion alone, and the page, the figures, the drawing and the battle get one answer. Also
// here: a laser's own rate (f.fire.hz) in every figure, and the walk coming to a stand. Every design is made here; the angles are worked out by hand.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console:{log(){},warn(){},error(){}},structuredClone});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,G,R,F}=vm.runInContext('({C:Core,G:Gfx,R:Rts,F:YardFleetData.designs})',cx),M=C.Motion,RAD=Math.PI/180,plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e=1e-9,what='')=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),vec=(a,b,e=1e-9,what='')=>[...b].forEach((v,i)=>near(a[i],v,e,what));

// A box of 8 × 3 × 2.4 m (x 0…8, y .8…3.2, z ±1.5) with a store of current, gas, fire control, dissipators and a seat; discs, boxes and guns are added to it. A gun is .15 m high and 1.4 m long, bore forward.
function vehicle(){
 const s=C.newShip({...C.HULLS.block,L:8,W:3,H:2.4},'旋回台の試し','vehicle');s.zoning='parts';s.zoningVersion=1;C.ensurePrimaryHull(s,{newDesign:true}).c=[4,2,0];s.groups=[];const next=()=>s.nextId++,room=(k,c,d)=>{const id=next();s.parts.push({id,k,c,d,room:[d,d,d]});return id;};
 room('chargeStore',[3,2,0],1);(s.zoneContents||(s.zoneContents={}))[50000000+room('cargo',[5.4,2,0],.8)]={gas:1};room('firecontrol',[4.4,2,0],.3);room('hdis',[1.6,2,0],.8);room('cockpit',[6.8,2,0],1.2);
 const w={s,part:id=>s.parts.find(p=>p.id===id),fit:id=>s.fits.find(f=>f.id===id),disc(c,n,size,motion,k='traverse'){const id=next();s.parts.push({id,k,c,s:size,form:'cylinder',taper:0,exterior:true,surfaceNormal:n,...(motion?{motion}:{})});return id;},
  box(c,[x,y,z]){const id=next();s.parts.push({id,k:'struct',c,s:[x,z,y],form:'box',taper:0,exterior:true});return id;},
  gun(p,n=[0,1,0],more={}){const id=next();s.fits.push({id,k:'claser',p,a:n[1]<0?3:2,ped:0,base:0,low:0,slope:0,n,boreM:.1,barrelM:1.4,localMount:true,frameForward:[1,0,0],...more});return id;},
  ready(){C.enableSurfaceMode(s,true,{report:false});C.remount(s,{keepFitPose:true});C.syncCompartments(s);return s;}};return w;
}
// One gun on a disc on the deck, one that may be bolted to the deck beside it, and the disc as a plain cylinder of the same size where still is set.
function deckGun(range,{still=false,fixed=false,wall=false,fire}={}){
 const w=vehicle();w.disc_=still?null:w.disc([4,3.35,0],[0,1,0],[.8,.8,.3],range);if(still)w.s.parts.push({id:w.disc_=w.s.nextId++,k:'struct',c:[4,3.35,0],s:[.8,.8,.3],form:'cylinder',taper:0,exterior:true});
 w.gun_=w.gun([4,3.5,0],[0,1,0],fire?{fire}:{});if(fixed)w.fixed_=w.gun([6,3.2,-1],[0,1,0],fire?{fire}:{});if(wall)w.wall_=w.box(wall,[1.6,1.6,.2]);w.ready();return w;
}
// A head on a neck in front of the box, and a gun on a mount of its own under the head.
function headGun(neck,own){
 const w=vehicle();w.neck=w.disc([8.15,2,0],[1,0,0],[1.4,1.4,.3]);w.head=w.box([9.3,2,0],[2,1.6,1.8]);w.chin=w.disc([9.6,1.1,0],[0,-1,0],[.4,.4,.2],own);w.gun_=w.gun([9.8,1,0],[0,-1,0]);w.part(w.neck).motion={...neck,members:{parts:[w.head,w.chin],fits:[]}};w.ready();return w;
}
const profiles=new WeakMap(),profile=w=>{let q=profiles.get(w);if(!q){const S=C.computeStats(w.s);profiles.set(w,q={S,p:C.fleetProfile(S,w.s.name,w.s)});}return q;},way=(az,el=0)=>[Math.cos(el*RAD)*Math.cos(az*RAD),Math.sin(el*RAD),Math.cos(el*RAD)*Math.sin(az*RAD)];
// What a vehicle that heads along x fires at one d metres away, az degrees to starboard and el degrees up.
function fires(w,az,el=0,d=300){const {p}=profile(w),u=C.fleetUnit('a','a',p,0),t=C.fleetUnit('b','b',p,1);u.pos=[0,0,0];u.yaw=t.yaw=0;t.pos=way(az,el).map(v=>v*d);return C.surfaceFleetFire(u,t,d).gun;}

test('what carries a gun and how far that turns it: the mounts of Core Motion, their ranges added up; nothing for a design without a mount',()=>{
 const w=headGun({left:30,right:25,up:10,down:15},{left:20,right:12,up:22,down:5}),q=C.gunMount(w.s,w.fit(w.gun_)),r=M.rig(w.s);
 assert.deepEqual([...q.chain],[w.chin,w.neck]);assert.equal(q.id,w.chin);assert.deepEqual([q.left,q.right,q.up,q.down],[50,37,32,20]);vec(q.pivot,[9.6,1.1,0]);vec(q.axis,[0,1,0]);vec(q.fw,[1,0,0]);near(q.rate,Math.min(...r.links.map(l=>l.rate)));
 assert.deepEqual([...r.links].filter(l=>l.kind==='mount').map(l=>l.id).sort(),[w.neck,w.chin].sort());assert.equal(r.links.find(l=>l.fits.includes(w.gun_)).id,w.chin,'the owner is the rig\'s');
 // A gun that looks astern from its own mount on a head that looks ahead: the head turns its front to the target and the gun away from it by as much, so only what its own mount has beyond that is left.
 for(const [neck,own,left] of [[{left:30,right:30,up:10,down:10},{left:50,right:50,up:30,down:30},[20,20,20,20]],[{left:30,right:30,up:10,down:10},{left:20,right:20,up:5,down:5},[0,0,0,0]]]){const b=headGun(neck,own);b.fit(b.gun_).frameForward=[-1,0,0];b.part(b.neck).motion.members.fits.push(b.gun([9.6,2.8,.4]),b.gun([9.6,2.8,-.4]));b.ready();const g=C.gunMounts(b.s),m=C.gunMount(b.s,b.fit(b.gun_),g);vec(m.fw,[-1,0,0]);assert.deepEqual([m.left,m.right,m.up,m.down],left);assert.equal(m.away,left[0]?undefined:10);
  // Never more than Motion.aim, which the trial and the fleet battle go by, brings it to.
  const k=g.of.get(b.gun_);let n=0;for(let a=-180;a<180;a+=15)for(const e of [-20,0,20]){const h=way(a,e),T=C.mountsAt(g.links,h.map((v,i)=>v*1e5+m.pivot[i])),true_=C.dot(M.ap(T[k].R,[-1,0,0]),h)>Math.cos(8*RAD),row=!(m.away>8)&&C.dot(C.mountPoint([-1,0,0],[...m.axis],left,h,[...m.fw]),h)>Math.cos(8*RAD);if(row)assert.ok(true_,`${a}° ${e}°`);n+=true_;}assert.equal(n>0,!m.away);
  // As a craft of a squadron: the gun whose neck turns it off every target never fires, and its share does not go to the others.
  const rows=[...C.craftGunMounts(b.s,C.computeStats(b.s))],tail=rows.find(r=>r.dir[0]<0);assert.deepEqual([rows.length,tail.away,rows.filter(r=>r.away).length],[3,m.away?true:undefined,m.away?1:0]);assert.deepEqual(JSON.parse(JSON.stringify(C.cleanCraftFireArcs(JSON.parse(JSON.stringify(rows))))),JSON.parse(JSON.stringify(rows)));
  const key=R.registerDesignCraft({name:'後ろ向きの砲'+left[0],dims:[12,9,3],craft:{role:'fighter',speed:2000,accelG:3700,aa:1,strike:20,gun:20,armor:1,crew:1,fireArcs:JSON.parse(JSON.stringify(rows))}}),share=az=>R.squadFireArc({craft:key,pos:[0,0,0],h:[1,0,0]},way(az).map(v=>v*1000));near(share(180),m.away?0:tail.gun,1e-9);near(share(0),1-tail.gun,1e-9);}
 // The seat and all else that is no weapon, and a gun bolted to the box, hang on nothing.
 const d=deckGun({left:40,right:20},{fixed:true});assert.equal(C.gunMount(d.s,d.fit(d.fixed_)),null);assert.deepEqual([C.gunMount(d.s,d.fit(d.gun_))].map(q=>[q.left,q.right,q.up,q.down]),[[40,20,30,20]]);
 const none=deckGun(null,{still:true});assert.equal(C.gunMounts(none.s),null);assert.equal(C.gunMount(none.s,none.fit(none.gun_)),null);assert.equal(C.gunMounts(C.newShip(C.HULLS.block,'x')),null);
});

test('a mount points its fixed laser: a turret on the same mount turns by itself, and says where the mount looks only when it is alone there',()=>{
 for(const laser of [true,false]){const w=vehicle(),d=w.disc([4,3.35,0],[0,1,0],[1.6,1.6,.3]),t=w.gun([4,3.5,-.4],[0,1,0],{k:'cturret',frameForward:[0,0,1]}),g=laser?w.gun([4,3.5,.4]):t;w.part(d).motion={members:{parts:[],fits:[...new Set([t,g])]}};w.ready();
  const [l]=M.rig(w.s).links;assert.equal(l.id,d);vec(l.f,laser?[1,0,0]:C.fitFrameOf(w.fit(t)).fw);vec(l.s,w.fit(g).p);assert.equal(l.gun,true);}
});

test('the fire arcs: the row of the gun as it is built, and beside it the rays its mounts can turn it to with nothing in the way',()=>{
 const row=(w,id=w.gun_)=>[...profile(w).S.fitInfo[id]];
 // Nine rays to a sector, .55 apart on both sides of its middle. To starboard three of them lie 61.2° off the bow, level and 25.7° above and below; all others lie at 90° and more. Turned 62° the gun has the
 // level one, and the high one if it goes up 18° (its cone holds 8°), not with 17°. Overhead three lie ahead of the middle: 61.2° high straight ahead, 52.1° high 45° to either side; without a turn to port two.
 const w=deckGun({left:0,right:62,up:60,down:0});vec(row(w),[1,0,2/9,0,2/9,0]);
 vec(row(deckGun({left:0,right:62,up:18,down:0})),[1,0,2/9,0,0,0]);vec(row(deckGun({left:0,right:62,up:17,down:0})),[1,0,1/9,0,0,0]);vec(row(deckGun({left:62,right:0,up:0,down:0})),[1,0,0,1/9,0,0]);
 // A gun in the middle of the deck cannot fire down over its edge, however far its mount goes down.
 vec(row(deckGun({left:0,right:62,up:0,down:60})),[1,0,1/9,0,0,0]);
 // As far as mounts usually go (45° to either side, 30° up) nothing is added to the bow. So it is for a gun on a plain cylinder and for one bolted to the deck.
 for(const q of [deckGun({}),deckGun(null,{still:true})])vec(row(q),[1,0,0,0,0,0]);const two=deckGun({left:0,right:62,up:60,down:0},{fixed:true});vec(row(two),[1,0,2/9,0,2/9,0]);vec(row(two,two.fixed_),[1,0,0,0,0,0]);
 // A wall 1.6 m high on the deck, a metre to starboard: both rays to starboard go into it, the one overhead 45° to starboard passes over its top.
 vec(row(deckGun({left:0,right:62,up:60,down:0},{wall:[4.6,4,1]})),[1,0,0,0,2/9,0]);
});

test('the battle profile: a mounted gun names the mount that carries it, in the profile\'s own coordinates; without a mount neither key is there',()=>{
 const w=headGun({left:30,right:25,up:10,down:15},{left:20,right:12,up:22,down:5}),{p}=profile(w),s=p.surface,m=s.mounts.find(m=>m.id===w.gun_),l=s.rig.links;
 assert.deepEqual([...l].map(l=>l.id),[w.neck,w.chin]);assert.equal(l[m.trav].id,w.chin);assert.equal(l[m.trav].parent,0);vec(l[1].o,[9.6-s.offset[0],1.1-s.offset[1],0],1e-9);assert.ok(l.every(l=>!('fits' in l)&&l.kind==='mount'));
 // A legged vehicle's joints are no part of it, and a profile goes through JSON as it is.
 assert.deepEqual(plain(p.surface.rig),plain(JSON.parse(JSON.stringify(p)).surface.rig));
 const two=deckGun({},{fixed:true}),q=profile(two).p.surface;assert.equal(q.mounts.find(m=>m.id===two.gun_).trav,0);assert.equal('trav' in q.mounts.find(m=>m.id===two.fixed_),false);
 const none=profile(deckGun(null,{still:true})).p;assert.equal(JSON.stringify(none).includes('"trav"')||JSON.stringify(none).includes('"rig"'),false);
});

test('the line of fire: the same fire anywhere in the range of its mounts and the 8 degrees of its cone, none beyond, by its own chain alone',()=>{
 const w=deckGun({left:40,right:20,up:30,down:10},{fixed:true}),all=fires(w,0),one=fires(w,20),still=deckGun(null,{still:true}),built=fires(still,0);near(all,2*one,1e-20,'two guns ahead');near(one,built,built*1e-9,'one gun aside');assert.ok(built>0);
 // A target a kilometre off, so that neither its size nor the gun's place on the deck counts for much. The bolted gun fires as before: up to 8 degrees off, by the sectors' shares (7 degrees off 1/(1 + tan 7°)).
 const off=1/(1+Math.tan(7*RAD)); for(const [az,el,n]of [[-46,0,1],[-50,0,0],[-7,0,1+off],[7,0,1+off],[10,0,1],[26,0,1],[30,0,0],[0,37,1],[0,40,0],[20,30,1],[90,0,0],[180,0,0]])near(fires(w,az,el,1000)/fires(still,0,0,1000),n,1e-9,`${az}/${el}`);
 for(const az of [-10,10,26])assert.equal(fires(still,az),0);
 const h=headGun({left:30,right:25,up:10,down:15},{left:20,right:12,up:22,down:5}),bow=fires(h,0,0,1000);assert.ok(bow>0);for(const [az,el,n]of [[-57,0,1],[-60,0,0],[44,0,1],[47,0,0],[0,-27,1],[0,-30,0]])near(fires(h,az,el,1000)/bow,n,1e-9,`head ${az}/${el}`);
});

test('its own plating is in the way of the swung gun where it stands then: a wall on the deck, not one that turns with it',()=>{
 const wall=deckGun({left:40,right:40,up:30,down:10},{wall:[5.6,4,1]}),free=deckGun({left:40,right:40,up:30,down:10});
 // From the disc (x 4) the wall (x 4.8…6.4, z .9…1.1) covers the bearings from 21 to 54 degrees to starboard.
 for(const [az,ok]of [[0,true],[-30,true],[17,true],[25,false],[40,false]]){assert.ok(fires(free,az)>0);assert.equal(fires(wall,az)>0,ok,`${az}`);}
 // A plate beside the gun of a head that turns goes along with it, and the gun looks past it wherever the head points; the same plate left behind stands before the muzzle once the head has turned 25 degrees.
 const h=vehicle();h.neck=h.disc([8.15,2,0],[1,0,0],[1.4,1.4,.3]);h.head=h.box([9.3,2,0],[2,1.6,1.8]);h.plate=h.box([10.6,2.8,1],[2.4,2,.1]);h.gun_=h.gun([9.6,2.8,0]);h.part(h.neck).motion={left:30,right:30,up:10,down:10,members:{parts:[h.head,h.plate],fits:[h.gun_]}};h.ready();
 for(const az of [-25,0,18,25])assert.ok(fires(h,az)>0,`with the head ${az}`);const s=vehicle();s.disc_=s.disc([8.15,2,0],[1,0,0],[1.4,1.4,.3]);s.head=s.box([9.3,2,0],[2,1.6,1.8]);s.plate=s.box([10.6,2.8,1],[2.4,2,.1]);s.gun_=s.gun([9.6,2.8,0]);
 s.part(s.disc_).motion={left:30,right:30,up:10,down:10,members:{parts:[s.head],fits:[s.gun_]}};s.ready();assert.ok(fires(s,-25)>0);assert.equal(fires(s,25),0,'the plate stays behind when only the head turns');
});

test('in a turning fight a craft\'s guns on a mount fire at an opponent beside its bow; those bolted to it, on the same craft too, stay silent',()=>{
 const w=deckGun({left:60,right:60},{fixed:true}),{p}=profile(w),bolted=profile(deckGun(null,{still:true,fixed:true})).p,shot=C.craftLaserRule({k:'claser',boreM:.1,barrelM:1.4}).shotKt/1e9;
 // Quarters of a second of a duel 30 m apart, tried with twelve seeds: the shots of one craft (four a second: one from each gun in each quarter) and what of them struck.
 const duel=(p,az,steps)=>{const o={spent:0,landed:0,guns:new Set()};for(let seed=1;seed<=12;seed++){const u=C.fleetUnit('a','a',p,0),t=C.fleetUnit('b','b',p,1),b=C.fleetBattle([u,t],true);b.seed=seed;for(let i=0;i<steps;i++){
   u.pos=[0,0,0];t.pos=way(az).map(v=>v*30);u.yaw=t.yaw=0;u.velocity=[0,0,0];t.velocity=[0,0,0];u.order={...u.order,type:'attack',target:'b',fire:true};t.order={...t.order,type:'hold',fire:false};
   for(const q of C.fleetTick(b,.25,{}))if(q.from==='a')o.landed+=q.gun;o.spent+=u.surfaceLastFire?.spent||0;for(const c of u.surfaceLastFire?.cells||[])if(c.gun>0)o.guns.add(c.fit);}}return {...o,spent:o.spent/shot,landed:o.landed/shot};};
 const ahead=duel(p,0,1),beside=duel(p,45,1),longer=duel(p,45,2);near(ahead.spent,24,1e-6);assert.deepEqual([...ahead.guns].sort(),[w.gun_,w.fixed_].sort());near(beside.spent,12,1e-6);assert.deepEqual([...beside.guns],[w.gun_]);
 assert.ok(longer.landed>=12&&longer.landed<=24,`${longer.landed} of the 24 shots landed`);for(const az of [90,180]){const o=duel(p,az,2);assert.equal(o.landed+o.spent,0,`${az}`);}
 near(duel(bolted,0,1).spent,24,1e-6);const side=duel(bolted,45,2);assert.equal(side.landed+side.spent,0,'without a mount as before');
});

test('one rig everywhere: a gun merely placed on a mount goes with it, and so does its mirror image, however the design was opened',()=>{
 const w=vehicle(),s=w.s,deck=s.parts.find(p=>p.k==='struct').id,set=(part,opt)=>{const r=C.commitPlacement(s,part,{mode:'surface',...opt});assert.ok(r.ok,r.error);return r.part.id;};
 // Placed as the editor places them: a disc on the deck and a gun on the disc, each with its image on the other side; a gun on the deck close by, and one on a disc set level into the deck.
 const disc=z=>set({id:-1,k:'traverse',form:'cylinder',c:[4,3.35,z],s:[.8,.8,.3]},{parentStructureId:deck,hit:{p:[4,3.2,z],n:[0,1,0]}}),laser=(host,p)=>{const f={id:s.nextId++,k:'claser',p,a:2,ped:0,localMount:true,boreM:.1,barrelM:1.4},r=C.solveFitPlacement(s,f,{mode:'direct',hostId:host,hit:{p,n:[0,1,0]}});assert.ok(r.ok,r.error);C.acceptFitPlacementResult(s,r);return r.fit?.id??f.id;};
 const [a,b]=[.8,-.8].map(disc),[ga,gb]=[[a,.8],[b,-.8]].map(([id,z])=>laser(id,[4,3.5,z])),still=laser(deck,[5.2,3.2,.8]);w.part(a).tw=b;w.part(b).tw=a;w.fit(ga).tw=gb;w.fit(gb).tw=ga;
 const links=s=>{const r=M.rig(s);return r.links.map(l=>[l.id,l.kind,l.parent,l.how,[...l.parts].join(),[...l.fits].join()].join('|'));},want=links(s);assert.deepEqual([...want],[`${a}|mount|-1|placed|${a}|${ga}`,`${b}|mount|-1|placed|${b}|${gb}`]);
 const raw=()=>JSON.parse(JSON.stringify(C.serialize(s))),states={page:Object.assign(C.deserialize(raw(),{deferPlacementGeometry:true}),{_client:true}),opened:C.deserialize(raw()),undone:Object.assign(C.deserialize(raw(),{deferPlacementGeometry:true,history:true}),{_client:true})};const worker=states.worker=C.deserialize(raw());C.remount(worker,{keepFitPose:true});C.syncCompartments(worker);
 states.answer=Object.assign(JSON.parse(C.publicJSON(worker)),{_client:true});for(const f of raw().fits)assert.equal(f.host,undefined,'nothing of it is saved');
 for(const [k,q]of Object.entries(states))assert.deepEqual([...links(q)],[...want],k);const g=G.fleetGeometry(worker);assert.deepEqual([...g.rig.links].map(l=>[...l.fits].join()),[String(ga),String(gb)]);
 // An older gun without a record of its placing is found by its seat too.
 const old=raw();for(const f of old.fits)delete f.placement;const o=C.deserialize(old);assert.deepEqual([...links(o)],[...want]);C.remount(o,{keepFitPose:true});assert.deepEqual([...links(o)],[...want]);assert.ok(!want.some(l=>l.endsWith('|'+still)));
 // A list its designer emptied: the disc moves nothing, and what stands on it goes where the disc goes.
 w.part(a).motion={members:{parts:[],fits:[]}};assert.deepEqual([...M.owners(s).fit].map(q=>[...q]),[[gb,b]]);const h=headGun({},{});h.part(h.chin).motion={members:{parts:[],fits:[]}};assert.equal(M.owners(h.s).fit.get(h.gun_),h.neck);
});

test('the line of fire while the mounts stand turned, as the trial asks for it (turretClear): what stands still is met where it is, what turns where the turn has brought it',()=>{
 const w=deckGun({left:90,right:90,up:60,down:10},{wall:[5.6,4,1]}),s=w.s,f=w.fit(w.gun_),ctx=C.turretRayContext(s),rig=M.rig(s),rays=C.posedRayContext(s,rig),bore=[1,0,0],clear=(dir,yaw,el=0)=>C.turretClear(s,f,dir,ctx,null,{rays,T:M.place(rig,[],rig.links.map(()=>({yaw:yaw*RAD,el:el*RAD})))});
 // As built it is the test without a turn, in every direction.
 for(let az=-180;az<180;az+=7)for(const el of [-6,0,20,55]){const d=way(az,el);assert.equal(clear(d,0),C.turretClear(s,f,d,ctx),`${az}/${el}`);}
 // The bore straight ahead in its own mount, that turned to port (+) or starboard: the wall covers 21 to 54 degrees to starboard, and over its top (1.6 m, the gun .15 m up, a metre off) the way is free again.
 for(const [yaw,ok]of [[0,true],[60,true],[-17,true],[-25,false],[-50,false],[-60,true]])assert.equal(clear(bore,yaw),ok,`${yaw}`);assert.equal(clear(bore,-40,20),false);assert.equal(clear(bore,-40,50),true);
 // The plate beside the gun of the head: in the way at 25 degrees when it stays behind, out of it when it goes along.
 const h=vehicle();h.neck=h.disc([8.15,2,0],[1,0,0],[1.4,1.4,.3]);h.head=h.box([9.3,2,0],[2,1.6,1.8]);h.plate=h.box([10.6,2.8,1],[2.4,2,.1]);h.gun_=h.gun([9.6,2.8,0]);const ask=parts=>{h.part(h.neck).motion={left:30,right:30,members:{parts,fits:[h.gun_]}};const r=M.rig(h.s);
  return [0,25,-25].map(yaw=>C.turretClear(h.s,h.fit(h.gun_),bore,C.turretRayContext(h.s),null,{rays:C.posedRayContext(h.s,r),T:M.place(r,[],r.links.map(()=>({yaw:yaw*RAD,el:0})))}));};
 h.ready();assert.deepEqual([ask([h.head]),ask([h.head,h.plate])],[[true,true,false],[true,true,true]]);
});

test('a craft of a squadron: its row says how far the mounts turn the gun, and the strike and the drawn shots go by it; without a mount the row is as it was',()=>{
 const w=deckGun({left:60,right:40,up:30,down:10},{fixed:true}),rows=C.craftGunMounts(w.s,C.computeStats(w.s)),[a,b]=[...rows].sort((a,b)=>b.pos[2]-a.pos[2])/* the one on the disc stands in the middle, the bolted one to port */;
 assert.equal(rows.length,2);assert.deepEqual([...a.trav],[60,40,30,10]);vec(a.up,[0,1,0]);near(a.pos[2],0);near(b.pos[2],-1);assert.equal('trav'in b,false);const none=deckGun(null,{still:true,fixed:true});assert.ok(C.craftGunMounts(none.s,C.computeStats(none.s)).every(r=>!('trav'in r)));
 // A snapshot keeps it within what a mount can do, once more cleaned the same; a turret and a broken row get none.
 const clean=t=>C.cleanCraftFireArcs([{fixed:true,dir:[1,0,0],up:[0,1,0],gun:1,aa:1,cycle:.25,...t}])[0];assert.deepEqual([...clean({trav:[60,40,30,10]}).trav],[60,40,30,10]);assert.deepEqual([...clean({trav:[500,-3,120,95]}).trav],[180,0,90,90]);
 for(const t of [{},{trav:null},{trav:[1,2,3]},{trav:[1,2,NaN,4]},{trav:'60'},{fixed:false,trav:[60,40,30,10]}])assert.equal('trav'in clean(t),false,JSON.stringify(t));assert.deepEqual(plain(C.cleanCraftFireArcs(C.cleanCraftFireArcs(rows))),plain(C.cleanCraftFireArcs(rows)));
 // Where the bore points when it is turned toward a point: on a deck, and on a starboard side, where a mount's turn to port goes up.
 vec(C.mountPoint([1,0,0],[0,1,0],[60,40,30,10],way(-50)),way(-50));vec(C.mountPoint([1,0,0],[0,1,0],[60,40,30,10],way(75)),way(40));vec(C.mountPoint([1,0,0],[0,1,0],[60,40,30,10],way(-90,70)),way(-60,30));vec(C.mountPoint([1,0,0],[0,1,0],[60,40,30,10],way(0,-40)),way(0,-10));
 vec(C.mountPoint([1,0,0],[0,0,1],[60,40,30,10],way(0,50)),way(0,50));vec(C.mountPoint([1,0,0],[0,0,1],[60,40,30,10],way(0,-50)),way(0,-40));vec(C.mountPoint([1,0,0],[0,0,1],[60,40,30,10],way(25)),way(25));vec(C.mountPoint([1,0,0],[0,0,1],[60,40,30,10],way(35)),way(30));
 // An aircraft laser looks ahead or astern (2026-11-24). One of each on a mount: it looks ahead, and the one astern turns by as much as it does. The row says so, and the answer is the placement Motion gives them.
 {const w=vehicle();w.disc_=w.disc([4,3.35,0],[0,1,0],[.8,.8,.3],{left:60,right:40,up:30,down:10});const ways=[[1,0,0],[-1,0,0]],ids=ways.map((d,i)=>w.gun([4,3.5,i?-.2:.2],[0,1,0],{frameForward:d}));w.part(w.disc_).motion.members={parts:[],fits:ids};w.ready();const rows=C.craftGunMounts(w.s,C.computeStats(w.s)),mounts=C.gunMounts(w.s),turn=h=>C.mountsAt(mounts.links,C.add(mounts.links[0].s,C.mul(h,1e9)))[0].R;
  assert.equal(rows.length,2);assert.equal('front'in rows[0],false);vec(rows[1].front,[1,0,0]);for(const [i,r]of rows.entries()){vec(r.dir,ways[i]);for(const h of [way(0),way(30),way(75),way(-50,20),way(-90,70),way(5,-40),way(170,3)])vec(C.mountPoint(r.dir,r.up,r.trav,h,r.front),M.ap(turn(h),r.dir),1e-6,`gun ${i}`);}
  const kept=C.cleanCraftFireArcs(rows),clean=o=>'front'in C.cleanCraftFireArcs([{...plain(rows[1]),...o}])[0];vec(kept[1].front,[1,0,0]);assert.deepEqual([clean({}),clean({front:[0,0,0]}),clean({front:'x'}),clean({trav:undefined})],[true,false,false,false]);assert.equal('front'in a,false,'one gun alone: its mount looks its way');
  // As a craft of a squadron that heads to starboard: whatever the mount can look at, the gun ahead fires at (8 degrees of cone). The one astern points away from it, so it bears on nothing (turned by itself it would have borne on what lies astern).
  const key=R.registerDesignCraft({name:'向きの違う二門',dims:[12,9,3],craft:{role:'fighter',speed:2000,accelG:3700,aa:1,strike:20,gun:20,armor:1,crew:1,fireArcs:kept}});for(const [az,share]of [[0,.5],[-60,.5],[-69,0],[40,.5],[49,0],[100,0],[140,0],[170,0],[180,0],[-170,0],[-120,0]])near(R.squadFireArc({craft:key,pos:[0,0,0],h:[0,0,1]},way(90+az).map(v=>v*1000)),share,1e-9,`${az}`);}
 // The squadron: two guns of the same share, one bolted, one that turns 60 degrees to port and 40 to starboard; 8 degrees of cone on top.
 const key=R.registerDesignCraft({name:'旋回台のある機体',dims:[12,9,3],craft:{role:'fighter',speed:2000,accelG:3700,aa:1,strike:20,gun:20,armor:1,crew:1,fireArcs:[{fixed:true,dir:[1,0,0],up:[0,1,0],gun:.5,aa:.5,cycle:.25,trav:[60,40,30,10]},{fixed:true,dir:[1,0,0],up:[0,1,0],gun:.5,aa:.5,cycle:.25}]}});
 for(const [az,el,share]of [[0,0,1],[7,0,1],[9,0,.5],[47,0,.5],[49,0,0],[-67,0,.5],[-69,0,0],[0,37,.5],[0,39,0],[0,-17,.5],[0,-19,0],[180,0,0]])near(R.squadFireArc({craft:key,pos:[10,20,30],h:[1,0,0]},way(az,el).map((v,i)=>v*1000+[10,20,30][i])),share,1e-9,`${az}/${el}`);
 near(R.squadFireArc({craft:key,pos:[0,0,0],h:[0,0,1]},way(90+47).map(v=>v*1000)),.5);
});

test('a laser\'s own rate (fire.hz) is one and the same in the figures of the design, of its battle profile, of a squadron\'s craft and in the battle itself',()=>{
 const at=fire=>{const w=deckGun({},fire?{fire}:{});return {...profile(w),f:w.fit(w.gun_),rows:C.craftGunMounts(w.s,profile(w).S)};},a=at(),b=at({hz:2}),half=(x,y,what)=>{assert.ok(x>0,what);near(y/x,.5,1e-5/* the modules' figures are rounded */,what);},m=q=>q.p.surface.mounts[0];
 assert.deepEqual([a,b].map(q=>C.craftLaserHz(q.f.fire)),[4,2]);
 // Current, gas and heat of the design: what a shot costs times how often it is fired.
 half(a.S.draw.weapons,b.S.draw.weapons,'current');half(a.S.gunPowerArc[0],b.S.gunPowerArc[0],'current by sector');half(a.S.feedDemand,b.S.feedDemand,'the lines');half(a.S.craftSystems.laserUnits,b.S.craftSystems.laserUnits,'cooling');half(a.S.craftSystems.gasTTs,b.S.craftSystems.gasTTs,'gas');half(b.S.craftSystems.laserGasSeconds,a.S.craftSystems.laserGasSeconds,'the gas lasts twice as long');
 half(a.S.alphaRate[0],b.S.alphaRate[0],'fire');half(a.S.bandRate.close[0],b.S.bandRate.close[0],'fire by range');assert.equal(a.S.alphaTot,b.S.alphaTot,'one volley is the same');
 // The battle profile, a squadron's craft, and what is spent in four seconds of a battle.
 half(m(a).gun,m(b).gun,'mount');half(m(a).power,m(b).power,'its current');half(m(b).cycle,m(a).cycle,'its cycle');half(a.p.grid.Dw,b.p.grid.Dw,'the plant');half(...[a,b].map(q=>q.p.modules.find(m=>m.k==='weapon').weaponPowerW),'module');half(...[a,b].map(q=>q.p.modules.find(m=>m.k==='weapon').shotW),'module fire');
 half(C.craftArcsGunRate(a.rows),C.craftArcsGunRate(b.rows),'craft');assert.equal(C.craftArcsGunRate(C.cleanCraftFireArcs(b.rows)),C.craftArcsGunRate(b.rows));assert.equal('hz'in a.rows[0],false);assert.equal(b.rows[0].hz,2);
 const spent=p=>{const u=C.fleetUnit('a','a',p,0),t=C.fleetUnit('b','b',{...p,len:400,width:100,height:100},1),B=C.fleetBattle([u,t],true);let e=0;for(let k=0;k<16;k++){u.pos=[0,0,0];t.pos=[300,0,0];u.yaw=t.yaw=0;t.dead=false;u.order={...u.order,type:'attack',target:'b',fire:true};t.order={...t.order,type:'hold',fire:false};C.fleetTick(B,.25,{});e+=u.surfaceLastFire?.spent||0;}return e;};
 const shot=C.craftLaserRule({k:'claser',boreM:.1,barrelM:1.4}).shotKt/1e9;near(spent(a.p)/shot,16,1e-6,'four shots a second');near(spent(b.p)/shot,8,1e-6,'two shots a second');
 // Firing both of a pair at once or by turns changes no figure; and the standard rate, given or not, is one.
 const w=deckGun({},{fire:{together:true}}),plainKeys=q=>{const o=plain(q);return JSON.stringify(o);};assert.equal(plainKeys(profile(w).p),plainKeys(a.p));assert.equal(C.normalizeFire('claser',{hz:4}),undefined);
});

// A walker of plain parts: a hip, a knee and an ankle to every leg, their axes across the vehicle.
function walker(rows){
 const s=C.newShip({...C.HULLS.block,L:12,W:3,H:2.4},'脚の試し','vehicle');s.zoning='parts';s.zoningVersion=1;C.ensurePrimaryHull(s,{newDesign:true}).c=[6,5.2,0];s.groups=[];
 const add=(k,c,size,z)=>{const id=s.nextId++;s.parts.push({id,k,c,s:size,form:z?'cylinder':'box',taper:0,exterior:true,...(z?{surfaceNormal:[0,0,z]}:{})});return id;},leg=(x,z)=>[[add('actuator',[x,4.9,z*1.75],[1.2,1.2,.5],z),add('struct',[x,3.9,z*2.2],[.6,.4,2.2])],[add('actuator',[x,2.9,z*2.6],[.9,.9,.4],z),add('struct',[x,1.9,z*2.2],[.5,.4,2.2])],[add('actuator',[x,.75,z*2.2],[.6,.6,.45],z),add('struct',[x,.25,z*2.2],[1.3,1.3,.5])]];
 for(const x of rows)for(const z of [1,-1])for(const parts of leg(x,z))s.groups.push({id:s.nextId++,parts,fits:[],groups:[]});const r=M.rig(s);assert.equal(r.why,'');assert.equal(r.legs.length,rows.length*2);return r;
}
// Walks as plan says ([cycles, ahead, turn]…; no cycles: until it stands) and measures: slide, the most a standing foot moves over the ground in a step; off, how far a drawn sole is from its place; up, feet in the
// air at once; jerk, the largest change of speed of the body between two frames; falls, footfalls; cycles, how long the last part took.
function walks(rig,plan){
 const w=M.walker(rig),g={x:0,z:0,a:0},o={w,slide:0,off:0,up:0,jerk:0,falls:0,cycles:0},dt=1/60,on=p=>[g.x+p[0]*Math.cos(g.a)+p[1]*Math.sin(g.a),g.z-p[0]*Math.sin(g.a)+p[1]*Math.cos(g.a)];let feet=null,at=null,V=null;
 for(const [cycles,go,turn]of plan){o.falls=0;let t=0;for(;cycles==null?w.on&&t<30:t<cycles*w.period;t+=dt){
   const d=M.step(w,dt,go,turn),[x,z]=on([d.ahead,d.side]);g.x=x;g.z=z;g.a+=d.turn;o.falls+=d.falls.length;const now=w.feet.map(f=>f.p<0?on([f.x,f.z]):null),P=M.pose(w),b=M.at(P.body,[w.c[0]+w.h,w.c[1]+w.h,w.c[2]]),q=on([b[0]-w.c[0],b[2]-w.c[2]]),here=[q[0],b[1],q[1]],v=at?here.map((v,i)=>(v-at[i])/dt):null;
   if(feet)now.forEach((p,i)=>{if(p&&feet[i])o.slide=Math.max(o.slide,Math.hypot(p[0]-feet[i][0],p[1]-feet[i][1]));});if(V&&v)o.jerk=Math.max(o.jerk,Math.hypot(...v.map((a,i)=>a-V[i])));feet=now;at=here;V=v;o.off=Math.max(o.off,P.err);o.up=Math.max(o.up,now.filter(p=>!p).length);}
  o.cycles=t/w.period;}
 return o;
}
test('the lever back: a walker finishes the step it is in and stands within half a stride, without a foot sliding or its body jumping, and walks on from where its feet stand',()=>{
 const rig=walker([10.5,1.5]);for(const [go,turn]of [[1,0],[.4,0],[-.5,0],[0,1],[1,1]]){const steady=walks(rig,[[4,go,turn]]);for(let k=0;k<8;k++){
   const o=walks(rig,[[2+k/8,go,turn],[null,0,0]]),w=o.w,what=`${go}/${turn} let go at ${k}/8`;assert.equal(w.on,false,what);assert.ok(o.cycles<=.52&&o.falls<=2,`${what}: ${o.cycles} cycles, ${o.falls} footfalls`);assert.ok(o.slide<1e-9&&o.off<.002&&o.up<=1,`${what}: ${o.slide} ${o.off} ${o.up}`);assert.ok(o.jerk<=steady.jerk*1.1+.1,`${what}: jumps by ${o.jerk} m/s, walking by ${steady.jerk}`);
   // It stands where it stopped, however long.
   const feet=plain(w.feet.map(f=>[f.x,f.z,f.p,f.up]));for(let n=0;n<240;n++){const d=M.step(w,1/60,0,0);assert.equal(Math.abs(d.ahead)+Math.abs(d.side)+Math.abs(d.turn)+d.falls.length,0);}assert.deepEqual(plain(w.feet.map(f=>[f.x,f.z,f.p,f.up])),feet);assert.ok(M.pose(w).err<.002);
   if(k%4===1)for(const next of [[1,0],[-.5,0],[0,-1]])for(const rest of [.05,.3]){const n=walks(rig,[[2+k/8,go,turn],[rest,0,0],[1.3,...next]]);assert.ok(n.slide<1e-9&&n.off<.02&&n.up<=1,`${what}, then ${next} after ${rest}: ${n.slide} ${n.off} ${n.up}`);}}}
 // On two legs one foot always stands, on six at least three; both come to a stand within one stride.
 for(const [rows,up]of [[[6],1],[[10.5,6,1.5],3]]){const r=walker(rows);for(const [go,turn]of [[1,0],[-.5,0],[0,1]])for(let k=0;k<4;k++){const what=`${rows.length*2} legs ${go}/${turn} let go at ${k}/4`,o=walks(r,[[2+k/4,go,turn],[null,0,0]]);assert.ok(o.cycles<1&&!o.w.on,`${what}: ${o.cycles}`);const n=walks(r,[[2+k/4,go,turn],[.3,0,0],[1.3,.6,-1]]);assert.ok(Math.max(o.slide,n.slide)<1e-9&&Math.max(o.up,n.up)<=up,`${what}: ${n.slide} ${o.up} ${n.up}`);}}
});
test('feet close together or many of them: it turns only as fast as every foot can stay where it stands, also while the way changes',()=>{
 for(const rows of [[6.8,5.2],[8,6,4],[9,7,5,3],[10.5,1.5]]){const r=walker(rows),o=walks(r,[[2,1,0],[3,1,1],[2,1,-1],[2,.5,1],[2,0,-1],[1,1,1],[null,0,0]]);assert.ok(o.off<.002&&o.slide<1e-9,`${rows.length*2} legs: a sole is drawn ${o.off} m off its place`);assert.ok(o.w.turn/RAD>3.5,`${rows.length*2} legs turn ${o.w.turn/RAD}°/s`);}
});

// The drawing of a computed battle, cut out of js/app.js: what turns on a unit, the volleys and what the renderer is given.
const app=read('js/app.js'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j);},run=s=>vm.runInContext(s,cx);
run(`const C=Core,I=[1,0,0,0,1,0,0,0,1],trial={battle:{b:{units:[]},E:I,ghosts:[]},asset:null,vbolts:[],fx:[],P:[0,0,0]},fleet={assets:new Map()},TRIAL_GUN={boltSpeed:4500},SPACE_RULES={step:.25},SUBLIGHT=1e6;
 const tv={add:(a,b,k=1)=>a.map((v,i)=>v+k*b[i]),sub:(a,b)=>a.map((v,i)=>v-b[i]),scale:(a,k)=>a.map(v=>v*k),dot:(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len:a=>Math.hypot(...a),norm:C.norm,cross:C.cross};
 const spaceWorld=u=>u.pos,spaceVel=u=>u.velocity||[0,0,0],spaceRotU=(e,u)=>u.rot||I,spaceHullPoint=u=>u.pos,unitFoilDeployments=()=>undefined,sndAt=()=>{},sndGunRange=()=>({}),sndFac=()=>'',sndSalvo=()=>'',sndPick=()=>'',swShotFx=()=>{},glowOf=()=>0,spaceWreckDraw=()=>[],voyCraftModel=()=>null,trialCol=(R,i)=>R.slice(3*i,3*i+3);`);
for(const l of app.split('\n'))if(/^(const trialApply=|const trialApplyT=|function trialAxisMatrix\(|function trialFrame\(|const spaceAtt=new WeakMap\(\),m3Mul=|function hullAimAt\()/.test(l))run(l);/* 2026-12-25 hullAimAt added to the fixture (no expectation changed): the guns are drawn laid on the largest place of their target's silhouette (user「シルエットから1番大きい位置を狙う」); a target without a profile's hull is its own place */
run(cut('function trialRigLinks(','\n// ---- choosing the weapon'));run(cut('function spaceSurfaceTurretPose(','\nfunction spaceShots('));run(cut('function spaceShots(','// ---------- small craft in the battle'));run('globalThis.hullBurns=()=>null;globalThis.hurtChar=()=>0;globalThis.hurtHang=()=>[];globalThis.hurtOf=new WeakMap()');/* 2026-12-27 fixture changed (no expectation changed): the picture also carries the soot of a hull (tests/battle-look-2026-12-27.cjs) */run(cut('function spaceDrawUnits(','\nfunction spaceShowResult('));run(cut('function craftVisualGuns(','function craftGunPulses('));
function scene(w,az,el=0,d=1000){
 const {p}=profile(w),geometry=G.fleetGeometry(w.s),key='k'+w.gun_+Math.random(),a={id:'a',key,p,pos:[0,0,0],velocity:[0,0,0],team:0,firingAt:'b',mods:[],surfaceLastFire:{cells:[w.gun_,...(w.more||[])].map(fit=>({fit,energy:1,gun:1,ion:0}))}},b={id:'b',key:'none',p,pos:way(az,el).map(v=>v*d),velocity:[0,0,0],team:1,mods:[]};
 run('(key,geometry,units)=>{fleet.assets.set(key,{geometry});trial.battle.b.units=units;trial.vbolts=[];}')(key,geometry,[a,b]);return {a,b,geometry,step:run('spaceMountStep'),pose:()=>run('spaceMountPose')(a),emit:run('spaceShotEmitter'),shoot:run('spaceShots'),draw:run('spaceDrawUnits'),bolts:()=>run('trial.vbolts')};
}
const yawOf=T=>Math.atan2(T.R[2],T.R[0])/RAD;/* starboard positive */

test('the picture of a computed battle: what is on a mount turns toward what the unit fires at, by its own rate, and the bolts leave the swung muzzle',()=>{
 const w=deckGun({left:40,right:20,up:30,down:10,rate:30}),q=scene(w,15),o=q.geometry.center;
 // 30 degrees a second: 3 after a tenth of a second, all 15 after half a second, no more after that; and back when the unit fires at nothing.
 q.step(q.a,.1);near(yawOf(q.pose().T[0]),3,1e-6);q.step(q.a,.4);near(yawOf(q.pose().T[0]),15,.05);q.step(q.a,2);near(yawOf(q.pose().T[0]),15,.05);
 // The muzzle .7 m ahead of the disc's axis (x 4, y 3.573) goes round with it, and the bolt leaves along the barrel.
 const e=q.emit(q.a,q.b,0),y=e.pos[1];vec(e.pos,[4-o[0]+.7*Math.cos(15*RAD),y,-o[2]+.7*Math.sin(15*RAD)],1e-3);assert.ok(Math.abs(y+o[1]-3.573)<.03,`${y+o[1]}`);vec(e.dir,way(15),2e-3);assert.equal(e.fixed,true);
 // What the renderer gets: every link's placement, the same list while nothing moves.
 const [u]=q.draw(),links=u.links;assert.equal(u.id,'ba');assert.equal(links.length,q.geometry.rig.links.length);near(yawOf(links[0]),15,.05);q.step(q.a,.1);assert.equal(q.draw()[0].links,links,'nothing has moved');
 q.a.firingAt=null;q.step(q.a,.25);near(yawOf(q.pose().T[0]),7.5,.05);q.step(q.a,1);near(yawOf(q.pose().T[0]),0,1e-9);assert.notEqual(q.draw()[0].links,links);
 // A shot fired before the picture has turned so far flies at the target all the same: the computed fight has the gun there already.
 const early=q.emit(q.a,q.b,0);vec(early.dir,way(15),2e-3);
 // A vehicle without a mount is given to the renderer as before.
 const n=scene(deckGun(null,{still:true}),0);n.step(n.a,.1);assert.equal(n.pose(),null);const [v]=n.draw();assert.equal('links'in v||'id'in v,false);vec(n.emit(n.a,n.b,0).dir,[1,0,0],1e-9);
});

test('a volley drawn: the guns that fired take turns, and a barrel with recoil runs back on its mount when its shot leaves it',()=>{
 const w=vehicle();w.discs=[.8,-.8].map(z=>w.disc([4,3.35,z],[0,1,0],[.8,.8,.3],{left:40,right:40}));[w.gun_,...w.more]=[.8,-.8].map(z=>w.gun([4,3.5,z],[0,1,0],{fire:{hz:1,recoil:true}}));w.ready();const q=scene(w,20),L=q.geometry.rig.links;assert.deepEqual([...L].map(l=>l.kind).sort(),['gun','gun','mount','mount']);q.step(q.a,5);
 // Small volleys are one bolt each: by turns from the one gun and the other.
 const from=[];for(let k=0;k<4;k++){run('trial.vbolts=[]');q.shoot([{from:'a',to:'b',gun:1e-9,ion:false}]);assert.equal(q.bolts().length,1);from.push(q.bolts()[0].sourceFit);q.step(q.a,1);}assert.deepEqual([...new Set(from)].sort(),[w.gun_,...w.more].sort());assert.ok(from.every((f,i)=>!i||f!==from[i-1]),from.join());
 // Just after its shot the barrel stands back by its recoil along its own line, the mount where it was; before the next one it is out again.
 run('trial.vbolts=[]');run('Math.random=()=>0')/* no delay */;q.shoot([{from:'a',to:'b',gun:1e-9,ion:false}]);const fit=q.bolts()[0].sourceFit,i=L.findIndex(l=>l.kind==='gun'&&l.id===fit),m=L[i].parent,out=q.pose().T[i].t.slice();
 q.step(q.a,1e-6);const back=q.pose().T[i].t.map((v,k)=>v-out[k]);near(C.len(back),L[i].kick,1e-3*L[i].kick);vec(back.map(v=>v/C.len(back)),way(20).map(v=>-v),.02);near(yawOf(q.pose().T[m]),20,.1);q.step(q.a,.9);vec(q.pose().T[i].t,out,1e-9);
});

test('a squadron\'s craft drawn: a gun on a mount fires where its mount can turn it, along the line to the target; every gun at its own rate',()=>{
 const guns=run('craftVisualGuns'),gate=run('craftVisualGunGate'),bore=run('craftVisualBore'),craft={dims:[12,10,3],fireArcs:[{fixed:true,dir:[1,0,0],up:[0,1,0],pos:[0,0,0],centered:true,k:'claser',gun:.5,aa:.5,cycle:.25,hz:2,trav:[60,40,30,10]},{fixed:true,dir:[1,0,0],up:[0,1,0],pos:[0,0,0],centered:true,k:'claser',gun:.5,aa:.5,cycle:.25}]};
 for(const [h,turn]of [[[1,0,0],0],[[0,0,1],90]]){const a={pos:[0,0,0],h,up:[0,1,0],craft:'x'},g=guns(a,craft,'gun');assert.deepEqual([...g].sort((x,y)=>x.i-y.i).map(q=>q.cycle),[.5,.25]);const [m,f]=[...g].sort((x,y)=>x.i-y.i);
  for(const [az,mounted,bolted]of [[0,true,true],[35,true,false],[47,true,false],[50,false,false],[-65,true,false],[-70,false,false]]){const at=way(az+turn).map(v=>v*1000);assert.deepEqual([gate(m,at),gate(f,at)],[mounted,bolted],`${az}`);}
  vec(bore(m,way(35+turn)),way(35+turn));vec(bore(m,way(80+turn)),way(40+turn));vec(bore(f,way(35+turn)),h);}
});
