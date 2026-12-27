// 2026-12-27 (user「ヘイルファイアの車輪が車輪と認識されてなくて走れない。このタイプの車輪を作れるようにしてそれに直して」; docs/hoop-wheel-2026-12-27.md): the wheel without a hub (part 'wheel' with hoop, Core.HOOP): its shape, its weight, what turns with it, what it stands and
// drives on, how it is placed and kept, and the bundled Hailfire on two of them.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),car=require('./helpers/small-car.cjs'),{settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,near,call,step,look}=flight,M=C.Motion,W=C.MOTION.roll,plain=v=>JSON.parse(JSON.stringify(v));
const wheel=(o={})=>C.normalizeRoundPart({k:'wheel',id:1,c:[0,0,0],s:[8,8,.5],hoop:.85,surfaceNormal:[0,0,1],...o});
// A body hung between hoops of diameter d on arms that hold them at the foot; tilt: how far their tops lean out; at: where along the body the pairs stand.
function vehicle({at=[4],d=6,tilt=0,hoop=.85,drive=false,plate=false}={}){
 const s=C.newShip({...C.HULLS.block,L:3,W:2,H:1.6},'小さな輪の車両','vehicle');s.zoning='parts';s.zoningVersion=1;C.ensurePrimaryHull(s,{newDesign:true}).c=[4,2.4,0];let id=s.nextId;const add=p=>{s.parts.push({id:id++,...p});return id-1;},t=d*(1-hoop)/2,made=[];
 add({k:'chargeStore',c:[3.4,2.4,0],d:1,room:[1,1,1]});add({k:'cockpit',c:[4.8,2.4,0],d:1,room:[1,1,1]});
 for(const x of at)for(const z of [1,-1]){const a=tilt*Math.PI/180,n=[0,-Math.sin(a),z*Math.cos(a)],c=[x,d/2,z*2.8],m={x,z};
  m.wheel=add({k:'wheel',c,s:[d,d,.5],hoop,form:'cylinder',taper:0,exterior:true,surfaceNormal:n});m.arm=add({k:'struct',c:[(x+4)/2,t+.6,z*1.6],s:[Math.abs(x-4)+1,2.2,.6],form:'box',taper:0,exterior:true});
  m.tread=add({k:'struct',c:[x,d/2-d/2*Math.cos(a)+.05,z*(2.8-d/2*Math.sin(a))],s:[.4,.2,.5],form:'box',taper:0,exterior:true,surfaceNormal:n});if(plate)m.plate=add({k:'struct',c:[x,d/2,z*2.8],s:[d*.98,d*.98,.6],form:'arc',arcInner:.9,arcSweep:360,taper:0,exterior:true,surfaceNormal:n});
  if(drive)m.drive=add({k:'wheel',c:[x,d/2-(d/2-t-.35)*Math.cos(a),z*(2.8-(d/2-t-.35)*Math.sin(a))],s:[.7,.7,.3],form:'cylinder',taper:0,exterior:true,surfaceNormal:n});made.push(m);}
 s.groups=[{id:id++,parts:made.flatMap(m=>[m.wheel,m.tread,...(m.plate?[m.plate]:[]),m.arm]),fits:[],groups:[]}];s.nextId=id;settled(C,s);return {s,made};
}

