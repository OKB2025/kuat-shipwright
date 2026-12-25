// 2026-12-04 The ISD-72x dome's own local field generator (user「ISD-72xの下の局点シールドは単に置いただけ？今の半分くらいの大きさにして
// ISD-72xを配置すると自動でついてくる形にして」). The generator is half the size it was (15 m across, 16.5 m tall), is made when a dome is placed or
// loaded, follows the dome and goes with it; the field stays the one the user gave the ISD-72x (150 m, 30 TT).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const C=vm.runInContext('Core',context),copy=x=>JSON.parse(JSON.stringify(x)),near=(a,b,e=1e-6,m='')=>assert.ok(Math.abs(a-b)<=e,`${m} ${a} vs ${b}`);
const USER=vm.runInContext('USER_EXAMPLES',context);
const stored=key=>C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));
const gens=s=>s.parts.filter(p=>p.k==='localField'),domes=s=>s.parts.filter(p=>p.k==='sensor'&&/^isd_sensor_/.test(p.skinAsset||''));
const fields=s=>C.localFieldsOf(s,{bounds:[0,0,0,0,0,0]},[]);
function blank(){const s=C.newShip({L:400,W:300,H:200,assembly:true},'dome field');s.parts=[];s.fits=[];s.nextId=1;return s;}
function dome(s,c,opt={}){const e=C.equipmentOptions('isdSensor');return C.placePart(s,'sensor',c,e.d,{...e,allowOverlap:true,...opt});}
function seated(s,q,g,scale=1){
 near(g.d,15*scale,1e-9,'across');near(g.length,16.5*scale,1e-9,'tall');assert.equal(g.fieldSensorId,q.id);assert.equal(g.fieldRoot,true);
 const h=(q.skinSize||[0,q.d,0])[1]*(q.d/Math.max(...(q.skinSize||[q.d])));near(g.c[0],q.c[0],1e-9);near(g.c[2],q.c[2],1e-9);
 near(g.c[1]+g.length/2,q.c[1]-h/2-C.DOME_FIELD.gapM*scale,1e-9,'top stands the gap under the dome\'s foot');
}
test('the rule: half the earlier generator (30 m × 33 m)',()=>{assert.equal(C.DOME_FIELD.d,15);assert.equal(C.DOME_FIELD.length,16.5);assert.deepEqual([...C.DOME_FIELD.assets],['isd_sensor_port','isd_sensor_stbd']);});
test('a dome placed gets its generator; the generator follows the dome and goes with it',()=>{
 const s=blank(),q=dome(s,[100,150,0]);assert.ok(q&&q.equipmentId==='isdSensor'&&q.skinAsset);assert.equal(gens(s).length,0,'placing by itself adds nothing: the rule runs once per edit');
 assert.equal(C.syncDomeFields(s),true);assert.equal(gens(s).length,1);const g=gens(s)[0];seated(s,q,g);assert.equal(C.syncDomeFields(s),false,'nothing more to do');
 let F=fields(s);assert.equal(F.length,1);near(F[0].radiusM,150);near(F[0].capacityTT,30);assert.equal(F[0].sensorPart,q.id);
 // moved
 const id=g.id;q.c=[60,120,-30];assert.equal(C.syncDomeFields(s),true);assert.equal(gens(s).length,1);assert.equal(gens(s)[0].id,id,'the same part');seated(s,q,gens(s)[0]);
 // the generator moved or resized by hand is put back
 gens(s)[0].c=[0,0,0];gens(s)[0].d=40;assert.equal(C.syncDomeFields(s),true);seated(s,q,gens(s)[0]);
 // the generator taken away by hand comes back while its dome stands
 s.parts=s.parts.filter(p=>p.k!=='localField');assert.equal(C.syncDomeFields(s),true);assert.equal(gens(s).length,1);seated(s,q,gens(s)[0]);
 // save and load keep the tie, and make no second one
 const t=C.deserialize(copy(C.serialize(s)));assert.equal(gens(t).length,1);seated(t,domes(t)[0],gens(t)[0]);F=fields(t);near(F[0].radiusM,150);near(F[0].capacityTT,30);
 // a second dome, then the first one removed
 const q2=dome(s,[200,150,40]);C.syncDomeFields(s);assert.equal(gens(s).length,2);
 s.parts=s.parts.filter(p=>p!==q);assert.equal(C.syncDomeFields(s),true);assert.equal(gens(s).length,1);assert.equal(gens(s)[0].fieldSensorId,q2.id);
 s.parts=s.parts.filter(p=>p!==q2);C.syncDomeFields(s);assert.equal(gens(s).length,0,'no dome, no root generator');
});
test('a dome of another size carries a generator and a field of its own size',()=>{
 const s=blank(),q=dome(s,[100,150,0]);q.d*=2/* skinSize keeps the asset's proportions: the scale is d over its largest side */;C.syncDomeFields(s);seated(s,q,gens(s)[0],2);
 const g=gens(s)[0],scale=q.d/Math.max(...q.skinSize);near(scale,2,1e-9);near(g.d,30,1e-9);near(g.length,33,1e-9);
 const F=fields(s);near(F[0].radiusM,300,1e-6);near(F[0].capacityTT,240,1e-6);
});
test('a generator placed by itself keeps the earlier rule, and other sensors get none',()=>{
 const s=blank();C.placePart(s,'localField',[100,100,0],30,{dir:[0,1,0],length:33,allowOverlap:true});C.placePart(s,'sensor',[200,150,0],20,{allowOverlap:true});
 assert.equal(C.syncDomeFields(s),false);assert.equal(gens(s).length,1);const F=fields(s);near(F[0].radiusM,150);near(F[0].capacityTT,30);assert.equal(gens(s)[0].fieldRoot,undefined);
 // half that size by itself is an eighth of the field: the dome's own generator is not that
 gens(s)[0].d=15;gens(s)[0].length=16.5;const H=fields(s);near(H[0].capacityTT,30/8,1e-6);near(H[0].radiusM,75,1e-6);
 // a fieldRoot flag without a dome does not survive (the generator goes with its dome)
 gens(s)[0].fieldRoot=true;gens(s)[0].fieldSensorId=999;assert.equal(C.syncDomeFields(s),true);assert.equal(gens(s).length,0);
});
test('the examples saved before the rule: the two 30 m generators under the Imperial domes become the domes\' own at half the size',()=>{
 for(const key of ['imperial','imperial2']){const raw=JSON.parse(USER[key]),old=raw.parts.filter(p=>p.k==='localField');assert.equal(old.length,2);for(const p of old){assert.equal(p.d,30);assert.equal(p.length,33);}
  const s=C.deserialize(copy(raw)),G=gens(s),D=domes(s);assert.equal(s.parts.length,raw.parts.length,'no part added or lost');assert.equal(G.length,2);assert.equal(D.length,2);
  for(const g of G){const o=old.find(p=>p.id===g.id);assert.ok(o,'the same part ids');assert.equal(g.label,o.label);const q=D.find(d=>d.id===g.fieldSensorId);assert.ok(q);seated(s,q,g);near(g.c[1],411.7185,1e-3,'centre height');
   near(C.partVolume(g)/C.partVolume({...o}),1/8,1e-9,'an eighth of the volume');}
  const F=fields(s);assert.equal(F.length,2);for(const f of F){near(f.radiusM,150);near(f.capacityTT,30);}}
});
test('the Executor and the Mandator II carry ISD-72x domes: each gets its two generators on load',()=>{
 for(const key of ['executor','mandator2']){if(!USER[key])continue;const raw=JSON.parse(USER[key]),s=C.deserialize(copy(raw)),G=gens(s),D=domes(s);assert.equal(D.length,2,key);assert.equal(G.length,2,key);
  assert.equal(s.parts.length,raw.parts.length+2-raw.parts.filter(p=>p.k==='localField').length);for(const g of G)seated(s,D.find(d=>d.id===g.fieldSensorId),g);
  const again=C.deserialize(copy(C.serialize(s)));assert.deepEqual(gens(again).map(p=>p.id),G.map(p=>p.id),'stable over save and load');}
});
test('the prepared designs carry the generators as built (no change on load)',()=>{
 for(const key of ['imperial','imperial2','executor','mandator2']){const file=path.join(root,'data/examples',key,'design.json.gz');if(!fs.existsSync(file))continue;
  const raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(file))),G=raw.parts.filter(p=>p.k==='localField');assert.equal(G.length,2,key+' prepared');for(const g of G){assert.equal(g.fieldRoot,true,key);const d=key.startsWith('imperial')?14.715:15;/* 2026-12-25 #209 (user「作例はこれを使って」, KUAT_Fleet_R69.zip): the delivered Imperials' own generators are 14.715 m (was 15) */near(g.d,d,1e-9);near(g.length,d*1.1,1e-9);}
  const s=stored(key);assert.equal(s.parts.length,raw.parts.length,key);}
});

