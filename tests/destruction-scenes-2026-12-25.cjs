// 2026-12-25 (user「撃破の破壊表現や(ATATは膝から崩れ落ちて爆発など)」): how a unit that is shot down is seen to end. Core decides that it is dead, as before; what is tested here is the picture: the fall of a
// walker (Core Motion.fall, sink), the pieces of a wreck in flight and on the ground (Motion.tumble), the parts of a model a piece shows (Gfx), and the scenes with the page's own functions (js/app.js).
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,near}=flight,M=C.Motion,DEG=180/Math.PI,app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const plain=v=>JSON.parse(JSON.stringify(v)),made=()=>{const w=smallWalker(C);settled(C,w.s);return w;},corners=b=>Array.from({length:8},(_,k)=>[b[k&1?3:0],b[k&2?4:1],b[k&4?5:2]]);

// 2026-12-25 (user「破壊され方により倒れ方も変わるように。これは前足が破壊された場合、実際に重力でシミュレーションして倒せない？」): the test of the fall that was written down in advance (one end, then the other, flat on its belly) gave way to these.
const fallOf=(w,g,hurt,speed=0,seed=3)=>{const k=M.walker(g.rig),box=G.bodyBox(g),keel=G.bodyKeel(g);return {k,box,f:M.fall(k,{links:M.place(g.rig,[],[]),box,keel:keel.points,boxes:g.links.map(l=>l.box),areas:keel.areas,hurt,seed,speed})};};
// The energy of all its bodies in motion and height, by its weight and height at the start.
const energyOf=(f,k)=>f.bodies.reduce((a,b,i)=>{const v=f.sim.v.slice(i*3,i*3+3);return a+b.m*(9.8*(f.sim.x[i*3+1]-k.c[1])+(v[0]**2+v[1]**2+v[2]**2)/2);},0)/(f.M*9.8*k.h);
test('a walker falls by gravity alone, and by what was shot away: over its fore legs on its head, back on its hind legs, over the side, or down where it stands',()=>{
 const w=made(),g=G.fleetGeometry(w.s),rig=g.rig,x=rig.legs.map(l=>l.foot.c[0]),mid=(Math.min(...x)+Math.max(...x))/2,all=rig.legs.map((_,i)=>i),fore=all.filter(i=>x[i]>mid),hind=all.filter(i=>x[i]<mid),port=all.filter(i=>rig.legs[i].side<0);assert.deepEqual([fore.length,hind.length,port.length],[2,2,2]);
 near(G.bodyBox(g),[0,4,-1.5,8,6.4,1.5],.01,'the body that no joint and no mount moves');const keel=G.bodyKeel(g);near([Math.min(...keel.points.map(p=>p[1]))],[4],.01);assert.equal(keel.areas.length,rig.links.length+1);assert.ok(keel.areas.every(v=>v>=0)&&keel.areas[rig.links.length]>30,'the plating of the body: '+keel.areas[rig.links.length]);
 const run=(hurt,speed)=>{const {k,f}=fallOf(w,g,hurt,speed),from=energyOf(f,k);let most=from,gap=0,deep=0,blow=0,at=0,roll=0,pitch=0;const first=f.body.t.slice();for(let i=0;i<60*8&&f.rest<.6;i++){M.sink(f,1/60);if(f.slam>blow){blow=f.slam;at=f.t;}most=Math.max(most,energyOf(f,k));
   for(const j of f.joints){const e=q=>{const R=Array.from(f.sim.R.slice(q*9,q*9+9));return R;},a=C.add(Array.from(f.sim.x.slice(j.A*3,j.A*3+3)),M.ap(e(j.A),j.ra)),b=C.add(Array.from(f.sim.x.slice(j.B*3,j.B*3+3)),M.ap(e(j.B),j.rb));gap=Math.max(gap,C.len(C.sub(a,b)));}
   for(const p of keel.points)deep=Math.min(deep,M.at(f.body,p)[1]-k.c[1]);if(Math.abs(f.pitch)>Math.abs(pitch))pitch=f.pitch;const r=Math.atan2(f.body.R[5],f.body.R[4]);if(Math.abs(r)>Math.abs(roll))roll=r;}
  // Nothing drives it but its weight and the way it had on; it hangs together; it stays above the ground but for the dent it makes; it comes to lie still.
  assert.ok(most<from+.03+(speed||0)**2/9.8/k.h,`no energy out of nowhere: ${from} → ${most}`);assert.ok(gap<.03*k.h,'its joints hold together: '+gap);assert.ok(deep>-.2*k.h,'not into the ground: '+deep);assert.ok(f.rest>=.6&&f.t<8,'it lies still after '+f.t);assert.ok(f.links.every(l=>l.R.every(Number.isFinite)&&l.t.every(Number.isFinite)));
  return {f,k,pitch:pitch*DEG,roll:roll*DEG,blow,at,moved:M.at(f.body,[4,5,0])[0]-4,high:M.at(f.body,[4,5.2,0])[1]};};
 const a=run({legs:fore});assert.ok(a.pitch<-15&&Math.abs(a.roll)<25,`nose down ${a.pitch}°`);assert.ok(a.at>.4&&a.at<2.5&&a.blow>2&&a.blow<15,`a blow of ${a.blow} m/s after ${a.at} s`);
 const b=run({legs:hind});assert.ok(b.pitch>15,`back on its stern ${b.pitch}°`);
 const c=run({legs:port});assert.ok(c.roll*Math.sign(1)!==0&&Math.abs(c.roll)>12,`over the side ${c.roll}°`);const d=run({legs:all.filter(i=>!port.includes(i))});assert.ok(Math.sign(d.roll)===-Math.sign(c.roll),'and over the other: '+d.roll);
 const e=run({legs:[],power:false});assert.ok(e.high<4.2,'without power it sinks down: '+e.high);
 // One that was walking goes further before it lies still.
 const run2=run({legs:fore},6);assert.ok(run2.moved>a.moved+1,`${a.moved} m, at 6 m/s ${run2.moved} m`);
 assert.deepEqual(plain(run({legs:fore}).f.links),plain(a.f.links),'the same fall every time: no chance but the seed');
});

test('a piece of a wreck flies on in space, falls under a planet, strikes the ground, tumbles and comes to lie on it',()=>{
 const piece=o=>({pos:[0,20,0],vel:[6,0,0],rot:[1,0,0,0,1,0,0,0,1],wv:[0,0,0],e:[3,1,.5],...o}),up={n:[0,1,0],d:0},g=[0,-9.8,0];
 let q=piece({wv:[.4,.2,-.3]});for(let i=0;i<600;i++)assert.equal(M.tumble(q,1/60,[0,0,0]),0);near(q.pos,[60,20,0],1e-6,'nothing pulls it: straight on');near(q.wv,[.4,.2,-.3],1e-12);
 q=piece();for(let i=0;i<60;i++)M.tumble(q,1/60,g);near([q.vel[1]],[-9.8],1e-9,'one second of fall');near([q.pos[1]],[20-4.9],.07);
 for(const [vel,wv] of [[[6,0,0],[0,0,0]],[[15,8,-4],[2,-1,3]],[[0,-30,0],[0,4,0]]]){q=piece({vel,wv});let hard=0,first=0,most=0;const energy=()=>9.8*q.pos[1]+C.dot(q.vel,q.vel)/2;let e0=energy();
  for(let i=0;i<60*20&&!q.still;i++){const b=M.tumble(q,1/60,g,up);if(b>0&&!first)first=b;hard=Math.max(hard,b);const y=Math.min(...corners([-3,-1,-.5,3,1,.5]).map(c=>q.pos[1]+M.ap(q.rot,c)[1]));most=Math.min(most,y);}
  assert.equal(q.still,true,'it comes to rest');assert.ok(most>-.6,'and does not go into the ground: '+most);assert.ok(energy()<e0,'with less than it had');assert.ok(first>15&&hard<45,`${first} … ${hard} m/s`);
  // It lies on one of its faces.
  const side=[0,3,6].map(i=>Math.abs(q.rot[i+1]));assert.ok(Math.max(...side)>.98,'on a face: '+side);assert.ok(Math.min(Math.abs(q.pos[1]-3),Math.abs(q.pos[1]-1),Math.abs(q.pos[1]-.5))<.12,'at the height of that face: '+q.pos[1]);
  const at=[...q.pos];M.tumble(q,1/60,g,up);near(q.pos,at,0);}
});

test('a piece shows only the links that go with it, and flames stand on the skin of the model where its links are now',()=>{
 const w=made(),g=G.fleetGeometry(w.s),all=G.linkSet(g,g.links.map(()=>M.REST),{rot:[1,0,0,0,1,0,0,0,1],off:[0,0,0],center:g.center}),part=G.linkSet(g,g.links.map(()=>M.REST),{rot:[1,0,0,0,1,0,0,0,1],off:[0,0,0],center:g.center},[-1]);
 assert.equal(all.only,undefined);assert.deepEqual([...part.only],[-1]);const skin=G.skinPoints(g),box=G.bodyBox(g),inside=(p,b)=>p.every((v,i)=>v>=b[i]-1e-3&&v<=b[i+3]+1e-3);assert.ok(skin.length>200&&skin.length<=400);
 for(const s of skin)assert.ok(s.i<0?inside(s.p,box):inside(s.p,g.links[s.i].box),JSON.stringify(s));assert.ok(new Set(skin.map(s=>s.i)).size>8,'body, legs and head');assert.equal(G.skinPoints(g),skin,'worked out once');
});

