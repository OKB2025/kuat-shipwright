// 2026-12-24 (user「実際にこうやって動かされるAT-ATとできるように各パーツを実装して。また武装は上のレーザーと下のレーザーで別に撃て、この映像と同様の撃ち方、動き方が出来る別パーツ。もしくは砲旋回用の
// パーツを作って」): the drawing of what joints and mounts move. The meshes of a design stay as they were; each link (Core Motion.rig) names the spans of them it carries, and a posed ship is drawn span by span,
// every link where Core Motion.place puts it. Checked on the small walker of tests/helpers/small-walker.cjs with both renderers, and against the trial's own reading of its guns (js/app.js).
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,near}=flight,M=C.Motion,I=[1,0,0,0,1,0,0,0,1];
const linkOf=(rig,id)=>rig.links.findIndex(l=>l.id===id),corner=(g,i)=>{const k=g.idx[i]*3;return [g.pos[k],g.pos[k+1],g.pos[k+2]];};

// The small walker with a turret of its own drive and a missile launcher on its head too.
function walker(options){
 const w=smallWalker(C,options),set=f=>{const id=w.s.nextId++;w.s.fits.push({id,a:2,ped:0,base:0,low:0,n:[0,1,0],...f});w.part(w.neck).motion.members.fits.push(id);return id;};
 w.turret=set({k:'cturret',p:[8.7,6.2,0]});w.missiles=set({k:'cmsl',p:[9.7,6.2,0]});settled(C,w.s);return w;
}
// Where a part or a fitting is drawn at most: its own box, or for a fitting the room it takes round its place.
const lies=(w,id,v)=>{const p=w.part(id);if(p){const n=p.surfaceNormal,half=p.k==='struct'?[p.s[0]/2,p.s[2]/2,p.s[1]/2]:n?n.map(q=>(Math.abs(q)>.5?p.s[2]:p.s[0])/2):[p.d/2+.3,p.d/2+.3,p.d/2+.3];return v.every((q,a)=>Math.abs(q-p.c[a])<=half[a]+.02);}const f=w.fit(id);return v.every((q,a)=>Math.abs(q-f.p[a])<=[1.5,.75,f.k==='claser'?.2:.75][a]);};

// The two renderers without a screen: what each draws, as calls with the mesh, the spans left out of it and the place it is put at.
function webgl(data,unit){
 const calls=[],points={},r=Object.create(G.Renderer.prototype);r.canvas={width:32,height:32,clientWidth:32,clientHeight:32};r.gl=new Proxy({},{get:(t,k)=>k==='isContextLost'?()=>false:()=>{}});r.off=[9,8,7];r.meshes={};r.cam={target:[0,0,0],fov:.72};r.look={shadow:false};
 r.eye=()=>[0,0,100];r.upload=function(name,geo){this.meshes[name]={count:geo.ni,geo};};r.setLights=r.drawRays=r.drawLines=r.drawPoints=()=>{};r.setPoints=(name,at)=>{points[name]=[...at];};
 r.drawSpans=function(name){const m=this.meshes[name];if(m?.count)calls.push({name,geo:m.geo,hidden:this.hidden?.[name]||[],off:[...this.off],center:[...(this.modelCenter||[0,0,0])],rot:[...(this.modelRot||I)]});};
 const asset=r.loadFleet('test',data);r.drawFleet({VP:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],eye:r.eye()},{fleet:[{key:'test',...unit}]});return {calls,points,asset,r};
}
function software(data,unit){
 const canvas={width:8,height:8,clientWidth:8,clientHeight:8,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})},calls=[],r=new G.CompatRenderer(canvas);r.matrices=()=>({VP:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]});r.paintLines=()=>{};
 r.rasterMesh=function(geo,name,alpha,clip,at){if(geo?.ni)calls.push({name,geo,hidden:this._frame.hidden?.[name]||[],off:[...at.off],center:[...at.center],rot:[...at.rot]});};r.loadFleet('test',data);r.draw({fleet:[{key:'test',...unit}]});return {calls};
}
const world=(c,v)=>C.add(c.off,M.ap(c.rot,C.sub(v,c.center)));
// The triangles a call draws: its mesh without the spans left out.
function drawn(c){const o=[];let at=0;for(const [s,n]of [...c.hidden].sort((a,b)=>a[0]-b[0])){for(let i=at;i<s;i+=3)o.push(i);at=Math.max(at,s+n);}for(let i=at;i<c.geo.ni;i+=3)o.push(i);return o;}

