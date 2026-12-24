// 2026-12-18 #150 R24 launchers 57/58: the medium missile and the hull magazine.
// User: 「発射口の直径に合わせた中型ミサイルを作る。奥行きは発射装置のサイズに依存せず艦内に配置される」「5×40mで、発射方向に伸びる構造に沿って艦内に残弾を並べる」
// 「2 つ（蓋ごとに 1 発）」（57 の口の数）「57は12発、58は1発ずつで14」→「口の弾を含めた合計」「大型と同じ 60 km（推奨）」.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),`${a} != ${b}`);
// A flat plate ship T m thick with the launcher standing on its top face.
const plate=(k,T)=>{const L=200,s=C.newShip({L,W:120,H:T*2,assembly:true},'p');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};
 C.placePart(s,'struct',[L/2,0,0],[L,120,T],{form:'box'},false);const r=C.placeFit(s,k,[L/2,T/2,0],[0,1,0],0,false);assert.ok(!r.err,k+': '+r.err);return {s,f:r.fit};};
const segDist=(p1,q1,p2,q2)=>{let best=Infinity;for(let i=0;i<=40;i++)for(let j=0;j<=40;j++){const a=C.add(p1,C.mul(C.sub(q1,p1),i/40)),b=C.add(p2,C.mul(C.sub(q2,p2),j/40));best=Math.min(best,C.len(C.sub(a,b)));}return best;};

test('the medium missile is a 5 m × 40 m ordnance body; an R24 launcher fires it',()=>{
 const M=C.SHIP_MEDIUM_MISSILE;assert.deepEqual(Array.from(M.dims),[40,5]);near(M.mass,785.4,1e-3);near(M.tt,11.78,1e-3);
 for(const k of ['mslEdge57','mslBelly58'])assert.equal(C.launcherRound(k),M,k);
 assert.notEqual(C.launcherRound('shipMsl'),M,'other launchers keep their rounds');
 const d=C.roundDesignOfKind('shipMsl',{heavy:true,medium:true}),h=C.roundDesignOfKind('shipMsl',{heavy:true});assert.ok(d&&h);assert.notDeepEqual(d,h,'the medium round is its own design');
 assert.deepEqual(C.roundDesignOfKind('torpedo',{heavy:true,medium:true}),C.roundDesignOfKind('torpedo',{heavy:true}),'a torpedo stays a torpedo');
});

test('57 has two openings (lid A and lid B), 6.78 m apart; 58 keeps fourteen',()=>{
 const p57=C.REFERENCE_ASSETS.r24_launcher57.launchPointsM,p58=C.REFERENCE_ASSETS.r24_launcher58.launchPointsM;
 assert.equal(p57.length,2);near(C.len(C.sub(p57[0],p57[1])),6.78,1e-3);near(p57[0][1],p57[1][1]);near(p57[0][2],p57[1][2]);assert.equal(p58.length,14);
});

test('the launcher spec and the fleet module: heavy and medium, radar range 60 km, the whole stock including the loaded rounds',()=>{
 for(const [k,holes,rounds] of [['mslEdge57',2,12],['mslBelly58',14,14]]){const {s,f}=plate(k,80),sp=C.missileLauncherSpec(f);
  assert.equal(sp.stock,rounds);assert.equal(sp.ammoPerCell,rounds/holes);assert.equal(sp.cells,holes);assert.equal(sp.mount,'vls');
  const S=C.computeStats(s),P=C.fleetProfile(S,'p',s),m=P.modules.find(m=>m.k==='launcher');assert.ok(m,k);
  assert.ok(m.heavy&&m.medium,k);assert.equal(C.missileRange(m),60000);near(m.tt,C.SHIP_MEDIUM_MISSILE.tt,1e-9);assert.equal(m.stock,rounds,k);}
});

