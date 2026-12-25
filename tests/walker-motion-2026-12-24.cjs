// 2026-12-24 (user「実際にこうやって動かされるAT-ATとできるように各パーツを実装して。また武装は上のレーザーと下のレーザーで別に撃て、この映像と同様の撃ち方、動き方が出来る別パーツ。もしくは砲旋回用の
// パーツを作って」, with a recording of a walking AT-AT): an actuator is a joint that turns the parts beyond it, a traverse mount turns what stands on it, and a vehicle whose joints make legs that reach the
// ground walks on them (Core Motion). This file holds the settings, what moves with what, the placements against positions worked out by hand, and the walk itself, on a small walker of plain parts.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{smallWalker,settled}=require('./helpers/small-walker.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x=vm.createContext({console,performance,structuredClone,setTimeout,clearTimeout,TextEncoder,TextDecoder});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
const C=vm.runInContext('Core',x),M=C.Motion,plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e,text='')=>{const p=[...a];assert.ok(p.length===b.length&&p.every((v,i)=>Math.abs(v-b[i])<=e),`${text} ${p.map(v=>+v.toFixed(5))} ≠ ${b}`);};
const open=o=>C.deserialize(plain(o)),saved=s=>plain(C.serialize(s)),linkOf=(r,id)=>r.links.findIndex(l=>l.id===id);

test('a joint and a gun mount keep only settings that can be, and turn by the standard ranges without any',()=>{
 assert.equal(C.isMoverPart({k:'actuator'})&&C.isMoverPart({k:'traverse'}),true);assert.equal(C.isMoverPart({k:'wheel'})||C.isMoverPart({k:'struct'}),false);
 const keep=(k,m)=>{const o=C.normalizeMotion(k,m);return o===undefined?null:plain(o);};
 assert.deepEqual(keep('actuator',{lo:-200,hi:300}),{lo:-180,hi:180});assert.deepEqual(keep('actuator',{lo:20,hi:-5}),{lo:0,hi:0},'a joint always reaches the place it was built in');
 assert.deepEqual(keep('traverse',{left:200,right:-3,up:100,down:95,rate:900,lo:4}),{left:180,right:0,up:90,down:90,rate:360});assert.deepEqual(keep('traverse',{rate:.2}),{rate:1});
 for(const [k,m] of [['struct',{lo:-5}],['wheel',{lo:-5}],['actuator',{}],['actuator',{lo:'3',hi:NaN,members:null}],['actuator',null]])assert.equal(keep(k,m),null,`${k} ${JSON.stringify(m)}`);
 assert.deepEqual(keep('actuator',{members:{parts:[3,3,-1,'x',2.5],fits:[9]}}),{members:{parts:[3],fits:[9]}});assert.deepEqual(keep('actuator',{members:{parts:[],fits:[]}}),{members:{parts:[],fits:[]}},'a list left empty is an answer, not a missing one');
 const w=smallWalker(C),neck=w.part(w.neck);delete w.part(w.legs[0].hip).motion;neck.motion={members:neck.motion.members};const r=M.rig(w.s),hip=r.links[linkOf(r,w.legs[0].hip)],head=r.links[linkOf(r,w.neck)];
 assert.deepEqual([hip.lo,hip.hi],[-90,90]);assert.deepEqual([[...head.yaw],[...head.el]],[[-45,45],[-20,30]],'45° to either side, 30° up and 20° down');
 // ★ 75°/s for something 1 m long, slower by the square root of its length: the head's far corner is 2.15 m ahead, .8 m up and .9 m aside of the middle of its mount.
 assert.ok(Math.abs(head.rate-75/Math.sqrt(head.reach))<1e-9&&head.reach>2&&head.reach<4,`${head.rate}°/s at ${head.reach} m`);
 // A mount is laid on a face like the other round parts: it stands on it, while a joint sits half in it.
 for(const [k,out] of [['actuator',0],['traverse',.4]]){const p=C.alignStructure(C.normalizeRoundPart({id:-1,k,c:[0,0,0],s:[2,2,.8]}),{p:[3,2,1.5],n:[0,0,1],kind:'part'},'surface');assert.deepEqual([p.form,plain(p.surfaceNormal)],['cylinder',[0,0,1]]);near(p.c,[3,2,1.5+out],1e-6,k);}
 neck.motion={...neck.motion,left:12,right:34,up:5,down:6,rate:20};const own=(q=>q.links[linkOf(q,w.neck)])(M.rig(w.s));assert.deepEqual([[...own.yaw],[...own.el],own.rate],[[-34,12],[-6,5],20]);
});

test('what a joint moves: the parts of its edit group, its list, or what is set on it; an empty list moves nothing',()=>{
 for(const groups of [true,false]){const w=smallWalker(C,{groups}),o=M.owners(w.s);
  for(const l of w.legs){for(const [joint,moved] of [[l.hip,l.thigh],[l.knee,l.shin],[l.ankle,l.foot]]){assert.equal(o.part.get(moved),joint);assert.equal(o.how.get(joint),groups?'group':'set');}}
  // The chain is found from what touches what: knee on the thigh, ankle on the shin, hips on the body; the guns' mounts are on the head's list.
  const r=M.rig(w.s),up=id=>{const l=r.links[linkOf(r,id)];return l.parent<0?null:r.links[l.parent].id;};for(const l of w.legs)assert.deepEqual([up(l.hip),up(l.knee),up(l.ankle)],[null,l.hip,l.knee]);
  assert.deepEqual([...w.chin,...w.cheek].map(up),[w.neck,w.neck,w.neck,w.neck]);assert.equal(up(w.neck),null);assert.deepEqual([w.head,w.seat].map(id=>o.part.get(id)),[w.neck,w.neck]);assert.deepEqual([...w.low,...w.up].map(id=>o.fit.get(id)),[...w.chin,...w.cheek]);
  assert.ok(r.links.every((l,i)=>l.parent<i),'every link comes after the one it stands on');
 }
 // Emptied on purpose: the joint turns alone, though its group still names the thigh.
 const w=smallWalker(C),l=w.legs[0];w.part(l.hip).motion={members:{parts:[],fits:[]}};let o=M.owners(w.s);assert.equal(o.part.has(l.thigh),false);assert.equal(o.how.get(l.hip),'set');
 // With symmetry on a pair of legs is made in one group: each joint takes what lies nearer to it. Two joints that are no twins in one group say nothing.
 const t=smallWalker(C),[a,b]=t.legs;t.part(a.hip).tw=b.hip;t.part(b.hip).tw=a.hip;t.s.groups=[{id:900,parts:[a.hip,b.hip,a.thigh,b.thigh],fits:[],groups:[]}];o=M.owners(t.s);assert.deepEqual([o.part.get(a.thigh),o.part.get(b.thigh)],[a.hip,b.hip]);
 delete t.part(a.hip).tw;delete t.part(b.hip).tw;o=M.owners(t.s);assert.deepEqual([o.part.has(a.thigh),o.part.has(b.thigh)],[false,false]);
 // A group inside the joint's group comes along; one with a joint of its own does not.
 const g=smallWalker(C),q=g.legs[0];g.s.groups=[{id:901,parts:[q.hip],fits:[],groups:[902,903]},{id:902,parts:[q.thigh],fits:[],groups:[]},{id:903,parts:[q.knee,q.shin],fits:[],groups:[]}];o=M.owners(g.s);assert.deepEqual([o.part.get(q.thigh),o.part.get(q.shin)],[q.hip,q.knee]);
 // The frame round a placed user part says what it was made of: a mount in it does not turn the base it stands on (assemblyPlace).
 const u=smallWalker(C);u.s.groups[0].assembly={template:'t',name:'t'};o=M.owners(u.s);assert.equal(o.part.has(u.legs[0].thigh),false);
 // What was set on a mount's own face turns with it without being named anywhere (user 2026-11-20「今でも配置規則に親子が存在する？完全に無くすように」: placing has no parents, this says only what turns together).
 const d=smallWalker(C);d.s.parts.push({id:910,k:'traverse',c:[4,6.55,0],s:[1.4,1.4,.3],form:'cylinder',taper:0,exterior:true,surfaceNormal:[0,1,0]});const put=C.commitPlacement(d.s,{id:-1,k:'struct',form:'box',c:[4,7,0],s:[.8,.8,.6]},{mode:'horizontal',parentStructureId:910,hit:{p:[4,6.7,0],n:[0,1,0]}});
 assert.equal(put.ok,true,put.error);o=M.owners(d.s);assert.equal(o.part.get(put.part.id),910);assert.equal(o.how.get(910),'placed');
});

