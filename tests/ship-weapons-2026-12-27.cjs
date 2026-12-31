// 2026-12-27 (user「足りないターボレーザーなども構造で作った上でそのメッシュを使い武装として実装して」「専用パーツとして作るのでは無く実際にユーザーも兵装一覧から呼び出せるようにして」):
// the guns built from structures (docs/ship-weapons-2026-12-27.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),crypto=require('node:crypto'),cp=require('node:child_process'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),KEYS=[...C.STRUCTURE_GUN_KEYS],D=Math.PI/180,plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e,what='')=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`);
const asset=k=>C.REFERENCE_ASSETS[C.FITS[k].asset],house=a=>a.turretCompartment.convexes.find(c=>c.label==='R24 gunhouse hull')?.volumeM3||a.turretCompartment.volumeM3;
const hull=()=>{const s=C.newShip({L:400,W:200,H:160,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1},'構造の砲');s.parts=[];s.fits=[];s.nextId=1;return s;};
const place=(s,k,wall=C.FITS[k].wallOnly)=>wall?C.placeFit(s,k,[200,80,100],[0,0,1],0,false):C.placeFit(s,k,[200,160,0],[0,1,0],0,false);
// barrels, TT a shot, what it is
const GUNS={quadL200MT:[4,2e-4,'pd'],ciws8:[8,1e-6,'pd'],singleL500MT:[1,5e-4],twinL500MT:[2,5e-4],twinL20GT:[2,.02],twin1:[2,1],triple10:[3,10],oct70:[8,70],twin240:[2,240],triple240:[3,240],triple320:[3,320],ionL500MT:[2,5e-4,'ion'],ionM200GT:[2,.2,'ion'],ionH70:[2,70,'ion'],side200x4:[4,.2,'wall'],side5x3:[3,5,'wall'],case720:[1,720,'wall']/* 2026-12-31 the Starhawk's bow casemate */};