test('every round lies along the launch axis: one loaded in each opening, the reserves side by side under the launcher\'s foot, none touching',()=>{
 for(const k of ['mslEdge57','mslBelly58']){const {f}=plate(k,80),R=C.assetLauncherRounds(f),sp=C.missileLauncherSpec(f),a=C.REFERENCE_ASSETS[C.FITS[k].asset];
  assert.equal(R.length,C.FITS[k].launcherRounds);assert.equal(R.filter(q=>q.loaded).length,a.launchPointsM.length);
  const foot=C.referenceFitPoint(f,[0,(a.bounds[0][1]-a.c[1])/a.size[1],0])[1];
  for(const q of R){const d=C.sub(q.tip,q.base);near(C.len(d),40,1e-6);near(q.radius,2.5);assert.ok(C.dot(C.norm(d),sp.axis)>.999,k);
   if(!q.loaded)assert.ok(q.tip[1]<=foot-C.R24_MAGAZINE.clear+2.5+1e-6,k+': a reserve round starts under the launcher\'s foot');}
  for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++)assert.ok(segDist(R[i].tip,R[i].base,R[j].tip,R[j].base)>=2*2.5-.05,`${k}: rounds ${i} and ${j} overlap`);
 }
});

test('the magazine is a hull compartment clipped to the hull, not repacked: a thick hull holds it all, a thin one warns and carries fewer reserves',()=>{
 for(const k of ['mslEdge57','mslBelly58']){
  const thick=plate(k,80),thin=plate(k,10),S1=C.computeStats(thick.s),S0=C.computeStats(thin.s);
  const cell=C.missileCells(thin.s).find(p=>p.assetLauncherMagazine);assert.ok(cell,k);assert.equal(cell.autoFit,false);
  const r1=S1.vlsInfo[thick.f.id].ratio,r0=S0.vlsInfo[thin.f.id].ratio;assert.ok(r1>=.999,k+' thick '+r1);assert.ok(r0<.95,k+' thin '+r0);
  const w=(S0.warnings||[]).filter(w=>w.code==='vls');assert.equal(w.length,1,k+': a magazine the hull cannot hold is a warning');
  assert.match(w[0].text,/発射装置の弾倉/);assert.doesNotMatch(w[0].text,/外置き/,k+': an R24 launcher has no external mount to switch to');assert.equal(S0.vlsInfo[thin.f.id].magazine,true);
  const m1=C.fleetProfile(S1,'p',thick.s).modules.find(m=>m.k==='launcher'),m0=C.fleetProfile(S0,'p',thin.s).modules.find(m=>m.k==='launcher');
  assert.ok(m0.stock<m1.stock,k+`: fewer reserves in the thin hull (${m0.stock} < ${m1.stock})`);}
});

// 2026-12-18 (reference-fidelity review): the stock and the drawing come from the rounds that lie wholly inside the ship (hull or the
// launcher's own model), not from the magazine box's volume, which was 1.7–2.6 times the rounds' and over-counted a hull just too thin.
test('a round is carried only when its whole 40 m body lies inside the ship; the stock and the drawn rounds are those rounds',()=>{
 for(const k of ['mslEdge57','mslBelly58'])for(const T of [10,20,30,40,80]){
  const {s,f}=plate(k,T),S=C.computeStats(s),R=C.assetLauncherCarriedRounds(s,f),n=C.FITS[k].launcherRounds,m=C.fleetProfile(S,'p',s).modules.find(m=>m.k==='launcher');
  near(S.vlsInfo[f.id].ratio,R.length/n,1e-12);assert.equal(m.stock,R.length,`${k} T ${T}`);
  assert.equal((S.warnings||[]).some(w=>w.code==='vls'),R.length<n,`${k} T ${T}: a warning exactly when rounds are left out`);
  for(const q of R)for(const p of [q.tip,q.base])assert.ok(p[1]>=-T/2-1e-6,`${k} T ${T}: a carried round ends inside the plate`);
  const fitM=C.fitSpec(f).mass;assert.equal(fitM,C.FITS[k].mass);
  if(T===80)assert.equal(R.length,n,k);if(T===10)assert.equal(R.length,0,k+': a 10 m plate holds no 40 m round');}
});
test('swapping a launcher 57 ↔ 58 in place rebuilds its magazine (the cell cache keys on the kind)',()=>{
 const {s,f}=plate('mslEdge57',80);const a=C.missileCells(s).find(p=>p.assetLauncherMagazine).requiredVolume;
 f.k='mslBelly58';const b=C.missileCells(s).find(p=>p.assetLauncherMagazine).requiredVolume;
 near(b,C.assetLauncherMagazine(f).requiredVolume,1e-9);assert.notEqual(Math.round(a),Math.round(b));
});