test('hip, knee and ankle turn all that lies beyond them, each about its own axis (positions worked out by hand)',()=>{
 const w=smallWalker(C),r=M.rig(w.s),[l,p]=w.legs,sole=l=>[...w.part(l.foot).c.slice(0,1),0,w.part(l.foot).c[2]],state=[];
 // A starboard joint faces out to starboard, so a turn above 0 swings its hanging leg forward: hip 30, knee −50, ankle 20 degrees.
 for(const [j,a] of [[l.hip,30],[l.knee,-50],[l.ankle,20],[p.hip,30],[p.knee,-50],[p.ankle,20]])state[linkOf(r,j)]=a;const T=M.place(r,[],state),at=(id,q)=>M.at(T[linkOf(r,id)],q);
 // knee = hip (6.6, 4.9) + 2·(sin 30°, −cos 30°); ankle = knee + 2.15·(sin −20°, −cos −20°); the foot is level again (30 − 50 + 20 = 0), so the sole is .75 m under the ankle.
 near(at(l.hip,w.part(l.knee).c),[7.6,3.16795,2.6],1e-5,'knee');near(at(l.knee,w.part(l.ankle).c),[6.86466,1.14761,2.2],1e-5,'ankle');near(at(l.ankle,sole(l)),[6.86466,.39761,2.2],1e-5,'sole');near(at(l.ankle,[7.25,0,2.85]),[7.51466,.39761,2.85],1e-5,'the foot\'s fore corner');
 // A port joint faces out to port: the same turns swing the leg aft, and a mirrored leg takes them the other way round.
 near(at(p.hip,w.part(p.knee).c),[5.6,3.16795,-2.6],1e-5,'port knee');near(at(p.ankle,sole(p)),[6.33534,.39761,-2.2],1e-5,'port sole');
 for(const j of [p.hip,p.knee,p.ankle])state[linkOf(r,j)]*=-1;M.place(r,T,state);near(at(p.ankle,sole(p)),[6.86466,.39761,-2.2],1e-5,'port sole, mirrored');
 // The other legs, the body and the head stay as built.
 for(const id of [w.legs[2].hip,w.legs[3].foot,w.neck,w.chin[0]].map(id=>r.links.findIndex(q=>q.parts.includes(id))))near([...T[id].R,...T[id].t],[1,0,0,0,1,0,0,0,1,0,0,0],0);
 // The head 20° to port and 10° up, its lower starboard gun 5° to starboard and 10° down on top of that: a point 2 m ahead of the head's mount, and one 1 m ahead of the gun's.
 const s=[];s[linkOf(r,w.neck)]={yaw:20*M.RAD,el:10*M.RAD};s[linkOf(r,w.chin[0])]={yaw:-5*M.RAD,el:-10*M.RAD};const H=M.place(r,[],s),head=q=>M.at(H[linkOf(r,w.neck)],q),gun=q=>M.at(H[linkOf(r,w.chin[0])],q);
 near(head([10.15,5.4,0]),[8.15+2*.98481*.93969,5.4+2*.17365,-2*.98481*.34202],1e-4,'ahead of the head');near(gun([9.6,4.5,.5]),[...head([9.6,4.5,.5])],1e-9,'the gun\'s mount itself stays on the head');
 // Seen from the head the gun looks (cos 5°·cos 10°, −sin 10°, sin 5°·cos 10°); the head's own turn is added to that.
 const seen=[.99619*.98481,-.17365,.08716*.98481],R=H[linkOf(r,w.neck)].R,way=M.ap(R,seen),tip=gun([10.6,4.5,.5]),foot=gun([9.6,4.5,.5]);near(tip.map((v,i)=>v-foot[i]),[...way],1e-4,'the way the gun looks');
});

test('a mount turns its guns onto a point as fast as it can and no farther than its range, and says what is missing; two mounts in line share the turn',()=>{
 const w=smallWalker(C),r=M.rig(w.s),state=[],at=id=>linkOf(r,id),T=M.place(r,[],state),goal=[60,9,-24],deg=v=>v/M.RAD,line=(id,gun)=>{const p=M.at(T[at(id)],w.fit(gun).p),d=M.ap(T[at(id)].R,[1,0,0]),to=goal.map((v,i)=>v-p[i]),along=to.reduce((n,v,i)=>n+v*d[i],0);return {off:Math.hypot(...to.map((v,i)=>v-d[i]*along)),along};};
 M.aim(r,T,state,goal,.1);const neck=r.links[at(w.neck)],s=state[at(w.neck)];near([deg(s.yaw),deg(s.el)],[neck.rate*.1,3.6],.05,'a tenth of a second: aside at its rate, and up all there is to go');assert.ok(s.left>10&&s.off===0);
 for(let i=0;i<60;i++)M.aim(r,T,state,goal,.1);for(const [mount,gun]of [[w.chin[0],w.low[0]],[w.chin[1],w.low[1]],[w.cheek[0],w.up[0]],[w.cheek[1],w.up[1]]]){const q=line(mount,gun);assert.ok(q.off<.02&&q.along>50,`gun ${gun} passes ${q.off} m beside the point`);near([state[at(mount)].left,state[at(mount)].off],[0,0],1e-6);}
 // Farther aside than it turns: at its stop, with the missing angle. No goal: back to rest.
 for(let i=0;i<60;i++)M.aim(r,T,state,[8.15,5.4,-90],.1);near([deg(s.yaw),s.off,deg(state[at(w.chin[0])].yaw)],[40,50,20],.1);for(let i=0;i<60;i++)M.aim(r,T,state,null,.1);assert.ok(r.links.every((l,i)=>l.kind!=='mount'||state[i].yaw===0&&state[i].el===0));
 // A second ring in the neck, 20° to either side under the first one's 40°: each takes its share, so that they bend like one neck.
 const n=smallWalker(C);n.s.parts.push({id:950,k:'traverse',c:[7.9,5.4,0],s:[1.4,1.4,.2],form:'cylinder',taper:0,exterior:true,surfaceNormal:[1,0,0],motion:{left:20,right:20,up:15,down:15,members:{parts:[n.neck],fits:[]}}});const q=M.rig(n.s),S=[],U=M.place(q,[],S);for(let i=0;i<60;i++)M.aim(q,U,S,[900,5.4,-900],.1);near([950,n.neck].map(id=>deg(S[linkOf(q,id)].yaw)),[15,30],.3,'45° to port');
});

