// 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」 with KUAT_73_R24.json and KUAT_R24_Speed140.pdf; answers: 「JSON内のモデルを参照」
// 「モデルと一緒に入れる」「240 TT に上げる」「200 GT にする」「砲塔モデルは読み込みの軽量化もかけて」「R まで」「新モデルの容積に従う」).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),crypto=require('node:crypto'),cp=require('node:child_process'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),`${a} != ${b}`);
const SHA='421a4216578a7382189523802e03a704a450df5562b5f9e9b1d34af75c9015e4';
const replaced=JSON.parse(fs.readFileSync(path.join(root,'assets/source/turrets-r24/replaced-models.json'),'utf8'));
// Sheet number -> fit, with the sheet's barrel length L (m), kind and the sheet's new speed (km/s) and reach R (km) from its tables.
const SHEET=[['02','pd',5.43,'pd',273.76,1368.79],['31','stl',9.44,'tl',303.66,1518.32],['34','utl',18.45,'tl',352.88,1764.4],['30','ion',19.06,'ion',284.58,1138.3],
 ['36','ball175Quad',9.44,'tl',303.66,1518.32],['36B','ball175QuadIon',19.06,'ion',284.58,1138.3],['10','quad40Ion',7.49,'ion',232.11,928.43],['41','munBow',78.98,'tl',537.70,2688.49],
 ['42','munTwin',13.01,'tl',325.18,1625.9],['46','twin200MT',1.88,'tl',235.19,1175.95]/* 2026-12-17 (user「CR90 とスフィルナの砲は破棄で」、then「JSONに入ってる装備は全て実装して」): old sphyrnaTwin500MT, retired with its records; sheet 46 is now the gun twin200MT */,['29','venSide70',15.66,'tl',339.28,1696.4],['22','refVen',6.54,'tl',282.93,1414.66]];

test('the source sheet is kept compressed with its hash and the registrations match the converter',()=>{
 const raw=zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/turrets-r24/KUAT_73_R24.json.gz')));assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),SHA);
 const r=cp.spawnSync('python3',[path.join(root,'scripts/build-r24-turrets.py'),'--check'],{cwd:root,encoding:'utf8'});assert.equal(r.status,0,r.stderr||r.stdout);
});

test('every replaced asset is the user mesh in three layers (fixed base, traverse, elevation) with its barrels, and lighter than before in total',()=>{
 let oldFaces=0,newFaces=0;
 for(const [id,old] of Object.entries(replaced)){const a=C.REFERENCE_ASSETS[id];assert.ok(a,id);assert.ok(a.source.includes('KUAT_73_R24'),id);assert.equal(a.sourceSha256,SHA);
  assert.ok(Number.isInteger(a.traverseIndexStart)&&a.traverseIndexStart>=0&&a.traverseIndexStart<=a.elevationIndexStart,id);assert.deepEqual(Array.from(a.components),[]);
  const m=C.decodeReference(id);assert.ok(m&&m.idx.length===a.faces*3,id);assert.ok(a.elevationIndexStart<m.idx.length,id+' has a moving part');
  assert.equal(a.barrelCenters.length,id==='rec_keel_twin'?4/* 2026-12-17 (user「レキューザントの砲も組み込んで」「4門の固定砲1種に統合」): old 2, the replaced twin; now sheet 43's upper and lower pairs are one fixed 4-gun mount */:old.barrels,id);for(const b of a.barrelCenters)assert.ok(b.fullLengthM>0&&b.muzzle[0]>b.root[0],id+' barrels point along +x');
  assert.ok(a.turretCompartment.volumeM3>0,id);oldFaces+=old.faces;newFaces+=a.faces;}
 assert.equal(Object.keys(replaced).length,38/* 2026-12-17 (user「モンカラマリの砲と40TTの８連装は何故変わってないのか」「レキューザントの砲も組み込んで」): old 29; the 40TT octuple (15), the six Mon Calamari guns (55A–55F), the Recusant 43/44 and sheet 46 were added to the swap */);assert.ok(newFaces<oldFaces,`lighter: ${newFaces} < ${oldFaces} triangles`);
});

