'use strict';
// 2026-12-28 (user「インペラー級とコンペラー級、インペラー級はコンペラー級がベースのフリートキャリアとして建造(フラクタル艦)」,「もっと運用甲板を奥まで伸ばして」,「コンペラー/インペラーもそういう細かいものは置かなくていい」): the star
// cruiser and the fleet carrier on its hull, from Fractalsponge's pictures, and the line of squadrons coming home (docs/compellor-impellor-2026-12-28.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console:{log(){},warn(){},error:console.error},performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),copy=v=>JSON.parse(JSON.stringify(v));
const source=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/'+k+'.json.gz')))),prepared=k=>{cx.raw=zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'prepared.json.gz'))).toString();return vm.runInContext('JSON.parse(raw)',cx);};
const KEYS=['compellor','impellor'],D=Object.fromEntries(KEYS.map(k=>[k,source(k)])),P=Object.fromEntries(KEYS.map(k=>[k,prepared(k)])),barrels=d=>d.fits.reduce((n,f)=>n+({oct40:8,quad40:4}[f.k]||0),0),TIE=Object.keys(R.CRAFT).find(k=>/^TIE\/ln/.test(R.CRAFT[k].name));

test('one hull, the guns of the weapon list, the craft and troops of the notes, a type and a generation for each',()=>{
 const line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = ['));
 for(const [k,len,guns,rows,craft,troops,doctrine] of [['compellor',4342,568,40,288,9216,{type:'lightCruiser',roles:['hunter','wing','line']}],['impellor',3550,360,32,1728,18432,{type:'lightCruiser',roles:['carrier','hunter','wing','line']}]]){const d=D[k],row=F.designs[k];
  for(const f of d.fits){assert.equal(!!C.FITS[f.k].catalogHidden,false,f.k);assert.ok(line.includes("'"+f.k+"'")||C.R24_NEW_GUN_KEYS.includes(f.k)&&line.includes('...(C.R24_NEW_GUN_KEYS||[])')||C.R24_LAUNCHER_KEYS.includes(f.k)&&line.includes('...(C.R24_LAUNCHER_KEYS||[])'),f.k+' is in the weapon list');}
  near(row.p.len,len,25,k+' length');assert.equal(barrels(d),guns,k+' 40 TT barrels');assert.equal(d.fits.filter(f=>f.k==='mslEdge57').length,rows,k+' edge launchers');assert.equal(d.faction,'empire');assert.equal(row.faction,'empire');
  assert.equal(d.plannedAir.filter(w=>/TIE/.test(w.name)).reduce((t,w)=>t+w.count,0),craft);assert.equal(d.plannedGround.filter(g=>g.count===9216).reduce((t,g)=>t+g.count,0),troops);
  for(const list of ['parts','fits'])for(const p of d[list])if(C.techGenCarrier(list,p))assert.equal(p.techGen,p.k==='quad40'?3:5,p.label||p.k);
  assert.deepEqual(copy(C.EXAMPLE_DOCTRINES[k]),doctrine);assert.equal(row.model.modelKey,C.profileModelKey(C.storedKinds(row.model)),'its stored figures are in use');
  assert.ok(read('js/lang-en.js').includes('"'+d.name+'":'),'its name in English');}
 const engines=k=>D[k].parts.filter(p=>p.k==='engine').map(p=>[p.c,p.d]);assert.deepEqual(engines('impellor'),engines('compellor'),'the same engines in the same places');near(F.designs.impellor.p.width,F.designs.compellor.p.width,2,'the same beam');
 assert.match(read('index.html'),/data-credit="ships-fractalsponge"[^\n]*コンペラー級、インペラー級/,'credited');
});
test('no window parts, lamps or other small trim (the game draws the windows), and files no larger than those of the other capital ships',()=>{
 for(const k of KEYS){assert.ok(D[k].lights===undefined&&C.hullLights(D[k])!=='off','the game draws the lit windows on its walls, as on the Imperial');assert.deepEqual(D[k].parts.filter(p=>/灯火|舷窓|連続窓|通風口|配管/.test(p.label||'')).map(p=>p.label),[]);assert.ok(D[k].parts.length<400,k+' parts '+D[k].parts.length);
  const size=q=>fs.statSync(path.join(root,'data/examples',q,'design.json.gz')).size;assert.ok(size(k)<size('allegiance'),k+' '+size(k));}
});
test('the stored figures carry no warning, everything planned is aboard, and the plant and the acceleration are near the notes',()=>{
 for(const [k,tt,g] of [['compellor',21511,3200],['impellor',11950,3600]]){const S=P[k].displayStats,p=P[k].profile;assert.ok(Array.isArray(S.warnings));assert.deepEqual(copy(S.warnings.filter(x=>x.lv==='bad'||x.lv==='warn')),[],k);
  near(p.grid.P/4.184e21/tt,1,.05,k+' reactors');assert.ok(S.accelG>(k==='compellor'?.95:.75)*g&&S.accelG<1.05*g,k+' '+S.accelG+' G');
  const stored=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz'))));assert.deepEqual((stored.fits||stored.design?.fits).filter(f=>f.float).map(f=>f.id),[]);}
});
test('the carrier\'s decks run in from the bow to before the main reactor, and each has its hatch',()=>{
 const d=D.impellor,deck=d.parts.filter(p=>p.k==='hangar'&&p.airRole==='flight'),gen=d.parts.find(p=>p.k==='gen'),fore=gen.c[0]+gen.d/2;assert.equal(deck.length,21);assert.equal(P.impellor.profile.mouths.filter(m=>m.bs).length,21);
 const bow=deck.filter(p=>p.aviationSurfaces.fore);assert.equal(bow.length,6);assert.equal(bow.filter(p=>p.room[0]>=660).length,5);for(const p of bow)assert.ok(p.c[0]-p.room[0]/2>fore+20,p.label+' stops before the reactor');
 assert.ok(P.impellor.profile.deckReady>14000,'TIE/ln that find a place on the decks '+P.impellor.profile.deckReady);
});
function fleet(key,squads){
 const d=copy(F.designs[key]),e=copy(F.designs.imperial);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air:Array.from({length:squads},(_,i)=>({craft:TIE,n:12,wingNo:1+Math.floor(i/6)}))}],[{design:'B',air:[]}]]});
 const u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],400000));R.orderGroup(w,t.group,{type:'hold'});R.orderGroup(w,u.group,{type:'hold'});u.p={...u.p,airCtl:9999};
 return {w,u,S:[...w.squads.values()].filter(s=>s.home===u.id)};
}
function outAndHome(key,squads,most){
 const {w,S}=fleet(key,squads),run=(s,stop)=>{for(let i=0;i<s*4;i++){R.tick(w,.25);if(stop?.())return (i+1)/4;}return null;};for(const g of w.wings.values())R.orderWing(w,g.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);
 const out=run(300,()=>S.every(s=>s.state==='out'&&w.time>=(s.ops?.t1??0)));assert.ok(out,key+': all out');run(10);for(const g of w.wings.values())g.recall=true;const mouths=new Set(),home=run(most,()=>{for(const s of S)if(s.ops?.k==='land')mouths.add(s.ops.m);return S.every(s=>s.state==='docked');});
 assert.ok(home,`${key}: ${S.filter(s=>s.state==='docked').length} of ${squads} squadrons home in ${most} s`);assert.equal(S.reduce((n,s)=>n+s.n,0),squads*12,key+': none lost');return {out,home,mouths:mouths.size};
}
test('in the menu\'s fleet battle all 1,728 craft of the carrier go out and come home',()=>{const r=outAndHome('impellor',144,600);assert.ok(r.out<180);assert.ok(r.mouths>=3,'by several hatches');});
test('a wing coming home closes up at the hatch, shares the hatches and is aboard in minutes, on the older ships too',()=>{
 outAndHome('compellor',24,180);/* 640 s before */const s=outAndHome('secutor',24,200);/* 428 s before */assert.ok(s.mouths>1,'by more than one hatch');outAndHome('imperial',12,180);/* 258 s before */
});
test('squadrons shut out by vehicles standing in the only hatch do not hold up those that still fit past them',()=>{
 const big=Object.keys(R.CRAFT).find(k=>/^Gamma/.test(R.CRAFT[k].name));assert.ok(big);const d=copy(F.designs.procursator),e=copy(F.designs.imperial);d.key='A';e.key='B';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air:[...Array.from({length:4},()=>({craft:big,n:3,wingNo:1})),...Array.from({length:8},(_,i)=>({craft:TIE,n:12,wingNo:2+Math.floor(i/6)}))],ground:R.canonGround([{kind:'vehicle',type:'atat',count:20}],'empire')}],[{design:'B',air:[]}]]});
 const u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],400000));R.orderGroup(w,t.group,{type:'hold'});R.orderGroup(w,u.group,{type:'hold'});u.p={...u.p,airCtl:9999};
 const S=[...w.squads.values()].filter(s=>s.home===u.id),run=(s,stop)=>{for(let i=0;i<s*4;i++){R.tick(w,.25);if(stop?.())return true;}return false;};
 for(const g of w.wings.values())R.orderWing(w,g.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id});assert.ok(run(600,()=>S.every(s=>s.state==='out'&&w.time>=(s.ops?.t1??0))),'all out');
 assert.equal(R.orderHatch(w,u.id,0,'atat',3).ok,true);run(200);
 for(const g of w.wings.values())if(S.some(s=>s.wing===g.id&&s.craft===big))g.recall=true;run(60);for(const g of w.wings.values())g.recall=true;
 const T=S.filter(s=>s.craft===TIE),home=run(700,()=>T.every(s=>s.state==='docked'));assert.ok(S.filter(s=>s.craft===big).every(s=>s.state!=='docked'),'the larger craft are shut out');assert.ok(home,T.filter(s=>s.state==='docked').length+' of 8 squadrons home');
});