test('the settings survive saving, symmetry, copies and deleting, and an older design is saved as it was',()=>{
 for(const groups of [true,false]){const w=smallWalker(C,{groups}),was=new Map(w.s.parts.filter(C.isMoverPart).map(p=>[p.id,p.motion?plain(p.motion):null])),o=saved(open(saved(w.s)));for(const p of o.parts.filter(C.isMoverPart))assert.deepEqual(p.motion||null,was.get(p.id));
  assert.deepEqual(plain(M.rig(open(o))),plain(M.rig(w.s)),'and moves the same things the same way');}
 // An old joint and an old gun have no such setting, and none is written for them.
 {const w=smallWalker(C),gone=[w.neck,...w.chin,...w.cheek];w.s.parts=w.s.parts.filter(p=>!gone.includes(p.id));for(const f of w.s.fits)delete f.fire;const o=saved(open(saved(w.s))),hip=o.parts.find(p=>p.id===w.legs[0].hip);
  assert.equal(/"(motion|fire)"/.test(JSON.stringify(o)),false);assert.deepEqual(Object.keys(hip).filter(k=>!['id','k','c','s','form','taper','exterior','surfaceNormal','yaw','pitch','roll','offsetX','offsetZ','label'].includes(k)),[]);}
 // Symmetry: the mirrored joint turns the other way round, a mirrored mount has left for right (or, above and below, up for down), and each keeps to the twins of what the first one moves.
 {const s=smallWalker(C).s,twin=(k,motion)=>{const p=C.placePart(s,k,[4,3.5,1.9],[.5,.5,.3],{motion,exterior:true,surfaceNormal:[0,0,1],allowOverlap:true},true);return [plain(p.motion),plain(s.parts.find(q=>q.id===p.tw).motion)];};
  assert.deepEqual(twin('actuator',{lo:-20,hi:50}),[{lo:-20,hi:50},{lo:-50,hi:20}]);assert.deepEqual(twin('traverse',{left:10,right:40,up:5,down:6,rate:20})[1],{left:40,right:10,up:5,down:6,rate:20});
  const w=smallWalker(C,{groups:false}),[a,b]=w.legs;for(const k of Object.keys(a)){w.part(a[k]).tw=b[k];w.part(b[k]).tw=a[k];}Object.assign(w.part(a.hip).motion,{lo:-20,hi:50});assert.deepEqual(plain(C.mirrorPart(w.part(a.hip),w.s).motion),{lo:-50,hi:20,members:{parts:[b.thigh],fits:[]}});
  w.part(w.neck).motion={left:10,right:40,up:5,down:6};assert.deepEqual(plain(C.vmirrorPart(w.part(w.neck),w.s).motion),{left:10,right:40,up:6,down:5});}
 // A leg kept as a user's own part and put down again moves its own copies, not the first leg.
 {const w=smallWalker(C,{groups:false}),l=w.legs[0],t=C.normalizeAssemblyTemplate(plain(C.assemblyCapture(w.s,{parts:Object.values(l),fits:[]},{name:'脚'}).template)),made=C.assemblyPlace(w.s,t,[4,3,3],{}).parts,o=M.owners(w.s),joints=made.filter(p=>p.k==='actuator');
  assert.equal(joints.length,3);for(const j of joints){const ids=plain(j.motion.members.parts);assert.equal(ids.length,1);assert.ok(made.some(p=>p.id===ids[0]));assert.equal(o.part.get(ids[0]),j.id);}assert.equal(o.part.get(l.thigh),l.hip);
  // With symmetry on there are two of them, each moving its own parts: also when only a list was set and no range.
  const both=C.assemblyPlace(w.s,t,[4,3,3],{mirror:true}).parts.filter(p=>p.k==='actuator'),q=M.owners(w.s);assert.equal(both.length,6);assert.equal(new Set(both.map(j=>j.motion.members.parts[0])).size,6);for(const j of both)assert.equal(q.part.get(j.motion.members.parts[0]),j.id);}
 // Deleting: a part that is gone leaves the lists (numbers are given again after a reload), a joint that has lost all it moved works its parts out anew, and a list left empty on purpose stays.
 {const w=smallWalker(C,{groups:false}),l=w.legs[0];w.part(l.hip).motion.lo=-20;w.part(w.legs[1].hip).motion.members={parts:[],fits:[]};C.removeItem(w.s,'parts',w.seat,false);C.removeItem(w.s,'parts',l.thigh,false);C.removeItem(w.s,'fits',w.low[0],false);
  assert.deepEqual(plain(w.part(w.neck).motion.members.parts),[w.head,...w.chin,...w.cheek]);assert.deepEqual(plain(w.part(l.hip).motion),{lo:-20});assert.equal('members' in w.part(w.chin[0]).motion,false);assert.deepEqual(plain(w.part(w.legs[1].hip).motion.members),{parts:[],fits:[]});
  const o=saved(smallWalker(C,{groups:false}).s);o.parts=o.parts.filter(p=>p.id!==l.thigh);o.parts.find(p=>p.id===l.knee).motion.members.parts.push(9999);const back=open(o),of=id=>back.parts.find(p=>p.id===id).motion;assert.equal(of(l.hip),undefined);assert.deepEqual(plain(of(l.knee).members.parts),[l.shin],'a number no part has is not kept');}
});