test('the fixed base never turns: geometry and pose give it its own layer with an identity rotation',()=>{
 for(const k of ['stl','quad175','utl','single40','pd','venSide70']){const f={id:1,k,p:[0,10,0],a:2,ped:0,base:0,low:0},g=C.authoredTurretGeometry(f);assert.ok(g,k);
  const a=C.REFERENCE_ASSETS[C.FITS[k].asset];if(a.traverseIndexStart>0){assert.equal(g.baseIndexStart,a.traverseIndexStart,k);const p=C.aimAuthoredTurret(g,.9,.3);assert.deepEqual(Array.from(p.baseRotation),[1,0,0,0,1,0,0,0,1],k);}}
});

// 2026-12-25 #216 (user「砲塔下のバスケットと指示台がずれる」): the round support under a gun is a circle about the training axis, so the axis has to be the middle of the gun's round base.
test('every gun with a round base trains about the middle of that base, and its support stands under it',()=>{
 let n=0;for(const [k,d] of Object.entries(C.FITS)){if(d.cat!=='w'||d.craft||!d.asset)continue;const a=C.REFERENCE_ASSETS[d.asset],row=a?.turretCompartment?.convexes?.find(c=>/round base/.test(c.label));if(!row&&!a?.mount?.some(v=>Math.abs(v)>1e-6))continue;/* the sheets without a labelled base whose axis was moved too (02, 15): by the foot they stand on */
  const f={id:1,k,p:[0,0,0],a:2,ped:0,base:0,low:0},P=(row?.verticesM||[]).map(p=>C.referenceFitPoint(f,p.map((v,i)=>(v-a.c[i])/a.size[i]))),mid=i=>(Math.min(...P.map(p=>p[i]))+Math.max(...P.map(p=>p[i])))/2;
  const foot=C.turretSupportFootprint(f,true),at=i=>(Math.min(...foot.map(p=>p[i]))+Math.max(...foot.map(p=>p[i])))/2;
  /* a ball turns about its own centre; how far the user's sheets draw the middle of its base from it, fore and aft: 14 cm on 10, 1.4 cm on 35, nothing on 55A-55F */const drawn={quad40Ion:-.1412,ball720:-.0143}[k]||0;
  for(const [what,x,z] of [...(row?[['round base',mid(0)-drawn,mid(2)]]:[]),['support',at(0),at(1)]])assert.ok(Math.hypot(x,z)<=.02,`${k}: the middle of its ${what} lies ${Math.hypot(x,z).toFixed(3)} m beside its place`);n++;}
 assert.ok(n>=35,String(n));
 // A ball gun's axis is its ball's centre: the ball's outline stays where it is while the gun turns.
 const balls=Object.keys(C.FITS).filter(k=>C.isBallTurret({k})&&/KUAT_73_R24/.test(C.REFERENCE_ASSETS[C.FITS[k].asset]?.source||''));for(const k of ['ball720','quad40Ion','ball175Quad','ball175QuadIon','ball175TripleIon'])assert.ok(balls.includes(k),k);
 for(const k of balls){const a=C.REFERENCE_ASSETS[C.FITS[k].asset];assert.ok(Math.abs(a.sphereCenterM[0]-a.mount[0])<=.001&&Math.abs(a.sphereCenterM[2]-a.mount[2])<=.001&&a.sphereRadiusM>0,`${k}: ${a.sphereCenterM} ${a.mount}`);}
});