// ---- the scenes, with the page's own functions ----
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)+'\n';};
flight.run(`const sndPick=(...n)=>n[0],shotSoon=nothing,unitFoilDeployments=()=>({}),spaceSurfaceTurrets=()=>[],spaceMountPose=()=>null,spaceRotU=(E,u)=>u.R,spaceWorld=u=>u.at,spaceVel=u=>u.velocity||[0,0,0],requestIdle=nothing;view.fleetCache=new Map();fleet.assets=new Map();view.setPuffs=(n,l)=>{view.puffList=l;};
${cut('function trialExplosion(','const spaceAtt=')}${cut('const fireAnchorCache','\n')}${cut('function fireAnchors(','// ---------- v21 superweapons in the 3D battle ----------')}`);
const {trial,call,view,sounds,RADIUS}=flight,high=p=>C.len(p)-RADIUS,I9=[1,0,0,0,1,0,0,0,1];
// One frame of what the page does with the dying and their wrecks.
const frame=dt=>{flight.x.dt=dt;flight.run('trialFxStep(dt);trialWrecksStep(dt);deathStep(dt);trialPuffStep(dt);fxGreatStep(dt);fxHitStep(dt);fxWoundsQ(dt);spaceDeaths();');},frames=(s,each)=>{for(let i=0;i<Math.round(s*60);i++){frame(1/60);each?.(i/60);}};
// A battle on the ground of the trial (or up in space) with one other unit of the design, about to be lost.
async function stage(s,{len,space=0,p={},...unit}={}){
 const t=await flight.start(s),geometry=G.fleetGeometry(s,{trial:true}),b=geometry.bounds;flight.x.asset={key:'other',geometry};flight.run(`fleet.assets.set('other',asset);view.fleetCache.set('other',asset.geometry);view.fleetCache.set(trial.asset.key,trial.asset.geometry);`);
 if(space){t.ground=false;t.P=[0,RADIUS+space,0];}sounds.length=t.fx.length=0;Object.assign(t,{dying:[],wrecks:[],puffs:[]});
 const u={id:'u1',key:'other',name:'標的',p:{len:len||b[3]-b[0],...p},dead:false,fate:null,secLost:[],velocity:[0,0,0],R:I9,at:C.add(t.P,[150,space?0:geometry.center[1]-(high(t.P)),0]),...unit};
 t.battle={E:I9,started:true,deadSeen:new Set(),b:{units:[u]},me:null};return {t,u,geometry};
}

test('a walking target shot down on the ground: its fall, the blow, then the blast and its legs, its head and its body as parts that come to lie there',async()=>{
 const w=made(),{t,u}=await stage(w.s);frames(.1);assert.deepEqual([t.dying.length,t.wrecks.length],[0,0],'nothing happens to one that lives');u.dead=true;u.fate='hull';u.secLost=[4];frame(1/60);
 assert.equal(t.dying.length,1);const s=t.dying[0];assert.equal(s.kind,'walker');assert.deepEqual([...new Set(s.fall.joints.filter(j=>j.broken).map(j=>j.leg))].map(i=>s.rig.legs[i].foot.c[0]>4),[true,true],'the two fore legs, under the section that was lost, are gone');
 const drawn=plain(call('deathDraw'))[0];assert.deepEqual([drawn.key,drawn.dead,drawn.links.length],['other',false,s.rig.links.length],'it is drawn as it falls, whole');
 let burst=null,at=0;frames(8,now=>{if(!burst&&t.wrecks.length){burst=[...t.wrecks];at=now;}});assert.ok(at>1.5&&at<5,`it blows up after ${at} s`);assert.ok(sounds.some(q=>q.name==='walker_step'),'the blow is heard');assert.ok(sounds.some(q=>q.name==='explosion_large'));
 // Four legs and the head with the guns on it by themselves, and the body in its own parts. 2026-12-25 (user「輪切りでは無くパーツごとに分裂」): it was 7 wrecks, the body cut in two.
 const only=plain(burst.filter(q=>q.only).map(q=>[...q.only].sort((a,b)=>a-b))),body=burst.filter(q=>q.piece);assert.equal(only.length,5);assert.equal(only.length+body.length,burst.length);assert.ok(body.length>=2&&body.length<=18,'parts of the body: '+body.length);assert.equal(new Set(body.map(q=>q.piece.i)).size,body.length);const rest=only.flat().sort((a,b)=>a-b);assert.deepEqual(rest,Array.from({length:s.rig.links.length},(_,i)=>i),'every link goes with one part');
 frames(20);for(const q of t.wrecks){assert.equal(q.still,true,'it lies still');assert.ok(high(q.pos)>0&&high(q.pos)<3,'on the ground: '+high(q.pos));}assert.ok(t.puffs.some(q=>q.k>.1&&q.heat<1),'they smoke');
 call('trialPuffSet');assert.ok(view.puffList.length>0&&view.puffList.every((q,i,l)=>!i||l[i-1].d>=q.d),'drawn from the farthest to the nearest');
 // At last they are gone, and nothing of them is left to draw.
 frames(80);assert.equal(t.wrecks.length,0);frames(9);assert.equal(t.puffs.length,0);flight.stop();assert.deepEqual([t.dying.length,t.wrecks.length,t.puffs.length],[0,0,0]);
});

test('a small craft goes in its own parts, at once when two sections are gone, spinning on fire when it is one; there is no smoke in space',async()=>{
 const w=made();for(const [lost,least,most] of [[[1,3],0,.2],[[4],.45,2.3]]){const {t,u}=await stage(w.s,{space:9e5,p:{len:9}});u.dead=true;u.fate='hull';u.secLost=lost;frame(1/60);const s=t.dying[0];assert.equal(s.kind,'craft');const R=[...s.R];let at=null;frames(3,now=>{if(at===null&&t.wrecks.length)at=now;if(at===null&&now>.2)assert.ok(C.dot(R.slice(3,6),s.R.slice(3,6))<.99,'it rolls');});
  assert.ok(at>=least&&at<=most,`${lost}: ${at} s`);assert.ok(t.wrecks.length>=3&&t.wrecks.every(q=>(q.piece||q.only)&&!q.still),'2026-12-25 it was four boxes cut out of it: '+t.wrecks.length);assert.ok(t.puffs.every(q=>q.k===0),'fire only');const P=t.wrecks.map(q=>[...q.pos]);frames(1);assert.ok(t.wrecks.every((q,i)=>C.len(C.sub(q.pos,P[i]))>1),'they fly apart');flight.stop();}
});

test('a ship burns along its length before it parts; one that falls out of the sky stays whole; one that is scuttled goes at once',async()=>{
 const w=made();let {t,u}=await stage(w.s,{len:600,space:9e5});u.dead=true;u.fate='hull';u.secLost=[1,2]/* 2026-12-28 two sections: the end in which it bursts (one alone, over a planet: it goes down whole) */;frame(1/60);const s=t.dying[0];assert.equal(s.kind,'ship');assert.ok(s.T>2.6&&s.T<4.7,s.T);/* 2026-12-28 half as long again (1.8 to 3.2 before), so that it is seen to give way */let n=0,last=0,lit=0,most0=0;frames(s.T-.2,()=>{if(t.fx.length>last)n++;last=t.fx.length;const b=call('fxBlastLight');if(b)lit++;most0=Math.max(most0,t.blasts.length);assert.ok(plain(call('deathDraw')).every(q=>!(q.flash>0)),'no blast lifts the whole hull toward white');});assert.ok(n>10,`${n} blasts on the way`);
 // 2026-12-25 (user「一瞬影が飛んでない？」): each of them lights what is near it instead.
 assert.ok(lit>10,`${lit} pictures lit by a blast`);assert.ok(most0<=6,'few lights at once: '+most0);
 // 2026-12-25 (user「輪切りでは無くパーツごとに分裂や巨大な爆発」): parts of it leave it while it burns, the rest is drawn in its pieces with the tears glowing; at the end what is left parts, every piece once.
 const plan=u.key&&flight.x.asset.geometry._break,own=plan.pieces.filter(Boolean).length,limbs=[...new Set(w.s&&flight.x.asset.geometry.wreck.out)].sort((a,b)=>a-b),hung=()=>plain(t.wrecks.filter(q=>q.only).flatMap(q=>q.only).sort((a,b)=>a-b)),before=t.wrecks.map(q=>q.piece.i);assert.ok(before.length>0&&before.length<own,`${before.length} of ${own} gone before the end`);const left=plain(call('deathDraw')).filter(q=>q.piece);assert.equal(left.length,own-before.length);/* the high-effort review of 2026-12-25: legs and head were not drawn from here on */assert.deepEqual(plain(call('deathDraw')).filter(q=>!q.piece).map(q=>[...q.only].sort((a,b)=>a-b)),[plain(limbs)]);assert.equal(limbs.length,flight.x.asset.geometry.links.length);assert.ok(left.every(q=>q.piece.heat>0&&!before.includes(q.piece.i)));assert.equal(t.shocks.length,0);
 let most=0;frames(.5,()=>{most=Math.max(most,t.booms.length);});assert.equal(t.dying.length,0);assert.deepEqual(hung(),plain(limbs),'what hung on it by joints goes too, each once');assert.deepEqual(plain(t.wrecks.filter(q=>q.piece?.B===plan).map(q=>q.piece.i).sort((a,b)=>a-b)),plain(plan.pieces.map((q,i)=>q?i:-1).filter(i=>i>=0)));assert.ok(t.wrecks.every(q=>q.lo===undefined),'no slices');
 assert.ok(t.shocks.some(q=>q.kind===1)&&t.shocks.some(q=>q.kind===2),'a shell and a ring of light run out');assert.ok(most>2,'more blasts follow: '+most);assert.ok(call('fxBlastLight').r>0,'and it lights what is about it');frames(12);assert.deepEqual([t.shocks.length,t.booms.length,call('fxBlastLight')],[0,0,null],'and all of it is over');flight.stop();
 ({t,u}=await stage(w.s,{len:600,space:9e5}));u.dead=true;u.fate='fall';frame(1/60);assert.deepEqual([t.dying.length,t.wrecks.length],[0,1]);const q=t.wrecks[0];assert.equal(q.links.length,flight.x.asset.geometry.links.length,'with its legs as they stood');const from=high(q.pos);assert.deepEqual([q.piece,q.only],[undefined,undefined],'whole');frames(10);assert.ok(from-high(q.pos)>300,'and falls: '+(from-high(q.pos)));flight.stop();
 ({t,u}=await stage(w.s,{len:600,space:9e5}));u.dead=true;u.fate='scuttle';u.secLost=[2];frame(1/60);assert.equal(t.dying.length,0);assert.ok(t.wrecks.length>=2);assert.deepEqual(plain(t.wrecks.filter(q=>q.only).flatMap(q=>q.only).sort((a,b)=>a-b)),plain(flight.x.asset.geometry.links.map((_,i)=>i)),'none of its links is lost');flight.stop();
 // A small craft of the same build, in space and with its plan ready or not: every link is there before and after.
 for(const slow of [false,true]){({t,u}=await stage(w.s,{space:9e5}));u.p.len=9;const g=flight.x.asset.geometry,all=plain(g.links.map((_,i)=>i));let clock=0;if(slow){g._break=g._breaking=null;flight.x.performance.now=()=>clock+=50;}
  try{u.dead=true;u.fate='hull';u.secLost=[2,3];for(let i=0;i<30&&!t.wrecks.length;i++)frame(1/60);if(slow&&t.wrecks[0].wait){assert.deepEqual([t.wrecks.length,t.wrecks[0].only,t.wrecks[0].links.length],[1,undefined,all.length]);for(let i=0;i<4000&&t.wrecks[0].wait;i++)flight.run('wreckReady()');}
   assert.deepEqual(plain(t.wrecks.filter(q=>q.only).flatMap(q=>q.only).sort((a,b)=>a-b)),all);assert.ok(t.wrecks.some(q=>q.piece));}finally{flight.x.performance.now=()=>0;}flight.stop();}
});