// Legs, head and guns all turned, and one barrel run back.
function posed(w,rig,{recoil=.6}={}){
 const s=[];for(const [i,l]of w.legs.entries()){s[linkOf(rig,l.hip)]=[30,-12,-7,4][i];s[linkOf(rig,l.knee)]=[-50,30,-20,0][i];s[linkOf(rig,l.ankle)]=[20,-18,27,-4][i];}
 s[linkOf(rig,w.neck)]={yaw:20*M.RAD,el:10*M.RAD};s[linkOf(rig,w.chin[0])]={yaw:-5*M.RAD,el:-10*M.RAD};s[linkOf(rig,w.cheek[1])]={yaw:12*M.RAD,el:25*M.RAD};s[linkOf(rig,w.low[1])]=recoil;return M.place(rig,[],s);
}

test('every triangle is drawn once: a moved one with the link whose part it belongs to, at the place Core gives it, all others where they were built',()=>{
 const w=walker(),place={pos:[10,20,30],rot:[0,1,0,-1,0,0,0,0,1]};
 for(const trial of [true,false]){const g=G.fleetGeometry(w.s,{trial}),rig=g.rig,T=posed(w,rig);assert.equal(g.links.length,rig.links.length);if(trial)g.surfaceTurrets=true;/* the turning turrets are drawn too, without a trial to give their places */
  // Whose a triangle is, told by where it lies: in the box of a part (or round a fitting) that a link carries, or of one that nothing carries (-1). Turrets have meshes of their own and are looked up by name.
  const still=[...w.s.parts,...w.s.fits].map(p=>p.id).filter(id=>!rig.links.some(l=>l.parts.includes(id)||l.fits.includes(id))),meshes=Object.entries(g.meshes).filter(([n,m])=>m.geo?.ni&&n!=='trialTarget').map(([name,{geo}])=>{
   const turret=g.turrets?.find(t=>t.mesh===name),holds=(ids,v)=>ids.some(id=>v.every(q=>lies(w,id,q))),whose=[];for(let i=0;i<geo.ni;i+=3){const v=[0,1,2].map(k=>corner(geo,i+k));whose.push(turret?[turret.link]:[...rig.links.flatMap((l,k)=>holds([...l.parts,...l.fits],v)?[k]:[]),...(holds(still,v)?[-1]:[])]);}return {name,geo,whose};});assert.ok(meshes.length>=3);
  for(const [kind,draw]of [['WebGL',webgl],['software',software]])for(const at of [undefined,T]){const {calls}=draw(g,{...place,links:at});
   for(const {name,geo,whose}of meshes){const own=calls.filter(c=>c.geo===geo),seen=new Uint8Array(geo.ni/3);assert.ok(at||own.length===1,`${kind} ${name}: a ship as built is drawn in one call for each mesh`);
    for(const c of own)for(const i of drawn(c)){seen[i/3]++;const v=[0,1,2].map(k=>corner(geo,i+k)),stands=l=>v.every(q=>C.len(C.sub(world(c,q),C.add(place.pos,M.ap(place.rot,C.sub(at&&l>=0?M.at(T[l],q):q,g.center)))))<1e-4);
     if(!whose[i/3].some(stands))assert.fail(`${kind} ${name} ${i}: ${JSON.stringify(v)} of link ${whose[i/3]}`);}
    assert.ok(seen.every(n=>n===1),`${kind} ${name}: ${seen.filter(n=>n!==1).length} triangles drawn not once`);}}}
});

