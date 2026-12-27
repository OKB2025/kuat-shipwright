// 2026-12-27 (user, KUAT_small_ships.zip: Weapons_S01-S11.json; docs/small-ship-weapons-2026-12-27.md): the user's eleven small-ship weapons as weapons of the list.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),crypto=require('node:crypto'),cp=require('node:child_process'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e,what='')=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`);
const hull=()=>{const s=C.newShip({L:90,W:40,H:20,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1},'小型艦の兵装');s.parts=[];s.fits=[];s.nextId=1;return s;},place=(s,k,x=45)=>C.placeFit(s,k,[x,20,0],[0,1,0],0,false);
// what the names of the user's groups say: number, barrels, a shot, shots a second, barrel m
const GUNS={ssTL200:['S01',1,2e-4,1,7,'turbolaser'],ssQuad371:['S02',4,3.71e-7,4,3.2,'laser'],ssTwin800:['S03',2,8e-7,2,5.2,'laser'],ssTwin310:['S04',2,3.1e-7,3,2.8,'laser'],ssSingle564:['S05',1,5.64e-7,4,4,'laser'],ssIon200:['S06',2,2e-4,1,4.8,'ion'],ssServo221:['S07',2,2.21e-7,4,3.4,'laser'],ssTwin221:['S08',2,2.21e-7,4,2.9,'laser'],ssIon50:['S10',1,5e-5,1,4.6,'ion']};