test('what a design comes apart into: every triangle belongs to one piece at every point of it, each part of the design to the same one; the plan is made once',()=>{
 const w=made(),g=G.fleetGeometry(w.s,{trial:true}),plate=C.newShip({L:900,W:320,H:140,prof:'wedge'},'艦','cruiser'),ship=G.fleetGeometry(plate);
 for(const a of [g,ship]){const q=G.wreckParts(a),B=G.breakUp(a,q),K=q.seeds.length;assert.ok(B.pieces.filter(Boolean).length>=2,'more than one: '+B.pieces.length);assert.equal(B.pieces.length,q.count);
  let points=0;for(const [name,l] of Object.entries(B.lists)){const geo=a.meshes[name].geo,key=(i,j,k)=>i+','+j+','+k,by=new Map(),out=new Set(q.out.flatMap(i=>(a.links[i].spans[name]||[]).flatMap(([s,n])=>Array.from({length:n/3},(_,t)=>s/3+t))));
   l.runs.forEach((r,p)=>{for(const [s,n,torn] of [[r[0],r[1],false],[r[2],r[3],true]])for(let i=s;i<s+n;i+=3){const k=key(l.idx[i],l.idx[i+1],l.idx[i+2]);if(!by.has(k))by.set(k,[]);by.get(k).push({p,torn});}});
   const seen=new Map();for(let t=0;t<geo.ni/3;t++){const I=[geo.idx[t*3],geo.idx[t*3+1],geo.idx[t*3+2]],k=key(...I),rows=by.get(k)||[];if(out.has(t))continue;seen.set(k,(seen.get(k)||0)+1);assert.ok(rows.length>0,`${name} ${t} is in no piece`);if(rows.some(r=>!r.torn)){assert.equal(new Set(rows.map(r=>r.p)).size,1,`${name} ${t}`);continue;}
    // A torn one: where the tear does not wander, the cell a point lies in is among those it is drawn with.
    for(const [u,v] of [[.33,.33],[.02,.02],[.96,.02],[.02,.96],[.5,.48],[.1,.6]]){const P=[0,1,2].map(i=>geo.pos[I[0]*3+i]*(1-u-v)+geo.pos[I[1]*3+i]*u+geo.pos[I[2]*3+i]*v),at=B.cellOf(P).i;assert.ok(at<K&&rows.some(r=>r.p===at),`${name} ${t}: cell ${at} of ${rows.map(r=>r.p)}`);assert.equal(Array.from({length:K},(_,i)=>B.has(i,...P)).filter(Boolean).length,1);points++;}}}
  assert.ok(points>0||!K,'great structures are torn');}
 // Once for a design, a little at a time while there is time for it.
 flight.x.g=ship;flight.run('g._break=null;globalThis.one=wreckPlan(g);globalThis.two=wreckPlan(g);');assert.ok(flight.run('one&&one===two'));
});

// Regression review of 2026-12-25: a hull lost before its plan was worked out held the picture up until it was, up to two seconds for a great one.
test('a hull lost before the plan of its break is ready goes on whole and comes apart from where it has got to; no picture waits for the plan, and one too far away to be seen stays whole until somebody is near',async()=>{
 const w=made(),{t,u,geometry:g}=await stage(w.s,{len:600,space:9e5,velocity:[30,0,0]});g._break=g._breaking=null;let clock=0;flight.x.performance.now=()=>clock+=50;/* every look at the clock finds the time up: one small part of the work in a picture */try{
 u.dead=true;u.fate='scuttle';u.secLost=[2];frame(1/60);assert.deepEqual([t.wrecks.length,!!t.wrecks[0].wait,!!g._break],[1,true,false],'whole, and waiting');assert.deepEqual(plain(call('spaceWreckDraw'))[0].piece,undefined);const at=[...t.wrecks[0].pos];
 let n=0;for(;n<4000&&!g._break;n++){frame(1/60);flight.run('wreckReady()');}assert.ok(n>=2&&g._break,`worked out in ${n} pictures`);const all=g._break.pieces.filter(Boolean),mid=C.mul(t.wrecks.reduce((a,q)=>C.add(a,q.pos),[0,0,0]),1/t.wrecks.length);
 assert.equal(t.wrecks.filter(q=>q.piece).length,all.length);assert.ok(t.wrecks.every(q=>(q.piece||q.only)&&!q.wait));assert.ok(Math.abs(mid[0]-at[0]-30*n/60)<12,`from where the hull was by then: ${mid[0]-at[0]} m on`);flight.stop();
 // Too far away to be seen: it stays whole, until somebody comes near.
 const far=await stage(w.s,{len:20,space:9e5,at:[0,0,0]});far.u.at=C.add(far.t.P,[0,0,9e4]);far.geometry._break=far.geometry._breaking=null;far.u.dead=true;far.u.fate='scuttle';frame(1/60);for(let i=0;i<50;i++)flight.run('wreckReady()');
 assert.deepEqual([far.t.wrecks.length,!!far.t.wrecks[0].wait],[1,true]);far.t.P=C.add(far.t.P,[0,0,8e4]);for(let i=0;i<50;i++)flight.run('wreckReady()');assert.ok(far.t.wrecks.length>1&&far.t.wrecks.every(q=>!q.wait));flight.stop();}finally{flight.x.performance.now=()=>0;}
});

test('a hull that waits for its plan comes apart after the battle is over too; a plan that fails leaves it whole and does not stop the picture',async()=>{
 const w=made(),{t,u,geometry:g}=await stage(w.s,{len:600,space:9e5}),error=console.error;let clock=0;flight.x.performance.now=()=>clock+=50;try{
  g._break=g._breaking=null;u.dead=true;u.fate='scuttle';frame(1/60);assert.ok(t.wrecks[0].wait);t.battle=null;for(let i=0;i<4000&&t.wrecks[0]?.wait;i++)flight.run('wreckReady()');assert.ok(t.wrecks.length>1);flight.stop();
  const two=await stage(w.s,{len:600,space:9e5}),h=two.geometry;let n=0;h._break=null;two.u.dead=true;two.u.fate='scuttle';frame(1/60);assert.ok(two.t.wrecks[0].wait);h._breaking={next(){n++;throw RangeError('Array buffer allocation failed');}};console.error=()=>{};
  for(let i=0;i<50;i++)flight.run('wreckReady()');assert.deepEqual([n,two.t.wrecks.length,!!two.t.wrecks[0].wait,h.wreck.count],[1,1,false,0]);flight.stop();}finally{console.error=error;flight.x.performance.now=()=>0;}
});