test('linkTransform and linkSet: the place of a link for points and directions, and nothing to do for a ship without links or as built',()=>{
 const w=walker(),g=G.fleetGeometry(w.s),T=posed(w,g.rig),v=[7.1,2.2,-1.3];for(const q of T){const X=G.linkTransform(q);near(X.point(v),M.at(q,v),1e-9);near(X.direction([0,1,0]),M.ap(q.R,[0,1,0]),1e-9);near(X.rot,[...q.R],0);}
 // A turret of its own drive on the head casts its shadow from there: its meshes are spans of the head's link as well (the shadow map draws every mesh by its spans).
 {const a=G.fleetGeometry(w.s,{trial:true}),t=a.turrets.find(t=>t.id===w.turret),spans=a.links[t.link].spans;assert.equal(t.link,linkOf(a.rig,w.neck));for(const n of [t.mesh,t.bodyMesh,t.baseMesh].filter(n=>a.meshes[n]?.geo?.ni))assert.deepEqual([...spans[n]].map(q=>[...q]),[[0,a.meshes[n].geo.ni]],n);}
 const still=G.linkTransform();near(still.point(v),v,0);near(still.direction(v),v,0);const place={rot:I,off:[0,0,0],center:[0,0,0]};
 assert.equal(G.linkSet(g,undefined,place),null);assert.equal(G.linkSet({meshes:{}},T,place),null);assert.equal(G.linkSet(g,T,place).list.length,g.links.length);
 // Every link's box holds what it draws: the parts it carries, not those of the links beyond it.
 const foot=g.links[linkOf(g.rig,w.legs[0].ankle)].box;near(foot,[5.95,0,1.55,7.25,1.05,2.85],1e-3,'ankle and foot');assert.ok(g.links[linkOf(g.rig,w.neck)].box[3]<10.4,'the head ends before its guns do');
 // An engine on a moving part glows where the part has gone.
 const l=linkOf(g.rig,w.neck),p=[8.2,5.4,.3];g.links[l].glow=[...p,1];const {points}=webgl(g,{pos:[1,2,3],rot:I,links:T,glow:1});near(points.fleetGlow.slice(0,3),C.add([1,2,3],C.sub(M.at(T[l],p),g.center)),1e-4,'glow');
});

test('what moves adds nothing to the meshes, and a design with no joint or mount has no links at all',()=>{
 const bytes=g=>Object.entries(g.meshes).filter(([,m])=>m.geo?.ni).map(([n,{geo}])=>[n,geo.ni,...['pos','nor','uv','col','idx'].map(k=>Buffer.from(geo[k].buffer,geo[k].byteOffset,geo[k].byteLength).toString('base64'))]);
 for(const trial of [true,false]){const w=walker(),g=G.fleetGeometry(w.s,{trial}),v=walker();for(const p of v.s.parts)if(C.isMoverPart(p))p.motion={members:{parts:[],fits:[]}};for(const f of v.s.fits)if(f.fire)delete f.fire.recoil;const h=G.fleetGeometry(v.s,{trial});
  assert.deepEqual(bytes(h),bytes(g));assert.deepEqual(Object.keys(h.links.find((l,i)=>h.rig.links[i].id===v.neck).spans),['struct'],'the mount alone');assert.equal(h.turrets?.some(t=>t.link!=null)??false,false);
  // The same shapes without anything that turns: the discs of the joints and mounts left out, and no barrel that runs back.
  v.s.parts=v.s.parts.filter(p=>!C.isMoverPart(p));v.s.groups=[];const n=G.fleetGeometry(v.s,{trial});assert.equal('links' in n||'rig' in n,false);assert.ok([...(n.turrets||[]),...(n.launchers||[])].every(t=>!('link' in t)));if(trial)assert.equal('link' in n.eyes.cockpit,false);}
});