test('the ship carries the rounds\' mass only for the rounds that fit, and rates no more missiles in 20 s than it carries; 57 stands exposed, 58 is set in',()=>{
 for(const k of ['mslEdge57','mslBelly58']){
  const mass=T=>{const {s,f}=plate(k,T),S=C.computeStats(s);const s0=plate(k,T).s;s0.fits=[];const S0=C.computeStats(s0);return {d:S.mass-S0.mass,n:C.assetLauncherCarriedRounds(s,f).length,S,f,s};};
  const a=mass(80),b=mass(50)/* 58's 40 m rounds, tilted under a sunk launcher, need 41 m of hull (sampled at .98 r) */;assert.equal(a.n,b.n);
  const t=mass(10);assert.equal(t.n,0);
  const R=C.SHIP_MEDIUM_MISSILE;assert.ok(a.d-t.d>a.n*R.mass-1,`${k}: the carried rounds' mass is in the ship (${a.d-t.d} t ≥ ${a.n*R.mass})`);
  near(a.S.mslSalvo,a.n*R.tt,1e-9);assert.equal(t.S.mslSalvo||0,0);
  const w=C.fleetProfile(a.S,'p',a.s).modules.find(m=>m.k==='launcher').w,sp=C.FITS[k];
  near(w/(sp.fm*sp.wm*1.2),k==='mslBelly58'?C.MISSILE_MOUNTS.vls.expose:C.MISSILE_MOUNTS.ext.expose,1e-9);}
});

// 2026-12-18 #150 (browser check after the review fixes): picking an R24 launcher meshed it through Gfx.rayFit with a stand-in model
// {fits:[f],parts:[]} that has no hull, and drawing the carried rounds then threw inside Core's geometry cache, so a tap on the launcher
// selected nothing. The stand-in meshes no rounds (the pick cache is not keyed by the ship) and the launcher is picked by its body.
test('picking an R24 launcher does not throw and hits its body; the ship mesh draws only the carried rounds',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),ctx=vm.createContext({console});
 for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
 const {C:VC,G}=vm.runInContext('({C:Core,G:Gfx})',ctx);
 for(const [k,T] of [['mslEdge57',80],['mslBelly58',80],['mslEdge57',10]]){
  const L=200,s=VC.newShip({L,W:120,H:T*2,assembly:true},'pick '+k);s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};
  VC.placePart(s,'struct',[L/2,0,0],[L,120,T],{form:'box',paint:'#697583'},false);const f=VC.placeFit(s,k,[L/2,T/2,0],[0,1,0],0,false).fit;
  const up=VC.fitUp(f),o=VC.add(f.p,VC.mul(up,200));let hit;
  assert.doesNotThrow(()=>{hit=G.rayFit(o,VC.mul(up,-1),f);},`${k} T${T}: rayFit threw`);
  assert.ok(hit&&hit.t>0&&hit.t<200+T,`${k} T${T}: a ray straight down onto the launcher (58 is sunk below the deck) hits it (${JSON.stringify(hit)})`);
  const carried=VC.assetLauncherCarriedRounds(s,f).length,withRounds=G.meshFits(s,null,null,[f]).ni,bare=G.meshFits({fits:[f],parts:[],paint:'imperial'},null,null,[f]).ni;
  assert.ok(carried>0?withRounds>bare:withRounds===bare,`${k} T${T}: ${carried} carried rounds, ship mesh ${withRounds} vs stand-in ${bare} indices`);
 }
});

