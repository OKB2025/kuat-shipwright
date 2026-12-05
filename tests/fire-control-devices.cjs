// 2026-11-30 Fire-control devices counted by what they are (handoff 2026-11-28 item 9; user: the CR-90's radar is the finned unit above and
// below the mid-body, drawn as ordinary parts; the ISD's structure 670 directs 3 turrets). A part's fireControl gives its count; the parts of
// one device share fireControlGroup and count once. A part without the value keeps the earlier name rule (the CR-90 hull rule is gone:
// the hull asset no longer holds the radar).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const C=vm.runInContext('Core',context),copy=x=>JSON.parse(JSON.stringify(x));
const stored=key=>C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));
const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/source/cr90/hull-manifest.json'),'utf8'));

test('the CR-90 radar: two units of ordinary parts at the measured source bounds, one device directing one turret',()=>{
 const s=stored('cr90'),radar=s.parts.filter(p=>/レーダーの/.test(p.label||''));
 assert.equal(radar.length,20,'per unit: a turntable, six frame plates, two beams, the array panel');
 for(const p of radar){assert.equal(p.k,'struct');assert.ok(['cylinder','trap'].includes(p.form),p.form);assert.equal(p.skinAsset,undefined);}
 const panels=radar.filter(p=>p.fireControl);assert.equal(panels.length,2);assert.ok(panels.every(p=>p.fireControl===1&&p.fireControlGroup==='cr90-radar'));
 // every part stays within its unit's source bounds (no swelling beyond the original)
 for(const u of manifest.detached_radar_units){const [lo,hi]=u.game_bounds_m,mine=radar.filter(p=>u.label==='dorsal'?p.c[1]>16:p.c[1]<16);assert.equal(mine.length,10);
  for(const p of mine){const b=C.partAABB(p);for(let i=0;i<3;i++){assert.ok(b[i]>=lo[i]-.02&&b[i+3]<=hi[i]+.02,`${p.label} ${i}: ${b[i]}..${b[i+3]} vs ${lo[i]}..${hi[i]}`);}}}
 assert.equal(C.fireControlTurrets(s),2,'bridge 1, radar 1 (user「CR-90 … 艦橋1、レーダー1」)');
 // each unit's parts form one connected piece standing on the hull's mid-body (reference review 2026-12-01: the panel stood apart before
 // its beams were added); the turntable touches the hub's end cap at the unit's source bound
 for(const flip of [false,true]){const mine=radar.filter(p=>flip?p.c[1]<16:p.c[1]>16),B=mine.map(p=>C.partAABB(p)),touch=(a,b)=>[0,1,2].every(i=>a[i]<=b[i+3]+.02&&b[i]<=a[i+3]+.02);
  const seen=new Set([0]),todo=[0];while(todo.length){const i=todo.pop();for(let j=0;j<B.length;j++)if(!seen.has(j)&&touch(B[i],B[j])){seen.add(j);todo.push(j);}}assert.equal(seen.size,mine.length,(flip?'ventral':'dorsal')+' parts are one piece');}
});
test('the radar parts are exterior: the stock refit puts no machinery inside them, and the flag survives save and load',()=>{
 // physics review 2026-12-01: before the flag, the main power distribution room was placed inside the ventral array panel
 const s=stored('cr90'),radar=s.parts.filter(p=>/レーダーの/.test(p.label||''));assert.ok(radar.every(p=>p.exterior===true));
 const inside=(p,q)=>{const b=C.partAABB(p);return q.every((v,i)=>v>=b[i]-1e-6&&v<=b[i+3]+1e-6);};
 for(const q of s.parts)if(!/レーダーの/.test(q.label||'')&&!C.isShapePart(q))for(const p of radar)assert.ok(!inside(p,q.c),`${C.partLabel(q)} #${q.id} sits inside ${p.label} #${p.id}`);
 // every part's centre and the points through its body are outside the hull space (an exterior part is never hull space, and the radar's room is also
 // cut out of the reference hull's collision union: reviews 2026-12-01)
 for(const p of radar){const b=C.partAABB(p);for(const f of [[.5,.5,.5],[.25,.5,.5],[.75,.5,.5],[.5,.25,.5],[.5,.75,.5],[.5,.5,.25],[.5,.5,.75]]){const q=[0,1,2].map(i=>b[i]+(b[i+3]-b[i])*f[i]);if(C.inPart?C.inPart(p,q)!==false:true)assert.equal(C.insideOriginalEnvelope(s,q),false,p.label+' '+f+' is not hull space');}}
 const t=C.deserialize(copy(C.serialize(s)));assert.ok(t.parts.filter(p=>/レーダーの/.test(p.label||'')).every(p=>p.exterior===true));
});
test('the radar units left the STL hull render; the payload is the one recorded',()=>{
 assert.equal(manifest.detached_radar_units.length,2);assert.equal(manifest.detached_radar_triangles,1300);
 const asset=vm.runInContext('YardReferenceData.assets.cr90_stl_hull',context);assert.equal(asset.faces,manifest.render_triangles);assert.equal(asset.faces,206939-1300);
 const payload=Buffer.from(asset.data,'base64');assert.equal(require('node:crypto').createHash('sha256').update(payload).digest('hex'),manifest.packed_sha256);
});
test('the count follows the value, not the name: a renamed device keeps it; a part without the value counts only by the old name rule',()=>{
 // 2026-12-04 (expectation changed): the ISD's device #670 is no longer a structure carrying fireControl 3 but the equipment 射撃管制装置（ISD 型）, whose kind
 // gives the 3 (user「ISDの射撃管制装置はまだ部品化されてないの？」「固定の大きさで 3 門」). A design saved before, with the structure and its value, counts as before.
 const isd=stored('imperial');assert.equal(C.fireControlTurrets(isd),19);
 const fc=isd.parts.find(p=>p.id===670);assert.equal(fc.equipmentId,'isdFireDirector');assert.equal(fc.fireControl,undefined);assert.equal(C.fireDirectorTurrets(fc),3);fc.label='改名した装置';assert.equal(C.fireControlTurrets(isd),19,'renamed, still 3');
 const t=C.deserialize(copy(C.serialize(isd))),tf=t.parts.find(p=>p.id===670);assert.equal(tf.equipmentId,'isdFireDirector','kept through save and load');assert.equal(C.fireControlTurrets(t),19);
 const old=C.deserialize(JSON.parse(vm.runInContext('USER_EXAMPLES.imperial',context))),of=old.parts.find(p=>p.id===670);assert.equal(of.k,'struct');assert.equal(of.form,'mesh');assert.equal(of.fireControl,3);assert.equal(C.fireControlTurrets(old),19,'the design as the user saved it');
 of.label='改名した装置';assert.equal(C.fireControlTurrets(old),19);delete of.fireControl;assert.equal(C.fireControlTurrets(old),16,'neither the value nor the name');of.label='前部張出甲板・鍔付き中央円筒機器';assert.equal(C.fireControlTurrets(old),19,'the old name rule');
 const cr=stored('cr90');for(const p of cr.parts)if(p.fireControl)p.fireControlGroup='x'+p.id;assert.equal(C.fireControlTurrets(cr),3,'two separate devices would count twice');
 for(const p of cr.parts){delete p.fireControl;delete p.fireControlGroup;}assert.equal(C.fireControlTurrets(cr),1,'without the radar value only the bridge counts (the hull asset no longer holds the radar; the hull rule is gone)');
});
test('load validation: only a whole count from 1 to 64 is kept',()=>{
 const s=stored('cr90'),o=copy(C.serialize(s)),p=o.parts.find(q=>q.fireControl);for(const [v,keep] of [[2,true],[0,false],[1.5,false],[65,false],['3',false]]){p.fireControl=v;const t=C.deserialize(copy(o));assert.equal(t.parts.find(q=>q.id===p.id).fireControl,keep?v:undefined,String(v));}
});