test('its shape is the closed rim alone: volume, bounds, what is inside it and what goes through its opening',()=>{
 const p=wheel(),T=C.structTriangles(p),edges=new Map(),k=i=>[T[i],T[i+1],T[i+2]].map(v=>v.toFixed(4)).join();for(let i=0;i<T.length;i+=9)for(const [a,b]of [[0,3],[3,6],[6,0]]){const u=k(i+a),v=k(i+b);edges.set(u+'>'+v,(edges.get(u+'>'+v)||0)+1);}
 for(const e of edges.keys()){const [a,b]=e.split('>');assert.equal(edges.get(b+'>'+a),edges.get(e),'every edge is shared: closed');}
 const full=Math.PI*16*.5;assert.ok(C.partVolume(p)<full*(1-.85**2)&&C.partVolume(p)>.85*full*(1-.85**2),String(C.partVolume(p)));near(C.partAABB(p),[-4,-4,-.25,4,4,.25],.01);
 assert.equal(C.inPart(p,[0,0,0]),false);assert.equal(C.inPart(p,[0,3.7,0]),true);assert.equal(C.inPart(p,[0,3.35,0]),false);assert.equal(C.inPart(p,[0,3.98,.24]),false,'the edge of the tread is cut off');
 // the point test and the drawn faces are one shape
 let seed=1;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,ray=q=>{const d=[.31,.52,.79];let n=0;for(let i=0;i<T.length;i+=9){const a=[T[i],T[i+1],T[i+2]],u=[0,1,2].map(j=>T[i+3+j]-a[j]),v=[0,1,2].map(j=>T[i+6+j]-a[j]),P=C.cross(d,v),D=C.dot(u,P);if(Math.abs(D)<1e-12)continue;const w=C.sub(q,a),x=C.dot(w,P)/D,Q=C.cross(w,u),y=C.dot(d,Q)/D;if(x>=0&&y>=0&&x+y<=1&&C.dot(v,Q)/D>0)n++;}return n%2===1;};
 for(let i=0;i<1500;i++){const a=rnd()*7,r=3.3+rnd()*.8,q=[Math.cos(a)*r,Math.sin(a)*r,(rnd()-.5)*.6];assert.equal(C.inPart(p,q),ray(q),q.join());}
 near([C.partVolume(wheel({hoop:.95}))/C.partVolume(p)],[(1-.95**2)/(1-.85**2)],.05,'a thinner rim weighs less');
 assert.equal(wheel({hoop:2}).hoop,C.HOOP.max);assert.equal(wheel({hoop:.01}).hoop,C.HOOP.min);assert.equal('hoop'in wheel({hoop:0}),false);assert.equal('hoop'in C.normalizeRoundPart({k:'actuator',s:[1,1,.6],hoop:.8}),false);
 const disc=wheel({hoop:0});assert.equal(C.inPart(disc,[0,0,0]),true,'a wheel with an axle is the disc it was');
});
test('two of them side by side carry and drive a vehicle, upright or leaning, by their own size; what lies in the rim turns, what holds it does not',()=>{
 for(const tilt of [0,12]){const {s,made}=vehicle({tilt,drive:true,plate:true}),r=M.rig(s,true),f=C.rollFigures(s),on=id=>r.links.find(l=>l.parts.includes(id));assert.equal(r.rollWhy,undefined,tilt+'° '+r.rollWhy);assert.equal(r.roll.two,true);assert.deepEqual(plain(r.roll.wheels.map(i=>r.links[i].id)),made.map(m=>m.wheel));
  const R=Math.max(3,r.links.find(l=>l.rim).r);assert.ok(R<3.4);near([f.speedMps],[W.speed*Math.sqrt(R)],1e-6);assert.equal(f.hoop,true);assert.equal(f.circleM,0);
  for(const m of made){assert.equal(on(m.plate).id,m.wheel);assert.equal(on(m.arm),undefined);assert.equal(on(m.drive).in,m.wheel,'the wheel that runs inside goes with it');}}
 assert.deepEqual(plain(C.rollFigures(vehicle({at:[4]}).s)).wheels,2);const four=C.rollFigures(vehicle({at:[1.5,6.5],d:4}).s);assert.equal(four.wheels,4);assert.ok(four.circleM>0,'two pairs steer as axles do');
});
test('one that lies on its side does not drive, and one that leans rolls in a turn by where it touches the ground',()=>{
 const flat=vehicle({at:[1.5,6.5],d:4});for(const p of flat.s.parts)if(p.k==='wheel'){p.surfaceNormal=[0,1,0];p.c[1]=.25;}assert.equal(C.rollFigures(flat.s).why,'axle');assert.ok(C.ROLL_WHY.axle);
 const {s}=vehicle({tilt:12,drive:true}),g=M.rig(s,true),w=M.walker(g),ring=g.links.map((l,i)=>i).filter(i=>g.links[i].rim),R=g.links[ring[0]].r,at=2.8-R*Math.sin(12*Math.PI/180);near([g.roll.track],[2*at],1e-6);M.rolled(w,1,0,.05);
 for(const i of ring)near([Math.abs(w.spun[i])],[.05*at/R],1e-6);g.links.forEach((l,i)=>{if(l.in!=null){const h=g.links.findIndex(q=>q.id===l.in);near([w.spun[i]*l.r],[w.spun[h]*g.links[h].r],1e-9,'the wheel inside runs on its hoop');}});
});
test('a copied hoop set back to a wheel with an axle is placed as one',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),i=app.indexOf('function partPreview(hit){');assert.match(app.slice(i,app.indexOf('\n',i)),/if\(p\.k==='wheel'&&!st\.wheelHoop\)delete p\.hoop;/);assert.match(app,/DESIGN_NEW_KEYS=\[[^\]]*'wheelHoop'/);
});
test('its weight counts in the figures, and the record of the ground battle carries the drive',()=>{
 const a=vehicle(),b=vehicle({hoop:.95}),A=C.computeStats(a.s),B=C.computeStats(b.s);assert.equal(A.floating,0,'held by the arm at its rim');assert.ok(A.mass>B.mass);assert.equal(A.roll.hoop,true);const g=C.groundRecord(a.s,A);assert.equal(g.wheels,true);near([g.speed],[A.roll.speedMps],.006);
 const V=vehicle(),w=V.s.parts.find(p=>p.id===V.made[0].wheel);before=C.rollFigures(V.s);assert.equal(before.wheels,2);w._placementError='support';const after=C.rollFigures(V.s);assert.ok(!after?.wheels||after.why,'a wheel refused where it stands carries nothing: '+JSON.stringify(after));
});
test('it is placed by the face tapped, mirrored, copied, saved and read back',()=>{
 const p={k:'wheel',c:[0,0,0],s:[6,6,.5],hoop:.8},t=.6,q=C.alignStructure(C.normalizeRoundPart(p),{p:[2,1,1.5],n:[0,0,1],kind:'structure'},'surface');near(q.c,[2,1+3-t/2,1.5+.15],1e-9,'its rim passes through the tapped point');near(q.surfaceNormal,[0,0,1],0);
 const under=C.alignStructure(C.normalizeRoundPart(p),{p:[2,1,0],n:[0,-1,0],kind:'structure'},'surface');near(under.c,[2,1-3+t*.4,0],.01,'under a face it hangs by its rim');
 const s=C.newShip({...C.HULLS.block,L:3,W:2,H:1.6},'輪','vehicle');C.ensurePrimaryHull(s,{newDesign:true});const w=C.placePart(s,'wheel',q.c,q.s,q,true),tw=s.parts.find(x=>x.id===w.tw);near([tw.hoop,tw.c[2],tw.surfaceNormal[2]],[.8,-w.c[2],-1],1e-9);
 const o=C.serialize(s),back=C.deserialize(typeof o==='string'?JSON.parse(o):plain(o));assert.deepEqual(back.parts.filter(x=>x.k==='wheel').map(x=>x.hoop),[.8,.8]);
 const old=plain(o);for(const x of old.parts||[])delete x.hoop;if(old.parts)assert.ok(C.deserialize(old).parts.filter(x=>x.k==='wheel').every(x=>!('hoop'in x)));
});
test('the drawing has no hub in it, and is in its own paint',()=>{
 const {s}=vehicle(),g=G.fleetGeometry(s),c=g.center;let seen=0;for(const m of Object.values(g.meshes)){const e=m.geo;if(!e?.ni)continue;for(let i=0;i<e.ni;i+=3){const P=[0,1,2].map(j=>[0,1,2].map(a=>e.pos[e.idx[i+j]*3+a]+(g.localCenter?c[a]:0))),x=P.reduce((n,p)=>n+p[0],0)/3-4,y=P.reduce((n,p)=>n+p[1],0)/3-3,z=Math.abs(P.reduce((n,p)=>n+p[2],0)/3);if(z>2.75&&z<3.1){seen++;assert.ok(Math.hypot(x,y)>2.4,'something in the opening '+[x,y,z]);}}}assert.ok(seen>300);
});
test('structures laid round in a ring are no wheel, and the reason names the part that is one',()=>{
 assert.match(C.ROLL_WHY.few,/フープ・ホイール/);assert.match(C.partDescription('wheel'),/フープ・ホイール/);const en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');for(const t of [C.ROLL_WHY.few,C.ROLL_WHY.axle,C.partDescription('wheel'),app.match(/<p class="note">(中心に車軸の無い輪です。[^<]*)<\/p>/)[1],'車輪の形','車軸のある車輪','フープ・ホイール','内径（直径比）'])assert.ok(en.includes('"'+t+'": "'),t);
});
test('the bundled Hailfire stands on two hoops, drives, turns where it stands and stops',async()=>{
 const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/ig_227/design.json.gz'))))),hoops=s.parts.filter(p=>C.isHoopWheel(p));assert.equal(hoops.length,2);const t=await flight.start(s),k=t.walk?.w,L=t.rig.rig.links,ring=hoops.map(p=>L.findIndex(l=>l.id===p.id));assert.ok(k?.wheels);
 for(const p of s.parts)if(/^(輪|フープ)/.test(p.label||''))assert.ok(ring.some(i=>L[i].parts.includes(p.id)),p.label+' turns with its hoop');assert.ok(!s.parts.some(p=>/^接地輪/.test(p.label||'')),'nothing of the old contact wheels is left');for(const p of s.parts)if(/^駆動部/.test(p.label||''))assert.ok(!ring.some(i=>L[i].parts.includes(p.id)),p.label+' does not');
 near([k.speed*3.6],[169.2],.1);look([1,0,0]);step(1);let p=[...t.P];t.throttle=1;const spun=ring.map(()=>0),was=ring.map(i=>k.spun[i]);step(4,{each:()=>ring.forEach((i,j)=>{let d=k.spun[i]-was[j];if(d<-Math.PI)d+=2*Math.PI;if(d>Math.PI)d-=2*Math.PI;spun[j]+=d;was[j]=k.spun[i];})});const way=C.len(C.sub(t.P,p));near(spun.map((a,j)=>a*L[ring[j]].r),[way,way],.02,'its hoops roll without slipping');near([t.vf],[W.accel*4],1e-6);
 t.throttle=0;step(4);assert.equal(t.vf,0);t.rudder=2;step(1.5);p=[...t.P];const h=call('trialAttitude').heading;step(1);near([(call('trialAttitude').heading-h+540)%360-180],[45],.5,'°/s');near(t.P,p,.1,'where it stands');flight.stop();
});
test('in the ground battle the Hailfire drives at the speed of its record, its picture keeps to the place the battle has it, its hoops roll and it stands when halted',async()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),{x,run}=flight,line=a=>{const i=app.indexOf(a);assert.ok(i>=0,a);return app.slice(i,app.indexOf('\n',i))+'\n';},fn=a=>{const i=app.indexOf(a);assert.ok(i>=0,a);return app.slice(i,app.indexOf('\n}\n',i)+2)+'\n';};
 const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/ig_227/design.json.gz')))));await flight.start(s);x.rig=M.rig(s,true);
 const out=run(`(()=>{const gs={speed:1};${['const gsWrap =','const gsR =','const gsAt =','const gsMap ='].map(line).join('')}const fresh=f=>({w:C.Motion.walker(rig),F:trialFrame([Math.cos(f.h),0,Math.sin(f.h)],tv.norm(gsAt(f.x,f.y,0))),G:gsAt(f.x,f.y,0),floor:()=>[0,0]}),gsPose=()=>{},gsRaise=f=>{f.walk=fresh(f);};${fn('function gsRoll(')}${fn('function gsWalk(')}
  const G=Ground,b=G.createBattle({seed:5,planet:{kind:2},land:{at:()=>[100,null]},sides:[{faction:'cis',role:'attack',forces:[{kind:'veh',key:'dv_ig_227',n:4,name:'w'}],lift:null},{faction:'empire',role:'defend',forces:[{kind:'inf',name:'g',troops:10}]}]}),u=b.units.find(u=>u.side===0),foe=b.units.find(u=>u.side===1);
  const prof={drive:u.prof.drive,speed:u.prof.speedMs,turn:u.prof.turn,ref:u.prof.ref};u.go=null;u.pos=[600,1000];u.heading=0;u.path=null;G.lineUp(b,true);G.start(b);
  const F=new Map(u.line.map(q=>{const f={x:q.x,y:q.y,h:q.h,g:{u}};f.walk=fresh(f);return [q,f];})),drive=sec=>{const r={path:0,core:0,top:0,far:0};for(let i=0;i<sec;i++){foe.pos=[2995,5];foe.sight=1;foe.sup=1;G.step(b,1);u.line.forEach(q=>{const f=F.get(q),v=Math.hypot(q.x-q.px,q.y-q.py);r.core+=v;r.top=Math.max(r.top,v);for(let j=1;j<=15;j++){const k=j/15,a=[f.x,f.y];gsWalk(f,q.px+(q.x-q.px)*k,q.py+(q.y-q.py)*k,gsWrap(q.ph+gsWrap(q.h-q.ph)*k),1/15,v);r.path+=Math.hypot(f.x-a[0],f.y-a[1]);r.far=Math.max(r.far,Math.hypot(f.x-q.x,f.y-q.y));}});}r.off=Math.max(...u.line.map(q=>Math.hypot(F.get(q).x-q.x,F.get(q).y-q.y)));const w=F.get(u.line[0]).walk.w;r.spun=w.rig.roll.wheels.map(i=>w.spun[i]);r.at=u.pos.slice();return r;};
  const out=[prof];for(const to of [[1200,1000],[1200,1300]]){G.order(b,u.id,{type:'move',to});out.push(drive(70),drive(15));}return out;})()`);
 if(process.env.KS_PRINT)console.log(JSON.stringify(out,null,1));
 assert.deepEqual([out[0].drive,out[0].speed,out[0].turn],['wheels',47,45]);for(const i of [1,3]){const r=out[i];assert.ok(r.core>400,'it drove '+JSON.stringify(r));assert.ok(Math.abs(r.path-r.core)<.05*r.core&&r.off<.1,JSON.stringify(r));assert.ok(r.spun.length===2&&r.spun.every(v=>v),'both hoops turned');}
 for(const i of [2,4])assert.ok(out[i].path<.1,'halted it stands');flight.stop();
});