// 2026-12-18 #150 (regression review round 2): the loose magazine box made any part it touched (a reactor under the launcher, even in an empty
// corner of the box) and the magazine both "overlapping": the reactor gave no power and the launcher carried 0 rounds while 12 were drawn.
// Now each round gives way to the hard parts it crosses and the box itself is no overlap.
test('rounds give way to the parts they cross; a part in an empty corner of the magazine box costs nothing and keeps working',()=>{
 const L=200,T=80,mk=()=>{const s=C.newShip({L,W:120,H:T*2,assembly:true},'yield');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};C.placePart(s,'struct',[L/2,0,0],[L,120,T],{form:'box',paint:'#697583'},false);return s;};
 const probe=mk(),pf=C.placeFit(probe,'mslEdge57',[L/2,T/2,0],[0,1,0],0,false).fit,R=C.assetLauncherRounds(pf),g=C.assetLauncherMagazine(pf);
 const reserve=R.filter(q=>!q.loaded),mid=q=>C.mul(C.add(q.base,q.tip),.5),inRound=(q,p)=>{const ax=C.sub(q.tip,q.base),t=Math.max(0,Math.min(1,C.dot(C.sub(p,q.base),ax)/C.dot(ax,ax)));return C.len(C.sub(p,C.add(q.base,C.mul(ax,t))))<q.radius+2.5;};
 // a corner of the box, inside the hull, at least a round radius + 2 m clear of every round
 let corner=null;for(let i=0;i<8&&!corner;i++){const p=[g.frame.fw,g.frame.up,g.frame.rt].reduce((a,v,j)=>C.add(a,C.mul(v,g.size[j]/2*((i>>j)&1?.85:-.85))),g.c);if(Math.abs(p[1])<T/2-3&&Math.abs(p[2])<57&&!R.some(q=>inRound(q,p)))corner=p;}
 assert.ok(corner,'a corner of the magazine box clear of the rounds');
 for(const [tag,c,lost] of [['corner',corner,false],['across a reserve round',mid(reserve[reserve.length-1]),true]]){
  const s=mk(),gen=C.placePart(s,'gen',c,4,{room:[4,4,4]},false),f=C.placeFit(s,'mslEdge57',[L/2,T/2,0],[0,1,0],0,false).fit,S=C.computeStats(s);
  const car=C.assetLauncherCarriedRounds(s,f),v=S.vlsInfo[f.id];
  assert.ok(S.info[gen.id]&&!S.info[gen.id].overlap,`${tag}: the generator is not reported as overlapping the magazine box`);
  assert.ok(!S.warnings.some(w=>/配置が無効/.test(w.text)&&w.text.includes('#'+gen.id)),`${tag}: the generator keeps working`);
  assert.equal(v.blocked,false,`${tag}: the magazine is not blocked`);
  assert.equal(Math.round(v.ratio*12),car.length,`${tag}: ratio = carried / rounds`);
  if(lost){assert.ok(car.length<12&&car.length>=2,`${tag}: only the crossed rounds are lost (${car.length} carried)`);assert.ok(car.every(q=>!C.inPart(gen,mid(q))),`${tag}: no carried round passes through the generator`);assert.ok(S.warnings.some(w=>w.code==='vls'&&/他の設備と重なっています/.test(w.text)),`${tag}: the magazine warning names the overlap`);}
  else{assert.equal(car.length,12,`${tag}: all 12 rounds carried`);assert.ok(!S.warnings.some(w=>w.code==='vls'),`${tag}: no magazine warning`);}
 }
 // a part may also be placed into the box after the launcher (placement no longer refuses the loose box)
 const s=mk(),f=C.placeFit(s,'mslEdge57',[L/2,T/2,0],[0,1,0],0,false).fit;assert.doesNotThrow(()=>C.placePart(s,'gen',corner,4,{room:[4,4,4]},false),'placing a part in an empty corner of the box is allowed');
 assert.equal(C.assetLauncherCarriedRounds(s,f).length,12,'the rounds are re-checked against the new part (cache keyed by the obstacles)');
 C.placePart(s,'gen',mid(reserve[0]),4,{room:[4,4,4]},false);assert.ok(C.assetLauncherCarriedRounds(s,f).length<12,'a part placed across a round after the launcher removes that round');
});

