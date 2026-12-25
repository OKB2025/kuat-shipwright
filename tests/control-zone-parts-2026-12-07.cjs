'use strict';
/* 2026-12-07 #89 (user「制御システム区画（航法＋射撃管制を 1 つの箱に統合）」→「両方全量・費用は合計」, 「指揮所→指揮区画」,
   「区画系は運用甲板・シールドより順位が低い」→「区画割の区画だけ」): the fire-control device and the navigation computer are one box, the
   control-systems zone (firecontrol), which serves the targeting and the navigation in full and weighs, costs and draws what the two did
   together. A saved navigation computer becomes that box in place. The command post is the command zone. Both zone parts give way to
   an operations deck, a shield generator and the crew, hangar and storage zones: the share of their body inside these is taken off their
   volume, with no overlap error and no zone-held warning. An overlap with a reactor stays refused. */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg||''} ${a} vs ${b}`);
const legacy=(parts,zone)=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Control zone');s.parts=[...parts,{k:'gen',c:[40,40,30],d:20},{k:'fuel',c:[100,40,30],d:10}].map((p,i)=>({id:i+1,...p}));s.nextId=s.parts.length+1;if(zone){const z=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,z.ids[1],zone);}return s;};
const placed=other=>{const s=C.newShip({L:400,W:200,H:200,assembly:true},'Placed');s.parts=[{id:1,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[100,50,0],s:[200,100,60]},...(other?[{id:2,...other}]:[])];s.fits=[];s.hatches=[];s.links=[];s.groups=[];s.nextId=s.parts.length+1;return C.deserialize({...JSON.parse(C.publicJSON(s)),format:'starship-yard',v:3});};
const box=k=>({id:-1,k,c:[100,50,0],d:10,room:[10,10,10],placement:{modelVersion:C.PLACEMENT_MODEL_VERSION,mode:'direct'}});

test('the control-systems zone is the two devices summed; the command post is the command zone',()=>{
 const F=C.PARTS.firecontrol,N=C.PARTS.navComputer;
 assert.equal(F.name,'制御システム区画');assert.equal(C.PARTS.command.name,'指揮区画');
 near(F.dens,.76+.60,1e-12,'density');assert.equal(F.cost,1+6,'price per m³');assert.equal(C.COST_INSTALL.firecontrol,6000+4500,'fitting cost');
 assert.equal(C.CRAFT_SYSTEMS.power.firecontrol,C.CRAFT_SYSTEMS.power.navComputer,'the navigation computer\'s power (the device drew none)');
 assert.equal(N.retired,true);assert.equal(N.catalogHidden,true);
 assert.ok(!C.CRAFT_SYSTEM_KEYS.includes('firecontrol'),'a ship with one is not marked a managed craft by it');
});

test('each cubic metre serves the targeting and the navigation in full, and draws the navigation power',()=>{
 const s=legacy([{k:'firecontrol',c:[60,40,0],d:2}]),S=C.computeStats(s),v=C.partVolume(s.parts[0]),powered=S.craftSystems.targetCapacity/(v*C.CRAFT_SYSTEMS.targetCapacity);
 assert.ok(powered>0,'powered: '+powered);
 near(S.craftSystems.targetCapacity,v*C.CRAFT_SYSTEMS.targetCapacity*powered,1e-9,'targeting');
 near(S.navCapacity,v*C.CRAFT_SYSTEMS.navCapacity*powered,1e-9,'navigation (no command, astromech or bridge here)');
 near(C.craftSystemsPower(s,S.info,'firecontrol'),v*6e16,1e-3*v*6e16,'power');
});

test('a saved navigation computer becomes the control-systems zone in place, its default name dropped',()=>{
 const s=legacy([]);s.parts.push({id:9,k:'navComputer',c:[60,40,0],d:2,label:'航法コンピューター'},{id:10,k:'firecontrol',c:[80,40,0],d:3,label:'主射撃管制'});s.nextId=11;
 const L=C.deserialize(C.serialize(s)),p=L.parts.find(q=>q.id===9),q=L.parts.find(x=>x.id===10);
 assert.equal(p.k,'firecontrol');assert.equal(JSON.stringify(p.c),'[60,40,0]');assert.equal(p.d,2);assert.equal(p.label,undefined,'the retired default name goes');
 assert.equal(q.label,'主射撃管制','a name the user gave stays');assert.ok(!L.parts.some(x=>x.k==='navComputer'));
});

test('a zone part gives way to a shield generator or an operations deck: the overlap leaves its volume, no error',()=>{
 for(const k of ['firecontrol','command'])for(const [name,other,share] of [['shield',{k:'shield',c:[105,50,0],d:10,autoFit:false},1-(4/3*Math.PI*125/2)/1000],['deck',{k:'hangar',c:[110,50,0],room:[20,10,10],autoFit:false},.5]]){
  const s=placed(other),r=C.solveInteriorPlacement(s,box(k),{mode:'direct'});assert.equal(r.ok,true,`${k} over the ${name}: ${r.error||''}`);
  const p={...r.part,id:s.nextId++};s.parts.push(p);const S=C.computeStats(s);
  assert.equal(S.info[p.id].overlap,false,`${k}/${name}: in use`);assert.equal(S.info[2].overlap,false,`${name}: in use`);assert.equal(S.overlap||0,0);
  near(C.partVolume(p)/1000,share,.03,`${k}/${name}: the share left`);
 }
});

test('an overlap with a reactor is still refused',()=>{
 for(const k of ['firecontrol','command']){const s=placed({k:'gen',c:[105,50,0],d:10,autoFit:false}),r=C.solveInteriorPlacement(s,box(k),{mode:'direct'});assert.equal(r.ok,false,k);}
 assert.equal(C.zonePairYields({k:'firecontrol'},{k:'gen'}),false);assert.equal(C.zonePairYields({k:'command'},{k:'firecontrol'}),false,'two zone parts do not give way to each other');
});

test('in a crew, hangar or storage zone the zone keeps its room and the zone part loses that share, with no zone-held warning',()=>{
/* 2026-12-16 #135 expectation changed (user「何故乗員区画などが残ってるのか。区画整理が格納と貯蔵だけになってないのか」): crew is no zone kind any more (crew quarters are given out on the decks), so the zone that keeps its room is checked as hangar and storage only */
 for(const zone of ['hangar','storage']){
  const bare=legacy([],zone),half=legacy([{k:'firecontrol',c:[150,40,0],d:10}],zone),whole=legacy([{k:'command',c:[220,40,-30],d:10}],zone);
  const H=C.computeStats(half),W=C.computeStats(whole),zoneVol=o=>C.zoneReport(o).zones.find(z=>z.kind===zone).volume;
  near(C.partVolume(half.parts[0]),500,30,zone+': half in the zone');near(C.partVolume(whole.parts[0]),0,1e-9,zone+': wholly in the zone');
  for(const S of [H,W]){assert.equal(S.info[1].overlap,false,zone);assert.ok(!S.warnings.some(w=>w.code==='zone-held'),zone+': no zone-held warning');}
  near(zoneVol(whole),zoneVol(bare),1e-9*zoneVol(bare),zone+': the zone keeps its room');
 }
});

test('the craft systems installer fits one control-systems zone for the navigation and the targeting',()=>{
 const src=require('node:fs').readFileSync(path.join(root,'js/core.js'),'utf8'),body=src.slice(src.indexOf('function installCraftSystems('),src.indexOf('function installCraftSystems(')+3000);
 assert.ok(!/offer\('navComputer'/.test(body),'no navigation computer is offered');assert.match(body,/offer\('firecontrol','制御システム区画',Math\.max\(\.01,/);
});

// Physics review 2026-12-07: the rooms a bridge or a window makes for itself do not give way (their overlaps stay errors); the shares
// travel in the statistics so the editor's own copy (and the fleet's) uses them; the hull material a zone part displaces is only its kept room.
test('derived window rooms do not give way; a part being placed (id -1) does',()=>{
 // 2026-12-24 #209 (user「統合艦橋も廃止。」): the rooms the 大型統合艦橋 made for itself (bridgeRoom) are gone with it; their line here is gone too
 assert.equal(C.zonePairYields({id:-5,k:'command',commandRole:'bridge'},{id:2,k:'hangar'}),false,'window bay');
 assert.equal(C.zonePairYields({id:-1,k:'command'},{id:2,k:'hangar'}),true,'a part being placed');
});

test('the statistics carry each zone part\'s share by id, and a copy adopts them',()=>{
 const s=placed({k:'shield',c:[105,50,0],d:10,autoFit:false}),r=C.solveInteriorPlacement(s,box('firecontrol'),{mode:'direct'}),p={...r.part,id:s.nextId++};s.parts.push(p);
 const S=C.computeStats(s),share=S.zonePartShares[p.id];assert.ok(share>0&&share<1,'share '+share);near(C.partVolume(p),1000*share,1e-6,'the part uses it');
 const copy={parts:s.parts.map(x=>({...x}))}/* as the Worker's copy: other objects, the same ids */,q=copy.parts.find(x=>x.id===p.id);near(C.partVolume(q),1000,1e-6,'before adoption: whole');
 C.adoptZonePartShares(copy,S.zonePartShares);near(C.partVolume(q),1000*share,1e-6,'adopted');
 C.adoptZonePartShares(copy,{});near(C.partVolume(q),1000,1e-6,'a later measurement with no share clears it');
 assert.ok(!JSON.stringify(JSON.parse(C.publicJSON(s))).includes('zonePartShare'),'not saved');
});

test('the share is measured to about one per cent (20³ samples)',()=>{
 const s=placed({k:'shield',c:[105,50,0],d:10,autoFit:false}),r=C.solveInteriorPlacement(s,box('command'),{mode:'direct'}),p={...r.part,id:s.nextId++};s.parts.push(p);C.computeStats(s);
 near(C.partVolume(p)/1000,1-(4/3*Math.PI*125/2)/1000,.012,'sphere of radius 5 centred on the box face');
});

// Physics re-review 2026-12-07: the share a zone part gives away is no lack of room (no command-room warning); a control-systems zone that
// gave all its room away directs nothing (fireControl false); the mass added is the kept share's, the deck and the zone keep their volume.
test('giving way raises no command-room warning, and a part that gave everything away directs nothing',()=>{
 const deck={k:'hangar',c:[110,50,0],room:[20,10,10],autoFit:false};
 for(const k of ['command','firecontrol']){const bare=placed(deck),B=C.computeStats(bare),s=placed(deck),r=C.solveInteriorPlacement(s,box(k),{mode:'direct'}),p={...r.part,id:s.nextId++};s.parts.push(p);const S=C.computeStats(s);
  assert.equal(S.warnings.filter(w=>w.code==='command-room').length,0,k+': no command-room warning');
  /* 2026-12-21 #170 (expectation changed; user「大重量の燃料タンクを支えられるレベルには艦内構造や設備なども重くして」→「8 倍」): structure and equipment weigh C.STRUCTURE_MASS_FACTOR (8) times their tabled density */near(S.mass-B.mass,.5*1000*C.PARTS[k].dens*C.STRUCTURE_MASS_FACTOR,.01*1000*C.PARTS[k].dens*C.STRUCTURE_MASS_FACTOR,k+': the mass of the kept half');near(C.partVolume(s.parts[1]),C.partVolume(bare.parts[1]),1e-9,k+': the deck keeps its room');}
 /* 2026-12-16 #135 expectation changed: the crew zone kind is gone, so the zone that takes the whole part is a storage zone */const bare=legacy([],'storage'),B=C.computeStats(bare),whole=legacy([{k:'firecontrol',c:[220,40,-30],d:10}],'storage'),W=C.computeStats(whole);
 assert.equal(W.zonePartShares[1],0);assert.equal(W.fireControl,false,'directs nothing');assert.equal(W.fireControlVolume,0);near(W.mass,B.mass,1e-6,'adds no mass');
});