// The converter needs numpy, which the test machines of GitHub do not have (the R24 sheet's own check is a known failure there for it). Where it is missing,
// what can be told without it still is: the drawing is what its script makes, and every model names the very drawing it was converted from and its own group.
const NUMPY=cp.spawnSync('python3',['-c','import numpy']).status===0;
test('the drawing and the weapon models are what the two scripts make',async()=>{
 const raw=zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/ship-weapons/ship-weapon-structures.json.gz'))),sha=crypto.createHash('sha256').update(raw).digest('hex'),groups=JSON.parse(raw).groups.map(g=>g.name);
 for(const k of KEYS){assert.equal(asset(k).sourceSha256,sha,k+' was converted from another drawing');assert.ok(groups.some(n=>n.startsWith(asset(k).sourceGroup)),k+' '+asset(k).sourceGroup);}
 const run=(c,a)=>new Promise(done=>{const p=cp.spawn(c,a,{cwd:root,env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});let out='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>out+=d);p.on('close',code=>done([code,out.slice(-400)]));});
 for(const [code,out] of await Promise.all([run(process.execPath,['scripts/build-ship-weapon-structures.cjs','--check']),...(NUMPY?[run('python3',['scripts/build-ship-weapons.py','--check'])]:[])]))assert.equal(code,0,out);
});

test('the source is an ordinary design of structures alone, a group for each gun, and it opens in the game',()=>{
 const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/ship-weapons/ship-weapon-structures.json.gz')))),s=C.deserialize(d);
 assert.equal(s.fits.length,0);assert.equal(s.parts.length,d.parts.length);assert.ok(d.parts.every(p=>p.k==='struct'),'structures and nothing else');
 const top=d.groups.filter(g=>/^W\d\d　/.test(g.name||''));assert.equal(top.length,KEYS.length);
});

test('the guns with the barrels and shots asked for, in the weapon list and in both languages',()=>{
 assert.deepEqual(KEYS.slice().sort(),Object.keys(GUNS).sort());
 const app=read('js/app.js'),en=read('js/lang-en.js'),line=app.split('\n').find(l=>l.startsWith('const WEAPONS = ['));assert.ok(line.includes('...(C.STRUCTURE_GUN_KEYS||[])'),'every gun of the list is offered to every design');
 for(const [k,[barrels,bolt,kind='']] of Object.entries(GUNS)){const d=C.FITS[k],a=asset(k);
  assert.equal(d.barrels,barrels,k);assert.equal(a.barrelCenters.length,barrels,k);near(d.boltTT,bolt,bolt*1e-9,k);assert.equal(d.catalogHidden||d.retired||false,false,k);assert.equal(d.craft||false,false,k);assert.equal(C.canonicalWeaponKind(k),k);
  assert.equal(d.ion>0,kind==='ion',k);assert.equal(d.tt>0,kind!=='ion',k);assert.equal(C.weaponRoles(d).pointDefense,kind==='pd',k);assert.equal(!!d.wallOnly,kind==='wall',k);
  for(const t of [d.name,d.short,d.desc])assert.ok(en.includes(JSON.stringify(t)+':'),k+': '+t);}
});

test('the figures come from the model by the rules of the other guns: barrel length, gunhouse volume, never the look',()=>{
 const base={quadL200MT:'pdQuad01',ciws8:'pdQuad01',singleL500MT:'twin200',twinL500MT:'twin200',twinL20GT:'twin200',twin1:'quad500',triple10:'twin40',oct70:'oct40',twin240:'stl',triple240:'triple175',triple320:'triple175',ionL500MT:'quad40Ion',ionM200GT:'quad40Ion',ionH70:'quad40Ion',side200x4:'quad200',side5x3:'venSide70',case720:'utl'};
 for(const k of KEYS){const d=C.FITS[k],a=asset(k),b=C.FITS[base[k]],g=d.gunRule,L=Math.max(...a.barrelCenters.map(q=>q.fullLengthM));
  near(g.r24BarrelM,L,1e-9,k);const ion=d.ion>0,v=(ion?144:180)*(1+Math.sqrt(L/20))*C.MGLT.ms/299.792458/10;near(g.boltMps/1000,v,2e-4,k+' speed');near(g.halfM,(ion?4:5)*g.boltMps,1e-3,k+' reach');
  const ratio=house(a)/house(C.REFERENCE_ASSETS[b.asset]);near((d.machineryMass??d.mass),(b.machineryMass??b.mass)*ratio,1,k+' machinery by the gunhouse volume');}
 // the steps stay in order: a bigger shot from a bigger turret
 for(const line of [['singleL500MT','twinL500MT','twinL20GT','twin1','triple10','oct70','twin240','triple240','triple320'],['ionL500MT','ionM200GT','ionH70'],['side200x4','side5x3']])for(let i=1;i<line.length;i++){const a=C.FITS[line[i-1]],b=C.FITS[line[i]];assert.ok(b.power>a.power,line[i]);assert.ok(b.crew>=a.crew*(line[i]==='twin240'?.7:1),`${line[i]} crew ${b.crew} after ${a.crew}`);assert.ok(b.cost>a.cost*(line[i]==='twin240'?.7:1)/* fewer barrels than the 70 TT octuple before it */,`${line[i]} cost ${b.cost} after ${a.cost}`);}
});

test('a gun added later leaves the stored figures of every design made without it in use',()=>{
 const old=C.storedKinds({}),now=C.modelKinds();assert.ok(!old.includes('|'));assert.deepEqual(now.split('|')[1].split(',').sort(),[...KEYS,...C.SMALL_FIT_KEYS,'ball960Ion','monCal70'/* 2026-12-30 the MC70's 70 TT ball */,...C.MON_CAL_SHIP_GUN_KEYS/* and the Mon Calamari ships' three (docs/mon-cal-ships-2026-12-30.md) */,...C.SCALED_GUN_KEYS].sort()/* 2026-12-27 the small-ship weapons S01-S11 are later fittings too (old: the sixteen guns alone), and so is the single ball ion gun (#313) and the frigate-size 25 TT triple */);
 const mark=C.profileModelKey(old),cost=C.costModelSignature(old),keep=C.FITS.twin1;assert.ok(mark&&mark!==C.profileModelKey());
 C.FITS.twin1={...keep,mass:keep.mass*2,cost:keep.cost*2};assert.equal(C.profileModelKey(old),mark);assert.equal(C.costModelSignature(old),cost);C.FITS.twin1=keep;
 assert.equal(C.profileModelKey(now+',goneGun'),null,'a gun that is gone ends a row that knew it');
});

test('in a trench row a side battery takes its own width along the wall; the other guns are packed as before',()=>{
 for(const k of ['side200x4','side5x3']){const d=C.FITS[k],q=C.trenchArmamentPacking(100,30,[{kind:k,count:2}]);assert.ok(q.ok);const row=q.placements.get(k)[0];assert.equal(row.width,d.wm);assert.equal(row.height,d.hm);}
 for(const k of ['venSide70','twin40','twin1']){const d=C.FITS[k],row=C.trenchArmamentPacking(200,60,[{kind:k,count:2}]).placements.get(k)[0];assert.equal(row.width,d.fm);assert.equal(row.height,d.wm);}
});

test('each stands on a deck (the side batteries on a wall alone), is saved and read back, and moves within its own range',()=>{
 for(const k of KEYS){const s=hull(),r=place(s,k),d=C.FITS[k];assert.ok(r.fit,k+' '+r.err);if(d.wallOnly)assert.ok(place(hull(),k,false).err,k+' is no deck gun');
  const l=C.deserialize(plain(C.serialize(s)));assert.equal(l.fits[0].k,k);const g=C.authoredTurretGeometry(l.fits[0]),J=asset(k).jointLimits;assert.equal(g.muzzles.length,d.barrels,k);assert.equal(!!g.housingFixed,!!d.wallOnly,k);
  near(g.limits.lo,J.lo,1e-9,k);near(g.limits.hi,J.hi,1e-9,k);if(d.wallOnly)near(g.limits.yaw,(k==='case720'?20:40)*D,1e-9,k);
  // nothing of the elevating part goes under the deck at the lowest aim, fore, aft and abeam
  if(!d.wallOnly){const F=G.fleetGeometry(l,{trial:true}),geo=(G.standingGeo||(m=>m.geo))(F.meshes[F.turrets[0].mesh])/* 2026-12-30 the shape that its type shares, where this gun stands */;for(const yaw of [0,90,180]){const p=C.aimAuthoredTurret(g,yaw*D,g.limits.lo),R=p.rotation;let low=1e9;for(let i=0;i<geo.n;i++){const q=[0,1,2].map(j=>geo.pos[i*3+j]-g.elevationPivot[j]);low=Math.min(low,p.elevationPivot[1]+R[1]*q[0]+R[4]*q[1]+R[7]*q[2]);}assert.ok(low>=l.fits[0].p[1]-.02,`${k} at ${yaw}°: ${(low-l.fits[0].p[1]).toFixed(2)} m`);}}}
});

test('the shots leave from the mouths of the drawn barrels, wherever the gun is trained',()=>{
 for(const k of KEYS){const a=asset(k),m=C.decodeReference(C.FITS[k].asset),pt=i=>[0,1,2].map(j=>m.pos[i*3+j]*a.size[j]+a.c[j]);
  assert.equal(a.muzzlePoints.length,a.barrelCenters.length);
  a.barrelCenters.forEach((b,n)=>{near(C.len(C.sub(a.muzzlePoints[n],b.muzzle)),0,1e-6,k);let ring=0,past=0;for(let i=a.elevationVertexStart;i<a.n;i++){const p=pt(i),off=Math.hypot(p[1]-b.muzzle[1],p[2]-b.muzzle[2]);if(off<=b.outerRadiusM*2.2){if(Math.abs(p[0]-b.muzzle[0])<.02)ring++;if(p[0]>b.muzzle[0]+.02)past++;}}assert.ok(ring>=6,`${k} barrel ${n}: ${ring} vertices round its mouth`);assert.equal(past,0,`${k} barrel ${n}: something stands before its mouth`);});
  const s=hull(),f=place(s,k).fit,g=C.authoredTurretGeometry(f),p=C.aimAuthoredTurret(g,.3,.2);
  g.muzzles.forEach((q,i)=>{const reach=C.dot(C.sub(p.muzzles[i],p.elevationPivot),p.fw),rest=C.dot(C.sub(q,g.elevationPivot),g.fw);near(reach,rest,1e-6,k+' the mouth keeps its reach along the barrel');});}
});

test('from afar each gun is drawn by a light model of its own, switched by its own error; near and far have the same three layers',()=>{
 for(const k of KEYS){const a=asset(k),l=a.lod;assert.ok(l.faces<=800&&l.faces<a.faces*.3,`${k} ${l.faces}/${a.faces}`);assert.ok(l.errorM>0&&l.errorM<Math.max(...a.size)*.08,k+' '+l.errorM);assert.ok(a.faces<=5000,k);
  const s=hull();place(s,k);const g=G.fleetGeometry(s,{trial:true}),t=g.turrets[0];assert.equal(t.k,k);for(const n of [t.mesh,t.bodyMesh,t.lod.mesh,t.lod.bodyMesh])assert.ok(g.meshes[n]?.geo.ni>0||g.meshes[n]?.ni>0||g.meshes[n],k+' '+n);assert.equal(!!t.baseMesh,a.traverseIndexStart>0,k);}
});
