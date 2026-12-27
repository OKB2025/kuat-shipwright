// 2026-12-27 (docs/dome-generator-place-2026-12-27.md): the body a part stands on is not saved, so a design just opened in the editor (deferPlacementGeometry) names none until its placements are solved.
// A leaning ISD-72x dome was then taken for a free, upright one, and its local field generator was moved out of the place the design gives it (2.4 to 3.0 m on the Imperials, the Tector, the Procursator
// and the Victory). A dome that keeps its seat stands by its own frame whether or not its body has been found yet.
// Run: node --test tests/dome-generator-place-2026-12-27.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),plain=v=>JSON.parse(JSON.stringify(v));
const DEFER={deferPlacementGeometry:true},dir=path.join(root,'data/examples'),keys=fs.readdirSync(dir).filter(k=>fs.existsSync(path.join(dir,k,'design.json.gz')));
const read=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir,k,'design.json.gz'))));
const POSE=['c','p','dir','yaw','pitch','roll','surfaceNormal','s','d','length','seg','room'];
function flat(v,at,out){if(Array.isArray(v))v.forEach((x,i)=>flat(x,at+'.'+i,out));else if(v&&typeof v==='object')for(const k in v)flat(v[k],at+'.'+k,out);else if(typeof v==='number')out.set(at,v);return out;}
// Every part, fitting and hatch of a whose pose or size is another in b, or that is not in b.
function moved(a,b){const out=[];for(const list of ['parts','fits','hatches']){const by=new Map((b[list]||[]).map(x=>[x.id,x]));assert.equal((a[list]||[]).length,by.size,list);
  for(const x of a[list]||[]){const y=by.get(x.id);if(!y){out.push(`${list} ${x.id} lost`);continue;}for(const k of POSE)if(x[k]!=null){const q=flat(y[k],k,new Map());for(const [at,v] of flat(x[k],k,new Map()))if(q.has(at)&&Math.abs(q.get(at)-v)>1e-6)out.push(`${list} ${x.id} ${x.k} ${at} ${v} -> ${q.get(at)}`);}}}
 return out;}
test('opened in the editor, no bundled design has a part, fitting or hatch moved, and none moves when it is saved and opened again',()=>{
 assert.ok(keys.length>30);for(const k of keys){const file=read(k),open=C.deserialize(plain(file),DEFER);assert.deepEqual(moved(file,open),[],k+' opened');
  assert.deepEqual(moved(open,C.deserialize(plain(C.serialize(open)),DEFER)),[],k+' opened again');}
});
test('the Procursator: the same generators before and after its placements are solved',()=>{
 const s=C.deserialize(read('procursator'),DEFER),before=plain(s.parts.filter(p=>p.k==='localField')),dome=s.parts.find(p=>p.id===before[0].fieldSensorId);assert.equal(before.length,2);
 assert.equal(dome.placement.parentStructureId,undefined,'no body named yet');assert.ok(C.seatedOnBody(dome));assert.equal(C.sensorShape(dome).pitch,dome.pitch);const T=C.structTriangles(C.sensorShape(dome)).slice();
 C.refreshPlacementGeometry(s);assert.notEqual(dome.placement.parentStructureId,undefined,'the body is found');assert.equal(C.syncDomeFields(s),false,'nothing to move');
 assert.deepEqual(plain(s.parts.filter(p=>p.k==='localField').map(p=>[p.c,p.dir])),before.map(p=>[p.c,p.dir]));assert.deepEqual([...C.structTriangles(C.sensorShape(dome))],[...T],'the dome is hit where it was');
});
test('a dome with no seat still stands upright',()=>{
 const s=C.newShip({L:400,W:300,H:200,assembly:true},'free dome');s.parts=[];s.fits=[];s.nextId=1;const e=C.equipmentOptions('isdSensor'),q=C.placePart(s,'sensor',[100,150,0],e.d,{...e,allowOverlap:true});q.pitch=-4;delete q.placement;
 const g=()=>s.parts.find(p=>p.k==='localField');C.syncDomeFields(s);assert.equal(C.seatedOnBody(q),false);assert.deepEqual([...g().dir],[0,1,0]);
 q.placement={mode:'direct',seatOffset:[0,20,0]};assert.ok(C.seatedOnBody(q));assert.equal(C.syncDomeFields(s),true);const up=C.structFrame(C.sensorShape(q)).up;for(let i=0;i<3;i++)assert.ok(Math.abs(g().dir[i]-up[i])<1e-12);assert.ok(Math.abs(up[0])>.05,'it leans');
});
test('the dome is drawn leaning as soon as it is opened, as it is once its body is found',()=>{
 const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),s=C.deserialize(read('procursator'),DEFER),dome=s.parts.find(p=>p.k==='sensor'&&p.skinAsset==='isd_sensor_port');
 const draw=()=>{const g=G.meshParts({...s,parts:[dome],fits:[],hatches:[]},{coded:false,preview:true}).g.refStruct;return Array.from(g.pos.slice(0,g.n*3));};
 const open=draw();assert.ok(open.length>300);dome.placement.parentStructureId=1;const solved=draw();delete dome.placement.parentStructureId;assert.deepEqual(open,solved);
 const saved=dome.placement;dome.placement=null;const upright=draw();dome.placement=saved;assert.ok(open.some((v,i)=>Math.abs(v-upright[i])>.5),'it is not the upright one');
});