test('with the head turned 20° the drawn muzzle, the start of the bolt and the line of the gun agree, and the turret, the missiles and the pilot\'s eye go with the head',async()=>{
 const w=walker(),t=await flight.start(w.s),g=t.asset.geometry,rig=g.rig,neck=linkOf(rig,w.neck),P=[5,6,7],R=[0,1,0,-1,0,0,0,0,1],aside=[];aside[neck]={yaw:20*M.RAD,el:0};
 // The trial reads its guns off the placements (trialPoseLinkMounts); a shot of each is worked out as when it fires (trialGunnery).
 const stand=T=>{t.walk=null;t.rig.T=T;t.P=P;t.R=R;flight.call('trialPoseLinkMounts');},shot=q=>{flight.x.gun=q;return flight.run('(()=>{gun.bd=trialBarrel(gun,gun.yaw,gun.el);gun.oW=trialApply(trial.R,tv.sub(gun.origin,trial.asset.geometry.center));const way=trialApply(trial.R,gun.bd);return {way,from:tv.add(trial.P,gun.oW),base:trialShotGeometry(gun,way).base};})()');};
 // The head alone 20° to port: that is where every gun on it looks.
 stand(M.place(rig,[],aside));for(const q of t.turrets)near(shot(q).way,M.ap(R,[Math.cos(20*M.RAD),0,-Math.sin(20*M.RAD)]),1e-9,q.name);
 const T=posed(w,rig,{recoil:0});stand(T);const {calls}=webgl(g,{pos:P,rot:R,links:T,turrets:t.turrets.filter(q=>q.mesh)});
 for(const id of [...w.low,...w.up]){const q=t.turrets.find(q=>q.id===id),geo=g.meshes.fits.geo,s=shot(q);assert.equal(rig.links[q.link].fits[0],id);
  // The middle of the drawn muzzle: of the corners farthest ahead in the gun as built.
  let far=-Infinity,ends=[];for(const [a,n]of g.links[q.link].spans.fits)for(let i=a;i<a+n;i++){const v=corner(geo,i);if(v[0]>far+1e-4){far=v[0];ends=[];}if(v[0]>far-1e-4)ends.push([v,i]);}
  const call=calls.find(c=>c.geo===geo&&drawn(c).includes(ends[0][1]-ends[0][1]%3)),muzzle=world(call,[0,1,2].map(k=>(Math.min(...ends.map(([v])=>v[k]))+Math.max(...ends.map(([v])=>v[k])))/2)),off=p=>{const d=C.sub(p,s.from),along=C.dot(d,s.way);return {along,off:C.len(C.sub(d,C.mul(s.way,along)))};},a=off(muzzle),b=off(s.base);
  assert.ok(a.off<.25*q.hm+.01,`${id}: the muzzle ${a.off} m off the line of a gun ${q.hm} m high`);assert.ok(b.off<1e-6&&b.along>a.along-.05&&b.along<a.along+.3,`${id}: the bolt starts ${b.along-a.along} m from the muzzle`);}
 // The turret of its own drive stands on the turned head and is drawn there, its place given by the trial or worked out from the links alone.
 const q=t.turrets.find(q=>q.id===w.turret),top=g.meshes[q.mesh].geo,v=corner(top,0),head=T[neck],stands=C.add(P,M.ap(R,C.sub(M.at(head,v),g.center)));assert.equal(q.link,neck);near(world(calls.find(c=>c.geo===top),v),stands,1e-4,'turret of the trial');
 for(const draw of [webgl,software])near(world(draw({...g,surfaceTurrets:true},{pos:P,rot:R,links:T}).calls.find(c=>c.geo===top),v),stands,1e-4,'turret of a ship in a fleet');
 const l=t.launchers.find(l=>l.id===w.missiles),l0=g.launchers.find(l=>l.id===w.missiles);assert.equal(l0.link,neck);l.muzzles.forEach((m,i)=>near(m,M.at(head,l0.muzzles[i]),1e-9));near(l.axis,M.ap(head.R,[1,0,0]),1e-9);
 assert.equal(g.eyes.cockpit.link,neck);t.camMode='cockpit';near(flight.call('trialCockpitEye').pos,M.ap(R,C.sub(M.at(head,g.eyes.cockpit.pos),g.center)),1e-9);assert.ok(w.part(w.seat).c.every((c,a)=>Math.abs(c-g.eyes.cockpit.pos[a])<1.2));flight.stop();
 // Taps on the outside choose the head's shell and not the seat in it: the eye goes with the shell round the seat all the same. A seat in the body does not.
 const list=w.part(w.neck).motion.members;list.parts=list.parts.filter(id=>id!==w.seat);let eye=G.fleetGeometry(w.s,{trial:true});assert.equal(eye.eyes.cockpit.link,linkOf(eye.rig,w.neck));assert.equal(M.owners(w.s).part.has(w.seat),false);w.part(w.seat).c=[5,5.2,0];eye=G.fleetGeometry(settled(C,w.s),{trial:true});assert.equal('link'in eye.eyes.cockpit,false);
});