test('a design whose parts cannot be told apart stays whole; the end of a flight clears the shocks, and gives back what the graphics card held for the breaks',async()=>{
 const w=made(),{t,u,geometry:g}=await stage(w.s,{len:600,space:9e5}),error=console.error;g._break=g._breaking=g.wreck=null;g.parts={get bad(){throw Error('no parts');}};console.error=()=>{};try{u.dead=true;u.fate='scuttle';frame(1/60);}finally{console.error=error;}
 assert.deepEqual([t.wrecks.length,g.wreck.count],[1,0]);frames(.3);flight.run('wreckReady()');assert.equal(t.wrecks.length,1);assert.ok(!t.wrecks[0].wait);
 // Every break drawn is given back once: the ones nothing is drawn from any more when another is ready, the rest at the end.
 const gone=[],one={},two={};view.breaks=new Map([[one,1],[two,1]]);view.dropBreak=B=>{view.breaks.delete(B);gone.push(B);};t.wrecks.push({piece:{B:two,i:0}});flight.run('wreckSweep()');assert.deepEqual([gone.length,gone[0]===one],[1,true]);t.wrecks.length=0;
 const sent=[];view.setShocks=(n,l)=>sent.push([n,l.length]);t.shocks=[{}];t.shocksOn=true;t.hitQuota={n:0};t.puffCut=.2;flight.stop();assert.deepEqual(gone.length,2);assert.deepEqual(sent.slice(-2),[['trialShocks',0],['trialFlashes',0]]);
 assert.deepEqual([t.shocksOn,t.hitQuota,t.puffCut,t.shocks.length],[false,null,1,0]);delete view.setShocks;delete view.breaks;delete view.dropBreak;
});

test('the engine works out what a design comes apart into, off the page, and its answer can be handed over',async()=>{
 const vm=require('node:vm'),x=vm.createContext({console,performance,setTimeout,clearTimeout,structuredClone});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
 const source=fs.readFileSync(path.join(root,'js/engine.js'),'utf8');vm.runInContext(source.slice(0,source.indexOf('/* Interface-side connection')),x,{filename:'js/engine.js'});const engine=vm.runInContext('YardEngine',x),out=[],scope={postMessage:(m,o)=>out.push(m)};engine.listenWorker(scope);
 scope.onmessage({data:{type:'fleet',id:1,design:plain(C.serialize(made().s)),trial:true}});for(let i=0;i<600&&!out.some(m=>m.id===1);i++)await new Promise(r=>setTimeout(r,50));const m=out.find(m=>m.id===1),g=m.geometry;assert.ok(g,JSON.stringify(m).slice(0,300));
 assert.ok(g.wreck?.count>1,'its parts are told apart');assert.equal(g.parts,undefined,'what they were told apart by stays with the engine');assert.deepEqual(plain(structuredClone(g.wreck)),plain(g.wreck));assert.equal(plain(g.wreck).count,G.wreckParts(G.fleetGeometry(made().s,{trial:true})).count,'as the page does when it has to do it itself');
});

test('a hit is a blast where it struck, as great as the shot, thrown out from the skin; hits beyond the count are one flash; the smoke of the dying keeps its place',async()=>{
 const w=made(),{t}=await stage(w.s,{space:9e5}),at=C.add(t.P,[60,0,0]),hit=o=>{t.fx.length=t.puffs.length=0;t.hitQuota=null;flight.x.o={pos:at,n:[-1,0,0],way:[1,0,0],L:900,look:'hull',...o};flight.run('fxHit(o)');return {fx:t.fx.length,puffs:t.puffs.length,size:Math.max(...t.fx.map(q=>q.size))};};
 assert.ok(hit({E:1e-7}).size<4);const big=hit({E:200});assert.ok(big.size>50&&big.size<500);assert.ok(big.puffs>=4&&big.fx>10);assert.ok(t.puffs.every(q=>C.dot(q.vel,[-1,0,0])>0),'fire goes out, not into the hull');assert.equal(hit({E:200,look:'shield'}).puffs,0,'nothing burns on a field');assert.ok(hit({E:200,war:true}).size>big.size);
 // 400 at once: no more than the limit in full, and what a dying unit smokes stays.
 t.fx.length=0;t.hitQuota=null;t.puffs=Array.from({length:300},()=>({pos:[...at],vel:[0,0,0],r0:1,r1:2,max:9,life:9,seed:.5}));flight.run('for(let i=0;i<400;i++)fxHit(o)');assert.equal(t.puffs.filter(q=>!q.hit).length,300);assert.ok(t.puffs.length<=480&&t.fx.length<2500,`${t.puffs.length} ${t.fx.length}`);flight.stop();
});

test('the flown unit is seen to end like any other, and the result waits for it',async()=>{
 const w=made(),t=await flight.start(w.s);flight.run(`view.fleetCache.set(trial.asset.key,trial.asset.geometry);`);Object.assign(t,{dying:[],wrecks:[],puffs:[]});const me={id:'me',manual:true,key:t.asset.key,name:'自車',p:{...t.p},dead:true,fate:'hull',secLost:[3],velocity:[0,0,0]};t.battle={E:I9,started:true,deadSeen:new Set(),b:{units:[me]},me};
 frame(1/60);assert.equal(t.dying.length,1);assert.equal(t.dying[0].own,true);assert.equal(t.dying[0].kind,'walker');near(t.dying[0].pos,t.P,.5);
 let shown=0;const waits=[];flight.x.waits=waits;flight.x.show=()=>shown++;flight.run(`{const setTimeout=(f,ms)=>waits.push(f),spaceShowResult=show;${cut('function spaceResultSoon(','\n')}globalThis.soon=spaceResultSoon;}`);flight.run('soon()');assert.deepEqual([shown,waits.length],[0,1]);frames(7);assert.equal(t.dying.length,0);flight.run('soon()');assert.equal(shown,1);t.battle=null;flight.stop();
});

test('no more than ten scenes at once: the others part at once, as every unit did before',async()=>{
 const w=made(),{t,u}=await stage(w.s,{len:600,space:9e5}),more=Array.from({length:14},(_,i)=>({...u,id:'v'+i,at:C.add(u.at,[0,0,700*i]),dead:true,fate:'hull',secLost:[2]}));t.battle.b.units=more;frame(1/60);assert.equal(t.dying.length,10);assert.ok(t.wrecks.length>=8);assert.ok(t.puffs.length<=480,'and no more puffs than a phone can draw: '+t.puffs.length);flight.stop();
});

test('a scene does not outlive its flight: a restart clears it, and a lost craft\'s end stays where the craft was when its pilot is back in the ship',async()=>{
 const w=made();let {t,u}=await stage(w.s);u.dead=true;u.fate='hull';u.secLost=[4];frame(1/60);frames(.5);assert.ok(t.dying.length===1&&t.puffs.length>0);flight.run('trialReset()');assert.deepEqual([t.dying.length,t.puffs.length,t.wrecks.length],[0,0,0]);flight.stop();assert.equal(view.puffList.length,0,'nothing left for the renderer either');
 ({t}=await stage(w.s,{space:9e5}));const me={id:'me',manual:true,key:t.asset.key,name:'自機',p:{...t.p,len:9},dead:true,fate:'hull',secLost:[4],velocity:[0,0,0]};t.battle.b.units=[me];t.battle.me=me;frame(1/60);const s=t.dying[0],at=[...s.pos];
 t.P=C.add(t.P,[3,0,0]);frame(1/60);near(s.pos,t.P,1e-6,'with the craft while it is flown');me.manual=false;t.battle.me={id:'ship',manual:true};t.P=C.add(t.P,[5000,0,0]);frames(.1);assert.ok(C.len(C.sub(s.pos,at))<30,'it stays with the craft: '+C.len(C.sub(s.pos,at)));flight.stop();
});

test('a vehicle without legs hit under way runs on, slowing, and does not hang in the air',async()=>{
 const s=C.newShip({L:20,W:8,H:7,prof:'box'},'車','fighter');const {t,u}=await stage(made().s,{velocity:[40,0,0]}),geometry=G.fleetGeometry(s,{trial:true}),b=geometry.bounds;flight.x.asset={key:'other',geometry};flight.run(`fleet.assets.set('other',asset);view.fleetCache.set('other',asset.geometry);`);const rest=geometry.center[1]-b[1];u.at=C.add(C.mul(C.norm(u.at),RADIUS+rest+8),[0,0,0]);u.dead=true;u.fate='hull';u.secLost=[4];frame(1/60);const d=t.dying[0];assert.equal(d.kind,'vehicle');d.T=6;
 const from=[...d.pos];frames(.5);assert.ok(d.pos[0]-from[0]>14,'it goes on: '+(d.pos[0]-from[0]));const fast=C.len(d.vel);frames(3);near([high(d.pos)],[rest],.06,'down on the ground');assert.ok(C.len(d.vel)<fast*.3,'and nearly stopped: '+C.len(d.vel));flight.stop();
});

test('a body far smaller than what it carries comes down without being thrown about, at any length of step',()=>{
 const w=made(),g=G.fleetGeometry(w.s),k=M.walker(g.rig),keel=G.bodyKeel(g);
 for(const box of [[3.5,4.8,-.5,4.5,5.6,.5],[4,5,0,4,5,0]])for(const dt of [1/144,1/60,.05,.5]){const f=M.fall(k,{links:M.place(g.rig,[],[]),box,boxes:g.links.map(l=>l.box),areas:keel.areas,hurt:{legs:[0,1]},seed:3}),y0=f.sim.x[1];let up=-1e9,fast=0;for(let t=0;t<6;t+=dt){M.sink(f,dt);up=Math.max(up,f.sim.x[1]-y0);fast=Math.max(fast,Math.abs(f.sim.v[1]));}
  assert.ok(Number.isFinite(f.sim.x[1])&&Number.isFinite(f.pitch),'a number');assert.ok(up<.6&&fast<14,`rises ${up} m, ${fast} m/s at dt ${dt}`);}
});

