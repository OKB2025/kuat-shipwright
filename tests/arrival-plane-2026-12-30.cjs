// 2026-12-30 (user「リアルスペースの停止位置を選べるようにして。くる方向を面と考えて面と垂直な線を引いて選ぶ形」; docs/arrival-plane-2026-12-30.md): a task group's way out of hyperspace may lie over or under the battle plane.
// With no height chosen everything is as it was; with one, what bars the way is judged by where it is.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const P=require('./helpers/user-dreadnought.cjs').design(C).profile;
function world(region='naboo',n=1){
 const fleet=k=>[{design:k,air:[],ground:[],troops:0}],w=R.createWorld({region,seed:5,sensors:true,designs:['own','enemy'].map(key=>({key,name:key,p:JSON.parse(JSON.stringify(P)),info:{capital:false,sensor:1}})),sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[Array.from({length:n},()=>({design:'own',air:[],ground:[],troops:0})),fleet('enemy')]});
 const home=w.sector.systems.findIndex(s=>s.gal===region),us=[...w.units.values()].filter(u=>u.side===0),e=[...w.units.values()].find(u=>u.side===1),of=u=>[...w.groups.values()].find(g=>g.units.includes(u.id));
 const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];return {w,home,other,us,e,g:of(us[0]),h:of(e)};
}
const put=(w,g,u,sys,pos)=>{g.sys=sys;g.transit=null;g.inbound=null;g.order={type:'hold'};Object.assign(u,{sys,pos,velocity:[0,0,0],warp:null,jump:null});};
const near=(a,b,d,why)=>assert.ok(Math.abs(a-b)<=d,`${why}: ${a} / ${b}`);
const go=(x,o)=>{const {w,g,home,other}=x;if(o)assert.equal(R.setArrival(w,g.id,o),true);g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);const l=R.arrivalLine(w,0,home,x.dir,0),p=x.us[0].pos;return {t:p[0]*x.dir[0]+p[2]*x.dir[2],off:p[0]*l.right[0]+p[2]*l.right[2],y:p[1]};};
const start=(region,foe=[0,0,0],known=true)=>{const x=world(region);put(x.w,x.g,x.us[0],x.other,[0,0,0]);const a=x.w.sector.systems[x.other].pos,b=x.w.sector.systems[x.home].pos;x.dir=C.norm([a[0]-b[0],0,a[1]-b[1]]);
 if(foe){put(x.w,x.h,x.e,x.home,foe.slice());if(known)(x.w.sides[0].tc||=new Map()).set(x.e.id,{sys:x.home,st:2,cap:2,pos:foe.slice(),est:foe.slice(),t:x.w.time});}else put(x.w,x.h,x.e,x.other,[3e6,0,0]);return x;};