test('the models are what the script makes of the file as the user sent it',async()=>{
 const raw=zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/small-ship-weapons/small-ship-weapons.json.gz'))),sha=crypto.createHash('sha256').update(raw).digest('hex'),names=JSON.parse(raw).groups.map(g=>g.name);
 for(const k of C.SMALL_FIT_KEYS){const a=C.REFERENCE_ASSETS[C.FITS[k].asset];assert.equal(a.sourceSha256,sha,k);assert.ok(names.includes(a.sourceGroup),k);}
 if(cp.spawnSync('python3',['-c','import numpy']).status===0){const r=cp.spawnSync('python3',['scripts/build-small-ship-weapons.py','--check'],{cwd:root,env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'},encoding:'utf8'});assert.equal(r.status,0,r.stderr);}
});

test('eleven weapons in the list of every design, in both languages, each firing what its name says',()=>{
 const line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = [')),en=read('js/lang-en.js');assert.ok(line.includes('...(C.SMALL_FIT_KEYS||[])'));assert.equal(C.SMALL_FIT_KEYS.length,11);
 for(const k of C.SMALL_FIT_KEYS){const d=C.FITS[k];assert.equal(d.key,k);assert.ok(!d.catalogHidden&&!d.retired,k);for(const t of [d.name,d.short,d.desc])assert.ok(en.includes(JSON.stringify(t)+':'),k+': '+t);assert.equal(d.crew,0);near(d.mass,C.REFERENCE_ASSETS[d.asset].meshVolumeM3*C.SMALL_GUN.dens,.06,k+' weighs its structures');assert.equal(d.shellArmor,undefined,k+' has no 0.45 m shell');}
 for(const [k,[no,n,shot,hz,L,kind]] of Object.entries(GUNS)){const d=C.FITS[k],g=d.gunRule,a=C.REFERENCE_ASSETS[d.asset];assert.ok(a.sourceGroup.startsWith(no),k);
  assert.equal(d.barrels,n,k);assert.equal(a.muzzlePoints.length,n,k);near(d.boltTT,shot,shot*1e-9,k);near((d.tt||0)+(d.ion||0),shot*n,shot*1e-9,k);assert.equal(d.ion>0,kind==='ion',k);near(1/d.cycle,hz,1e-9,k);assert.equal(g.kind,kind,k);assert.equal(g.barrelM,L,k);
  if(kind==='laser')near(g.rangeM,860+125*(L-1)*Math.log(shot*1e9),1e-6,k);else{const v=(kind==='ion'?144e3:180e3)*(1+Math.sqrt(L/20))*C.MGLT.ms/299.792458/10;near(g.boltMps,v,1e-6,k);near(g.rangeM,v*(kind==='ion'?4:5),1e-3,k);}
  near(d.power,shot*n*hz*(1+(kind==='ion'?.05:.03))*C.TT,d.power*1e-9,k+' its power is its shots and the heat of charging them');}
 near(C.FITS.ssTractor.trac*C.FITS.trc.pw,1.3e20,1e14,'the tractor by its watts');near(C.ORDNANCE.sbomb.tt,.015,1e-12,'15 GT');assert.equal(C.ORDNANCE.sbomb.mass,.5);
});

test('each stands on a small hull, keeps the size it was drawn at through a save, and weighs by the cube of it',()=>{
 for(const k of C.SMALL_FIT_KEYS){const s=hull(),r=place(s,k);assert.ok(r.fit,k+' '+r.err);const one=C.fitSpec(r.fit);r.fit.scale=.62;const l=C.deserialize(plain(C.serialize(s))),f=l.fits[0],d=C.fitSpec(f);assert.equal(f.scale,.62,k);near(d.mass,one.mass*.62**3,1e-9,k);
  assert.equal(d.tt||0,one.tt||0,k+' fires its name\'s shot at any size');assert.equal(d.ion||0,one.ion||0,k);const b=C.fitAABB(f);near(b[3]-b[0],C.REFERENCE_ASSETS[one.asset].size[0]*.62,.02,k);near(b[1],20,.02,k+' stands on its own base plate');}
 const s=hull(),r=place(s,'twin200MT');r.fit.scale=.62;assert.equal(C.deserialize(plain(C.serialize(s))).fits[0].scale,undefined,'the other guns keep their one size');
 const w=hull(),m0=C.computeStats(w).mass;for(const [i,k] of C.SMALL_FIT_KEYS.entries())assert.ok(place(w,k,6+7.5*i).fit,k);const S=C.computeStats(w);assert.ok(S.mass-m0<2000,'eleven of them '+(S.mass-m0)+' t');assert.equal(S.warnings.filter(q=>q.lv==='bad'&&/取り付け/.test(q.text)).length,0);
});

test('a base plate may be sunk in the hull by less than the gun\'s axis stands above it, no deeper',()=>{
 for(const [k,ok,bad] of [['ssTL200',1,1.9],['ssTractor',1,1.6],['ssSeismic',.6,1.2]]){for(const [q,float] of [[ok,false],[bad,true]]){const s=hull();const f=place(s,k).fit;f.p=[45,20-q,0];const l=C.deserialize(plain(C.serialize(s)));C.remount(l,{keepFitPose:true});assert.equal(!!l.fits[0].float,float,`${k} ${q} m`);}}
});

test('turrets train and elevate as models, near and far; the fixed ion gun fires ahead alone',()=>{
 for(const k of Object.keys(GUNS)){const s=hull(),f=place(s,k).fit,S=C.computeStats(s),arc=S.fitInfo[f.id];
  if(k==='ssIon50'){assert.deepEqual(plain(arc),[1,0,0,0,0,0]);assert.equal(C.authoredTurretGeometry(f),null);continue;}
  const g=C.authoredTurretGeometry(f);assert.equal(g.muzzles.length,GUNS[k][1],k);assert.ok(arc.filter(v=>v>.3).length>=4,k+' '+arc);const F=G.fleetGeometry(s,{trial:true}),t=F.turrets.find(q=>q.k===k);assert.ok(t&&t.lod,k+' has its moving model and a far one');}
 const s=hull(),f=place(s,'ssTractor').fit;assert.ok(C.authoredTurretGeometry(f));assert.equal(C.computeStats(s).tractors,C.FITS.ssTractor.trac);
});

test('the rack holds one seismic charge, that round goes on nothing else, and a strike takes it',()=>{
 const rack=C.FITS.ssSeismic.store;assert.equal(C.storeCapacity(rack,'sbomb'),1);for(const k of ['bomb','ptorp','cmsl'])assert.equal(C.storeCapacity(rack,k),0);
 for(const st of [C.FITS.ctorp.store,C.FITS.cpylon.store,{mount:'bay',box:[6,6,6]}])assert.equal(C.storeCapacity(st,'sbomb'),0);
 const x={stations:[{fit:'ssSeismic',mount:'rack',count:1}]};assert.deepEqual(plain(C.missionLoad(x,'strike',true)),[{k:'sbomb',n:1}]);assert.deepEqual(plain(C.missionLoad(x,'air',true)),[{k:'sbomb',n:0}]);const o=C.craftOrdnance(x);assert.equal(o[0].n,1);assert.ok(o[0].bomb);near(o[0].tt,.015,1e-12);
});

// Found by the reviews of 2026-12-27, before the merge.
test('the weapon panel builds a button for every weapon, the rack of one charge included',()=>{
 const {run}=require('./helpers/trial-page.cjs')(root);
 assert.deepEqual(plain(run(`weaponKeys().filter(k=>{try{return !(fitBtn(k).length>0);}catch(e){return true;}})`)),[]);assert.match(run(`fitBtn('ssSeismic')`),/サイズミック・チャージ 1 発・無誘導/);
});
test('the fixed ion gun looks ahead from whatever face it stands on; sunk, its muzzle must be free',()=>{
 for(let a=0;a<6;a++)assert.deepEqual(plain(C.fitFrameOf({k:'ssIon50',p:[0,0,0],a}).fw).map(v=>v+0),[1,0,0],'face '+a);
 for(const [p,n] of [[[45,20,0],[0,1,0]],[[45,10,20],[0,0,1]],[[45,0,0],[0,-1,0]]]){const s=hull(),r=C.placeFit(s,'ssIon50',p,n,0,false);assert.ok(r.fit,r.err);assert.equal(C.fitFrameOf(r.fit).fw[0],1);}
 near(C.craftGunSinkMax({k:'ssIon50',scale:.62}),C.FITS.ssIon50.hm*.62,1e-9);
});
test('the small tractor pulls by its watts and moves only what it can hold; a whole projector as before',()=>{
 const R=vm.runInContext('Rts',cx),s=hull(),f=place(s,'ssTractor').fit;f.scale=.5;const d=C.fitSpec(f);near(d.trac/C.FITS.ssTractor.trac,.125,1e-12);near(d.power/C.FITS.ssTractor.power,.125,1e-12);
 const u=(trac,name)=>({side:0,p:{trac,modules:[]},mods:[]}),t=mass=>({side:0,out:true,p:{mass}});
 assert.equal(R.tracMoves(u(C.FITS.ssTractor.trac),1500),true);assert.equal(R.tracMoves(u(C.FITS.ssTractor.trac),4e7),false);assert.equal(R.tracMoves(u(1),4e7),true);assert.equal(R.tracMoves(u(0),1),false);
});
test('a craft with a seismic charge is a bomber, and lets the charge fall in a dive over a planet',()=>{
 const D=vm.runInContext('YardFleetData',cx).designs,x=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/firespray31/design.json.gz')))));C.remount(x,{keepFitPose:true});C.syncCompartments(x);const S=C.computeStats(x);assert.equal(S.cls.role,'爆撃機');
 const profiles={fs:{p:C.fleetProfile(S,x.name,x),liftSpare:1e4}},a=C.fleetUnit('a','venator',plain(D.venator.p),0),t=C.fleetUnit('t','consular',plain(D.consular.p),1);a.pos=[-20000,0,0];t.pos=[20000,0,0];for(const u of [a,t])u.order={...u.order,type:'hold',fire:false};
 const b=C.fleetBattle([a,t],true),planet={center:[0,-6430000,0],radius:6400000,air:false},kinds=new Set();b.seed=5;C.fleetAirSetup(b,[{home:'a',type:'fs',count:4}],profiles,{});b.air.posture[0].strike=true;
 for(let s=0;s<220&&!(kinds.has('sbomb')&&b.air.log.dives[0]>0);s+=.25){C.fleetTick(b,.25,{planet});for(const m of b.missiles||[])kinds.add(m.kind);}
 assert.ok(b.air.log.dives[0]>0,'it dives');assert.ok(kinds.has('sbomb'),'the charge is let go: '+[...kinds]);
});