// The walker on its ground: x ahead and z to starboard of where it starts, a its turn to port (radians). The feet are read where they are drawn: their links' placements in the body, the body's own lean and
// height, and the way each step says the vehicle went. A standing foot is measured against the place it came down on.
function ground(w){
 const g={x:0,z:0,a:0,t:0},legs=w.rig.legs,soles=legs.map(({foot:{c,r}})=>[[0,0],[1,1],[1,-1],[-1,1],[-1,-1]].map(([i,k])=>[c[0]+i*r*.95,c[1],c[2]+k*r*.95])),down=legs.map(()=>null),up=legs.map(()=>false);
 const spot=(q,link,p)=>{const b=M.at(q.body,link==null?p:M.at(q.links[link],p)),X=b[0]-w.c[0],Z=b[2]-w.c[2],c=Math.cos(g.a),s=Math.sin(g.a);return [g.x+X*c+Z*s,b[1]-w.c[1],g.z-X*s+Z*c];};
 g.go=(seconds,{dt=1/60,go=1,turn=0}={})=>{
  const o={up:0,slip:0,level:0,sink:0,low:Infinity,high:-Infinity,err:0,lifts:[],lands:[],ang:w.rig.links.map(()=>[Infinity,-Infinity]),moved:0};
  for(let n=Math.round(seconds/dt);n>0;n--){const d=M.step(w,dt,go,turn),c=Math.cos(g.a),s=Math.sin(g.a);g.x+=d.ahead*c+d.side*s;g.z+=d.side*c-d.ahead*s;g.a+=d.turn;g.t+=dt;o.moved+=Math.hypot(d.ahead,d.side)+Math.abs(d.turn);
   const q=M.pose(w);let air=0;legs.forEach((l,i)=>{const at=soles[i].map(p=>spot(q,l.ids[l.ids.length-1],p)),high=w.feet[i].p>=0;for(const p of at)o.sink=Math.max(o.sink,-p[1]);
    if(high){air++;if(!up[i])o.lifts.push([g.t,i]);down[i]=null;}else{if(up[i])o.lands.push([g.t,i]);if(!down[i])down[i]=at;at.forEach((p,k)=>{o.slip=Math.max(o.slip,Math.hypot(p[0]-down[i][k][0],p[2]-down[i][k][2]));o.level=Math.max(o.level,Math.abs(p[1]));});}up[i]=high;});
   const y=spot(q,null,[w.c[0],w.c[1]+w.h,w.c[2]])[1];o.up=Math.max(o.up,air);o.err=Math.max(o.err,q.err);o.low=Math.min(o.low,y);o.high=Math.max(o.high,y);q.ang.forEach((a,i)=>{o.ang[i][0]=Math.min(o.ang[i][0],a);o.ang[i][1]=Math.max(o.ang[i][1],a);});}
  return o;};
 return g;
}
// Ranges as a designer would set them, in the direction the leg swings: a port joint counts its turns the other way round.
const RANGES={hip:[-20,40],knee:[-65,5],ankle:[-20,42]};
function ranged(w,ranges=RANGES){for(const l of w.legs)for(const [k,[lo,hi]]of Object.entries(ranges))w.part(l[k]).motion={...w.part(l[k]).motion,...(w.part(l[k]).surfaceNormal[2]>0?{lo,hi}:{lo:-hi,hi:-lo})};return w;}

test('the walk of the recording: one foot at a time in its order, standing feet that do not move, a level body, joints within their ranges',()=>{
 const far=[];
 for(const dt of [1/60,1/30,.05]){const w=M.walker(M.rig(ranged(smallWalker(C)).s)),g=ground(w),first=g.go(6,{dt}),r=g.go(2*w.period,{dt}),name=`steps of ${dt.toFixed(3)} s: `;
  for(const q of [first,r]){assert.equal(q.up,1,name+'one foot is off the ground at a time');assert.ok(q.slip<.01,`${name}a standing foot moved ${q.slip} m`);assert.ok(q.level<.01&&q.sink<.01,`${name}a standing foot tilts by ${q.level} m, a foot goes ${q.sink} m into the ground`);assert.ok(q.err<.005);
   w.rig.links.forEach((l,i)=>{if(l.kind==='joint')assert.ok(q.ang[i][0]>=l.lo-1e-6&&q.ang[i][1]<=l.hi+1e-6,`${name}joint ${l.id} turned ${q.ang[i]} of ${l.lo}…${l.hi}`);});}
  // Front starboard, hind starboard, front port, hind port, a quarter of the cycle apart, each .18 of the cycle in the air (measured from the recording).
  const order=[0,2,1,3],from=order.indexOf(r.lifts[0][1]);assert.equal(r.lifts.length,8);r.lifts.forEach(([t,i],n)=>{assert.equal(i,order[(from+n)%4],name+'the order of the feet');if(n)assert.ok(Math.abs(t-r.lifts[n-1][0]-w.period/4)<=dt*1.01+1e-9,`${name}${t-r.lifts[n-1][0]} s between two feet`);});
  for(const [t,i]of r.lifts){const l=r.lands.find(([u,j])=>j===i&&u>t);if(l)assert.ok(Math.abs(l[0]-t-.18*w.period)<=dt*1.01+1e-9,`${name}foot ${i} was up for ${l[0]-t} s`);}
  // The body keeps its height within a few centimetres and goes a little lower than it stands, by what its legs need to reach ahead and behind.
  assert.ok(r.high-r.low<.05,`${name}the body rises and falls by ${r.high-r.low} m`);assert.ok(r.high<4.9&&r.low>4.9*.92,`${name}${r.low}…${r.high} m`);
  assert.ok(Math.abs(g.z)<1e-6&&Math.abs(g.a)<1e-9,'and it goes straight');far.push(g.x);
  const x=g.x;g.go(2*w.period,{dt});assert.ok(Math.abs(g.x-x-2*w.stride)<.06,`${name}two cycles are two strides: ${g.x-x} of ${2*w.stride} m`);}
 assert.ok(Math.max(...far)-Math.min(...far)<.1,`the same way in the same time however long the steps are: ${far}`);
 // The angles the ranges are held against are those the legs are drawn at (the body's lean of .8° taken out: the legs take that up sideways, which no joint counts).
 const w=M.walker(M.rig(smallWalker(C).s)),g=ground(w);g.go(5.3);w.roll=w.pitch=0;const q=M.pose(w),by=M.place(w.rig,[],q.ang.map((a,i)=>w.rig.links[i].leg?a:undefined));w.rig.links.forEach((l,i)=>{if(l.leg)near([...by[i].R,...by[i].t],[...q.links[i].R,...q.links[i].t],1e-9,'joint '+l.id);});
});

test('joints that turn less take a shorter stride or say that they turn too little; standing feet still stay where they are',()=>{
 let was=Infinity;for(const hi of [40,32,28,24,20,15]){const k=M.walker(M.rig(ranged(smallWalker(C),{...RANGES,hip:[-20,hi]}).s)),g=ground(k),a=g.go(6),b=g.go(2*k.period);assert.ok(k.stride<=was+1e-9&&k.stride>.5,`hip up to ${hi}°: ${k.stride} m`);was=k.stride;for(const q of [a,b])assert.ok(q.slip<.01&&q.level<.01&&q.sink<.01&&q.err<.005,`hip up to ${hi}°: ${JSON.stringify([q.slip,q.level,q.sink,q.err])}`);}
 assert.ok(was<1.5);assert.deepEqual(plain(C.walkFigures(ranged(smallWalker(C),{...RANGES,hip:[-20,10]}).s)),{why:'range'});
 // The hip stopped behind, the knee stopped, or both at 30°: a foot tips by a few centimetres at most and does not slide.
 for(const r of [{hip:[-15,40]},{hip:[-5,40]},{knee:[-40,5]},{knee:[-20,0]},{hip:[-30,30],knee:[-30,30]},{hip:[-12,25],knee:[-40,3]}]){const k=M.walker(M.rig(ranged(smallWalker(C),{...RANGES,...r}).s)),g=ground(k);assert.ok(k,JSON.stringify(r));for(const q of [g.go(6),g.go(2*k.period)])assert.ok(q.slip<.01&&q.level<.03&&q.sink<.03&&q.err<.03,`${JSON.stringify(r)}: ${JSON.stringify([q.slip,q.level,q.sink,q.err])}`);}
});