test('where a walker was struck says which legs are gone: the leg the shots went to, else those under the section that was lost, on the side it was struck from',async()=>{
 const w=made(),{t,u,geometry:g}=await stage(w.s),x=g.rig.legs.map(l=>l.foot.c[0]);t.battle.extra=new Map();t.battle.b.time=100;const gone=(hits,o={})=>{flight.x.u=u;flight.run('hitMarks.delete(u);');t.battle.extra.set('u1',{hits});flight.run('spaceMarks();');flight.x.s={u,p:u.p,a:g,g,lost:o.lost||[],boom:!!o.boom,rig:g.rig};return plain(flight.run('deathHurt(s,C.Motion.walker(s.rig))'));};
 const at=(p,e=5,d)=>({point:C.sub(p,g.center),energy:e,direct:0,dir:d}),knee=i=>g.rig.legs[i].P[1],fore=[0,1,2,3].filter(i=>x[i]>4),hind=[0,1,2,3].filter(i=>x[i]<4);
 for(const i of [0,1,2,3])assert.deepEqual(gone([at(knee(i)),at(knee(i))],{lost:[4]}).legs,[i],'the leg that was struck, '+i);
 assert.deepEqual(gone([],{lost:[4]}).legs,fore);assert.deepEqual(gone([],{lost:[0]}).legs,hind);assert.equal(gone([],{lost:[2]}).power,false,'the middle of the body carries the power');assert.equal(gone([],{boom:true,lost:[4]}).power,false);
 // From one side: the legs on that side.
 const side=gone([at([4,5.2,1.5]),at([4,5.2,1.5])],{lost:[2]});assert.deepEqual(side.legs.map(i=>g.rig.legs[i].side),[1,1]);near(gone([at(knee(0),5,[-1,0,0])]).kick,[-1,0,0],1e-9,'the way the shot went');
 // A hit the shield took leaves no mark.
 u.shield=5;assert.deepEqual(gone([at(knee(0))],{lost:[0]}).legs,hind);u.shield=0;flight.stop();
});

test('a patrol\'s fight is not cleared away while a ship still burns',()=>{
 const step=app.split('\n').find(l=>/B\.patrolEnd != null && \(B\.patrolEnd -= dt\) <= 0/.test(l)),x={trial:{dying:[{}]},B:{patrolEnd:.1},dt:.2,n:0};require('node:vm').createContext(x);require('node:vm').runInContext(`function patrolBattleDissolve(){n++;}function go(){${step}\n}`.replace(/\}\s*$/,'}'),x);
 require('node:vm').runInContext('go()',x);assert.equal(x.n,0);x.trial.dying=[];require('node:vm').runInContext('go()',x);assert.equal(x.n,1);
});
// 2026-12-26 (user, from the filming: with craft shot down and small blasts all about, the great fireball of a ship was gone from one picture to the next. 「大火球は最後まで残す。上限480は増やさず、小さい粒や消えかけの粒から捨てる」)
test('the great fireball of a lost ship burns out by itself, however many craft are lost about it',async()=>{
 const w=made(),{t}=await stage(w.s,{len:1600,space:9e5}),seed=(n=>()=>{n=(n*1103515245+12345)%2147483648;return n/2147483648;})(7),fixed=flight.run('Math.random');flight.x.seeded=seed;flight.run('Math.random=seeded;');
 try{
  const at=C.add(t.P,[6000,0,0]),cap=flight.run('DEATH.puffs');assert.equal(cap,480,'no more of them than before');t.puffs=[];
  call('fxGreat',at,[0,0,0],1600,{});const great=[...t.puffs];assert.equal(great.length,20);assert.ok(great.every(q=>q.r1>300));
  // Every sixtieth of a second a craft burns a few hundred meters off, and the ship's own small blasts come on top.
  let most=0,full=0,early=0,seconds=0;for(let i=0;i<60*20&&great.some(q=>q.life>0);i++){call('fxBlast',C.add(at,[300,(i%7)*90,(i%5)*120]),[0,0,0],12,{});if(i%4===0)call('fxBlast',C.add(at,[0,(i%3)*200,0]),[0,0,0],300,{small:true});
   most=Math.max(most,t.puffs.length);if(t.puffs.length===cap)full++;frame(1/60);seconds+=1/60;const on=new Set(t.puffs);early+=great.filter(q=>q.life>0&&!on.has(q)).length;}
  assert.equal(most,cap,'the scene fills the list, and never goes past it');assert.ok(full>60,'and it stays full: '+full);assert.equal(early,0,'every puff of the fireball is there until its life is over');assert.ok(seconds>3&&seconds<20,'it did burn out: '+seconds);
  // Two ships at once: the second is not pushed out by the first, nor the first by the second.
  t.puffs=[];const both=[];for(const p of [at,C.add(at,[0,3000,0])]){call('fxGreat',p,[0,0,0],1600,{});both.push(...t.puffs.filter(q=>q.r1>300&&!both.includes(q)));for(let i=0;i<60;i++)call('fxBlast',at,[0,0,0],12,{});}assert.equal(t.puffs.length,cap);assert.equal(both.length,40);assert.ok(both.every(q=>t.puffs.includes(q)));
  // What goes is the small and the fading: of the rest, the one all but out before the fresh one, and the small before the large.
  t.puffs=[];const puff=(r1,left)=>{call('fxPuff',{pos:[...at],max:10,r0:1,r1});const q=t.puffs.at(-1);q.life=10*left;return q;},large=puff(200,.9),faint=puff(200,.01),small=puff(5,.9);for(let i=t.puffs.length;i<cap;i++)puff(40,.9);
  puff(40,.9);assert.deepEqual([large,faint,small].map(q=>t.puffs.includes(q)),[true,false,true]);puff(40,.9);assert.deepEqual([large,small].map(q=>t.puffs.includes(q)),[true,false]);assert.equal(t.puffs.length,cap);
  // What is drawn has its own budget (puffCap, screens painted; not raised): near a great blast the small fires give way to it. A puff right before the eye paints one screen.
  const drawn=big=>Array.from({length:30},(_,i)=>({p:[0,0,0],r:500,d:10,seed:(i*7%30)/30,k:1,fire:1,src:{big:i%6===0&&big}})),count=(l,f)=>l.filter(f).length;t.puffCut=1;const mixed=drawn(true),out=call('puffCap',mixed,1),plainOut=(t.puffCut=1,call('puffCap',drawn(false),1));
  assert.equal(count(out,q=>q.src.big),5,'all of the great blast');assert.ok(out.length<=10&&out.length===plainOut.length,`no more is painted than before: ${out.length} and ${plainOut.length}`);t.puffCut=1;
  // Only fires of a great blast left: the list still holds no more than before.
  t.puffs=[];for(let i=0;i<30;i++)call('fxGreat',at,[0,0,0],1600,{});assert.equal(t.puffs.length,cap);
 }finally{flight.x.fixed=fixed;flight.run('Math.random=fixed;');t.puffs=[];t.booms=[];flight.stop();}
});
// ---------- What a hunt for faults found (2026-12-25) ----------
test('a copy of the ship that is left for one of its craft still burns and parts like any other',async()=>{
 const w=made(),ship=C.newShip({L:600,W:200,H:110,prof:'wedge'},'艦','cruiser'),geometry=G.fleetGeometry(ship,{trial:true}),{t,u}=await stage(w.s,{len:600,space:9e5});
 // The controls are with a craft (trialFly): the ship's own asset is known to the flight only.
 flight.x.home={key:'trial-home',geometry,p:{len:600}};flight.x.craft={key:'trial-craft',geometry:t.asset.geometry,p:{len:9}};
 flight.run(`fleet.assets.clear();view.fleetCache.set('trial-home',home.geometry);view.fleetCache.set('trial-craft',craft.geometry);trial.asset=craft;trial.fly={assets:new Map([['me',{trial:home,plain:'park-home'}]]),homeAsset:home};`);
 Object.assign(u,{key:'trial-home',p:{len:600},at:C.add(t.P,[3000,0,0]),dead:true,fate:'hull',secLost:[1,2]});frame(1/60);assert.equal(t.dying[0]?.kind,'ship');frames(6);assert.ok(t.wrecks.filter(q=>q.piece).length>3,'its pieces: '+t.wrecks.length);assert.ok(t.wrecks.every(q=>q.piece||q.only));
 const B=geometry._break;assert.ok(B);const gone=[];view.breaks=new Map([[B,1]]);view.dropBreak=b=>{gone.push(b);view.breaks.delete(b);};t.wrecks=[];call('wreckSweep');assert.equal(gone.length,0,'the plan is kept while copies are about');call('wreckForget');assert.deepEqual([gone.length,geometry._break],[1,null]);delete view.breaks;delete view.dropBreak;
 flight.run('trial.fly=null;');flight.stop();
});
test('a gun on the head of a walker goes with the head as it falls, and with the wreck of it',async()=>{
 const w=smallWalker(C),id=w.s.nextId++;/* 2026-12-25 #216 (fixture changed, no expectation): was p[0] 9.3. The gun's axis is now the middle of its base, 0.22 m from where it was, so the gun stood that much further forward and the head hardly turned in one of the three falls (0.012 rad; how it falls goes by its weights and what touches the ground first). From 8.6, still on the head (8.3 to 10.3), it turns .056 or more in each */w.s.fits.push({id,k:'pd',p:[8.6,6.2,0],a:2,ped:0,base:0,low:0,slope:0,n:[0,1,0]});w.part(w.neck).motion.members.fits.push(id);settled(C,w.s);
 for(const lost of [[4],[0],[2]]){const {t,u,geometry:g}=await stage(w.s),q=g.turrets.find(q=>q.id===id);assert.ok(q.link!=null);Object.assign(u,{dead:true,fate:'hull',secLost:lost});flight.x.gun=[{mesh:q.mesh,pivot:[...q.pivot],rot:[...I9]}];frame(0);
  const s=t.dying[0];s.turrets=flight.x.gun;delete s.guns;let most=0,turned=0;for(let i=0;i<60*8&&t.dying.length;i++){frame(1/60);if(!t.dying.length)break;const d=plain(call('deathDraw'))[0],X=G.linkTransform(d.links[q.link]);most=Math.max(most,C.len(C.sub(X.point(q.pivot),d.turrets[0].pivot)));near(d.turrets[0].rot,X.rot,1e-6,'turned as the head is');turned=Math.max(turned,Math.abs(X.rot[1]));}
  assert.ok(turned>.03,'the head moves: '+turned);assert.ok(most<1e-6,`${most} m off its place`);const k=t.wrecks.find(k=>k.turrets?.some(z=>z.mesh===q.mesh));assert.ok(k&&(!k.only||k.only.includes(q.link)));assert.ok(C.len(C.sub(G.linkTransform(k.links[q.link]).point(q.pivot),k.turrets[0].pivot))<1e-6);flight.stop();}
});

