// 2026-12-30 (user「ということでワンオフ艦」) the Chimaera with the Eye of Sion's ring, as the user sent it (docs/chimaera-2026-12-30.md). Run: node --test tests/chimaera-2026-12-30.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v)),K='chimaera';
const design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',k+'.json.gz')))),REV=(k,v)=>v&&typeof v==='object'&&typeof v.$num==='string'?({NaN,Infinity,'-Infinity':-Infinity})[v.$num]:v;
const figures=()=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',K,'prepared.json.gz'))),REV),profile=()=>C.emptyDesignProfile(figures().profile);

test('an Imperial I with the ring: every gun and part of it, seated as the game opens it, in the compartments of the Imperial I',()=>{
 const d=design(K),e=design('imperial'),ids=new Set(d.fits.map(f=>f.id));for(const f of e.fits)assert.ok(ids.has(f.id),'gun '+f.id);assert.equal(d.fits.length,e.fits.length+6);
 const t=C.deserialize(J(d));C.remount(t,{keepFitPose:true});assert.deepEqual(t.fits.filter(f=>f.float).map(f=>f.id),[]);assert.equal(t.parts.filter(p=>/^シオンの目/.test(p.label||'')&&p.k==='hyper').length,3);
 const leaves=q=>q.a?leaves(q.a)+leaves(q.b):1;assert.equal(leaves(d.zones.root),leaves(e.zones.root));assert.equal(data.designs[K].faction,'empire');
});
test('the ring alone is of the New Republic\'s time (user「キメラは輪の部分だけ新共和国時代に」); the ship\'s own parts, guns and rooms are not',()=>{
 const d=design(K),e=design('imperial'),was=new Map([...e.parts,...e.fits].map(p=>[p.id,p])),ring=[...d.parts.filter(p=>C.techGenCarrier('parts',p)),...d.fits].filter(p=>!was.has(p.id));assert.equal(ring.length,31);for(const p of ring)assert.equal(p.techGen,6,p.id+' '+(p.label||p.k));
 for(const p of [...d.parts,...d.fits])if(was.has(p.id))assert.equal(p.techGen,was.get(p.id).techGen,p.id);assert.equal(d.techGen,4,'the rooms made of its zones follow this');assert.equal(C.shipGeneration(d),6);
});
test('its painted pictures are the eight that were sent',()=>{
 const d=design(K);assert.equal(Object.keys(d.decalImages).length,8);assert.deepEqual([...new Set(d.decals.filter(q=>q.kind==='image').map(q=>q.image))].sort(),Object.keys(d.decalImages).sort());
});
test('its three main engines are shut down (no reactor): told, but no fault; the engines of the ring drive it',()=>{
 const f=figures().displayStats,W=f.warnings||[];assert.equal(f.engStopped,3);assert.equal(f.unconnected,0);assert.deepEqual(W.filter(w=>w.lv!=='info').map(w=>w.text),[]);assert.ok(W.some(w=>/^止めてあるエンジンが 3 基/.test(w.text)));assert.ok(f.accelG>1500);
 // the same for any ship: 「接続しない」 chosen for an engine is told as such; no word of it while they all run
 const d=design('gr75'),e=d.parts.filter(p=>p.k==='engine');assert.ok(e.length>1);const told=x=>{const S=C.computeStats(C.deserialize(J(x)));return J([S.engStopped||0,S.unconnected,S.warnings.filter(q=>/エンジン|ノズル/.test(q.text)).map(q=>q.lv)]);};
 assert.deepEqual(told(d),[0,0,[]]);const x=J(d);x.parts.find(p=>p.id===e[0].id).reactor=0;assert.deepEqual(told(x),[1,0,['info']]);
});
test('its ring in battle: open within, aimed at where the ship is, round it a shield that holds it',()=>{
 const p=profile(),T=C.surfaceShell(p.surface),hit=(o,d)=>{for(let i=0;i<T.length;i+=9){const a=[T[i],T[i+1],T[i+2]],u=C.sub([T[i+3],T[i+4],T[i+5]],a),v=C.sub([T[i+6],T[i+7],T[i+8]],a),q=C.cross(d,v),D=C.dot(u,q);if(Math.abs(D)<1e-9)continue;const t=C.sub(o,a),x=C.dot(t,q)/D;if(x<0||x>1)continue;const c=C.cross(t,u),y=C.dot(d,c)/D;if(y>=0&&x+y<=1&&C.dot(v,c)/D>0)return true;}return false;};
 for(const at of [[-820,0],[790,0]])assert.ok(hit([3000,...at],[-1,0,0]),'the ring '+at);for(const at of [[-500,0],[500,0],[300,500]])assert.ok(!hit([3000,...at],[-1,0,0]),'open '+at);
 for(let el=-60;el<=60;el+=30)for(let a=0;a<360;a+=45){const e=el*Math.PI/180,b=a*Math.PI/180,d=[Math.cos(e)*Math.cos(b),Math.sin(e),Math.cos(e)*Math.sin(b)];assert.ok(hit(C.add(C.hullAim(p,d),C.mul(d,5000)),C.mul(d,-1)),`${el} ${a}`);}
 const s=C.shieldShellSemi(p);let far=0;for(let i=0;i<T.length;i+=3)far=Math.max(far,Math.hypot(T[i]/s[0],T[i+1]/s[1],T[i+2]/s[2]));assert.ok(far<1,'outside its shield '+far);
});
test('its craft go out by both hangar mouths and come home past the ring, none lost, with the ship in a turn too',()=>{
 const TIE=Object.keys(R.CRAFT).find(k=>/^TIE\/ln/.test(R.CRAFT[k].name));
 for(const turn of [0,.9])for(const only of [0,1]){const d=J(data.designs[K]),e=J(data.designs.imperial);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air:[1,1].map(wingNo=>({craft:TIE,n:12,wingNo}))}],[{design:'B',air:[]}]]});
  const u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);t.sys=u.sys;w.groups.get(t.group).sys=u.sys;t.pos=C.add(u.pos,[400000,0,0]);R.orderGroup(w,t.group,{type:'hold'});R.orderGroup(w,u.group,turn?{type:'course',hdg:u.yaw+turn}:{type:'hold'});assert.equal(u.p.mouths.length,2);u.p={...u.p,airCtl:999,mouths:[u.p.mouths[only]]};
  const S=[...w.squads.values()].filter(s=>s.home===u.id),until=(f,m)=>{const t0=w.time;while(!f()&&w.time-t0<m)R.tick(w,.25);return f();},n=()=>S.reduce((a,s)=>a+s.n,0);for(const g of w.wings.values())R.orderWing(w,g.id,{type:'strike',target:t.id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);
  assert.ok(until(()=>S.every(s=>s.state==='out'&&!s.ops),90),`out ${only}`);for(let i=0;i<40;i++)R.tick(w,.25);for(const g of w.wings.values())g.recall=true;assert.ok(until(()=>S.every(s=>s.state==='docked'),300),`home ${only}`);assert.equal(n(),24);}
});
test('a ship of its own kind: it can be picked, and no automatic fleet and no patrol\'s enemy has it',()=>{
 const {run}=require(path.join(root,'tests/helpers/trial-page.cjs'))(root),app=s=>JSON.parse(run(`JSON.stringify(${s})`));run(`voy.store[CADRE_KEY]={version:1,list:[]};voyStoreSave=(k,o)=>{voy.store[k]=o;return Promise.resolve(true);};voyEnsureExamples();`);
 assert.ok(app(`voy.designs.has('${K}')`));assert.ok(!app('Object.values(PATROL_FOES).flat()').includes(K));
 for(const f of ['empire','rebel'])for(const scale of app('Object.keys(VOY_SCALES)')){const l=app(`voyObTgs(voyAutoOrbat('${f}','${scale}',R.rng(7),{stance:'attack'})).flatMap(t=>t.ships.map(s=>s.src))`);assert.ok(l.length,scale);assert.ok(!l.includes(K),`${f} ${scale}`);}
});
