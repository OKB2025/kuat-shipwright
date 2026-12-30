// 2026-12-17 R24 equipment (user「装備の実装を先に行って、JSONに入ってる装備は全て実装して」; answers「全部 1 MT」「モデル容積で比例」
// 「艦載ミサイル、穴の数だけ」「連接装置はそのまま中に区画を作ればいい」): the new guns, the launchers 57/58 and the linkages 26/27.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const C=vm.runInContext('Core',cx),near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),`${a} != ${b}`);
const ship=()=>{const s=C.newShip({L:400,W:160,H:80,plan:'rect',bowW:1,bowH:1,stern:1},'t');s._building=true;C.placePart(s,'gen',[280,0,0],20);delete s._building;return s;};
const mount=(s,k,up)=>{const h=C.rayEnv(s,[160,up*1e4,0],[0,-up,0],{}),y=h?.p?.[1]??(Array.isArray(h)?h[1]:up*40);const r=C.placeFit(s,k,[160,y,0],[0,up,0],0,false);assert.ok(!r.err,k+': '+r.err);return r.fit;};

test('every new R24 gun is its own sheet model, its shot from the sheet (point defence 1 MT a barrel) and its mass, crew and price by gunhouse volume',()=>{
 assert.equal(C.R24_NEW_GUN_KEYS.length,16)/* 2026-12-31 17 before: sheet 54 gives the 34 m triple its shape only */;
 for(const k of C.R24_NEW_GUN_KEYS){const d=C.FITS[k],a=C.REFERENCE_ASSETS[d.asset];assert.ok(a,k);assert.equal(d.nativeCalibration,'r24-sheet');assert.equal(d.barrels,a.barrels,k);
  near(d.tt,d.barrels*d.boltTT);near(d.fm,a.size[0]);near(d.hm,a.size[1]);near(d.wm,a.size[2]);assert.ok(d.mass>0&&d.crew>=1&&d.cost>0,k);assert.match(d.evidence,/容積比/,k);
  assert.ok(!d.retired&&!d.catalogHidden,k);}
 for(const k of ['pdQuad01','pdTwin03','pdQuad40'])near(C.FITS[k].boltTT,1e-6);
 assert.equal(C.FITS.pdQuad01.barrels,4);assert.equal(C.FITS.pdTwin03.barrels,2);assert.equal(C.FITS.pdQuad40.barrels,4);near(C.FITS.twin200MT.boltTT,2e-4);
});

test('the R24 launchers fire one medium missile from each opening of their model: 57 two, 58 fourteen',()=>{
 assert.deepEqual(Array.from(C.R24_LAUNCHER_KEYS),['mslEdge57','mslBelly58']);
 /* 2026-12-18 #150 (user「2 つ（蓋ごとに 1 発）」「57は12発、58は1発ずつで14」→「口の弾を含めた合計」「5×40m」「大型と同じ 60 km」):
    57 was one opening (both lids as one), now two (lid A, lid B); stock was one round a hole, now 12 for 57 (2 loaded + 10 in the hull magazine) and 14 for 58;
    the launcher's own mass stays the cell's mass scaled by model volume (the carried rounds' mass is added in the ship statistics);
    the round was the ship-missile cell's, now the medium missile; the mount was 'ext', now 'vls' (the reserves lie in a hull magazine) */
 /* physics review 2026-12-18: the launcher's mass excludes its rounds; the statistics add only the rounds the hull carries */
 for(const [k,holes,rounds] of [['mslEdge57',2,12],['mslBelly58',14,14]]){const d=C.FITS[k],a=C.REFERENCE_ASSETS[d.asset];assert.ok(d.assetLauncher&&d.fixed);assert.equal(a.launchPointsM.length,holes);assert.equal(d.missileSalvo,holes);
  const cell=C.FITS.shipMsl,kk=a.bodyVolumeM3/(cell.fm*cell.wm*cell.hm);assert.equal(d.launcherRounds,rounds);assert.equal(d.mass,Math.round(cell.mass*kk));assert.equal(d.crew,0);near(d.pw,cell.pw*holes);
  const s=ship(),f=mount(s,k,k==='mslEdge57'?1:-1),sp=C.missileLauncherSpec(f);assert.ok(!f.float,k+' sits on the hull');
  assert.equal(sp.kind,'shipMsl');assert.equal(sp.salvo,holes);assert.equal(sp.cells,holes);assert.equal(sp.ammoPerCell,rounds/holes);assert.equal(sp.stock,rounds);assert.equal(sp.muzzles.length,holes);assert.equal(sp.mount,'vls');
  near(sp.tt,C.SHIP_MEDIUM_MISSILE.tt);
  /* 2026-12-17 (user「ハッチ部分は丸めないでその角度のまま発射されるようにして」): old: straight up/down (axis y = ±1); now the hatch's own normal (57 y .9272, 58 y .9455) */
  const up=k==='mslEdge57'?1:-1;near(sp.axis[1],up*(k==='mslEdge57'?.9272:.9455),1e-3);
  const st=C.computeStats(s);assert.ok(st);}
});