// 2026-12-04 (user「パーツの当たり判定は楕円形ではなく実際のパーツ形状に沿って」): a sensor drawn from a model is hit by the model's own triangles.
test('a sensor drawn from a model is hit by the model, not by the ellipsoid of its bounds',()=>{
 for(const id of ['isdSensor','isdTractorI','isdTractorII']){const s=blank(),e=C.equipmentOptions(id),q=C.placePart(s,'sensor',[100,150,0],e.d,{...e,allowOverlap:true}),shape=C.sensorShape(q);
  assert.equal(shape.form,'reference',id);assert.equal(shape.skinAsset,q.skinAsset);
  // the triangles are the drawn model's: as many as its faces, within its bounds, and reaching every side of them
  const a=C.REFERENCE_ASSETS[q.skinAsset],T=C.structTriangles(shape);assert.equal(T.length,a.faces*9,id+' one triangle per drawn face');
  const b=C.partAABB(q),scale=q.d/Math.max(...q.skinSize);for(let i=0;i<3;i++){near(b[i+3]-b[i],q.skinSize[i]*scale,.05,id+' bounds '+i);near((b[i]+b[i+3])/2,q.c[i],.05,id+' centre '+i);}
  // the corners of the bounds' ellipsoid's box are outside, and so is a part of the ellipsoid itself: less of the box is filled than an ellipsoid fills (52%)
  let inside=0,inEllipsoidOnly=0,n=0;for(let i=0;i<12;i++)for(let j=0;j<12;j++)for(let k=0;k<12;k++){n++;const u=[(i+.5)/12,(j+.5)/12,(k+.5)/12],p=u.map((v,x)=>b[x]+v*(b[x+3]-b[x])),hit=C.inPart(q,p),ell=u.reduce((t,v)=>t+(2*v-1)**2,0)<=1;if(hit)inside++;else if(ell)inEllipsoidOnly++;}
  assert.ok(inside>0&&inside/n<.45,`${id} fills ${(inside/n).toFixed(3)} of its bounds`);assert.ok(inEllipsoidOnly>n*.1,id+' space inside the old ellipsoid is now free');
  // a ray from above lands on the model where it stands, and passes where the ellipsoid stood but the model does not
  const top=C.rayPart([q.c[0],b[4]+50,q.c[2]],[0,-1,0],q);if(id==='isdSensor'){assert.ok(top);near(b[4]+50-top.t,b[4],.05,'the dome\'s top');}
  let miss=0;for(let i=0;i<10;i++)for(let k=0;k<10;k++){const u=[(i+.5)/10,(k+.5)/10];if((2*u[0]-1)**2+(2*u[1]-1)**2>.9)continue;if(!C.rayPart([b[0]+u[0]*(b[3]-b[0]),b[4]+50,b[2]+u[1]*(b[5]-b[2])],[0,-1,0],q))miss++;}
  if(id!=='isdSensor')assert.ok(miss>0,id+' rays through the ellipsoid that miss the model');
  // what the ship's figures are counted on: the area of the bounds' ellipsoid and its samples for the exposed share, as before; the volume is
  // the model's own (2026-12-05 expectation changed: Q-13 / E-7, user「計算し直す」, ac548e23. It was the bounds' ellipsoid, π/6 × the bounds'
  // product: ISD-72x 31,527 m³, now 21,649 m³ — tests/sensor-model-volume.cjs measures it; this test was missed among the related tests then
  // and failed in the full run at b2159d8f)
  {const V=C.partVolume(q);near(V,C.referenceUnionVolume(q.skinAsset)*shape.s[0]*shape.s[1]*shape.s[2],1e-6,id+' volume');assert.ok(V<Math.PI/6*q.skinSize.reduce((t,v)=>t*v*scale,1),id+' less than the bounds\' ellipsoid');}
  const ell={k:'struct',form:'ellipsoid',c:q.c,s:shape.s,yaw:shape.yaw};near(C.partArea(q),C.partArea(ell),1e-6,id+' area');
  // 2026-12-05 expectation changed (Q-13 / E-7, as the volume above): the volume samples lie inside the model (the share inside the hull,
  // Q-14, is the model's), where they were the bounds' ellipsoid's as many (ISD-72x 179, now 125); the surface samples are still the ellipsoid's
  const V=C.volSamples(q),E=C.volSamples(ell);assert.ok(V.length>0&&V.length<E.length,`${id} volume samples ${V.length} of the ellipsoid's ${E.length}`);assert.ok(V.every(p=>C.inPart(q,p)),id+' every volume sample inside the model');assert.deepEqual(C.surfSamples(q).length,C.surfSamples(ell).length,id+' surface samples');}
});
test('a plain sensor keeps its sphere',()=>{const s=blank(),q=C.placePart(s,'sensor',[100,150,0],20,{allowOverlap:true});assert.ok(C.inPart(q,[100,150,0]));assert.ok(C.inPart(q,[100,159,0]));assert.ok(!C.inPart(q,[100,161,0]));});