test('R24 bolts: v = 180 (ion 144) km/s × (1 + √(L/20)), R = 5 v (ion 4 v), the sheet\'s values',()=>{
 for(const [no,k,L,kind,v,R] of SHEET){const g=C.FITS[k].gunRule;assert.ok(g,k);near(g.r24BarrelM,L,1e-9);const k1=C.MGLT.ms/299.792458/10/* 2026-12-21 #169 (expectation changed; user「1 MGLT = 20 m/s」, 「速度と同じ比率で縮める」, then「さらに 1/10」): the sheet's speeds and ranges are nominal; a battle takes them down by the ratio of the speeds and by ten */;near(g.boltMps/1000,v*k1,2e-4);near(g.halfM/1000,R*k1,2e-4);near(g.rangeM,g.halfM);assert.equal(g.holdM,0,no);
  assert.equal(g.kind==='ion',kind==='ion',no);}
});

test('what is left of a bolt: 2^(−d/R) for turbolasers and point defence, 1/[1+(d/R)²] for ion, nothing past the end of its fire',()=>{
 for(const k of ['stl','pd','munTwin']){const g=C.FITS[k].gunRule,R=g.halfM;near(C.gunShotShare(g,0),1);near(C.gunShotShare(g,R/2),2**-.5,1e-9);near(C.gunShotShare(g,R*.999),2**-.999,1e-9);/* 2026-12-29 (expectation changed; user「ターボレーザーが実際に届いてる距離まで射程を広げて」, docs/turbolaser-reach-2026-12-29.md): nothing was left past R; now the bolt goes on fading to a tenth */near(C.gunShotShare(g,R*1.01),2**-1.01,1e-9);assert.equal(C.gunShotShare(g,C.gunReachM(g)*1.001),0);}
 for(const k of ['ion','ball175QuadIon']){const g=C.FITS[k].gunRule,R=g.halfM;near(C.gunShotShare(g,R/2),1/(1+.25),1e-9);near(C.gunShotShare(g,R*.999),1/(1+.999**2),1e-9);assert.equal(C.gunShotShare(g,R*1.01),0);}
 /* 2026-12-17 (user「最低口径と最低コイル長もなくして、PDFの式のみで」): old a gun not from the sheet kept its rule (no boltMps); now every turbolaser, ion gun and point defence takes the PDF formula from its model's longest barrel */
 const sd=C.FITS.monCal200?.gunRule;if(sd){assert.ok(sd.boltMps>0);near(sd.halfM,5*sd.boltMps);}
});

test('the sheet\'s shots: 36/36B/37 are 240 TT a barrel, 42 is 200 GT a barrel',()=>{
 for(const k of ['ball175Quad','ball175QuadIon','ball175TripleIon']){const d=C.FITS[k];assert.equal(d.boltTT,240);assert.match(d.name,/^240TT/);}
 near(C.FITS.ball175Quad.tt,960);near(C.FITS.ball175QuadIon.ion,960);near(C.FITS.ball175TripleIon.ion,720);
 near(C.FITS.munTwin.boltTT,.2);near(C.FITS.munTwin.tt,.4);assert.equal(C.FITS.munTwin.name,'腹部200GT 2連装速射砲');
});

test('bolt time of flight follows the gun: a row\'s speed is the rate-weighted harmonic mean, and the aim offset uses it',()=>{
 near(C.gunRulesBoltMps([{w:1,boltMps:3e5},{w:1,boltMps:1e5}]),1.5e5);near(C.gunRulesBoltMps([{w:1}]),C.GUN_BOLT_MPS);near(C.gunRulesBoltMps(null),C.GUN_BOLT_MPS);
 const t={pos:[0,0,0],_trackT:10,_track:Array.from({length:11},(_,i)=>({t:i,pos:[10*i*i,0,0],vel:[20*i,0,0]}))};t.pos=[1000,0,0];t.velocity=[200,0,0];/* an accelerating target: an older aim misses it by more */
 const slow=C.gunAimOffset(t,9000),fast=C.gunAimOffset(t,9000,3e5);assert.ok(slow&&fast);assert.ok(Math.hypot(...fast)<Math.hypot(...slow),'a fast bolt was aimed more recently');
});
