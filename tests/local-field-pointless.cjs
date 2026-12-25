// S-18 (2026-12-04, docs/judgment-audit-2026-12-04.md; user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」): a local field met only
// hits that carry a point. The strategic map's profiles (data/fleet.js) have no surface, so their fire never carries one, and the ISD's local
// fields (docs/shield-redesign-spec-2026-11-29.md「主シールドを抜けたエネルギーの砲火は局点シールドが受ける」) did nothing there. Fire without a
// point now meets them by expectation: by the share of the hull's outline, seen from the side the fire comes from, whose point stands inside a
// sphere (Core localFieldCoverOf), and aimed fire at a part inside a sphere meets it there. Rounds pass, as before.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),D=vm.runInContext('YardFleetData',cx).designs,copy=x=>JSON.parse(JSON.stringify(x));
/* 2026-12-25 #209 (user「作例はこれを使って」,「統合艦橋も廃止」): the delivered Imperial has no bridge standing outside its hull, only command rooms inside a structure, which an aim cannot single out (Q-12, user「攻撃が通じるなら」).
   out: the bridge that stood out of the former one, where it stood */
const OUT={k:'bridge',w:113.832,hits:1,crew:16,size:1,at:.203,exp:.9969,y:.65,z:0,r:.005,share:7.959458048441438e-7,domain:'main',name:'艦橋'};
const isd=(fields=true,out=false)=>{const p=copy(D.imperial.p);if(out)p.modules.push({...OUT});if(!fields)p.localFields=[];const u=C.fleetUnit('i','i',p,1);u.pos=[0,0,0];u.yaw=0;u.shield=0/* the main field down: all of it reaches the hull */;C.localFieldState(u);return u;};
const ctx=()=>({time:0,rand:()=>.5,ev(){},sunk(){},out(){},hit(){},damage:1});
const fire=(u,from,amt,aim=null)=>{const inc=C.combatIncoming();C.combatAdd(inc,u,from,amt,aim,'x');C.combatResolve(ctx(),u,inc,.25,C.fleetSystems(u));return inc;};
const drop=u=>u.localFieldTT.map((v,i)=>u.p.localFields[i].capacityTT-v);
const share=(T,f,i)=>T[f].filter(g=>g.fields[0]===i).reduce((n,g)=>n+g.share,0);

test('the ISD\'s fields cover its outline from above, astern and their own sides, and nothing from below',()=>{
 const p=D.imperial.p;assert.ok(!p.surface&&p.localFields?.length===2,'the map\'s profile: no surface, two local fields');
 const T=C.localFieldCoverOf(p);assert.equal(T.length,6);
 for(const f of [0,1,4])assert.ok(share(T,f,0)>0&&share(T,f,1)>0,'face '+f+': both domes stand on that side');
 assert.equal(T[5].length,0,'from below the hull stands in the way');
 const [port,stbd]=p.localFields[0].center[2]<0?[0,1]:[1,0];assert.ok(share(T,2,stbd)>share(T,2,port)&&share(T,3,port)>share(T,3,stbd),'each dome from its own side');
 for(const t of T){const sum=t.reduce((n,g)=>n+g.share,0);assert.ok(sum>=0&&sum<.5,'a share of the outline');for(const g of t)assert.ok(g.fields.every((i,k)=>k===0||i>g.fields[k-1]),'met in order');}
});

test('lasers with no point meet the fields from where they come; rounds and fire from below pass',()=>{
 const above=isd();fire(above,[0,5000,0],{sf:1,hull:1,shot:1});assert.ok(drop(above).every(d=>d>0),'from above: both drawn on '+drop(above));
 const astern=isd();fire(astern,[-5000,0,0],{sf:1,hull:1,shot:1});assert.ok(drop(astern).every(d=>d>0),'from astern');
 const below=isd();fire(below,[0,-5000,0],{sf:1,hull:1,shot:1});assert.deepEqual(drop(below),[0,0],'from below');
 const rounds=isd();fire(rounds,[0,5000,0],{direct:1,shot:1});assert.deepEqual(drop(rounds),[0,0],'rounds pass every field');
 const inside=isd();fire(inside,[0,5000,0],{direct:1,beamIn:1,shot:1});assert.ok(drop(inside).every(d=>d>0),'energy fire from inside the main field meets them (S-8)');
});

test('aimed fire at the bridge under the domes meets the field there',()=>{
 const spread=isd();fire(spread,[0,5000,0],{sf:1,hull:1,shot:1});
 const aimed=isd(true,true),inc=fire(aimed,[0,5000,0],{sf:1,hull:1,shot:1},'bridge');assert.ok(inc.snipe?.bridge>0,'held on the bridge');
 assert.ok(drop(aimed).reduce((a,b)=>a+b,0)>drop(spread).reduce((a,b)=>a+b,0)*2,'more of it meets the field: '+drop(aimed)+' / '+drop(spread));
 const inside=isd();fire(inside,[0,5000,0],{sf:1,hull:1,shot:1},'bridge');assert.deepEqual(drop(inside),drop(spread),'command rooms inside the hull: the fire goes at the ship as a whole');
});

test('a field at the top of a plain hull covers about its footprint over the outline',()=>{
 const p={len:300,height:60,width:105,localFields:[{part:1,center:[0,30,0],radiusM:30,capacityTT:30}]},T=C.localFieldCoverOf(p),est=30*30/(150*52.5);
 const top=share(T,4,0);assert.ok(top>est*.7&&top<est*1.3,'top '+top.toFixed(3)+' ~ '+est.toFixed(3));assert.equal(T[5].length,0,'not from below');
 assert.equal(C.localFieldCoverOf(p),T,'built once per profile');
});