test('legs built another way: hips on a side that slopes, knees that bend forward only, a disc under the body whose axis stands upright',()=>{
 const figures=w=>plain(C.walkFigures(w.s)),usual=figures(smallWalker(C)),walks=(w,name)=>{const k=M.walker(M.rig(w.s));assert.ok(k,name+' walks');const g=ground(k),biggest=[0];let last=null;const step=(go,turn)=>{const q=g.go(6,{go,turn});assert.ok(q.slip<.01&&q.sink<.01&&q.err<.005,`${name}: ${JSON.stringify([q.slip,q.sink,q.err])}`);};step(1,0);step(1,1);step(0,1);
  const j=M.walker(k.rig);for(let i=0;i<360;i++){M.step(j,1/60,1,1);const a=M.pose(j).ang;if(last)a.forEach((v,n)=>biggest[0]=Math.max(biggest[0],Math.abs(v-last[n])));last=a;}assert.ok(biggest[0]<25,`${name}: a joint turns by ${biggest[0]}° from one picture to the next`);return k;};
 // The side a hip is set on may slope by up to 10°; beyond that hip and knee do not bend in one plane, and it says so.
 const slope=(w,deg,joint='hip')=>{for(const l of w.legs){const p=w.part(l[joint]),z=p.surfaceNormal[2];p.surfaceNormal=[0,Math.sin(deg*M.RAD),z*Math.cos(deg*M.RAD)];}return w;};for(const deg of [3,10]){const w=slope(smallWalker(C),deg);walks(w,deg+'°');assert.ok(Math.abs(figures(w).speedMps-usual.speedMps)<.05);}assert.deepEqual(figures(slope(smallWalker(C),14)),{why:'knee'});
 // A knee that lets the shin go forward only bends that way (one that turns both ways bends back, as the recording's).
 const knees=r=>{const w=ranged(smallWalker(C),{...RANGES,knee:r}),k=walks(w,'knee '+r),o=ground(M.walker(k.rig)).go(8),i=k.rig.links.findIndex(l=>l.id===w.legs[0].knee);return o.ang[i];};{const [lo,hi]=knees([0,65]);assert.ok(lo>=-1e-9&&hi>15,`${lo}…${hi}°`);}{const [lo,hi]=knees([-65,65]);assert.ok(lo<-15&&hi<8,`${lo}…${hi}°`);}
 // So does one that turns further forward than back and less than 45° back: more range that way takes nothing off its stride.
 const only=figures(ranged(smallWalker(C),{...RANGES,knee:[0,65]}));for(const back of [10,20]){const w=ranged(smallWalker(C),{...RANGES,knee:[-back,65]});walks(w,back+'° back');assert.deepEqual(figures(w),only,back+'° back');}
 // Where bending back makes the longer stride it bends back.
 {const w=ranged(smallWalker(C),{...RANGES,knee:[-40,60]}),o=ground(M.walker(M.rig(w.s))).go(8),[lo,hi]=o.ang[M.rig(w.s).links.findIndex(l=>l.id===w.legs[0].knee)];assert.ok(lo<-15&&hi<8,`${lo}…${hi}°`);assert.ok(figures(w).strideM>only.strideM*1.3);}
 // A swivel between the body and each hip cannot bring a foot forward and does not try: it stands as built, and the leg steps as without it.
 const w=smallWalker(C);for(const l of w.legs){const h=w.part(l.hip).c,id=w.s.nextId++;w.s.parts.push({id,k:'actuator',c:[h[0],5.3,h[2]*.8],s:[.8,.8,.2],form:'cylinder',taper:0,exterior:true,surfaceNormal:[0,-1,0],motion:{members:{parts:[l.hip],fits:[]}}});l.swivel=id;}
 const k=walks(w,'with a swivel');assert.ok(k.rig.legs.every(l=>l.ids.length===4&&!l.lead.length));const o=ground(M.walker(k.rig)).go(8,{turn:1});for(const l of w.legs)assert.deepEqual([...o.ang[k.rig.links.findIndex(q=>q.id===l.swivel)]].map(v=>v+0),[0,0]);
 // Legs of any joints, from the body down: [height, axis (z for the side it stands on), range]; each moves the bar below it and the next one.
 const Z=z=>[0,0,z],UP=()=>[0,1,0],X=()=>[1,0,0],built=(...js)=>{const s=C.newShip({...C.HULLS.block,L:8,W:3,H:2.4},'Legs','vehicle');s.zoning='parts';s.zoningVersion=1;C.ensurePrimaryHull(s,{newDesign:true}).c=[4,5.2,0];let id=s.nextId;const put=(k,c,size,more)=>{s.parts.push({id:id++,k,c,s:size,taper:0,exterior:true,...more});return id-1;};
  const legs=[[6.6,1],[6.6,-1],[1.4,1],[1.4,-1]].map(([x,z])=>{const discs=js.map(([y,axis,range=90])=>put('actuator',[x,y,z*1.9],[.5,.5,.2],{form:'cylinder',surfaceNormal:axis(z),motion:{lo:-range,hi:range}}));discs.forEach((q,i)=>{const [y]=js[i],low=js[i+1]?.[0],moved=low==null?[put('struct',[x,.15,z*1.9],[.8,.8,.3],{form:'box'})]:[put('struct',[x,(y+low)/2,z*1.9],[.2,.2,.2],{form:'box'}),discs[i+1]];s.parts.find(p=>p.id===q).motion.members={parts:moved,fits:[]};});return discs;});s.nextId=id;return {s,legs};};
 // A disc of another axis among the hinges or right above the ankle's stands still, and the leg walks as without it.
 const plainLegs=figures(built([4.9,Z],[2.9,Z],[.75,Z]));assert.ok(plainLegs.speedMps>1);for(const [name,...js] of [['a swivel under the hip',[4.9,Z],[4.4,UP],[2.9,Z],[.75,Z]],['a disc that looks ahead under the hip',[4.9,Z],[4.4,X],[2.9,Z],[.75,Z]],['a swivel in the shin',[4.9,Z],[2.9,Z],[2.2,UP],[.75,Z]],['a disc that rolls above the ankle\'s',[4.9,Z],[2.9,Z],[1,X],[.75,Z]]]){
  const w=built(...js),k=walks(w,name),n=js.findIndex(q=>q[1]!==Z),o=ground(M.walker(k.rig)).go(8,{turn:1});assert.deepEqual(figures(w),plainLegs,name);for(const l of w.legs)assert.deepEqual([...o.ang[k.rig.links.findIndex(q=>q.id===l[n])]].map(v=>v+0),[0,0],name);}
 // Two joints between a hip that comes to its stop and the ankle: they go on bending the way they do and do not snap over (walks: no joint turns by 25° from one picture to the next).
 for(const hip of [15,20,30])walks(built([4.9,Z,hip],[3.6,Z],[2.1,Z],[.75,Z]),'hip ±'+hip+'°');
 // A knee straight above the hip: the leg is folded as it is built, and that is a pose it can stand in.
 {const w=built([2.9,Z],[3.9,Z],[.75,Z]);assert.equal(figures(w).why,undefined);const q=ground(M.walker(M.rig(w.s))).go(6);assert.ok(q.err<.02&&q.slip<.01,JSON.stringify([q.err,q.slip]));}
});