test('58 is set into the hull: its mouths are flush with the face and it cuts its box out of the surface it was mounted on; 57 stands on the deck',()=>{
 const s=ship(),f=mount(s,'mslBelly58',-1),sp=C.missileLauncherSpec(f),face=f.p[1];
 assert.ok(C.assetLauncherSunk(f));assert.ok(C.launcherRecessFit(f));assert.equal(C.launcherRecessHostKey(f),'hull');
 /* 2026-12-17 (user「ハッチ部分は丸めないでその角度のまま発射されるようにして」): old: the mouth rim within 0.1 m of the face; now each round cover's centre, a little inside the mouth (within 1.5 m) */
 for(const m of sp.muzzles)assert.ok(Math.abs(m[1]-face)<1.5,`mouth ${m[1]} at the face ${face}`);
 const T=new Float32Array([0,face,0, 400,face,0, 0,face,160, 400,face,0, 400,face,160, 0,face,160].map((v,i)=>i%3===0?v-40:i%3===2?v-80:v)),cut=C.launcherRecessTriangles(s,'hull',T);
 assert.notEqual(cut.length,T.length,'the box opens the face');
 const e=mount(ship(),'mslEdge57',1);assert.ok(!C.assetLauncherSunk(e));assert.ok(!C.launcherRecessFit(e));const se=C.missileLauncherSpec(e);/* 2026-12-17 (user「発射器の土台は無くしていい」「ハッチ部分は…その角度のまま」): old: over 10 m up (lid top on its base plate); now the hatch centre, about 9.6 m up */assert.ok(se.muzzles[0][1]>e.p[1]+8,'57 fires from its hatch near the top of its body');
});

test('the linkages 26/27 are ordinary structures of their model\'s volume, with zones inside like any structure',()=>{
 for(const k of ['linkage26','linkage27']){const e=C.EQUIPMENT[k];assert.equal(e.k,'struct');assert.ok(e.fixedSize);const a=C.REFERENCE_ASSETS[e.assets[0]];assert.ok(a?.gunSeatsM?.length===2,k);
  const s=ship(),r=C.placePart(s,e.k,[160,40+e.s[1]/2,0],e.s,{...C.equipmentOptions(k)},true),p=r.part||r;assert.ok(!r.err,k);const v=C.partVolume(p);
  assert.ok(v>1e4&&v<2e4,`${k} ${v} m³`);assert.ok(v<p.s[0]*p.s[1]*p.s[2]);p.zoneFill='storage';assert.ok(C.structureZoneFill(p));assert.ok(C.computeStats(s));}
});

test('R24 structure colliders are normalised to the asset box (they were metres, which made a pod or a linkage hundreds of millions of m³)',()=>{
 for(const [id,a] of Object.entries(C.REFERENCE_ASSETS)){if(!/^(r24_linkage|moncal_pod)/.test(id)||!a.collider)continue;const pts=a.collider.points||a.collider.p||a.collider;
  const flat=Array.isArray(pts[0])?pts.flat():Array.from(pts);assert.ok(flat.length>0,id);for(const x of flat)assert.ok(Math.abs(x)<=.5+1e-4,`${id} ${x}`);}
});

test('old saves of retired guns load as the R24 parts the user chose',()=>{
const want={recTwin:'recKeel',quad500MT:'quad200',twin500MT:'twin200',single500MT:'pd',single6MT:'pd',twin6MT:'pd',sphyrnaTwin500MT:'pd'};
 for(const [o,n] of Object.entries(want)){assert.equal(C.canonicalWeaponKind(o),n,o);assert.ok(C.FITS[n],n);}
});

