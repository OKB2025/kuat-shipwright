// 2026-12-27 (user「イモビライザーの実装に合わせてヴィンディケイターやエンフォーサーなども追加して」): the Vindicator and the Enforcer, on the Immobilizer 418's
// hull, from Fractalsponge's pictures, and the frigate-size 25 TT triple turret (docs/vindicator-enforcer-2026-12-27.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console:{log(){},warn(){},error:console.error},performance});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),copy=v=>JSON.parse(JSON.stringify(v));
const source=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/'+k+'.json.gz')))),prepared=k=>{cx.raw=zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'prepared.json.gz'))).toString();return vm.runInContext('JSON.parse(raw).profile',cx);};
const SHIPS={vindicator:{fits:{single40:4,quad200:11,pd:14},engines:5,gen:4,air:72,TT:120},enforcer:{fits:{triple25F:4,quad500:3,ionL500MT:6,pd:10},engines:6,gen:5,air:36,TT:191}};

test('the 25 TT triple turret, 34 m long, is offered to every design; its shape is sheet 54 at .63 of its size',()=>{
 const line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = [')),en=read('js/lang-en.js'),b=C.FITS.triple25F,A=C.REFERENCE_ASSETS.r24_triple25,B=C.REFERENCE_ASSETS[b.asset],k=.63;
 assert.ok(line.includes('...(C.SCALED_GUN_KEYS||[])'),'in the weapon list');assert.deepEqual([...C.SCALED_GUN_KEYS],['triple25F']);assert.equal(!!b.catalogHidden,false);
 for(const t of [b.name,b.short,b.desc])assert.ok(en.includes(JSON.stringify(t)+':'),'in English: '+t);
 A.size.forEach((v,i)=>near(B.size[i],v*k,1e-9,'size '+i));near(b.fm,33.6,.1,'length');
 A.barrelCenters.forEach((q,i)=>{near(B.barrelCenters[i].boreRadiusM,q.boreRadiusM*k,1e-9,'bore');q.muzzle.forEach((v,j)=>near(B.barrelCenters[i].muzzle[j],v*k,1e-9,'muzzle'));});
 assert.equal(b.tt,75);assert.ok(A.data&&B.data===A.data,'the mesh is the sheet\'s own');
});
// 2026-12-31 (user「通常のはサイズが間違ってたみたいだから削除で」)
test('the 53 m one is no gun any more: a saved design gets the 34 m one in the same place, and says how many',()=>{
 assert.equal(C.FITS.triple25,undefined);assert.ok(!C.R24_NEW_GUN_KEYS.includes('triple25'));assert.equal(C.FITS.triple25F.name,'25TT 3連装ターボレーザー');assert.equal(Object.values(C.FITS).filter(d=>/^25TT 3連装/.test(d.name)).length,1);
 const old=source('enforcer'),now=C.deserialize(copy(old));assert.equal(now.resizedGuns,undefined);for(const f of old.fits)if(f.k==='triple25F')f.k='triple25';
 const s=C.deserialize(copy(old)),guns=l=>copy(l.filter(f=>f.k==='triple25F').map(f=>({p:f.p,n:f.n,a:f.a,float:!!f.float})));assert.equal(s.resizedGuns,4);assert.deepEqual(guns(s.fits),guns(now.fits));assert.ok(!JSON.stringify(C.serialize(s)).includes('"triple25"'));
 const app=read('js/app.js');assert.ok(app.includes("'resizedGuns'")&&/s\.resizedGuns; delete s\.resizedGuns/.test(app),'the page says it once');
});

for(const [key,want] of Object.entries(SHIPS))test(key+': guns of the weapon list, engines, generation, craft and troops of the notes, on the hull the Immobilizer 418 has',()=>{
 const d=source(key),row=F.designs[key],o=F.designs.immobilizer418,line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = ['));
 assert.equal(d.faction,'empire');assert.equal(row.faction,'empire');assert.ok(d.parts.every(p=>!p.skinAsset&&p.form!=='reference'),'no part shows a model of another work');
 const n={};for(const f of d.fits){n[f.k]=(n[f.k]||0)+1;assert.equal(!!C.FITS[f.k].catalogHidden,false,f.k);assert.ok(line.includes("'"+f.k+"'")||C.STRUCTURE_GUN_KEYS.includes(f.k)||C.SCALED_GUN_KEYS.includes(f.k),f.k+' is in the weapon list');}
 assert.deepEqual(n,want.fits);assert.equal(d.parts.filter(p=>p.k==='engine').length,want.engines);
 for(const list of ['parts','fits'])for(const p of d[list])if(C.techGenCarrier(list,p))assert.equal(p.techGen,want.gen,p.label||p.k);
 assert.equal(d.plannedAir.reduce((t,w)=>t+w.count,0),want.air);assert.equal(d.plannedGround.reduce((t,w)=>t+w.count,0),576);
 assert.equal(row.model.modelKey,C.profileModelKey(C.storedKinds(row.model)),'its stored figures are in use');near(row.p.len,o.p.len,.5,'length');near(row.p.width,o.p.width,4,'width');near(row.p.accel/9.80665*100/* the battle's metres are a hundredth */,3000,300,'acceleration (G)');
 const P=prepared(key);near(P.grid.P/4.184e21,want.TT,6,'reactor output, TT/s');
 assert.deepEqual(copy(C.EXAMPLE_DOCTRINES[key]),{type:'heavyFrigate',roles:['utility']});assert.deepEqual(copy(C.EXAMPLE_DOCTRINES.immobilizer418),{type:'heavyFrigate',roles:['interdictor']});
});

// 2026-12-28: four guns on each ship's belly had sunk into the hull when their seats were drawn, and the game took them as out of use. This test read a list the stored
// figures do not have, so it saw nothing; it now looks at the stored design the game opens, which keeps the mark, and at every bundled ship.
const stored=k=>{const j=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz'))));return j.ship||j;};
test('every gun and fitting of every bundled design stands on a surface',()=>{
 const dir=path.join(root,'data/examples'),keys=fs.readdirSync(dir).filter(k=>fs.existsSync(path.join(dir,k,'design.json.gz')));assert.ok(keys.length>100&&Object.keys(SHIPS).every(k=>keys.includes(k)));
 const off=keys.flatMap(k=>(stored(k).fits||[]).filter(f=>f.float).map(f=>`${k}: ${f.id} ${f.k}`));assert.deepEqual(off,[]);
});
test('the four belly guns stand below the plate over them, on pedestals that reach into the hull',()=>{
 const Y={vindicator:{pd:[[369,41.1],[38.7,43.3]]},enforcer:{ionL500MT:[[369,41.1]],pd:[[38.7,45.2]]}};
 for(const key of Object.keys(SHIPS))for(const [k,at] of Object.entries(Y[key]))for(const [x,y] of at){const g=stored(key).fits.filter(f=>f.k===k&&Math.abs(f.p[0]-x)<.05&&f.n[1]<-.9&&Math.abs(f.p[2])>40);assert.equal(g.length,2,`${key} ${k} at ${x}`);for(const f of g)near(f.p[1],y,.05,`${key} ${k} at ${x}`);}
});

test('the Empire\'s patrols and escorts sail them',()=>{
 const app=read('js/app.js'),foes=app.split('\n').find(l=>l.startsWith('const PATROL_FOES')),i=app.indexOf('const VOY_FLEET_DOCTRINE'),emp=app.slice(i,app.indexOf('republic:',i)),page=read('index.html');
 for(const k of Object.keys(SHIPS)){assert.ok(foes.slice(foes.indexOf('empire:')).includes("'"+k+"'"),k+' on patrol');assert.ok(emp.slice(emp.indexOf('escorts:')).includes("'"+k+"'"),k+' as an escort');}
 assert.match(page,/data-credit="ships-fractalsponge"[^\n]*ヴィンディケイター級、エンフォーサー級/,'credited');
});

test('in the menu\'s fleet battle their main guns fire and hit',()=>{
 for(const key of Object.keys(SHIPS)){const foe='munificent',w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[key,foe].map(k=>({key:k,name:k,p:prepared(k),info:copy(F.designs[k].info)})),sides:[{faction:'empire',ai:false},{faction:'cis',ai:false}],
  fleets:[[{design:key,air:[],ground:[],troops:0}],[{design:foe,air:[],ground:[],troops:0}]]}),U=[...w.units.values()],home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const u of U){const g=[...w.groups.values()].find(q=>q.units.includes(u.id));Object.assign(g,{sys:home,transit:null,inbound:null,order:{type:'hold'}});Object.assign(u,{sys:home,pos:[(u.side?1:-1)*4000,0,0],velocity:[0,0,0],yaw:u.side?Math.PI:0,warp:null,jump:null});}
 const a=U.find(u=>u.side===0),b=U.find(u=>u.side===1);let fired=0;for(let t=0;t<30&&!b.dead;t+=.25){a.order={...a.order,type:'attack',target:b.id,fire:true};R.tick(w,.25);fired+=a.gunFiredTT||0;}
 assert.ok(fired>0,key+' fired');assert.ok(a.dmgDone>0,key+' hit');}
});