test('turning, going back, standing and coming to a stand',()=>{
 const rig=M.rig(smallWalker(C).s),fresh=()=>{const w=M.walker(rig);return [w,ground(w)];};
 // Two vehicles on the same joints: what they go by is worked out once, and each is in its own place in its walk.
 {const a=M.walker(rig),b=M.walker(rig),as=JSON.stringify(plain({...b,rig:0}));assert.notEqual(a,b);assert.equal(a.need,b.need);for(let i=0;i<150;i++)M.step(a,1/60,1,.5);assert.ok(a.on&&a.feet.some(f=>f.yaw));assert.equal(JSON.stringify(plain({...b,rig:0})),as);assert.equal(JSON.stringify(plain({...M.walker(rig),rig:0})),as);}
 // Not asked to go: it stands exactly as built.
 {const [w,g]=fresh(),r=g.go(1,{go:0});assert.equal(r.moved,0);assert.equal(r.lifts.length,0);const q=M.pose(w);for(const T of [q.body,...q.links])near([...T.R,...T.t],[1,0,0,0,1,0,0,0,1,0,0,0],1e-9);}
 // On the spot, either way: about as fast as its figure says once it has come to it, and round the middle of its feet.
 const turned=[1,-1].map(turn=>{const [w,g]=fresh(),r=g.go(12,{go:0,turn});assert.equal(r.up,1);assert.ok(r.slip<.01&&r.level<.01&&r.sink<.01&&r.err<.005,JSON.stringify([r.slip,r.level,r.sink,r.err]));assert.ok(Math.hypot(g.x,g.z)<.01);assert.ok(g.a*turn>.8*w.turn*12&&g.a*turn<=w.turn*12+1e-9,`${g.a} of ${w.turn*12} rad`);return g.a;});assert.ok(Math.abs(turned[0]+turned[1])<1e-9);
 // A bend at full pace: to port the way leads to port (z below 0), and still no standing foot moves.
 {const [,g]=fresh(),r=g.go(12,{turn:1});assert.equal(r.up,1);assert.ok(r.slip<.01&&r.level<.01&&r.sink<.01&&r.err<.005,JSON.stringify([r.slip,r.level,r.sink,r.err]));assert.ok(g.x>5&&g.z<-3&&g.a>1,`${g.x} ${g.z} ${g.a}`);}
 // Backwards at half the pace at most.
 {const [w,g]=fresh(),r=g.go(12,{go:-.5});assert.equal(r.up,1);assert.ok(r.slip<.01&&r.sink<.01);assert.ok(g.x<-4&&g.x>-.5*w.speed*12,`${g.x} m`);const [v,h]=fresh();h.go(12,{go:-1});assert.ok(Math.abs(h.x-g.x)<1e-9);assert.equal(v.go,w.go);}
 // The lever put back: it stands within three cycles, all feet down, and nothing moves any more.
 {const [w,g]=fresh();g.go(7);const s=g.go(3*w.period,{go:0});assert.ok(s.slip<.01&&s.sink<.01&&s.up<=1);assert.equal(w.on,false);assert.ok(w.feet.every(f=>f.p<0));const x=g.x,r=g.go(3,{go:0});assert.equal(r.lifts.length,0);assert.ok(r.moved<1e-9&&Math.abs(g.x-x)<1e-9);assert.ok(r.err<.005&&r.level<.01);
  /* and goes on from there */const again=g.go(6);assert.equal(again.up,1);assert.ok(again.slip<.01&&g.x>x+2,`${g.x-x} m`);}
});

// Takes parts out of the small walker, and the edit groups that named them.
function without(w,ids){w.s.parts=w.s.parts.filter(p=>!ids.includes(p.id));w.s.groups=(w.s.groups||[]).map(g=>({...g,parts:g.parts.filter(id=>!ids.includes(id))})).filter(g=>g.parts.length);return w;}
const skid=w=>{w.s.parts.push({id:w.s.nextId++,k:'struct',c:[4,2,0],s:[1,1,4],form:'box',taper:0,exterior:true});return w;},joined=(w,joint,...ids)=>{w.s.groups.find(g=>g.parts.includes(joint)).parts.push(...ids);return w;},short=(w,legs)=>{for(const l of legs)w.part(l.foot).c[1]+=.4;return w;};

test('legs that cannot walk say why, and nothing breaks',()=>{
 const none={
  ground:w=>skid(short(w,w.legs)),/* the feet end .4 m above the lowest part */
  one:w=>short(w,w.legs.slice(1)),
  axis:w=>{for(const l of w.legs){joined(w,l.hip,l.shin,l.foot);w.part(l.hip).surfaceNormal=[0,1,0];}return without(w,w.legs.flatMap(l=>[l.knee,l.ankle]));},/* hips that only turn about the upright */
  other:skid,
  knee:w=>{for(const l of w.legs)joined(w,l.hip,l.shin);return without(w,w.legs.map(l=>l.knee));},/* a leg that is stiff between hip and ankle */
  range:w=>ranged(w,{hip:[-1,1],knee:[-1,1],ankle:[-1,1]}),
 };
 for(const [why,change]of Object.entries(none)){const w=smallWalker(C);change(w);const r=M.rig(w.s);assert.equal(r.why,why==='range'||why==='knee'?'':why);assert.equal(M.whyNot(r),why);assert.equal(M.walker(r),null,why);assert.deepEqual(plain(C.walkFigures(w.s)),{why});assert.ok(C.WALK_WHY[why]?.endsWith('。'),`${why} has a sentence for the screens`);
  assert.equal(M.place(r,[],[]).length,r.links.length);}
 for(const none of [{hip:[0,0],knee:[0,0],ankle:[0,0]},{hip:[0,40],knee:[0,0],ankle:[-20,42]}]){const w=ranged(smallWalker(C),none);assert.deepEqual(plain(C.walkFigures(w.s)),{why:'range'});}
 assert.deepEqual(Object.keys(C.WALK_WHY).sort(),Object.keys(none).sort());
 // Joints nothing is said about (no group, no list) move nothing, so no leg stands on them; mounts alone are no legs; a design with neither has nothing that moves.
 {const w=smallWalker(C);w.s.groups=[];assert.deepEqual(plain(C.walkFigures(w.s)),{why:'ground'});}
 {const w=smallWalker(C);without(w,w.legs.flatMap(l=>Object.values(l)));assert.equal(M.rig(w.s).why,'joints');assert.equal(M.walker(M.rig(w.s)),null);without(w,[w.neck,...w.chin,...w.cheek]);for(const f of w.s.fits)delete f.fire;assert.equal(M.rig(w.s),null);assert.equal(C.walkFigures(w.s),null);assert.equal(M.walker(null),null);}
});

test('two legs, three legs and legs without an ankle walk as well',()=>{
 const walk=(w,legs)=>{const r=M.rig(w.s);assert.equal(r.why,'');assert.equal(r.legs.length,legs);const k=M.walker(r),g=ground(k);assert.ok(k);g.go(6);const q=g.go(2*k.period);assert.equal(q.up,1);assert.equal(q.lifts.length,2*legs);assert.ok(q.err<.005,`${q.err} m`);assert.ok(Math.abs(g.x)>9);return q;};
 // A leg that does not reach the ground hangs, and the other three carry the body.
 {const w=smallWalker(C);assert.ok(walk(short(w,[w.legs[0]]),3).slip<.01);}
 {const w=smallWalker(C);without(w,w.legs.slice(2).flatMap(l=>Object.values(l)));for(const id of w.legs.slice(0,2).flatMap(l=>Object.values(l)))w.part(id).c[0]=4;const q=walk(w,2);assert.ok(q.slip<.01&&q.level<.01);}
 // Without a joint at the ankle nothing can keep the foot level: it leans with the shin, and the middle of its sole keeps its place (err in walk above).
 {const w=smallWalker(C);for(const l of w.legs)joined(w,l.knee,l.foot);walk(without(w,w.legs.map(l=>l.ankle)),4);}
});

