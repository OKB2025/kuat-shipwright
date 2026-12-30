// 2026-12-28 (user「イモビライザーはそこまで大きな重力井戸を生成できないように ドミネーター級を作って」, of its projectors「なんでカプセル型？球体でいいのでは？」): the Dominator, the interdictor on the
// Imperial's hull, from Fractalsponge's pictures (docs/dominator-2026-12-28.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console:{log(){},warn(){},error:console.error},performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),copy=v=>JSON.parse(JSON.stringify(v));
const source=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/'+k+'.json.gz')))),prepared=k=>{cx.raw=zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'prepared.json.gz'))).toString();return vm.runInContext('JSON.parse(raw)',cx);};
const KEY='dominator',d=source(KEY),P=prepared(KEY),row=F.designs[KEY];

test('guns of the weapon list, on the hull, the engines and the bridge of the Imperial, with the craft, troops, type and generation of the notes',()=>{
 const line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = [')),n={};
 for(const f of d.fits){n[f.k]=(n[f.k]||0)+1;assert.equal(!!C.FITS[f.k].catalogHidden,false,f.k);assert.ok(line.includes("'"+f.k+"'")||C.R24_NEW_GUN_KEYS.includes(f.k)&&line.includes('...(C.R24_NEW_GUN_KEYS||[])')||f.k==='trc',f.k+' is in the weapon list');}
 assert.deepEqual(n,{triple40:9,trc:2,quad70Side:2,pd:36,oct40:2,quad40:6});
 assert.equal(d.faction,'empire');assert.equal(row.faction,'empire');assert.ok(d.parts.every(p=>!p.skinAsset||p.equipmentId||p.k==='engine'),'only listed equipment and engines carry a model');
 near(row.p.len,F.designs.imperial.p.len,2,'length');near(row.p.width,F.designs.imperial.p.width,8,'width');assert.equal(d.parts.filter(p=>p.k==='engine').length,7);
 assert.equal(d.plannedAir.filter(w=>/TIE/.test(w.name)).reduce((t,w)=>t+w.count,0),72);assert.equal(d.plannedGround.find(g=>g.count===9216)?.count,9216);
 for(const list of ['parts','fits'])for(const p of d[list])if(C.techGenCarrier(list,p))assert.equal(p.techGen,['triple40','quad40','quad70Side'].includes(p.k)?3:5,p.label||p.k);
 assert.deepEqual(copy(C.EXAMPLE_DOCTRINES[KEY]),{type:'lineDestroyer',roles:['hunter','interdictor']});
 assert.equal(row.model.modelKey,C.profileModelKey(C.storedKinds(row.model)),'its stored figures are in use');
});
test('four spheres of the shared projector, one to a globe, and the widest well of the examples that are fed by its reactors',()=>{
 const W=d.parts.filter(p=>p.k==='gravityWell');assert.equal(W.length,4);for(const p of W){assert.equal(p.d,160);assert.ok(!p.length&&!p.room,'a sphere');}
 const V=4*Math.PI*160**3/6,w=P.profile.gravityWell;near(w.volumeM3/V,1,1e-3,'volume');near(w.radiusM/C.gravityWellReach(V),1,1e-6,'the shared rule');near(w.radiusM/1e3,9825,30,'radius, km');
 for(const k of ['immobilizer418','mon_mothma'])assert.ok(w.radiusM>prepared(k).profile.gravityWell.radiusM*1.3,'wider than '+k);
 assert.ok(w.powerW<P.profile.grid.P*.5,'under half of the plant');
});
test('opened as the game opens it every gun keeps its seat, and the stored figures carry no bad warning',()=>{
 const w=P.displayStats.warnings;assert.ok(Array.isArray(w),'the warnings are stored');assert.deepEqual(copy(w.filter(x=>x.lv==='bad'||x.lv==='warn')),[]);
 const stored=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',KEY,'design.json.gz'))));assert.deepEqual((stored.fits||stored.design?.fits).filter(f=>f.float).map(f=>f.id),[]);near(P.displayStats.allGunVolleyTT,3240,1,'all its guns fire, TT');
 assert.match(read('index.html'),/data-credit="ships-fractalsponge"[^\n]*ドミネーター級/,'credited');assert.ok(read('js/lang-en.js').includes('"'+d.name+'":'),'its name in English');
});
test('in the menu\'s fleet battle it reaches a lane from the middle of the system and pulls out what passes, where the 418 does not reach',()=>{
 for(const [key,hit] of [[KEY,true],['immobilizer418',false]]){
  const des=[['imperial2','p'],[key,'w']].map(([k,q])=>({key:q,name:k,p:prepared(k).profile,info:copy(F.designs[k].info)})),r=k=>({design:k,air:[],ground:[],troops:0});
  const w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:des,sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[r('p')],[r('w')]]}),g=[...w.groups.values()].find(x=>x.side===0),eg=[...w.groups.values()].find(x=>x.side===1),u=w.units.get(g.units[0]),e=w.units.get(eg.units[0]),S=w.sector,home=S.systems.findIndex(s=>s.gal==='kuat'),sc=R.systemScene(w,home);
  let way=null;for(const a of S.systems)for(const b of S.systems){if(way||a===b)continue;const s=R.routeItinerary(S,a.id,b.id)?.segments?.[0];if(s?.path.length>=3&&s.path[1]===home)way=s.path;}
  u.order.fire=e.order.fire=false;for(const [q,x,at,pos] of [[g,u,way[0],[7e4,0,0]],[eg,e,home,[sc.center[0]+1e4,0,sc.center[2]+5e4]]]){q.order={type:'hold'};q.sys=x.sys=at;x.pos=pos;x.velocity=[0,0,0];}
  assert.equal(R.orderUnit(w,e.id,{well:'on',wellAim:{lane:way[0]}}),true);const run=(s,stop)=>{for(let i=0;i<s*4&&!stop?.();i++)R.tick(w,.25);};run(75);
  assert.equal(C.wellRadius(e)>0,hit,key+' reaches the lane');u.hyperE=C.hyperUnitNeedJ(u);assert.equal(R.orderJump(w,g.id,way[2]).ok,true);run(3000,()=>!!g.transit);run(4000,()=>g.sys!=null);
  assert.equal(g.sys,hit?home:way[2],key);if(hit)assert.equal(R.jumpBarred(w,u),'interdicted');}
});