// 2026-12-28 (user「撃破された時のパーツの分離方法について、重装甲の一面はなるべくまとまってるといいかも 軽装甲のところから分裂していく」).
const slabShip=(thick=3,thin=.3)=>{const s=C.newShip({L:900,W:320,H:140,prof:'wedge'},'艦','cruiser'),all=t=>Object.fromEntries(['fore','aft','top','bottom','stbd','port'].map(k=>[k,t]));s.hull.assembly=true;s.fits=[];s.hatches=[];
 s.parts=[{id:1,k:'struct',form:'box',c:[450,70,0],s:[900,300,120],faceArmor:{...all(thin),top:thick,bottom:thick}},{id:2,k:'struct',form:'box',c:[200,170,0],s:[200,160,80],faceArmor:all(thin)},{id:3,k:'struct',form:'box',c:[-40,70,0],s:[80,120,60],faceArmor:all(thin)}];return s;};
test('a face of heavy armour stays one piece and the tears go through what is thin; a ship plated alike all over is torn as it always was; every triangle still belongs to one piece',()=>{
 const g=G.fleetGeometry(slabShip(),{trial:true}),row=g.parts.find(q=>q.id===1);assert.ok(row.plate.m[2]>9*row.plate.m[4]&&row.plate.m[2]===row.plate.m[3],'its plating as designed: '+row.plate.m);
 const w=plain(G.wreckParts(g)),B=G.breakUp(g,w),K=w.seeds.length;assert.equal(w.slabs,2,'the top and the bottom');assert.ok(w.more.length>0&&w.more.every(q=>q.to>=0&&q.to<K));assert.ok(K+w.more.length<=16,'no more seeds than the shader has room for');
 // Whole faces: all over the top the one piece, all over the bottom the other.
 const over=y=>{const by={};for(let x=60;x<=840;x+=30)for(let z=-130;z<=130;z+=20){if(y>100&&x>80&&x<320&&Math.abs(z)<100)continue;/* under the tower */const i=B.cellOf([x,y,z]).i;by[i]=(by[i]||0)+1;}const n=Object.values(by).reduce((a,b)=>a+b,0),[i,most]=Object.entries(by).sort((a,b)=>b[1]-a[1])[0];return {i:+i,share:most/n};},top=over(129),low=over(11);
 assert.ok(top.share>.95&&low.share>.95,`${top.share} ${low.share}`);assert.ok(top.i<2&&low.i<2&&top.i!==low.i);assert.ok(w.hold[top.i]>.7&&w.hold[low.i]>.7&&w.hold.slice(2).every(v=>v<.5),'heavy and light: '+w.hold);
 // What the shader is given of a piece: all its own seeds first (-1), then those of the others, and nothing after the first empty place.
 B.seedsOf.slice(0,K).forEach((q,i)=>{const rows=Array.from({length:16},(_,k)=>Array.from(q.others.slice(k*4,k*4+4))),n=1+w.more.filter(m=>m.to===i).length,own=n>1?n:0,used=own+K+w.more.length-n;rows.forEach((r,k)=>assert.ok(k<own?r[3]===-1:k<used?r[3]>0:r.every(v=>v===0),`${i} ${k} ${r}`));});
 // Each triangle: in one piece whole, or in every piece that has a part of it.
 let torn=0;for(const [name,l] of Object.entries(B.lists)){const geo=g.meshes[name].geo,by=new Map(),key=(a,b,c)=>a+','+b+','+c;l.runs.forEach((r,p)=>{for(const [s,n,cut] of [[r[0],r[1],false],[r[2],r[3],true]])for(let i=s;i<s+n;i+=3){const k=key(l.idx[i],l.idx[i+1],l.idx[i+2]);(by.get(k)||by.set(k,[]).get(k)).push({p,cut});}});
  for(let t=0;t<geo.ni/3;t++){const I=[0,1,2].map(j=>geo.idx[t*3+j]),rows=by.get(key(...I));assert.ok(rows?.length,`${name} ${t} is in no piece`);if(rows.some(r=>!r.cut)){assert.equal(new Set(rows.map(r=>r.p)).size,1);continue;}assert.equal(new Set(rows.map(r=>r.p)).size,rows.length,'once in each');
   for(const [u,v] of [[.33,.33],[.02,.02],[.96,.02],[.02,.96],[.5,.48],[.1,.6]]){const P=[0,1,2].map(i=>geo.pos[I[0]*3+i]*(1-u-v)+geo.pos[I[1]*3+i]*u+geo.pos[I[2]*3+i]*v),at=B.cellOf(P).i;assert.ok(rows.some(r=>r.p===at),`${name} ${t}: ${at} of ${rows.map(r=>r.p)}`);assert.equal(Array.from({length:K},(_,i)=>B.has(i,...P)).filter(Boolean).length,1);torn++;}}}
 assert.ok(torn>0);assert.deepEqual(plain(G.wreckParts(G.fleetGeometry(slabShip(),{trial:true}))),w,'the same every time');
 // One thickness, but sides and ends left bare: the plated faces are the heavy ones.
 const open=slabShip(1,0),bare=plain(G.wreckParts(G.fleetGeometry(open,{trial:true})));assert.ok(bare.slabs>=2&&bare.hold.length===bare.count&&Math.min(...bare.hold.slice(0,bare.slabs))>Math.max(...bare.hold.slice(bare.slabs)),`${bare.slabs}: ${bare.hold}`);
 // Alike all over, or with nothing known of its plating: as before.
 const even=G.fleetGeometry(slabShip(1,1),{trial:true}),a=plain(G.wreckParts(even));assert.deepEqual([a.slabs,a.more,a.hold],[undefined,undefined,undefined]);for(const q of even.parts)delete q.plate;assert.deepEqual(plain(G.wreckParts(even)),a);
});

test('what is thinly plated leaves a burning ship first; the slabs of its heavy armour go last, and more slowly than what is light',async()=>{
 const w=made(),{t,u}=await stage(w.s,{len:900,space:9e5}),geometry=G.fleetGeometry(slabShip(),{trial:true});flight.x.asset.geometry=geometry;flight.run('view.fleetCache.set("other",asset.geometry);wreckPlan(asset.geometry);');const {slabs,hold}=geometry.wreck,all=plain(geometry._break.pieces.map((q,i)=>q?i:-1).filter(i=>i>=0));
 u.dead=true;u.fate='hull';u.secLost=[3,4];frame(1/60);const s=t.dying[0],order=[],speed={},B=geometry._break,own=()=>t.wrecks.filter(q=>q.piece?.B===B);assert.equal(s.end,'burst');for(let i=0;i<900&&t.dying.length;i++){for(const q of t.wrecks)if(!order.includes(q.piece.i))order.push(q.piece.i);frame(1/60);}
 assert.ok(order.length>=2&&order.every(i=>i>=slabs),'before the end only what is light: '+order);const early=order.slice(0,2).map(i=>hold[i]);assert.ok(Math.max(...early)<Math.min(...hold.slice(0,slabs)));assert.ok(s.done);
 assert.deepEqual(plain([...new Set([...order,...own().map(q=>q.piece.i)])].sort((a,b)=>a-b)),all,'every piece once');for(const q of own())speed[q.piece.i]=C.len(C.sub(q.vel,s.vel));const mean=l=>{const m=l.filter(i=>speed[i]!==undefined);return m.reduce((a,i)=>a+speed[i],0)/m.length;};assert.ok(mean(all.filter(i=>i<slabs))<.7*mean(all.filter(i=>i>=slabs)),JSON.stringify(speed));flight.stop();
});

test('a hull of nothing but its slabs and little else still holds them to the end',async()=>{
 const w=made(),{t,u}=await stage(w.s,{len:900,space:9e5}),bare=slabShip();bare.parts.length=1;const geometry=G.fleetGeometry(bare,{trial:true});flight.x.asset.geometry=geometry;flight.run('view.fleetCache.set("other",asset.geometry);wreckPlan(asset.geometry);');const {slabs}=geometry.wreck,all=plain(geometry._break.pieces.map((q,i)=>q?i:-1).filter(i=>i>=0));assert.ok(slabs>=2);
 u.dead=true;u.fate='hull';u.secLost=[3,4];frame(1/60);const s=t.dying[0],early=new Set(),B=geometry._break;for(let i=0;i<900&&t.dying.length;i++){for(const q of t.wrecks)early.add(q.piece.i);frame(1/60);}
 assert.ok(s.done);assert.ok([...early].every(i=>i>=slabs),'a slab left before the end: '+[...early]);assert.deepEqual(plain(t.wrecks.filter(q=>q.piece.B===B).map(q=>q.piece.i).sort((a,b)=>a-b)),all,'every piece once');flight.stop();
});