// 2026-12-18 #150 (physics review round 2): the magazine compartment's own mass is its rounds' room (requiredVolume) at most, not the loose box.
test('mass added by a launcher = launcher + carried rounds + magazine compartment by min(box, rounds room)',()=>{
 const L=200;for(const [k,T] of [['mslEdge57',10],['mslEdge57',80],['mslBelly58',10],['mslBelly58',80]]){
  const mk=()=>{const s=C.newShip({L,W:120,H:T*2,assembly:true},'mass');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};C.placePart(s,'struct',[L/2,0,0],[L,120,T],{form:'box',paint:'#697583'},false);return s;};
  const s0=mk(),s=mk(),f=C.placeFit(s,k,[L/2,T/2,0],[0,1,0],0,false).fit,A=C.computeStats(s0),B=C.computeStats(s);
  const mag=C.missileCells(s).find(p=>p.weaponId===f.id),V=C.partVolume(mag),car=C.assetLauncherCarriedRounds(s,f).length;
  const SM=C.STRUCTURE_MASS_FACTOR/* 2026-12-21 #170 (expectation changed; user「8 倍」): the launcher and its magazine weigh eight times as much, the rounds do not */,rest=B.mass-A.mass-C.FITS[k].mass*SM-car*C.SHIP_MEDIUM_MISSILE.mass,expect=Math.min(V,mag.requiredVolume)*C.PARTS.vls.dens*SM;
  // the remaining ~20-60 t is the launcher's other small terms (present in the base without a magazine too)
  assert.ok(rest>=expect-1&&rest<=expect+100*SM,`${k} T${T}: magazine mass ${rest.toFixed(0)} t, expected min(V ${V.toFixed(0)}, req ${mag.requiredVolume.toFixed(0)}) × ${C.PARTS.vls.dens} = ${expect.toFixed(0)} t`);
  if(V>mag.requiredVolume)assert.ok(rest<V*C.PARTS.vls.dens*SM-500,`${k} T${T}: not the loose box`);
 }
});

// 2026-12-18 #150 (regression review round 3): the editor's Worker (js/engine.js geometryPass → Gfx.meshFits on the ship it rebuilds from the
// sent state) must draw the same rounds as the main thread does for the same design: same index count, and the same count of carried rounds.
test('the Worker draws the same launcher and rounds as the main thread',async()=>{
 const vm=require('node:vm'),fs=require('node:fs');
 for(const [k,T] of [['mslEdge57',80],['mslBelly58',80],['mslEdge57',30],['mslEdge57',10]]){
  const cx=vm.createContext({console,performance,setTimeout,clearTimeout,structuredClone});
  for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
  const {C:VC,G,E}=vm.runInContext('({C:Core,G:Gfx,E:YardEngine})',cx),messages=[];
  const scope={postMessage(m){messages.push(m);}};E.listenWorker(scope);
  const L=200,s=VC.newShip({L,W:120,H:T*2,assembly:true},'worker '+k);s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};
  VC.placePart(s,'struct',[L/2,0,0],[L,120,T],{form:'box',paint:'#697583'},false);const f=VC.placeFit(s,k,[L/2,T/2,0],[0,1,0],0,false).fit;
  const main=VC.deserialize(JSON.parse(JSON.stringify(VC.serialize(s)))),ni=G.meshFits(main,null,{}).ni,carried=VC.assetLauncherCarriedRounds(main,main.fits[0]).length;
  scope.onmessage({data:{type:'update',gen:1,state:VC.publicJSON(s),what:['all'],reset:true,stats:false,view:{}}});
  for(let i=0;i<400&&!messages.some(m=>m.gen===1&&(m.type==='geometry'||m.type==='error'));i++)await new Promise(r=>setTimeout(r,5));
  const g=messages.find(m=>m.gen===1&&m.type==='geometry');assert.ok(g,`${k} T${T}: no geometry from the Worker (${messages.map(m=>m.type+':'+(m.message||'')).join(', ')})`);
  assert.equal(g.geos.fits.ni,ni,`${k} T${T}: Worker ${g.geos.fits.ni} vs main ${ni} indices (${carried} rounds carried)`);
 }
});