// How far any link's own hinge comes off the link it hangs on (0: the chain holds together).
const torn=(rig,T)=>Math.max(...rig.links.map((l,i)=>l.parent<0?0:C.len(C.sub(M.at(T[i],l.o),M.at(T[l.parent],l.o)))));

test('what else hangs on a leg or carries it leaves it a leg: toes, a second disc on one axis, a mount on a foot, a waist; standing feet stay where they are',()=>{
 const disc=(w,k,c,n,size=[.5,.5,.3])=>{const id=w.s.nextId++;w.s.parts.push({id,k,c,s:size,form:'cylinder',taper:0,exterior:true,surfaceNormal:n});return id;},box=(w,c,[x,y,z])=>{const id=w.s.nextId++;w.s.parts.push({id,k:'struct',c,s:[x,z,y],form:'box',taper:0,exterior:true});return id;},of=(w,l)=>w.part(l.foot).c[2]>0?1:-1;
 const cases={
  'a toe joint and a heel joint on every foot':w=>{for(const l of w.legs)for(const a of [1,-1]){const x=w.part(l.foot).c[0],z=of(w,l),j=disc(w,'actuator',[x+a*.8,.2,z*2.2],[0,0,z],[.4,.4,1.2]),toe=box(w,[x+a*1.15,.12,z*2.2],[.5,.24,1.2]);w.part(j).motion={members:{parts:[toe],fits:[]}};}},
  'a second disc on the inner side of every ankle':w=>{for(const l of w.legs)disc(w,'actuator',[w.part(l.ankle).c[0],.75,of(w,l)*1.8],[0,0,-of(w,l)]);},
  'a traverse mount on every foot':w=>{for(const l of w.legs)disc(w,'traverse',[w.part(l.foot).c[0]+.4,.55,of(w,l)*2.2],[0,1,0],[.4,.4,.1]);},
  'all four hips on a waist':w=>{const id=disc(w,'actuator',[4,3.85,0],[0,-1,0],[2,2,.4]);w.part(id).motion={members:{parts:w.legs.map(l=>l.hip),fits:[]}};},
 };
 for(const [name,change]of Object.entries(cases)){const w=smallWalker(C);for(const l of w.legs)w.part(l.ankle).motion={};change(w);const r=M.rig(w.s);assert.equal(r.why,'',name);assert.deepEqual(plain(r.legs.map(l=>l.ids.map(i=>r.links[i].id))).sort((a,b)=>a[0]-b[0]),w.legs.map(l=>[l.hip,l.knee,l.ankle]),name);
  for(const turn of [0,1]){const k=M.walker(r),g=ground(k);let off=0;for(let i=0;i<8;i++){const q=g.go(.9,{turn});assert.ok(q.slip<.01&&q.level<.01&&q.sink<.01&&q.err<.005,`${name}: ${JSON.stringify([q.slip,q.level,q.sink,q.err])}`);off=Math.max(off,torn(r,M.place(r,M.pose(k).links,[])));}assert.ok(off<1e-9,`${name}: a joint is ${off} m off its limb`);assert.ok(turn?g.a>.3:g.x>6,`${name}: ${turn?g.a:g.x}`);}}
 // Two discs on one axis are one hinge: hip and thigh turn on both.
 const w=smallWalker(C);for(const l of w.legs){const id=disc(w,'actuator',[w.part(l.hip).c[0],4.9,of(w,l)*2.6],[0,0,of(w,l)],[1,1,.3]);w.part(l.hip).motion={members:{parts:[id],fits:[]}};w.part(id).motion={members:{parts:[l.thigh],fits:[]}};}const r=M.rig(w.s);assert.equal(r.why,'');assert.equal(r.legs.length,4);const g=ground(M.walker(r)),q=g.go(8);assert.ok(q.slip<.01&&q.err<.005&&g.x>7,JSON.stringify([q.slip,q.err,g.x]));
});

test('two legs far apart turn only as fast as both can stand; four legs pitch a little with each pair of steps, and stiff knees keep the body upright',()=>{
 const wide=smallWalker(C);without(wide,wide.legs.slice(2).flatMap(l=>Object.values(l)));for(const l of wide.legs.slice(0,2))for(const id of Object.values(l)){const p=wide.part(id);p.c=[4,p.c[1],p.c[2]*1.8];}wide.s.parts.push({id:wide.s.nextId++,k:'struct',c:[4,4.9,0],s:[1,6,.8],form:'box',taper:0,exterior:true});
 {const k=M.walker(M.rig(wide.s)),g=ground(k);assert.equal(k.rig.legs.length,2);for(const go of [0,1])for(const turn of [1,-1]){const q=g.go(9,{go,turn});assert.ok(q.slip<.01&&q.level<.01&&q.err<.005,`${go} ${turn}: ${JSON.stringify([q.slip,q.level,q.err])}`);}}
 const lean=w=>{const k=M.walker(M.rig(w.s)),g=ground(k),o={roll:0,pitch:0};g.go(6);for(let i=0;i<150;i++){g.go(1/30);o.roll=Math.max(o.roll,Math.abs(k.roll)/M.RAD);o.pitch=Math.max(o.pitch,Math.abs(k.pitch)/M.RAD);}return o;},four=lean(smallWalker(C)),stiff=lean(ranged(smallWalker(C),{...RANGES,knee:[-20,0]}));
 assert.ok(four.pitch>.25&&four.pitch<.32&&four.roll>.9&&four.roll<1.3,JSON.stringify(four));assert.ok(stiff.pitch<four.pitch*.8&&stiff.roll<four.roll*.8,JSON.stringify(stiff));
});

test('a mount that turns all the way round takes the shorter way, one with a gap between its ends goes back round',()=>{
 const w=smallWalker(C),neck=w.part(w.neck),lay=(side,from,to,seconds)=>{neck.motion={...neck.motion,left:side,right:side,rate:60};const r=M.rig(w.s),i=linkOf(r,w.neck),s=[],far=deg=>C.add(neck.c,[1e6*Math.cos(deg*M.RAD),0,-1e6*Math.sin(deg*M.RAD)]);let T=[];for(let n=0;n<600;n++)T=M.aim(r,T,s,far(from),1/60);for(let n=0;n<Math.round(seconds*60);n++)T=M.aim(r,T,s,far(to),1/60);return s[i];};
 // 175° to port, and then to a point 10° further on, past the stern: 185°, that is 175° to starboard.
 let s=lay(180,175,185,.2);assert.ok(s.left<1e-6,`${s.left}° to go after .2 s`);near([Math.cos(s.yaw),Math.sin(s.yaw)],[Math.cos(185*M.RAD),Math.sin(185*M.RAD)],1e-6);assert.ok(Math.abs(s.yaw)<=Math.PI+1e-9);
 s=lay(178,175,185,.2);assert.ok(s.left>300,'the gap is not crossed');s=lay(178,175,185,7);assert.ok(s.left<1e-6);near([s.yaw/M.RAD],[-175],1e-6);
});

