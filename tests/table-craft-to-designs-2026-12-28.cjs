// 2026-12-28 (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」「砲塔無しのシャリオットのAPCタイプを作って」): docs/table-craft-to-designs-2026-12-28.md.
// The five craft that were rows of figures without a design, and the two troop carriers, are the designs of the game now; an older file that names one opens as the design.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const plain=v=>JSON.parse(JSON.stringify(v)),NOW={laat:'laat_i_gunship',laatc:'laat_c_carrier',lambda:'lambda_shuttle',sentinel:'sentinel_lander',barge:'theta_barge'},APC='dv_chariot_lavr_apc';
test('each stands in the lists once, as its design',()=>{
 for(const [old,ref] of Object.entries(NOW)){assert.ok(!Object.hasOwn(C.CRAFT_TYPES,old),old);assert.ok(!Object.keys(R.CRAFT).includes(old),old);assert.equal(Object.values(R.CRAFT).filter(c=>c.example===ref).length,1,ref);
  assert.equal(R.CRAFT[old],R.CRAFT[R.exampleCraftKeys[ref]],old+' is another name of the design');assert.equal(R.craftKeyNow(old),R.exampleCraftKeys[ref]);assert.deepEqual(plain(C.craftLift(old)),plain(C.craftLift(R.exampleCraftKeys[ref])));
  assert.ok(R.CRAFT[old].speed>1000,`${old} flies: ${R.CRAFT[old].speed} m/s`);}
 for(const old of ['itt','apc']){assert.ok(!Object.hasOwn(C.VEHICLE_TYPES,old)&&!Object.keys(R.VEHICLES).includes(old),old);assert.equal(R.VEHICLES[old],R.VEHICLES[APC]);assert.equal(R.vehicleKeyNow(old),APC);}
 assert.ok(R.vehicleServes(APC,'empire'));assert.ok(!Object.keys(R.CRAFT).some(k=>!R.CRAFT[k].snapshot&&!['c9979','chi'].includes(k)),'the two landing ships are what is left of the table');
});
test('rows of an older file that name one, by its key or by its name, open as the design with their count',()=>{
 for(const [old,ref] of Object.entries(NOW)){const [r]=C.normalizeAirWings([{id:'a',name:'隊',type:old,count:7,groupNo:2}]);assert.deepEqual([r.type,r.design?.ref,r.count,r.groupNo,r.name],[undefined,ref,7,2,'隊']);assert.deepEqual(plain(r.dims),plain(r.design.dims));assert.deepEqual(plain(C.normalizeAirWings([r])),plain([r]),'read again it stays');}
 const named=C.normalizeAirWings(['ラムダ級シャトル','センチネル級上陸艇','ウォーカー降下バージ','LAAT/c 輸送機','LAAT/i ガンシップ'].map(name=>({name,count:1})));assert.deepEqual(plain(named.map(r=>r.design?.ref)),['lambda_shuttle','sentinel_lander','theta_barge','laat_c_carrier','laat_i_gunship']);
 // A row that holds only a size and a name of its squadrons (the planned load of a ship, 2026-12-17) is the player's own figure and stays.
 const scale={id:'s',name:'ラムダ級シャトル',dims:[20,8.6,21.5],size:6.53,count:8,group:'lambda',role:'shuttle'};assert.equal(C.normalizeAirWings([scale])[0].design,undefined);
 const g=C.normalizeGroundForces([{kind:'vehicle',type:'itt',count:15},{kind:'vehicle',type:'apc',count:2}]);assert.deepEqual(plain(g.map(r=>[r.type||'',r.dims,r.count])),[['',[11.85,5.3,3.23],15],['',[11.85,5.3,3.23],2]]);
 const t=R.canonGround([{kind:'troops',count:400},{kind:'vehicle',type:'itt',count:15}],'empire',1e9).map(q=>R.regimentTotals(q));assert.equal(t.reduce((n,q)=>n+(q.vehicles[APC]||0),0),15);
});
test('the companies of a saved unit hold the carrier under its present key, for the editor and for what the unit loses',()=>{
 const reg=R.makeRegiment('empire','R'),c=reg.battalions[0].companies[0];c.vehicles={itt:4,apc:3,[APC]:1,atst:2};const [r]=R.fleetGroundRows({ground:[reg]});assert.deepEqual(plain(r.battalions[0].companies[0].vehicles),{[APC]:8,atst:2});
 assert.deepEqual(plain(R.guestGround([{name:'G',battalions:[{name:'B',companies:[{name:'C',type:'infantry',troops:10,vehicles:{itt:2,apc:1}}]}]}])[0].battalions[0].companies[0].vehicles),{[APC]:3});
 const {ground}=C.plannedScaleRows([],C.normalizeGroundForces([{kind:'vehicle',type:'itt',count:3}]));assert.equal(ground[0].heavy[0].troops,11,'its seats go with it');
});
test('no bundled ship, complement or army names one of them any more',()=>{
 for(const [k,d] of Object.entries(data.designs)){for(const r of d.air||[])assert.ok(!NOW[r.type],`${k} ${r.type}`);for(const r of d.ground||[])assert.ok(!['itt','apc'].includes(r.type),`${k} ${r.type}`);}
 assert.doesNotMatch(JSON.stringify([C.builtinComplement('imperial'),C.builtinComplement('venator'),R.REGIMENT_TEMPLATES]),/"(laat|laatc|lambda|sentinel|barge|itt|apc)"/);
 // What a complement asks for beyond the room of the hangars stays behind: a designed craft takes its whole box, wings and all.
 for(const k of ['imperial','imperial2','venator']){const d=data.designs[k],air=R.defaultAir(d.info,k==='venator'?'republic':'empire',d.air);assert.ok(air.length&&air.every(q=>R.CRAFT[q.craft].snapshot),k);assert.ok(R.shipStow(d.info,air).wings.every(w=>w.unembarked===0),k);}
});
// Before, the top speed of these rows was worked out from an estimated engine and came to millimetres a second: a gunship let out of the hatch stayed where it was, and was lost to a ship under way.
test('a LAAT/i named by the old key leaves a ship under way and comes home',()=>{
 for(const ship of ['acclamator','venator']){
  const a=plain(data.designs[ship]),b=plain(data.designs.imperial);a.key='A';b.key='B';
  const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[a,b],sides:[{faction:'republic',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[1,2].map(wingNo=>({craft:'laat',n:4,wingNo}))}],[{design:'B',air:[]}]]});
  const U=[...w.units.values()],u=U.find(x=>x.side===0),t=U.find(x=>x.side===1),S=[...w.squads.values()].filter(s=>s.home===u.id),until=(f,m)=>{const t0=w.time;while(!f()&&w.time-t0<m)R.tick(w,.25);return f();};
  w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=[u.pos[0]+400000,u.pos[1],u.pos[2]];R.orderGroup(w,t.group,{type:'hold'});R.orderGroup(w,u.group,{type:'course',hdg:u.yaw+.9});u.p={...u.p,airCtl:999};
  assert.equal(S.length,2);for(const q of w.wings.values())R.orderWing(w,q.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);
  assert.ok(until(()=>S.every(s=>s.state==='out'&&!s.ops),300),ship+': all are out');until(()=>false,15);for(const q of w.wings.values())q.recall=true;
  assert.ok(until(()=>S.every(s=>s.state==='docked'),120),ship+': all are home');assert.equal(S.reduce((n,s)=>n+s.n,0),8,ship+': none lost');}
});
