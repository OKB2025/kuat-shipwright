// 2026-12-05 the reactor is a capsule (user, with a top view of a main reactor between two capsules:「反応炉は球体と円筒ではなくカプセル型で」).
// A reactor has a diameter, a length from tip to tip and an axis: a cylinder with a half sphere on each end. With no length, or a
// length equal to its diameter, it is the sphere it was, so a saved design keeps its shape and figures.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),near=(a,b,e=1e-9,m='')=>assert.ok(Math.abs(a-b)<=Math.max(1,Math.abs(b))*e,`${m} ${a} != ${b}`),plain=o=>JSON.parse(JSON.stringify(o));
const mk=gen=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Capsule fixture');s.parts=[{id:1,k:'gen',c:[150,40,0],d:30,...gen},{id:2,k:'fuel',c:[100,40,30],d:8}];s.nextId=3;return s;};

test('a reactor with no length, or as long as it is wide, is the sphere it was',()=>{
 const a={id:1,k:'gen',c:[10,5,2],d:20},b={...a,length:20,dir:[0,1,0]};
 for(const p of [a,b]){assert.equal(C.capsulePart(p),false);near(C.partVolume(p),4/3*Math.PI*1000);near(C.partArea(p),Math.PI*400);assert.deepEqual(plain(C.partAABB(p)),[0,-5,-8,20,15,12]);}
 const A=C.computeStats(mk({})),B=C.computeStats(mk({length:30,dir:[0,0,1]}));assert.equal(B.mass,A.mass);assert.equal(B.cost,A.cost);
 // a design saved before this change has no length and gains none
 const o=plain(C.serialize(mk({})));assert.equal('length' in o.parts[0],false);assert.equal(C.capsulePart(C.deserialize(o).parts[0]),false);
});
test('a capsule has the volume and area of a cylinder with a half sphere on each end, along its axis',()=>{
 for(const dir of [[1,0,0],[0,1,0],[0,0,1],[1,1,0]]){const p={id:1,k:'gen',c:[10,5,2],d:20,length:50,dir},u=C.norm(dir),r=10,h=15;
  assert.equal(C.capsulePart(p),true);near(C.partVolume(p),Math.PI*r*r*2*h+4/3*Math.PI*r**3);near(C.partArea(p),Math.PI*20*50);
  const b=C.partAABB(p);for(let i=0;i<3;i++){near(b[i],p.c[i]-Math.abs(u[i])*h-r);near(b[i+3],p.c[i]+Math.abs(u[i])*h+r);}
  // inside: the tips, and the rim of the straight wall; outside: just beyond them and beyond the corner a cylinder would have
  const f=C.frameAxis(u),at=(x,y)=>C.add(p.c,C.add(C.mul(f.u,x),C.mul(f.v,y)));
  assert.equal(C.inPart(p,at(24.99,0)),true);assert.equal(C.inPart(p,at(25.01,0)),false);assert.equal(C.inPart(p,at(0,9.99)),true);assert.equal(C.inPart(p,at(0,10.01)),false);
  assert.equal(C.inPart(p,at(24,9)),false,'no corner');assert.equal(C.inPart(p,at(15,9.99)),true);
  assert.ok(C.volSamples(p).length>100&&C.volSamples(p).every(q=>C.inPart(p,q)));assert.ok(C.surfSamples(p).length>100&&C.surfSamples(p).every(q=>Math.abs(C.capsuleAxisDistance(p,q)-r)<1e-9),'surface samples lie on the wall');
  // the triangles close the same body (a 96-sided mesh is a little smaller)
  const T=C.capsuleTriangles(p);let V=0;for(let i=0;i<T.length;i+=9){const a=[0,1,2].map(k=>T[i+k]-p.c[k]),bb=[0,1,2].map(k=>T[i+3+k]-p.c[k]),c=[0,1,2].map(k=>T[i+6+k]-p.c[k]);V+=C.dot(a,C.cross(bb,c))/6;}
  assert.ok(V<C.partVolume(p)&&V>C.partVolume(p)*.995,'mesh volume '+V);}
});
test('a ray meets a capsule where its wall is, with the normal pointing out',()=>{
 const p={id:1,k:'gen',c:[10,5,2],d:20,length:50,dir:[0,0,1]};let seed=7,hits=0;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
 for(let i=0;i<3000;i++){const o=[10+(rnd()-.5)*120,5+(rnd()-.5)*120,2+(rnd()-.5)*120],t=[10+(rnd()-.5)*30,5+(rnd()-.5)*30,2+(rnd()-.5)*70],d=C.norm(C.sub(t,o)),h=C.rayPart(o,d,p);if(!h)continue;hits++;
  near(C.len(C.sub(h.p,C.add(o,C.mul(d,h.t)))),0,1e-9);assert.equal(C.inPart(p,C.sub(h.p,C.mul(h.n,.01))),true);assert.equal(C.inPart(p,C.add(h.p,C.mul(h.n,.01))),false);
  // nothing of the body lies before the hit (a ray starting inside leaves through the wall)
  const inside=C.inPart(p,o);for(let k=1;k<20;k++)assert.equal(C.inPart(p,C.add(o,C.mul(d,h.t*k/20))),inside);}
 assert.ok(hits>1000);
 // along the axis from outside: the tip
 const h=C.rayPart([10,5,100],[0,0,-1],p);near(h.t,100-27);near(h.n[2],1);
});
test('a capsule reactor gives power for its volume, is saved with its length and axis, and blocks what overlaps it',()=>{
 const A=C.computeStats(mk({})),s=mk({length:60,dir:[0,1,0]}),B=C.computeStats(s),ratio=C.partVolume(s.parts[0])/C.partVolume(mk({}).parts[0]);
 near(ratio,2.5,1e-9,'a capsule two diameters long holds 2.5 spheres');near(C.ratedReactorPower(s.parts[0])/C.ratedReactorPower(mk({}).parts[0]),ratio,1e-9);
 /* 2026-12-21 #170 (expectation changed; user「大重量の燃料タンクを支えられるレベルには艦内構造や設備なども重くして」→「8 倍」): structure and equipment weigh C.STRUCTURE_MASS_FACTOR (8) times their tabled density, the hull material the part displaces as well */near((B.mass-A.mass)/((C.STRUCTURE_MASS_FACTOR*C.PARTS.gen.dens-.2/* 2026-12-23 #187 (expectation changed; user「推力を変更してるので小型機は外装を軽くして反応炉を小さくすれば軽量化されて…」「燃料タンクの密度により外装の重量が変わるように」): the hull material given up weighs its own density, what the hull carries for the tanks stays */)*(C.partVolume(s.parts[0])-C.partVolume(mk({}).parts[0]))),1,5e-3,'mass by the added volume: the density of the reactor less the hull material it displaces (K.hullDens 0.20); the rest, about 0.1 %, is what the heavier ship carries with it (not derived term by term; physics review 2026-12-05)');
 const o=plain(C.serialize(s)),t=C.deserialize(plain(o));assert.equal(o.parts[0].length,60);assert.deepEqual(o.parts[0].dir,[0,1,0]);assert.equal(C.computeStats(t).mass,B.mass);
 // the same axis is turned with the part when it is mirrored
 const m=C.mirrorPart({id:1,k:'gen',c:[150,40,20],d:30,length:60,dir:C.norm([1,0,1])},s);near(m.dir[2],-Math.SQRT1_2);
 // a second reactor inside the capsule's rounded end is refused; beside the tip it is placed
 const u=mk({length:60,dir:[1,0,0]});assert.throws(()=>C.placePart(u,'gen',[176,40,0],6,{},false));
 const made=C.placePart(u,'gen',[190,40,0],10,{length:15,dir:[1,0,0]},false);assert.equal(made.length,15);assert.equal(C.capsulePart(made),true);
 // where a cylinder of the same size would have a corner, another part fits
 assert.equal(C.overlapParts({id:8,k:'gen',c:[150,40,0],d:30,length:60,dir:[1,0,0]},{id:9,k:'gen',c:[183,56,0],d:8}),false);
 assert.equal(C.overlapParts({id:8,k:'gen',c:[150,40,0],d:30,length:60,dir:[1,0,0]},{id:9,k:'gen',c:[170,50,0],d:8}),true);
});

