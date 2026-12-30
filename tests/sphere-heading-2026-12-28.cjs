// 2026-12-28 (user「今のシステムだと艦隊は二次元にしか動けないので仮想の球体を艦隊中央の周りに置き(見えないものとして) そこをタップすることで変針するという方式で」)
// docs/sphere-heading-2026-12-28.md. Run on js/core.js, and on the functions of js/app.js taken out of it.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),cx=vm.createContext({console,navigator:{language:'ja'}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=x=>JSON.parse(JSON.stringify(x)),deg=Math.PI/180,near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m||''} ${a} ≠ ${b} (±${e})`);
const source=(a0,b0)=>{const a=app.indexOf(a0),b=app.indexOf(b0,a+a0.length);assert.ok(a>=0&&b>a,a0);return app.slice(a,b);};
function world({own=['venator','venator','venator','arquitens_republic'],foe=null,form='column',foeAt=[60000,0,0],groups=null,planet=true}={}){
 const lists=groups||[own],keys=[...new Set([...lists.flat(),...(foe||['munificent'])])],ship=(design,name)=>({design,name,air:[],troops:0}),tgs=(g,p)=>g.map((l,i)=>({name:p+(i+1),formation:form,ships:l.map((k,j)=>ship(k,`${p}${i+1}-${j+1}`))}));
 const w=R.createWorld({mode:'test',region:'kuat',sensors:false,seed:11,designs:keys.map(k=>plain(D[k])),sides:[{faction:'rebel',ai:false},{faction:'empire',ai:!!foe}],fleets:[{ctgs:[{name:'A',tgs:tgs(lists,'O')}]},{ctgs:[{name:'B',tgs:tgs([foe||['munificent']],'E')}]}]});
 const us=[...w.units.values()],mine=us.filter(u=>u.side===0),his=us.filter(u=>u.side===1),sys=mine[0].sys;if(foe)for(const u of his){u.sys=sys;w.groups.get(u.group).sys=sys;}
 mine.forEach((u,i)=>{u.pos=[-i*3000,0,0];u.yaw=0;});if(foe)his.forEach((u,i)=>{u.pos=[foeAt[0]+i*3000,foeAt[1],foeAt[2]];u.yaw=Math.PI;});
 return {w,mine,his,sys,g:[...w.groups.values()].filter(x=>x.side===0),run:(s,each)=>{for(let t=0;t<s;t+=.25){R.tick(w,.25);each?.(t);}}};
}
// formed up and at rest, bows along x
function formed(o={}){const b=world(o);for(const x of b.g)R.orderGroup(b.w,x.id,{type:'hold',turn:o.turn||'auto'});b.run(2);for(const x of b.g)for(const id of x.units){const u=b.w.units.get(id),d=x.tf?.dest?.[id];if(d){u.pos=d.slice();u.velocity=[0,0,0];u.yaw=0;}}b.run(40);for(const u of b.mine)delete u.lastBump;return b;}
const gap=l=>{let q=Infinity;for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++)q=Math.min(q,C.hullTiltGap(l[i],l[j]));return q;};