// 2026-12-28 (user「分裂するときに爆発で満たす、その後火球に巻かれて複数の破片のみ残り蒸発」「真ん中や細い支持部が破壊される時はそこから真っ二つになって漂う」「外見上は保つがハッチなどから爆炎が吹き…リパルサーが切れていき惑星に落ちていく」).
const boomShip=()=>{const s=slabShip(1,1);s.parts=[{id:1,k:'struct',form:'box',c:[150,70,0],s:[300,200,120],faceArmor:s.parts[0].faceArmor},{id:2,k:'struct',form:'box',c:[450,70,0],s:[320,20,20],faceArmor:s.parts[0].faceArmor},{id:3,k:'struct',form:'box',c:[750,70,0],s:[300,200,120],faceArmor:s.parts[0].faceArmor}];return s;};
const endStage=async(ship,o={})=>{const w=made(),{t,u}=await stage(w.s,{len:900,space:9e5}),geometry=G.fleetGeometry(ship,{trial:true});flight.x.asset.geometry=geometry;flight.run('view.fleetCache.set("other",asset.geometry);wreckPlan(asset.geometry);');Object.assign(u.p,o.p||{});Object.assign(u,{dead:true,fate:'hull',secLost:[2]},o.u||{});return {t,u,geometry};};
test('how a ship ends follows from what was destroyed and where: a detonation bursts it, a slender place that is lost breaks it in two, over a planet a hull without power, or with one section gone, goes down; the rest burst',async()=>{
 const thin=boomShip(),stout=slabShip(),{geometry:g}=await endStage(thin);const bend=plain(g.wreck.bend);assert.equal(bend.length,48);const at=bend.indexOf(Math.max(...bend));assert.ok(at>=15&&at<=32&&bend[at]>20,`the boom: ${at} ${bend[at]}`);assert.ok(bend.slice(0,3).every(v=>v===0),'an end is no half');flight.stop();
 const wide=plain(G.wreckParts(G.fleetGeometry(stout,{trial:true})).bend);assert.ok(Math.max(...wide)<3.3,'a broad hull: '+Math.max(...wide));
 const END=[['thin','hull',[2],'snap'],['thin','hull',[0],'fall'],['thin','hull',[1,2],'snap'],['thin','reactor',[2],'burst'],['stout','hull',[2],'fall'],['stout','hull',[2,3],'burst'],['stout','fuel',[4],'burst'],['stout','heat',[4],'burst'],['stout','hull',[2,3],'fall',{out:'電源喪失'}],['stout','hull',[2,3],'fall',{mods:[0,1]},{modules:[{k:'reactor'},{k:'engine'}]}],['stout','hull',[2,3],'burst',{mods:[.4,0]},{modules:[{k:'reactor'},{k:'engine'}]}],['stout','fuel',[2,3],'burst',{out:'電源喪失'}]];
 for(const [k,fate,lost,end,more={},p={}]of END){const {t}=await endStage(k==='thin'?thin:stout,{u:{fate,secLost:lost,...more},p});frame(1/60);assert.equal(t.dying[0].end,end,`${k} ${fate} ${lost}`);flight.stop();}
 // No planet: nothing to fall to.
 const {t}=await endStage(stout);flight.run('trialSys().noBody=true');try{frame(1/60);assert.equal(t.dying[0].end,'burst');}finally{flight.run('trialSys().noBody=false');}flight.stop();
});
test('a hull that breaks in two: two halves, each triangle in one of them or cut by the break, that turn against one another about it and drift apart, burning at the torn ends',async()=>{
 const {t,geometry:g}=await endStage(boomShip());frame(1/60);const s=t.dying[0];frames(s.T+4,()=>{});assert.equal(t.dying.length,0);const l=t.wrecks.filter(q=>q.piece),B=l[0].piece.B;assert.equal(l.length,2);assert.deepEqual(l.map(q=>q.piece.i).sort(),[0,1]);assert.ok(l.every(q=>q.piece.B===B&&!q.eat));
 const x=[...g._snap.values()][0].at;assert.ok(x>300&&x<600,'at the boom: '+x);for(const [name,p]of Object.entries(B.lists)){const seen=new Set();for(let i=0;i<p.idx.length;i+=3)seen.add(p.idx[i]+','+p.idx[i+1]+','+p.idx[i+2]);const G0=g.meshes[name].geo;for(let i=0;i<G0.ni;i+=3)assert.ok(seen.has(G0.idx[i]+','+G0.idx[i+1]+','+G0.idx[i+2]));}
 const [a,b]=l.sort((p,q)=>p.piece.i-q.piece.i),gap=()=>C.len(C.sub(a.pos,b.pos)),d0=gap();assert.ok(C.dot(a.wv,b.wv)<0,'they turn against one another');frames(12);assert.ok(gap()>d0+30,`${d0} → ${gap()}`);assert.ok(l.every(q=>q.fl.length>0&&q.fl.every(p=>Math.abs(p[0]+g.center[0]-x)<200)),'the fires are at the break');flight.stop();
});
test('a hull that goes down: whole, fire out of its hatches and more and more places, its lifts failing one after another, faster and faster; at the end it bursts and only fragments are left',async()=>{
 const mouth={p:[100,-60,0],n:[0,-1,0],ax:[1,0,0],o:[60,40]},{t,u,geometry:g}=await endStage(slabShip(),{p:{mouths:[mouth]}});t.P=[0,C.len(t.P)-9e5+2e5,0]/* as high as the menu's battles */;flight.run('trial.battle.b.units[0].at=[...trial.P]');frame(1/60);frames(t.dying[0].T+.2);assert.equal(t.wrecks.length,1);const q=t.wrecks[0];assert.equal(q.piece,undefined,'whole');assert.ok(q.jets.some(j=>!j.wound&&C.len(C.sub(j.at,mouth.p))<1e-6),'one of its fires is at the hatch of the design');assert.ok(q.jets.length>=8);
 const h=[high(q.pos)],lift=[q.lift];for(let i=0;i<3;i++){frames(10);h.push(high(q.pos));lift.push(q.lift);}assert.ok(t.wrecks.includes(q));const fall=h.slice(1).map((v,i)=>h[i]-v);assert.ok(fall[0]>30&&fall[1]>fall[0]*1.5&&fall[2]>fall[1],'faster and faster: '+fall);assert.ok(lift[0]<.6&&lift.every((v,i)=>!i||v>=lift[i-1])&&lift[1]===1,'all its lifts within seconds: '+lift);/* 2026-12-28 user「もっとガッツリ落下する」: one after another over a minute before */assert.ok(t.puffs.length>0&&t.puffs.length<=480);
 for(let i=0;i<90*60&&t.wrecks.includes(q);i++)frame(1/60);assert.ok(!t.wrecks.includes(q));frames(4);const F=g._frag.B,left=t.wrecks.filter(w=>w.piece);assert.ok(left.length>=2&&left.every(w=>w.piece.B===F),'fragments only: '+left.length);flight.stop();
});
test('a hull that bursts is gone in its own fire: its tears fill with flame, every piece is eaten away and tens of fragments are thrown out of it that burn away in their turn, each with the triangles about it alone',async()=>{
 const {t,geometry:g}=await endStage(slabShip(),{u:{secLost:[2,3]}});frame(1/60);const s=t.dying[0];frames(s.T*.93);assert.ok(s.open>0&&t.puffs.length>10,'the tears burn: '+t.puffs.length);frames(s.T*.1+.1);assert.equal(t.dying.length,0);const B=g._break,F=g._frag.B;assert.ok(t.wrecks.filter(q=>q.piece.B===B).every(q=>q.eat));assert.ok(t.puffs.some(q=>q.big&&q.wait>0),'the fire runs along it');
 const n=t.wrecks.filter(q=>q.piece.B===F).length;assert.ok(n>=25&&n<=48,n+' fragments');/* 2026-12-28 17:39 user「もっと発生する破片を増やしていい」: 6 to 13 before */frames(4);assert.ok(t.wrecks.length>0&&t.wrecks.length<=n&&t.wrecks.every(q=>q.piece.B===F),'all else is gone');assert.ok(t.puffs.every(q=>!(q.wait>0)));
 let all=0,some=0;for(const k in F.lists)some+=F.lists[k].idx.length;for(const k in B.lists)all+=B.lists[k].idx.length;assert.ok(some<all*3,`${some} of ${all}`);F.pieces.forEach((q,i)=>{if(!q)return;assert.equal(F.keep[i].length,4);assert.ok(q.r<=.1*900);});frames(25);assert.equal(t.wrecks.length,0,'and burnt away');flight.stop();
});