// 2026-12-04 The ISD's fire-control device as a part to place (user「ISDの射撃管制装置はまだ部品化されてないの？」「固定の大きさで 3 門」).
test('射撃管制装置（ISD 型）: the shape of structure #670, one size, 3 turrets each; the examples carry it where the structure stood',()=>{
 const E=C.EQUIPMENT.isdFireDirector,a=vm.runInContext('YardReferenceData.assets.isd_fire_director',context);assert.equal(E.k,'struct');assert.equal(E.group,'support');assert.ok(!E.catalogHidden);assert.equal(E.fireControl,3);
 for(const key of ['imperial','imperial2']){
  const raw=C.deserialize(JSON.parse(vm.runInContext('USER_EXAMPLES.'+key,context))),was=raw.parts.find(p=>p.id===670),s=C.buildDesign(key),p=s.parts.find(q=>q.id===670);
  assert.equal(s.parts.length,raw.parts.length,'no part added or taken');assert.equal(p.k,'struct');assert.equal(p.form,'reference');assert.equal(p.equipmentId,'isdFireDirector');assert.equal(p.skinAsset,'isd_fire_director');assert.equal(p.mesh,undefined);
  // E-14 (2026-12-05): an exterior device, as the CR-90's radar: its inside is no hull space; the mark comes with the kind, a saved part without it takes it on load
  assert.equal(p.exterior,true);assert.equal(C.equipmentOptions('isdFireDirector').exterior,true);
  {const o=copy(C.serialize(s));delete o.parts.find(x=>x.id===670).exterior;const t=C.deserialize(o);assert.equal(t.parts.find(x=>x.id===670).exterior,true,'taken on load');}
  {const b=C.partAABB(p),q=[0,1,2].map(i=>(b[i]+b[i+3])/2);if(C.inPart?C.inPart(p,q)!==false:true)assert.equal(C.insideOriginalEnvelope(s,q),false,'the device\'s middle is not hull space');}
  for(let i=0;i<3;i++){assert.ok(Math.abs(p.c[i]-was.c[i])<1e-9);assert.ok(Math.abs(p.s[i]-was.s[i])<1e-9,`size ${i}: ${p.s[i]} vs ${was.s[i]}`);}
  // the asset is the structure's own mesh: every vertex of the structure is a vertex of the asset's collider (to the packing's 1e-4 m), and the two have the same bounds and volume
  const sc=[was.s[0],was.s[2],was.s[1]],W=was.mesh.v.map(v=>C.worldStruct(was,v.map((x,i)=>x*sc[i]))),T=[];for(let i=0;i<a.collider.length;i+=3)T.push([0,1,2].map(k=>a.c[k]+a.collider[i+k]*a.size[k]));
  assert.equal(T.length,a.faces*3);for(const v of W)assert.ok(T.some(q=>Math.hypot(q[0]-v[0],q[1]-v[1],q[2]-v[2])<2e-4),'a vertex of #670 is missing from the part: '+v);for(const q of T)assert.ok(W.some(v=>Math.hypot(q[0]-v[0],q[1]-v[1],q[2]-v[2])<2e-4),'the part has a vertex #670 has not: '+q);
  assert.ok(Math.abs(C.partVolume(p)-C.partVolume(was))<1e-3*C.partVolume(was),`volume ${C.partVolume(p)} vs ${C.partVolume(was)}`);
  // it stands as the structure stood: nothing floats, and the ship's figures are those of the design as saved
  const S=C.computeStats(s),S0=C.computeStats(raw);assert.ok(!(S.warnings||[]).some(w=>(w.targets||[]).some(t=>t.id===670)),'a warning names #670');assert.equal((S.warnings||[]).filter(w=>w.lv==='bad').length,(S0.warnings||[]).filter(w=>w.lv==='bad').length);
  assert.ok(Math.abs(S.mass-S0.mass)<1,`mass ${S.mass} vs ${S0.mass}`);assert.equal(S.cost,S0.cost);assert.equal(S.crew,S0.crew);assert.equal(S.sensorVolume,S0.sensorVolume);assert.equal(S.trackSlots,S0.trackSlots);assert.equal(C.fireControlTurrets(s),19);assert.equal(C.fireControlTurrets(raw),19);
  // one size: a changed size is put back on load, and the count does not follow it
  const o=copy(C.serialize(s)),q=o.parts.find(x=>x.id===670);q.s=q.s.map(v=>v*3);const big=C.deserialize(o),bp=big.parts.find(x=>x.id===670);for(let i=0;i<3;i++)assert.ok(Math.abs(bp.s[i]-p.s[i])<1e-9,'size put back');assert.equal(C.fireControlTurrets(big),19);
  // a second device placed on the deck directs 3 more; the part taken away, 3 fewer
  const two=C.deserialize(copy(C.serialize(s))),n=C.placePart(two,'struct',[p.c[0]-60,p.c[1],p.c[2]],p.s.slice(),{...C.equipmentOptions('isdFireDirector')});assert.ok(n&&n.equipmentId==='isdFireDirector');assert.equal(C.fireControlTurrets(two),22);
  // the device renamed to the structure's old name is still counted once (physics review 2026-12-04: the old name rule counted it again)
  {const t=C.deserialize(copy(C.serialize(s))),q=t.parts.find(x=>x.equipmentId==='isdFireDirector');q.label='前部張出甲板・鍔付き中央円筒機器';assert.equal(C.fireControlTurrets(t),19);}
  two.parts=two.parts.filter(x=>x.equipmentId!=='isdFireDirector');assert.equal(C.fireControlTurrets(two),16);
 }
 // the prepared designs (regenerated) carry the part
 for(const key of ['imperial','imperial2'])assert.equal(stored(key).parts.find(p=>p.id===670).equipmentId,'isdFireDirector');
});