// 2026-12-05 physics and regression reviews
test('a capsule blocks a line of fire by its own shape, and its surface points are spread by area',()=>{
 const s=mk({length:60,dir:[0,1,0]}),ob=C.obstacles(s).find(o=>o.part?.k==='gen');assert.ok(ob,'the capsule is an obstacle with its shape');
 near(ob.part.d,30*.98);near(ob.part.length,60-30*.02);assert.equal(C.capsulePart(ob.part),true);
 // a ray past the corner of its outer box misses it (the box would have stopped it)
 assert.equal(C.rayPart([150+13,40+28,100],[0,0,-1],ob.part),null);assert.ok(C.rayPart([150,40+28,100],[0,0,-1],ob.part));
 for(const L of [45,90,150]){const p={id:1,k:'gen',c:[0,0,0],d:30,length:L,dir:[1,0,0]},m=C.capsuleAxis(p),pts=C.surfSamples(p),tube=pts.filter(q=>Math.abs(q[0])<m.h-1e-9).length;
  near(tube/pts.length,m.h/(m.h+m.r),.08,'the tube\'s share of the points is its share of the area, length '+L);}
 assert.deepEqual(plain(C.capsuleAxis({k:'gen',c:[0,0,0],d:2,length:6,dir:[0,0,0]}).u),[1,0,0],'a zero axis is the ship\'s length');
});
test('a capsule replaced by a spherical kind is that sphere',()=>{
 const s=mk({length:60,dir:[0,1,0]}),k=C.replacementOptions(s.parts[0]).find(x=>x!=='gen'&&C.PARTS[x].shape==='sphere');assert.ok(k,'a spherical kind to replace it with');
 C.replacePart(s,s.parts[0],k);const q=s.parts.find(p=>p.id===1);assert.equal(q.k,k);assert.equal(q.length,undefined);assert.equal(q.dir,undefined);assert.equal(q.d,30);
});
// Re-review (2026-12-05): a zero axis put every surface point on the centre (the generic rotation by dir ran after the
// capsule's own layout), and a tube of almost no length still got a ring of 12 points.
test('the surface points of a capsule lie on its wall, also with a zero axis, and the tube adds none until it has length',()=>{
 for(const dir of [[0,0,0],[0,1,0],[1,2,2]]){const p={id:1,k:'gen',c:[150,40,0],d:30,length:60,dir},m=C.capsuleAxis(p),S=C.surfSamples(p);assert.ok(S.length>96);
  for(const q of S){const t=Math.max(-m.h,Math.min(m.h,(q[0]-p.c[0])*m.u[0]+(q[1]-p.c[1])*m.u[1]+(q[2]-p.c[2])*m.u[2])),a=[p.c[0]+m.u[0]*t,p.c[1]+m.u[1]*t,p.c[2]+m.u[2]*t];near(Math.hypot(q[0]-a[0],q[1]-a[1],q[2]-a[2]),15,1e-9,'on the wall '+dir);}}
 assert.equal(C.surfSamples({id:1,k:'gen',c:[0,0,0],d:30,length:30.0001,dir:[1,0,0]}).length,96,'no ring on a tube of no length');
 assert.equal(C.surfSamples({id:1,k:'gen',c:[0,0,0],d:10,length:100000,dir:[1,0,0]}).length,96+512*12,'the ring count is bounded');
});
// The diameter slider keeps the proportions of every reactor that has a length, also one set back to a sphere
// (length = diameter): before, shrinking that sphere's diameter left the old length and made a capsule of it.
test('the editor scales a reactor length with its diameter also when the length equals the diameter',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),m=app.match(/case 'ed':[^\n]*?editSel\(it => \{([^\n]*?)it\.d = v; \}\)/);assert.ok(m,'the diameter slider');
 const run=new Function('it','v','C','(()=>{'+m[1]+'it.d = v;})();return it;'),Cx={PARTS:{gen:{}},equipmentSpec:()=>null,CAPSULE_KINDS:C.CAPSULE_KINDS,capsulePart:C.capsulePart};
 const a=run({k:'gen',d:30,length:30},20,Cx);assert.equal(a.length,20);assert.equal(C.capsulePart(a),false,'still a sphere');
 const b=run({k:'gen',d:30,length:60},20,Cx);near(b.length,40);const c=run({k:'gen',d:30},20,Cx);assert.equal(c.length,undefined);
 const r=run({k:'gen',d:30,length:60,room:[1,1,1]},20,Cx);assert.equal(r.length,60,'a reactor room is not a capsule');
});
// 2026-12-05 (user「カプセルの長さは自分で決めれるようにして」): the placing panel has the capsule's length and axis; a reactor new
// from the list takes them (they start at 1.5 diameters, fore and aft), and the length keeps its ratio when the diameter changes.
test('the placing panel lets the player choose the capsule length and axis of a new reactor',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),pick=name=>{const m=app.match(new RegExp('function '+name+'\\([^\\n]*\\n(?:[^\\n]*\\n)*?\\}\\n'))||app.match(new RegExp('function '+name+'\\([^\\n]*\\}\\n'));assert.ok(m,name);return m[0];};
 const st={},make=tpl=>new Function('st','C','activeTemplate',pick('capsuleChoice')+pick('capsulePreviewShape')+'return capsulePreviewShape;')(st,C,()=>tpl?{data:tpl}:null);
 assert.deepEqual(plain(make(null)('gen',10)),{length:15,dir:[1,0,0]},'the start: 1.5 diameters, fore and aft');
 st.capsuleRatio=2.5;st.capsuleAxis='z';assert.deepEqual(plain(make(null)('gen',4)),{length:10,dir:[0,0,1]});assert.deepEqual(plain(make(null)('gen',5)),{length:12.5,dir:[0,0,1]},'the ratio is kept');
 st.capsuleRatio=1;assert.equal(C.capsulePart({k:'gen',d:5,...make(null)('gen',5)}),false,'a length equal to the diameter is a sphere');
 st.capsuleRatio=.2;assert.equal(make(null)('gen',10).length,15,'a ratio under 1 is not a choice');
 st.capsuleRatio=3;assert.deepEqual(plain(make({k:'gen',d:7,length:14,dir:[0,1,0]})('gen',7)),{length:14,dir:[0,1,0]},'placing a copy keeps the copied shape');
 for(const t of ["slider('pcaplen','カプセルの全長'","seg('pcapaxis'","case 'pcaplen':","if(d.pcapaxis)"])assert.ok(app.includes(t),t);
});