test('two ships of one design that break at two places at once each get their halves; a gun that hangs on a limb is not on a half too',async()=>{
 const {t,u,geometry:g}=await endStage(boomShip());frame(1/60);const s=t.dying[0],run=x=>flight.run(`snapPlan(trial.dying[0].g,${x},1)`);let a=null,b=null;for(let i=0;i<3000&&!(a&&b);i++){a=run(.4)||a;b=run(.6)||b;}assert.ok(a&&b&&a!==b,'both plans get done');assert.ok(g._snap.size<=3);
 assert.match(app,/turrets:s\.turrets\.filter\(t=>!hung\.has\(t\)&&B\.cellOf/);flight.stop();
});
test('a hull that goes down with no plan of its break to come still has an end',async()=>{
 const {t,geometry:g}=await endStage(slabShip());frame(1/60);frames(t.dying[0].T+.2);const q=t.wrecks[0];assert.ok(q.jets);g._break=null;g._breaking=null;g.wreck={count:0};q.life=q.t+.5;frames(25);assert.ok(!t.wrecks.includes(q),'it is gone: '+q.life+' '+q.t);flight.stop();
});

// 2026-12-28 (user「撃沈で専用表現を作るよりダメージの破壊表現の末に撃沈がある形に」「炎上して墜落はもっとガッツリ落下する」).
const hurtShip=async(ship,o={})=>{const r=await endStage(ship,o),u=r.u;Object.assign(u,{dead:false,fate:null,secLost:[],sec:[1,1,1,1,1].map(()=>({s:1,max:1})),zi:new Array(30).fill(1),fire:[0,0,0,0,0],hitLog:[]});flight.x.uu=u;r.marks=()=>flight.run('burnsOf.get(uu)||[]');r.hit=(p,D=40)=>{flight.x.pp=p;flight.x.DD=D;flight.run('hullBurn(uu,tv.add(uu.at,tv.sub(pp,asset.geometry.center)),DD,.7)');};r.go=n=>{for(let i=0;i<n*30;i++)flight.run('hurtStep(1/30);trialPuffStep(1/30)');};return r;};
test('the marks of a hull open as Core counts it down: whole plating none, worn plating holes, a worn section a greater one, fire flames out of it, a lost section torn open with fragments; and nothing where it is whole',async()=>{
 const {t,u,geometry:g,marks,hit,go}=await hurtShip(slabShip());const top=g.wreck.skin.filter(m=>m[3]===1&&m[4]>0),at=si=>top.find(m=>flight.run(`hurtSec(uu.p,asset.geometry.bounds,${m[0]})`)===si);hit(at(0));hit(at(2));go(3);assert.equal(marks().length,2);assert.ok(marks().every(b=>!(b.open>.02)),'soot alone while the plating holds');assert.equal(t.puffs.length,0);
 u.zi=u.zi.map((v,z)=>z<6?.2:1);go(4);const [a,b]=marks();assert.ok(a.hole>2&&!(b.hole>1),`${a.hole} where it is worn, ${b.hole} where it is not`);const h0=a.hole;u.sec[0].s=.4;go(4);assert.ok(a.hole>h0*1.3,`${h0} → ${a.hole}`);assert.equal(t.puffs.length,0,'no fire, no flames');u.fire[0]=.7;go(3);assert.ok(t.puffs.some(q=>q.hurt)&&t.puffs.filter(q=>q.hurt).length<=150);
 const h1=a.hole;u.secLost=[0];u.sec[0].s=0;u.fire[0]=0;for(let i=0;i<500&&!g._frag?.done;i++)flight.run('fragPlan(asset.geometry,5)');go(3);assert.ok(a.hole>h1*1.2,`${h1} → ${a.hole}`);assert.ok(t.wrecks.length>0&&t.wrecks.every(q=>q.piece.B===g._frag.B),'fragments of it fly off');assert.ok(marks().every(m=>m.r>0&&m.open<=1&&[...m.p,m.hole||0].every(Number.isFinite)));assert.ok(!(b.hole>1),'the rest stays whole');
 // The same marks go on into the scene of its death and onto its wreck.
 u.secLost=[0,1];u.sec[1].s=0;u.dead=true;u.fate='hull';frame(1/60);const s=t.dying[0];frames(s.T*.6);assert.equal(s.burns,flight.run('burnsOf.get(uu)'));assert.ok(s.burns.includes(a));assert.ok(plain(call('deathDraw')).every(q=>q.burns?.length||q.piece));frames(s.T*.5);assert.ok(t.wrecks.some(q=>q.burns?.includes(a)));flight.stop();
});
test('a ship lost whole in one salvo: what the salvo struck bursts open one after another, in the places Core names, before the sections fall in',async()=>{
 const {t,u}=await hurtShip(slabShip());u.hitLog=[{sec:1,t:0,E:1,path:[{at:.3,y:.5,z:.2},{at:.35,y:.4,z:-.5}]},{sec:2,t:0,E:1,path:[{at:.5,y:.6,z:.4}]}];flight.x.woundAt=[];flight.run('const woundPoint0=woundPoint;woundPoint=(q,si,m)=>{woundAt.push([si,m?.at]);return woundPoint0(q,si,m);};');
 u.sec[1].s=u.sec[2].s=0;u.secLost=[1,2];u.dead=true;u.fate='hull';try{frame(1/60);const s=t.dying[0];assert.ok(flight.x.woundAt.some(([si,at])=>si===2&&at===.5),'by its hit records');const n=s.salvo.length+(flight.run('burnsOf.get(uu)')||[]).length;assert.ok(n>=2);assert.ok(s.salvo.every((q,i)=>q.t<s.T*.6&&(!i||q.t>s.salvo[i-1].t)));const open=[];for(const k of [.1,.4,.8]){frames(s.T*k-s.t);open.push(flight.run('burnsOf.get(uu).reduce((n,b)=>n+(b.hole||0),0)'));}assert.ok(open[0]<open[1]&&open[1]<open[2],'more and more: '+open);}finally{flight.run('woundPoint=woundPoint0');}flight.stop();
});
test('a hull that goes down turns its hurt end to the planet, is a hundred kilometres down within a minute, glows in the air and bursts there',async()=>{
 const {t,geometry:g}=await endStage(slabShip());t.P=[0,C.len(t.P)-9e5+2e5,0];flight.run('trial.battle.b.units[0].at=[...trial.P]');frame(1/60);frames(t.dying[0].T+.2);const q=t.wrecks.find(q=>q.jets),y0=high(q.pos);assert.ok(q);let hot=0,nose=0,at=0,min=y0;for(let i=0;i<75*30&&t.wrecks.includes(q);i++){flight.x.dt=1/30;flight.run('trialWrecksStep(dt);trialPuffStep(dt)');hot=Math.max(hot,q.hot||0);at=i/30;min=high(q.pos);if(i===20*30){assert.ok(y0-min>3000,'far down in 20 s: '+(y0-min));nose=Math.abs(q.rot[1]);}}
 assert.ok(nose>.8,'end first: '+nose);assert.ok(at>30&&at<70,'over after '+at);assert.ok(hot>.9,'it glows: '+hot);assert.ok(y0-min>1e5,'down by '+(y0-min));assert.ok(t.puffs.length<=480);assert.ok(t.wrecks.some(w=>w.piece?.B===g._frag.B));flight.stop();
});

// 2026-12-28 17:39 (user「爆発四散はもっと発生する破片を増やしていい そしてもっと勢いよく飛ばして」).
test('what a burst throws out flies off to all sides at a good part of its length a second, the small faster than the great, heavy armour slowest, and is out of the picture within seconds; the small stuff goes in one draw for a ship and is gone after nine',async()=>{
 const {t,geometry:g}=await endStage(slabShip(),{u:{secLost:[2,3]}});frame(1/60);const s=t.dying[0],at=[...s.pos],v0=[...s.vel];frames(s.T+.05);const F=g._frag.B,l=t.wrecks.filter(q=>q.piece?.B===F),v=q=>C.len(C.sub(q.vel,v0))/900;assert.ok(l.length>=25);
 const by=[...l].sort((a,b)=>F.pieces[a.piece.i].r-F.pieces[b.piece.i].r),mean=a=>a.reduce((n,q)=>n+v(q),0)/a.length,k=Math.floor(by.length/3);assert.ok(mean(by.slice(0,k))>mean(by.slice(-k))*1.3,`${mean(by.slice(0,k))} against ${mean(by.slice(-k))}`);assert.ok(l.every(q=>v(q)>.12&&v(q)<2.2),l.map(v).join());assert.ok(mean(l)>.3,'in lengths a second (.08 before): '+mean(l));
 const sides=new Set(l.map(q=>C.sub(q.vel,v0).map(x=>x>0?1:0).join('')));assert.ok(sides.size>=7,'to all sides: '+sides.size);assert.ok(l.filter(q=>q.boomT<100).length<=8,'few of them go off again');
 assert.equal(t.scraps.length,1);const q=t.scraps[0];assert.equal(q.data.length,G.SCRAP.n*12*16);assert.ok(q.data.every(Number.isFinite));assert.ok(q.n>300&&q.n<=G.SCRAP.n&&q.v>.3);let drawn=null;const set=flight.view.setScrap;flight.view.setScrap=l=>{drawn=l;};call('fxGreatDraw');flight.view.setScrap=set;assert.equal(drawn.length,1);near3(drawn[0].p,C.sub(q.pos,t.P));
 frames(4);const out=t.wrecks.filter(w=>w.piece?.B===F&&C.len(C.sub(w.pos,at))>900*.9).length;assert.ok(out>t.wrecks.length*.5,`${out} of ${t.wrecks.length} are a length away after 4 s`);frames(6);assert.equal(t.scraps.length,0);
 // The slivers of a design start on its own skin; those of another are the same slivers.
 const a=G.scrapMesh(g),h={center:[0,0,0],wreck:{skin:[[1,2,3,1,1]]}},b=G.scrapMesh(h);assert.deepEqual([...a.slice(0,6),...a.slice(9,16)],[...b.slice(0,6),...b.slice(9,16)]);assert.deepEqual([...b.slice(6,9)],[1,2,3]);assert.equal(G.scrapMesh({center:[0,0,0]}),null);flight.stop();
});
const near3=(a,b)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<1e-6*(1+Math.abs(b[i])),`${a} against ${b}`));