test('a pasted copy: one generator per dome, and the field counted once per dome (physics review 2026-12-04)',()=>{
 const s=blank(),q=dome(s,[100,150,0]);C.syncDomeFields(s);const g=gens(s)[0];
 // the generator alone pasted (its JSON copied with a new id, as the editor's paste does): it still names the dome
 s.parts.push({...copy(g),id:s.nextId++,c:[g.c[0]+40,g.c[1],g.c[2]]});assert.equal(gens(s).length,2);assert.equal(C.syncDomeFields(s),true);
 assert.equal(gens(s).length,1);assert.equal(gens(s)[0].id,g.id,'the dome keeps its own');assert.equal(fields(s).length,1);
 // the dome and its generator pasted together: the pasted dome gets its own, the pasted generator goes
 const d2={...copy(q),id:s.nextId++,c:[q.c[0]+80,q.c[1],q.c[2]]};delete d2._sensorShape;s.parts.push(d2,{...copy(g),id:s.nextId++,c:[g.c[0]+80,g.c[1],g.c[2]]});
 C.syncDomeFields(s);assert.equal(domes(s).length,2);assert.equal(gens(s).length,2);assert.deepEqual(gens(s).map(p=>p.fieldSensorId).sort(),[q.id,d2.id].sort());
 const F=fields(s);assert.equal(F.length,2);for(const f of F){near(f.radiusM,150);near(f.capacityTT,30);}
 for(const p of gens(s))seated(s,s.parts.find(x=>x.id===p.fieldSensorId),p);
 // a generator saved before the rule (no fieldRoot) tied to the same dome as the dome's own one stays a generator by itself
 s.parts.push({id:s.nextId++,k:'localField',c:[300,100,0],d:30,length:33,dir:[0,1,0],fieldSensorId:q.id});C.syncDomeFields(s);assert.equal(gens(s).length,3);
 assert.equal(gens(s).filter(p=>p.fieldRoot).length,2);
});
test('a dome fixed to a sloped structure carries its generator along its own up; a free dome stands upright',()=>{
 const s=blank(),q=dome(s,[100,150,0]);q.surfaceNormal=C.norm([.3,1,0]);C.syncDomeFields(s);let g=gens(s)[0];assert.deepEqual([...g.dir],[0,1,0],'a free dome is drawn upright: its normal is not its axis');seated(s,q,g);
 q.placement={mode:'direct',parentStructureId:999};q.pitch=10;C.syncDomeFields(s);/* no cache cleared by hand: becoming fixed is in the shape's signature */g=gens(s)[0];
 const up=C.structFrame?C.structFrame(C.sensorShape(q)).up:null;if(up){for(let i=0;i<3;i++)near(g.dir[i],up[i],1e-9,'axis '+i);
  const h=q.skinSize[1],foot=C.add(q.c,C.mul(up,-h/2)),top=C.add(g.c,C.mul(up,g.length/2));near(C.len(C.sub(foot,top)),C.DOME_FIELD.gapM,1e-9,'top the gap under the foot, along the axis');}
});