/* 2026-12-18 #150 round 4 (physics review FAIL): on a ship with a real hull the magazine takes hull material out of the mass and out of the hull's
   strength (Vint) by the same volume, the rounds' room MV = min(box, requiredVolume), not the whole loose box. The plate ships of the tests above have
   no hull (newHull 0), so this one stands a launcher on a box hull. Two plate ships give the fit's own mass F and the ship-wide lift factor; the hull
   ship must then add F + carried × 785.398 t + MV × (0.55 − 0.20) t (magazine structure in, hull material out), times the same factor.
   newShip's default hull is a wedge whose top falls along the length (83.3 m at x 146.6, 79.8 m at x 153.4), so 57's bow-side row of six rounds
   stands out of the hull and is not carried (6 of 12); 58 carries all 14. */
test('on a hull ship the magazine displaces the rounds\' room of hull material from the mass, as from the hull\'s strength',()=>{
 const mag=s=>C.missileCells(s).find(p=>p.assetLauncherMagazine),MV=s=>{const c=mag(s);return Math.min(C.partVolume(c),c.requiredVolume);};
 for(const k of ['mslBelly58','mslEdge57']){
  const own=(s,f)=>{const m1=C.computeStats(s).mass;s.fits=s.fits.filter(x=>x!==f);const m0=C.computeStats(s).mass;s.fits.push(f);return m1-m0;};
  const a=plate(k,80),b=plate(k,30),ra=C.assetLauncherCarriedRounds(a.s,a.f).length*785.398+MV(a.s)*.55*C.STRUCTURE_MASS_FACTOR,rb=C.assetLauncherCarriedRounds(b.s,b.f).length*785.398+MV(b.s)*.55*C.STRUCTURE_MASS_FACTOR;
  const da=own(a.s,a.f),db=own(b.s,b.f);assert.ok(Math.abs(ra-rb)>1000,k+': the two plates differ');
  const lift=(da-db)/(ra-rb),F=da/lift-ra;near(lift,1.001285,2e-4);/* 2026-12-21 #170 (expectation changed; user「8 倍」): the magazine's structure and the hull material it displaces weigh C.STRUCTURE_MASS_FACTOR times as much; the rounds do not */
  const h=C.newShip({L:300,W:160,H:160},'h');h.fits=[];const r=C.placeFit(h,k,[150,80,0],[0,1,0],0,false);assert.ok(!r.err,k+': '+r.err);
  const S=C.computeStats(h);assert.equal(S.info[-300000-r.fit.id]?.inHull,1,k+': the magazine lies wholly in the hull');
  const want=lift*(F+C.assetLauncherCarriedRounds(h,r.fit).length*785.398+MV(h)*(.55*C.STRUCTURE_MASS_FACTOR-.20/* 2026-12-23 #187 (expectation changed; user「推力を変更してるので小型機は外装を軽くして反応炉を小さくすれば軽量化されて…」「燃料タンクの密度により外装の重量が変わるように」): the hull material the magazine displaces weighs its own density */));near(own(h,r.fit),want,1e-4);
 }
});