// 2026-12-17 (user「連接装置は特に簡略化などは行わずに、JSONの外装そのままでパーツとして実装して」「白いところは構造物と同じスキンで…黒いところや色がついてるとこは実際にその色で」
// 「発射器の土台は無くしていい。ハッチ部分は丸めないでその角度のまま発射されるようにして」「距離で切り替えと隠れた面の削除で進めて」「砲のサイズにより距離を変えないと不自然なことになる」).
const r24Assets=()=>Object.entries(C.REFERENCE_ASSETS).filter(([,a])=>/KUAT_73_R24/.test(a.source||''));
test('every R24 model carries its parts\' colours: skin vertices code 0, dark or coloured parts index the palette',()=>{
 const list=r24Assets();assert.ok(list.length>=60);
 for(const [id,a] of list){assert.equal(a.paletteCodes,true,id);const d=C.decodeReference(id),n=(a.palette||[]).length;
  for(let i=0;i<a.n;i++){const code=Math.round(d.uv[i*2]*65535);assert.ok(code>=0&&code<=n,id+' code '+code);}
  for(const c of a.palette||[])assert.match(c,/^#[0-9a-f]{6}$/);}
 assert.ok(C.REFERENCE_ASSETS.r24_linkage26.palette.includes('#1c2430'),'the dark cups keep their own colour');
});
test('the linkages keep every source triangle of their exterior',()=>{
 for(const id of ['r24_linkage26','r24_linkage27'])assert.equal(C.REFERENCE_ASSETS[id].faces,1292,id);
});
test('a gun put on a linkage sits down in the nearer cup, at its seat',()=>{
 const s=ship(),e=C.EQUIPMENT.linkage26,top=C.rayEnv(s,[160,1e4,0],[0,-1,0],{})?.p?.[1];assert.ok(Number.isFinite(top));
 const r=C.placePart(s,e.k,[160,top+C.REFERENCE_ASSETS.r24_linkage26.size[1]/2,0],e.s,{...C.equipmentOptions('linkage26')},true);assert.ok(!r.err);
 const k=C.R24_NEW_GUN_KEYS.find(k=>C.FITS[k].asset==='light_quad200')||Object.keys(C.FITS).find(k=>C.FITS[k].asset==='light_quad200');
 for(const [x,seatX] of [[150,140.63],[175,179.37]]){const h=C.rayEnv(s,[x,1e4,3],[0,-1,0],{}).p,g=C.placeFit(s,k,h,[0,1,0],0,false);assert.ok(!g.err,g.err);
  near(g.fit.p[0],seatX,1e-3);near(g.fit.p[2],0,1e-3);assert.ok(Math.abs(g.fit.p[1]-(top+7.87))<.1,'the seat is the example turret\'s foot, 7.87 m above the linkage\'s floor, inside the cup (its top is 19.7 m)');}
});
test('the launchers fire along their hatch\'s own angle, one missile a hole; 57 stands on its own body',()=>{
 const a57=C.REFERENCE_ASSETS.r24_launcher57,a58=C.REFERENCE_ASSETS.r24_launcher58;
 near(a57.launchAxis[1],.9272,1e-3);near(a57.launchAxis[2],-.3746,1e-3);near(a58.launchAxis[1],.9455,1e-3);near(a58.launchAxis[2],.3256,1e-3);
 assert.ok(a57.bounds[0][1]>-1e-6,'57 has no edge plates below its body');
 for(const k of ['mslEdge57','mslBelly58']){const d=C.FITS[k],base=C.FITS.shipMsl,holes=C.REFERENCE_ASSETS[d.asset].launchPointsM.length;
  assert.equal(d.key,k);assert.equal(d.power,base.power*holes);assert.ok(Number.isFinite(d.power)&&d.power>0);
  const s=ship(),up=k==='mslBelly58'?-1:1,f=mount(s,k,up),S=C.computeStats(s),p0=C.fleetProfile(S,'t',s),m={...p0.modules.find(m=>m.k==='launcher'),powerConnected:true,port:'fX'};
  assert.equal(m.salvo,holes);assert.ok(m.launchPowerW>0);
  const p={name:'x',hp:100,D:0,profileVersion:5,modules:[m],grid:{P:100,fixedLoads:[{id:'fX',port:'fX',weight:1}]}},u=C.fleetUnit('a','a',p,0);u.pw={P:100};u.propulsion={power:{granted:{'fixed:fX':1}}};
  /* 2026-12-18 #150 (user「57は12発、58は1発ずつで14」): was one round a hole (out.length = holes); now the magazine reloads the openings, so
     a long step fires up to the whole stock, every round from one of the openings */
  assert.equal(C.missileLauncherPowered(u,0),true,k);const out=C.fleetMissileStep(u,30,true);assert.ok(m.stock>=holes,k+' stock '+m.stock);assert.equal(out.length,m.stock,k+': the 30 s step at the 1.2 s cycle fires the whole carried stock');
  for(const q of out){assert.equal(q.kind,'shipMsl');assert.ok(m.launchMuzzles.includes(q.muzzle),k);near(Math.abs(q.axis[1]),k==='mslEdge57'?.9272:.9455,1e-3);}}
});
test('every turret has a distant-view mesh in the same levels, and its departure in metres grows with the gun',()=>{
 let small=null,large=null;
 for(const [id,a] of r24Assets()){if(a.kind!=='fit'||!a.lod)continue;const l=a.lod,d=C.decodeReferenceLod(id);assert.ok(d,id);assert.ok(l.faces<a.faces,id);
  assert.ok(l.errorM>0&&l.errorM<.1*Math.max(...a.size),id+' '+l.errorM);assert.ok(l.elevationIndexStart<=l.faces*3&&l.traverseIndexStart<=l.elevationIndexStart,id);
  for(const v of d.idx)assert.ok(v<l.n,id);const span=Math.max(...a.size);if(!small||span<small.span)small={span,e:l.errorM};if(!large||span>large.span)large={span,e:l.errorM};}
 assert.ok(small&&large&&large.e>small.e,'a larger gun switches farther away');
});
test('a gun\'s charge heat is counted once: cold, h of the bolt (input bolt × (1 + h))',()=>{
 for(const k of C.R24_NEW_GUN_KEYS){const d=C.fitSpec({k}),r=d.gunRule;if(!r||!(r.coldLoss>0))continue;const m=C.turretHeatMount(d);if(!m.heat)continue;
  near(m.heat.w0,r.coldLoss/(1+r.coldLoss),1e-12);near(C.turretHeatLoss(m.heat.w0,0)*(1+r.coldLoss),r.coldLoss,1e-12);}
});