test('in the plane the rule for heights says what the old one says: the planet and the moons',()=>{
 for(const region of ['naboo','corellia','kuat','yavin']){const {w}=world(region);for(const s of w.sector.systems){const sc=R.systemScene(w,s.id);if(sc.noBody)continue;
  for(let i=-24;i<=24;i++){const off=sc.bodyRadius*i/10;assert.equal(R.arriveOver(sc.bodyRadius,sc.center[1],off,0),Math.abs(off)<=sc.bodyRadius,s.name+' '+off);}
  for(const m of sc.moons)for(let i=-24;i<=24;i++){const k=m.radius*2;assert.equal(R.arriveOver(k,m.pos[1],k*i/10.5,0),Math.abs(k*i/10.5)<=k,m.name);}}}
});
test('the reach shrinks as the line goes up, and never grows again',()=>{
 const r=6e6,cy=-6.24e6;for(const off of [0,2e6,5e6]){let was=true;for(let y=0;y<=6e6;y+=5e4){const now=R.arriveOver(r,cy,off,y);assert.ok(was||!now,`${off} ${y}`);was=now;}assert.equal(was,false);}
 assert.equal(R.arriveOver(r,cy,0,2.41e6),true);assert.equal(R.arriveOver(r,cy,0,2.42e6),false);assert.equal(R.arriveOver(r,cy,6.1e6,-1e6),false);assert.equal(R.arriveOver(r,cy,5.9e6,-1e6),true);
});
test('no height, or a height of 0, comes out where it did',()=>{
 const a=go(start('naboo'),{stop:7e6,offset:3e6}),b=go(start('naboo'),{stop:7e6,offset:3e6,height:0});assert.deepEqual(a,b);assert.ok(Math.abs(a.y)<2000);
 const x=start('naboo');R.setArrival(x.w,x.g.id,{height:0,stop:7e6});assert.equal('height' in x.g.arrive,false);assert.equal(R.setArrival(x.w,x.g.id,{height:NaN}),false);
});
test('over the planet it stops beyond it, at the height chosen; in the plane it cannot',()=>{
 const low=go(start('naboo',null),{stop:-8e6});near(low.t,0,3e6,'held at the middle');assert.ok(low.t>-1e3);
 const x=start('naboo',null),o=(R.setArrival(x.w,x.g.id,{stop:-8e6,height:3e6}),R.arrivalOptions(x.w,x.g.id,x.home));assert.equal(o.stop,-8e6);assert.equal(o.blocks.length,0);assert.equal(o.from,x.other);
 const up=go(x);near(up.y,3e6,2000,'height');assert.ok(up.t<-5e6,'beyond: '+up.t);
 const just=R.arrivalLine(x.w,0,x.home,x.dir,0,0,2.3e6);assert.ok(just.min<-4e7);near(just.blocks[0].clear,2.417e6,2e3,'what clears it');
 let was=0;for(const y of [0,1e4,6e4,1e6,2e6,2.4e6]){const m=R.arrivalLine(x.w,0,x.home,x.dir,0,0,y).min;assert.ok(m<was||y===0&&m===0,y+': '+m);was=m;const need=R.arriveNeeds(-m,just.blocks[0].clear);if(m>-4e7)near(need,y,2,'the height it takes');}
});
test('a line under the plane never ends in the planet',()=>{
 const x=start('naboo',null),sc=R.systemScene(x.w,x.home);for(const y of [-3e5,-1e6,-3e6,-6e6,-1.1e7])for(const lat of [0,3e6,5.9e6,6.05e6,8e6]){const l=R.arrivalLine(x.w,0,x.home,x.dir,lat,0,y);for(const t of [l.min,(l.min+l.edge)/2,l.edge]){const p=[l.dir[0]*t+l.right[0]*l.lat,l.y,l.dir[2]*t+l.right[2]*l.lat];assert.ok(C.len(C.sub(p,sc.center))>sc.bodyRadius+8e4-1,`${y} ${lat} ${t}`);}}
 const [lo,hi]=R.arrivalHeights(x.w,x.home);assert.ok(lo<-1e7&&hi>1e7);assert.equal(R.arrivalLine(x.w,0,x.home,x.dir,0,0,1e9).y,hi);
});
test('a moon bars its line in the plane and is passed over 450 km up',()=>{
 let n=0;for(const region of ['naboo','corellia']){const x=start(region,null),sc=R.systemScene(x.w,x.home);for(const m of sc.moons){const r=C.sub(m.pos,sc.center),l0=R.arrivalLine(x.w,0,x.home,x.dir),off=r[0]*l0.right[0]+r[2]*l0.right[2];
  const at=y=>R.arrivalLine(x.w,0,x.home,x.dir,off,0,y).blocks.some(b=>b.id===m.id);assert.equal(at(null),true);assert.equal(at(1e3),true);assert.equal(at(5e5),false);n++;}}assert.ok(n>=3);
});
test('an enemy that is known bars the way at its own height only, and one that is not known stops only who meets it',()=>{
 const foe=[0,0,0],x=start('naboo',foe),flat=R.arrivalLine(x.w,0,x.home,x.dir,0,0,1e4),over=R.arrivalLine(x.w,0,x.home,x.dir,0,0,6e4);assert.ok(flat.blocks.some(b=>b.kind==='convoy'));near(flat.blocks.find(b=>b.kind==='convoy').clear,15000,1,'over it');assert.equal(over.blocks.some(b=>b.kind==='convoy'),false);
 // unknown, in the way of a stop beyond it (8,000 km to the side of the planet, where the line is open)
 const l=R.arrivalLine(x.w,0,x.home,x.dir,8e6),q=[l.right[0]*8e6,0,l.right[2]*8e6],y0=start('naboo',q,false);go(y0,{offset:8e6,stop:-2e6});assert.equal(y0.us[0].emergencyStop,y0.w.time,'in the plane it meets it');
 const y1=start('naboo',q,false);go(y1,{offset:8e6,stop:-2e6,height:1e5});assert.equal(y1.us[0].emergencyStop,undefined,'100 km over it, it does not');near(y1.us[0].pos[1],1e5,2000,'height');
 const y2=start('naboo',[q[0],1e5,q[2]],false);go(y2,{offset:8e6,stop:-2e6,height:1e5});assert.equal(y2.us[0].emergencyStop,y2.w.time,'one at that height it meets');
});
test('a gravity well is cut at the height of the line',()=>{
 const x=start('naboo',null),sc=R.systemScene(x.w,x.home);sc.wells=[{id:x.us[0].id,side:0,center:[0,0,0],radius:1e6,g0:9.8}];const Rw=C.jumpExclusionRadius(sc.wells[0]);
 const t=y=>R.wellOnLine(x.w,x.home,x.dir,8e5,0,y)?.t??null;assert.equal(t(0),t(undefined));assert.ok(t(0)>t(Rw*.8));assert.equal(t(Rw*1.01),null);assert.equal(R.arrivalLine(x.w,0,x.home,x.dir,8e5,0,Rw*1.01).blocks.some(b=>b.kind==='well'),false);
});
test('groups that come in together at one height keep their places beside each other',()=>{
 const x=start('naboo',null),{w,g,us,home,other}=x,d=[];const h=JSON.parse(JSON.stringify({...g,id:'second',units:['second-1']}));const u2={...us[0],id:'second-1',group:'second',pos:[0,0,0],velocity:[0,0,0],squads:[]};w.units.set(u2.id,u2);w.groups.set(h.id,h);h.flag=u2.id;
 for(const q of [g,h]){assert.ok(R.setArrival(w,q.id,{stop:5e6,height:2e6,dest:home}));q.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,q);d.push(w.units.get(q.units[0]).pos);}
 near(d[0][1],2e6,3000,'first');near(d[1][1],2e6,3000,'second');assert.ok(Math.hypot(d[0][0]-d[1][0],d[0][2]-d[1][2])>4000,'apart');
});
test('a place chosen for the end of the route stands over a stop on the way; one for elsewhere does not',()=>{
 const x=start('naboo',null),{w,g,home,other}=x,far=w.sector.systems.findIndex((s,i)=>i!==home&&i!==other);
 R.setArrival(w,g.id,{stop:9e6,height:1e6,dest:far});g.navigation={version:1,final:far,stop:home,remaining:[far],waiting:false};go(x);assert.equal(g.arrive?.height,1e6);assert.ok(Math.abs(x.us[0].pos[1])<3000,'not used on the way');
 const y=start('naboo',null);R.setArrival(y.w,y.g.id,{stop:9e6,dest:far});go(y);assert.equal(y.g.arrive,undefined);
});
test('far over or under its way a group is off the lane, as far beside it',()=>{
 const x=start('naboo',null),off=o=>R.jumpOffLane(x.w,{...x.g,units:[],flag:null,arrive:{...o,dest:x.home}},{route:{path:[x.other,x.home]},dest:x.home});
 assert.equal(off({offset:1e6}),false);assert.equal(off({height:1e6}),false);assert.equal(off({height:3e6}),true);assert.equal(off({height:-3e6}),true);assert.equal(off({offset:3e6}),true);assert.equal(off({offset:1.5e6,height:1.5e6}),true);
});
test('what the picture shows: only what the side knows of',()=>{
 const x=start('naboo',[2e4,0,0],false),m=()=>R.arrivalMarks(x.w,0,x.home,x.dir);assert.equal(m().ships.length,0);(x.w.sides[0].tc||=new Map()).set(x.e.id,{sys:x.home,st:2,cap:2,pos:[2e4,0,0],est:[2e4,0,0],t:x.w.time});assert.equal(m().ships.length,1);assert.equal(m().moons.length,2);near(m().body.y,-6.24e6,1,'the planet');
});
test('left to itself a group come out over the plane goes down to it; told to stay it does not',()=>{
 const run=type=>{const x=start('naboo',[0,0,0],false);go(x,{stop:2e5,height:5e5});x.g.order={type};for(let i=0;i<600;i++)R.tick(x.w,.25);return x.us[0].pos[1];};const a=run('auto'),h=run('hold');assert.ok(a<3e5,'down: '+a);assert.ok(h>4.8e5,'stays: '+h);
});
test('over an enemy, and out behind it',()=>{
 const x=start('naboo',[0,0,0]);R.setArrival(x.w,x.g.id,{stop:-9e4,height:6e4});assert.equal(R.arrivalOptions(x.w,x.g.id,x.home).stop,-9e4);const p=go(x);near(p.y,6e4,2000,'over it');assert.ok(p.t<0,'behind it: '+p.t);assert.equal(x.us[0].emergencyStop,undefined);
});