test('a barrel that recoils takes along what is threaded on it near its muzzle, not the sleeve it slides in nor its own mount',()=>{
 const w=smallWalker(C),g=w.fit(w.low[0]),b=C.fitAABB(g),ring=(x,L,d=.5)=>{const id=w.s.nextId++;w.s.parts.push({id,k:'struct',c:[x,(b[1]+b[4])/2,(b[2]+b[5])/2],s:[d,d,L],form:'cylinder',taper:0,exterior:true,surfaceNormal:[1,0,0]});w.part(w.chin[0]).motion.members.parts.push(id);return id;};
 const L=b[3]-b[0],brake=ring(b[3]-.15,.3),sleeve=ring(b[0]+.5*L,.4*L),r=M.rig(w.s),l=r.links[linkOf(r,g.id)];assert.equal(l.kind,'gun');assert.ok(l.kick>.5&&l.kick<1.5);assert.equal(l.parts.includes(brake),true,'the brake');assert.equal(l.parts.includes(sleeve),false,'the sleeve');assert.equal(l.parts.includes(w.chin[0]),false,'the mount');
 // Run back, muzzle and brake go straight aft by the same way and the mount stays.
 const T=M.place(r,[],Object.assign([],{[linkOf(r,g.id)]:.5}));near(M.at(T[linkOf(r,g.id)],w.part(brake).c),C.sub(w.part(brake).c,[.5,0,0]),1e-9);near(M.at(T[linkOf(r,w.chin[0])],w.part(sleeve).c),w.part(sleeve).c,1e-9);
 // Nor does the mount itself where the barrel goes right through it (a disc set in a bow plate).
 const v=smallWalker(C),h=C.fitAABB(v.fit(v.low[1])),m=v.part(v.chin[1]);Object.assign(m,{c:[0,1,2].map(i=>(h[i]+h[i+3])/2+(i?0:.1)),s:[1,1,.3],surfaceNormal:[1,0,0]});const q=M.rig(v.s);assert.equal(q.links[linkOf(q,v.low[1])].parts.includes(m.id),false,'the mount round the barrel');
});

test('what an S-foil turns belongs to the foil alone: a mount or a joint among it stays still',()=>{
 const w=smallWalker(C),id=w.s.nextId++;w.s.parts.push({id,k:'struct',c:[4,6.6,3],s:[2,3,.3],form:'box',taper:0,exterior:true});const m=w.s.nextId++;w.s.parts.push({id:m,k:'traverse',c:[4,6.85,3.6],s:[.6,.6,.2],form:'cylinder',taper:0,exterior:true,surfaceNormal:[0,1,0]});const g=w.s.nextId++;w.s.fits.push({id:g,k:'claser',p:[4.2,6.95,3.6],a:2,n:[0,1,0],ped:0,base:0,low:0,boreM:.05,barrelM:1.2,localMount:true,frameForward:[1,0,0]});w.part(m).motion={members:{parts:[],fits:[g]}};
 let r=M.rig(w.s);assert.ok(linkOf(r,m)>=0,'on a plain wing it turns');const wing=w.part(id);wing.wing={foil:true,members:{parts:[m],fits:[g]}};assert.equal(C.isFoil(wing),true);assert.deepEqual(plain(C.wingMembers(w.s,wing).fits.map(f=>f.id)),[g]);
 r=M.rig(w.s);assert.equal(linkOf(r,m),-1);assert.ok(r.links.every(l=>![id,m].some(q=>l.parts.includes(q))&&!l.fits.includes(g)));assert.equal(M.owners(w.s).foil.has(m),true);assert.equal(r.legs.length,4,'and the rest moves as before');
});

test('the figures and the inspection of a design that walks, of one that cannot, and of mounts alone',()=>{
 const stats=w=>C.computeStats(settled(C,w.s)),said=S=>S.warnings.map(q=>q.text).join('\n'),bad=o=>Object.entries(o).filter(([,v])=>typeof v==='number'&&Number.isNaN(v)).map(([k])=>k);
 const w=smallWalker(C),S=stats(w);assert.deepEqual(plain(S.runningGear),{wheel:0,actuator:12},'twelve joints; the five mounts are no running gear');assert.deepEqual(bad(S),[]);
 // From the recording: a stride of .6 of the hips' height, and a cycle of 4 s with hips 13.6 m up, by the square root of the height.
 assert.equal(S.walk.legs,4);near([S.walk.strideM,S.walk.periodS,S.walk.speedMps],[.6*4.9,4*Math.sqrt(4.9/13.6),.6*4.9/(4*Math.sqrt(4.9/13.6))],1e-9);assert.ok(S.walk.turnDegS>3&&S.walk.turnDegS<20);assert.deepEqual(plain(C.walkFigures(w.s)),plain(S.walk));
 assert.match(said(S),/ノズルはありません。脚 4 本で歩きます（歩幅 2\.9 m、2\.4 秒で一巡り、時速 4\.4 km）/);
 // A nozzle changes nothing about what its legs could do; whether it walks or is driven is the trial's question (trialDriven), and the screens ask the same.
 {const v=smallWalker(C);v.s.parts.push({id:v.s.nextId++,k:'engine',c:[-.2,5.2,0],d:.8,l:1.2});const N=stats(v);assert.equal(N.engN,1);assert.deepEqual(plain(N.walk),plain(S.walk));assert.ok(N.accelG>0);assert.doesNotMatch(said(N),/脚 4 本で歩きます/);}
 // Nozzles that cannot move it (buried in the hull): what is wrong with them, and that it walks.
 {const v=smallWalker(C);v.s.parts.push({id:v.s.nextId++,k:'engine',c:[4,5.2,0],d:.5,l:.8});const N=stats(v);assert.equal(N.accelG,0);assert.match(said(N),/噴射口が船内に埋まっています/);assert.match(said(N),/ノズルでは進めないため、脚 4 本で歩きます（歩幅 2\.9 m、2\.4 秒で一巡り、時速 4\.4 km）。/);}
 const no=stats(skid(smallWalker(C)));assert.deepEqual(plain(no.walk),{why:'other'});assert.ok(said(no).includes(C.WALK_WHY.other));
 // A rate set on a ship whose figures were already worked out (as the Worker keeps it) gives what the same design gives when it is opened afresh.
 {const v=settled(C,smallWalker(C).s);C.computeStats(v);for(const f of v.fits)if(f.fire?.group!==2)f.fire.hz=.5;const a=plain(C.computeStats(v)),b=plain(C.computeStats(C.deserialize(plain(C.serialize(v)))));for(const k of Object.keys(b))if(typeof b[k]==='number')assert.ok(Math.abs(a[k]-b[k])<=1e-9*Math.max(1,Math.abs(b[k])),`${k}: ${a[k]} in place, ${b[k]} afresh`);}
 // A mount alone: no wheels or legs, no walk, no figure that is not a number.
 const m=smallWalker(C);m.s.parts=m.s.parts.filter(p=>p.primaryHull||p.k==='chargeStore'||p.id===m.neck);m.s.fits=[];m.s.groups=[];const T=stats(m);assert.equal('runningGear' in T,false);assert.equal('walk' in T,false);assert.deepEqual(bad(T),[]);
});