// a camera th round and el over the level, looking at c from D off; the ray through (x,y), in shares of the half height, y up
const cam=(th,el,D,c=[0,0,0],fov=.8)=>{const f=[-Math.cos(el)*Math.cos(th),-Math.sin(el),-Math.cos(el)*Math.sin(th)],eye=C.sub(c,C.mul(f,D)),z=C.norm([-f[2],0,f[0]]),up=C.cross(z,f);return {eye,f,ray:(x,y)=>C.norm(C.add(f,C.add(C.mul(z,x*Math.tan(fov/2)),C.mul(up,y*Math.tan(fov/2))))),r:R.sphereRadius(D,fov,874/402)};};
const aimAt=(k,x,y,c=[0,0,0])=>R.sphereAim(k.eye,k.ray(x,y),c,k.r);
test('seen from above, a tap round the fleet is a level course that way; past the far edge of the level disc it climbs, past the near edge it dives',()=>{
 const k=cam(Math.PI,44*deg,40000);/* behind the fleet, looking along x */
 for(const [x,y] of [[0,.2],[0,.35],[.4,.1],[-.4,.1],[.2,-.3],[0,-.35]]){const a=aimAt(k,x,y);assert.equal(a.climb,0,`(${x},${y}) is level`);assert.ok(C.len(a.point)<=k.r+1);}
 near(aimAt(k,0,.4).dir[0],1,1e-9,'above the fleet: on');near(aimAt(k,0,-.4).dir[0],-1,1e-9,'below it: back');assert.ok(aimAt(k,.5,0).dir[2]>.99,'right');assert.ok(aimAt(k,-.5,0).dir[2]<-.99,'left');
 const up=aimAt(k,0,.5),dn=aimAt(k,0,-.5);near(up.climb,-dn.climb,3*deg,'as far down as up');assert.ok(up.climb>10*deg&&up.dir[0]>0,'up and on '+up.climb/deg);assert.ok(dn.climb<-10*deg,'down '+dn.climb/deg);assert.ok(aimAt(k,0,.55).climb>up.climb,'farther out, steeper');
 // the point tapped is on the sphere round the middle, or on its disc
 for(const y of [.5,.55,-.5])near(C.len(aimAt(k,0,y).point),k.r,1,'on the sphere');
});
test('seen from the side, up is up and down is down, all the way round to straight up',()=>{
 const k=cam(Math.PI,3*deg,40000);let last=-Infinity;for(let y=-.6;y<=.6;y+=.03){const a=aimAt(k,0,y);assert.ok(a.climb>=last-1e-9,'steeper the higher the tap');last=a.climb;}
 assert.ok(aimAt(k,0,.95).climb>80*deg);assert.ok(aimAt(k,0,-.95).climb<-80*deg);assert.ok(aimAt(k,0,.4).dir[0]>.5,'the far side: away from the eye');
 const s=cam(Math.PI/2,0,40000);near(aimAt(s,.42,.42).climb,45*deg,8*deg);
});
test('one answer under every point of the screen: no jumps where the sphere ends or where its disc does, and its size on the screen does not go by the distance',()=>{
 for(const el of [30,44,60,85,-40])for(const D of [4000,90000]){const k=cam(.7,el*deg,D);for(let a=0;a<360;a+=15){let p=null;for(let s=.12;s<1.3;s+=.004){const q=aimAt(k,s*Math.cos(a*deg),s*Math.sin(a*deg));assert.ok(q&&q.dir.every(Number.isFinite));if(p)assert.ok(C.dot(p,q.dir)>Math.cos(14*deg),`el ${el} a ${a} s ${s.toFixed(3)}`);p=q.dir;}}}
 const a=aimAt(cam(1,44*deg,5000),.1,.5),b=aimAt(cam(1,44*deg,500000),.1,.5);near(a.climb,b.climb,1e-6);
});
test('the course order: within 5° of the level it is level; nearly straight up it keeps the heading; the fleet behind the eye takes the way looked at',()=>{
 const k=cam(Math.PI,10*deg,40000);let level=0;for(let y=-.5;y<.5;y+=.01){const a=aimAt(k,0,y);if(!a.climb)level++;else assert.ok(Math.abs(a.climb)>=5*deg-1e-9);near(C.len(a.dir),1,1e-9);}assert.ok(level>3);
 assert.deepEqual(plain(R.courseTo({dir:[0,0,1],climb:0},.4)),{type:'course',hdg:Math.PI/2});const v=R.dirVec(2,85*deg);assert.equal(R.courseTo({dir:v,climb:85*deg},.4).hdg,.4);near(R.courseTo({dir:R.dirVec(2,60*deg),climb:60*deg},.4).hdg,2,1e-9);
 near(C.dot(R.sphereAim([0,0,0],[1,0,0],[-5000,0,0],900).dir,[1,0,0]),1,1e-9);
});
for(const [form,up,to,turn] of [['column',40,34,'auto'],['wedge',85,0,'auto'],['ring',60,20,'auto'],['abreast',25,-30,'auto'],['column',40,34,'hold']])test(`${form}, ${up}° ${up>0?'up':'down'} and ${to}° round (${turn}): the formation turns as one, no hull touches another, and it runs on that way at the group's cruise`,()=>{
 const b=formed({form,turn}),g=b.g[0];assert.ok(R.orderGroup(b.w,g.id,{type:'course',hdg:to*deg,climb:up*deg}));let least=Infinity;b.run(150,()=>{least=Math.min(least,gap(b.mine));});
 assert.ok(!b.mine.some(u=>u.lastBump),'no blow');assert.ok(least>0,'least gap '+least);assert.ok(g.tf.err<800,'in their places: '+g.tf.err);
 for(const u of b.mine){near(u.climb||0,up*deg,.06,'bow');near(u.yaw,to*deg,.06,'heading');const v=C.norm(u.velocity);assert.ok(C.dot(v,R.dirVec(to*deg,up*deg))>.995,'it goes where the bow points');assert.ok(C.len(u.velocity)>10000,'at cruise');}
 // the places in the formation are those of the level one, turned with it
 const F=C.climbFrame({yaw:g.tf.hdg,climb:g.tf.climb});for(const u of b.mine){const d=C.sub(u.pos,b.mine[0].pos),q=[C.dot(d,F.f),C.dot(d,F.up),C.dot(d,F.z)],s=C.sub(g.tf.slot[u.id],g.tf.slot[b.mine[0].id]);assert.ok(C.len(q)<20000);assert.ok(s.every(Number.isFinite));}
});
test('back to the level: a level course after a climb brings every bow down, and no trace of the climb is left',()=>{
 const b=formed({form:'wedge'}),g=b.g[0];R.orderGroup(b.w,g.id,{type:'course',hdg:0,climb:35*deg});b.run(90);const y=b.mine[0].pos[1];assert.ok(y>50000);R.orderGroup(b.w,g.id,{type:'course',hdg:0});b.run(110);
 for(const u of b.mine){assert.equal(u.climb,undefined);near(u.velocity[1],0,60);}assert.equal(g.tf.climb,undefined);assert.ok(b.mine[0].pos[1]>y,'at the height it came to');assert.ok(!b.mine.some(u=>u.lastBump));
});
test('down toward the planet: the fleet levels off 90 km over it and goes on along it',()=>{
 const b=formed({form:'wedge'}),g=b.g[0],P=R.sysPlanet(b.w,b.sys);R.orderGroup(b.w,g.id,{type:'course',hdg:0,climb:-50*deg});let low=Infinity;b.run(150,()=>{for(const u of b.mine)low=Math.min(low,C.len(C.sub(u.pos,P.center))-P.radius);});
 assert.ok(low>80000/* the hyperdrive's lowest */,'lowest '+low);assert.ok(low<R.CLIMB.floor*1.6,'it did come down '+low);assert.ok(C.len(b.mine[0].velocity)>3000,'and goes on');assert.ok(!b.mine.some(u=>u.lastBump));
});
test('right over a planet\'s shield, or as low as a course goes, a tap downward is a level course and says why; up is free',()=>{
 const b=formed(),p=[-28000,0,-9000],down={dir:[Math.cos(.6)*.6,-Math.sin(.6),Math.cos(.6)*.8],climb:-.6,point:[0,-5000,0]},up={...down,dir:[down.dir[0],-down.dir[1],down.dir[2]],climb:.6};
 assert.equal(plain(R.aimHeld(b.w,b.sys,p,down)).climb,-.6,'no shield here: down it goes');
 b.w.skyShields={[b.sys]:{...plain(C.planetShieldNew({side:0,sources:[{id:'x',kind:'ground',name:'x'}]})),y:-400}};const h=plain(R.aimHeld(b.w,b.sys,p,down));
 assert.equal(h.bar,'shield');assert.equal(h.up,false);const o=plain(R.courseTo(h,0));assert.equal(o.climb,undefined);near(o.hdg,Math.atan2(.8,.6),1e-9);assert.equal(h.point[1],p[1]);
 assert.equal(plain(R.aimHeld(b.w,b.sys,p,up)).climb,.6);assert.equal(plain(R.aimHeld(b.w,b.sys,[p[0],-1500,p[2]],up)).bar,'shield','from under it, up is barred');assert.equal(plain(R.aimHeld(b.w,b.sys,[p[0],30000,p[2]],down)).climb,-.6,'from high over it there is room to come down');
 near(plain(R.courseTo(R.aimHeld(b.w,b.sys,p,{dir:[.01,-1,0],climb:-89*deg,point:[0,-5000,0]}),1.2)).hdg,1.2,1e-9,'straight down: the heading it has');
 b.w.skyShields=null;const P=R.sysPlanet(b.w,b.sys);assert.equal(plain(R.aimHeld(b.w,b.sys,[P.center[0],P.center[1]+P.radius+R.CLIMB.floor+500,P.center[2]],down)).bar,'ground');
});
test('down from high over a planet\'s shield: the bows come level on the way at full speed, and no ship sinks on into the shield',()=>{
 const b=world({form:'wedge'}),g=b.g[0];b.mine.forEach((u,i)=>{u.pos=[-i*3000,250000,0];});R.orderGroup(b.w,g.id,{type:'hold',turn:'auto'});b.run(60);for(const u of b.mine)delete u.lastBump;b.w.skyShields={[b.sys]:{...plain(C.planetShieldNew({side:0,sources:[{id:'x',kind:'ground',name:'x'}]})),y:-400}};
 R.orderGroup(b.w,g.id,{type:'course',hdg:0,climb:-50*deg});let low=Infinity,slow=Infinity,steep=0;b.run(170,t=>{for(const u of b.mine){low=Math.min(low,u.pos[1]+400);steep=Math.min(steep,u.climb||0);if(t>110)slow=Math.min(slow,C.len(u.velocity));}});
 assert.ok(low>1000,'nearest to the shield '+low);assert.ok(low<20000,'it did come down '+low);assert.ok(steep<-.4,'bows down on the way '+steep);assert.ok(slow>4000,'and keeps its speed '+slow);assert.ok(!b.mine.some(u=>u.lastBump));
});
test('one ship, some ships and a joint group take such a course too',()=>{
 const a=formed();a.mine.slice(0,2).forEach(u=>assert.ok(R.orderUnit(a.w,u.id,{type:'course',hdg:.5,climb:.6})));a.run(60);for(const u of a.mine.slice(0,2)){near(u.climb,.6,.05);near(u.yaw,.5,.05);assert.ok(u.pos[1]>50000);}assert.ok(Math.abs(a.mine[2].pos[1])<2000,'the others stay');
 const b=formed({groups:[['venator','venator'],['arquitens_republic','arquitens_republic']],form:'abreast'}),c=[...b.w.ctgs.values()].find(x=>x.side===0);R.orderCtg(b.w,c.id,{type:'course',hdg:.3,climb:.5});b.run(150);for(const u of b.mine){near(u.climb||0,.5,.08);assert.ok(u.pos[1]>100000);}assert.ok(!b.mine.some(u=>u.lastBump));
});
test('an order that is none: a slope that is no number is refused or level, one past the end is held to it',()=>{
 const b=world(),g=b.g[0];R.orderGroup(b.w,g.id,{type:'course',hdg:0,climb:NaN});assert.ok(!(g.order.climb),'NaN');R.orderGroup(b.w,g.id,{type:'course',hdg:0,climb:9});assert.ok(g.order.climb<=C.CLIMB_MAX+1e-9);b.run(5);for(const u of b.mine)assert.ok(u.pos.every(Number.isFinite)&&Number.isFinite(u.yaw));
 const s=JSON.parse(JSON.stringify(g.order));assert.equal(typeof s.climb,'number');
});
test('hulls with their bows up are met as they lie: over and under each other they may pass, bow to stern they may not',()=>{
 const b=world({own:['venator','venator']}),[a,z]=b.mine,h=C.hullHalf(a.p);a.pos=[0,0,0];a.climb=z.climb=60*deg;a.yaw=z.yaw=0;const F=C.climbFrame(a);
 z.pos=C.mul(F.up,h[1]*2+50);near(C.hullTiltGap(a,z),50,1);z.pos=C.mul(F.f,h[0]*2-20);near(C.hullTiltGap(a,z),-20,1);z.pos=C.mul(F.z,h[2]*2+10);near(C.hullTiltGap(a,z),10,1);
 // the same pair, turned as a whole into the level, has the same way between
 const L=[C.dot(z.pos,F.f),C.dot(z.pos,F.up),C.dot(z.pos,F.z)];delete a.climb;delete z.climb;z.pos=L;near(C.hullTiltGap(a,z),10,1);
});
test('the enemy\'s command follows a fleet that climbs away, and an attack is carried up to one that stands high over it',()=>{
 const b=world({own:['venator','venator','arquitens_republic','arquitens_republic'],foe:Array(8).fill('munificent')/* 2026-12-30 (docs/missile-strength-2026-12-30.md) it was four, taken to be the stronger side by the weight of their hulls and one salvo; by the fire they keep up and their shields it takes eight. Four go home: the test below */,foeAt:[90000,0,20000]});R.orderGroup(b.w,b.g[0].id,{type:'course',hdg:.6,climb:.6});b.run(150);assert.ok(b.mine[0].pos[1]>15000,'up '+b.mine[0].pos[1]);assert.ok(Math.max(...b.his.map(u=>u.pos[1]))>4000,'after it');
 const c=world({own:['venator','venator'],foe:['munificent','munificent'],form:'abreast',foeAt:[60000,40000,0]});R.orderGroup(c.w,c.g[0].id,{type:'attack',target:c.his[0].id});c.run(110);assert.ok(c.mine[0].pos[1]>12000,'up to it '+c.mine[0].pos[1]);
});
test('2026-12-30 two Munificents, far the weaker side against two Venators and two Arquitens, do not go after a fleet that climbs away: they draw off, all of them, and none is lost',()=>{
 const b=world({own:['venator','venator','arquitens_republic','arquitens_republic'],foe:['munificent','munificent']/* it was four: with nine tenths of the enemy's strength they now stay and hold the field at the edge of their reach (docs/long-battles-2026-12-30.md, rule 6) */,foeAt:[90000,0,20000]}),gap=()=>Math.min(...b.his.map(u=>Math.hypot(...u.pos.map((v,i)=>v-b.mine[0].pos[i])))),d0=gap();R.orderGroup(b.w,b.g[0].id,{type:'course',hdg:.6,climb:.6});b.run(120);
 assert.ok(b.his.reduce((n,u)=>n+R.unitStrength(u),0)<b.mine.reduce((n,u)=>n+R.unitStrength(u),0));for(const u of b.his){assert.equal(u.runOff,true);assert.ok(R.alive(u));}assert.ok(gap()>d0*2,'farther than they began '+gap());
});
// 2026-12-28 what the independent reviews of the first version found
test('a jump: the bows come level before the drives burst, the ships come out level, and the course stays behind in the system it was given in',()=>{
 const b=formed({own:['venator','venator','venator'],form:'wedge'}),g=b.g[0],S=b.w.sector.systems,dest=S[b.sys].links.map(i=>b.w.sector.edges[i]).map(q=>q.a===b.sys?q.b:q.a)[0],p=S[b.sys].pos,q=S[dest].pos,way=Math.atan2(q[1]-p[1],q[0]-p[0]);/* the heading of the jump already: only the bow is up */
 R.orderGroup(b.w,g.id,{type:'course',hdg:way,climb:80*deg});b.run(130);assert.ok(b.mine[0].climb>1);for(const u of b.mine)u.hyperE=C.hyperUnitNeedJ(u);const r=R.orderJump(b.w,g.id,dest);assert.ok(r.ok,r.why);
 let steep=0,burst=0;for(let i=0;i<4000&&g.sys===b.sys;i++){R.tick(b.w,.25);for(const u of b.mine)if(u.hyperBurst&&!u._seen){u._seen=true;burst++;steep=Math.max(steep,Math.abs(u.climb||0));}}
 assert.equal(burst,3);assert.ok(steep<=5.1*deg,'bow at the burst '+steep/deg);for(let i=0;i<6000&&g.sys!==dest;i++)R.tick(b.w,1);assert.equal(g.sys,dest,'arrived');assert.equal(g.order.type,'auto');for(const u of b.mine)assert.equal(u.climb,undefined);
});
test('turned about while it climbs, every ship keeps its place in space',()=>{
 for(const turn of ['simul']){const b=formed({own:['venator','venator','venator','venator','venator'],form:'wedge',turn}),g=b.g[0];R.orderGroup(b.w,g.id,{type:'course',hdg:0,climb:45*deg});b.run(110);const at=()=>b.mine.map(u=>C.sub(g.tf.dest[u.id],g.tf.dest[g.flag]));const p=at();
  R.orderGroup(b.w,g.id,{type:'course',hdg:Math.PI*.98,climb:45*deg});R.tick(b.w,.25);const q=at();assert.ok(Math.cos(g.tf.hdg)<0,'about at once');for(let i=0;i<p.length;i++)assert.ok(C.len(C.sub(p[i],q[i]))<200,`${turn}: the station of ship ${i} moved ${C.len(C.sub(p[i],q[i])).toFixed(0)} m`);b.run(60);assert.ok(!b.mine.some(u=>u.lastBump));}
});
// 2026-12-29 a long hull that comes about on the spot turns its bow and stern toward the next one: they make room before they are near
for(const [form,n,up,to] of [['wedge',6,50,-60],['echelon',6,35,-90]])test(`${form} of ${n}, ${up}° up, all about at once by ${to}°: nobody is run into`,()=>{
 const b=formed({own:Array(n).fill('venator'),form,turn:'simul'}),g=b.g[0];R.orderGroup(b.w,g.id,{type:'course',hdg:0,climb:up*deg});b.run(110);for(const u of b.mine)delete u.lastBump;R.orderGroup(b.w,g.id,{type:'course',hdg:to*deg,climb:up*deg});let low=Infinity;b.run(60,()=>{low=Math.min(low,gap(b.mine));});
 assert.ok(!b.mine.some(u=>u.lastBump),'no blow');assert.ok(low>-5/* a brush: on the level such a turn comes as near */,'nearest '+low.toFixed(1)+' m');
});
// 2026-12-29 left to itself (auto) and with no fight on, a formation under way swings round without stopping (docs/idle-cruise-2026-12-28.md, the user's rule): so it does with its bow up, too
test('left to itself, a climbing formation swings round under way: it keeps its slope and its places and nobody stops',()=>{
 const b=formed({own:['venator','venator','venator','venator','venator'],form:'wedge',turn:'auto'}),g=b.g[0];R.orderGroup(b.w,g.id,{type:'course',hdg:0,climb:45*deg});b.run(110);R.orderGroup(b.w,g.id,{type:'course',hdg:Math.PI*.98,climb:45*deg});
 let slow=Infinity,out=0;for(let i=0;i<150;i++){b.run(1);near(g.tf.climb,45*deg,.02);for(const u of b.mine){slow=Math.min(slow,C.len(u.velocity));near(u.climb,45*deg,.1);}const st=b.mine.map(u=>C.len(C.sub(C.sub(u.pos,g.tf.dest[u.id]),C.sub(b.mine[0].pos,g.tf.dest[b.mine[0].id]))));out=Math.max(out,...st);}
 near(g.tf.hdg,Math.PI*.98,.02);assert.ok(slow>1000,'slowest '+slow.toFixed(0)+' m/s');assert.ok(out<1500,'out of place by '+out.toFixed(0)+' m');assert.ok(!b.mine.some(u=>u.lastBump));
});
test('a ship left by itself with its bow up comes level before its system goes to rest',()=>{
 const b=formed({own:['venator']}),u=b.mine[0];R.orderUnit(b.w,u.id,{type:'course',hdg:0,climb:80*deg});b.run(70);assert.ok(u.climb>1.2);R.orderUnit(b.w,u.id,{type:'hold'});b.run(200);assert.ok(!u.climb,'bow '+(u.climb||0)/deg);
});
test('a new formation of climbing ships starts with the slope they have',()=>{
 const b=formed({form:'column'}),g=b.g[0];R.orderGroup(b.w,g.id,{type:'course',hdg:0,climb:45*deg});b.run(110);delete g.tf;R.tick(b.w,.25);near(g.tf.climb,45*deg,.02);b.run(20);for(const u of b.mine)near(u.climb,45*deg,.1);
});
test('the middle of the fleet is where it is drawn: at cruise, between two steps of the battle, a tap beside it still means beside it',()=>{
 const c=vm.createContext({C,R,console});vm.runInContext(`const tv={add:(a,b,k=1)=>a.map((x,i)=>x+b[i]*k),sub:(a,b)=>a.map((x,i)=>x-b[i]),len:a=>Math.hypot(...a),scale:(a,k)=>a.map(x=>x*k)},trialApply=(E,v)=>v,trialApplyT=(E,v)=>v,trial={battle:{E:null,O:[0,0,0],acc:0},P:[0,0,0]};let deck={c0:null,off:[0,0]};
  const us=[0,1500,3000].map(x=>({p:{},pos:[x,50000,0],velocity:[15000,0,0],hp:1})),spaceWorld=u=>tv.add(u.pos,u.velocity,trial.battle.acc);let view;R={...R,alive:()=>true};
  const look=()=>{const m=spaceWorld(us[1]),e=.77,D=8900,f=[Math.cos(e),-Math.sin(e),0],eye=tv.add(m,f,-D),z=[0,0,1],up=[Math.sin(e),Math.cos(e),0],T=Math.tan(.4);view={cam:{fov:.8,th:0,ph:.8},canvas:{getBoundingClientRect:()=>({left:0,top:0,width:874,height:402})},ray:(x,y)=>{const d=tv.add(tv.add(f,z,(x-437)/201*T),up,(201-y)/201*T);return {o:eye,d:tv.scale(d,1/tv.len(d))};}};};`+source('const voyStanding = ','function voyHeightRef(').replace(/^const voyStanding/,'const voyStanding')+source('function voyAim(','const voyWingHomes')+source('function deckPoint(','function deckPan('),c);
 for(const acc of [0,.12,.24]){const h=(x,y)=>plain(vm.runInContext(`trial.battle.acc=${acc};look();(a=>({hdg:Math.atan2(a.dir[2],a.dir[0]),climb:a.climb}))(voyAim(${x},${y},us))`,c)),right=h(437+80,201),back=h(437,201+60),on=h(437,201-60);near(right.hdg,Math.PI/2,.02);assert.equal(right.climb,0);near(Math.abs(back.hdg),Math.PI,.02);near(on.hdg,0,.02);assert.equal(on.climb,0);}
});
// ---- the screen ----
const ctx=(o={})=>{const c=vm.createContext({C,R,console,...o});return c;};
test('the words: how far up or down stands with the heading, and heights beside the marks of the maps',()=>{
 const c=ctx();vm.runInContext(source('const voyCourseText = ','function voyOrderText(')+source('const voyHeightText = ','const voyTagSuffix')+'globalThis.o={voyBarText,voyCourseText,voyClimbText,voyHeightText};',c);
 assert.equal(c.o.voyCourseText({hdg:40*deg}),'進路 40°');assert.equal(c.o.voyCourseText({hdg:40*deg,climb:32*deg}),'進路 40° 上へ32°');assert.equal(c.o.voyClimbText(-10*deg),'下へ10°');assert.equal(c.o.voyClimbText(0),'水平');
 assert.equal(c.o.voyBarText({bar:'shield'}),'水平（下は惑星シールド）');assert.equal(c.o.voyHeightText(1500),'');assert.equal(c.o.voyHeightText(3240),'▲3.2km');assert.equal(c.o.voyHeightText(-42000),'▼42km');
});
test('the sphere is never drawn: only the line of the course and its angle, while the finger rests and a moment after',()=>{
 const f=source('function deckLines(ctx, P) {','// Keys beside the clock');assert.match(f,/voyClimbText\(m\.climb\)/);assert.match(f,/1800/);assert.ok(!/sphere|SPHERE/.test(f.replace(/\/\/[^\n]*/g,'')));
 assert.match(app,/deckPressAt\(e\.clientX, e\.clientY\)/);assert.match(app,/> 7\) \{ deckPressAt\(\);mode = 'rotate';/,'drawn away, the finger turns the view and orders nothing');
});
