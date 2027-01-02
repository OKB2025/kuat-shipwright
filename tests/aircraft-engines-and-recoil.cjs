// Wing equipment must have only one pose in the editor, trial and fleet.
// Exercise actual saved aircraft, the editor commands and the flight rig.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..');
const {run,x}=require('./helpers/trial-page.cjs')(root),C=run('Core'),G=run('Gfx');
const raw=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz'))));
const plain=v=>JSON.parse(JSON.stringify(v));
function aircraft(k){
 const s=C.deserialize(raw(k));C.remount(s,{keepFitPose:true});C.syncCompartments(s);return s;
}
const kicks=s=>(C.Motion.rig(s,true)?.links||[]).filter(l=>l.kind==='gun').map(l=>l.id);
for(const [key,trial] of [['t70_x_wing',true],['t85_x_wing',false],['x_wing_remodel',true]]){
 test(key+' carries each engine casing with its nozzle, even at intermediate wing angles',()=>{
  const s=aircraft(key),g=G.fleetGeometry(s,{trial}),bodies=C.engineMachineryPaths(s);
  assert.equal(bodies.length,4);
  for(const p of bodies){
   const fo=g.foils.find(f=>f.partIds.includes(p.nozzle)),wing=s.parts.find(q=>q.id===fo.id);
   const body=g.parts.find(q=>q.id===p.id),nozzle=g.parts.find(q=>q.id===p.nozzle);
   assert.ok(nozzle&&body&&Object.keys(body.spans).length);
   for(const q of [body,nozzle])for(const name of Object.keys(q.spans)){
    assert.ok(fo.meshes.includes(name),q.id+' left behind in '+name);
    for(const [offset,count] of q.spans[name])assert.ok(count>0&&offset+count<=g.meshes[name].geo.ni);
   }
   for(const d of [0,.5,1]){
    const at=G.foilTransform(fo,d),angle=fo.stow+(fo.open-fo.stow)*d;
    const center=C.foilAt(C.foilFrame(s,wing),wing,p.c,angle);
    assert.ok(C.len(C.sub(at.point(p.c),center))<1e-6);
   }
  }
  assert.equal(g.meshes.engine.geo.ni,0,'no stationary casing left');
 });
}
test('the preview hides the original casing and moving joints own only integral drives',()=>{
 const s=aircraft('t70_x_wing');x.model=s;
 run('ship=model;view={upload(){},meshes:{}};requestDraw=()=>{};foilPreview(true)');
 for(const p of C.engineMachineryPaths(s)){
  assert.ok(run('live.hide.parts').has(p.nozzle)&&run('live.hide.parts').has(p.id));
  assert.ok(run('live.parts').some(q=>q._poseOf===p.nozzle));
 }
 const owners=new Map([[1,0],[2,1],[3,2]]);
 G.carryEngineBodies({parts:[{id:1,k:'engine'},{id:2,k:'engine',machineryId:8},{id:3,k:'struct'}]},owners);
 assert.equal(owners.get(-1),0);assert.ok(!owners.has(-2)&&!owners.has(-3));
});
test('legacy aircraft lasers start fixed, while vehicle, ion, beam and shell weapons keep their motion',()=>{
 const o=raw('t70_x_wing'),guns=o.fits.filter(f=>f.k==='claser');
 assert.equal(guns.length,5);
 for(const f of guns)f.fire={...f.fire,recoil:true};
 const s=C.deserialize(o);
 assert.equal(kicks(s).length,0);assert.equal(C.aircraftLasers(s).length,5);
 assert.equal(C.Motion.rig(s,true).links.filter(l=>l.kind==='mount').length,1);
 assert.equal(s.fits.filter(f=>f.fire?.group===2).length,1);
 assert.equal(s.fits.filter(f=>f.fire?.hz===1).length,4);
 assert.ok(guns.every(f=>f.fire.recoil),'original save untouched');
 guns[0].ionBoxM3=.4;guns[1].fire.mode='beam';guns[2].fire.mode='rail';
 const mixed=C.deserialize(o);
 assert.deepEqual(plain(C.aircraftLasers(mixed).map(f=>f.id)),guns.slice(3).map(f=>f.id));
 for(const f of guns.slice(0,3))assert.ok(mixed.fits.find(q=>q.id===f.id).fire.recoil);
 const ground=C.deserialize(raw('at_at'));
 assert.equal(C.aircraftLasers(ground).length,0);assert.ok(kicks(ground).length);
});
test('bulk choice preserves independent settings, round trips and controls actual firing motion',()=>{
 const s=aircraft('t70_x_wing'),guns=C.aircraftLasers(s);
 const a=guns.find(f=>f.tw),b=guns.find(f=>f.id===a.tw);
 b.fire={group:2,color:'blue',hz:2};b.boreM=.093;
 const read=()=>plain(guns.map(f=>[f.id,f.boreM,f.barrelM,f.fire]));
 const before=read();x.model=s;
 run('ship=model;renderPanel=()=>{};mutate=(label,fn)=>fn();');
 const html=()=>run('laserRecoilHTML()');
 const set=value=>{
  const button=html().split('<button').find(t=>t.includes('data-fire-value="'+value+'"'));
  const ids=button.match(/data-fire-guns="([0-9,]+)"/)[1].split(',').map(Number);
  assert.deepEqual(ids,plain(guns.map(f=>f.id)));
  x.ids=ids;run('fireSet("recoil","'+value+'",ids)');
 };
 assert.match(html(),/aria-pressed="true">全門なし/);
 set(1);assert.match(html(),/aria-pressed="true">全門あり/);
 const reload=()=>C.deserialize(plain(C.serialize(s)));
 const rig=C.Motion.rig(reload(),true),i=rig.links.findIndex(l=>l.id===a.id);
 assert.equal(kicks(reload()).length,5);assert.ok(i>=0);
 x.$testRig=rig;x.$testShot={id:a.id,shotAt:2,cycle:1};
 run('trial.t=2.05;trial.turrets=[$testShot];trial.rig={rig:$testRig,state:[],T:C.Motion.place($testRig,[],[])};trialRigAim(.05,null)');
 assert.ok(run('trial.rig.state')[i]>0,'barrel travels after a shot when enabled');
 run('trial.t=3;trialRigAim(.05,null)');assert.equal(run('trial.rig.state')[i],0);
 set(0);assert.deepEqual(read(),before);assert.equal(kicks(reload()).length,0);
 x.one=a.id;run('st.sel={list:"fits",id:one};st.fitPairEdit=false;fireSet("recoil","1")');
 assert.deepEqual(plain(kicks(reload())),[a.id]);assert.match(html(),/砲ごとに設定が異なります/);
 set(0);assert.deepEqual(read(),before);
});
test('switching from a beam, rail or ion cannon to a laser clears only its inherited recoil',()=>{
 const s=aircraft('t70_x_wing'),[a,b,c,d]=C.aircraftLasers(s);
 x.model=s;run('ship=model;renderPanel=()=>{};mutate=(label,fn)=>fn();st.fitPairEdit=false;st.tab="edit";beginDrag=touch=scheduleStats=()=>{};editSel=fn=>fn(selItem())');
 const select=f=>{x.one=f.id;run('st.sel={list:"fits",id:one}')};
 select(a);run('fireSet("recoil","1")');
 for(const [f,mode] of [[b,'beam'],[c,'rail']]){
  f.fire={mode,recoil:true};select(f);run('fireSet("mode","")');
  assert.ok(!f.fire?.recoil);
 }
 d.ionBoxM3=.4;d.fire={recoil:true};select(d);run('changeCraftLaser("ionBoxM3",0)');
 assert.ok(!d.ionBoxM3&&!d.fire?.recoil);
 assert.deepEqual(plain(kicks(C.deserialize(plain(C.serialize(s))))),[a.id]);
 const other=aircraft('t85_x_wing'),to=C.aircraftLasers(other)[0];
 to.fire=plain(a.fire);
 assert.deepEqual(plain(kicks(C.deserialize(plain(C.serialize(other))))),[to.id]);
 assert.ok(!C.listPresetPart('gunMerge').fire.recoil);
});
test('old clipboard guns default to fixed, while a deliberately enabled copy stays enabled',()=>{
 const s=aircraft('t70_x_wing'),base=C.aircraftLasers(s)[0];
 x.model=s;x.toPaste=[true,false].map((explicit,i)=>({
  id:i+1,k:'claser',p:base.p.slice(),n:[0,1,0],fire:{recoil:true,...(explicit?{recoilVersion:1}:{}),hz:1}
 }));
 run('ship=model;clipRead=()=>({parts:[],fits:toPaste});designClipboardEditable=()=>true;toast=()=>{};mutate=(label,fn)=>{fn();return true};multiPaste()');
 const pasted=s.fits.slice(-2);
 assert.deepEqual(plain(pasted.map(f=>f.fire)),[{hz:1,recoil:true,recoilVersion:1},{hz:1}]);
 const back=C.deserialize(plain(C.serialize(s)));
 assert.deepEqual(plain(kicks(back)),[pasted[0].id]);
});
test('a reusable assembly takes the laser default of its destination, including mirrored copies',()=>{
 const s=aircraft('t70_x_wing'),fits=[0,1].map(i=>({
  id:10+i,k:'claser',p:[0,0,i*.1],n:[0,1,0],fire:{recoil:true,...(i?{recoilVersion:1}:{})}
 }));
 const tpl={id:'pair',name:'pair',groups:[],ports:[],parts:[],fits};
 const q=C.assemblyPlace(s,tpl,[4,2,2],{mirror:true});
 assert.deepEqual(plain(q.fits.map(f=>!!f.fire?.recoil)),[false,true,false,true]);
});
test('the composite laser preset keeps the vehicle default separate from aircraft',()=>{
 for(const [model,expected] of [['t70_x_wing',false],['at_at',true],['t85_x_wing',false]]){
  x.model=aircraft(model);run('ship=model;listPresetSet("gunMerge")');
  assert.equal(run('!!st.craftLaser.claser.fire.recoil'),expected);
 }
});
